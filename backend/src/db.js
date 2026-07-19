import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const DB_PATH = process.env.DATABASE_PATH
  ? path.resolve(process.env.DATABASE_PATH)
  : path.join(__dirname, '..', 'data', 'auction.db');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS players (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    name          TEXT NOT NULL,
    team          TEXT,
    role          TEXT NOT NULL,
    nationality   TEXT NOT NULL,
    base_price_cr REAL NOT NULL,
    rating        INTEGER NOT NULL
  )
`);

export function countPlayers() {
  return db.prepare('SELECT COUNT(*) AS c FROM players').get().c;
}

export function getAllPlayers() {
  return db.prepare('SELECT * FROM players ORDER BY id').all();
}

export function getPlayerById(id) {
  return db.prepare('SELECT * FROM players WHERE id = ?').get(id);
}

export default db;
