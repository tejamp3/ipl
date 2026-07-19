/**
 * In-memory room manager + live auction loop.
 * SQLite holds the player pool; live room state lives in memory
 * (swap for Redis pub/sub if you scale beyond one server instance).
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAllPlayers } from './db.js';
import { FRANCHISES, getFranchise } from './lib/franchises.js';
import { canBid, nextBidAmount, applySale, roleCounts, round2 } from './lib/auctionEngine.js';
import { AUCTION_TYPES, selectPool, orderPlayers } from './lib/pool.js';
import { simulateWinner } from './lib/simulateWinner.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEIGHTS = JSON.parse(fs.readFileSync(path.join(__dirname, 'weights.json'), 'utf8'));

const INTERMISSION_MS = 6000; // sold/unsold splash + between-round ad breather
const ROOM_TTL_MS = (Number(process.env.ROOM_TTL_MINUTES) || 120) * 60 * 1000;

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O/1/I/L

const DEFAULT_CONFIG = {
  auctionType: 'mega', // 'mega' (full pool) | 'mini' (smaller pool, smaller squads)
  purse: 120, // ₹ Cr per franchise
  timerSeconds: 12, // countdown, resets on each bid
  maxSquad: 25,
  minSquad: 18,
  order: 'marquee', // 'marquee' (GOATs first) | 'random'
  iterations: 10000,
};

export class RoomManager {
  constructor(io) {
    this.io = io;
    this.rooms = new Map(); // code -> room
    this._sweep = setInterval(() => this.expireIdleRooms(), 5 * 60 * 1000);
    this._sweep.unref?.();
  }

  // ---------- lifecycle ----------

  createRoom(hostName) {
    let code;
    do {
      code = Array.from(crypto.randomBytes(6), (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
    } while (this.rooms.has(code));

    const host = this.makeParticipant(hostName, true);
    const room = {
      code,
      hostId: host.id,
      createdAt: Date.now(),
      lastActivity: Date.now(),
      config: { ...DEFAULT_CONFIG },
      phase: 'lobby', // lobby | auction | paused | ended
      participants: new Map([[host.id, host]]),
      teams: {}, // franchiseId -> { id, name, short, color, ownerId, purse, players }
      queue: [],
      queueIndex: 0,
      current: null, // { player, bid, bidderTeamId, endsAt }
      lastResult: null, // { type: 'sold'|'unsold', player, price?, teamId? }
      unsold: [],
      history: [],
      simResult: null,
      _timeout: null,
      _pausedRemainingMs: null,
    };
    this.rooms.set(code, room);
    return { room, participant: host };
  }

  makeParticipant(name, isHost = false) {
    return {
      id: crypto.randomBytes(12).toString('hex'), // doubles as the rejoin token
      name: String(name || 'Player').slice(0, 24),
      isHost,
      teamId: null,
      connected: true,
      socketId: null,
    };
  }

  getRoom(code) {
    return this.rooms.get(String(code || '').toUpperCase()) || null;
  }

  touch(room) {
    room.lastActivity = Date.now();
  }

  expireIdleRooms() {
    const now = Date.now();
    for (const [code, room] of this.rooms) {
      if (now - room.lastActivity > ROOM_TTL_MS) {
        clearTimeout(room._timeout);
        this.io.to(code).emit('room:expired');
        this.rooms.delete(code);
      }
    }
  }

  destroy() {
    clearInterval(this._sweep);
    for (const room of this.rooms.values()) clearTimeout(room._timeout);
  }

  // ---------- participants & teams ----------

  joinRoom(room, name) {
    const participant = this.makeParticipant(name, false);
    room.participants.set(participant.id, participant);
    this.touch(room);
    return participant;
  }

  kick(room, byId, targetId) {
    if (byId !== room.hostId) throw new Error('Only the host can kick players');
    if (targetId === room.hostId) throw new Error('The host cannot be kicked');
    const target = room.participants.get(targetId);
    if (!target) throw new Error('Player not found');
    if (target.teamId && room.phase === 'lobby') {
      delete room.teams[target.teamId]; // free the franchise pre-auction
    } else if (target.teamId && room.teams[target.teamId]) {
      room.teams[target.teamId].ownerId = null; // squad stays, seat is empty
    }
    room.participants.delete(targetId);
    this.touch(room);
    return target;
  }

  selectTeam(room, participantId, franchiseId) {
    if (room.phase !== 'lobby') throw new Error('Teams can only be picked in the lobby');
    const participant = room.participants.get(participantId);
    if (!participant) throw new Error('Not in this room');
    const franchise = getFranchise(franchiseId);
    if (!franchise) throw new Error('Unknown franchise');
    const taken = room.teams[franchiseId];
    if (taken && taken.ownerId !== participantId) throw new Error(`${franchise.short} is already taken`);

    // release a previously selected franchise
    if (participant.teamId && participant.teamId !== franchiseId) {
      delete room.teams[participant.teamId];
    }
    room.teams[franchiseId] = {
      id: franchiseId,
      name: franchise.name,
      short: franchise.short,
      color: franchise.color,
      ownerId: participantId,
      purse: room.config.purse,
      players: [],
    };
    participant.teamId = franchiseId;
    this.touch(room);
  }

  updateConfig(room, participantId, patch) {
    if (participantId !== room.hostId) throw new Error('Only the host can change settings');
    if (room.phase !== 'lobby') throw new Error('Settings are locked once the auction starts');
    const cfg = room.config;
    if (patch.auctionType && AUCTION_TYPES[patch.auctionType]) {
      cfg.auctionType = patch.auctionType;
      const preset = AUCTION_TYPES[patch.auctionType];
      cfg.purse = preset.purse;
      cfg.minSquad = preset.minSquad;
      cfg.maxSquad = preset.maxSquad;
    }
    if (patch.purse != null) cfg.purse = clamp(Number(patch.purse), 30, 300);
    if (patch.timerSeconds != null) cfg.timerSeconds = clamp(Number(patch.timerSeconds), 5, 60);
    if (patch.order === 'random' || patch.order === 'marquee') cfg.order = patch.order;
    if (patch.iterations != null) cfg.iterations = clamp(Number(patch.iterations), 100, 100000);
    // keep unpicked purses in sync
    for (const team of Object.values(room.teams)) {
      if (team.players.length === 0) team.purse = cfg.purse;
    }
    this.touch(room);
  }

  // ---------- auction loop ----------

  startAuction(room, participantId) {
    if (participantId !== room.hostId) throw new Error('Only the host can start the auction');
    if (room.phase !== 'lobby') throw new Error('Auction already started');
    const teamCount = Object.values(room.teams).filter((t) => t.ownerId).length;
    if (teamCount < 2) throw new Error('Need at least 2 franchises picked to start');

    const all = getAllPlayers();
    if (all.length === 0) throw new Error('Player pool is empty — run the seed script');

    const pool = selectPool(all, room.config.auctionType);
    room.queue = orderPlayers(pool, room.config.order);
    room.queueIndex = 0;
    room.phase = 'auction';
    this.touch(room);
    this.nextLot(room);
  }

  nextLot(room) {
    clearTimeout(room._timeout);
    room.lastResult = null;

    // stop early if no team can legally buy anyone anymore
    const teamsAlive = Object.values(room.teams).some(
      (t) => t.ownerId && t.players.length < room.config.maxSquad && t.purse >= 0.3
    );
    if (room.queueIndex >= room.queue.length || !teamsAlive) {
      this.endAuction(room);
      return;
    }

    const player = room.queue[room.queueIndex++];
    room.current = {
      player,
      bid: null,
      bidderTeamId: null,
      endsAt: Date.now() + room.config.timerSeconds * 1000,
    };
    this.armTimer(room);
    this.broadcast(room);
    this.io.to(room.code).emit('auction:event', {
      type: 'lot',
      message: `${player.name} (${player.role}) up for auction — base ₹${player.base_price_cr} Cr`,
    });
  }

  armTimer(room) {
    clearTimeout(room._timeout);
    const delay = Math.max(0, room.current.endsAt - Date.now());
    room._timeout = setTimeout(() => this.resolveLot(room), delay);
  }

  placeBid(room, participantId) {
    if (room.phase !== 'auction' || !room.current) throw new Error('No live lot to bid on');
    const participant = room.participants.get(participantId);
    if (!participant?.teamId) throw new Error('Pick a franchise before bidding');
    const team = room.teams[participant.teamId];
    const { player, bid, bidderTeamId } = room.current;

    const amount = nextBidAmount(bid, player.base_price_cr);
    const verdict = canBid(team, amount, room.config, bidderTeamId);
    if (!verdict.ok) throw new Error(verdict.reason);

    room.current.bid = amount;
    room.current.bidderTeamId = team.id;
    room.current.endsAt = Date.now() + room.config.timerSeconds * 1000;
    this.armTimer(room);
    this.touch(room);
    this.broadcast(room);
    this.io.to(room.code).emit('auction:event', {
      type: 'bid',
      message: `${team.short} bids ₹${amount} Cr for ${player.name}`,
      teamId: team.id,
      amount,
    });
  }

  resolveLot(room, { forceUnsold = false } = {}) {
    if (!room.current) return;
    clearTimeout(room._timeout);
    const { player, bid, bidderTeamId } = room.current;

    if (!forceUnsold && bidderTeamId && bid != null) {
      const team = room.teams[bidderTeamId];
      room.teams[bidderTeamId] = applySale(team, player, bid);
      room.lastResult = { type: 'sold', player, price: bid, teamId: bidderTeamId };
      room.history.push({ playerId: player.id, name: player.name, price: bid, teamId: bidderTeamId });
      this.io.to(room.code).emit('auction:event', {
        type: 'sold',
        message: `SOLD! ${player.name} to ${team.short} for ₹${bid} Cr`,
        teamId: bidderTeamId,
        amount: bid,
      });
    } else {
      room.lastResult = { type: 'unsold', player };
      room.unsold.push({ id: player.id, name: player.name, role: player.role });
      this.io.to(room.code).emit('auction:event', {
        type: 'unsold',
        message: `${player.name} goes unsold`,
      });
    }

    room.current = null;
    this.touch(room);
    this.broadcast(room);
    room._timeout = setTimeout(() => this.nextLot(room), INTERMISSION_MS);
  }

  pause(room, participantId) {
    if (participantId !== room.hostId) throw new Error('Only the host can pause');
    if (room.phase !== 'auction') throw new Error('Nothing to pause');
    room.phase = 'paused';
    if (room.current) {
      room._pausedRemainingMs = Math.max(0, room.current.endsAt - Date.now());
    }
    clearTimeout(room._timeout);
    this.touch(room);
    this.broadcast(room);
  }

  resume(room, participantId) {
    if (participantId !== room.hostId) throw new Error('Only the host can resume');
    if (room.phase !== 'paused') throw new Error('Auction is not paused');
    room.phase = 'auction';
    if (room.current) {
      room.current.endsAt = Date.now() + (room._pausedRemainingMs ?? room.config.timerSeconds * 1000);
      room._pausedRemainingMs = null;
      this.armTimer(room);
    } else {
      room._timeout = setTimeout(() => this.nextLot(room), 1000);
    }
    this.touch(room);
    this.broadcast(room);
  }

  skipLot(room, participantId, { forceUnsold = false } = {}) {
    if (participantId !== room.hostId) throw new Error('Only the host can skip a lot');
    if (!room.current) throw new Error('No live lot');
    this.resolveLot(room, { forceUnsold });
  }

  endAuction(room, participantId = null) {
    if (participantId && participantId !== room.hostId) {
      throw new Error('Only the host can end the auction');
    }
    clearTimeout(room._timeout);
    room.current = null;
    room.phase = 'ended';
    this.runSimulation(room);
    this.touch(room);
    this.broadcast(room);
    this.io.to(room.code).emit('auction:event', { type: 'ended', message: 'Auction complete!' });
  }

  runSimulation(room, iterations = null) {
    const teams = Object.values(room.teams)
      .filter((t) => t.players.length > 0 || t.ownerId)
      .map((t) => ({ id: t.id, name: t.name, players: t.players }));
    if (teams.length === 0) return;
    const iters = clamp(Number(iterations) || room.config.iterations, 100, 100000);
    const sim = simulateWinner(teams, WEIGHTS, iters);
    room.simResult = {
      ...sim,
      results: sim.results.map((r) => ({
        ...r,
        short: room.teams[r.id]?.short,
        color: room.teams[r.id]?.color,
        spent: round2(room.config.purse - (room.teams[r.id]?.purse ?? room.config.purse)),
      })),
      ranAt: Date.now(),
    };
    this.broadcast(room);
  }

  // ---------- serialization & broadcast ----------

  serialize(room) {
    return {
      code: room.code,
      hostId: room.hostId,
      phase: room.phase,
      config: room.config,
      franchises: FRANCHISES,
      participants: [...room.participants.values()].map((p) => ({
        id: p.id,
        name: p.name,
        isHost: p.isHost,
        teamId: p.teamId,
        connected: p.connected,
      })),
      teams: Object.fromEntries(
        Object.entries(room.teams).map(([id, t]) => [
          id,
          {
            id: t.id,
            name: t.name,
            short: t.short,
            color: t.color,
            ownerId: t.ownerId,
            ownerName: room.participants.get(t.ownerId)?.name ?? null,
            purse: t.purse,
            players: t.players,
            roleCounts: roleCounts(t.players),
            slotsLeft: room.config.maxSquad - t.players.length,
          },
        ])
      ),
      current: room.current
        ? {
            player: room.current.player,
            bid: room.current.bid,
            bidderTeamId: room.current.bidderTeamId,
            nextBid: nextBidAmount(room.current.bid, room.current.player.base_price_cr),
            endsAt: room.current.endsAt,
          }
        : null,
      pausedRemainingMs: room._pausedRemainingMs,
      lastResult: room.lastResult,
      totalPlayers: room.queue.length,
      playersRemaining: Math.max(0, room.queue.length - room.queueIndex),
      unsoldCount: room.unsold.length,
      recentHistory: room.history.slice(-25).reverse(),
      simResult: room.simResult,
    };
  }

  broadcast(room) {
    this.io.to(room.code).emit('room:state', this.serialize(room));
  }
}

function clamp(n, lo, hi) {
  if (!Number.isFinite(n)) return lo;
  return Math.min(hi, Math.max(lo, n));
}

