'use client';

import { useState } from 'react';
import { request } from '@/lib/socket';
import Timer from './Timer';
import RostersPanel from './RostersPanel';
import AdSlot from './AdSlot';

export default function AuctionView({ room, me, isHost, myParticipant, feed }) {
  const [error, setError] = useState('');
  const paused = room.phase === 'paused';
  const current = room.current;
  const myTeam = myParticipant?.teamId ? room.teams[myParticipant.teamId] : null;
  const leadingTeam = current?.bidderTeamId ? room.teams[current.bidderTeamId] : null;
  const iAmLeading = leadingTeam && myTeam && leadingTeam.id === myTeam.id;

  async function act(event, payload) {
    setError('');
    try {
      await request(event, payload);
    } catch (e) {
      setError(e.message);
      setTimeout(() => setError(''), 4000);
    }
  }

  return (
    <div>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-black">
          Live auction <span className="font-mono text-sm text-white/40">#{room.code}</span>
        </h1>
        <div className="text-xs text-white/50 tabular-nums">
          {room.playersRemaining} of {room.totalPlayers} players left · {room.unsoldCount} unsold
        </div>
      </header>

      {/* purse strip */}
      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        {Object.values(room.teams).map((t) => (
          <div
            key={t.id}
            className={`card flex shrink-0 items-center gap-2 !px-3 !py-2 text-xs ${
              current?.bidderTeamId === t.id ? 'ring-1 ring-accent' : ''
            }`}
          >
            <span className="h-2.5 w-2.5 rounded-full" style={{ background: t.color }} />
            <span className="font-bold">{t.short}</span>
            <span className="tabular-nums text-white/60">₹{t.purse}</span>
            <span className="tabular-nums text-white/35">{t.players.length}p</span>
          </div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-[2fr,1fr]">
        <section>
          {/* live lot */}
          {current ? (
            <div className="card relative animate-pop">
              {paused && (
                <div className="absolute inset-0 z-10 flex items-center justify-center rounded-xl bg-black/70 text-lg font-bold">
                  ⏸ Auction paused by host
                </div>
              )}
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="text-xs uppercase tracking-widest text-white/40">Now on the block</div>
                  <h2 className="mt-1 text-3xl font-black">{current.player.name}</h2>
                  <div className="mt-1 flex flex-wrap gap-2 text-xs">
                    <Chip>{current.player.role}</Chip>
                    <Chip>{current.player.nationality}</Chip>
                    <Chip>Rating {current.player.rating}</Chip>
                    <Chip>Base ₹{current.player.base_price_cr} Cr</Chip>
                  </div>
                </div>
                <Timer
                  endsAt={current.endsAt}
                  paused={paused}
                  pausedRemainingMs={room.pausedRemainingMs}
                  totalSeconds={room.config.timerSeconds}
                />
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-4 rounded-lg bg-pitch-900 p-4">
                <div>
                  <div className="text-xs text-white/40">Current bid</div>
                  {current.bid != null ? (
                    <div className="text-2xl font-black tabular-nums">
                      ₹{current.bid} Cr
                      <span className="ml-2 text-sm font-semibold" style={{ color: leadingTeam?.color }}>
                        {leadingTeam?.short} {iAmLeading && '(you)'}
                      </span>
                    </div>
                  ) : (
                    <div className="text-2xl font-black text-white/40">No bids yet</div>
                  )}
                </div>

                {myTeam ? (
                  <button
                    className="btn-primary !px-8 !py-4 !text-lg"
                    disabled={paused || iAmLeading}
                    onClick={() => act('bid:place')}
                  >
                    {iAmLeading ? 'You lead' : `Bid ₹${current.nextBid} Cr`}
                  </button>
                ) : (
                  <span className="text-sm text-white/40">Spectating — no franchise picked</span>
                )}
              </div>

              {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
            </div>
          ) : (
            /* intermission between lots: result splash + between-rounds ad */
            <div className="card text-center">
              {room.lastResult?.type === 'sold' && (
                <div className="animate-pop">
                  <div className="text-4xl">🔨</div>
                  <h2 className="mt-2 text-2xl font-black text-emerald-400">SOLD!</h2>
                  <p className="mt-1 text-white/80">
                    {room.lastResult.player.name} →{' '}
                    <b style={{ color: room.teams[room.lastResult.teamId]?.color }}>
                      {room.teams[room.lastResult.teamId]?.short}
                    </b>{' '}
                    for <b className="tabular-nums">₹{room.lastResult.price} Cr</b>
                  </p>
                </div>
              )}
              {room.lastResult?.type === 'unsold' && (
                <div className="animate-pop">
                  <div className="text-4xl">🪧</div>
                  <h2 className="mt-2 text-2xl font-black text-white/50">UNSOLD</h2>
                  <p className="mt-1 text-white/70">{room.lastResult.player.name} finds no takers</p>
                </div>
              )}
              {!room.lastResult && <p className="text-white/50">Next player coming up…</p>}
              <p className="mt-2 text-xs text-white/30">Next lot in a few seconds</p>

              {/* Between-rounds banner: only shown while no lot is live, in normal
                  flow, spaced away from any bid controls (AdSense-safe) */}
              <div className="mt-6 border-t border-white/10 pt-4">
                <AdSlot placement="auction" minHeight={90} sizeHint="468×60 banner (responsive)" />
              </div>
            </div>
          )}

          {/* host controls */}
          {isHost && (
            <div className="card mt-4 flex flex-wrap items-center gap-2">
              <span className="mr-2 text-xs uppercase tracking-widest text-white/40">Host controls</span>
              {paused ? (
                <button className="btn-ghost" onClick={() => act('auction:resume')}>▶ Resume</button>
              ) : (
                <button className="btn-ghost" onClick={() => act('auction:pause')}>⏸ Pause</button>
              )}
              <button className="btn-ghost" disabled={!current} onClick={() => act('auction:skip')}>
                ⏭ Skip (resolve now)
              </button>
              <button className="btn-ghost" disabled={!current} onClick={() => act('auction:forceUnsold')}>
                🪧 Force unsold
              </button>
              <button
                className="btn-danger ml-auto"
                onClick={() => confirm('End the auction for everyone?') && act('auction:end')}
              >
                ⏹ End auction
              </button>
            </div>
          )}

          {/* recent sales */}
          {room.recentHistory.length > 0 && (
            <div className="card mt-4">
              <h3 className="label">Recent sales</h3>
              <ul className="grid gap-1 text-xs sm:grid-cols-2">
                {room.recentHistory.slice(0, 10).map((h) => (
                  <li key={h.playerId} className="flex justify-between gap-2">
                    <span className="truncate">{h.name}</span>
                    <span className="tabular-nums text-white/60">
                      {room.teams[h.teamId]?.short} · ₹{h.price}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <aside>
          <h3 className="label">Team rosters</h3>
          <RostersPanel room={room} />

          <h3 className="label mt-5">Auction feed</h3>
          <ul className="card max-h-64 space-y-1.5 overflow-y-auto text-xs text-white/70">
            {feed.length === 0 && <li className="text-white/30">Bids will appear here…</li>}
            {feed.map((evt) => (
              <li key={evt.id} className={evt.type === 'sold' ? 'text-emerald-400' : evt.type === 'error' ? 'text-red-400' : ''}>
                {evt.message}
              </li>
            ))}
          </ul>

          {/* sidebar ad: static column position, well away from bid controls */}
          <div className="mt-5">
            <AdSlot placement="sidebar" minHeight={250} sizeHint="300×250 medium rectangle" />
          </div>
        </aside>
      </div>

      {/* full-width footer banner — below all auction controls */}
      <div className="mx-auto mt-10 max-w-3xl">
        <AdSlot placement="auction" minHeight={90} sizeHint="728×90 leaderboard (responsive)" />
      </div>
    </div>
  );
}

function Chip({ children }) {
  return <span className="rounded bg-white/10 px-2 py-0.5 text-white/80">{children}</span>;
}
