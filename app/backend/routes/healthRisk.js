/**
 * Health Risk Routes — Mulabbi Platform v3
 * API endpoints for pilgrim health monitoring.
 */

const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../db/database');
const { authenticate } = require('../middleware/auth');
const { calculateRisk, getRiskAdvice } = require('../services/healthRiskEngine');
const { smartAssign } = require('../services/smartDispatchEngine');
const { aiPost } = require('../services/aiServiceClient');

const router = express.Router();

async function predictHealthRisk(heartRate, temperature, hasChronic) {
    try {
        const prediction = await aiPost('/v1/health/risk', {
            heart_rate: heartRate,
            temperature,
            has_chronic: hasChronic,
        }, 4000);

        return {
            ...prediction,
            advice: prediction.advice || getRiskAdvice(prediction.riskLevel),
        };
    } catch (error) {
        console.warn('[AI Service] Falling back to local health risk engine:', error.message);
        const localResult = calculateRisk(heartRate, temperature, hasChronic);
        return {
            ...localResult,
            advice: getRiskAdvice(localResult.riskLevel),
        };
    }
}

// GET /api/health
// Simple health-check style response (helps students/testers verify routing).
router.get('/', (req, res) => {
    res.json({ status: 'ok', service: 'health-risk' });
});

/**
 * POST /api/health/reading
 * Submit a health reading (heart rate + temperature).
 * Automatically calculates risk score and stores it.
 * If risk is HIGH (3), auto-creates an SOS incident and dispatches volunteer.
 */
