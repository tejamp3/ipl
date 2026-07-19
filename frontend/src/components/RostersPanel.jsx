'use client';

import { useState } from 'react';

/** Live squad, purse, slots and role balance for every franchise. */
export default function RostersPanel({ room }) {
  const teams = Object.values(room.teams).sort((a, b) => b.players.length - a.players.length);
  const [openId, setOpenId] = useState(null);

  if (teams.length === 0) return null;

  return (
    <div className="space-y-2">
      {teams.map((t) => (
        <div key={t.id} className="card !p-3">
          <button
            className="flex w-full items-center justify-between gap-2 text-left"
            onClick={() => setOpenId(openId === t.id ? null : t.id)}
          >
            <span className="flex items-center gap-2">
              <span className="h-3 w-3 rounded-full" style={{ background: t.color }} />
              <span className="font-bold">{t.short}</span>
              <span className="text-xs text-white/40">{t.ownerName || 'unmanaged'}</span>
            </span>
            <span className="flex items-center gap-3 text-xs tabular-nums text-white/60">
              <span>₹{t.purse} Cr left</span>
              <span>{t.players.length}/{room.config.maxSquad}</span>
              <span className="text-white/30">{openId === t.id ? '▲' : '▼'}</span>
            </span>
          </button>

          <div className="mt-2 flex gap-2 text-[10px] text-white/50">
            <RoleChip label="BAT" n={t.roleCounts.Batter} />
            <RoleChip label="BWL" n={t.roleCounts.Bowler} />
            <RoleChip label="AR" n={t.roleCounts['All-rounder']} />
            <RoleChip label="WK" n={t.roleCounts.Wicketkeeper} />
            <span className="ml-auto text-white/30">
              min {room.config.minSquad} needed
            </span>
          </div>

          {openId === t.id && (
            <ul className="mt-3 max-h-56 space-y-1 overflow-y-auto border-t border-white/10 pt-2 text-xs">
              {t.players.length === 0 && <li className="text-white/30">No players yet</li>}
              {[...t.players]
                .sort((a, b) => b.soldPrice - a.soldPrice)
                .map((p) => (
                  <li key={p.id} className="flex justify-between gap-2">
                    <span>
                      {p.name} <span className="text-white/35">· {p.role}</span>
                    </span>
                    <span className="tabular-nums text-white/60">₹{p.soldPrice} Cr</span>
                  </li>
                ))}
            </ul>
          )}
        </div>
      ))}
    </div>
  );
}

function RoleChip({ label, n }) {
  return (
    <span className="rounded bg-white/5 px-1.5 py-0.5 tabular-nums">
      {label} {n}
    </span>
  );
}
