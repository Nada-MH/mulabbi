const ZONES = [
  { id: 'mataf_ground', type: 'MATAF', label: 'G', nameEn: 'Mataf Ground Floor', nameAr: 'Mataf Ground Floor', totalCapacity: 30000, rituals: ['tawaf', 'prayer'], gates: ['79', '84', '89'], center: { lat: 21.4225, lng: 39.8262 }, walkingPenalty: 0.85, shadeLevel: 0.45 },
  { id: 'mataf_first', type: 'MATAF', label: '1', nameEn: 'Mataf First Floor', nameAr: 'Mataf First Floor', totalCapacity: 40000, rituals: ['tawaf', 'prayer'], gates: ['12', '14', '18'], center: { lat: 21.4229, lng: 39.8268 }, walkingPenalty: 0.7, shadeLevel: 0.65 },
  { id: 'mataf_roof', type: 'MATAF', label: '2', nameEn: 'Mataf Roof', nameAr: 'Mataf Roof', totalCapacity: 37000, rituals: ['tawaf', 'prayer'], gates: ['Escalator 3', 'Stairs 5'], center: { lat: 21.4233, lng: 39.8271 }, walkingPenalty: 0.55, shadeLevel: 0.2 },
  { id: 'safa_hill', type: 'ACCESS', label: 'S', nameEn: 'Safa', nameAr: 'Safa', totalCapacity: 14000, rituals: ['sai'], gates: ['Safa Gate'], center: { lat: 21.4235, lng: 39.8272 }, walkingPenalty: 0.82, shadeLevel: 0.58, densityBias: 12 },
  { id: 'marwa_hill', type: 'ACCESS', label: 'M', nameEn: 'Marwa', nameAr: 'Marwa', totalCapacity: 14000, rituals: ['sai'], gates: ['Marwah Gate'], center: { lat: 21.4246, lng: 39.8274 }, walkingPenalty: 0.82, shadeLevel: 0.56, densityBias: 12 },
  { id: 'masaa_ground', type: 'MASAA', label: 'G', nameEn: 'Masaa Ground Floor', nameAr: 'Masaa Ground Floor', totalCapacity: 35000, rituals: ['sai'], gates: ['Safa Gate', 'Marwah Gate'], center: { lat: 21.4237, lng: 39.8274 }, walkingPenalty: 0.9, shadeLevel: 0.55 },
  { id: 'masaa_first', type: 'MASAA', label: '1', nameEn: 'Masaa First Floor', nameAr: 'Masaa First Floor', totalCapacity: 40000, rituals: ['sai'], gates: ['Bridge A', 'Bridge B'], center: { lat: 21.4239, lng: 39.8279 }, walkingPenalty: 0.7, shadeLevel: 0.7 },
  { id: 'masaa_second', type: 'MASAA', label: '2', nameEn: 'Masaa Second Floor', nameAr: 'Masaa Second Floor', totalCapacity: 25000, rituals: ['sai'], gates: ['Bridge C', 'Lift 2'], center: { lat: 21.4241, lng: 39.8282 }, walkingPenalty: 0.65, shadeLevel: 0.75 },
  { id: 'masaa_roof', type: 'MASAA', label: '3', nameEn: 'Masaa Roof', nameAr: 'Masaa Roof', totalCapacity: 18000, rituals: ['sai'], gates: ['Roof Ramp', 'Lift 4'], center: { lat: 21.4244, lng: 39.8286 }, walkingPenalty: 0.5, shadeLevel: 0.25 },
  { id: 'king_fahd_gate', type: 'ACCESS', label: 'KF', nameEn: 'King Fahd Gate', nameAr: 'King Fahd Gate', totalCapacity: 18000, rituals: ['entry', 'exit'], gates: ['79', '80', '81'], center: { lat: 21.4215, lng: 39.8255 }, walkingPenalty: 0.88, shadeLevel: 0.34, densityBias: 8 },
  { id: 'king_abdulaziz_gate', type: 'ACCESS', label: 'KA', nameEn: 'King Abdulaziz Gate', nameAr: 'King Abdulaziz Gate', totalCapacity: 18000, rituals: ['entry', 'exit'], gates: ['1', '2', '3'], center: { lat: 21.4211, lng: 39.8266 }, walkingPenalty: 0.84, shadeLevel: 0.32, densityBias: 10 },
];

const PRAYER_TIMES = { fajr: 5.0, dhuhr: 12.5, asr: 15.75, maghrib: 18.25, isha: 19.75 };

const RITUALS = {
  tawaf: { title: 'Tawaf', baseDuration: 90, preferredZoneType: 'MATAF' },
  sai: { title: "Sa'i", baseDuration: 45, preferredZoneType: 'MASAA' },
  ziyarat: { title: 'Ziyarat', baseDuration: 180, preferredZoneType: null },
  rami: { title: 'Rami (Stoning)', baseDuration: 120, preferredZoneType: null },
  prayer: { title: 'Congregational Prayer', baseDuration: 30, preferredZoneType: 'MATAF' },
};

