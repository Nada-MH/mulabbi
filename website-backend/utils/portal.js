const crypto = require('crypto');

function hashPassword(password) {
  return crypto.createHash('sha256').update(password).digest('hex');
}

function makeLogId() {
  return `log-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatDateTime(value) {
  if (!value) return 'Never';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function mapStatusLabel(status) {
  if (status === 'ACTIVE') return 'Active';
  return 'Inactive';
}

function mapPortalRole(role) {
  if (role === 'ADMIN') return 'Admin';
  if (role === 'VOLUNTEER') return 'Volunteer';
  return 'MoHU Staff';
}

function sanitizeToken(value) {
  return String(value || '')
    .replace(/[^a-z0-9]/gi, '')
    .toUpperCase();
}

function isPrototypeLikeText(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (!normalized) return true;

  return (
    normalized.startsWith('qa ') ||
    normalized.includes('negative case') ||
    normalized.includes('test ') ||
    normalized.includes(' demo') ||
    normalized.includes('placeholder') ||
    normalized === 'y' ||
    normalized === 'yy' ||
    normalized === '22' ||
    normalized === 'rara'
  );
}

function isGenericOperationalTitle(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (!normalized) return true;

  return (
    isPrototypeLikeText(normalized) ||
    normalized.startsWith('overcrowding') ||
    normalized.startsWith('emergency sos') ||
    normalized.startsWith('general emergency') ||
    normalized.startsWith('medical emergency') ||
    normalized.startsWith('health emergency') ||
    normalized.includes('auto-detected') ||
    normalized === 'sos' ||
    normalized === 'medical'
  );
}

function isGenericOperationalDescription(value) {
  const normalized = String(value || '').trim().toLowerCase();
  if (!normalized) return true;

  return (
    isPrototypeLikeText(normalized) ||
    normalized.length < 32 ||
    normalized.includes('negative message') ||
    normalized.includes('negative task') ||
    normalized.includes('context for') ||
    normalized.includes('auto-alert') ||
    normalized.includes('immediate assistance') ||
    normalized.includes('someone passed out') ||
    normalized.includes('movment') ||
    normalized.includes('completly') ||
    normalized.includes('completely stopped')
  );
}

function buildPilgrimAlias(pilgrimId) {
  const token = sanitizeToken(pilgrimId).slice(-4) || '0000';
  return `Pilgrim Case ${token}`;
}

function buildVolunteerAlias(volunteerId, volunteerType) {
  const token = sanitizeToken(volunteerId).slice(-2).padStart(2, '0');
  const typeLabel = volunteerType === 'Medical'
    ? 'Medical Unit'
    : volunteerType === 'Guide'
      ? 'Guide Unit'
      : volunteerType === 'Translation'
        ? 'Translation Unit'
        : 'Field Unit';

  return `${typeLabel} ${token}`;
}

function buildIncidentReference(incidentId) {
  const token = sanitizeToken(incidentId).slice(-6).padStart(6, '0');
  return `OPS-${token}`;
}

function projectCoordinate(lat, lng, zones = []) {
  const validZones = zones.filter((zone) => Number.isFinite(zone.center_lat) && Number.isFinite(zone.center_lng));

  if (!Number.isFinite(lat) || !Number.isFinite(lng) || validZones.length === 0) {
    return { x: 50, y: 50 };
  }

  const latitudes = validZones.map((zone) => zone.center_lat);
  const longitudes = validZones.map((zone) => zone.center_lng);
  const minLat = Math.min(...latitudes) - 0.01;
  const maxLat = Math.max(...latitudes) + 0.01;
  const minLng = Math.min(...longitudes) - 0.01;
  const maxLng = Math.max(...longitudes) + 0.01;

  const xRatio = maxLng === minLng ? 0.5 : (lng - minLng) / (maxLng - minLng);
  const yRatio = maxLat === minLat ? 0.5 : (maxLat - lat) / (maxLat - minLat);

  return {
    x: Math.max(10, Math.min(90, Math.round((10 + xRatio * 80) * 10) / 10)),
    y: Math.max(10, Math.min(90, Math.round((10 + yRatio * 80) * 10) / 10)),
  };
}

function findNearestZone(lat, lng, zones = []) {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;

  const candidates = zones.filter((zone) => Number.isFinite(zone.center_lat) && Number.isFinite(zone.center_lng));
  if (candidates.length === 0) return null;

  return candidates
    .map((zone) => ({
      ...zone,
      distanceScore: Math.sqrt((zone.center_lat - lat) ** 2 + (zone.center_lng - lng) ** 2),
    }))
    .sort((left, right) => left.distanceScore - right.distanceScore)[0];
}

function priorityToSeverity(priority) {
  if (priority <= 1) return 'Critical';
  if (priority === 2) return 'High';
  if (priority === 3) return 'Medium';
  return 'Low';
}

function incidentStatusLabel(status, severity) {
  if (status === 'FALSE_ALARM') return 'Resolved';
  if (severity === 'Critical' && status !== 'RESOLVED' && status !== 'CLOSED' && status !== 'FALSE_ALARM') return 'Critical';
  if (status === 'ASSIGNED' || status === 'EN_ROUTE' || status === 'ASSISTING') return 'Assigned';
  if (status === 'RESOLVED' || status === 'CLOSED') return 'Resolved';
  return 'New';
}

function typeLabel(type) {
  if (type === 'MEDICAL') return 'Health';
  if (type === 'MISSING_PERSON' || type === 'LOST_PERSON') return 'Lost';
  if (type === 'HAZARD') return 'Crowd';
  return 'SOS';
}

function buildOperationalIncidentTitle(row, zoneName, severity) {
  const cleanZoneName = zoneName || 'Operational Zone';
  const incidentType = typeLabel(row.type);
  const existingTitle = String(row.title || '').trim();

  if (existingTitle && !isGenericOperationalTitle(existingTitle)) {
    return existingTitle;
  }

  if (incidentType === 'Crowd') {
    return `${severity} crowd flow alert near ${cleanZoneName}`;
  }

  if (incidentType === 'Health') {
    return `${severity} medical response required in ${cleanZoneName}`;
  }

  if (incidentType === 'Lost') {
    return `Missing person support request in ${cleanZoneName}`;
  }

  return `${severity} SOS response in ${cleanZoneName}`;
}

function buildOperationalDescription(row, zoneName, severity) {
  const existingDescription = String(row.description || '').trim();
  if (existingDescription && !isGenericOperationalDescription(existingDescription)) {
    return existingDescription;
  }

  const cleanZoneName = zoneName || 'the assigned operational zone';

  if (row.type === 'HAZARD') {
    return `Field monitoring indicates restricted pedestrian movement near ${cleanZoneName}. Site coordination should review flow pressure, guide rerouting, and issue a crowd advisory if density increases further.`;
  }

  if (row.type === 'MEDICAL') {
    return `A ${severity.toLowerCase()} medical assistance case has been logged near ${cleanZoneName}. Dispatch teams should verify the pilgrim's condition, stabilize the area, and provide first-response support.`;
  }

  if (row.type === 'LOST_PERSON' || row.type === 'MISSING_PERSON') {
    return `A missing-person support case has been opened near ${cleanZoneName}. Field teams should coordinate verification and guided reunification.`;
  }

  return `A ${severity.toLowerCase()} support incident has been opened near ${cleanZoneName}. Field teams should review situational context and respond according to protocol.`;
}