router.post('/reading', authenticate, async (req, res) => {
    try {
        const db = getDb();
        const { heart_rate, temperature, has_chronic, latitude, longitude, spo2, device_id } = req.body;

        if (heart_rate == null || temperature == null) {
            return res.status(400).json({ error: 'heart_rate and temperature are required' });
        }

        // Get pilgrim profile
        const pilgrim = db.prepare('SELECT id FROM Pilgrims WHERE user_id = ?').get(req.user.userId);
        if (!pilgrim) {
            return res.status(403).json({ error: 'Only pilgrims can submit health readings' });
        }

        // Calculate risk using the health risk engine
        const chronicFlag = has_chronic ? 1 : 0;
        const result = await predictHealthRisk(heart_rate, temperature, chronicFlag);
        const advice = result.advice;

        // Store the reading
        const readingId = uuidv4();
        db.prepare(`
            INSERT INTO Health_Readings (id, pilgrim_id, heart_rate, temperature, has_chronic, hr_normalized, temp_normalized, health_score, risk_level, risk_label, recorded_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
        `).run(
            readingId, pilgrim.id,
            heart_rate, temperature, chronicFlag,
            result.normalized.hr, result.normalized.temp,
            result.healthScore, result.riskLevel, result.riskLabel
        );

        // Update pilgrim's current risk level
        db.prepare(`
            UPDATE Pilgrims SET health_risk_level = ? WHERE id = ?
        `).run(result.riskLevel, pilgrim.id);

        let incidentAssignment = null;
        let autoIncidentId = null;

        // If risk level is HIGH (3), auto-dispatch incident
        if (result.riskLevel === 3) {
            const incidentId = uuidv4();
            autoIncidentId = incidentId;
            const lat = latitude || 21.4225;
            const lng = longitude || 39.8262;

            db.prepare(`
                INSERT INTO Incidents (id, pilgrim_id, type, priority, title, description, latitude, longitude, status, created_at, updated_at)
                VALUES (?, ?, 'MEDICAL', 1, 'Health Emergency — Auto-Detected', ?, ?, ?, 'PENDING', datetime('now'), datetime('now'))
            `).run(
                incidentId, pilgrim.id,
                `⚠️ AUTO-ALERT: Pilgrim health critical (HR: ${heart_rate} bpm, Temp: ${temperature}°C, SpO2: ${spo2 || 'N/A'}%). Potential heat stroke detected by IoT monitoring.`,
                lat, lng
            );

            console.log(`🚨 [HealthRisk] HIGH risk detected for pilgrim ${pilgrim.id} — auto-created incident ${incidentId}`);

            // Trigger Smart Dispatch with socket.io from req.io
            const io = req.io;
            incidentAssignment = smartAssign(incidentId, io);

            // Emit health:sos to the pilgrim so their UI auto-switches to SOS mode
            if (io) {
                io.to(`user:${req.user.userId}`).emit('health:sos', {
                    incidentId,
                    riskLevel: result.riskLevel,
                    riskLabel: result.riskLabel,
                    healthScore: result.healthScore,
                    heartRate: heart_rate,
                    temperature: temperature,
                    spo2: spo2 || null,
                    advice,
                    volunteer: incidentAssignment ? {
                        name: incidentAssignment.volunteerName,
                        distance: incidentAssignment.distance,
                        eta: Math.round((incidentAssignment.distance || 500) / 80) + ' min',
                        dispatchScore: incidentAssignment.dispatchScore,
                    } : null,
                    timestamp: new Date().toISOString(),
                });

                // Broadcast new incident to all volunteers
                io.to('role:VOLUNTEER').emit('incident:new', {
                    id: incidentId,
                    type: 'MEDICAL',
                    priority: 1,
                    title: 'Health Emergency — Auto-Detected',
                    description: `Pilgrim health critical (HR: ${heart_rate}, Temp: ${temperature}°C)`,
                    latitude: lat,
                    longitude: lng,
                    status: incidentAssignment ? 'ASSIGNED' : 'PENDING',
                    created_at: new Date().toISOString(),
                    reporter: 'IOT_SYSTEM',
                    healthData: {
                        heartRate: heart_rate,
                        temperature,
                        spo2: spo2 || null,
                        riskLevel: result.riskLevel,
                    }
                });
            }
        }

        res.status(201).json({
            reading: {
                id: readingId,
                heart_rate,
                temperature,
                has_chronic: chronicFlag,
                spo2: spo2 || null,
                device_id: device_id || null,
                healthScore: result.healthScore,
                riskLevel: result.riskLevel,
                riskLabel: result.riskLabel,
                normalized: result.normalized,
            },
            advice,
            incident: incidentAssignment ? {
                dispatched: true,
                incidentId: autoIncidentId,
                taskId: incidentAssignment.taskId,
                volunteer: incidentAssignment.volunteerName,
                distance: incidentAssignment.distance,
                eta: Math.round((incidentAssignment.distance || 500) / 80) + ' min',
            } : null
        });

    } catch (err) {
        console.error('Health reading error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * GET /api/health/current
 * Get the pilgrim's latest health risk level.
 */
router.get('/current', authenticate, (req, res) => {
    try {
        const db = getDb();

        const pilgrim = db.prepare('SELECT id, health_risk_level FROM Pilgrims WHERE user_id = ?').get(req.user.userId);
        if (!pilgrim) {
            return res.status(403).json({ error: 'Only pilgrims can access health data' });
        }

        const latest = db.prepare(`
            SELECT * FROM Health_Readings 
            WHERE pilgrim_id = ? 
            ORDER BY recorded_at DESC LIMIT 1
        `).get(pilgrim.id);

        if (!latest) {
            return res.json({
                hasReading: false,
                riskLevel: 1,
                riskLabel: 'LOW',
                advice: 'No health readings recorded yet. Submit a reading to check your health status.',
            });
        }

        res.json({
            hasReading: true,
            reading: latest,
            advice: getRiskAdvice(latest.risk_level),
        });

    } catch (err) {
        console.error('Get health error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

/**
 * GET /api/health/history
 * Get the pilgrim's health reading history (last 20 readings).
 */
router.get('/history', authenticate, (req, res) => {
    try {
        const db = getDb();

        const pilgrim = db.prepare('SELECT id FROM Pilgrims WHERE user_id = ?').get(req.user.userId);
        if (!pilgrim) {
            return res.status(403).json({ error: 'Only pilgrims can access health data' });
        }

        const readings = db.prepare(`
            SELECT * FROM Health_Readings 
            WHERE pilgrim_id = ? 
            ORDER BY recorded_at DESC LIMIT 20
        `).all(pilgrim.id);

        res.json({ readings });

    } catch (err) {
        console.error('Get health history error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
