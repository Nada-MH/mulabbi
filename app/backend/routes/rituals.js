const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { authenticate, requireRole } = require('../middleware/auth');
const { logEvent } = require('../utils/helpers');

const router = express.Router();

const DEFAULT_STEPS = [
    { ritual_key: 'ihram', title: 'Ihram', location: 'Miqat Point', scheduled_time: '06:00 AM', status: 'completed', source: 'default', step_order: 1 },
    { ritual_key: 'tawaf', title: 'Tawaf Al-Qudum', location: 'Mataf - Floor 1', scheduled_time: 'Now', status: 'current', source: 'default', step_order: 2 },
    { ritual_key: 'sai', title: 'Sa\'i', location: 'Mas\'a', scheduled_time: 'Upcoming', status: 'pending', source: 'default', step_order: 3 },
    { ritual_key: 'prayer', title: 'Zuhr Prayer', location: 'King Fahd Gate', scheduled_time: '12:30 PM', status: 'pending', source: 'default', step_order: 4 },
];

const BADGES = [
    { key: 'first-plan', title: 'Journey Started', description: 'Saved your first personalized ritual plan.' },
    { key: 'first-completion', title: 'First Ritual Completed', description: 'Completed your first ritual step.' },
    { key: 'three-complete', title: 'Momentum Builder', description: 'Completed three ritual steps.' },
    { key: 'umrah-core', title: 'Core Umrah Complete', description: 'Completed Ihram, Tawaf, and Sa\'i.' },
    { key: 'five-complete', title: 'Pilgrimage Champion', description: 'Completed five ritual steps.' },
];

function getPilgrim(db, userId) {
    return db.prepare('SELECT id, user_id FROM Pilgrims WHERE user_id = ?').get(userId);
}

function getProgressItems(db, pilgrimId) {
    return db.prepare(`
        SELECT id, ritual_key, title, location, scheduled_time, status, source, step_order, completed_at, created_at, updated_at
        FROM Ritual_Progress_Items
        WHERE pilgrim_id = ?
        ORDER BY step_order ASC, created_at ASC
    `).all(pilgrimId);
}

function createDefaultProgress(db, pilgrimId) {
    DEFAULT_STEPS.forEach((step) => {
        db.prepare(`
            INSERT INTO Ritual_Progress_Items (id, pilgrim_id, ritual_key, title, location, scheduled_time, status, source, step_order, completed_at, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
        `).run(
            uuidv4(),
            pilgrimId,
            step.ritual_key,
            step.title,
            step.location,
            step.scheduled_time,
            step.status,
            step.source,
            step.step_order,
            step.status === 'completed' ? new Date().toISOString() : null
        );
    });
}

function ensureSingleCurrent(db, pilgrimId) {
    const currentItems = db.prepare(`
        SELECT id FROM Ritual_Progress_Items
        WHERE pilgrim_id = ? AND status = 'current'
        ORDER BY step_order ASC, created_at ASC
    `).all(pilgrimId);

    if (currentItems.length > 1) {
        currentItems.slice(1).forEach((item) => {
            db.prepare(`
                UPDATE Ritual_Progress_Items
                SET status = 'pending', updated_at = datetime('now')
                WHERE id = ?
            `).run(item.id);
        });
    }

    if (currentItems.length === 0) {
        const nextPending = db.prepare(`
            SELECT id FROM Ritual_Progress_Items
            WHERE pilgrim_id = ? AND status = 'pending'
            ORDER BY step_order ASC, created_at ASC
            LIMIT 1
        `).get(pilgrimId);

        if (nextPending) {
            db.prepare(`
                UPDATE Ritual_Progress_Items
                SET status = 'current', updated_at = datetime('now')
                WHERE id = ?
            `).run(nextPending.id);
        }
    }
}

