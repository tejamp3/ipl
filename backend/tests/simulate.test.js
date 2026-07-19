import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { simulateWinner, evaluateTeam, balanceScore } from '../src/lib/simulateWinner.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEIGHTS = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'src', 'weights.json'), 'utf8'));

/** Deterministic PRNG (mulberry32) so simulation tests are reproducible. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function squad(rating, size = 18) {
  const roles = ['Batter', 'Bowler', 'All-rounder', 'Wicketkeeper'];
  return Array.from({ length: size }, (_, i) => ({
    name: `P${i}`,
    role: roles[i % 4],
    rating,
  }));
}

describe('simulateWinner', () => {
  test('probabilities sum to ~100%', () => {
    const teams = [
      { id: 'A', name: 'Team A', players: squad(85) },
      { id: 'B', name: 'Team B', players: squad(80) },
      { id: 'C', name: 'Team C', players: squad(75) },
    ];
    const { results } = simulateWinner(teams, WEIGHTS, 2000, mulberry32(1));
    const total = results.reduce((a, r) => a + r.winProbability, 0);
    assert.ok(Math.abs(total - 100) < 0.5, `sum was ${total}`);
  });

  test('a clearly stronger squad wins far more often', () => {
    const teams = [
      { id: 'strong', name: 'Strong', players: squad(95) },
      { id: 'weak', name: 'Weak', players: squad(65) },
    ];
    const { results } = simulateWinner(teams, WEIGHTS, 3000, mulberry32(42));
    const strong = results.find((r) => r.id === 'strong');
    assert.ok(strong.winProbability > 75, `expected >75, got ${strong.winProbability}`);
  });

  test('deterministic given the same seeded rng', () => {
    const teams = [
      { id: 'A', name: 'A', players: squad(84) },
      { id: 'B', name: 'B', players: squad(82) },
    ];
    const run1 = simulateWinner(teams, WEIGHTS, 1000, mulberry32(7));
    const run2 = simulateWinner(teams, WEIGHTS, 1000, mulberry32(7));
    assert.deepEqual(run1, run2);
  });

  test('returns one entry per team, sorted by probability', () => {
    const teams = [
      { id: 'A', name: 'A', players: squad(70) },
      { id: 'B', name: 'B', players: squad(90) },
      { id: 'C', name: 'C', players: [] },
    ];
    const { results, iterations } = simulateWinner(teams, WEIGHTS, 500, mulberry32(3));
    assert.equal(results.length, 3);
    assert.equal(iterations, 500);
    for (let i = 1; i < results.length; i++) {
      assert.ok(results[i - 1].winProbability >= results[i].winProbability);
    }
  });

  test('a team with no players never wins', () => {
    const teams = [
      { id: 'A', name: 'A', players: squad(70) },
      { id: 'empty', name: 'Empty', players: [] },
    ];
    const { results } = simulateWinner(teams, WEIGHTS, 500, mulberry32(9));
    assert.equal(results.find((r) => r.id === 'empty').winProbability, 0);
  });
});

describe('evaluateTeam', () => {
  test('empty team has zero strength and a weakness note', () => {
    const ev = evaluateTeam({ id: 'X', name: 'X', players: [] }, WEIGHTS);
    assert.equal(ev.strength, 0);
    assert.ok(ev.weaknesses.length > 0);
  });

  test('balanced squad outscores a lopsided squad of equal ratings', () => {
    const balanced = evaluateTeam({ id: 'B', name: 'B', players: squad(80) }, WEIGHTS);
    const lopsided = evaluateTeam(
      {
        id: 'L',
        name: 'L',
        players: Array.from({ length: 18 }, (_, i) => ({ name: `P${i}`, role: 'Batter', rating: 80 })),
      },
      WEIGHTS
    );
    assert.ok(balanced.strength > lopsided.strength);
  });

  test('thin squads are penalised', () => {
    const full = evaluateTeam({ id: 'F', name: 'F', players: squad(80, 18) }, WEIGHTS);
    const thin = evaluateTeam({ id: 'T', name: 'T', players: squad(80, 8) }, WEIGHTS);
    assert.ok(full.strength > thin.strength);
  });
});

describe('balanceScore', () => {
  test('perfectly proportioned squad scores near 1', () => {
    const score = balanceScore({ Batter: 7, Bowler: 8, 'All-rounder': 6, Wicketkeeper: 3 }, WEIGHTS.idealCounts);
    assert.ok(score > 0.95);
  });
  test('single-role squad scores low', () => {
    const score = balanceScore({ Batter: 18, Bowler: 0, 'All-rounder': 0, Wicketkeeper: 0 }, WEIGHTS.idealCounts);
    assert.ok(score < 0.5);
  });
  test('empty squad scores 0', () => {
    assert.equal(balanceScore({ Batter: 0, Bowler: 0, 'All-rounder': 0, Wicketkeeper: 0 }, WEIGHTS.idealCounts), 0);
  });
});
