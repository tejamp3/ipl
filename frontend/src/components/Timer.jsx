'use client';

import { useEffect, useState } from 'react';

/**
 * Countdown driven by the server's endsAt timestamp — clients never own the
 * clock, so everyone sees the same deadline regardless of latency.
 */
export default function Timer({ endsAt, paused, pausedRemainingMs, totalSeconds }) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => setNow(Date.now()), 150);
    return () => clearInterval(id);
  }, [paused, endsAt]);

  const remainingMs = paused
    ? pausedRemainingMs ?? 0
    : Math.max(0, (endsAt ?? 0) - now);
  const seconds = Math.ceil(remainingMs / 1000);
  const fraction = Math.max(0, Math.min(1, remainingMs / (totalSeconds * 1000)));

  const tone = seconds <= 3 ? 'text-red-400' : seconds <= 6 ? 'text-amber-400' : 'text-emerald-400';
  const ring = seconds <= 3 ? '#f87171' : seconds <= 6 ? '#fbbf24' : '#34d399';

  const R = 34;
  const C = 2 * Math.PI * R;

  return (
    <div className="relative h-24 w-24" role="timer" aria-label={`${seconds} seconds remaining`}>
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={R} fill="none" stroke="#2c2c2a" strokeWidth="6" />
        <circle
          cx="40"
          cy="40"
          r={R}
          fill="none"
          stroke={ring}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={C}
          strokeDashoffset={C * (1 - fraction)}
          style={{ transition: 'stroke-dashoffset 150ms linear' }}
        />
      </svg>
      <div className={`absolute inset-0 flex items-center justify-center text-3xl font-black tabular-nums ${tone}`}>
        {paused ? '⏸' : seconds}
      </div>
    </div>
  );
}