const EXTERNAL_SITES = {
  ziyarat: { location: 'Historic Makkah Ziyarat Circuit', zoneId: 'ziyarat-route', accessGates: ['Ajyad Transport Hub'], transportMode: 'shuttle' },
  rami: { location: 'Jamarat Bridge', zoneId: 'zone-jamarat', accessGates: ['Mina Shuttle Gate'], transportMode: 'shuttle' },
};

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function round(value, places = 0) {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

function formatTime(hourFloat) {
  const normalized = ((hourFloat % 24) + 24) % 24;
  const hour = Math.floor(normalized);
  const minutes = Math.round((normalized - hour) * 60);
  const date = new Date();
  date.setHours(hour, minutes, 0, 0);
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function parseHourLabel(label) {
  if (!label) return 0;
  const [rawTime, rawMeridiem] = label.split(' ');
  let [hours, minutes] = rawTime.split(':').map(Number);
  const meridiem = rawMeridiem?.toUpperCase();
  if (meridiem === 'PM' && hours < 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  return hours + ((minutes || 0) / 60);
}

function formatDuration(minutes) {
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60);
    const restMinutes = minutes % 60;
    return `${hours}h${restMinutes ? ` ${restMinutes}m` : ''}`;
  }
  return `${minutes}m`;
}

function normalizeHour(hour) {
  return ((hour % 24) + 24) % 24;
}

function parsePlannerDate(value) {
  if (!value) {
    return new Date();
  }

  const parsed = new Date(`${value}T12:00:00`);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

function solarHourAngle(latitudeRad, declinationRad, altitudeDeg) {
  const altitudeRad = altitudeDeg * (Math.PI / 180);
  const denominator = Math.cos(latitudeRad) * Math.cos(declinationRad);
  if (Math.abs(denominator) < 0.000001) {
    return Math.PI / 2;
  }

  const numerator = Math.sin(altitudeRad) - (Math.sin(latitudeRad) * Math.sin(declinationRad));
  return Math.acos(clamp(numerator / denominator, -1, 1));
}

function estimateMakkahPrayerHours(planDate) {
  const latitudeRad = 21.3891 * (Math.PI / 180);
  const longitude = 39.8579;
  const timezoneOffset = 3;
  const start = new Date(planDate.getFullYear(), 0, 0);
  const diff = planDate - start;
  const oneDay = 1000 * 60 * 60 * 24;
  const dayOfYear = Math.floor(diff / oneDay);

  const b = ((360 / 365) * (dayOfYear - 81)) * (Math.PI / 180);
  const equationOfTime = (9.87 * Math.sin(2 * b)) - (7.53 * Math.cos(b)) - (1.5 * Math.sin(b));
  const declinationRad = (23.45 * Math.sin(((360 / 365) * (284 + dayOfYear)) * (Math.PI / 180))) * (Math.PI / 180);

  const solarNoon = 12 + timezoneOffset - (longitude / 15) - (equationOfTime / 60);
  const sunriseAngle = solarHourAngle(latitudeRad, declinationRad, -0.833);
  const fajrAngle = solarHourAngle(latitudeRad, declinationRad, -18);
  const ishaAngle = solarHourAngle(latitudeRad, declinationRad, -17);
  const asrAltitudeDeg = Math.atan(1 / (1 + Math.tan(Math.abs(latitudeRad - declinationRad)))) * (180 / Math.PI);
  const asrAngle = solarHourAngle(latitudeRad, declinationRad, asrAltitudeDeg);

  const sunrise = solarNoon - ((sunriseAngle * 180 / Math.PI) / 15);
  const sunset = solarNoon + ((sunriseAngle * 180 / Math.PI) / 15);
  const prayerHours = {
    fajr: normalizeHour(solarNoon - ((fajrAngle * 180 / Math.PI) / 15)),
    dhuhr: normalizeHour(solarNoon + 0.08),
    asr: normalizeHour(solarNoon + ((asrAngle * 180 / Math.PI) / 15)),
    maghrib: normalizeHour(sunset),
    isha: normalizeHour(solarNoon + ((ishaAngle * 180 / Math.PI) / 15)),
    sunrise: normalizeHour(sunrise),
  };

  if (prayerHours.asr <= prayerHours.dhuhr) {
    prayerHours.asr = normalizeHour(prayerHours.dhuhr + 3.1);
  }
  if (prayerHours.isha <= prayerHours.maghrib) {
    prayerHours.isha = normalizeHour(prayerHours.maghrib + 1.25);
  }
  if (prayerHours.fajr >= sunrise) {
    prayerHours.fajr = normalizeHour(sunrise - 1.3);
  }

  return prayerHours;
}

function getWeatherSnapshot(date = new Date()) {
  const hour = date.getHours() + (date.getMinutes() / 60);
  const solarPeak = Math.max(0, Math.sin(((hour - 6) / 12) * Math.PI));
  const tempC = round(26 + (17 * solarPeak), 1);
  const feelsLikeC = round(tempC + (solarPeak * 2.5), 1);
  const humidity = round(58 - (solarPeak * 18));
  const windKph = round(11 + (Math.cos((hour / 24) * Math.PI * 2) * 4), 1);
  const risk = feelsLikeC >= 42 ? 'EXTREME' : feelsLikeC >= 38 ? 'HIGH' : feelsLikeC >= 33 ? 'MODERATE' : 'LOW';

  return {
    timestamp: date.toISOString(),
    tempC,
    feelsLikeC,
    humidity,
    windKph,
    risk,
    summary: risk === 'EXTREME'
      ? 'Extreme heat exposure likely in open areas.'
      : risk === 'HIGH'
        ? 'High heat load. Shade and hydration recommended.'
        : risk === 'MODERATE'
          ? 'Warm conditions with manageable heat stress.'
          : 'Comfortable conditions for outdoor movement.',
  };
}

function getPrayerIntensity(hour, prayerHours = PRAYER_TIMES) {
  return Object.values(prayerHours).reduce((max, prayerHour) => {
    const diff = Math.abs(hour - prayerHour);
    if (diff > 2) return max;
    return Math.max(max, 1 - (diff / 2));
  }, 0);
}

function getPrayerSchedule(planDate = new Date()) {
  const prayerHours = estimateMakkahPrayerHours(planDate);
  return ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'].map((key) => ({
    key,
    label: key.charAt(0).toUpperCase() + key.slice(1),
    hour: prayerHours[key],
    time: formatTime(prayerHours[key]),
  }));
}

function findPrayerNearHour(hour, prayerSchedule = getPrayerSchedule()) {
  return prayerSchedule.find((prayer) => Math.abs(prayer.hour - hour) <= 1.25) || null;
}

function findPrayersInWindow(startHour, endHour, usedKeys = new Set(), prayerSchedule = getPrayerSchedule()) {
  return prayerSchedule.filter((prayer) => {
    if (usedKeys.has(prayer.key)) return false;
    if (endHour >= startHour) {
      return prayer.hour >= startHour && prayer.hour <= endHour;
    }
    return prayer.hour >= startHour || prayer.hour <= endHour;
  });
}

function getZoneMeta(zoneId) {
  return ZONES.find((zone) => zone.id === zoneId) || null;
}

function scoreZoneDensity(zone, hour) {
  const prayerIntensity = getPrayerIntensity(hour);
  const weather = getWeatherSnapshot(new Date(new Date().setHours(Math.floor(hour), Math.round((hour % 1) * 60), 0, 0)));
  const typeBias = zone.type === 'MATAF' ? 9 : 0;
  const levelBias = zone.label === 'G' ? 16 : zone.label === '1' ? 6 : zone.label === '2' ? -4 : -10;
  const zoneBias = zone.densityBias || 0;
  const heatShift = (weather.feelsLikeC - 30) * (1 - zone.shadeLevel) * 0.9;
  return clamp(28 + (prayerIntensity * 42) + typeBias + levelBias + zoneBias + heatShift, 8, 98);
}

