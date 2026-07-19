import { io } from 'socket.io-client';

const URL = process.env.NEXT_PUBLIC_SOCKET_URL || 'http://localhost:4000';

let socket = null;

/** Singleton Socket.io client shared across pages/client-side navigations. */
export function getSocket() {
  if (!socket) {
    socket = io(URL, {
      transports: ['websocket', 'polling'],
      reconnectionAttempts: Infinity,
      reconnectionDelay: 500,
    });
  }
  return socket;
}

/** Promisified emit-with-ack: resolves the ack payload, rejects on {ok:false}. */
export function request(event, payload = {}) {
  const s = getSocket();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server did not respond — is the backend running?')), 8000);
    s.emit(event, payload, (res) => {
      clearTimeout(timer);
      if (res?.ok) resolve(res);
      else reject(new Error(res?.error || 'Something went wrong'));
    });
  });
}

export const tokenKey = (code) => `ipl:token:${String(code).toUpperCase()}`;
