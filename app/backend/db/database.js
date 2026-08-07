const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

const DB_PATH = path.join(__dirname, 'mulabbi.db');

let db = null;
let dbReady = false;
const DEMO_SEED_ENABLED = String(process.env.MULABBI_ENABLE_DEMO_SEED || '').toLowerCase() === 'true';

// Initialize SQL.js and create/open the database
async function initDb() {
    if (db) return db;

    const SQL = await initSqlJs();

    // Load existing database or create new one
    if (fs.existsSync(DB_PATH)) {
        const fileBuffer = fs.readFileSync(DB_PATH);
        db = new SQL.Database(fileBuffer);
        console.log('📂 Loaded existing database');
    } else {
        db = new SQL.Database();
        console.log('🆕 Created new database');
    }

    // Run schema
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf8');
    db.run(schema);

    // Enable foreign keys AFTER schema runs (so table drops in migration succeed)
    db.run('PRAGMA foreign_keys = ON');

    dbReady = true;
    console.log('✅ Database initialized successfully');

    if (DEMO_SEED_ENABLED) {
        seedMockTasks();
    } else {
        console.log('Demo task seeding disabled. Set MULABBI_ENABLE_DEMO_SEED=true to load sample incidents.');
    }

    // Save to disk
    saveDb();

    return db;
}