function summarizeAuditAction(action, entityType, details = {}) {
  switch (action) {
    case 'PORTAL_LOGIN':
      return `Portal login completed for ${details.actorName || details.actorEmail || entityType || 'an operator'}.`;
    case 'PORTAL_LOGIN_FAILED':
      return `Failed portal login attempt recorded for ${details.actorEmail || entityType || 'an operator'}.`;
    case 'PORTAL_PASSWORD_CHANGED':
      return `Local portal password updated for ${details.actorEmail || entityType || 'an operator'}.`;
    case 'PORTAL_USER_CREATED':
      return `Portal account created for ${details.targetName || entityType || 'a new operator'}.`;
    case 'PORTAL_USER_UPDATED':
      return `Portal account updated for ${details.targetName || entityType || 'an operator'}.`;
    case 'PORTAL_CREDENTIAL_RESET':
      return `Temporary credentials generated for ${details.targetName || entityType || 'an operator'}.`;
    case 'SECURITY_POLICY_UPDATED':
      return 'Security policy settings were updated.';
    case 'RECOVERY_SNAPSHOT_CREATED':
      return `Recovery snapshot ${details.snapshotId || entityType || ''} created successfully.`.trim();
    case 'RECOVERY_SNAPSHOT_RESTORED':
      return `System recovery executed from snapshot ${details.snapshotId || entityType || ''}.`.trim();
    case 'RECOVERY_SYNC_TRIGGERED':
      return 'Operational website data was refreshed from the app backend.';
    case 'BROADCAST_WARNING':
      return `Broadcast warning issued for ${details.zone || entityType || 'an operational zone'}.`;
    case 'INCIDENT_DISPATCHED':
      return `Volunteer dispatch sent for incident ${details.incidentId || entityType || ''}.`.trim();
    case 'INCIDENT_LOGGED':
      return `Operational incident ${details.incidentId || entityType || ''} was logged.`.trim();
    default:
      return `${action.replace(/_/g, ' ')} recorded.`;
  }
}

