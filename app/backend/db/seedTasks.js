/**
 * Seed Script — Injects mock incidents and volunteer tasks into the Mulabbi DB.
 * Run with:  node db/seedTasks.js
 */
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const DB_PATH = path.join(__dirname, 'mulabbi.db');

async function seed() {
    const initSqlJs = require('sql.js');
    const SQL = await initSqlJs();
    const buffer = fs.readFileSync(DB_PATH);
    const db = new SQL.Database(buffer);

    // ── Find the first volunteer ──
    const volRows = db.exec('SELECT v.id as vol_id, v.user_id, u.full_name FROM Volunteers v JOIN Users u ON v.user_id = u.id LIMIT 1');
    if (!volRows.length || !volRows[0].values.length) {
        console.error('❌ No volunteers found in the database. Please sign up a volunteer first.');
        db.close();
        return;
    }
    const volunteerId = volRows[0].values[0][0];
    const volunteerName = volRows[0].values[0][2];
    console.log(`✅ Using volunteer: ${volunteerName} (${volunteerId})`);

    // ── Find the first pilgrim ──
    const pilRows = db.exec('SELECT id FROM Pilgrims LIMIT 1');
    if (!pilRows.length || !pilRows[0].values.length) {
        console.error('❌ No pilgrims found in the database. Please sign up a pilgrim first.');
        db.close();
        return;
    }
    const pilgrimId = pilRows[0].values[0][0];
    console.log(`✅ Using pilgrim: ${pilgrimId}`);

    // ── Mock incidents ──
    const mockIncidents = [
        {
            id: uuidv4(),
            type: 'MISSING_PERSON',
            priority: 2,
            title: 'Missing Elderly Person',
            description: 'An elderly man (70s) wearing white ihram was last seen near Mina gate 4 around 2 PM. He has diabetes and may need medication.',
            latitude: 21.4134,
            longitude: 39.8933,
            status: 'PENDING',
            zone_id: 'zone-mina',
        },
        {
            id: uuidv4(),
            type: 'NON_URGENT',
            priority: 4,
            title: 'Lost Belongings',
            description: 'Pilgrim lost a black backpack containing passport and phone charger near the eastern entrance of Al-Haram.',
            latitude: 21.4230,
            longitude: 39.8268,
            status: 'PENDING',
            zone_id: 'zone-haram',
        },
        {
            id: uuidv4(),
            type: 'SOS',
            priority: 1,
            title: 'Heat Exhaustion Emergency',
            description: 'Pilgrim fainted due to heat near Jamarat Bridge. Needs immediate medical attention and water.',
            latitude: 21.4195,
            longitude: 39.8727,
            status: 'ASSIGNED',
            zone_id: 'zone-jamarat',
        },
        {
            id: uuidv4(),
            type: 'MEDICAL',
            priority: 2,
            title: 'Asthma Attack',
            description: 'A young woman is having difficulty breathing near Muzdalifah camp. She forgot her inhaler at the hotel.',
            latitude: 21.3856,
            longitude: 39.9283,
            status: 'PENDING',
            zone_id: 'zone-muzdalifah',
        },
        {
            id: uuidv4(),
            type: 'MISSING_PERSON',
            priority: 2,
            title: 'Missing Child',
            description: 'A 6-year-old boy wearing a blue t-shirt and jeans got separated from his family during Tawaf. Last seen near the Kaaba.',
            latitude: 21.4225,
            longitude: 39.8262,
            status: 'PENDING',
            zone_id: 'zone-haram',
        },
    ];

    const now = new Date().toISOString().replace('T', ' ').substring(0, 19);

    for (const inc of mockIncidents) {
        db.run(
            `INSERT OR IGNORE INTO Incidents (id, pilgrim_id, type, priority, title, description, latitude, longitude, status, zone_id, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [inc.id, pilgrimId, inc.type, inc.priority, inc.title, inc.description, inc.latitude, inc.longitude, inc.status, inc.zone_id, now, now]
        );
        console.log(`📌 Incident: ${inc.title} (${inc.type})`);
    }

    // ── Create Volunteer_Tasks for each incident ──
    const taskStatuses = ['PENDING', 'PENDING', 'ACCEPTED', 'PENDING', 'PENDING'];

    for (let i = 0; i < mockIncidents.length; i++) {
        const taskId = uuidv4();
        const inc = mockIncidents[i];
        const tStatus = taskStatuses[i];
        const acceptedAt = tStatus === 'ACCEPTED' ? now : null;

        db.run(
            `INSERT OR IGNORE INTO Volunteer_Tasks (id, incident_id, volunteer_id, status, assigned_at, accepted_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [taskId, inc.id, volunteerId, tStatus, now, acceptedAt]
        );
        console.log(`  → Task ${tStatus} for: ${inc.title}`);
    }

    // ── Also add a Missing Person Report for the two missing-person incidents ──
    const missingIncidents = mockIncidents.filter(i => i.type === 'MISSING_PERSON');
    const missingDetails = [
        { name: 'Ahmed Al-Farsi', age: '65-75', gender: 'Male', clothing: 'White ihram with blue waist bag', notes: 'Has diabetes, speaks Arabic and Urdu' },
        { name: 'Yusuf Ibrahim', age: '5-8', gender: 'Male', clothing: 'Blue t-shirt with cartoon print, blue jeans, white sneakers', notes: 'Speaks only Turkish, very shy' },
    ];

    // Get reporter user id
    const reporterRows = db.exec('SELECT user_id FROM Pilgrims WHERE id = ?', [pilgrimId]);
    const reporterUserId = reporterRows.length && reporterRows[0].values.length ? reporterRows[0].values[0][0] : pilgrimId;

    for (let i = 0; i < missingIncidents.length; i++) {
        const rpt = missingDetails[i];
        const inc = missingIncidents[i];
        db.run(
            `INSERT OR IGNORE INTO Missing_Person_Reports (id, incident_id, reporter_user_id, missing_full_name, age_range, gender, clothing_description, notes, last_seen_lat, last_seen_lng, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [uuidv4(), inc.id, reporterUserId, rpt.name, rpt.age, rpt.gender, rpt.clothing, rpt.notes, inc.latitude, inc.longitude, now, now]
        );
        console.log(`  📋 Missing Person Report: ${rpt.name}`);
    }

    // ── Update volunteer active_task_count ──
    db.run(`UPDATE Volunteers SET active_task_count = 5 WHERE id = ?`, [volunteerId]);

    // ── Save ──
    const data = db.export();
    fs.writeFileSync(DB_PATH, Buffer.from(data));
    db.close();
    console.log('\n✅ Mock data seeded successfully! Restart the backend to load changes.');
}

seed().catch(err => console.error('Seed error:', err));