// Seed mock incidents + volunteer tasks for demo purposes
function seedMockTasks() {
    const { v4: uuidv4 } = require('uuid');

    // Check if tasks already exist
    const stmt = db.prepare('SELECT COUNT(*) FROM Volunteer_Tasks');
    stmt.step();
    const count = stmt.get()[0];
    stmt.free();
    if (count > 0) {
        console.log(`📋 ${count} tasks already exist — skipping seed.`);
        return;
    }

    // Find ALL volunteers
    const volResults = [];
    const volStmt = db.prepare('SELECT v.id, v.user_id FROM Volunteers v');
    while (volStmt.step()) {
        const cols = volStmt.getColumnNames();
        const vals = volStmt.get();
        const row = {};
        cols.forEach((c, i) => { row[c] = vals[i]; });
        volResults.push(row);
    }
    volStmt.free();

    if (volResults.length === 0) {
        console.log('⚠️ No volunteers for seeding.');
        return;
    }

    // Find first pilgrim
    const pilStmt = db.prepare('SELECT id, user_id FROM Pilgrims LIMIT 1');
    if (!pilStmt.step()) { pilStmt.free(); console.log('⚠️ No pilgrims for seeding.'); return; }
    const pilgrimId = pilStmt.get()[0];
    const pilgrimUserId = pilStmt.get()[1];
    pilStmt.free();

    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);

    // ═══════════════════════════════════════════
    // 8 DIVERSE INCIDENTS — SOS vs NON-URGENT
    // ═══════════════════════════════════════════
    const incidents = [
        // ────── 🚨 SOS / CRITICAL (Priority 1) ──────
        {
            id: uuidv4(), type: 'SOS', priority: 1,
            title: '🚨 Heat Stroke Emergency',
            description: 'Pilgrim collapsed near Jamarat Bridge due to extreme heat (48°C). Unconscious, weak pulse. Requires immediate medical evacuation and IV fluids.',
            lat: 21.4195, lng: 39.8727, zone: 'zone-jamarat',
            taskStatus: 'ACCEPTED'
        },
        {
            id: uuidv4(), type: 'SOS', priority: 1,
            title: '🚨 Cardiac Distress Alert',
            description: 'IoT wearable triggered automatic SOS — heart rate spiked to 170 bpm then dropped to 38 bpm. Pilgrim is elderly (age 74) with known hypertension. GPS: near Gate 79, Mataf level 2.',
            lat: 21.4228, lng: 39.8265, zone: 'zone-haram',
            taskStatus: 'PENDING'
        },
        {
            id: uuidv4(), type: 'SOS', priority: 1,
            title: '🚨 Stampede Injury',
            description: 'Pilgrim fell and was trampled during crowd surge at Masa (Sa\'i corridor). Multiple bruises, possible broken rib. Cannot stand. Crowd density is HIGH — approach from northern service entrance.',
            lat: 21.4232, lng: 39.8270, zone: 'zone-haram',
            taskStatus: 'PENDING'
        },

        // ────── 🏥 MEDICAL (Priority 2) ──────
        {
            id: uuidv4(), type: 'MEDICAL', priority: 2,
            title: '🏥 Severe Asthma Attack',
            description: 'A young woman is having extreme difficulty breathing near Muzdalifah camp. She forgot her inhaler at the hotel. Lips turning blue. Needs bronchodilator urgently.',
            lat: 21.3856, lng: 39.9283, zone: 'zone-muzdalifah',
            taskStatus: 'PENDING'
        },
        {
            id: uuidv4(), type: 'MEDICAL', priority: 2,
            title: '🏥 Severe Dehydration',
            description: 'Elderly pilgrim (65+) showing signs of severe dehydration — dizziness, dry mouth, confusion. Located at Mina tent zone B-14. Needs oral rehydration salts and shade.',
            lat: 21.4140, lng: 39.8940, zone: 'zone-mina',
            taskStatus: 'PENDING'
        },

        // ────── 🔍 MISSING PERSON (Priority 2) ──────
        {
            id: uuidv4(), type: 'MISSING_PERSON', priority: 2,
            title: '🔍 Missing Elderly Man',
            description: 'Ahmed Al-Farsi (70s), wearing white ihram with a blue waist bag. Has diabetes and needs medication every 4 hours. Last seen near Mina Gate 4 at 2:00 PM. Speaks Arabic and Urdu.',
            lat: 21.4134, lng: 39.8933, zone: 'zone-mina',
            taskStatus: 'PENDING',
            missingPerson: { name: 'Ahmed Al-Farsi', age: '65-75', gender: 'Male', clothing: 'White ihram with blue waist bag', notes: 'Has diabetes, speaks Arabic and Urdu. Takes insulin.' }
        },
        {
            id: uuidv4(), type: 'MISSING_PERSON', priority: 2,
            title: '🔍 Missing Child',
            description: 'Yusuf Ibrahim, 6 years old, wearing a blue t-shirt with a cartoon dinosaur print and white sneakers. Got separated from family during Tawaf near the Kaaba. Very shy, speaks only Turkish.',
            lat: 21.4225, lng: 39.8262, zone: 'zone-haram',
            taskStatus: 'PENDING',
            missingPerson: { name: 'Yusuf Ibrahim', age: '5-8', gender: 'Male', clothing: 'Blue t-shirt with dinosaur print, jeans, white sneakers', notes: 'Speaks only Turkish, very shy. May be crying.' }
        },

        // ────── 📋 NON-URGENT (Priority 4-5) ──────
        {
            id: uuidv4(), type: 'NON_URGENT', priority: 4,
            title: '📋 Lost Backpack with Passport',
            description: 'Pilgrim lost a black North Face backpack containing Saudi passport, phone charger, and medication near the eastern entrance of Al-Haram. Not time-critical but important documents inside.',
            lat: 21.4230, lng: 39.8268, zone: 'zone-haram',
            taskStatus: 'PENDING'
        },
    ];

    // Insert all incidents
    for (const inc of incidents) {
        db.run(
            'INSERT OR IGNORE INTO Incidents (id, pilgrim_id, type, priority, title, description, latitude, longitude, status, zone_id, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
            [inc.id, pilgrimId, inc.type, inc.priority, inc.title, inc.description, inc.lat, inc.lng, 'PENDING', inc.zone, now, now]
        );
    }

    // Create Missing Person Reports
    const missingIncidents = incidents.filter(i => i.missingPerson);
    for (const inc of missingIncidents) {
        const d = inc.missingPerson;
        db.run(
            'INSERT OR IGNORE INTO Missing_Person_Reports (id, incident_id, reporter_user_id, missing_full_name, age_range, gender, clothing_description, notes, last_seen_lat, last_seen_lng, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
            [uuidv4(), inc.id, pilgrimUserId, d.name, d.age, d.gender, d.clothing, d.notes, inc.lat, inc.lng, now, now]
        );
    }

    // ═══════════════════════════════════════════
    // DISTRIBUTE TASKS ACROSS ALL VOLUNTEERS
    // ═══════════════════════════════════════════
    let tasksPerVol = 0;
    for (let i = 0; i < incidents.length; i++) {
        const inc = incidents[i];
        // Round-robin across all volunteers
        const vol = volResults[i % volResults.length];
        const taskId = uuidv4();
        const tStatus = inc.taskStatus || 'PENDING';
        const acceptedAt = tStatus === 'ACCEPTED' ? now : null;

        db.run(
            'INSERT OR IGNORE INTO Volunteer_Tasks (id, incident_id, volunteer_id, status, assigned_at, accepted_at) VALUES (?,?,?,?,?,?)',
            [taskId, inc.id, vol.id, tStatus, now, acceptedAt]
        );
        tasksPerVol++;
    }

    // Update active task counts for each volunteer
    for (const vol of volResults) {
        const countStmt = db.prepare("SELECT COUNT(*) FROM Volunteer_Tasks WHERE volunteer_id = ? AND status NOT IN ('COMPLETED', 'REJECTED')");
        countStmt.bind([vol.id]);
        countStmt.step();
        const activeCount = countStmt.get()[0];
        countStmt.free();
        db.run('UPDATE Volunteers SET active_task_count = ? WHERE id = ?', [activeCount, vol.id]);
    }

    console.log(`🌱 Seeded ${incidents.length} diverse incidents (SOS/Medical/Missing/Non-Urgent) across ${volResults.length} volunteer(s)!`);
}