function getRiskLevel(density) {
  if (density >= 95) return 'CRITICAL';
  if (density >= 88) return 'HIGH';
  if (density >= 70) return 'MEDIUM';
  return 'LOW';
}

function getTrend(currentDensity, nextDensity) {
  if (nextDensity >= currentDensity + 4) return 'increasing';
  if (nextDensity <= currentDensity - 4) return 'decreasing';
  return 'stable';
}

function estimateCompletionTime(zone, density) {
  const base = zone.type === 'MATAF' ? 48 : 42;
  return Math.round(base * (1 + (density / 100)));
}

function getZoneStatus(date = new Date()) {
  const hour = date.getHours() + (date.getMinutes() / 60);
  const weather = getWeatherSnapshot(date);

  return ZONES.map((zone) => {
    const density = round(scoreZoneDensity(zone, hour), 1);
    const count = Math.round(zone.totalCapacity * (density / 100));
    const nextDensity = round(scoreZoneDensity(zone, hour + 1), 1);
    return {
      zoneId: zone.id,
      count,
      capacity: zone.totalCapacity,
      density,
      riskLevel: getRiskLevel(density),
      lastUpdated: date.toISOString(),
      trend: getTrend(density, nextDensity),
      estimatedTime: estimateCompletionTime(zone, density),
      accessGates: zone.gates,
      weatherRisk: weather.risk,
      recommendation: density >= 90 ? 'Avoid this zone unless necessary.' : density >= 75 ? 'Expect moderate delays and slower movement.' : 'Suitable for smoother movement right now.',
    };
  });
}

function getHeatmap(date = new Date()) {
  return getZoneStatus(date).map((status) => {
    const zone = getZoneMeta(status.zoneId);
    return { lat: zone.center.lat, lng: zone.center.lng, w: round(status.density / 100, 2), zoneId: status.zoneId };
  });
}

function getCrowdForecast(zoneId, date = new Date()) {
  const zone = getZoneMeta(zoneId);
  if (!zone) return null;

  const history = [];
  const forecast = [];
  for (let i = -12; i <= 0; i += 1) {
    const pointDate = new Date(date.getTime() + (i * 60 * 60 * 1000));
    const hour = pointDate.getHours() + (pointDate.getMinutes() / 60);
    history.push({ time: pointDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), timestamp: pointDate.getTime(), value: round(scoreZoneDensity(zone, hour)) });
  }
  for (let i = 1; i <= 6; i += 1) {
    const pointDate = new Date(date.getTime() + (i * 60 * 60 * 1000));
    const hour = pointDate.getHours() + (pointDate.getMinutes() / 60);
    forecast.push({ time: pointDate.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), timestamp: pointDate.getTime(), value: round(scoreZoneDensity(zone, hour)) });
  }

  const currentDensity = history[history.length - 1].value;
  const trend = getTrend(currentDensity, forecast[0].value);
  const peak = [...history, ...forecast].reduce((best, item) => item.value > best.value ? item : best, history[0]);
  const weather = getWeatherSnapshot(date);

  return {
    zoneId,
    currentDensity,
    trend,
    history,
    forecast,
    peakTime: peak.time,
    weather,
    recommendation: weather.risk === 'EXTREME' && zone.shadeLevel < 0.5 ? 'Use this area only if necessary during peak heat.' : currentDensity >= 85 ? 'Consider delaying your route or choosing an upper level.' : 'Conditions are currently manageable.',
  };
}

function getBestZonesForRitual(ritualId, preferences = [], date = new Date()) {
  const ritual = RITUALS[ritualId];
  const weather = getWeatherSnapshot(date);

  return ZONES
    .filter((zone) => !ritual.preferredZoneType || zone.type === ritual.preferredZoneType)
    .map((zone) => {
      const density = scoreZoneDensity(zone, date.getHours() + (date.getMinutes() / 60));
      const heatPenalty = preferences.includes('heat') ? ((weather.feelsLikeC - 28) * (1 - zone.shadeLevel)) : 0;
      const crowdPenalty = preferences.includes('crowd') ? density : density * 0.5;
      const walkingPenalty = preferences.includes('walking') ? ((1 - zone.walkingPenalty) * 25) : 0;
      return { zone, density: round(density, 1), totalScore: round(crowdPenalty + heatPenalty + walkingPenalty, 2) };
    })
    .sort((a, b) => a.totalScore - b.totalScore);
}

const JOURNEY_TEMPLATES = {
  UMRAH: {
    title: 'Complete Umrah',
    sequence: ['ihram', 'travel_haram', 'tawaf', 'sai', 'trim', 'return_hotel'],
    stages: {
      before_ihram: { label: 'Before Ihram', completed: [] },
      in_ihram: { label: 'Already in Ihram', completed: ['ihram'] },
      at_haram: { label: 'At Al-Haram and ready', completed: ['ihram', 'travel_haram'] },
      tawaf_done: { label: 'Tawaf already done', completed: ['ihram', 'travel_haram', 'tawaf'] },
      sai_done: { label: 'Sa\'i already done', completed: ['ihram', 'travel_haram', 'tawaf', 'sai'] },
    },
  },
  CONTINUE_UMRAH: {
    title: 'Continue Umrah',
    sequence: ['ihram', 'travel_haram', 'tawaf', 'sai', 'trim', 'return_hotel'],
    stages: {
      in_ihram: { label: 'Already in Ihram', completed: ['ihram'] },
      at_haram: { label: 'At Al-Haram and ready', completed: ['ihram', 'travel_haram'] },
      tawaf_done: { label: 'Tawaf already done', completed: ['ihram', 'travel_haram', 'tawaf'] },
      sai_done: { label: 'Sa\'i already done', completed: ['ihram', 'travel_haram', 'tawaf', 'sai'] },
    },
  },
  RAMI_DAY: {
    title: 'Rami Day',
    sequence: ['leave_hotel', 'travel_mina', 'rami', 'return_hotel'],
    stages: {
      hotel: { label: 'Still at hotel', completed: [] },
      on_route: { label: 'Already on the way', completed: ['leave_hotel'] },
      at_mina: { label: 'Already at Mina / Jamarat', completed: ['leave_hotel', 'travel_mina'] },
      rami_done: { label: 'Rami already completed', completed: ['leave_hotel', 'travel_mina', 'rami'] },
    },
  },
  ZIYARAT_DAY: {
    title: 'Ziyarat Day',
    sequence: ['leave_hotel', 'travel_ziyarat', 'ziyarat', 'return_hotel'],
    stages: {
      hotel: { label: 'Still at hotel', completed: [] },
      on_route: { label: 'Already on the way', completed: ['leave_hotel'] },
      at_site: { label: 'Already at the site', completed: ['leave_hotel', 'travel_ziyarat'] },
      ziyarat_done: { label: 'Ziyarat already completed', completed: ['leave_hotel', 'travel_ziyarat', 'ziyarat'] },
    },
  },
  PRAYER_RECOVERY: {
    title: 'Prayer and Recovery Window',
    sequence: ['leave_hotel', 'prayer', 'recovery', 'return_hotel'],
    stages: {
      before_prayer: { label: 'Need the next prayer plan', completed: [] },
      after_prayer: { label: 'Prayer already done', completed: ['leave_hotel', 'prayer'] },
      recovery_done: { label: 'Ready to return', completed: ['leave_hotel', 'prayer', 'recovery'] },
    },
  },
};

