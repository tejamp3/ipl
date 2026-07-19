'use client';

import { useState } from 'react';
import { request } from '@/lib/socket';
import AdSlot from './AdSlot';

export default function Lobby({ room, me, isHost }) {
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');

  const myTeamId = room.participants.find((p) => p.id === me)?.teamId;
  const pickedTeams = Object.values(room.teams).filter((t) => t.ownerId).length;

  async function act(event, payload) {
    setError('');
    try {
      await request(event, payload);
    } catch (e) {
      setError(e.message);
    }
  }

  function copyLink() {
    const link = `${window.location.origin}/room/${room.code}`;
    navigator.clipboard?.writeText(link).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <div>
      <header className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-black">Lobby</h1>
          <p className="text-sm text-white/50">Waiting for managers to pick franchises…</p>
        </div>
        <button onClick={copyLink} className="btn-ghost">
          Room code: <span className="font-mono text-lg tracking-[0.2em] text-accent-soft">{room.code}</span>
          <span className="text-xs text-white/40">{copied ? '✓ copied' : '(copy link)'}</span>
        </button>
      </header>

      {error && <p className="mb-4 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-400">{error}</p>}

      <div className="grid gap-6 lg:grid-cols-[2fr,1fr]">
        <section>
          <h2 className="label">Pick your franchise ({pickedTeams}/10 taken)</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
            {room.franchises.map((f) => {
              const team = room.teams[f.id];
              const takenByOther = team?.ownerId && team.ownerId !== me;
              const mine = myTeamId === f.id;
              return (
                <button
                  key={f.id}
                  disabled={takenByOther}
                  onClick={() => act('team:select', { franchiseId: f.id })}
                  className={`card !p-3 text-left transition-all ${
                    mine ? 'ring-2 ring-accent' : takenByOther ? 'opacity-40' : 'hover:border-white/30'
                  }`}
                >
                  <div className="h-2 w-8 rounded-full" style={{ background: f.color }} />
                  <div className="mt-2 text-lg font-bold">{f.short}</div>
                  <div className="text-[11px] leading-tight text-white/50">{f.name}</div>
                  <div className="mt-1 h-4 text-[11px] text-accent-soft">
                    {team?.ownerName ? `● ${team.ownerName}` : ''}
                  </div>
                </button>
              );
            })}
          </div>

          <h2 className="label mt-6">Managers in the room</h2>
          <ul className="space-y-2">
            {room.participants.map((p) => (
              <li key={p.id} className="card flex items-center justify-between !py-2">
                <span className="flex items-center gap-2 text-sm">
                  <span className={`h-2 w-2 rounded-full ${p.connected ? 'bg-emerald-400' : 'bg-white/20'}`} />
                  {p.name}
                  {p.isHost && <span className="rounded bg-accent/20 px-1.5 py-0.5 text-[10px] text-accent-soft">HOST</span>}
                  {p.id === me && <span className="text-[10px] text-white/40">(you)</span>}
                </span>
                <span className="flex items-center gap-3">
                  <span className="text-xs text-white/50">{p.teamId || 'no team yet'}</span>
                  {isHost && p.id !== me && (
                    <button
                      onClick={() => act('participant:kick', { participantId: p.id })}
                      className="text-xs text-red-400 hover:underline"
                    >
                      kick
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section>
          <h2 className="label">Auction settings {isHost ? '(you are the host)' : '(host only)'}</h2>
          <div className="card space-y-4">
            <SettingRow label="Auction type">
              <select
                className="input !w-44"
                value={room.config.auctionType}
                disabled={!isHost}
                onChange={(e) => act('config:update', { auctionType: e.target.value })}
              >
                <option value="mega">Mega — 150 players</option>
                <option value="mini">Mini — top 60 only</option>
              </select>
            </SettingRow>
            <p className="-mt-2 text-[11px] leading-snug text-white/35">
              {room.config.auctionType === 'mini'
                ? `Mini: fast session — squads of ${room.config.minSquad}–${room.config.maxSquad}, ₹${room.config.purse} Cr purse`
                : `Mega: the full pool — squads of ${room.config.minSquad}–${room.config.maxSquad}, ₹${room.config.purse} Cr purse`}
            </p>
            <SettingRow label="Purse per team (₹ Cr)">
              <input
                type="number"
                className="input !w-24"
                key={`purse-${room.config.purse}`}
                defaultValue={room.config.purse}
                min={30}
                max={300}
                disabled={!isHost}
                onBlur={(e) => isHost && act('config:update', { purse: Number(e.target.value) })}
              />
            </SettingRow>
            <SettingRow label="Bid timer (seconds)">
              <input
                type="number"
                className="input !w-24"
                key={`timer-${room.config.timerSeconds}`}
                defaultValue={room.config.timerSeconds}
                min={5}
                max={60}
                disabled={!isHost}
                onBlur={(e) => isHost && act('config:update', { timerSeconds: Number(e.target.value) })}
              />
            </SettingRow>
            <SettingRow label="Player order">
              <select
                className="input !w-40"
                value={room.config.order}
                disabled={!isHost}
                onChange={(e) => act('config:update', { order: e.target.value })}
              >
                <option value="marquee">Marquee — GOATs first 🔥</option>
                <option value="random">Fully random</option>
              </select>
            </SettingRow>

            {isHost ? (
              <button
                className="btn-primary w-full"
                disabled={pickedTeams < 2}
                onClick={() => act('auction:start')}
              >
                {pickedTeams < 2 ? 'Need at least 2 franchises' : '🔨 Start the auction'}
              </button>
            ) : (
              <p className="text-center text-sm text-white/40">Waiting for the host to start…</p>
            )}
          </div>

          <div className="mt-6">
            <AdSlot placement="lobby" minHeight={250} sizeHint="300×250 medium rectangle" />
          </div>
        </section>
      </div>

      {/* full-width footer banner */}
      <div className="mx-auto mt-10 max-w-3xl">
        <AdSlot placement="sidebar" minHeight={90} sizeHint="728×90 leaderboard (responsive)" />
      </div>
    </div>
  );
}

function SettingRow({ label, children }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-white/70">{label}</span>
      {children}
    </div>
  );
}