function getDb() {
    if (!db) {
        throw new Error('Database not initialized. Call initDb() first.');
    }
    return db;
}

// Save database to disk (call periodically)
function saveDb() {
    if (!db) return;
    const data = db.export();
    const buffer = Buffer.from(data);
    fs.writeFileSync(DB_PATH, buffer);
}

// Set up auto-save every 5 seconds
let saveInterval = null;
function startAutoSave() {
    if (saveInterval) return;
    saveInterval = setInterval(() => {
        if (db) saveDb();
    }, 5000);
}

function closeDb() {
    if (saveInterval) {
        clearInterval(saveInterval);
        saveInterval = null;
    }
    if (db) {
        saveDb();
        db.close();
        db = null;
        dbReady = false;
    }
}

// Wrapper that provides a better-sqlite3 compatible API over sql.js
// This lets our routes work without refactoring
function createDbProxy() {
    return {
        prepare(sql) {
            return {
                run(...params) {
                    db.run(sql, params);
                    saveDb();
                    return { changes: db.getRowsModified() };
                },
                get(...params) {
                    const stmt = db.prepare(sql);
                    stmt.bind(params);
                    let result = null;
                    if (stmt.step()) {
                        const columns = stmt.getColumnNames();
                        const values = stmt.get();
                        result = {};
                        columns.forEach((col, i) => { result[col] = values[i]; });
                    }
                    stmt.free();
                    return result;
                },
                all(...params) {
                    const results = [];
                    const stmt = db.prepare(sql);
                    stmt.bind(params);
                    while (stmt.step()) {
                        const columns = stmt.getColumnNames();
                        const values = stmt.get();
                        const row = {};
                        columns.forEach((col, i) => { row[col] = values[i]; });
                        results.push(row);
                    }
                    stmt.free();
                    return results;
                }
            };
        },
        exec(sql) {
            db.run(sql);
            saveDb();
        }
    };
}

module.exports = { initDb, getDb: () => createDbProxy(), closeDb, saveDb, startAutoSave };
