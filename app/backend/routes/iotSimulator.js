/**
 * IoT Simulator Route — Mulabbi Platform v4
 * Simulates wearable device data submission (Apple Watch, Fitbit, etc.)
 * This endpoint mimics what a real IoT cloud-to-backend webhook would do.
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
        console.warn('[AI Service] Falling back to local IoT health risk engine:', error.message);
        const localResult = calculateRisk(heartRate, temperature, hasChronic);
        return {
            ...localResult,
            advice: getRiskAdvice(localResult.riskLevel),
        };
    }
}

/**
 * POST /api/health/iot-reading
 * Accept simulated IoT wearable biometric data.
 * Runs the same ML risk scoring + auto-dispatch pipeline.
 */
router.post('/iot-reading', authenticate, async (req, res) => {
    try {
        const db = getDb();
        const {
            heart_rate,
            temperature,
            spo2,
            steps,
            battery,
            device_id,
            has_chronic,
            latitude,
            longitude
        } = req.body;

        if (heart_rate == null || temperature == null) {
            return res.status(400).json({ error: 'heart_rate and temperature are required' });
        }

        // Get pilgrim profile
        const pilgrim = db.prepare('SELECT id FROM Pilgrims WHERE user_id = ?').get(req.user.userId);
        if (!pilgrim) {
            return res.status(403).json({ error: 'Only pilgrims can submit health readings' });
        }

        // Run ML risk engine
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
        db.prepare('UPDATE Pilgrims SET health_risk_level = ? WHERE id = ?').run(result.riskLevel, pilgrim.id);

        let incidentAssignment = null;
        let autoIncidentId = null;
        const io = req.io;

        // HIGH risk → auto-create incident + dispatch
        if (result.riskLevel === 3) {
            const incidentId = uuidv4();
            autoIncidentId = incidentId;
            const lat = latitude || 21.4225;
            const lng = longitude || 39.8262;

            db.prepare(`
                INSERT INTO Incidents (id, pilgrim_id, type, priority, title, description, latitude, longitude, status, created_at, updated_at)
                VALUES (?, ?, 'MEDICAL', 1, 'Health Emergency — IoT Auto-Detected', ?, ?, ?, 'PENDING', datetime('now'), datetime('now'))
            `).run(
                incidentId, pilgrim.id,
                `⚠️ IoT AUTO-ALERT: Wearable device ${device_id || 'unknown'} detected critical vitals (HR: ${heart_rate} bpm, Temp: ${temperature}°C, SpO2: ${spo2 || 'N/A'}%). Immediate intervention required.`,
                lat, lng
            );

            console.log(`🚨 [IoT] HIGH risk from device ${device_id || 'unknown'} for pilgrim ${pilgrim.id} — incident ${incidentId}`);

            // Smart Dispatch
            incidentAssignment = smartAssign(incidentId, io);

            // Push health:sos to pilgrim's UI
            if (io) {
                io.to(`user:${req.user.userId}`).emit('health:sos', {
                    incidentId,
                    source: 'IOT_WEARABLE',
                    deviceId: device_id || null,
                    riskLevel: result.riskLevel,
                    riskLabel: result.riskLabel,
                    healthScore: result.healthScore,
                    heartRate: heart_rate,
                    temperature,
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

                // Broadcast to volunteers
                io.to('role:VOLUNTEER').emit('incident:new', {
                    id: incidentId,
                    type: 'MEDICAL',
                    priority: 1,
                    title: 'Health Emergency — IoT Auto-Detected',
                    description: `Wearable alert: HR ${heart_rate} bpm, Temp ${temperature}°C`,
                    latitude: lat,
                    longitude: lng,
                    status: incidentAssignment ? 'ASSIGNED' : 'PENDING',
                    created_at: new Date().toISOString(),
                    reporter: 'IOT_SYSTEM',
                    healthData: { heartRate: heart_rate, temperature, spo2, riskLevel: result.riskLevel }
                });
            }
        }

        res.status(201).json({
            source: 'iot',
            deviceId: device_id || null,
            reading: {
                id: readingId,
                heart_rate,
                temperature,
                spo2: spo2 || null,
                steps: steps || null,
                battery: battery || null,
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
            } : null,
        });

    } catch (err) {
        console.error('IoT reading error:', err);
        res.status(500).json({ error: 'Internal server error' });
    }
});

module.exports = router;