const STEP_LIBRARY = {
  ihram: {
    ritualKey: 'ihram',
    kind: 'ritual',
    title: 'Confirm Ihram and intention',
    location: 'Accommodation / Miqat preparation point',
    baseDuration: 25,
    guidance: 'This is the right next step before heading to the Haram, so you do not arrive and then need to backtrack.',
  },
  leave_hotel: {
    ritualKey: 'departure',
    kind: 'departure',
    title: 'Leave accommodation',
    location: 'Accommodation lobby',
    baseDuration: 15,
    guidance: 'Leaving with a fixed departure window makes the route, prayer timing, and return plan realistic.',
  },
  travel_haram: {
    ritualKey: 'transport',
    kind: 'transport',
    title: 'Travel to Al-Haram',
    location: 'Accommodation to Al-Haram outer gate',
    baseDuration: 30,
    guidance: 'Travel is separated so the next ritual starts only after you have actually reached the right zone.',
    transportDestination: 'Al-Haram outer gate',
  },
  travel_mina: {
    ritualKey: 'transport',
    kind: 'transport',
    title: 'Transfer to Mina / Jamarat',
    location: 'Accommodation to Jamarat Bridge',
    baseDuration: 40,
    guidance: 'This transfer is handled as its own block because Mina movement usually needs a dedicated shuttle or bus window.',
    transportDestination: 'Jamarat Bridge',
  },
  travel_ziyarat: {
    ritualKey: 'transport',
    kind: 'transport',
    title: 'Transfer to Ziyarat route',
    location: 'Accommodation to Ziyarat circuit',
    baseDuration: 35,
    guidance: 'The itinerary schedules a dedicated transfer so the visit does not compete with your main ritual window.',
    transportDestination: 'Historic Makkah Ziyarat Circuit',
  },
  tawaf: {
    ritualKey: 'tawaf',
    kind: 'ritual',
    title: 'Perform Tawaf',
    baseDuration: 90,
    zoneType: 'MATAF',
    guidance: 'The planner chooses the least disruptive Mataf level and gate instead of simply repeating that Tawaf is required.',
  },
  sai: {
    ritualKey: 'sai',
    kind: 'ritual',
    title: 'Perform Sa\'i',
    baseDuration: 45,
    zoneType: 'MASAA',
    guidance: 'This is placed after Tawaf with the best Masaa level and a realistic walking/heat recommendation.',
  },
  trim: {
    ritualKey: 'trim',
    kind: 'ritual',
    title: 'Trim hair and exit Ihram',
    location: 'Licensed barber / service point',
    baseDuration: 20,
    guidance: 'The app treats exit from Ihram as a real next action, not just an implied checkbox.',
  },
  rami: {
    ritualKey: 'rami',
    kind: 'ritual',
    title: 'Complete Rami at Jamarat',
    location: 'Jamarat Bridge',
    baseDuration: 120,
    guidance: 'This is scheduled as the central task of the day with transport and heat-aware timing around it.',
  },
  ziyarat: {
    ritualKey: 'ziyarat',
    kind: 'ritual',
    title: 'Follow the Ziyarat visit route',
    location: 'Historic Makkah Ziyarat Circuit',
    baseDuration: 180,
    guidance: 'The visit is treated as a route with its own transport window so the day has a beginning, middle, and return.',
  },
  prayer: {
    ritualKey: 'prayer',
    kind: 'ritual',
    title: 'Attend the next congregational prayer',
    baseDuration: 30,
    zoneType: 'MATAF',
    guidance: 'Prayer is planned as a real anchor in the day so other blocks do not collide with worship time.',
  },
  recovery: {
    ritualKey: 'recovery',
    kind: 'rest',
    title: 'Cooling, hydration, and recovery break',
    location: 'Shaded rest zone',
    baseDuration: 45,
    guidance: 'Recovery is added as a useful action when the safest next step is to pause, cool down, and reset.',
  },
  return_hotel: {
    ritualKey: 'return',
    kind: 'return',
    title: 'Return to accommodation',
    location: 'Accommodation',
    baseDuration: 30,
    guidance: 'The day closes with a real return window so the plan knows when you should head back instead of ending in the middle of nowhere.',
  },
};

function getDisruptionProfile(disruption) {
  switch (disruption) {
    case 'crowd':
      return { label: 'Crowd surge reported', addedPreferences: ['crowd'], pushHours: 1.5, restBias: 0.5 };
    case 'heat':
      return { label: 'Extreme heat advisory', addedPreferences: ['heat'], pushHours: 2, restBias: 1 };
    case 'incident':
      return { label: 'Operational disruption nearby', addedPreferences: ['crowd', 'walking'], pushHours: 1, restBias: 0.75 };
    default:
      return { label: null, addedPreferences: [], pushHours: 0, restBias: 0 };
  }
}

function normalizePreferences(preferences = [], disruption = null) {
  const disruptionProfile = getDisruptionProfile(disruption);
  return [...new Set([...(preferences || []), ...disruptionProfile.addedPreferences])];
}

