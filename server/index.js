import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Server } from 'socket.io';
import { createEngine } from './engine.js';
import { createSaver, loadRooms } from './persistence.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3001;
const DATA_FILE = process.env.STATE_FILE || path.join(__dirname, '..', 'data', 'state.json');
const CLIENT_DIST = path.join(__dirname, '..', 'client', 'dist');
const isProd = process.env.NODE_ENV === 'production';

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: isProd ? undefined : { origin: true },
  pingInterval: 10_000,
  pingTimeout: 8_000,
});

let engineRef = null;
const saver = createSaver(DATA_FILE, () => engineRef.rooms);
const { rooms, wire, sweep } = (engineRef = createEngine({ io, saver, initialRooms: loadRooms(DATA_FILE) }));

io.on('connection', (socket) => wire(socket));
setInterval(sweep, 10 * 60 * 1000).unref();

app.get('/healthz', (_req, res) => res.json({ ok: true, rooms: Object.keys(rooms).length }));

if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST, { index: false, maxAge: '1h' }));
  app.get('*', (_req, res) => res.sendFile(path.join(CLIENT_DIST, 'index.html')));
} else {
  app.get('*', (_req, res) => res.status(200).send('MINE Casino API is running. Build the client with `npm run build`, or use `npm run dev` for the Vite dev server.'));
}

server.listen(PORT, () => {
  console.log(`MINE Casino listening on :${PORT} (${isProd ? 'production' : 'development'})`);
});

function shutdown() {
  saver.flush().finally(() => process.exit(0));
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
