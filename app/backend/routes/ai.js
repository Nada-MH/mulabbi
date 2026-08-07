const express = require('express');
const { aiPost } = require('../services/aiServiceClient');

const router = express.Router();

router.post('/chat', async (req, res) => {
    try {
        const { messages, model, temperature, max_tokens } = req.body || {};

        if (!Array.isArray(messages) || messages.length === 0) {
            return res.status(400).json({ error: 'messages array is required' });
        }

        const response = await aiPost('/v1/ai/chat', {
            messages,
            model,
            temperature,
            max_tokens,
        }, 20000);

        res.json(response);
    } catch (error) {
        console.error('AI chat route error:', error);
        res.status(error.status || 503).json({
            error: error.data?.error || error.data?.detail || error.message || 'Failed to reach AI chat service',
        });
    }
});

router.post('/vision', async (req, res) => {
    try {
        const { messages, model, temperature, max_tokens } = req.body || {};

        if (!Array.isArray(messages) || messages.length === 0) {
            return res.status(400).json({ error: 'messages array is required' });
        }

        const response = await aiPost('/v1/ai/vision', {
            messages,
            model,
            temperature,
            max_tokens,
        }, 30000);

        res.json(response);
    } catch (error) {
        console.error('AI vision route error:', error);
        res.status(error.status || 503).json({
            error: error.data?.error || error.data?.detail || error.message || 'Failed to reach AI vision service',
        });
    }
});

module.exports = router;