function buildTransportBlock({ day, startHour, from, to, mode, reason, status = 'pending' }) {
  const duration = mode === 'bus' ? 45 : mode === 'walking' ? 20 : 35;
  return {
    id: `transport-${day}-${Math.round(startHour * 100)}`,
    ritual_key: 'transport',
    kind: 'transport',
    status,
    title: `${mode === 'bus' ? 'Bus Transfer' : mode === 'walking' ? 'Walk Transfer' : 'Shuttle Transfer'}`,
    time: formatTime(startHour),
    recommendedWindow: `${formatTime(startHour)} - ${formatTime(startHour + (duration / 60))}`,
    location: `${from} to ${to}`,
    duration: formatDuration(duration),
    crowdLevel: 'Managed',
    density: 35,
    riskLevel: 'LOW',
    transportMode: mode,
    meetingPoint: from,
    dropOffPoint: to,
    aiReason: reason || 'Inserted to connect itinerary locations efficiently.',
    _startHour: startHour,
    _endHour: startHour + (duration / 60),
  };
}

function buildPrayerBlock({ prayer, day, location, status = 'pending' }) {
  return {
    id: `prayer-${prayer.key}-${day}`,
    ritual_key: prayer.key,
    kind: 'prayer',
    status,
    title: `${prayer.label} Prayer`,
    time: prayer.time,
    recommendedWindow: `${prayer.time} - ${formatTime(prayer.hour + 0.5)}`,
    location,
    duration: '30m',
    crowdLevel: 'Prayer Peak',
    density: 70,
    riskLevel: 'MEDIUM',
    prayerKey: prayer.key,
    aiReason: `Reserved around ${prayer.label} prayer to avoid conflicting ritual movement.`,
    _startHour: prayer.hour,
    _endHour: prayer.hour + 0.5,
  };
}

function getJourneyTemplate(journeyType, rituals = []) {
  if (journeyType && JOURNEY_TEMPLATES[journeyType]) return JOURNEY_TEMPLATES[journeyType];
  if (rituals.length > 0) {
    return {
      title: 'Custom Journey',
      sequence: rituals,
      stages: {
        custom_start: { label: 'Custom start', completed: [] },
      },
    };
  }
  return JOURNEY_TEMPLATES.UMRAH;
}

function getStageState(template, currentStage) {
  const stageEntries = template.stages || {};
  return stageEntries[currentStage] || Object.values(stageEntries)[0] || { label: 'Current stage', completed: [] };
}

function getPlanningStyleAdjustments(planningStyle = 'balanced') {
  switch (planningStyle) {
    case 'fast':
      return { extraPreferences: [], preferredDays: 1, startHour: 6.5, restPenalty: -0.25 };
    case 'gentle':
      return { extraPreferences: ['heat', 'walking'], preferredDays: 2, startHour: 8.0, restPenalty: 0.75 };
    default:
      return { extraPreferences: [], preferredDays: 1, startHour: 7.0, restPenalty: 0 };
  }
}

function applyLocationCompletion(sequence, completedSet, currentLocation) {
  if (['haram', 'mataf', 'masaa'].includes(currentLocation)) {
    completedSet.add('travel_haram');
    completedSet.add('leave_hotel');
  }
  if (['mina', 'jamarat'].includes(currentLocation)) {
    completedSet.add('leave_hotel');
    completedSet.add('travel_mina');
  }
  if (['ziyarat_site'].includes(currentLocation)) {
    completedSet.add('leave_hotel');
    completedSet.add('travel_ziyarat');
  }
  if (currentLocation === 'hotel' && sequence.includes('leave_hotel') === false) {
    completedSet.delete('leave_hotel');
  }
}

function deriveJourneyContext({ journeyType, currentStage, currentLocation = 'hotel', planningStyle = 'balanced', preferences = [], rituals = [] }) {
  const template = getJourneyTemplate(journeyType, rituals);
  const stageState = getStageState(template, currentStage);
  const styleAdjustments = getPlanningStyleAdjustments(planningStyle);
  const completedSet = new Set(stageState.completed || []);
  applyLocationCompletion(template.sequence, completedSet, currentLocation);

  const sequence = template.sequence.map((key) => ({
    key,
    ...STEP_LIBRARY[key],
  })).filter((item) => item.key);

  const completedSteps = sequence.filter((step) => completedSet.has(step.key));
  const remainingSteps = sequence.filter((step) => !completedSet.has(step.key));
  const nextStep = remainingSteps[0] || null;

  return {
    template,
    stageState,
    completedSteps,
    remainingSteps,
    nextStep,
    planningStyle,
    normalizedPreferences: [...new Set([...(preferences || []), ...styleAdjustments.extraPreferences])],
    preferredDays: styleAdjustments.preferredDays,
    startHour: styleAdjustments.startHour,
    restPenalty: styleAdjustments.restPenalty,
  };
}

function pickRitualSlot(step, preferences, date) {
  if (step.zoneType === 'MATAF' || step.zoneType === 'MASAA') {
    const ritualId = step.ritualKey;
    const candidate = getBestZonesForRitual(ritualId, preferences, date)[0];
    if (candidate) {
      return {
        density: candidate.density,
        zone: candidate.zone,
        weather: getWeatherSnapshot(date),
      };
    }
  }

  const weather = getWeatherSnapshot(date);
  return {
    density: step.ritualKey === 'rami' ? 72 : step.ritualKey === 'ziyarat' ? 42 : 35,
    zone: null,
    weather,
  };
}

