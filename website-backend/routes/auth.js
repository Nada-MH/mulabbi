const express = require('express');
const { get, query, run } = require('../db/db');
const { hashPassword, recordSystemLog } = require('../utils/portal');

const router = express.Router();

function passwordMeetsPolicy(password, policy) {
  if (password.length < (policy?.min_password_length || 12)) return false;
  if ((policy?.require_special_chars ?? 1) && !/[!@#$%^&*(),.?":{}|<>_\-+=/\\[\];']/g.test(password)) return false;
  if (!/[0-9]/.test(password)) return false;
  return true;
}

async function getSecurityPolicy() {
  return get('SELECT * FROM Portal_Security_Settings WHERE id = 1');
}

async function recentFailedLoginCount(email, lockoutDurationMinutes) {
  const rows = await query(
    `SELECT created_at
     FROM System_Logs
     WHERE action = 'PORTAL_LOGIN_FAILED'
       AND entity_id = ?
     ORDER BY datetime(created_at) DESC`,
    [email]
  );

  if (!rows.length) {
    return { count: 0, latestAttemptAt: null };
  }

  const cutoff = Date.now() - ((lockoutDurationMinutes || 30) * 60 * 1000);
  const recentRows = rows.filter((row) => {
    const createdAt = new Date(row.created_at).getTime();
    return Number.isFinite(createdAt) && createdAt >= cutoff;
  });

  return {
    count: recentRows.length,
    latestAttemptAt: recentRows[0]?.created_at || null,
  };
}

router.post('/login', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '').trim();
    const requestedRole = String(req.body.role || '').trim().toUpperCase();

    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const [policy, portalUser] = await Promise.all([
      getSecurityPolicy(),
      get('SELECT * FROM Portal_Users WHERE email = ?', [email]),
    ]);
    const maxLoginAttempts = policy?.max_login_attempts || 5;
    const lockoutDuration = policy?.lockout_duration_minutes || 30;
    const failedAttempts = await recentFailedLoginCount(email, lockoutDuration);

    if (failedAttempts.count >= maxLoginAttempts) {
      res.status(423).json({ error: `This portal account is temporarily locked after repeated failed logins. Try again in about ${lockoutDuration} minutes.` });
      return;
    }

    const logFailure = async (reason) => {
      await recordSystemLog(run, {
        action: 'PORTAL_LOGIN_FAILED',
        entityType: 'PORTAL_USER',
        entityId: email,
        details: {
          actorEmail: email,
          requestedRole: requestedRole || null,
          reason,
        },
        ipAddress: req.ip,
      });
    };

    if (!portalUser || portalUser.status !== 'ACTIVE') {
      await logFailure('ACCOUNT_NOT_FOUND_OR_INACTIVE');
      res.status(401).json({ error: 'Invalid credentials or inactive account.' });
      return;
    }

    if (!['ADMIN', 'MOHU'].includes(portalUser.role)) {
      await logFailure('ROLE_NOT_ALLOWED_FOR_PORTAL');
      res.status(403).json({ error: 'This account is not authorized for the website portal.' });
      return;
    }

    if (requestedRole && requestedRole !== 'ADMIN' && requestedRole !== 'MOHU') {
      await logFailure('UNSUPPORTED_PORTAL_ROLE');
      res.status(400).json({ error: 'Unsupported portal role.' });
      return;
    }

    if (requestedRole === 'ADMIN' && portalUser.role !== 'ADMIN') {
      await logFailure('ADMIN_ROLE_MISMATCH');
      res.status(403).json({ error: 'This account is not authorized for the administrator portal.' });
      return;
    }

    if (requestedRole === 'MOHU' && portalUser.role !== 'MOHU') {
      await logFailure('MOHU_ROLE_MISMATCH');
      res.status(403).json({ error: 'This account is not authorized for the MoHU operations portal.' });
      return;
    }

    if (portalUser.password_hash !== hashPassword(password)) {
      await logFailure('INVALID_PASSWORD');
      res.status(401).json({ error: 'Invalid credentials or inactive account.' });
      return;
    }

    await run(
      `UPDATE Portal_Users
       SET last_login = datetime('now'),
           updated_at = datetime('now')
       WHERE id = ?`,
      [portalUser.id]
    );

    await recordSystemLog(run, {
      action: 'PORTAL_LOGIN',
      entityType: 'PORTAL_USER',
      entityId: portalUser.id,
      details: {
        actorEmail: portalUser.email,
        actorName: portalUser.full_name,
        actorRole: portalUser.role,
        authType: portalUser.auth_type,
      },
      ipAddress: req.ip,
    });

    res.json({
      user: {
        id: portalUser.id,
        fullName: portalUser.full_name,
        email: portalUser.email,
        role: portalUser.role === 'ADMIN' ? 'ADMIN' : 'MOHU',
        displayRole: portalUser.role === 'ADMIN' ? 'Administrator' : 'MoHU Authority',
        department: portalUser.department || '',
        location: portalUser.location || '',
        authType: portalUser.auth_type,
        mustResetPassword: Boolean(portalUser.must_reset_password),
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/change-password', async (req, res) => {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const currentPassword = String(req.body.currentPassword || '').trim();
    const newPassword = String(req.body.newPassword || '').trim();

    if (!email || !currentPassword || !newPassword) {
      res.status(400).json({ error: 'Email, current password, and new password are required.' });
      return;
    }

    const portalUser = await get('SELECT * FROM Portal_Users WHERE email = ?', [email]);
    if (!portalUser || portalUser.status !== 'ACTIVE') {
      res.status(404).json({ error: 'Portal account not found.' });
      return;
    }

    if (portalUser.auth_type !== 'LOCAL') {
      res.status(400).json({ error: 'This account uses external Nafath authentication and cannot change a local password here.' });
      return;
    }

    if (portalUser.password_hash !== hashPassword(currentPassword)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const policy = await get('SELECT * FROM Portal_Security_Settings WHERE id = 1');
    if (!passwordMeetsPolicy(newPassword, policy)) {
      res.status(400).json({
        error: `New password must be at least ${policy?.min_password_length || 12} characters and include a number and a special character.`,
      });
      return;
    }

    if (currentPassword === newPassword) {
      res.status(400).json({ error: 'New password must be different from the current password.' });
      return;
    }

    await run(
      `UPDATE Portal_Users
       SET password_hash = ?, must_reset_password = 0, updated_at = datetime('now')
       WHERE id = ?`,
      [hashPassword(newPassword), portalUser.id]
    );

    await recordSystemLog(run, {
      action: 'PORTAL_PASSWORD_CHANGED',
      entityType: 'PORTAL_USER',
      entityId: portalUser.id,
      details: {
        actorEmail: portalUser.email,
        actorName: portalUser.full_name,
        actorRole: portalUser.role,
      },
      ipAddress: req.ip,
    });

    res.json({ message: 'Portal password updated successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
