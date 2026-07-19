'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { getSocket, request, tokenKey } from '@/lib/socket';
import Lobby from '@/components/Lobby';
import AuctionView from '@/components/AuctionView';
import ResultsView from '@/components/ResultsView';
import InterstitialAd from '@/components/InterstitialAd';
import AdSlot from '@/components/AdSlot';
import SideRails from '@/components/SideRails';

export default function RoomPage() {
  const { code: rawCode } = useParams();
  const code = String(rawCode || '').toUpperCase();
  const router = useRouter();

  const [room, setRoom] = useState(null);
  const [me, setMe] = useState(null); // participant id
  const [needsName, setNeedsName] = useState(false);
  const [joinName, setJoinName] = useState('');
  const [status, setStatus] = useState('connecting'); // connecting | in | error
  const [error, setError] = useState('');
  const [feed, setFeed] = useState([]);
  const joinedRef = useRef(false);

  const enter = useCallback(
    async (payload, event) => {
      try {
        const res = await request(event, payload);
        localStorage.setItem(tokenKey(code), res.token);
        setMe(res.token);
        setRoom(res.room);
        setStatus('in');
        setNeedsName(false);
        joinedRef.current = true;
      } catch (e) {
        if (event === 'room:rejoin') {
          // stale/unknown token → fall back to the join form
          localStorage.removeItem(tokenKey(code));
          setNeedsName(true);
          setStatus('in');
        } else {
          setError(e.message);
          setStatus('error');
        }
      }
    },
    [code]
  );

  useEffect(() => {
    const socket = getSocket();

    const onState = (state) => {
      if (state.code === code) setRoom(state);
    };
    const onEvent = (evt) => {
      setFeed((f) => [{ ...evt, id: Date.now() + Math.random() }, ...f].slice(0, 40));
    };
    const onKicked = () => {
      localStorage.removeItem(tokenKey(code));
      alert('You were removed from the room by the host.');
      router.push('/');
    };
    const onExpired = () => {
      alert('This room expired after inactivity.');
      router.push('/');
    };
    const onReconnect = () => {
      const token = localStorage.getItem(tokenKey(code));
      if (token && joinedRef.current) enter({ code, token }, 'room:rejoin');
    };

    socket.on('room:state', onState);
    socket.on('auction:event', onEvent);
    socket.on('kicked', onKicked);
    socket.on('room:expired', onExpired);
    socket.io.on('reconnect', onReconnect);

    // initial entry: rejoin with a stored token, else ask for a name
    const token = localStorage.getItem(tokenKey(code));
    if (token) {
      enter({ code, token }, 'room:rejoin');
    } else {
      setJoinName(localStorage.getItem('ipl:name') || '');
      setNeedsName(true);
      setStatus('in');
    }

    return () => {
      socket.off('room:state', onState);
      socket.off('auction:event', onEvent);
      socket.off('kicked', onKicked);
      socket.off('room:expired', onExpired);
      socket.io.off('reconnect', onReconnect);
    };
  }, [code, enter, router]);

  async function submitJoin(e) {
    e.preventDefault();
    if (!joinName.trim()) return;
    localStorage.setItem('ipl:name', joinName.trim());
    setError('');
    try {
      await enter({ code, name: joinName.trim() }, 'room:join');
    } catch {
      /* enter() already set error state */
    }
  }

  if (status === 'connecting') {
    return <Center>Connecting to room {code}…</Center>;
  }

  if (status === 'error') {
    return (
      <Center>
        <p className="text-red-400">{error}</p>
        <button className="btn-ghost mt-4" onClick={() => router.push('/')}>← Back home</button>
      </Center>
    );
  }

  if (needsName) {
    return (
      <Center>
        <form onSubmit={submitJoin} className="card w-full max-w-sm">
          <h1 className="mb-1 text-lg font-bold">Join room {code}</h1>
          <p className="mb-4 text-sm text-white/50">Enter a display name to join the auction.</p>
          <input
            className="input"
            placeholder="Your name"
            maxLength={24}
            value={joinName}
            onChange={(e) => setJoinName(e.target.value)}
            autoFocus
          />
          {error && <p className="mt-2 text-sm text-red-400">{error}</p>}
          <button type="submit" className="btn-primary mt-4 w-full">Join auction</button>
        </form>
        <SideRails />
        <div className="mt-10 w-full max-w-sm">
          <AdSlot placement="lobby" minHeight={90} sizeHint="320×100 mobile banner (responsive)" />
        </div>
      </Center>
    );
  }

  if (!room) return <Center>Loading room…</Center>;

  const isHost = me === room.hostId;
  const myParticipant = room.participants.find((p) => p.id === me);

  return (
    <main className="mx-auto min-h-screen max-w-6xl px-4 py-6">
      {room.phase === 'lobby' && (
        <Lobby room={room} me={me} isHost={isHost} myParticipant={myParticipant} />
      )}
      {(room.phase === 'auction' || room.phase === 'paused') && (
        <AuctionView room={room} me={me} isHost={isHost} myParticipant={myParticipant} feed={feed} />
      )}
      {room.phase === 'ended' && (
        <>
          <ResultsView room={room} isHost={isHost} />
          <InterstitialAd trigger={true} />
        </>
      )}
    </main>
  );
}

function Center({ children }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center p-4 text-white/70">
      {children}
    </main>
  );
}
