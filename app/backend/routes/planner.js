const express = require('express');
const router = express.Router();
const cors = require('cors');
const { generatePlannerRecommendation } = require('../services/siteIntelligence');
const { aiPost } = require('../services/aiServiceClient');

async function generatePlannerViaAi(path, payload) {
  try {
    return await aiPost(path, payload, 7000);
  } catch (error) {
    console.warn('[AI Service] Falling back to local planner engine:', error.message);
    const recommendation = generatePlannerRecommendation(payload);
    return {
      success: true,
      weather: recommendation.weather,
      prayerSchedule: recommendation.prayerSchedule,
      disruption: recommendation.disruption,
      guide: recommendation.guide,
      itineraryDays: recommendation.itineraryDays,
      transportPlan: recommendation.transportPlan,
      plan: recommendation.plan,
    };
  }
}

function normalizePreferences(preferences) {
  if (Array.isArray(preferences)) {
    return preferences.filter(Boolean);
  }

  if (preferences && typeof preferences === 'object') {
    return Object.entries(preferences)
      .filter(([, value]) => Boolean(value))
      .map(([key]) => key);
  }

  return [];
}

/**
 * POST /api/planner/generate
 * Body: { rituals: ['tawaf', 'sai'], preferences: ['heat', 'crowd'] }
 */
router.post('/generate', cors(), async (req, res) => {
  try {
    const {
      rituals,
      preferences,
      days,
      planDate,
      hotelName,
      transportMode,
      disruption,
      journeyType,
      currentStage,
      currentLocation,
      planningStyle,
    } = req.body;

    if ((!Array.isArray(rituals) || rituals.length === 0) && !journeyType) {
      return res.status(400).json({ error: 'Either a journey type or rituals array is required' });
    }

    const response = await generatePlannerViaAi('/v1/planner/generate', {
      rituals,
      preferences: normalizePreferences(preferences),
      days,
      planDate,
      hotelName,
      transportMode,
      disruption,
      journeyType,
      currentStage,
      currentLocation,
      planningStyle,
    });

    res.json(response);
  } catch (error) {
    console.error('Error generating plan:', error);
    res.status(500).json({ error: 'Failed to generate plan' });
  }
});

router.post('/replan', cors(), async (req, res) => {
  try {
    const {
      rituals,
      preferences,
      days,
      planDate,
      hotelName,
      transportMode,
      disruption,
      journeyType,
      currentStage,
      currentLocation,
      planningStyle,
    } = req.body;

    if ((!Array.isArray(rituals) || rituals.length === 0) && !journeyType) {
      return res.status(400).json({ error: 'Either a journey type or rituals array is required for replanning' });
    }

    const response = await generatePlannerViaAi('/v1/planner/replan', {
      rituals,
      preferences: normalizePreferences(preferences),
      days,
      planDate,
      hotelName,
      transportMode,
      disruption: disruption || 'crowd',
      journeyType,
      currentStage,
      currentLocation,
      planningStyle,
    });

    res.json(response);
  } catch (error) {
    console.error('Error replanning itinerary:', error);
    res.status(500).json({ error: 'Failed to replan itinerary' });
  }
});

module.exports = router;
