const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const { get, initDb, query, run, runSql } = require('./db/db');
const { hashPassword } = require('./utils/portal');
const authRoutes = require('./routes/auth');
const adminRoutes = require('./routes/admin');
const mohuRoutes = require('./routes/mohu');

const app = express();
const PORT = Number(process.env.PORT || 3100);
const APP_DB_PATH = process.env.MULABBI_APP_DB_PATH || path.resolve(
  __dirname,
  '..',
  'app',
  'backend',
  'db',
  'mulabbi.db'
);
const APP_BACKEND_BASE_URL = (process.env.MULABBI_APP_BACKEND_URL || 'http://127.0.0.1:3001').replace(/\/$/, '');
const WEBSITE_SYNC_KEY = process.env.MULABBI_WEBSITE_SYNC_KEY || 'mulabbi-internal-sync-dev';
const SYNC_INTERVAL_MS = Number(process.env.MULABBI_SYNC_INTERVAL_MS || 30000);

const sharedSyncStatus = {
  mode: 'startup-only',
  inProgress: false,
  lastAttemptAt: null,
  lastSuccessAt: null,
  lastResult: 'never-run',
  lastError: null,
};

app.use(cors());
app.use(express.json());

app.locals.syncSharedOperationalData = null;
app.locals.getSharedSyncStatus = () => ({ ...sharedSyncStatus });
app.locals.appBackendBaseUrl = APP_BACKEND_BASE_URL;
app.locals.websiteSyncKey = WEBSITE_SYNC_KEY;

function quoteIdentifier(value) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

