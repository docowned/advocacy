import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
export function openStore(path = process.env.DB_PATH || 'data/advocacy.sqlite') {
  if (path !== ':memory:') mkdirSync(dirname(path), {recursive:true,mode:0o700});
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS bills (id TEXT PRIMARY KEY, state TEXT NOT NULL, content TEXT NOT NULL, updated TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS history (seq INTEGER PRIMARY KEY, bill TEXT, event TEXT, at TEXT, actor TEXT, content TEXT);
    CREATE TABLE IF NOT EXISTS proposals (id INTEGER PRIMARY KEY, bill TEXT, fingerprint TEXT, state TEXT DEFAULT 'pending', content TEXT, UNIQUE(bill,fingerprint));
    CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY CHECK(id=1), content TEXT, updated TEXT);
    CREATE TABLE IF NOT EXISTS sessions (digest TEXT PRIMARY KEY, role TEXT, expires INTEGER);
    CREATE TABLE IF NOT EXISTS check_runs (id INTEGER PRIMARY KEY, at TEXT, content TEXT);
  `);
  return db;
}
export const unpack = row => ({...JSON.parse(row.content),id:row.id,state:row.state,updated:row.updated});
export function settings(db) {
  const row = db.prepare('SELECT * FROM settings WHERE id=1').get();
  return row ? {...JSON.parse(row.content),updated:row.updated} : {calendar:{},scope:[]};
}
export function transact(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try { const result = fn(); db.exec('COMMIT'); return result; }
  catch (error) { db.exec('ROLLBACK'); throw error; }
}
