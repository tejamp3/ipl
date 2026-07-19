import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  minIncrement,
  nextBidAmount,
  maxAllowedBid,
  canBid,
  applySale,
  roleCounts,
  round2,
  MIN_BASE_PRICE,
} from '../src/lib/auctionEngine.js';

const CONFIG = { purse: 120, maxSquad: 25, minSquad: 18, timerSeconds: 12 };

function makeTeam(overrides = {}) {
  return { id: 'CSK', short: 'CSK', purse: 120, players: [], ...overrides };
}

describe('minIncrement slabs', () => {
  test('below ₹2 Cr steps by 0.1', () => {
    assert.equal(minIncrement(0.3), 0.1);
    assert.equal(minIncrement(1.9), 0.1);
  });
  test('₹2–5 Cr steps by 0.2', () => {
    assert.equal(minIncrement(2), 0.2);
    assert.equal(minIncrement(4.8), 0.2);
  });
  test('₹5–10 Cr steps by 0.25', () => {
    assert.equal(minIncrement(5), 0.25);
    assert.equal(minIncrement(9.75), 0.25);
  });
  test('₹10 Cr and above steps by 0.5', () => {
    assert.equal(minIncrement(10), 0.5);
    assert.equal(minIncrement(24), 0.5);
  });
});

describe('nextBidAmount', () => {
  test('first bid enters at base price', () => {
    assert.equal(nextBidAmount(null, 2), 2);
    assert.equal(nextBidAmount(null, 0.3), 0.3);
  });
  test('subsequent bids add the slab increment', () => {
    assert.equal(nextBidAmount(2, 2), 2.2);
    assert.equal(nextBidAmount(9.75, 2), 10);
    assert.equal(nextBidAmount(10, 2), 10.5);
  });
  test('avoids floating point drift', () => {
    assert.equal(nextBidAmount(0.3, 0.3), 0.4);
    assert.equal(nextBidAmount(1.1, 0.3), 1.2);
  });
});

describe('round2', () => {
  test('rounds to 2 decimals', () => {
    assert.equal(round2(0.1 + 0.2), 0.3);
    assert.equal(round2(119.99999), 120);
  });
});

describe('maxAllowedBid — min-squad protection', () => {
  test('empty squad must reserve purse for 17 more minimum-price players', () => {
    const team = makeTeam({ purse: 120, players: [] });
    assert.equal(maxAllowedBid(team, CONFIG), round2(120 - 17 * MIN_BASE_PRICE));
  });
  test('no reserve needed once minimum squad is reached', () => {
    const players = Array.from({ length: 18 }, (_, i) => ({ role: 'Batter', rating: 70 + i }));
    const team = makeTeam({ purse: 10, players });
    assert.equal(maxAllowedBid(team, CONFIG), 10);
  });
});

describe('canBid', () => {
  test('accepts a valid bid', () => {
    const team = makeTeam();
    assert.deepEqual(canBid(team, 2, CONFIG, null), { ok: true });
  });
  test('rejects bidding against yourself', () => {
    const team = makeTeam();
    const verdict = canBid(team, 2.2, CONFIG, 'CSK');
    assert.equal(verdict.ok, false);
    assert.match(verdict.reason, /already hold/i);
  });
  test('rejects when purse is insufficient', () => {
    const players = Array.from({ length: 18 }, () => ({ role: 'Bowler', rating: 70 }));
    const team = makeTeam({ purse: 1, players });
    assert.equal(canBid(team, 1.5, CONFIG, null).ok, false);
  });
  test('rejects when squad is full', () => {
    const players = Array.from({ length: 25 }, () => ({ role: 'Batter', rating: 70 }));
    const team = makeTeam({ purse: 50, players });
    const verdict = canBid(team, 1, CONFIG, null);
    assert.equal(verdict.ok, false);
    assert.match(verdict.reason, /full/i);
  });
  test('rejects a bid that would strand the team below the minimum squad', () => {
    // 5 players bought, needs 13 more → must keep 12 * 0.3 after this win
    const players = Array.from({ length: 5 }, () => ({ role: 'Batter', rating: 80 }));
    const team = makeTeam({ purse: 4, players });
    const verdict = canBid(team, 3.9, CONFIG, null);
    assert.equal(verdict.ok, false);
    assert.match(verdict.reason, /minimum squad/i);
  });
  test('rejects when no team selected', () => {
    assert.equal(canBid(null, 1, CONFIG, null).ok, false);
  });
});

describe('applySale', () => {
  test('deducts purse and appends the player without mutating', () => {
    const team = makeTeam({ purse: 100 });
    const player = { name: 'Test Player', role: 'Bowler', rating: 85, base_price_cr: 2 };
    const updated = applySale(team, player, 7.5);
    assert.equal(updated.purse, 92.5);
    assert.equal(updated.players.length, 1);
    assert.equal(updated.players[0].soldPrice, 7.5);
    assert.equal(team.players.length, 0, 'original team untouched');
    assert.equal(team.purse, 100);
  });
});

describe('roleCounts', () => {
  test('counts every role with zero defaults', () => {
    const counts = roleCounts([
      { role: 'Batter' },
      { role: 'Batter' },
      { role: 'Wicketkeeper' },
      { role: 'All-rounder' },
    ]);
    assert.deepEqual(counts, { Batter: 2, Bowler: 0, 'All-rounder': 1, Wicketkeeper: 1 });
  });
});
