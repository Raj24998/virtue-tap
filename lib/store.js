'use strict';
/**
 * One data layer, two drivers.
 *
 * - DATABASE_URL set to a postgres:// URL  -> hosted Postgres (what the deploy uses)
 * - DATABASE_URL unset                     -> a local SQLite file (what development uses)
 *
 * Everything the app stores goes through here, including uploaded photos, so a
 * restart or a redeploy never loses a client's edits.
 */
const path = require('path');
const fs = require('fs');

const DATABASE_URL = (process.env.DATABASE_URL || '').trim().replace(/^['"]|['"]$/g, '');
const USE_PG = /^postgres(ql)?:\/\//.test(DATABASE_URL);
const DB_PATH = process.env.DB_PATH || path.join(__dirname, '..', 'data', 'cards.db');

// A deploy that quietly falls back to a local file loses everything on the next
// restart, so say it out loud instead of looking healthy.
if (!USE_PG) {
  if (DATABASE_URL) {
    console.warn('DATABASE_URL is set but is not a postgres:// URL, so it is being ignored. Falling back to the local SQLite file.');
  } else if (process.env.RENDER || process.env.NODE_ENV === 'production') {
    console.warn('DATABASE_URL is not set: this deploy is using a local SQLite file that is wiped on every restart and spin-down. Set DATABASE_URL to the database Internal Database URL.');
  }
}

let pool = null;
let sqlite = null;

const SCHEMA_COMMON = `
CREATE TABLE IF NOT EXISTS accounts (
  id            TEXT PRIMARY KEY,
  role          TEXT NOT NULL,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  name          TEXT,
  created_at    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS cards (
  id          TEXT PRIMARY KEY,
  slug        TEXT NOT NULL UNIQUE,
  account_id  TEXT UNIQUE,
  full_name   TEXT NOT NULL,
  title       TEXT,
  company     TEXT,
  phone       TEXT,
  email       TEXT,
  website     TEXT,
  whatsapp    TEXT,
  instagram   TEXT,
  linkedin    TEXT,
  x           TEXT,
  about       TEXT,
  accent      TEXT NOT NULL DEFAULT '#4F46E5',
  photo       TEXT,
  status      TEXT NOT NULL DEFAULT 'active',
  taps        INTEGER NOT NULL DEFAULT 0,
  last_tap_at TEXT,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS invites (
  token      TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  card_id    TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at    TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token      TEXT PRIMARY KEY,
  account_id TEXT NOT NULL,
  csrf       TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS photos (
  id         TEXT PRIMARY KEY,
  card_id    TEXT,
  mime       TEXT NOT NULL,
  bytes      BYTES_NOT_NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS taps_card_ts ON taps(card_id, ts);
CREATE INDEX IF NOT EXISTS photos_card ON photos(card_id);
`;

function ddl(driver) {
  const taps = driver === 'pg'
    ? 'CREATE TABLE IF NOT EXISTS taps (id BIGSERIAL PRIMARY KEY, card_id TEXT NOT NULL, ts TEXT NOT NULL, ua TEXT, source TEXT);'
    : 'CREATE TABLE IF NOT EXISTS taps (id INTEGER PRIMARY KEY AUTOINCREMENT, card_id TEXT NOT NULL, ts TEXT NOT NULL, ua TEXT, source TEXT);';
  const bytes = driver === 'pg' ? 'BYTEA NOT NULL' : 'BLOB NOT NULL';
  return taps + '\n' + SCHEMA_COMMON.replace('BYTES_NOT_NULL', bytes);
}

async function init() {
  if (USE_PG) {
    const { Pool } = require('pg');
    pool = new Pool({
      connectionString: DATABASE_URL,
      ssl: /sslmode=require|sslmode=prefer|render\.com|neon\.tech|supabase/.test(DATABASE_URL)
        ? { rejectUnauthorized: false }
        : undefined,
      max: 5
    });
    await pool.query('SELECT 1');
    for (const stmt of ddl('pg').split(';\n').map((s) => s.trim()).filter(Boolean)) {
      await pool.query(stmt);
    }
    return { driver: 'postgres' };
  }
  const { DatabaseSync } = require('node:sqlite');
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  sqlite = new DatabaseSync(DB_PATH);
  sqlite.exec('PRAGMA journal_mode = WAL;');
  sqlite.exec(ddl('sqlite'));
  return { driver: 'sqlite', path: DB_PATH };
}

function toPg(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => '$' + (++i));
}

async function get(sql, params = []) {
  if (USE_PG) {
    const r = await pool.query(toPg(sql), params);
    return r.rows[0] || null;
  }
  return sqlite.prepare(sql).get(...params) || null;
}

async function all(sql, params = []) {
  if (USE_PG) {
    const r = await pool.query(toPg(sql), params);
    return r.rows;
  }
  return sqlite.prepare(sql).all(...params);
}

async function run(sql, params = []) {
  if (USE_PG) {
    const r = await pool.query(toPg(sql), params);
    return { changes: r.rowCount };
  }
  const r = sqlite.prepare(sql).run(...params);
  return { changes: r.changes };
}

/** Count helper: Postgres returns bigint as a string, SQLite as a number. */
async function count(sql, params = []) {
  const row = await get(sql, params);
  const value = row ? Object.values(row)[0] : 0;
  return Number(value || 0);
}

async function close() {
  if (pool) await pool.end();
  if (sqlite) sqlite.close();
}

module.exports = { init, get, all, run, count, close, USE_PG, DB_PATH, driver: USE_PG ? 'postgres' : 'sqlite' };