function quoteString(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

async function getTableColumns(schemaName, tableName) {
  return query(`PRAGMA ${schemaName}.table_info(${quoteString(tableName)})`);
}

async function copySharedTableFromSource(schemaName, tableName) {
  const [sourceColumns, targetColumns] = await Promise.all([
    getTableColumns(schemaName, tableName),
    getTableColumns('main', tableName),
  ]);

  const sourceNames = new Set(sourceColumns.map((column) => column.name));
  const commonColumns = targetColumns
    .map((column) => column.name)
    .filter((columnName) => sourceNames.has(columnName));

  if (commonColumns.length === 0) {
    return;
  }

  const columnList = commonColumns.map((columnName) => quoteIdentifier(columnName)).join(', ');

  await run(
    `INSERT OR REPLACE INTO ${quoteIdentifier(tableName)} (${columnList})
     SELECT ${columnList}
     FROM ${quoteIdentifier(schemaName)}.${quoteIdentifier(tableName)}`
  );
}

async function ensurePortalUsers() {
  const existing = await get('SELECT COUNT(*) AS count FROM Portal_Users');
  if ((existing?.count || 0) > 0) return;

  const users = [
    {
      id: 'PORTAL-ADMIN-001',
      email: 'admin@mohu.gov.sa',
      password: 'Admin123!',
      fullName: 'Admin System',
      role: 'ADMIN',
      authType: 'LOCAL',
      department: 'IT Security',
      phone: '+966500000000',
      badgeId: 'ADM-001',
      location: 'Central HQ',
    },
    {
      id: 'PORTAL-MOHU-001',
      email: 'ops.supervisor@mohu.gov.sa',
      password: 'Mohu123!',
      fullName: 'Khalid Al-Rashid',
      role: 'MOHU',
      authType: 'NAFATH',
      department: 'Crowd Operations',
      phone: '+966501234567',
      badgeId: 'MH-9921',
      location: 'Jamarat Control',
    },
    {
      id: 'PORTAL-MOHU-002',
      email: 'field.coordination@mohu.gov.sa',
      password: 'Mohu123!',
      fullName: 'Noura Al-Saud',
      role: 'MOHU',
      authType: 'NAFATH',
      department: 'Field Coordination',
      phone: '+966509998888',
      badgeId: 'MH-4421',
      location: 'Makkah HQ',
    },
    {
      id: 'PORTAL-VOL-001',
      email: 'vol.coordinator@mohu.gov.sa',
      password: 'Volunteer123!',
      fullName: 'Volunteer Coordinator',
      role: 'VOLUNTEER',
      authType: 'LOCAL',
      department: 'Volunteer Control',
      phone: '+966512221111',
      badgeId: 'VOL-200',
      location: 'Mina Sector 3',
    },
  ];

  for (const user of users) {
    await run(
      `INSERT INTO Portal_Users (
        id, email, password_hash, full_name, role, status, auth_type, badge_id, department, phone, location,
        must_reset_password, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?, ?, ?, datetime('now'), datetime('now'))`,
      [
        user.id,
        user.email,
        hashPassword(user.password),
        user.fullName,
        user.role,
        user.authType,
        user.badgeId,
        user.department,
        user.phone,
        user.location,
        0,
      ]
    );
  }
}

async function normalizeDefaultPortalUsers() {
  await run(
    `UPDATE Portal_Users
     SET must_reset_password = 0,
         updated_at = datetime('now')
     WHERE id IN ('PORTAL-ADMIN-001', 'PORTAL-MOHU-001', 'PORTAL-MOHU-002')`
  );
}

async function ensureSecurityDefaults() {
  await run(
    `INSERT INTO Portal_Security_Settings (
      id, min_password_length, password_expiration_days, nafath_mandatory, session_timeout_minutes,
      max_login_attempts, lockout_duration_minutes, require_special_chars, ip_whitelist, updated_at
    ) VALUES (1, 12, 90, 1, 15, 5, 30, 1, '10.20.1.0/24
192.168.100.0/24', datetime('now'))
    ON CONFLICT(id) DO NOTHING`
  );
}

async function ensureVolunteerReadiness() {
  const zones = await query('SELECT * FROM Zones ORDER BY name');
  const zoneMap = new Map(zones.map((zone) => [zone.id, zone]));
  const volunteerSeeds = [
    { userId: '2', volunteerType: 'Medical', zoneId: 'zone-mina' },
    { userId: '3', volunteerType: 'Guide', zoneId: 'zone-haram' },
  ];

  for (const seed of volunteerSeeds) {
    const volunteer = await get('SELECT id, status FROM Volunteers WHERE user_id = ?', [seed.userId]);
    const zone = zoneMap.get(seed.zoneId);
    if (!volunteer || !zone) continue;

    await run(
      `UPDATE Volunteers
       SET volunteer_type = ?,
           zone_id = ?,
           current_lat = ?,
           current_lng = ?,
           status = CASE WHEN status = 'BUSY' THEN 'BUSY' ELSE 'ON_DUTY' END
       WHERE id = ?`,
      [seed.volunteerType, zone.id, zone.center_lat, zone.center_lng, volunteer.id]
    );
  }
}

async function ensureOperationalIncidents() {
  const incidentCount = await get('SELECT COUNT(*) AS count FROM Incidents');
  if ((incidentCount?.count || 0) > 0) return;

  const pilgrims = await query('SELECT id FROM Pilgrims ORDER BY created_at ASC LIMIT 3');
  const zones = await query(
    `SELECT *
     FROM Zones
     WHERE id IN ('zone-jamarat', 'zone-haram', 'zone-mina')
     ORDER BY CASE id
       WHEN 'zone-jamarat' THEN 0
       WHEN 'zone-haram' THEN 1
       WHEN 'zone-mina' THEN 2
       ELSE 3
     END`
  );

  if (pilgrims.length === 0 || zones.length < 3) return;

  const seeds = [
    {
      id: 'INC-WEB-001',
      pilgrimId: pilgrims[0]?.id,
      type: 'SOS',
      priority: 1,
      title: 'Heat stress near Jamarat',
      description: 'Pilgrim collapsed during heavy crowd movement and needs urgent medical attention.',
      zone: zones[0],
      status: 'PENDING',
      createdAt: new Date(Date.now() - 5 * 60 * 1000).toISOString(),
    },
    {
      id: 'INC-WEB-002',
      pilgrimId: pilgrims[1]?.id || pilgrims[0]?.id,
      type: 'HAZARD',
      priority: 2,
      title: 'Crowd compression warning',
      description: 'Rapid density increase reported by field monitors and requires broadcast warning.',
      zone: zones[1],
      status: 'PENDING',
      createdAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    },
    {
      id: 'INC-WEB-003',
      pilgrimId: pilgrims[2]?.id || pilgrims[0]?.id,
      type: 'MEDICAL',
      priority: 3,
      title: 'Minor injury at Mina pathway',
      description: 'Pilgrim requires guided support and first-response assessment.',
      zone: zones[2],
      status: 'ASSIGNED',
      createdAt: new Date(Date.now() - 45 * 60 * 1000).toISOString(),
    },
  ].filter((seed) => seed.pilgrimId && seed.zone);

  for (const seed of seeds) {
    await run(
      `INSERT INTO Incidents (
        id, pilgrim_id, type, priority, title, description, latitude, longitude, status, zone_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        seed.id,
        seed.pilgrimId,
        seed.type,
        seed.priority,
        seed.title,
        seed.description,
        seed.zone.center_lat,
        seed.zone.center_lng,
        seed.status,
        seed.zone.id,
        seed.createdAt,
        seed.createdAt,
      ]
    );
  }
}

async function ensureOperationalProfiles() {
  const userSeeds = [
    {
      id: '4',
      city: 'Indonesia',
      dateOfBirth: '1989-03-14',
      phone: '+966540000004',
    },
    {
      id: '5',
      city: 'Pakistan',
      dateOfBirth: '1978-11-02',
      phone: '+966540000005',
    },
  ];

  for (const seed of userSeeds) {
    await run(
      `UPDATE Users
       SET city = CASE WHEN city IS NULL OR city = '' THEN ? ELSE city END,
           date_of_birth = CASE WHEN date_of_birth IS NULL OR date_of_birth = '' THEN ? ELSE date_of_birth END,
           phone = CASE WHEN phone IS NULL OR phone = '' THEN ? ELSE phone END,
           updated_at = datetime('now')
       WHERE id = ?`,
      [seed.city, seed.dateOfBirth, seed.phone, seed.id]
    );
  }

  const pilgrimSeeds = [
    {
      id: 'p_4',
      userId: '4',
      bloodType: 'O+',
      allergies: '["Penicillin"]',
      languages: '["Arabic","English","Indonesian"]',
      chronicConditions: '["asthma"]',
      healthRiskLevel: 3,
      emergencyContactName: 'Yusuf Rahman',
      emergencyContactPhone: '+966530000401',
    },
    {
      id: 'p_5',
      userId: '5',
      bloodType: 'A+',
      allergies: '["None"]',
      languages: '["Arabic","English","Urdu"]',
      chronicConditions: '["diabetes"]',
      healthRiskLevel: 1,
      emergencyContactName: 'Maryam Karim',
      emergencyContactPhone: '+966530000402',
    },
  ];

  for (const seed of pilgrimSeeds) {
    const pilgrim = await get('SELECT id FROM Pilgrims WHERE user_id = ?', [seed.userId]);

    if (!pilgrim) {
      await run(
        `INSERT INTO Pilgrims (
          id, user_id, blood_type, allergies, languages, chronic_conditions, health_risk_level,
          emergency_contact_name, emergency_contact_phone, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
        [
          seed.id,
          seed.userId,
          seed.bloodType,
          seed.allergies,
          seed.languages,
          seed.chronicConditions,
          seed.healthRiskLevel,
          seed.emergencyContactName,
          seed.emergencyContactPhone,
        ]
      );
      continue;
    }

    await run(
      `UPDATE Pilgrims
       SET blood_type = CASE WHEN blood_type IS NULL OR blood_type = '' THEN ? ELSE blood_type END,
           allergies = CASE WHEN allergies IS NULL OR allergies = '' THEN ? ELSE allergies END,
           languages = CASE WHEN languages IS NULL OR languages = '' THEN ? ELSE languages END,
           chronic_conditions = CASE WHEN chronic_conditions IS NULL OR chronic_conditions = '' THEN ? ELSE chronic_conditions END,
           health_risk_level = CASE WHEN health_risk_level IS NULL OR health_risk_level = 0 THEN ? ELSE health_risk_level END,
           emergency_contact_name = CASE WHEN emergency_contact_name IS NULL OR emergency_contact_name = '' THEN ? ELSE emergency_contact_name END,
           emergency_contact_phone = CASE WHEN emergency_contact_phone IS NULL OR emergency_contact_phone = '' THEN ? ELSE emergency_contact_phone END
       WHERE user_id = ?`,
      [
        seed.bloodType,
        seed.allergies,
        seed.languages,
        seed.chronicConditions,
        seed.healthRiskLevel,
        seed.emergencyContactName,
        seed.emergencyContactPhone,
        seed.userId,
      ]
    );
  }
}

async function ensureSeedHealthReadings() {
  const readings = [
    {
      id: 'HR-WEB-001',
      pilgrimId: 'p_4',
      heartRate: 112,
      temperature: 38.4,
      hasChronic: 1,
      hrNormalized: 0.76,
      tempNormalized: 0.78,
      healthScore: 0.82,
      riskLevel: 3,
      riskLabel: 'HIGH',
      recordedAt: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
    },
    {
      id: 'HR-WEB-002',
      pilgrimId: 'p_5',
      heartRate: 82,
      temperature: 36.9,
      hasChronic: 1,
      hrNormalized: 0.42,
      tempNormalized: 0.28,
      healthScore: 0.36,
      riskLevel: 1,
      riskLabel: 'LOW',
      recordedAt: new Date(Date.now() - 22 * 60 * 1000).toISOString(),
    },
  ];

  for (const reading of readings) {
    const existing = await get(
      `SELECT id
       FROM Health_Readings
       WHERE pilgrim_id = ?
       ORDER BY datetime(recorded_at) DESC
       LIMIT 1`,
      [reading.pilgrimId]
    );

    if (existing) continue;

    await run(
      `INSERT INTO Health_Readings (
        id, pilgrim_id, heart_rate, temperature, has_chronic, hr_normalized, temp_normalized,
        health_score, risk_level, risk_label, recorded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        reading.id,
        reading.pilgrimId,
        reading.heartRate,
        reading.temperature,
        reading.hasChronic,
        reading.hrNormalized,
        reading.tempNormalized,
        reading.healthScore,
        reading.riskLevel,
        reading.riskLabel,
        reading.recordedAt,
      ]
    );
  }
}

async function ensureSeedIncidentDetails() {
  const zones = await query(`SELECT id, center_lat, center_lng FROM Zones WHERE id IN ('zone-jamarat', 'zone-haram', 'zone-mina')`);
  const zoneMap = new Map(zones.map((zone) => [zone.id, zone]));
  const seededIncidents = [
    {
      id: 'INC-WEB-001',
      zoneId: 'zone-jamarat',
      type: 'SOS',
      priority: 1,
      title: 'Heat stress near Jamarat',
      description: 'Pilgrim collapsed during heavy crowd movement and needs urgent medical attention.',
      status: 'PENDING',
    },
    {
      id: 'INC-WEB-002',
      zoneId: 'zone-haram',
      type: 'HAZARD',
      priority: 2,
      title: 'Crowd compression warning',
      description: 'Rapid density increase reported by field monitors and requires broadcast warning.',
      status: 'PENDING',
    },
    {
      id: 'INC-WEB-003',
      zoneId: 'zone-mina',
      type: 'MEDICAL',
      priority: 3,
      title: 'Minor injury at Mina pathway',
      description: 'Pilgrim requires guided support and first-response assessment.',
      status: 'ASSIGNED',
    },
  ];

  for (const seed of seededIncidents) {
    const zone = zoneMap.get(seed.zoneId);
    if (!zone) continue;

    await run(
      `UPDATE Incidents
       SET zone_id = ?,
           latitude = ?,
           longitude = ?,
           type = ?,
           priority = ?,
           title = ?,
           description = ?,
           status = ?,
           updated_at = datetime('now')
       WHERE id = ?`,
      [
        zone.id,
        zone.center_lat,
        zone.center_lng,
        seed.type,
        seed.priority,
        seed.title,
        seed.description,
        seed.status,
        seed.id,
      ]
    );
  }
}

async function ensureSeedAssignment() {
  const incident = await get(`SELECT id, created_at, updated_at FROM Incidents WHERE id = 'INC-WEB-003'`);
  const volunteer = await get(`SELECT id FROM Volunteers WHERE user_id = '2'`);

  if (!incident || !volunteer) return;

  const taskId = `task-${incident.id}-${volunteer.id}`;
  const assignedAt = incident.created_at || new Date(Date.now() - 40 * 60 * 1000).toISOString();
  const acceptedAt = new Date(new Date(assignedAt).getTime() + 4 * 60 * 1000).toISOString();

  await run(
    `INSERT OR IGNORE INTO Volunteer_Tasks (
      id, incident_id, volunteer_id, status, assigned_at, accepted_at
    ) VALUES (?, ?, ?, 'ACCEPTED', ?, ?)`,
    [taskId, incident.id, volunteer.id, assignedAt, acceptedAt]
  );
}

async function synchronizeOperationalState() {
  const activeTaskStatuses = ['PENDING', 'ACCEPTED', 'EN_ROUTE', 'ASSISTING'];

  const volunteers = await query('SELECT id, current_lat, current_lng, status FROM Volunteers');
  for (const volunteer of volunteers) {
    const taskCountRow = await get(
      `SELECT COUNT(*) AS count
       FROM Volunteer_Tasks
       WHERE volunteer_id = ?
         AND status IN (${activeTaskStatuses.map(() => '?').join(', ')})`,
      [volunteer.id, ...activeTaskStatuses]
    );

    const activeTaskCount = taskCountRow?.count || 0;
    const nextStatus =
      activeTaskCount > 0
        ? 'BUSY'
        : volunteer.current_lat != null && volunteer.current_lng != null
          ? 'ON_DUTY'
          : 'OFF_DUTY';

    await run(
      `UPDATE Volunteers
       SET active_task_count = ?,
           status = ?
       WHERE id = ?`,
      [activeTaskCount, nextStatus, volunteer.id]
    );
  }

  const incidents = await query('SELECT id, status FROM Incidents');
  for (const incident of incidents) {
    const taskCountRow = await get(
      `SELECT COUNT(*) AS count
       FROM Volunteer_Tasks
       WHERE incident_id = ?
         AND status IN (${activeTaskStatuses.map(() => '?').join(', ')})`,
      [incident.id, ...activeTaskStatuses]
    );

    const hasActiveTask = (taskCountRow?.count || 0) > 0;
    if (hasActiveTask && incident.status !== 'ASSIGNED') {
      await run(`UPDATE Incidents SET status = 'ASSIGNED', updated_at = datetime('now') WHERE id = ?`, [incident.id]);
    }

    if (!hasActiveTask && incident.status === 'ASSIGNED') {
      await run(`UPDATE Incidents SET status = 'PENDING', updated_at = datetime('now') WHERE id = ?`, [incident.id]);
    }
  }
}

async function syncSharedOperationalData() {
  if (sharedSyncStatus.inProgress) {
    return sharedSyncStatus.lastResult === 'success';
  }

  sharedSyncStatus.inProgress = true;
  sharedSyncStatus.lastAttemptAt = new Date().toISOString();
  sharedSyncStatus.mode = 'app-to-website-sync';

  if (!fs.existsSync(APP_DB_PATH)) {
    console.warn(`App database not found at ${APP_DB_PATH}. Falling back to website seed data.`);
    sharedSyncStatus.inProgress = false;
    sharedSyncStatus.lastResult = 'missing-source';
    sharedSyncStatus.lastError = `App database not found at ${APP_DB_PATH}.`;
    return false;
  }

  const sourceSchema = 'app_source';
  const syncTables = [
    'Zones',
    'Users',
    'Pilgrims',
    'Health_Readings',
    'Volunteers',
    'Incidents',
    'Missing_Person_Reports',
    'Volunteer_Tasks',
    'Support_Messages',
    'Notifications',
    'Treatment_Records',
    'RealTime_Locations',
  ];

  const deleteOrder = [
    'Support_Messages',
    'Treatment_Records',
    'Volunteer_Tasks',
    'Missing_Person_Reports',
    'Notifications',
    'RealTime_Locations',
    'Health_Readings',
    'Incidents',
    'Volunteers',
    'Pilgrims',
    'Users',
    'Zones',
  ];

  const insertOrder = [
    'Zones',
    'Users',
    'Pilgrims',
    'Health_Readings',
    'Volunteers',
    'Incidents',
    'Missing_Person_Reports',
    'Volunteer_Tasks',
    'Support_Messages',
    'Notifications',
    'Treatment_Records',
    'RealTime_Locations',
  ];

  let transactionStarted = false;
  let attached = false;

  try {
    await run(`ATTACH DATABASE ${quoteString(APP_DB_PATH)} AS ${quoteIdentifier(sourceSchema)}`);
    attached = true;

    const sourceTables = await query(
      `SELECT name
       FROM ${quoteIdentifier(sourceSchema)}.sqlite_master
       WHERE type = 'table'`
    );
    const sourceTableSet = new Set(sourceTables.map((row) => row.name));
    const availableTables = syncTables.filter((tableName) => sourceTableSet.has(tableName));

    if (availableTables.length === 0 || !sourceTableSet.has('Users') || !sourceTableSet.has('Incidents')) {
      console.warn(`Shared sync skipped because ${APP_DB_PATH} does not contain the expected operational tables.`);
      return false;
    }

    await run('PRAGMA foreign_keys = OFF');
    await run('BEGIN IMMEDIATE TRANSACTION');
    transactionStarted = true;

    for (const tableName of deleteOrder) {
      if (!availableTables.includes(tableName)) continue;
      await run(`DELETE FROM ${quoteIdentifier(tableName)}`);
    }

    for (const tableName of insertOrder) {
      if (!availableTables.includes(tableName)) continue;
      await copySharedTableFromSource(sourceSchema, tableName);
    }

    await run('COMMIT');
    transactionStarted = false;
    await run('PRAGMA foreign_keys = ON');

    console.log(`Synchronized shared operational data from app DB: ${APP_DB_PATH}`);
    sharedSyncStatus.inProgress = false;
    sharedSyncStatus.lastSuccessAt = new Date().toISOString();
    sharedSyncStatus.lastResult = 'success';
    sharedSyncStatus.lastError = null;
    return true;
  } catch (err) {
    if (transactionStarted) {
      try {
        await run('ROLLBACK');
      } catch {
        // Ignore rollback failures and surface the original sync error.
      }
    }
    try {
      await run('PRAGMA foreign_keys = ON');
    } catch {
      // Ignore reset failures here; the original error is more useful.
    }
    console.warn(`Shared sync failed: ${err.message}. Falling back to website seed data.`);
    sharedSyncStatus.inProgress = false;
    sharedSyncStatus.lastResult = 'failed';
    sharedSyncStatus.lastError = err.message;
    return false;
  } finally {
    if (attached) {
      try {
        await run(`DETACH DATABASE ${quoteIdentifier(sourceSchema)}`);
      } catch {
        // Ignore detach failures if the transaction already cleaned up.
      }
    }
    sharedSyncStatus.inProgress = false;
  }
}

async function bootstrap() {
  await initDb();

  const schemaPath = path.join(__dirname, 'db', 'schema.sql');
  const schema = fs.readFileSync(schemaPath, 'utf8');
  await runSql(schema);

  await ensurePortalUsers();
  await normalizeDefaultPortalUsers();
  await ensureSecurityDefaults();
  const syncedFromApp = await syncSharedOperationalData();

  if (!syncedFromApp) {
    await ensureOperationalProfiles();
    await ensureVolunteerReadiness();
    await ensureOperationalIncidents();
    await ensureSeedIncidentDetails();
    await ensureSeedHealthReadings();
    await ensureSeedAssignment();
    await synchronizeOperationalState();
  }

  app.locals.syncSharedOperationalData = syncSharedOperationalData;
}

app.get('/', (req, res) => {
  res.json({ name: 'Mulabbi website backend', status: 'ok' });
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'mulabbi-website-backend' });
});

app.get('/zones', async (req, res) => {
  try {
    const rows = await query('SELECT * FROM Zones ORDER BY name');
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.use('/auth', authRoutes);
app.use('/admin', adminRoutes);
app.use('/mohu', mohuRoutes);

bootstrap()
  .then(() => {
    if (SYNC_INTERVAL_MS >= 10000) {
      setInterval(() => {
        syncSharedOperationalData().catch((err) => {
          sharedSyncStatus.lastResult = 'failed';
          sharedSyncStatus.lastError = err.message;
          sharedSyncStatus.inProgress = false;
        });
      }, SYNC_INTERVAL_MS);
    }

    app.listen(PORT, () => {
      console.log(`Mulabbi website backend running on port ${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start Mulabbi website backend:', err);
    process.exitCode = 1;
  });
