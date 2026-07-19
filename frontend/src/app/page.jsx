'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { request, tokenKey } from '@/lib/socket';
import AdSlot from '@/components/AdSlot';
import SideRails from '@/components/SideRails';

export default function HomePage() {
  const router = useRouter();
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setName(localStorage.getItem('ipl:name') || '');
  }, []);

  const saveName = (n) => {
    setName(n);
    localStorage.setItem('ipl:name', n);
  };

  async function createRoom() {
    if (!name.trim()) return setError('Enter a display name first');
    setBusy(true);
    setError('');
    try {
      const res = await request('room:create', { name: name.trim() });
      localStorage.setItem(tokenKey(res.code), res.token);
      router.push(`/room/${res.code}`);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  function joinRoom(e) {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (!c) return setError('Enter a room code');
    router.push(`/room/${c}`);
  }

  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col px-4 py-6">
      <SideRails />

      {/* top leaderboard */}
      <div className="mx-auto mb-8 w-full max-w-2xl">
        <AdSlot placement="lobby" minHeight={90} sizeHint="728×90 leaderboard (responsive)" />
      </div>

      <div className="flex-1">
        <header className="mb-10 text-center">
          <div className="text-5xl">🏏</div>
          <h1 className="mt-3 text-4xl font-black tracking-tight">
            Auction <span className="text-accent">Arena</span>
          </h1>
          <p className="mx-auto mt-3 max-w-md text-sm text-white/60">
            Host a live cricket auction with friends. Pick a franchise, outbid the room in real
            time, then simulate who wins the season.
          </p>
        </header>

        <div className="card mx-auto max-w-md">
          <label className="label" htmlFor="name">Display name</label>
          <input
            id="name"
            className="input"
            placeholder="e.g. Bhanu"
            maxLength={24}
            value={name}
            onChange={(e) => saveName(e.target.value)}
          />

          <button className="btn-primary mt-4 w-full" onClick={createRoom} disabled={busy}>
            {busy ? 'Creating room…' : 'Create a room'}
          </button>

          <div className="my-5 flex items-center gap-3 text-xs text-white/30">
            <div className="h-px flex-1 bg-white/10" /> OR <div className="h-px flex-1 bg-white/10" />
          </div>

          <form onSubmit={joinRoom}>
            <label className="label" htmlFor="code">Join with a room code</label>
            <div className="flex gap-2">
              <input
                id="code"
                className="input flex-1 uppercase tracking-[0.3em]"
                placeholder="ABC123"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
              />
              <button type="submit" className="btn-ghost">Join</button>
            </div>
          </form>

          {error && <p className="mt-3 text-sm text-red-400">{error}</p>}
        </div>

        <section className="mx-auto mt-8 grid max-w-md grid-cols-3 gap-3 text-center text-xs text-white/50">
          <div className="card !p-3">1️⃣ Pick one of 10 franchises</div>
          <div className="card !p-3">2️⃣ Bid live on the top 150 players</div>
          <div className="card !p-3">3️⃣ Simulate the winner</div>
        </section>
      </div>

      {/* Lobby banner ad — spaced well below interactive content */}
      <div className="mx-auto mt-12 w-full max-w-2xl">
        <AdSlot placement="lobby" minHeight={90} sizeHint="728×90 leaderboard (responsive)" />
      </div>
    </main>
  );
}
