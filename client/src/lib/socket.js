import { io } from 'socket.io-client';

// Same origin in production (Express serves the client); Vite proxies /socket.io in dev.
export const socket = io({ autoConnect: true, transports: ['websocket', 'polling'] });

export function emitAck(event, payload) {
  return new Promise((resolve) => {
    socket.timeout(8000).emit(event, payload, (err, res) => {
      if (err) resolve({ ok: false, error: 'The house lost your message. Check your connection and try again.' });
      else resolve(res || { ok: true });
    });
  });
}
