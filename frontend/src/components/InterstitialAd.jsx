'use client';

import { useEffect, useState } from 'react';
import AdSlot from './AdSlot';

const SESSION_KEY = 'ipl:interstitial-shown';

/**
 * Full-screen interstitial shown once per browser session when a room ends.
 * Policy-safe: clearly labelled, a prominent close button, and it never
 * appears during live bidding.
 */
export default function InterstitialAd({ trigger }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!trigger) return;
    try {
      if (sessionStorage.getItem(SESSION_KEY)) return;
      sessionStorage.setItem(SESSION_KEY, '1');
      setOpen(true);
    } catch {
      /* storage unavailable — skip the ad */
    }
  }, [trigger]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4">
      <div className="w-full max-w-lg animate-pop rounded-2xl border border-white/10 bg-pitch-850 p-5">
        <div className="mb-3 flex items-center justify-between">
          <span className="text-xs uppercase tracking-widest text-white/40">Advertisement</span>
          <button
            onClick={() => setOpen(false)}
            className="rounded-md border border-white/15 px-2 py-1 text-sm text-white/70 hover:bg-white/10"
            aria-label="Close advertisement"
          >
            ✕ Close
          </button>
        </div>
        <AdSlot placement="interstitial" minHeight={250} sizeHint="336×280 large rectangle" />
        <button onClick={() => setOpen(false)} className="btn-primary mt-4 w-full">
          Continue to results
        </button>
      </div>
    </div>
  );
}
