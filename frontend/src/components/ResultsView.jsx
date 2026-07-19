'use client';

import { useState } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  LabelList,
  ResponsiveContainer,
} from 'recharts';
import { request } from '@/lib/socket';
import RostersPanel from './RostersPanel';
import AdSlot from './AdSlot';
import Confetti from './Confetti';

// Chart ink for the dark surface (validated palette)
const BAR = '#3987e5';
const GRID = '#2c2c2a';
const MUTED = '#898781';

export default function ResultsView({ room, isHost }) {
  const [iterations, setIterations] = useState(room.config.iterations);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState('');
  const [celebrated, setCelebrated] = useState(null); // ranAt of the sim we've already showered
  const sim = room.simResult;
  const winner = sim?.results?.[0];
  const celebrating = Boolean(sim && winner && celebrated !== sim.ranAt);

  async function rerun() {
    setRunning(true);
    setError('');
    try {
      await request('sim:run', { iterations: Number(iterations) });
    } catch (e) {
      setError(e.message);
    } finally {
      setRunning(false);
    }
  }

  const data = (sim?.results ?? []).map((r) => ({
    ...r,
    label: r.short || r.name,
  }));

  return (
    <div>
      {celebrating && (
        <Confetti
          colors={[winner.color || '#3987e5', '#ffffff', '#eab308', winner.color || '#3987e5']}
          onDone={() => setCelebrated(sim.ranAt)}
        />
      )}

      <header className="mb-6 text-center">
        <div className="text-4xl">🏆</div>
        <h1 className="mt-2 text-3xl font-black">Season prediction</h1>
        <p className="mt-1 text-sm text-white/50">
          {sim
            ? `Monte Carlo simulation — ${sim.iterations.toLocaleString()} seasons played`
            : 'Running the simulation…'}
        </p>
        {winner && (
          <div
            className="mx-auto mt-4 inline-block animate-pop rounded-xl border px-6 py-3"
            style={{ borderColor: winner.color || '#3987e5', background: `${winner.color || '#3987e5'}1a` }}
          >
            <span className="text-lg font-black">
              👑 {winner.name} are your predicted champions — {winner.winProbability}%
            </span>
          </div>
        )}
      </header>

      {sim && (
        <section className="card">
          <h2 className="mb-1 font-bold">Title win probability</h2>
          <p className="mb-4 text-xs text-white/40">
            % of simulated seasons won · squad strength from ratings, role balance and depth
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer>
              <BarChart data={data} margin={{ top: 24, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke={GRID} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: MUTED, fontSize: 12 }}
                  axisLine={{ stroke: GRID }}
                  tickLine={false}
                />
                <YAxis
                  unit="%"
                  tick={{ fill: MUTED, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(255,255,255,0.04)' }}
                  contentStyle={{
                    background: '#1a1a19',
                    border: '1px solid rgba(255,255,255,0.1)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                  formatter={(value) => [`${value}%`, 'Win probability']}
                  labelFormatter={(label) => data.find((d) => d.label === label)?.name ?? label}
                />
                <Bar
                  dataKey="winProbability"
                  fill={BAR}
                  radius={[4, 4, 0, 0]}
                  maxBarSize={48}
                  animationDuration={900}
                >
                  <LabelList
                    dataKey="winProbability"
                    position="top"
                    formatter={(v) => `${v}%`}
                    style={{ fill: '#ffffff', fontSize: 12, fontWeight: 600 }}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          {isHost && (
            <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
              <label className="text-xs text-white/50" htmlFor="iters">Iterations</label>
              <input
                id="iters"
                type="number"
                className="input !w-32"
                min={100}
                max={100000}
                step={1000}
                value={iterations}
                onChange={(e) => setIterations(e.target.value)}
              />
              <button className="btn-ghost" onClick={rerun} disabled={running}>
                {running ? 'Simulating…' : '↻ Re-run simulation'}
              </button>
              {error && <span className="text-sm text-red-400">{error}</span>}
            </div>
          )}
        </section>
      )}

      {/* mid-page banner between chart and breakdowns */}
      {sim && (
        <div className="mx-auto mt-6 max-w-3xl">
          <AdSlot placement="results" minHeight={90} sizeHint="728×90 leaderboard (responsive)" />
        </div>
      )}

      {/* team breakdowns */}
      {sim && (
        <section className="mt-6 grid gap-4 md:grid-cols-2">
          {sim.results.map((r, i) => (
            <div key={r.id} className="card">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 font-bold">
                  <span className="h-3 w-3 rounded-full" style={{ background: r.color || BAR }} />
                  {r.name}
                  {i === 0 && <span className="text-xs">👑</span>}
                </h3>
                <span className="text-lg font-black tabular-nums text-accent-soft">{r.winProbability}%</span>
              </div>
              <div className="mt-1 text-xs tabular-nums text-white/50">
                {r.squadSize} players · avg rating {r.avgRating} · spent ₹{r.spent} Cr · strength {r.strength}
              </div>
              <div className="mt-2 flex gap-2 text-[10px] text-white/50">
                <span className="rounded bg-white/5 px-1.5 py-0.5">BAT {r.roleCounts.Batter}</span>
                <span className="rounded bg-white/5 px-1.5 py-0.5">BWL {r.roleCounts.Bowler}</span>
                <span className="rounded bg-white/5 px-1.5 py-0.5">AR {r.roleCounts['All-rounder']}</span>
                <span className="rounded bg-white/5 px-1.5 py-0.5">WK {r.roleCounts.Wicketkeeper}</span>
              </div>
              <ul className="mt-3 space-y-1 text-xs">
                {r.strengths.map((s) => (
                  <li key={s} className="text-emerald-400">+ {s}</li>
                ))}
                {r.weaknesses.map((w) => (
                  <li key={w} className="text-red-400">− {w}</li>
                ))}
              </ul>
            </div>
          ))}
        </section>
      )}

      <section className="mt-6 grid gap-6 lg:grid-cols-[2fr,1fr]">
        <div>
          <h3 className="label">Final squads</h3>
          <RostersPanel room={room} />
        </div>
        <div>
          <AdSlot placement="results" minHeight={250} sizeHint="300×250 medium rectangle" />
        </div>
      </section>

      {/* footer banner */}
      <div className="mx-auto mt-8 max-w-3xl">
        <AdSlot placement="sidebar" minHeight={90} sizeHint="728×90 leaderboard (responsive)" />
      </div>
    </div>
  );
}
