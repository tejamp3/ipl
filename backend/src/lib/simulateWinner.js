/**
 * Win-prediction Monte Carlo simulation.
 *
 * simulateWinner(teams, weights, iterations, rng) is a PURE function:
 * same inputs + same rng => same output. No I/O, no globals.
 *
 * teams:   [{ id, name, players: [{ name, role, rating }] }]
 * weights: see ../weights.json
 */

import { roleCounts, ROLES } from './auctionEngine.js';

/** Box–Muller gaussian using the injected rng. */
function gaussian(rng) {
  let u = 0;
  let v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
}

function mean(nums) {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

/**
 * Balance score in [0, 1]: 1 = squad composition matches idealCounts
 * proportions, 0 = maximally lopsided.
 */
export function balanceScore(counts, idealCounts) {
  const total = ROLES.reduce((a, r) => a + counts[r], 0);
  if (total === 0) return 0;
  const idealTotal = ROLES.reduce((a, r) => a + idealCounts[r], 0);
  let deviation = 0;
  for (const r of ROLES) {
    const actualShare = counts[r] / total;
    const idealShare = idealCounts[r] / idealTotal;
    deviation += Math.abs(actualShare - idealShare);
  }
  // deviation ranges 0..2; normalize and invert
  return Math.max(0, 1 - deviation / 2);
}

/**
 * Deterministic strength evaluation for one team.
 * Returns { strength, avgRating, topRating, counts, balance, strengths, weaknesses }.
 */
export function evaluateTeam(team, weights) {
  const players = [...team.players].sort((a, b) => b.rating - a.rating);
  const counts = roleCounts(players);

  if (players.length === 0) {
    return {
      strength: 0,
      avgRating: 0,
      topRating: 0,
      counts,
      balance: 0,
      strengths: [],
      weaknesses: ['No players bought'],
    };
  }

  // Best XI weighted by role importance
  const xi = players.slice(0, 11);
  const weightedXi = xi.map((p) => p.rating * (weights.roleWeights[p.role] ?? 1));
  const base = mean(weightedXi);

  // Star power: the match-winners at the top of the card
  const star = mean(players.slice(0, 3).map((p) => p.rating));

  // Depth: quality of the bench beyond the XI
  const bench = players.slice(11);
  const depth = bench.length > 0 ? mean(bench.map((p) => p.rating)) : base * 0.6;

  const balance = balanceScore(counts, weights.idealCounts);
  // balance 1 => +balanceWeight/2 boost, balance 0 => -balanceWeight/2 penalty
  const balanceFactor = 1 + weights.balanceWeight * (balance - 0.5);

  // Teams short of a real squad get penalised
  const minSize = weights.minPlayersForFullStrength;
  const sizeFactor = players.length >= minSize ? 1 : 0.7 + 0.3 * (players.length / minSize);

  const raw =
    base * weights.baseWeight + star * weights.starPowerWeight + depth * weights.depthWeight;
  const strength = raw * balanceFactor * sizeFactor;

  return {
    strength,
    avgRating: Math.round(mean(players.map((p) => p.rating)) * 10) / 10,
    topRating: players[0].rating,
    counts,
    balance,
    ...describeTeam(players, counts, balance, weights),
  };
}

/** Human-readable strengths/weaknesses for the results screen. */
function describeTeam(players, counts, balance, weights) {
  const strengths = [];
  const weaknesses = [];
  const top3 = mean(players.slice(0, 3).map((p) => p.rating));

  if (top3 >= 88) strengths.push('Elite star power at the top');
  else if (top3 <= 78 && players.length >= 5) weaknesses.push('Lacks a genuine superstar');

  const byRole = {
    Batter: 'batting',
    Bowler: 'bowling attack',
    'All-rounder': 'all-round options',
    Wicketkeeper: 'wicketkeeping',
  };
  for (const role of Object.keys(byRole)) {
    const roster = players.filter((p) => p.role === role);
    const avg = mean(roster.map((p) => p.rating));
    if (roster.length >= (weights.idealCounts[role] ?? 3) && avg >= 78) {
      strengths.push(`Deep, quality ${byRole[role]}`);
    }
    if (roster.length === 0) weaknesses.push(`No ${role.toLowerCase()} in the squad`);
  }

  if (counts['All-rounder'] >= 4) strengths.push('Flexible XI with many all-rounders');
  if (balance >= 0.85) strengths.push('Well-balanced squad composition');
  if (balance < 0.6 && players.length >= 8) weaknesses.push('Lopsided squad composition');
  if (players.length < weights.minPlayersForFullStrength) {
    weaknesses.push(`Thin squad (${players.length} players)`);
  }

  return { strengths: strengths.slice(0, 4), weaknesses: weaknesses.slice(0, 4) };
}

/**
 * Monte Carlo tournament simulation.
 *
 * Each iteration: every team's performance = strength * (1 + gaussian * randomness)
 * + uniform toss/conditions luck. Highest performance wins the iteration.
 *
 * @param {Array} teams        [{ id, name, players }]
 * @param {Object} weights     weights.json shape
 * @param {number} iterations  e.g. 10000
 * @param {Function} rng       optional () => [0,1) for deterministic tests
 * @returns {{ iterations, results: [{ id, name, winProbability, strength, ... }] }}
 */
export function simulateWinner(teams, weights, iterations = 10000, rng = Math.random) {
  const evals = teams.map((t) => ({ team: t, eval: evaluateTeam(t, weights) }));
  const wins = new Map(teams.map((t) => [t.id, 0]));

  for (let i = 0; i < iterations; i++) {
    let bestId = null;
    let bestScore = -Infinity;
    for (const { team, eval: ev } of evals) {
      if (ev.strength <= 0) continue;
      const formNoise = 1 + gaussian(rng) * weights.randomness;
      const tossLuck = (rng() - 0.5) * weights.tossFactor;
      const score = ev.strength * formNoise + tossLuck;
      if (score > bestScore) {
        bestScore = score;
        bestId = team.id;
      }
    }
    if (bestId !== null) wins.set(bestId, wins.get(bestId) + 1);
  }

  const decided = [...wins.values()].reduce((a, b) => a + b, 0) || 1;

  const results = evals
    .map(({ team, eval: ev }) => ({
      id: team.id,
      name: team.name,
      winProbability: Math.round((wins.get(team.id) / decided) * 1000) / 10,
      strength: Math.round(ev.strength * 10) / 10,
      avgRating: ev.avgRating,
      squadSize: team.players.length,
      roleCounts: ev.counts,
      balance: Math.round(ev.balance * 100) / 100,
      strengths: ev.strengths,
      weaknesses: ev.weaknesses,
    }))
    .sort((a, b) => b.winProbability - a.winProbability);

  return { iterations, results };
}
