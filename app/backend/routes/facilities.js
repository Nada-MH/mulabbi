const express = require('express');
const { listFacilities, findNearestFacilities } = require('../services/facilityService');

const router = express.Router();

router.get('/', (req, res) => {
    try {
        const { category = 'all' } = req.query;
        const facilities = listFacilities({ category });
        res.json({ facilities, count: facilities.length });
    } catch (error) {
        console.error('List facilities error:', error);
        res.status(500).json({ error: 'Failed to load facilities' });
    }
});

router.get('/nearest', (req, res) => {
    try {
        const lat = Number(req.query.lat);
        const lng = Number(req.query.lng);
        const category = req.query.category || 'all';
        const mode = req.query.mode === 'driving' ? 'driving' : 'walking';
        const limit = Number(req.query.limit || 3);
        const avoidCrowd = String(req.query.avoidCrowd).toLowerCase() === 'true';
        const wheelchair = String(req.query.wheelchair).toLowerCase() === 'true';
        const emergency = String(req.query.emergency).toLowerCase() === 'true';

        if (Number.isNaN(lat) || Number.isNaN(lng)) {
            return res.status(400).json({ error: 'Valid lat and lng are required' });
        }

        const facilities = findNearestFacilities(
            { lat, lng },
            { category, mode, limit, avoidCrowd, wheelchair, emergency }
        );

        res.json({
            origin: { lat, lng },
            facilities,
            nearest: facilities[0] || null,
        });
    } catch (error) {
        console.error('Nearest facility error:', error);
        res.status(500).json({ error: 'Failed to locate nearby facilities' });
    }
});

module.exports = router;
