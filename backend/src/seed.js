import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import db, { countPlayers } from './db.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const CSV_PATH = process.env.PLAYERS_CSV
  ? path.resolve(process.env.PLAYERS_CSV)
  : path.join(__dirname, '..', 'data', 'ipl_2026_players.csv');

/** Minimal CSV parser — handles plain fields and double-quoted fields. */
function parseCsv(text) {
  const rows = [];
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    const fields = [];
    let cur = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') inQuotes = false;
        else cur += ch;
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        fields.push(cur); cur = '';
      } else {
        cur += ch;
      }
    }
    fields.push(cur);
    rows.push(fields.map((f) => f.trim()));
  }
  return rows;
}

export function seed({ force = false } = {}) {
  const existing = countPlayers();
  if (existing > 0 && !force) {
    console.log(`[seed] players table already has ${existing} rows — skipping (use --force to reload)`);
    return existing;
  }

  const text = fs.readFileSync(CSV_PATH, 'utf8').replace(/^﻿/, '');
  const rows = parseCsv(text);
  const header = rows.shift().map((h) => h.toLowerCase());
  const idx = (col) => {
    const i = header.indexOf(col);
    if (i === -1) throw new Error(`[seed] CSV missing required column "${col}"`);
    return i;
  };
  const cols = {
    name: idx('name'),
    team: idx('team'),
    role: idx('role'),
    nationality: idx('nationality'),
    base: idx('base_price_cr'),
    rating: idx('rating'),
  };

  const insert = db.prepare(
    'INSERT INTO players (name, team, role, nationality, base_price_cr, rating) VALUES (?, ?, ?, ?, ?, ?)'
  );

  const load = db.transaction((players) => {
    db.prepare('DELETE FROM players').run();
    for (const r of players) {
      insert.run(
        r[cols.name],
        r[cols.team],
        r[cols.role],
        r[cols.nationality],
        Number(r[cols.base]),
        Number(r[cols.rating])
      );
    }
  });

  load(rows);
  const total = countPlayers();
  console.log(`[seed] loaded ${total} players from ${path.basename(CSV_PATH)}`);
  return total;
}

// Run directly (npm run seed / predev hook)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  seed({ force: process.argv.includes('--force') });
}
