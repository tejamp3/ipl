'use client';

import { useEffect, useRef } from 'react';

const DEFAULT_COLORS = ['#3987e5', '#eab308', '#ec4899', '#34d399', '#f97316', '#a78bfa'];

/**
 * Lightweight canvas confetti burst (no dependencies).
 * Mounts, rains ~5 seconds, then calls onDone so the parent can unmount it.
 */
export default function Confetti({ colors = DEFAULT_COLORS, duration = 5000, onDone }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    let raf;
    let running = true;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const N = 180;
    const pieces = Array.from({ length: N }, () => ({
      x: Math.random() * canvas.width,
      y: -20 - Math.random() * canvas.height * 0.5,
      w: 6 + Math.random() * 6,
      h: 8 + Math.random() * 8,
      vx: (Math.random() - 0.5) * 2.4,
      vy: 2 + Math.random() * 3.5,
      rot: Math.random() * Math.PI,
      vrot: (Math.random() - 0.5) * 0.25,
      color: colors[Math.floor(Math.random() * colors.length)],
      sway: Math.random() * Math.PI * 2,
    }));

    const start = performance.now();
    const draw = (t) => {
      if (!running) return;
      const elapsed = t - start;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // stop spawning motion after `duration`; let remaining pieces fall out
      for (const p of pieces) {
        p.sway += 0.05;
        p.x += p.vx + Math.sin(p.sway) * 0.8;
        p.y += p.vy;
        p.rot += p.vrot;
        if (p.y > canvas.height + 20 && elapsed < duration) {
          p.y = -20;
          p.x = Math.random() * canvas.width;
        }
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = 0.9;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.sway / 2)));
        ctx.restore();
      }
      if (elapsed > duration && pieces.every((p) => p.y > canvas.height)) {
        onDone?.();
        return;
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);

    return () => {
      running = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [colors, duration, onDone]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-40"
      aria-hidden="true"
    />
  );
}
