const express = require('express');
const { get, query, run } = require('../db/db');
const {
  buildIncidentRecord,
  buildPilgrimAlias,
  buildResourceRecord,
  buildVolunteerAlias,
  projectCoordinate,
  recordSystemLog,
  toCsv,
} = require('../utils/portal');

const router = express.Router();

async function callAppOperationalApi(req, path, payload) {
  const baseUrl = req.app.locals.appBackendBaseUrl;
  const syncKey = req.app.locals.websiteSyncKey;
  const response = await fetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-mulabbi-internal-key': syncKey,
    },
    body: JSON.stringify(payload || {}),
  });

  let data = {};
  try {
    data = await response.json();
  } catch {
    data = {};
  }

  if (!response.ok) {
    throw new Error(data.error || `Operational sync request failed (${response.status}).`);
  }

  return data;
}

async function refreshWebsiteOperationalMirror(req) {
  if (typeof req.app.locals.syncSharedOperationalData === 'function') {
    await req.app.locals.syncSharedOperationalData();
  }
}

function parseArray(value) {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
  } catch {
    return [];
  }
}

function computeAge(dateOfBirth) {
  if (!dateOfBirth) return null;
  const dob = new Date(dateOfBirth);
  if (Number.isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const monthDelta = today.getMonth() - dob.getMonth();
  if (monthDelta < 0 || (monthDelta === 0 && today.getDate() < dob.getDate())) {
    age -= 1;
  }
  return age;
}

function toTitleLabel(value, fallback = 'Registered Pilgrim') {
  const text = String(value || '').trim();
  if (!text) return fallback;

  return text
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
}

async function loadZones() {
  return query('SELECT * FROM Zones ORDER BY name');
}

async function loadPilgrimLookup() {
  const rows = await query(`
    SELECT
      p.id,
      u.full_name,
      u.city,
      u.date_of_birth,
      p.chronic_conditions,
      p.allergies,
      hr.heart_rate,
      hr.temperature
    FROM Pilgrims p
    JOIN Users u ON u.id = p.user_id
    LEFT JOIN Health_Readings hr ON hr.id = (
      SELECT hr2.id
      FROM Health_Readings hr2
      WHERE hr2.pilgrim_id = p.id
      ORDER BY hr2.recorded_at DESC
      LIMIT 1
    )
  `);

  return new Map(
    rows.map((row) => {
      const medicalHistory = [...new Set([...parseArray(row.chronic_conditions), ...parseArray(row.allergies)])];
      return [
        row.id,
        {
          id: row.id,
          name: buildPilgrimAlias(row.id),
          nationality: toTitleLabel(row.city, 'Registered Pilgrim'),
          age: computeAge(row.date_of_birth) || 0,
          gender: 'Male',
          medicalHistory,
          vitals: row.heart_rate || row.temperature
            ? {
                heartRate: Number(row.heart_rate || 0),
                bp: 'N/A',
                temp: Number(row.temperature || 0),
              }
            : undefined,
        },
      ];
    })
  );
}

async function loadIncidents() {
  return query(`
    SELECT
      i.*,
      vt.volunteer_id AS assigned_volunteer_id,
      v.volunteer_type AS assigned_volunteer_type
    FROM Incidents i
    LEFT JOIN Volunteer_Tasks vt ON vt.id = (
      SELECT vt2.id
      FROM Volunteer_Tasks vt2
      WHERE vt2.incident_id = i.id
        AND vt2.status IN ('PENDING', 'ACCEPTED', 'EN_ROUTE', 'ASSISTING')
      ORDER BY vt2.assigned_at DESC
      LIMIT 1
    )
    LEFT JOIN Volunteers v ON v.id = vt.volunteer_id
    ORDER BY datetime(i.created_at) DESC
  `);
}

async function loadResources() {
  return query(`
    SELECT
      v.id,
      v.user_id,
      v.volunteer_type,
      v.status,
      v.zone_id,
      COALESCE(v.current_lat, z.center_lat) AS current_lat,
      COALESCE(v.current_lng, z.center_lng) AS current_lng,
      u.full_name
    FROM Volunteers v
    JOIN Users u ON u.id = v.user_id
    LEFT JOIN Zones z ON z.id = v.zone_id
    WHERE v.status IN ('ON_DUTY', 'BUSY')
    ORDER BY CASE v.status WHEN 'BUSY' THEN 0 ELSE 1 END, u.full_name ASC
  `);
}

async function loadResponseMetrics() {
  return query(`
    SELECT assigned_at, COALESCE(accepted_at, completed_at) AS responded_at
    FROM Volunteer_Tasks
    WHERE assigned_at IS NOT NULL
      AND datetime(assigned_at) >= datetime('now', '-14 days')
      AND (accepted_at IS NOT NULL OR completed_at IS NOT NULL)
    ORDER BY datetime(assigned_at) DESC
    LIMIT 20
  `);
}

function buildAlerts(incidents, zones) {
  const grouped = new Map();
  const now = Date.now();
  const zoneCandidates = zones.filter((zone) => Number.isFinite(zone.center_lat) && Number.isFinite(zone.center_lng));

  const resolveZone = (incident) => {
    const directZone = zones.find((item) => item.id === incident.zone_id);
    if (directZone) return directZone;

    const lat = Number(incident.latitude);
    const lng = Number(incident.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

    return zoneCandidates
      .map((zone) => ({
        ...zone,
        distanceScore: Math.sqrt((zone.center_lat - lat) ** 2 + (zone.center_lng - lng) ** 2),
      }))
      .sort((left, right) => left.distanceScore - right.distanceScore)[0] || null;
  };

  incidents
    .filter((incident) => !['RESOLVED', 'CLOSED', 'FALSE_ALARM'].includes(incident.status))
    .forEach((incident) => {
      const zone = resolveZone(incident);
      const key = zone?.id || incident.zone_id || incident.id;
      if (!grouped.has(key)) {
        grouped.set(key, {
          zoneId: zone?.id || null,
          zone: zone?.name || 'Operational Zone',
          incidents: [],
          coordinates: projectCoordinate(Number(incident.latitude), Number(incident.longitude), zones),
        });
      }
      grouped.get(key).incidents.push(incident);
    });

  return [...grouped.values()]
    .map((group, index) => {
      const criticalCount = group.incidents.filter((incident) => Number(incident.priority) <= 1).length;
      const highCount = group.incidents.filter((incident) => Number(incident.priority) === 2).length;
      const recentCount = group.incidents.filter((incident) => now - new Date(incident.created_at).getTime() <= 60 * 60 * 1000).length;
      const olderCount = group.incidents.length - recentCount;

      const riskScore = Math.min(97, 38 + criticalCount * 28 + highCount * 14 + group.incidents.length * 7);
      const trend = recentCount > olderCount ? 'Up' : recentCount < olderCount ? 'Down' : 'Stable';
      const latest = group.incidents[0];

      return {
        id: `ALT-${String(index + 1).padStart(3, '0')}`,
        zoneId: group.zoneId,
        zone: group.zone,
        primaryIncidentId: latest.id,
        riskScore,
        trend,
        time: new Date(latest.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        message:
          criticalCount > 0
            ? 'Critical emergency volume detected'
            : highCount > 0
              ? 'High incident concentration requires intervention'
              : 'Crowd conditions require monitoring',
        coordinates: group.coordinates,
        incidentCount: group.incidents.length,
      };
    })
    .sort((left, right) => right.riskScore - left.riskScore);
}

function buildCrowdTrend(incidents) {
  const result = [];
  const now = new Date();

  for (let offset = 4; offset >= 0; offset -= 1) {
    const slot = new Date(now);
    slot.setMinutes(0, 0, 0);
    slot.setHours(now.getHours() - offset);
    const next = new Date(slot);
    next.setHours(slot.getHours() + 1);

    const incidentCount = incidents.filter((incident) => {
      const createdAt = new Date(incident.created_at).getTime();
      return createdAt >= slot.getTime() && createdAt < next.getTime();
    }).length;

    result.push({
      name: slot.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }),
      load: Math.min(100, incidentCount * 18 + (incidentCount > 0 ? 25 : 10)),
    });
  }

  return result;
}

function calculateAverageResponse(responseMetrics) {
  const minutes = responseMetrics
    .map((row) => {
      const assignedAt = new Date(row.assigned_at).getTime();
      const respondedAt = new Date(row.responded_at).getTime();
      if (Number.isNaN(assignedAt) || Number.isNaN(respondedAt)) return null;
      return Math.max(0, Math.round((respondedAt - assignedAt) / 60000));
    })
    .filter((value) => value != null);

  if (minutes.length === 0) return 'N/A';

  const average = Math.round(minutes.reduce((sum, value) => sum + value, 0) / minutes.length);
  return `${average}m`;
}

function buildReportSummary(incidents) {
  return {
    total: incidents.length,
    critical: incidents.filter((incident) => incident.severity === 'Critical').length,
    assigned: incidents.filter((incident) => incident.status === 'Assigned').length,
    resolved: incidents.filter((incident) => incident.status === 'Resolved').length,
    medical: incidents.filter((incident) => incident.type === 'Health').length,
  };
}

function filterReports(incidents, filters = {}) {
  const search = String(filters.search || '').trim().toLowerCase();
  const statusFilter = String(filters.status || '').trim();
  const typeFilter = String(filters.type || '').trim();
  const zoneFilter = String(filters.zone || '').trim();
  const severityFilter = String(filters.severity || '').trim();

  return incidents.filter((incident) => {
    const matchesSearch =
      !search ||
      incident.id.toLowerCase().includes(search) ||
      incident.locationName.toLowerCase().includes(search) ||
      incident.type.toLowerCase().includes(search) ||
      incident.title.toLowerCase().includes(search);
    const matchesStatus = !statusFilter || incident.status === statusFilter;
    const matchesType = !typeFilter || incident.type === typeFilter;
    const matchesSeverity = !severityFilter || incident.severity === severityFilter;
    const matchesZone = !zoneFilter || incident.zoneId === zoneFilter;

    return matchesSearch && matchesStatus && matchesType && matchesSeverity && matchesZone;
  });
}

router.get('/dashboard', async (req, res) => {
  try {
    const [zones, pilgrimLookup, incidentRows, resourceRows, responseMetrics, pilgrimCount] = await Promise.all([
      loadZones(),
      loadPilgrimLookup(),
      loadIncidents(),
      loadResources(),
      loadResponseMetrics(),
      get('SELECT COUNT(*) AS count FROM Pilgrims'),
    ]);

    const incidents = incidentRows.map((row) => buildIncidentRecord(row, zones, pilgrimLookup));
    const resources = resourceRows.map((row) => buildResourceRecord(row, zones));
    const alerts = buildAlerts(incidentRows, zones);
    const crowdTrend = buildCrowdTrend(incidentRows);

    const busyResources = resources.filter((resource) => resource.status === 'Busy').length;
    const availableResources = resources.filter((resource) => resource.status !== 'Offline').length;
    const resourceUtilization = availableResources === 0 ? 0 : Math.round((busyResources / availableResources) * 100);
    const highestRisk = alerts[0]?.riskScore || 0;
    const crowdLevel = highestRisk >= 85 ? 'Critical' : highestRisk >= 65 ? 'High' : highestRisk >= 45 ? 'Moderate' : 'Stable';

    res.json({
      summary: {
        crowdLevel,
        activeIncidents: incidents.filter((incident) => incident.status !== 'Resolved').length,
        activeVolunteers: resources.filter((resource) => resource.status !== 'Offline').length,
        pilgrims: pilgrimCount?.count || 0,
        avgResponse: calculateAverageResponse(responseMetrics),
        resourceUtilization: `${resourceUtilization}%`,
      },
      crowdTrend,
      incidents,
      alerts: alerts.slice(0, 6),
      resources,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/alerts', async (req, res) => {
  try {
    const [zones, incidentRows] = await Promise.all([loadZones(), loadIncidents()]);
    const alerts = buildAlerts(incidentRows, zones);

    res.json({
      total: alerts.length,
      criticalCount: alerts.filter((alert) => alert.riskScore >= 85).length,
      alerts,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/alerts/:id/broadcast', async (req, res) => {
  try {
    const [zones, incidentRows] = await Promise.all([loadZones(), loadIncidents()]);
    const alerts = buildAlerts(incidentRows, zones);
    const alert = alerts.find((entry) => entry.id === req.params.id);

    if (!alert) {
      res.status(404).json({ error: 'Alert not found.' });
      return;
    }

    await recordSystemLog(run, {
      action: 'BROADCAST_WARNING',
      entityType: 'ALERT',
      entityId: alert.id,
      details: {
        zoneId: alert.zoneId,
        zone: alert.zone,
        riskScore: alert.riskScore,
        message: alert.message,
      },
      ipAddress: req.ip,
    });

    res.json({ message: `Broadcast warning sent for ${alert.zone}.` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/map', async (req, res) => {
  try {
    const [zones, pilgrimLookup, incidentRows, resourceRows] = await Promise.all([
      loadZones(),
      loadPilgrimLookup(),
      loadIncidents(),
      loadResources(),
    ]);

    const incidents = incidentRows.map((row) => buildIncidentRecord(row, zones, pilgrimLookup));
    const resources = resourceRows.map((row) => buildResourceRecord(row, zones));

    res.json({ incidents, resources });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/incidents/:id/dispatch', async (req, res) => {
  try {
    const { id } = req.params;
    const requestedVolunteerId = String(req.body?.volunteerId || '').trim();
    const incident = await get('SELECT * FROM Incidents WHERE id = ?', [id]);

    if (!incident) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }

    if (['RESOLVED', 'CLOSED', 'FALSE_ALARM'].includes(incident.status)) {
      res.status(400).json({ error: 'Resolved incidents cannot be dispatched.' });
      return;
    }

    const existingTask = await get(
      `SELECT id
       FROM Volunteer_Tasks
       WHERE incident_id = ?
         AND status IN ('PENDING', 'ACCEPTED', 'EN_ROUTE', 'ASSISTING')
       ORDER BY assigned_at DESC
       LIMIT 1`,
      [id]
    );

    if (existingTask) {
      res.status(409).json({ error: 'This incident already has an active dispatch.' });
      return;
    }

    const availableVolunteers = await query(`
      SELECT
        v.id,
        v.user_id,
        v.volunteer_type,
        v.status,
        COALESCE(v.current_lat, z.center_lat) AS current_lat,
        COALESCE(v.current_lng, z.center_lng) AS current_lng,
        u.full_name
      FROM Volunteers v
      JOIN Users u ON u.id = v.user_id
      LEFT JOIN Zones z ON z.id = v.zone_id
      WHERE v.status = 'ON_DUTY'
    `);

    if (availableVolunteers.length === 0) {
      res.status(400).json({ error: 'No available volunteers are currently on duty.' });
      return;
    }

    const rankedVolunteers = availableVolunteers
      .map((volunteer) => {
        const deltaLat = Number(volunteer.current_lat || 0) - Number(incident.latitude || 0);
        const deltaLng = Number(volunteer.current_lng || 0) - Number(incident.longitude || 0);
        return {
          ...volunteer,
          distanceScore: Math.sqrt(deltaLat ** 2 + deltaLng ** 2),
        };
      })
      .sort((left, right) => left.distanceScore - right.distanceScore);

    const targetVolunteer = requestedVolunteerId
      ? rankedVolunteers.find((volunteer) => volunteer.id === requestedVolunteerId)
      : rankedVolunteers[0];

    if (!targetVolunteer) {
      res.status(400).json({ error: 'The selected volunteer unit is not currently available for dispatch.' });
      return;
    }

    const operationalDispatch = await callAppOperationalApi(req, `/api/internal/incidents/${id}/dispatch`, {
      volunteerId: targetVolunteer.id,
    });
    await refreshWebsiteOperationalMirror(req);

    await recordSystemLog(run, {
      action: 'INCIDENT_DISPATCHED',
      entityType: 'INCIDENT',
      entityId: id,
      details: {
        incidentId: id,
        volunteerId: targetVolunteer.id,
        volunteerName: buildVolunteerAlias(targetVolunteer.id, targetVolunteer.volunteer_type),
      },
      ipAddress: req.ip,
    });

    res.json({
      message: `Closest unit dispatched: ${buildVolunteerAlias(targetVolunteer.id, targetVolunteer.volunteer_type)}.`,
      volunteerId: operationalDispatch.volunteerId || targetVolunteer.id,
      volunteerName: buildVolunteerAlias(targetVolunteer.id, targetVolunteer.volunteer_type),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/reports', async (req, res) => {
  try {
    const [zones, pilgrimLookup, incidentRows] = await Promise.all([loadZones(), loadPilgrimLookup(), loadIncidents()]);
    const incidents = incidentRows.map((row) => buildIncidentRecord(row, zones, pilgrimLookup));

    const filtered = filterReports(incidents, {
      search: req.query.search,
      status: req.query.status,
      type: req.query.type,
      zone: req.query.zone,
      severity: req.query.severity,
    });

    res.json({
      incidents: filtered,
      summary: buildReportSummary(filtered),
      zones: zones.map((zone) => ({ id: zone.id, name: zone.name })),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/reports/export.csv', async (req, res) => {
  try {
    const [zones, pilgrimLookup, incidentRows] = await Promise.all([loadZones(), loadPilgrimLookup(), loadIncidents()]);
    const incidents = incidentRows.map((row) => buildIncidentRecord(row, zones, pilgrimLookup));
    const filtered = filterReports(incidents, {
      search: req.query.search,
      status: req.query.status,
      type: req.query.type,
      zone: req.query.zone,
      severity: req.query.severity,
    });

    const csv = toCsv(
      filtered.map((incident) => ({
        reference: incident.reference || incident.id,
        title: incident.title,
        type: incident.type,
        severity: incident.severity,
        status: incident.status,
        location: incident.locationName,
        timeReported: incident.timeReported,
        description: incident.description,
      })),
      [
        { key: 'reference', label: 'Incident Ref' },
        { key: 'title', label: 'Incident Title' },
        { key: 'type', label: 'Type' },
        { key: 'severity', label: 'Severity' },
        { key: 'status', label: 'Status' },
        { key: 'location', label: 'Location' },
        { key: 'timeReported', label: 'Time Reported' },
        { key: 'description', label: 'Description' },
      ]
    );

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="mulabbi-incidents.csv"');
    res.send(csv);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/incidents', async (req, res) => {
  try {
    const title = String(req.body.title || '').trim();
    const description = String(req.body.description || '').trim();
    const type = String(req.body.type || 'HAZARD').trim().toUpperCase();
    const zoneId = String(req.body.zoneId || 'zone-haram').trim();
    const priority = Number(req.body.priority || 3);

    if (!title || !description) {
      res.status(400).json({ error: 'Title and description are required.' });
      return;
    }

    if (!Number.isInteger(priority) || priority < 1 || priority > 4) {
      res.status(400).json({ error: 'Priority must be a value between 1 and 4.' });
      return;
    }

    const zone = await get('SELECT * FROM Zones WHERE id = ?', [zoneId]);
    if (!zone) {
      res.status(400).json({ error: 'A valid zone is required.' });
      return;
    }

    const operationalIncident = await callAppOperationalApi(req, '/api/internal/incidents', {
      title,
      description,
      type,
      zoneId: zone.id,
      priority,
      latitude: zone.center_lat,
      longitude: zone.center_lng,
    });
    await refreshWebsiteOperationalMirror(req);

    await recordSystemLog(run, {
      action: 'INCIDENT_LOGGED',
      entityType: 'INCIDENT',
      entityId: operationalIncident.incidentId,
      details: {
        incidentId: operationalIncident.incidentId,
        type,
        zoneId: zone.id,
        priority,
        title,
      },
      ipAddress: req.ip,
    });

    res.status(201).json({ message: 'Incident logged successfully.', incidentId: operationalIncident.incidentId });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