function createGuideItem({ step, day, hour, hotelName, transportMode, preferences, status, prayerSchedule }) {
  if (step.kind === 'transport') {
    const from = step.key === 'travel_haram' ? `${hotelName} lobby` : step.key === 'travel_mina' ? `${hotelName} shuttle point` : `${hotelName} pickup point`;
    const to = step.transportDestination || step.location;
    return buildTransportBlock({
      day,
      startHour: hour,
      from,
      to,
      mode: transportMode,
      reason: step.guidance,
      status,
    });
  }

  if (step.kind === 'departure') {
    return {
      id: `${step.key}-${day}`,
      ritual_key: step.ritualKey,
      kind: step.kind,
      status,
      title: step.title,
      time: formatTime(hour),
      recommendedWindow: `${formatTime(hour)} - ${formatTime(hour + 0.25)}`,
      location: hotelName,
      duration: formatDuration(step.baseDuration),
      crowdLevel: 'Low',
      density: 18,
      riskLevel: 'LOW',
      aiReason: step.guidance,
      _startHour: hour,
      _endHour: hour + 0.25,
    };
  }

  if (step.kind === 'return') {
    return {
      id: `${step.key}-${day}`,
      ritual_key: step.ritualKey,
      kind: step.kind,
      status,
      title: step.title,
      time: formatTime(hour),
      recommendedWindow: `${formatTime(hour)} - ${formatTime(hour + 0.5)}`,
      location: hotelName,
      duration: formatDuration(step.baseDuration),
      crowdLevel: 'Low',
      density: 18,
      riskLevel: 'LOW',
      aiReason: step.guidance,
      _startHour: hour,
      _endHour: hour + 0.5,
    };
  }

  if (step.ritualKey === 'prayer') {
    const prayer = findPrayerNearHour(hour, prayerSchedule) || prayerSchedule?.[1] || getPrayerSchedule()[1];
    return buildPrayerBlock({ prayer, day, location: step.location || 'Prayer area', status });
  }

  const slot = pickRitualSlot(step, preferences, new Date(new Date().setHours(Math.floor(hour), Math.round((hour % 1) * 60), 0, 0)));
  const zone = slot.zone;
  const location = zone?.nameEn || step.location;
  const accessGates = zone?.gates || [];
  const crowdLevel = slot.density >= 90 ? 'High' : slot.density >= 70 ? 'Moderate' : 'Low';

  return {
    id: `${step.key}-${day}`,
    ritual_key: step.ritualKey,
    kind: step.kind,
    status,
    title: step.title,
    time: status === 'completed' ? 'Done' : formatTime(hour),
    recommendedWindow: status === 'completed' ? 'Already completed' : `${formatTime(hour)} - ${formatTime(hour + 1)}`,
    location,
    duration: formatDuration(step.baseDuration),
    crowdLevel,
    density: slot.density,
    riskLevel: getRiskLevel(slot.density),
    weather: slot.weather,
    accessGates,
    aiReason: [
      step.guidance,
      preferences.includes('crowd') && status !== 'completed' ? `Chosen with projected density around ${slot.density}%` : null,
      preferences.includes('heat') && status !== 'completed' ? `Feels-like temperature is about ${slot.weather.feelsLikeC}C` : null,
    ].filter(Boolean).join('. '),
    _startHour: hour,
    _endHour: hour + Math.max(0.5, (step.baseDuration || 30) / 60),
  };
}

function splitStepsAcrossDays(remainingSteps, preferredDays) {
  const dayCount = Math.max(1, preferredDays);
  const buckets = Array.from({ length: dayCount }, () => []);

  if (remainingSteps.length === 0) {
    return buckets;
  }

  if (dayCount === 1) {
    buckets[0] = remainingSteps;
    return buckets;
  }

  const splitIndex = Math.max(1, Math.ceil(remainingSteps.length / dayCount));
  remainingSteps.forEach((step, index) => {
    const bucketIndex = Math.min(dayCount - 1, Math.floor(index / splitIndex));
    buckets[bucketIndex].push(step);
  });
  return rebalanceDayBuckets(buckets);
}

function rebalanceDayBuckets(buckets) {
  const normalized = buckets.map((bucket) => [...bucket]);
  const lightweightKeys = new Set(['trim', 'return_hotel']);
  const leadInKinds = new Set(['departure', 'transport']);
  const anchorKeys = new Set(['tawaf', 'sai', 'rami', 'ziyarat', 'prayer']);

  for (let index = 0; index < normalized.length - 1; index += 1) {
    const bucket = normalized[index];
    if (bucket.length !== 1 || !leadInKinds.has(bucket[0]?.kind)) {
      continue;
    }

    let nextIndex = index + 1;
    while (nextIndex < normalized.length && normalized[nextIndex].length === 0) {
      nextIndex += 1;
    }

    if (nextIndex < normalized.length && anchorKeys.has(normalized[nextIndex][0]?.key)) {
      normalized[index].push(...normalized[nextIndex]);
      normalized[nextIndex] = [];
    }
  }

  for (let index = 1; index < normalized.length; index += 1) {
    const bucket = normalized[index];
    if (bucket.length !== 1 || !lightweightKeys.has(bucket[0]?.key)) {
      continue;
    }

    let previousIndex = index - 1;
    while (previousIndex >= 0 && normalized[previousIndex].length === 0) {
      previousIndex -= 1;
    }

    if (previousIndex >= 0) {
      normalized[previousIndex].push(...bucket);
      normalized[index] = [];
    }
  }

  const filledBuckets = normalized.filter((bucket) => bucket.length > 0);
  const emptyBucketCount = normalized.length - filledBuckets.length;
  return [...filledBuckets, ...Array.from({ length: emptyBucketCount }, () => [])];
}

function relativeHour(hour, dayStart) {
  return hour >= dayStart ? hour : hour + 24;
}

function hourInWindow(hour, startHour, endHour) {
  if (endHour >= startHour) {
    return hour >= startHour && hour <= endHour;
  }
  return hour >= startHour || hour <= endHour;
}

function resolvePrayerLocation(items, prayerHour, fallbackLocation, dayStart) {
  for (const item of items) {
    if (typeof item._startHour !== 'number' || typeof item._endHour !== 'number') {
      continue;
    }
    if (hourInWindow(prayerHour, item._startHour, item._endHour)) {
      return item.location || fallbackLocation;
    }
  }

  const previousItems = items.filter((item) =>
    typeof item._startHour === 'number' &&
    item.kind !== 'return' &&
    relativeHour(item._startHour, dayStart) <= relativeHour(prayerHour, dayStart)
  );
  return previousItems.at(-1)?.location || fallbackLocation;
}

function attachDayPrayers({ items, dayNumber, dayStart, dayEnd, fallbackLocation, usedPrayerKeys, prayerSchedule }) {
  const allItems = [...items];
  const prayers = findPrayersInWindow(dayStart, dayEnd, usedPrayerKeys, prayerSchedule);

  prayers.forEach((prayer) => {
    const location = resolvePrayerLocation(allItems, prayer.hour, fallbackLocation, dayStart);
    allItems.push(buildPrayerBlock({ prayer, day: dayNumber, location, status: 'pending' }));
    usedPrayerKeys.add(prayer.key);
  });

  return allItems.sort((left, right) => {
    const leftHour = typeof left._startHour === 'number' ? left._startHour : dayStart;
    const rightHour = typeof right._startHour === 'number' ? right._startHour : dayStart;
    return relativeHour(leftHour, dayStart) - relativeHour(rightHour, dayStart);
  });
}

