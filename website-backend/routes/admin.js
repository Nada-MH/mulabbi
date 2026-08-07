const express = require('express');
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const { DB_PATH, closeDb, get, initDb, query, run } = require('../db/db');
const { formatAuditEvent, formatPortalUser, hashPassword, recordSystemLog } = require('../utils/portal');

const router = express.Router();

const BACKUP_DIR = path.join(__dirname, '..', 'db', 'backups');

function bytesToLabel(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function validateEmail(value) {
  return /\S+@\S+\.\S+/.test(value);
}

function validateIpWhitelist(value) {
  if (!value.trim()) return true;
  const lines = value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return lines.every((line) => /^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$/.test(line));
}

async function ensureBackupDir() {
  await fs.promises.mkdir(BACKUP_DIR, { recursive: true });
}

async function getRecentAuditEvents(actionPrefixes, limit = 8) {
  const rows = await query(`
    SELECT *
    FROM System_Logs
    ORDER BY datetime(created_at) DESC
    LIMIT 100
  `);

  return rows
    .filter((row) => actionPrefixes.some((prefix) => row.action.startsWith(prefix)))
    .slice(0, limit)
    .map(formatAuditEvent);
}

async function digestFile(filePath) {
  const buffer = await fs.promises.readFile(filePath);
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

router.get('/users', async (req, res) => {
  try {
    const rows = await query(`
      SELECT *
      FROM Portal_Users
      ORDER BY
        CASE role WHEN 'ADMIN' THEN 0 WHEN 'MOHU' THEN 1 ELSE 2 END,
        full_name ASC
    `);

    res.json({ users: rows.map(formatPortalUser) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/users', async (req, res) => {
  try {
    const fullName = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const role = String(req.body.role || 'MOHU').trim().toUpperCase();
    const authType = String(req.body.authType || (role === 'MOHU' ? 'NAFATH' : 'LOCAL')).trim().toUpperCase();
    const status = String(req.body.status || 'ACTIVE').trim().toUpperCase();
    const phone = String(req.body.phone || '').trim();
    const department = String(req.body.department || '').trim();
    const badgeId = String(req.body.badgeId || '').trim();
    const location = String(req.body.location || '').trim();

    if (!fullName || !validateEmail(email)) {
      res.status(400).json({ error: 'A valid full name and email are required.' });
      return;
    }

    if (!['ADMIN', 'MOHU', 'VOLUNTEER'].includes(role) || !['LOCAL', 'NAFATH'].includes(authType)) {
      res.status(400).json({ error: 'Invalid role or authentication type.' });
      return;
    }

    const existing = await get('SELECT id FROM Portal_Users WHERE email = ?', [email]);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const id = `PORTAL-${Date.now()}`;
    const tempPassword = role === 'ADMIN' || role === 'VOLUNTEER' ? 'TempPass123!' : 'Nafath-Managed';

    await run(
      `INSERT INTO Portal_Users (
        id, email, password_hash, full_name, role, status, auth_type, badge_id, department, phone, location,
        must_reset_password, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
      [
        id,
        email,
        hashPassword(tempPassword),
        fullName,
        role,
        status,
        authType,
        badgeId,
        department,
        phone,
        location,
        authType === 'LOCAL' ? 1 : 0,
      ]
    );

    const row = await get('SELECT * FROM Portal_Users WHERE id = ?', [id]);
    await recordSystemLog(run, {
      action: 'PORTAL_USER_CREATED',
      entityType: 'PORTAL_USER',
      entityId: id,
      details: {
        targetName: row.full_name,
        targetEmail: row.email,
        role: row.role,
      },
      ipAddress: req.ip,
    });
    res.status(201).json({
      user: formatPortalUser(row),
      tempPassword: authType === 'LOCAL' ? tempPassword : null,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/users/:id', async (req, res) => {
  try {
    const portalUser = await get('SELECT * FROM Portal_Users WHERE id = ?', [req.params.id]);
    if (!portalUser) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    const fullName = String(req.body.name || portalUser.full_name).trim();
    const email = String(req.body.email || portalUser.email).trim().toLowerCase();
    const role = String(req.body.role || portalUser.role).trim().toUpperCase();
    const authType = String(req.body.authType || portalUser.auth_type).trim().toUpperCase();
    const status = String(req.body.status || portalUser.status).trim().toUpperCase();
    const phone = String(req.body.phone ?? portalUser.phone ?? '').trim();
    const department = String(req.body.department ?? portalUser.department ?? '').trim();
    const badgeId = String(req.body.badgeId ?? portalUser.badge_id ?? '').trim();
    const location = String(req.body.location ?? portalUser.location ?? '').trim();

    if (!fullName || !validateEmail(email)) {
      res.status(400).json({ error: 'A valid full name and email are required.' });
      return;
    }

    if (!['ADMIN', 'MOHU', 'VOLUNTEER'].includes(role) || !['LOCAL', 'NAFATH'].includes(authType)) {
      res.status(400).json({ error: 'Invalid role or authentication type.' });
      return;
    }

    const duplicate = await get('SELECT id FROM Portal_Users WHERE email = ? AND id != ?', [email, req.params.id]);
    if (duplicate) {
      res.status(409).json({ error: 'Another account already uses this email.' });
      return;
    }

    await run(
      `UPDATE Portal_Users
       SET email = ?, full_name = ?, role = ?, status = ?, auth_type = ?, badge_id = ?, department = ?, phone = ?, location = ?, updated_at = datetime('now')
       WHERE id = ?`,
      [email, fullName, role, status, authType, badgeId, department, phone, location, req.params.id]
    );

    const updated = await get('SELECT * FROM Portal_Users WHERE id = ?', [req.params.id]);
    await recordSystemLog(run, {
      action: 'PORTAL_USER_UPDATED',
      entityType: 'PORTAL_USER',
      entityId: req.params.id,
      details: {
        targetName: updated.full_name,
        targetEmail: updated.email,
        role: updated.role,
        status: updated.status,
      },
      ipAddress: req.ip,
    });
    res.json({ user: formatPortalUser(updated) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/users/:id/reset-credentials', async (req, res) => {
  try {
    const user = await get('SELECT * FROM Portal_Users WHERE id = ?', [req.params.id]);
    if (!user) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }

    if (user.auth_type !== 'LOCAL') {
      res.status(400).json({ error: 'This account uses external Nafath authentication.' });
      return;
    }

    const tempPassword = `Temp${String(Date.now()).slice(-6)}!`;
    await run(
      `UPDATE Portal_Users
       SET password_hash = ?, must_reset_password = 1, updated_at = datetime('now')
       WHERE id = ?`,
      [hashPassword(tempPassword), req.params.id]
    );

    await recordSystemLog(run, {
      action: 'PORTAL_CREDENTIAL_RESET',
      entityType: 'PORTAL_USER',
      entityId: req.params.id,
      details: {
        targetName: user.full_name,
        targetEmail: user.email,
      },
      ipAddress: req.ip,
    });

    res.json({
      message: `Temporary local credentials generated for ${user.full_name}.`,
      tempPassword,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/security', async (req, res) => {
  try {
    const [row, auditEvents] = await Promise.all([
      get('SELECT * FROM Portal_Security_Settings WHERE id = 1'),
      getRecentAuditEvents(['SECURITY_', 'PORTAL_PASSWORD_', 'PORTAL_CREDENTIAL_', 'PORTAL_LOGIN'], 10),
    ]);
    res.json({
      settings: {
        minPasswordLength: row?.min_password_length ?? 12,
        passwordExpirationDays: row?.password_expiration_days ?? 90,
        nafathMandatory: Boolean(row?.nafath_mandatory ?? 1),
        sessionTimeout: row?.session_timeout_minutes ?? 15,
        maxLoginAttempts: row?.max_login_attempts ?? 5,
        lockoutDuration: row?.lockout_duration_minutes ?? 30,
        requireSpecialChars: Boolean(row?.require_special_chars ?? 1),
        ipWhitelist: row?.ip_whitelist ?? '',
        lastUpdatedAt: row?.updated_at ?? null,
      },
      auditEvents,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/security', async (req, res) => {
  try {
    const payload = {
      minPasswordLength: Number(req.body.minPasswordLength || 12),
      passwordExpirationDays: Number(req.body.passwordExpirationDays || 90),
      nafathMandatory: req.body.nafathMandatory ? 1 : 0,
      sessionTimeout: Number(req.body.sessionTimeout || 15),
      maxLoginAttempts: Number(req.body.maxLoginAttempts || 5),
      lockoutDuration: Number(req.body.lockoutDuration || 30),
      requireSpecialChars: req.body.requireSpecialChars ? 1 : 0,
      ipWhitelist: String(req.body.ipWhitelist || '').trim(),
    };

    if (!Number.isInteger(payload.minPasswordLength) || payload.minPasswordLength < 8 || payload.minPasswordLength > 128) {
      res.status(400).json({ error: 'Minimum password length must be between 8 and 128 characters.' });
      return;
    }

    if (!Number.isInteger(payload.passwordExpirationDays) || payload.passwordExpirationDays < 1 || payload.passwordExpirationDays > 365) {
      res.status(400).json({ error: 'Password expiration must be between 1 and 365 days.' });
      return;
    }

    if (!Number.isInteger(payload.sessionTimeout) || payload.sessionTimeout < 5 || payload.sessionTimeout > 240) {
      res.status(400).json({ error: 'Session timeout must be between 5 and 240 minutes.' });
      return;
    }

    if (!Number.isInteger(payload.maxLoginAttempts) || payload.maxLoginAttempts < 1 || payload.maxLoginAttempts > 20) {
      res.status(400).json({ error: 'Max failed attempts must be between 1 and 20.' });
      return;
    }

    if (!Number.isInteger(payload.lockoutDuration) || payload.lockoutDuration < 1 || payload.lockoutDuration > 1440) {
      res.status(400).json({ error: 'Lockout duration must be between 1 and 1440 minutes.' });
      return;
    }

    if (!validateIpWhitelist(payload.ipWhitelist)) {
      res.status(400).json({ error: 'IP whitelist must use one CIDR range per line.' });
      return;
    }

    await run(
      `INSERT INTO Portal_Security_Settings (
        id, min_password_length, password_expiration_days, nafath_mandatory, session_timeout_minutes,
        max_login_attempts, lockout_duration_minutes, require_special_chars, ip_whitelist, updated_at
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(id) DO UPDATE SET
        min_password_length = excluded.min_password_length,
        password_expiration_days = excluded.password_expiration_days,
        nafath_mandatory = excluded.nafath_mandatory,
        session_timeout_minutes = excluded.session_timeout_minutes,
        max_login_attempts = excluded.max_login_attempts,
        lockout_duration_minutes = excluded.lockout_duration_minutes,
        require_special_chars = excluded.require_special_chars,
        ip_whitelist = excluded.ip_whitelist,
        updated_at = datetime('now')`,
      [
        payload.minPasswordLength,
        payload.passwordExpirationDays,
        payload.nafathMandatory,
        payload.sessionTimeout,
        payload.maxLoginAttempts,
        payload.lockoutDuration,
        payload.requireSpecialChars,
        payload.ipWhitelist,
      ]
    );

    await recordSystemLog(run, {
      action: 'SECURITY_POLICY_UPDATED',
      entityType: 'PORTAL_SECURITY',
      entityId: '1',
      details: {
        minPasswordLength: payload.minPasswordLength,
        passwordExpirationDays: payload.passwordExpirationDays,
        sessionTimeout: payload.sessionTimeout,
        maxLoginAttempts: payload.maxLoginAttempts,
        lockoutDuration: payload.lockoutDuration,
        nafathMandatory: Boolean(payload.nafathMandatory),
      },
      ipAddress: req.ip,
    });

    res.json({ message: 'Global security policies updated successfully.' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/recovery', async (req, res) => {
  try {
    await ensureBackupDir();
    const [snapshots, auditEvents] = await Promise.all([
      query(`
        SELECT *
        FROM Portal_Recovery_Snapshots
        ORDER BY datetime(created_at) DESC
      `),
      getRecentAuditEvents(['RECOVERY_'], 10),
    ]);
    const latest = snapshots[0];
    const restoredCount = snapshots.filter((snapshot) => snapshot.status === 'RESTORED').length;
    const sharedSyncStatus = typeof req.app.locals.getSharedSyncStatus === 'function'
      ? req.app.locals.getSharedSyncStatus()
      : null;

    res.json({
      replication: {
        primaryNode: 'Online',
        replicationLag: sharedSyncStatus?.lastResult === 'success' ? 'Synced with app backend' : latest ? 'Standby only' : 'No snapshot yet',
        replicationLagLabel: sharedSyncStatus?.lastSuccessAt ? new Date(sharedSyncStatus.lastSuccessAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }) : (latest ? '< 1s' : 'Pending'),
        disasterRecoverySite: latest ? 'Standby' : 'Not prepared',
        snapshotCount: snapshots.length,
        latestSnapshotAt: latest?.created_at ?? null,
        restoreCount: restoredCount,
        syncMode: sharedSyncStatus?.mode || 'startup-only',
        lastSyncAt: sharedSyncStatus?.lastSuccessAt || null,
        lastSyncResult: sharedSyncStatus?.lastResult || 'unknown',
        lastSyncError: sharedSyncStatus?.lastError || null,
      },
      snapshots: snapshots.map((snapshot) => ({
        id: snapshot.id,
        time: snapshot.created_at,
        size: bytesToLabel(snapshot.size_bytes),
        status: snapshot.integrity_status,
        restoredAt: snapshot.restored_at,
      })),
      auditEvents,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/recovery/sync', async (req, res) => {
  try {
    if (typeof req.app.locals.syncSharedOperationalData !== 'function') {
      res.status(503).json({ error: 'Shared operational sync is not available.' });
      return;
    }

    const synced = await req.app.locals.syncSharedOperationalData();
    const syncStatus = typeof req.app.locals.getSharedSyncStatus === 'function'
      ? req.app.locals.getSharedSyncStatus()
      : null;

    await recordSystemLog(run, {
      action: 'RECOVERY_SYNC_TRIGGERED',
      entityType: 'RECOVERY_SYNC',
      entityId: 'app-operational-sync',
      details: {
        synced,
        lastResult: syncStatus?.lastResult || 'unknown',
      },
      ipAddress: req.ip,
    });

    res.json({
      message: synced ? 'Website operational data refreshed from the app backend.' : 'Operational sync did not complete successfully.',
      syncStatus,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/recovery/create', async (req, res) => {
  try {
    await ensureBackupDir();
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const snapshotId = `BKP-${timestamp}`;
    const backupPath = path.join(BACKUP_DIR, `${snapshotId}.db`);

    await closeDb();
    await fs.promises.copyFile(DB_PATH, backupPath);
    await initDb();

    const stats = await fs.promises.stat(backupPath);
    const checksum = await digestFile(backupPath);
    await run(
      `INSERT INTO Portal_Recovery_Snapshots (id, label, kind, backup_path, size_bytes, integrity_status, status, created_at)
       VALUES (?, ?, 'FULL', ?, ?, 'SECURE', 'AVAILABLE', datetime('now'))`,
      [snapshotId, `Snapshot ${timestamp}`, backupPath, stats.size]
    );

    await recordSystemLog(run, {
      action: 'RECOVERY_SNAPSHOT_CREATED',
      entityType: 'RECOVERY_SNAPSHOT',
      entityId: snapshotId,
      details: {
        snapshotId,
        sizeBytes: stats.size,
        checksum,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({ message: 'Recovery snapshot created.', snapshotId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/recovery/:id/restore', async (req, res) => {
  try {
    const snapshot = await get('SELECT * FROM Portal_Recovery_Snapshots WHERE id = ?', [req.params.id]);
    if (!snapshot) {
      res.status(404).json({ error: 'Recovery snapshot not found.' });
      return;
    }

    if (!fs.existsSync(snapshot.backup_path)) {
      res.status(400).json({ error: 'Snapshot file is missing from disk.' });
      return;
    }

    await closeDb();
    await fs.promises.copyFile(snapshot.backup_path, DB_PATH);
    await initDb();

    await run(
      `UPDATE Portal_Recovery_Snapshots
       SET status = 'RESTORED', restored_at = datetime('now')
       WHERE id = ?`,
      [req.params.id]
    );

    await recordSystemLog(run, {
      action: 'RECOVERY_SNAPSHOT_RESTORED',
      entityType: 'RECOVERY_SNAPSHOT',
      entityId: req.params.id,
      details: {
        snapshotId: req.params.id,
      },
      ipAddress: req.ip,
    });

    res.json({ message: `System restored from ${snapshot.id}.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
