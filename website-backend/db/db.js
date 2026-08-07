const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const DB_PATH = path.join(__dirname, 'mulabbi.db');

let db = null;

function initDb() {
    return new Promise((resolve, reject) => {
        if (db) return resolve(db);

        db = new sqlite3.Database(DB_PATH, (err) => {
            if (err) return reject(err);
            console.log('SQLite DB initialized at', DB_PATH);
            resolve(db);
        });
    });
}

// Run SQL commands (schema, inserts, etc.)
function runSql(sql) {
    return new Promise((resolve, reject) => {
        db.exec(sql, (err) => {
            if (err) return reject(err);
            resolve();
        });
    });
}

function query(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.all(sql, params, (err, rows) => {
            if (err) return reject(err);
            resolve(rows);
        });
    });
}

function get(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.get(sql, params, (err, row) => {
            if (err) return reject(err);
            resolve(row || null);
        });
    });
}

function run(sql, params = []) {
    return new Promise((resolve, reject) => {
        db.run(sql, params, function onRun(err) {
            if (err) return reject(err);
            resolve({
                lastID: this.lastID,
                changes: this.changes,
            });
        });
    });
}

function closeDb() {
    return new Promise((resolve, reject) => {
        if (!db) {
            resolve();
            return;
        }

        db.close((err) => {
            if (err) return reject(err);
            db = null;
            resolve();
        });
    });
}

module.exports = { DB_PATH, initDb, runSql, query, get, run, closeDb };
