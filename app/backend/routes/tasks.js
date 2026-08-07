const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { authenticate, requireRole } = require('../middleware/auth');
const { reassignIncident } = require('../services/smartDispatchEngine');
const { logEvent } = require('../utils/helpers');

const router = express.Router();

let io = null;
router.setIo = (socketIo) => { io = socketIo; };

// GET /api/tasks/my — Get volunteer's current tasks
router.get('/my', authenticate, requireRole('VOLUNTEER'), (req, res) => {
    try {
        const db = getDb();
        const volunteer = db.prepare('SELECT id FROM Volunteers WHERE user_id = ?').get(req.user.userId);
        if (!volunteer) return res.json({ tasks: [] });

        const tasks = db.prepare(`
      SELECT vt.*, i.type as incident_type, i.priority, i.title, i.description,
             i.latitude as incident_latitude, i.longitude as incident_longitude, i.status as incident_status,
             i.title as incident_title, i.description as incident_description,
             u.full_name as pilgrim_name, u.phone as pilgrim_phone,
             p.blood_type, p.allergies,
             z.name as zone_name, z.name as incident_location
      FROM Volunteer_Tasks vt
      JOIN Incidents i ON vt.incident_id = i.id
      LEFT JOIN Pilgrims p ON i.pilgrim_id = p.id
      LEFT JOIN Users u ON p.user_id = u.id
      LEFT JOIN Zones z ON i.zone_id = z.id
      WHERE vt.volunteer_id = ?
      ORDER BY vt.assigned_at DESC
    `).all(volunteer.id);

        res.json({ tasks });
    } catch (err) {
        console.error('Get tasks error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PATCH /api/tasks/:id/accept — Accept a task
router.patch('/:id/accept', authenticate, requireRole('VOLUNTEER'), (req, res) => {
    try {
        const db = getDb();
        const task = db.prepare('SELECT * FROM Volunteer_Tasks WHERE id = ?').get(req.params.id);
        if (!task) return res.status(404).json({ error: 'Task not found' });

        if (task.status !== 'PENDING') {
            return res.status(400).json({ error: 'Task can only be accepted when PENDING' });
        }

        db.prepare(`
      UPDATE Volunteer_Tasks SET status = 'ACCEPTED', accepted_at = datetime('now') WHERE id = ?
    `).run(req.params.id);

        // Update incident status to EN_ROUTE
        db.prepare(`UPDATE Incidents SET status = 'EN_ROUTE', updated_at = datetime('now') WHERE id = ?`).run(task.incident_id);

        logEvent(db, { userId: req.user.userId, action: 'TASK_ACCEPTED', entityType: 'Volunteer_Task', entityId: req.params.id });

        // Notify pilgrim
        if (io) {
            const incident = db.prepare('SELECT pilgrim_id FROM Incidents WHERE id = ?').get(task.incident_id);
            const pilgrimUser = db.prepare('SELECT user_id FROM Pilgrims WHERE id = ?').get(incident?.pilgrim_id);
            if (pilgrimUser) {
                io.to(`user:${pilgrimUser.user_id}`).emit('incident:status', {
                    incidentId: task.incident_id,
                    status: 'EN_ROUTE',
                    message: 'A volunteer has accepted and is on the way!'
                });
            }
        }

        res.json({ message: 'Task accepted', taskId: req.params.id });
    } catch (err) {
        console.error('Accept task error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PATCH /api/tasks/:id/reject — Reject a task
router.patch('/:id/reject', authenticate, requireRole('VOLUNTEER'), (req, res) => {
    try {
        const db = getDb();
        const { reason } = req.body;
        const task = db.prepare('SELECT * FROM Volunteer_Tasks WHERE id = ?').get(req.params.id);
        if (!task) return res.status(404).json({ error: 'Task not found' });

        if (task.status !== 'PENDING') {
            return res.status(400).json({ error: 'Task can only be rejected when PENDING' });
        }

        db.prepare(`
      UPDATE Volunteer_Tasks SET status = 'REJECTED', rejection_reason = ? WHERE id = ?
    `).run(reason || null, req.params.id);

        // Decrement active task count
        db.prepare('UPDATE Volunteers SET active_task_count = MAX(0, active_task_count - 1) WHERE id = ?').run(task.volunteer_id);

        logEvent(db, { userId: req.user.userId, action: 'TASK_REJECTED', entityType: 'Volunteer_Task', entityId: req.params.id, details: { reason } });

        // Attempt reassignment
        const reassignment = reassignIncident(task.incident_id, io);

        res.json({
            message: 'Task rejected',
            taskId: req.params.id,
            reassignment: reassignment || { message: 'No other volunteers available' }
        });
    } catch (err) {
        console.error('Reject task error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// PATCH /api/tasks/:id/status — Update task status (EN_ROUTE, ASSISTING, COMPLETED)
router.patch('/:id/status', authenticate, requireRole('VOLUNTEER'), (req, res) => {
    try {
        const db = getDb();
        const { status } = req.body;
        const validStatuses = ['EN_ROUTE', 'ASSISTING', 'COMPLETED'];

        if (!validStatuses.includes(status)) {
            return res.status(400).json({ error: `Invalid status. Must be: ${validStatuses.join(', ')}` });
        }

        const task = db.prepare('SELECT * FROM Volunteer_Tasks WHERE id = ?').get(req.params.id);
        if (!task) return res.status(404).json({ error: 'Task not found' });

        const updates = { status };
        if (status === 'COMPLETED') {
            db.prepare(`UPDATE Volunteer_Tasks SET status = ?, completed_at = datetime('now') WHERE id = ?`).run(status, req.params.id);
            db.prepare('UPDATE Volunteers SET active_task_count = MAX(0, active_task_count - 1) WHERE id = ?').run(task.volunteer_id);
            db.prepare(`UPDATE Incidents SET status = 'RESOLVED', updated_at = datetime('now'), resolved_at = datetime('now') WHERE id = ?`).run(task.incident_id);
        } else {
            db.prepare(`UPDATE Volunteer_Tasks SET status = ? WHERE id = ?`).run(status, req.params.id);
            // Map task status to incident status
            const incidentStatus = status === 'EN_ROUTE' ? 'EN_ROUTE' : 'ASSISTING';
            db.prepare(`UPDATE Incidents SET status = ?, updated_at = datetime('now') WHERE id = ?`).run(incidentStatus, task.incident_id);
        }

        logEvent(db, { userId: req.user.userId, action: 'TASK_STATUS_UPDATE', entityType: 'Volunteer_Task', entityId: req.params.id, details: { status } });

        // Notify pilgrim
        if (io) {
            const incident = db.prepare('SELECT pilgrim_id FROM Incidents WHERE id = ?').get(task.incident_id);
            const pilgrimUser = db.prepare('SELECT user_id FROM Pilgrims WHERE id = ?').get(incident?.pilgrim_id);
            if (pilgrimUser) {
                io.to(`user:${pilgrimUser.user_id}`).emit('incident:status', {
                    incidentId: task.incident_id,
                    status: status === 'COMPLETED' ? 'RESOLVED' : status,
                    taskStatus: status
                });
            }
        }

        res.json({ message: 'Task status updated', taskId: req.params.id, status });
    } catch (err) {
        console.error('Update task status error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

// POST /api/tasks/:id/report — Submit treatment record
router.post('/:id/report', authenticate, requireRole('VOLUNTEER'), (req, res) => {
    try {
        const db = getDb();
        const { treatment_type, description, supplies_used, pilgrim_condition_after } = req.body;

        const task = db.prepare('SELECT * FROM Volunteer_Tasks WHERE id = ?').get(req.params.id);
        if (!task) return res.status(404).json({ error: 'Task not found' });

        const reportId = uuidv4();
        db.prepare(`
      INSERT INTO Treatment_Records (id, incident_id, volunteer_id, treatment_type, description, supplies_used, pilgrim_condition_after, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(reportId, task.incident_id, task.volunteer_id, treatment_type || null, description, supplies_used ? JSON.stringify(supplies_used) : null, pilgrim_condition_after || null);

        res.status(201).json({ message: 'Treatment report submitted', reportId });
    } catch (err) {
        console.error('Submit report error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