function auditSeverity(action) {
  if (['RECOVERY_SNAPSHOT_RESTORED', 'SECURITY_POLICY_UPDATED', 'RECOVERY_SYNC_TRIGGERED', 'PORTAL_LOGIN_FAILED'].includes(action)) return 'WARNING';
  if (['BROADCAST_WARNING', 'INCIDENT_DISPATCHED'].includes(action)) return 'CRITICAL';
  return 'INFO';
}

function formatAuditEvent(row) {
  let details = {};
  try {
    details = row.details ? JSON.parse(row.details) : {};
  } catch {
    details = {};
  }

  return {
    id: row.id,
    action: row.action,
    entityType: row.entity_type || 'SYSTEM',
    entityId: row.entity_id || '',
    time: row.created_at,
    severity: auditSeverity(row.action),
    actor: details.actorName || details.actorEmail || details.actorRole || 'System',
    summary: summarizeAuditAction(row.action, row.entity_type, details),
  };
}

async function recordSystemLog(run, entry) {
  const details = entry.details == null ? null : JSON.stringify(entry.details);
  await run(
    `INSERT INTO System_Logs (id, user_id, action, entity_type, entity_id, details, ip_address, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
    [
      makeLogId(),
      entry.userId || null,
      entry.action,
      entry.entityType || null,
      entry.entityId || null,
      details,
      entry.ipAddress || null,
    ]
  );
}

function buildIncidentRecord(row, zones, pilgrimLookup) {
  const directZone = zones.find((zone) => zone.id === row.zone_id);
  const nearestZone = findNearestZone(Number(row.latitude), Number(row.longitude), zones);
  const fallbackZone = directZone || nearestZone;
  const lat = Number.isFinite(row.latitude) ? row.latitude : fallbackZone?.center_lat;
  const lng = Number.isFinite(row.longitude) ? row.longitude : fallbackZone?.center_lng;
  const severity = priorityToSeverity(Number(row.priority || 3));
  const pilgrim = pilgrimLookup.get(row.pilgrim_id);
  const locationName = fallbackZone?.name || 'Operational Zone';
  const title = buildOperationalIncidentTitle(row, locationName, severity);

  return {
    id: row.id,
    reference: buildIncidentReference(row.id),
    title,
    type: typeLabel(row.type),
    status: incidentStatusLabel(row.status, severity),
    location: projectCoordinate(lat, lng, zones),
    zoneId: directZone?.id || fallbackZone?.id || null,
    locationName,
    timeReported: row.created_at,
    severity,
    description: buildOperationalDescription(row, locationName, severity),
    assignedResourceId: row.assigned_volunteer_id || undefined,
    assignedResourceName: row.assigned_volunteer_id ? buildVolunteerAlias(row.assigned_volunteer_id, row.assigned_volunteer_type) : undefined,
    pilgrim: pilgrim
      ? {
          id: pilgrim.id,
          name: pilgrim.name,
          nationality: pilgrim.nationality,
          age: pilgrim.age,
          gender: pilgrim.gender,
          medicalHistory: pilgrim.medicalHistory,
          vitals: pilgrim.vitals,
        }
      : undefined,
  };
}

function buildResourceRecord(row, zones) {
  const lat = Number.isFinite(row.current_lat) ? row.current_lat : undefined;
  const lng = Number.isFinite(row.current_lng) ? row.current_lng : undefined;

  return {
    id: row.id,
    name: buildVolunteerAlias(row.id, row.volunteer_type),
    type: row.volunteer_type === 'Medical' ? 'Ambulance' : 'Volunteer',
    specialty: row.volunteer_type || 'Field',
    status: row.status === 'BUSY' ? 'Busy' : row.status === 'ON_DUTY' ? 'Available' : 'Offline',
    location: projectCoordinate(lat, lng, zones),
    latitude: lat ?? null,
    longitude: lng ?? null,
  };
}

function formatPortalUser(row) {
  return {
    id: row.id,
    name: row.full_name,
    role: mapPortalRole(row.role),
    email: row.email,
    status: mapStatusLabel(row.status),
    lastLogin: formatDateTime(row.last_login),
    authType: row.auth_type,
    badgeId: row.badge_id || '',
    department: row.department || '',
    phone: row.phone || '',
    location: row.location || '',
  };
}

function toCsv(rows, headers) {
  const escape = (value) => {
    const text = value == null ? '' : String(value);
    if (/[",\n]/.test(text)) {
      return `"${text.replace(/"/g, '""')}"`;
    }
    return text;
  };

  const lines = [
    headers.map((header) => escape(header.label)).join(','),
    ...rows.map((row) => headers.map((header) => escape(row[header.key])).join(',')),
  ];

  return lines.join('\n');
}

module.exports = {
  buildIncidentRecord,
  buildResourceRecord,
  buildPilgrimAlias,
  buildIncidentReference,
  buildVolunteerAlias,
  formatAuditEvent,
  formatPortalUser,
  hashPassword,
  projectCoordinate,
  recordSystemLog,
  toCsv,
};