function moveReturnAfterPrayers(items, dayStart) {
  const allItems = [...items];
  const returnItem = allItems.find((item) => item.kind === 'return' && typeof item._startHour === 'number');
  if (!returnItem) {
    return allItems;
  }

  const returnStart = relativeHour(returnItem._startHour, dayStart);
  const prayersAfterReturn = allItems.filter((item) =>
    item.kind === 'prayer' &&
    typeof item._startHour === 'number' &&
    typeof item._endHour === 'number' &&
    relativeHour(item._startHour, dayStart) >= returnStart
  );
  if (prayersAfterReturn.length === 0) {
    return allItems;
  }

  const latestPrayerEnd = Math.max(...prayersAfterReturn.map((item) => relativeHour(item._endHour, dayStart)));
  const movedStart = latestPrayerEnd + 0.25;
  const normalizedStart = movedStart >= 24 ? movedStart - 24 : movedStart;
  returnItem._startHour = normalizedStart;
  returnItem._endHour = normalizedStart + 0.5;
  returnItem.time = formatTime(normalizedStart);
  returnItem.recommendedWindow = `${formatTime(normalizedStart)} - ${formatTime(normalizedStart + 0.5)}`;
  returnItem.aiReason = 'The return leg is kept after the nearby prayer window so you do not head back just before worship time.';

  return allItems.sort((left, right) => {
    const leftHour = typeof left._startHour === 'number' ? left._startHour : dayStart;
    const rightHour = typeof right._startHour === 'number' ? right._startHour : dayStart;
    return relativeHour(leftHour, dayStart) - relativeHour(rightHour, dayStart);
  });
}

function shouldAddRecovery({ step, nextStep, planningStyle, preferences }) {
  const exertionKeys = new Set(['tawaf', 'sai', 'rami', 'ziyarat']);
  if (!exertionKeys.has(step?.key)) {
    return false;
  }

  if (nextStep && (nextStep.kind === 'return' || nextStep.key === 'trim')) {
    return false;
  }

  if (planningStyle === 'gentle' || preferences.includes('heat') || preferences.includes('walking')) {
    return true;
  }

  return (step.baseDuration || 0) >= 75;
}

function buildSupportDay({ dayNumber, hotelName, departureHour, prayer, prayerSchedule }) {
  const supportPrayer = prayer || findPrayerNearHour(Math.max(10.5, departureHour + 2), prayerSchedule) || { key: 'dhuhr', label: 'Dhuhr', hour: Math.max(10.5, departureHour + 2), time: formatTime(Math.max(10.5, departureHour + 2)) };
  const prayerLocation = getBestZonesForRitual('prayer', ['crowd'], new Date())[0]?.zone?.nameEn || 'Prayer area near Al-Haram';
  const recoveryHour = Math.max(supportPrayer.hour + 0.75, departureHour + 1.5);
  const returnHour = recoveryHour + 1.25;
  const supportPrayers = findPrayersInWindow(departureHour, returnHour, new Set(), prayerSchedule);
  const items = [];

  if (supportPrayers.length > 0) {
    supportPrayers.forEach((entry, index) => {
      items.push(buildPrayerBlock({ prayer: entry, day: dayNumber, location: prayerLocation, status: dayNumber === 1 && index === 0 ? 'current' : 'pending' }));
    });
  } else {
    items.push(buildPrayerBlock({ prayer: supportPrayer, day: dayNumber, location: prayerLocation, status: dayNumber === 1 ? 'current' : 'pending' }));
  }

  items.push({
    id: `recovery-support-${dayNumber}`,
    ritual_key: 'recovery',
    kind: 'rest',
    status: 'pending',
    title: 'Cooling, hydration, and recovery break',
    time: formatTime(recoveryHour),
    recommendedWindow: `${formatTime(recoveryHour)} - ${formatTime(recoveryHour + 0.75)}`,
    location: `${prayerLocation} shaded rest zone`,
    duration: formatDuration(45),
    crowdLevel: 'Low',
    density: 24,
    riskLevel: 'LOW',
    aiReason: 'Added because the safest useful next action is to pause, cool down, and rehydrate before moving again.',
    _startHour: recoveryHour,
    _endHour: recoveryHour + 0.75,
  });
  items.push({
    id: `return-support-${dayNumber}`,
    ritual_key: 'return',
    kind: 'return',
    status: 'pending',
    title: 'Return to accommodation',
    time: formatTime(returnHour),
    recommendedWindow: `${formatTime(returnHour)} - ${formatTime(returnHour + 0.5)}`,
    location: hotelName,
    duration: '30m',
    crowdLevel: 'Low',
    density: 18,
    riskLevel: 'LOW',
    aiReason: 'The day closes with a clear return window so the plan has a realistic finish.',
    _startHour: returnHour,
    _endHour: returnHour + 0.5,
  });

  return {
    day: dayNumber,
    title: `Day ${dayNumber}`,
    accommodation: hotelName,
    departureTime: formatTime(departureHour),
    returnBy: formatTime(returnHour + 0.5),
    items,
  };
}

