import 'dotenv/config';
import http from 'node:http';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import { countPlayers, getAllPlayers } from './db.js';
import { RoomManager } from './rooms.js';

const PORT = Number(process.env.PORT) || 4000;
const ORIGINS = (process.env.FRONTEND_ORIGIN || 'http://localhost:3000')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const app = express();
app.use(cors({ origin: ORIGINS }));
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: ORIGINS, methods: ['GET', 'POST'] },
});

const manager = new RoomManager(io);

// ---------- REST (health + read-only data) ----------

app.get('/health', (_req, res) => {
  res.json({ ok: true, players: countPlayers(), rooms: manager.rooms.size });
});

app.get('/api/players', (_req, res) => {
  res.json(getAllPlayers());
});

app.get('/api/rooms/:code', (req, res) => {
  const room = manager.getRoom(req.params.code);
  if (!room) return res.status(404).json({ ok: false, error: 'Room not found' });
  res.json({ ok: true, code: room.code, phase: room.phase, participants: room.participants.size });
});

// ---------- Socket.io ----------

/** Wrap a handler: validate room membership, ack {ok} or {ok:false,error}. */
function guard(socket, handler) {
  return (payload, cb) => {
    try {
      const result = handler(payload || {});
      if (typeof cb === 'function') cb({ ok: true, ...(result || {}) });
    } catch (err) {
      if (typeof cb === 'function') cb({ ok: false, error: err.message });
      else socket.emit('auction:event', { type: 'error', message: err.message });
    }
  };
}

/** Resolve the caller's room + participant from socket.data, or throw. */
function ctx(socket) {
  const room = manager.getRoom(socket.data.roomCode);
  const participant = room?.participants.get(socket.data.participantId);
  if (!room || !participant) throw new Error('You are not in a room — rejoin with the room code');
  return { room, participant };
}

function bind(socket, room, participant) {
  socket.data.roomCode = room.code;
  socket.data.participantId = participant.id;
  participant.socketId = socket.id;
  participant.connected = true;
  socket.join(room.code);
}

io.on('connection', (socket) => {
  socket.on(
    'room:create',
    guard(socket, ({ name }) => {
      const { room, participant } = manager.createRoom(name);
      bind(socket, room, participant);
      manager.broadcast(room);
      return { code: room.code, token: participant.id, room: manager.serialize(room) };
    })
  );

  socket.on(
    'room:join',
    guard(socket, ({ code, name }) => {
      const room = manager.getRoom(code);
      if (!room) throw new Error('Room not found — check the code');
      if (room.phase === 'ended') throw new Error('That auction has already finished');
      const participant = manager.joinRoom(room, name);
      bind(socket, room, participant);
      manager.broadcast(room);
      io.to(room.code).emit('auction:event', {
        type: 'join',
        message: `${participant.name} joined the room`,
      });
      return { code: room.code, token: participant.id, room: manager.serialize(room) };
    })
  );

  socket.on(
    'room:rejoin',
    guard(socket, ({ code, token }) => {
      const room = manager.getRoom(code);
      if (!room) throw new Error('Room not found or expired');
      const participant = room.participants.get(token);
      if (!participant) throw new Error('Session not recognised — join again');
      bind(socket, room, participant);
      manager.touch(room);
      manager.broadcast(room);
      return { code: room.code, token: participant.id, room: manager.serialize(room) };
    })
  );

  socket.on(
    'team:select',
    guard(socket, ({ franchiseId }) => {
      const { room, participant } = ctx(socket);
      manager.selectTeam(room, participant.id, franchiseId);
      manager.broadcast(room);
    })
  );

  socket.on(
    'config:update',
    guard(socket, (patch) => {
      const { room, participant } = ctx(socket);
      manager.updateConfig(room, participant.id, patch);
      manager.broadcast(room);
    })
  );

  socket.on(
    'auction:start',
    guard(socket, () => {
      const { room, participant } = ctx(socket);
      manager.startAuction(room, participant.id);
    })
  );

  socket.on(
    'bid:place',
    guard(socket, () => {
      const { room, participant } = ctx(socket);
      manager.placeBid(room, participant.id);
    })
  );

  socket.on(
    'auction:pause',
    guard(socket, () => {
      const { room, participant } = ctx(socket);
      manager.pause(room, participant.id);
    })
  );

  socket.on(
    'auction:resume',
    guard(socket, () => {
      const { room, participant } = ctx(socket);
      manager.resume(room, participant.id);
    })
  );

  socket.on(
    'auction:skip',
    guard(socket, () => {
      const { room, participant } = ctx(socket);
      manager.skipLot(room, participant.id, { forceUnsold: false });
    })
  );

  socket.on(
    'auction:forceUnsold',
    guard(socket, () => {
      const { room, participant } = ctx(socket);
      manager.skipLot(room, participant.id, { forceUnsold: true });
    })
  );

  socket.on(
    'auction:end',
    guard(socket, () => {
      const { room, participant } = ctx(socket);
      manager.endAuction(room, participant.id);
    })
  );

  socket.on(
    'participant:kick',
    guard(socket, ({ participantId }) => {
      const { room, participant } = ctx(socket);
      const target = manager.kick(room, participant.id, participantId);
      if (target.socketId) {
        io.to(target.socketId).emit('kicked');
        io.sockets.sockets.get(target.socketId)?.leave(room.code);
      }
      manager.broadcast(room);
      io.to(room.code).emit('auction:event', {
        type: 'kick',
        message: `${target.name} was removed by the host`,
      });
    })
  );

  socket.on(
    'sim:run',
    guard(socket, ({ iterations }) => {
      const { room, participant } = ctx(socket);
      if (room.phase !== 'ended') throw new Error('Simulation runs after the auction ends');
      if (participant.id !== room.hostId) throw new Error('Only the host can re-run the simulation');
      manager.runSimulation(room, iterations);
    })
  );

  socket.on('disconnect', () => {
    const room = manager.getRoom(socket.data.roomCode);
    const participant = room?.participants.get(socket.data.participantId);
    if (room && participant) {
      participant.connected = false;
      participant.socketId = null;
      manager.broadcast(room);
    }
  });
});

const playerCount = countPlayers();
if (playerCount === 0) {
  console.warn('[server] WARNING: players table is empty — run `npm run seed -w backend`');
}

server.listen(PORT, () => {
  console.log(`[server] IPL Auction backend on http://localhost:${PORT} (${playerCount} players loaded)`);
  console.log(`[server] allowed origins: ${ORIGINS.join(', ')}`);
});
