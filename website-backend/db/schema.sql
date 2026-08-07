-- Mulabbi Platform v3 Database Schema
-- Added: Health_Readings table, chronic_conditions on Pilgrims

-- Zones: geographic segmentation of the pilgrimage area
CREATE TABLE IF NOT EXISTS Zones (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT,
  center_lat REAL NOT NULL,
  center_lng REAL NOT NULL,
  radius_meters REAL DEFAULT 500,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Users: unified authentication table
CREATE TABLE IF NOT EXISTS Users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE,
  national_id TEXT UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL CHECK(role IN ('PILGRIM', 'VOLUNTEER', 'ADMIN')),
  city TEXT,
  date_of_birth TEXT,
  is_active INTEGER DEFAULT 1,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- Pilgrims: pilgrim-specific profile data
CREATE TABLE IF NOT EXISTS Pilgrims (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES Users(id) ON DELETE CASCADE,
  blood_type TEXT,
  allergies TEXT, -- JSON array stored as text
  languages TEXT, -- JSON array stored as text
  chronic_conditions TEXT, -- JSON array: e.g. ["diabetes", "hypertension"]
  health_risk_level INTEGER DEFAULT 1, -- Latest risk level: 1=LOW, 2=MODERATE, 3=HIGH
  emergency_contact_name TEXT,
  emergency_contact_phone TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Health_Readings: pilgrim health vital sign history
CREATE TABLE IF NOT EXISTS Health_Readings (
  id TEXT PRIMARY KEY,
  pilgrim_id TEXT NOT NULL REFERENCES Pilgrims(id),
  heart_rate REAL NOT NULL,          -- Raw BPM
  temperature REAL NOT NULL,         -- Raw °C
  has_chronic INTEGER DEFAULT 0,     -- 0 or 1
  hr_normalized REAL,                -- [0, 1]
  temp_normalized REAL,              -- [0, 1]
  health_score REAL NOT NULL,        -- Weighted score [0, 1]
  risk_level INTEGER NOT NULL,       -- 1, 2, or 3
  risk_label TEXT NOT NULL,          -- LOW, MODERATE, HIGH
  recorded_at TEXT DEFAULT (datetime('now'))
);

-- Volunteers: volunteer-specific profile data
CREATE TABLE IF NOT EXISTS Volunteers (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES Users(id) ON DELETE CASCADE,
  volunteer_type TEXT DEFAULT 'General' CHECK(volunteer_type IN ('General', 'Medical', 'Translation', 'Guide')),
  status TEXT DEFAULT 'OFF_DUTY' CHECK(status IN ('ON_DUTY', 'OFF_DUTY', 'BUSY')),
  preferred_shift TEXT DEFAULT 'DAY' CHECK(preferred_shift IN ('DAY', 'NIGHT')),
  zone_id TEXT REFERENCES Zones(id),
  current_lat REAL,
  current_lng REAL,
  active_task_count INTEGER DEFAULT 0,
  rating REAL DEFAULT 5.0,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Incidents: SOS / assistance requests from pilgrims
-- NOTE: SQLite CHECK constraints cannot be altered in-place.
-- This block performs a safe migration (copy → drop → rename) to expand supported incident types.
DROP TABLE IF EXISTS Incidents_new;
CREATE TABLE IF NOT EXISTS Incidents_new (
  id TEXT PRIMARY KEY,
  pilgrim_id TEXT NOT NULL REFERENCES Pilgrims(id),
  type TEXT NOT NULL CHECK(type IN ('SOS', 'MEDICAL', 'LOST_PERSON', 'NAVIGATION', 'HAZARD', 'GENERAL', 'NON_URGENT', 'MISSING_PERSON')),
  priority INTEGER NOT NULL DEFAULT 3, -- 1=highest (SOS), 5=lowest (GENERAL)
  title TEXT,
  description TEXT,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  status TEXT DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'VERIFIED', 'FALSE_ALARM', 'ASSIGNED', 'EN_ROUTE', 'ASSISTING', 'RESOLVED', 'CLOSED')),
  zone_id TEXT REFERENCES Zones(id),
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  resolved_at TEXT
);

-- Ensure a source table exists for the copy step on fresh databases.
-- (On existing databases, this does nothing.)
CREATE TABLE IF NOT EXISTS Incidents (
  id TEXT PRIMARY KEY,
  pilgrim_id TEXT NOT NULL REFERENCES Pilgrims(id),
  type TEXT NOT NULL,
  priority INTEGER NOT NULL DEFAULT 3,
  title TEXT,
  description TEXT,
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  status TEXT DEFAULT 'PENDING',
  zone_id TEXT REFERENCES Zones(id),
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  resolved_at TEXT
);

INSERT OR IGNORE INTO Incidents_new (id, pilgrim_id, type, priority, title, description, latitude, longitude, status, zone_id, created_at, updated_at, resolved_at)
SELECT id, pilgrim_id, type, priority, title, description, latitude, longitude, status, zone_id, created_at, updated_at, resolved_at
FROM Incidents;

DROP TABLE IF EXISTS Incidents;
ALTER TABLE Incidents_new RENAME TO Incidents;

-- Missing_Person_Reports: structured data for missing persons cases (linked to an Incident)
CREATE TABLE IF NOT EXISTS Missing_Person_Reports (
  id TEXT PRIMARY KEY,
  incident_id TEXT NOT NULL UNIQUE REFERENCES Incidents(id) ON DELETE CASCADE,
  reporter_user_id TEXT NOT NULL REFERENCES Users(id),
  missing_full_name TEXT,
  age_range TEXT,
  gender TEXT,
  clothing_description TEXT,
  last_seen_time TEXT,
  notes TEXT,
  last_seen_lat REAL NOT NULL,
  last_seen_lng REAL NOT NULL,
  found_at TEXT,
  found_lat REAL,
  found_lng REAL,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- Volunteer_Tasks: links volunteers to incidents
CREATE TABLE IF NOT EXISTS Volunteer_Tasks (
  id TEXT PRIMARY KEY,
  incident_id TEXT NOT NULL REFERENCES Incidents(id),
  volunteer_id TEXT NOT NULL REFERENCES Volunteers(id),
  status TEXT DEFAULT 'PENDING' CHECK(status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'EN_ROUTE', 'ASSISTING', 'COMPLETED', 'REASSIGNED')),
  assigned_at TEXT DEFAULT (datetime('now')),
  accepted_at TEXT,
  completed_at TEXT,
  rejection_reason TEXT
);

-- Support_Messages: direct communication between pilgrim and volunteer
CREATE TABLE IF NOT EXISTS Support_Messages (
  id TEXT PRIMARY KEY,
  incident_id TEXT NOT NULL REFERENCES Incidents(id),
  sender_id TEXT NOT NULL REFERENCES Users(id),
  receiver_id TEXT NOT NULL REFERENCES Users(id),
  message TEXT NOT NULL,
  message_type TEXT DEFAULT 'TEXT' CHECK(message_type IN ('TEXT', 'LOCATION', 'IMAGE', 'SYSTEM')),
  is_read INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Notifications: push notification records
CREATE TABLE IF NOT EXISTS Notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES Users(id),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  type TEXT DEFAULT 'INFO' CHECK(type IN ('INFO', 'ALERT', 'ASSIGNMENT', 'MESSAGE', 'STATUS_UPDATE')),
  data TEXT, -- JSON payload
  is_read INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Treatment_Records: post-resolution reports
CREATE TABLE IF NOT EXISTS Treatment_Records (
  id TEXT PRIMARY KEY,
  incident_id TEXT NOT NULL REFERENCES Incidents(id),
  volunteer_id TEXT NOT NULL REFERENCES Volunteers(id),
  treatment_type TEXT,
  description TEXT NOT NULL,
  supplies_used TEXT, -- JSON array
  pilgrim_condition_after TEXT,
  feedback_rating INTEGER CHECK(feedback_rating BETWEEN 1 AND 5),
  feedback_comment TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

-- RealTime_Locations: GPS coordinate history
CREATE TABLE IF NOT EXISTS RealTime_Locations (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES Users(id),
  latitude REAL NOT NULL,
  longitude REAL NOT NULL,
  accuracy REAL,
  heading REAL,
  speed REAL,
  recorded_at TEXT DEFAULT (datetime('now'))
);

-- System_Logs: audit trail
CREATE TABLE IF NOT EXISTS System_Logs (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES Users(id),
  action TEXT NOT NULL,
  entity_type TEXT,
  entity_id TEXT,
  details TEXT, -- JSON
  ip_address TEXT,
  created_at TEXT DEFAULT (datetime('now'))
);

-- Portal_Users: internal website operators for MoHU and administration
CREATE TABLE IF NOT EXISTS Portal_Users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('MOHU', 'ADMIN', 'VOLUNTEER')),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK(status IN ('ACTIVE', 'INACTIVE')),
  auth_type TEXT NOT NULL DEFAULT 'LOCAL' CHECK(auth_type IN ('LOCAL', 'NAFATH')),
  badge_id TEXT,
  department TEXT,
  phone TEXT,
  location TEXT,
  last_login TEXT,
  must_reset_password INTEGER DEFAULT 0,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

-- Portal_Security_Settings: persisted global configuration for admin security controls
CREATE TABLE IF NOT EXISTS Portal_Security_Settings (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  min_password_length INTEGER NOT NULL DEFAULT 12,
  password_expiration_days INTEGER NOT NULL DEFAULT 90,
  nafath_mandatory INTEGER NOT NULL DEFAULT 1,
  session_timeout_minutes INTEGER NOT NULL DEFAULT 15,
  max_login_attempts INTEGER NOT NULL DEFAULT 5,
  lockout_duration_minutes INTEGER NOT NULL DEFAULT 30,
  require_special_chars INTEGER NOT NULL DEFAULT 1,
  ip_whitelist TEXT DEFAULT '',
  updated_at TEXT DEFAULT (datetime('now'))
);

-- Portal_Recovery_Snapshots: available backup/recovery points surfaced in the website
CREATE TABLE IF NOT EXISTS Portal_Recovery_Snapshots (
  id TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'FULL' CHECK(kind IN ('FULL', 'INCREMENTAL')),
  backup_path TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  integrity_status TEXT NOT NULL DEFAULT 'SECURE' CHECK(integrity_status IN ('SECURE', 'WARNING', 'FAILED')),
  status TEXT NOT NULL DEFAULT 'AVAILABLE' CHECK(status IN ('AVAILABLE', 'RESTORED', 'ARCHIVED')),
  created_at TEXT DEFAULT (datetime('now')),
  restored_at TEXT
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_users_email ON Users(email);
CREATE INDEX IF NOT EXISTS idx_users_national_id ON Users(national_id);
CREATE INDEX IF NOT EXISTS idx_incidents_pilgrim ON Incidents(pilgrim_id);
CREATE INDEX IF NOT EXISTS idx_incidents_status ON Incidents(status);
CREATE INDEX IF NOT EXISTS idx_volunteer_tasks_incident ON Volunteer_Tasks(incident_id);
CREATE INDEX IF NOT EXISTS idx_volunteer_tasks_volunteer ON Volunteer_Tasks(volunteer_id);
CREATE INDEX IF NOT EXISTS idx_messages_incident ON Support_Messages(incident_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON Notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_locations_user ON RealTime_Locations(user_id);
CREATE INDEX IF NOT EXISTS idx_volunteers_status ON Volunteers(status);
CREATE INDEX IF NOT EXISTS idx_health_readings_pilgrim ON Health_Readings(pilgrim_id);
CREATE INDEX IF NOT EXISTS idx_portal_users_email ON Portal_Users(email);
CREATE INDEX IF NOT EXISTS idx_system_logs_created_at ON System_Logs(created_at);

-- Seed Zones (Makkah pilgrimage areas)
INSERT OR IGNORE INTO Zones (id, name, description, center_lat, center_lng, radius_meters) VALUES
  ('zone-haram', 'Al-Masjid Al-Haram', 'The Sacred Mosque area including Mataf and Masa', 21.4225, 39.8262, 800),
  ('zone-mina', 'Mina', 'Tent city area for Hajj rituals', 21.4134, 39.8933, 1500),
  ('zone-arafat', 'Arafat', 'Mount Arafat standing area', 21.3549, 39.9842, 2000),
  ('zone-muzdalifah', 'Muzdalifah', 'Open area between Mina and Arafat', 21.3856, 39.9283, 1200),
  ('zone-jamarat', 'Jamarat Bridge', 'Stoning of the Devil ritual site', 21.4195, 39.8727, 400);

-- Seed Users (fallback only; production-style names for offline website operation)
-- USERS
INSERT OR IGNORE INTO Users (id, email, national_id, password_hash, full_name, phone, role, city, date_of_birth)
VALUES 
('1','ops.control@mohu.gov.sa','1234567890','hashedpassword','Khalid Al-Rashid','+966500000001','ADMIN','Makkah','1984-01-12'),
('2','medic.unit.01@mohu.gov.sa','2000000001','hashedpassword','Dr. Omar Hassan','+966500000002','VOLUNTEER','Makkah','1992-06-18'),
('3','guide.unit.02@mohu.gov.sa','2000000002','hashedpassword','Aisha Karim','+966500000003','VOLUNTEER','Makkah','1995-09-27'),
('4','pilgrim.case.104@mohu.local','3000000001','hashedpassword','Muhammad Rahman','+966500000004','PILGRIM','Indonesia','1989-03-14'),
('5','pilgrim.case.105@mohu.local','3000000002','hashedpassword','Fatima Qureshi','+966500000005','PILGRIM','Pakistan','1978-11-02');

-- PILGRIMS
INSERT OR IGNORE INTO Pilgrims (
  id, user_id, blood_type, allergies, languages, chronic_conditions, health_risk_level,
  emergency_contact_name, emergency_contact_phone
) VALUES
('p_4', '4', 'O+', '["Penicillin"]', '["Arabic","English","Indonesian"]', '["asthma"]', 3, 'Yusuf Rahman', '+966530000401'),
('p_5', '5', 'A+', '["None"]', '["Arabic","English","Urdu"]', '["diabetes"]', 1, 'Maryam Karim', '+966530000402');

-- VOLUNTEERS
INSERT OR IGNORE INTO Volunteers (id, user_id, volunteer_type, status, preferred_shift, zone_id)
VALUES
('2', '2', 'Medical', 'OFF_DUTY', 'DAY', 'zone-mina'),
('3', '3', 'Guide', 'OFF_DUTY', 'DAY', 'zone-haram');

-- HEALTH READINGS
INSERT OR IGNORE INTO Health_Readings (
  id, pilgrim_id, heart_rate, temperature, has_chronic, hr_normalized, temp_normalized,
  health_score, risk_level, risk_label, recorded_at
) VALUES
('HR-WEB-001', 'p_4', 112, 38.4, 1, 0.76, 0.78, 0.82, 3, 'HIGH', datetime('now', '-12 minutes')),
('HR-WEB-002', 'p_5', 82, 36.9, 1, 0.42, 0.28, 0.36, 1, 'LOW', datetime('now', '-22 minutes'));
