import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { AUCTION_TYPES, selectPool, orderPlayers, shuffle } from '../src/lib/pool.js';

/** Deterministic PRNG (mulberry32). */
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

const players = Array.from({ length: 150 }, (_, i) => ({
  id: i + 1,
  name: `Player ${i + 1}`,
  rating: 95 - Math.floor(i / 3), // descending ratings, ties every 3
  base_price_cr: 1,
}));

describe('selectPool', () => {
  test('mini auction keeps only the top-rated pool', () => {
    const pool = selectPool(shuffle(players, mulberry32(1)), 'mini');
    assert.equal(pool.length, AUCTION_TYPES.mini.poolSize);
    const minInPool = Math.min(...pool.map((p) => p.rating));
    const excluded = players.filter((p) => !pool.some((q) => q.id === p.id));
    assert.ok(excluded.every((p) => p.rating <= minInPool), 'no excluded player outrates the pool');
  });

  test('mega auction takes the full pool (capped at poolSize)', () => {
    const pool = selectPool(players, 'mega');
    assert.equal(pool.length, Math.min(players.length, AUCTION_TYPES.mega.poolSize));
  });
});

describe('orderPlayers', () => {
  test('marquee order leads with the highest-rated tier', () => {
    const ordered = orderPlayers(players, 'marquee', mulberry32(5));
    const firstTen = ordered.slice(0, 10).map((p) => p.rating);
    const bestTenRatings = [...players].sort((a, b) => b.rating - a.rating).slice(0, 10).map((p) => p.rating);
    assert.deepEqual([...firstTen].sort(), [...bestTenRatings].sort());
  });

  test('marquee tiers never rise in rating across tier boundaries', () => {
    const ordered = orderPlayers(players, 'marquee', mulberry32(9));
    for (let t = 10; t < ordered.length; t += 10) {
      const prevTierMin = Math.min(...ordered.slice(t - 10, t).map((p) => p.rating));
      const thisTierMax = Math.max(...ordered.slice(t, t + 10).map((p) => p.rating));
      assert.ok(thisTierMax <= prevTierMin, `tier at ${t} outrates the previous tier`);
    }
  });

  test('random order is a permutation of the input', () => {
    const ordered = orderPlayers(players, 'random', mulberry32(3));
    assert.equal(ordered.length, players.length);
    assert.deepEqual(
      ordered.map((p) => p.id).sort((a, b) => a - b),
      players.map((p) => p.id).sort((a, b) => a - b)
    );
  });

  test('shuffle does not mutate its input', () => {
    const before = players.map((p) => p.id);
    shuffle(players, mulberry32(2));
    assert.deepEqual(players.map((p) => p.id), before);
  });
});
