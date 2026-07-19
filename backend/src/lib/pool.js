/**
 * Pure player-pool helpers: which players enter the auction and in what order.
 */

/** Presets applied when the host switches auction type. */
export const AUCTION_TYPES = {
  mega: { poolSize: 150, purse: 120, minSquad: 18, maxSquad: 25 },
  mini: { poolSize: 60, purse: 60, minSquad: 8, maxSquad: 12 },
};

export function shuffle(arr, rng = Math.random) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Highest-rated players qualify for the pool (mini auctions use a smaller pool). */
export function selectPool(players, auctionType) {
  const size = AUCTION_TYPES[auctionType]?.poolSize ?? players.length;
  return [...players]
    .sort((a, b) => b.rating - a.rating || b.base_price_cr - a.base_price_cr)
    .slice(0, size);
}

const MARQUEE_TIER_SIZE = 10;

/**
 * Draw order.
 * - 'marquee' (default): GOATs first — rating tiers of 10, best tier leads,
 *   shuffled within each tier so no two auctions are identical.
 * - 'random': full shuffle.
 */
export function orderPlayers(players, mode, rng = Math.random) {
  if (mode === 'random') return shuffle(players, rng);
  const sorted = [...players].sort((a, b) => b.rating - a.rating || b.base_price_cr - a.base_price_cr);
  const out = [];
  for (let i = 0; i < sorted.length; i += MARQUEE_TIER_SIZE) {
    out.push(...shuffle(sorted.slice(i, i + MARQUEE_TIER_SIZE), rng));
  }
  return out;
}
