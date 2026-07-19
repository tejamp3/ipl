'use client';

import { useEffect, useRef, useState } from 'react';

const CLIENT_ID = process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || '';

/**
 * Central registry of ad placements. Add/remove/reposition ads by editing
 * this map and dropping <AdSlot placement="..."/> where needed.
 * Slot IDs come from env so real AdSense units can be swapped in later.
 */
const SLOTS = {
  lobby: process.env.NEXT_PUBLIC_ADSENSE_SLOT_LOBBY || '',
  auction: process.env.NEXT_PUBLIC_ADSENSE_SLOT_AUCTION || '',
  results: process.env.NEXT_PUBLIC_ADSENSE_SLOT_RESULTS || '',
  interstitial: process.env.NEXT_PUBLIC_ADSENSE_SLOT_INTERSTITIAL || '',
  sidebar: process.env.NEXT_PUBLIC_ADSENSE_SLOT_SIDEBAR || '',
};

let scriptPromise = null;

/**
 * Lazy-load the AdSense script well after first paint so it never competes
 * with the WebSocket connection or blocks auction interactivity (Core Web Vitals).
 */
function loadAdsScript() {
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve) => {
    const inject = () => {
      if (document.querySelector('script[data-adsense]')) return resolve();
      const s = document.createElement('script');
      s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${CLIENT_ID}`;
      s.async = true;
      s.crossOrigin = 'anonymous';
      s.dataset.adsense = 'true';
      s.onload = () => resolve();
      s.onerror = () => resolve(); // ad blockers — fail silently, game must keep working
      document.head.appendChild(s);
    };
    if ('requestIdleCallback' in window) {
      requestIdleCallback(inject, { timeout: 4000 });
    } else {
      setTimeout(inject, 2500);
    }
  });
  return scriptPromise;
}

/**
 * A single, clearly-labelled ad placement.
 * - Reserves height up front so ads never shift layout (CLS-safe).
 * - Renders a neutral placeholder when no publisher ID is configured.
 * - Never overlaps game controls: it is a normal block element, spaced by
 *   its parent layout, per AdSense placement policy.
 */
export default function AdSlot({ placement, minHeight = 90, width = null, sizeHint = '', className = '' }) {
  const insRef = useRef(null);
  const pushedRef = useRef(false);
  const slotId = SLOTS[placement] || '';
  const enabled = Boolean(CLIENT_ID && slotId);

  useEffect(() => {
    if (!enabled || pushedRef.current) return;
    let cancelled = false;
    loadAdsScript().then(() => {
      if (cancelled || pushedRef.current) return;
      const ins = insRef.current;
      if (!ins || ins.getAttribute('data-adsbygoogle-status')) return;
      try {
        (window.adsbygoogle = window.adsbygoogle || []).push({});
        pushedRef.current = true;
      } catch {
        /* ad blocked — ignore */
      }
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  return (
    <div className={`w-full ${className}`} aria-label="Advertisement">
      <div className="mb-1 text-center text-[10px] uppercase tracking-widest text-white/30">
        Advertisement
      </div>
      {enabled ? (
        <ins
          ref={insRef}
          className="adsbygoogle block"
          style={width ? { display: 'inline-block', width, height: minHeight } : { display: 'block', minHeight }}
          data-ad-client={CLIENT_ID}
          data-ad-slot={slotId}
          {...(width ? {} : { 'data-ad-format': 'auto', 'data-full-width-responsive': 'true' })}
        />
      ) : (
        <div
          className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-white/15 bg-pitch-900 p-2 text-center text-xs text-white/25"
          style={{ minHeight, width: width ?? '100%' }}
        >
          <span>Ad slot “{placement}”</span>
          {sizeHint && <span className="text-white/20">{sizeHint}</span>}
          <span className="text-[10px] text-white/15">set NEXT_PUBLIC_ADSENSE_CLIENT_ID to activate</span>
        </div>
      )}
    </div>
  );
}