function generatePlannerRecommendation({
  journeyType = 'UMRAH',
  currentStage = 'before_ihram',
  currentLocation = 'hotel',
  planningStyle = 'balanced',
  rituals = [],
  preferences = [],
  days,
  planDate,
  hotelName = 'Your Hotel',
  transportMode = 'shuttle',
  disruption = null,
}) {
  const planningDate = parsePlannerDate(planDate);
  const prayerSchedule = getPrayerSchedule(planningDate);
  const disruptionProfile = getDisruptionProfile(disruption);
  const context = deriveJourneyContext({
    journeyType,
    currentStage,
    currentLocation,
    planningStyle,
    preferences,
    rituals,
  });
  const normalizedPreferences = normalizePreferences(context.normalizedPreferences, disruption);
  const itineraryDays = [];
  const flatPlan = [];
  const now = new Date();
  const currentHour = now.getHours() + (now.getMinutes() / 60);
  const sameDay = planningDate.toDateString() === now.toDateString();
  let baseStartHour = sameDay ? Math.max(currentHour + 0.25, context.startHour + disruptionProfile.pushHours) : Math.max(8.5, context.startHour + disruptionProfile.pushHours);
  let weather = getWeatherSnapshot(new Date(planningDate.getFullYear(), planningDate.getMonth(), planningDate.getDate(), Math.floor(baseStartHour), Math.round((baseStartHour % 1) * 60), 0, 0));
  if (normalizedPreferences.includes('heat') && baseStartHour > 11 && baseStartHour < 16 && weather.risk !== 'LOW') {
    baseStartHour = 17;
    weather = getWeatherSnapshot(new Date(planningDate.getFullYear(), planningDate.getMonth(), planningDate.getDate(), 17, 0, 0, 0));
  }

  const completedItems = context.completedSteps.map((step, index) =>
    createGuideItem({
      step,
      day: 1,
      hour: Math.max(5.5, baseStartHour - (context.completedSteps.length - index) * 0.75),
      hotelName,
      transportMode,
      preferences: normalizedPreferences,
      status: 'completed',
      prayerSchedule,
    })
  );

  const requestedDays = Number.isFinite(days) ? clamp(days, 1, 7) : null;
  const journeyDays = requestedDays || context.preferredDays;
  const remainingBuckets = splitStepsAcrossDays(context.remainingSteps, journeyDays);
  let currentAssigned = false;

  remainingBuckets.forEach((bucket, dayIndex) => {
    const dayNumber = dayIndex + 1;
    const dayItems = [];
    let hourCursor = dayIndex === 0 ? baseStartHour : 8.5 + dayIndex;
    const dayDeparture = hourCursor;
    const dayPrayerKeys = new Set();

    if (bucket.length === 0) {
      if (journeyType !== 'PRAYER_RECOVERY') {
        return;
      }
      const supportPrayer = findPrayerNearHour(hourCursor + 2, prayerSchedule) || { key: 'dhuhr', label: 'Dhuhr', hour: Math.max(10.5, hourCursor + 2), time: formatTime(Math.max(10.5, hourCursor + 2)) };
      const supportDay = buildSupportDay({ dayNumber, hotelName, departureHour: dayDeparture, prayer: supportPrayer, prayerSchedule });
      itineraryDays.push(supportDay);
      flatPlan.push(...supportDay.items);
      return;
    }

    bucket.forEach((step, index) => {
      const nextStep = bucket[index + 1] || null;
      const status = currentAssigned ? 'pending' : 'current';
      currentAssigned = true;
      const item = createGuideItem({
        step,
        day: dayNumber,
        hour: hourCursor,
        hotelName,
        transportMode,
        preferences: normalizedPreferences,
        status,
        prayerSchedule,
      });
      dayItems.push(item);
      const stepStart = hourCursor;
      const stepEnd = item._endHour ?? (stepStart + Math.max(0.5, (step.baseDuration || 30) / 60));

      if (step.ritualKey === 'prayer' && item.prayerKey) {
        dayPrayerKeys.add(item.prayerKey);
      }

      if (shouldAddRecovery({ step, nextStep, planningStyle, preferences: normalizedPreferences })) {
        const restHour = stepEnd + 0.25;
        const recoveryItem = {
          id: `rest-${step.key}-${dayNumber}`,
          ritual_key: 'recovery',
          kind: 'rest',
          status: 'pending',
          title: 'Recovery and hydration break',
          time: formatTime(restHour),
          recommendedWindow: `${formatTime(restHour)} - ${formatTime(restHour + 0.5 + Math.max(0, context.restPenalty))}`,
          location: `${item.location} shaded rest zone`,
          duration: formatDuration(30 + Math.round(Math.max(0, context.restPenalty) * 20)),
          crowdLevel: 'Low',
          density: 24,
          riskLevel: 'LOW',
          aiReason: 'Added because the safest useful next action is to cool down before moving again.',
          _startHour: restHour,
          _endHour: restHour + 0.5 + Math.max(0, context.restPenalty),
        };
        dayItems.push(recoveryItem);
        hourCursor = recoveryItem._endHour + 0.25;
        return;
      }

      hourCursor = stepEnd + 0.5 + Math.max(0, context.restPenalty);
    });

    const sortedDayItems = moveReturnAfterPrayers(attachDayPrayers({
      items: dayItems,
      dayNumber,
      dayStart: dayDeparture,
      dayEnd: hourCursor,
      fallbackLocation: hotelName,
      usedPrayerKeys: dayPrayerKeys,
      prayerSchedule,
    }), dayDeparture);
    const dayEnd = sortedDayItems.reduce((latest, item) => {
      if (typeof item._endHour !== 'number') {
        return latest;
      }
      return Math.max(latest, relativeHour(item._endHour, dayDeparture));
    }, relativeHour(hourCursor, dayDeparture));
    const normalizedDayEnd = dayEnd >= 24 ? dayEnd - 24 : dayEnd;

    itineraryDays.push({
      day: dayNumber,
      title: `Day ${dayNumber}`,
      accommodation: hotelName,
      departureTime: formatTime(dayDeparture),
      returnBy: formatTime(normalizedDayEnd),
      disruption: disruptionProfile.label,
      items: sortedDayItems,
    });
    flatPlan.push(...sortedDayItems);
  });

  const plan = [...completedItems, ...flatPlan];
  const nextAction = plan.find((item) => item.status === 'current') || plan.find((item) => item.status === 'pending') || null;
  const guide = {
    goalTitle: context.template.title,
    stageLabel: context.stageState.label,
    completedCount: completedItems.length,
    remainingCount: flatPlan.filter((item) => item.kind !== 'rest').length,
    nextAction: nextAction ? {
      title: nextAction.title,
      time: nextAction.time,
      location: nextAction.location,
      why: nextAction.aiReason,
    } : null,
    completedTitles: completedItems.map((item) => item.title),
    remainingTitles: flatPlan.filter((item) => item.kind !== 'rest').map((item) => item.title),
    summary: nextAction
      ? `Next, ${nextAction.title.toLowerCase()} at ${nextAction.location} around ${nextAction.time}.`
      : 'Your main journey steps are already completed.',
  };

  return {
    generatedAt: new Date().toISOString(),
    planningDate: planningDate.toISOString().slice(0, 10),
    weather,
    prayerSchedule,
    disruption: disruptionProfile.label,
    itineraryDays,
    guide,
    transportPlan: plan.filter((item) => item.kind === 'transport'),
    plan,
  };
}

module.exports = { ZONES, getWeatherSnapshot, getZoneStatus, getHeatmap, getCrowdForecast, generatePlannerRecommendation, getZoneMeta, getPrayerSchedule };
