import fs from 'node:fs';
import path from 'node:path';
import { SAVE_DEBOUNCE_MS } from './constants.js';

const TRANSIENT_KEYS = new Set(['timerHandle', 'sockets']);

export function serializeRooms(rooms) {
  return JSON.stringify({ savedAt: Date.now(), rooms }, (key, value) => (TRANSIENT_KEYS.has(key) ? undefined : value));
}

export function loadRooms(file) {
  try {
    const raw = fs.readFileSync(file, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed.rooms || {};
  } catch {
    return {};
  }
}

/** Debounced async writer: at most one write per SAVE_DEBOUNCE_MS, never blocking the event loop on disk. */
export function createSaver(file, getRooms, delay = SAVE_DEBOUNCE_MS) {
  let pending = null;
  let writing = false;
  let dirtyWhileWriting = false;

  async function flush() {
    pending = null;
    if (writing) {
      dirtyWhileWriting = true;
      return;
    }
    writing = true;
    try {
      await fs.promises.mkdir(path.dirname(file), { recursive: true });
      const tmp = `${file}.tmp`;
      await fs.promises.writeFile(tmp, serializeRooms(getRooms()));
      await fs.promises.rename(tmp, file);
    } catch (err) {
      console.error('[persist] save failed:', err.message);
    } finally {
      writing = false;
      if (dirtyWhileWriting) {
        dirtyWhileWriting = false;
        schedule();
      }
    }
  }

  function schedule() {
    if (pending) return;
    pending = setTimeout(flush, delay);
  }

  return { schedule, flush };
}
