const express = require('express');
const router = express.Router();
const {
  ZONES,
  getWeatherSnapshot,
  getZoneStatus,
  getHeatmap,
  getCrowdForecast,
  getZoneMeta,
} = require('../services/siteIntelligence');
const { aiGet } = require('../services/aiServiceClient');

// GET /api/crowd/heatmap
router.get('/heatmap', async (req, res) => {
  try {
    const response = await aiGet('/v1/crowd/heatmap');
    return res.json(response);
  } catch (error) {
    console.warn('[AI Service] Falling back to local crowd heatmap:', error.message);
    const points = getHeatmap();
    return res.json({ points });
  }
});

// GET /api/crowd/summary?lat=..&lng=..
router.get('/summary', async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return res.json({
      risk: 'MEDIUM',
      score: 0.5,
      weather: getWeatherSnapshot(),
      note: 'No location provided; returning default crowd summary.',
    });
  }

  try {
    const response = await aiGet('/v1/crowd/summary', { lat, lng });
    return res.json(response);
  } catch (error) {
    console.warn('[AI Service] Falling back to local crowd summary:', error.message);

    const statuses = getZoneStatus();
    const nearest = statuses.reduce((best, current) => {
      const zone = getZoneMeta(current.zoneId);
      const currentDistance = Math.hypot(zone.center.lat - lat, zone.center.lng - lng);
      if (!best) return { status: current, distance: currentDistance };
      return currentDistance < best.distance ? { status: current, distance: currentDistance } : best;
    }, null);

    const score = nearest ? nearest.status.density / 100 : 0.5;
    const risk = nearest ? nearest.status.riskLevel : 'MEDIUM';

    return res.json({
      risk,
      score,
      nearestZone: nearest ? nearest.status.zoneId : null,
      weather: getWeatherSnapshot(),
    });
  }
});

// GET /api/crowd/status
router.get('/status', async (req, res) => {
  try {
    const response = await aiGet('/v1/crowd/status');
    return res.json(response);
  } catch (error) {
    console.warn('[AI Service] Falling back to local crowd status:', error.message);
    return res.json({
      zones: ZONES,
      weather: getWeatherSnapshot(),
      data: getZoneStatus(),
    });
  }
});

// GET /api/crowd/forecast/:zoneId
router.get('/forecast/:zoneId', async (req, res) => {
  try {
    const response = await aiGet(`/v1/crowd/forecast/${encodeURIComponent(req.params.zoneId)}`);
    return res.json(response);
  } catch (error) {
    console.warn('[AI Service] Falling back to local crowd forecast:', error.message);
    const forecast = getCrowdForecast(req.params.zoneId);
    if (!forecast) {
      return res.status(404).json({ error: 'Zone not found' });
    }
    return res.json(forecast);
  }
});

module.exports = router;