function awardBadge(db, pilgrimId, badgeKey, progressValue) {
    const badge = BADGES.find((item) => item.key === badgeKey);
    if (!badge) return;

    db.prepare(`
        INSERT OR IGNORE INTO Achievement_Badges (id, pilgrim_id, badge_key, title, description, progress_value, unlocked_at)
        VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(uuidv4(), pilgrimId, badge.key, badge.title, badge.description, progressValue || 0);
}

function refreshAchievements(db, pilgrimId) {
    const items = getProgressItems(db, pilgrimId);
    const completed = items.filter((item) => item.status === 'completed');
    const completedKeys = new Set(completed.map((item) => item.ritual_key).filter(Boolean));

    if (items.length > 0) awardBadge(db, pilgrimId, 'first-plan', items.length);
    if (completed.length >= 1) awardBadge(db, pilgrimId, 'first-completion', completed.length);
    if (completed.length >= 3) awardBadge(db, pilgrimId, 'three-complete', completed.length);
    if (completed.length >= 5) awardBadge(db, pilgrimId, 'five-complete', completed.length);
    if (completedKeys.has('ihram') && completedKeys.has('tawaf') && completedKeys.has('sai')) {
        awardBadge(db, pilgrimId, 'umrah-core', completed.length);
    }
}

function getAchievements(db, pilgrimId) {
    return db.prepare(`
        SELECT badge_key, title, description, unlocked_at, progress_value
        FROM Achievement_Badges
        WHERE pilgrim_id = ?
        ORDER BY unlocked_at ASC
    `).all(pilgrimId);
}

function buildSummary(items) {
    const completed = items.filter((item) => item.status === 'completed').length;
    const current = items.find((item) => item.status === 'current') || null;
    const pending = items.filter((item) => item.status === 'pending').length;
    const completionRate = items.length > 0 ? Math.round((completed / items.length) * 100) : 0;
    return {
        total: items.length,
        completed,
        pending,
        completionRate,
        currentStepId: current?.id || null,
        currentStepTitle: current?.title || null,
        currentStepLocation: current?.location || null,
        currentStepTime: current?.scheduled_time || null,
    };
}

router.get('/progress', authenticate, requireRole('PILGRIM'), (req, res) => {
    try {
        const db = getDb();
        const pilgrim = getPilgrim(db, req.user.userId);
        if (!pilgrim) return res.status(404).json({ error: 'Pilgrim profile not found' });

        let items = getProgressItems(db, pilgrim.id);
        if (items.length === 0) {
            createDefaultProgress(db, pilgrim.id);
            items = getProgressItems(db, pilgrim.id);
        }

        ensureSingleCurrent(db, pilgrim.id);
        refreshAchievements(db, pilgrim.id);
        items = getProgressItems(db, pilgrim.id);

        res.json({
            steps: items,
            summary: buildSummary(items),
            achievements: getAchievements(db, pilgrim.id),
        });
    } catch (error) {
        console.error('Get ritual progress error:', error);
        res.status(500).json({ error: 'Failed to load ritual progress' });
    }
});

router.post('/plan', authenticate, requireRole('PILGRIM'), (req, res) => {
    try {
        const db = getDb();
        const pilgrim = getPilgrim(db, req.user.userId);
        if (!pilgrim) return res.status(404).json({ error: 'Pilgrim profile not found' });

        const plan = Array.isArray(req.body.plan) ? req.body.plan : [];
        if (plan.length === 0) {
            return res.status(400).json({ error: 'Plan items are required' });
        }

        db.prepare(`
            DELETE FROM Ritual_Progress_Items
            WHERE pilgrim_id = ?
        `).run(pilgrim.id);

        plan.forEach((item, index) => {
            const status = ['completed', 'current', 'pending'].includes(item.status) ? item.status : 'pending';
            db.prepare(`
                INSERT INTO Ritual_Progress_Items (id, pilgrim_id, ritual_key, title, location, scheduled_time, status, source, step_order, completed_at, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))
            `).run(
                uuidv4(),
                pilgrim.id,
                item.ritual_key || item.id || item.title?.toLowerCase().replace(/\s+/g, '-') || null,
                item.title,
                item.location || null,
                item.time || item.scheduled_time || 'Upcoming',
                status,
                item.source || 'planner',
                item.step_order || index + 1,
                status === 'completed' ? new Date().toISOString() : null
            );
        });

        ensureSingleCurrent(db, pilgrim.id);
        refreshAchievements(db, pilgrim.id);
        const items = getProgressItems(db, pilgrim.id);

        logEvent(db, {
            userId: req.user.userId,
            action: 'RITUAL_PLAN_SAVED',
            entityType: 'RitualPlan',
            entityId: pilgrim.id,
            details: { count: plan.length },
        });

        res.json({
            message: 'Ritual plan saved',
            steps: items,
            summary: buildSummary(items),
            achievements: getAchievements(db, pilgrim.id),
        });
    } catch (error) {
        console.error('Save ritual plan error:', error);
        res.status(500).json({ error: 'Failed to save ritual plan' });
    }
});

router.patch('/items/:id', authenticate, requireRole('PILGRIM'), (req, res) => {
    try {
        const db = getDb();
        const pilgrim = getPilgrim(db, req.user.userId);
        if (!pilgrim) return res.status(404).json({ error: 'Pilgrim profile not found' });

        const { status } = req.body;
        if (!['pending', 'current', 'completed'].includes(status)) {
            return res.status(400).json({ error: 'Invalid status' });
        }

        const item = db.prepare(`
            SELECT id, title FROM Ritual_Progress_Items
            WHERE id = ? AND pilgrim_id = ?
        `).get(req.params.id, pilgrim.id);

        if (!item) return res.status(404).json({ error: 'Ritual step not found' });

        if (status === 'current') {
            db.prepare(`
                UPDATE Ritual_Progress_Items
                SET status = 'pending', updated_at = datetime('now')
                WHERE pilgrim_id = ? AND status = 'current' AND id != ?
            `).run(pilgrim.id, req.params.id);
        }

        db.prepare(`
            UPDATE Ritual_Progress_Items
            SET status = ?, completed_at = ?, updated_at = datetime('now')
            WHERE id = ? AND pilgrim_id = ?
        `).run(
            status,
            status === 'completed' ? new Date().toISOString() : null,
            req.params.id,
            pilgrim.id
        );

        if (status === 'completed') {
            const nextPending = db.prepare(`
                SELECT id FROM Ritual_Progress_Items
                WHERE pilgrim_id = ? AND status = 'pending'
                ORDER BY step_order ASC, created_at ASC
                LIMIT 1
            `).get(pilgrim.id);

            if (nextPending) {
                db.prepare(`
                    UPDATE Ritual_Progress_Items
                    SET status = 'current', updated_at = datetime('now')
                    WHERE id = ?
                `).run(nextPending.id);
            }
        }

        ensureSingleCurrent(db, pilgrim.id);
        refreshAchievements(db, pilgrim.id);
        const items = getProgressItems(db, pilgrim.id);

        logEvent(db, {
            userId: req.user.userId,
            action: 'RITUAL_STEP_UPDATED',
            entityType: 'RitualStep',
            entityId: req.params.id,
            details: { status },
        });

        res.json({
            message: 'Ritual step updated',
            stepId: req.params.id,
            status,
            steps: items,
            summary: buildSummary(items),
            achievements: getAchievements(db, pilgrim.id),
        });
    } catch (error) {
        console.error('Update ritual step error:', error);
        res.status(500).json({ error: 'Failed to update ritual step' });
    }
});

module.exports = router;
