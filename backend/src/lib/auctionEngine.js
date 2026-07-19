/**
 * Pure auction rules — no I/O, no timers. Everything here is unit-testable.
 * Amounts are in ₹ Crore (floats rounded to 2 decimals).
 */

/** Cheapest possible lot in the pool; used to guarantee a team can still fill its minimum squad. */
export const MIN_BASE_PRICE = 0.3;

export function round2(n) {
  return Math.round(n * 100) / 100;
}

/** IPL-style slab increments based on the current bid. */
export function minIncrement(currentBid) {
  if (currentBid < 2) return 0.1;
  if (currentBid < 5) return 0.2;
  if (currentBid < 10) return 0.25;
  return 0.5;
}

/** The amount the next bid must be. First bid enters at base price. */
export function nextBidAmount(currentBid, basePrice) {
  if (currentBid == null) return round2(basePrice);
  return round2(currentBid + minIncrement(currentBid));
}

/**
 * The most a team may bid: it must keep enough purse to buy the remaining
 * players needed to reach the minimum squad size at the minimum base price.
 */
export function maxAllowedBid(team, config) {
  const slotsStillNeededAfterThisWin = Math.max(0, config.minSquad - team.players.length - 1);
  return round2(team.purse - slotsStillNeededAfterThisWin * MIN_BASE_PRICE);
}

/**
 * Validate a proposed bid.
 * @returns {{ok: boolean, reason?: string}}
 */
export function canBid(team, amount, config, currentBidderTeamId = null) {
  if (!team) return { ok: false, reason: 'Pick a franchise before bidding' };
  if (currentBidderTeamId === team.id) return { ok: false, reason: 'You already hold the highest bid' };
  if (team.players.length >= config.maxSquad) {
    return { ok: false, reason: `Squad is full (max ${config.maxSquad})` };
  }
  if (amount > team.purse) return { ok: false, reason: 'Not enough purse left' };
  if (amount > maxAllowedBid(team, config)) {
    return {
      ok: false,
      reason: `Bid blocked — you must keep enough purse to reach the minimum squad of ${config.minSquad}`,
    };
  }
  return { ok: true };
}

export const ROLES = ['Batter', 'Bowler', 'All-rounder', 'Wicketkeeper'];

/** Count players per role, always returning all four keys. */
export function roleCounts(players) {
  const counts = { Batter: 0, Bowler: 0, 'All-rounder': 0, Wicketkeeper: 0 };
  for (const p of players) {
    if (counts[p.role] !== undefined) counts[p.role] += 1;
  }
  return counts;
}

/** Apply a sale to a team (returns a new team object; does not mutate). */
export function applySale(team, player, price) {
  return {
    ...team,
    purse: round2(team.purse - price),
    players: [...team.players, { ...player, soldPrice: price }],
  };
}
