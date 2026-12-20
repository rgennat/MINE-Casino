import { test, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../engine.js';
import { serializeRooms } from '../persistence.js';
import { ROULETTE_SPIN_MS, ROULETTE_CLOSED_MS } from '../constants.js';

const engines = [];

function setup(initialRooms) {
  const roomEvents = [];
  const io = { to: () => ({ emit: (e, p) => roomEvents.push([e, p]) }), sockets: { sockets: new Map() } };
  const engine = createEngine({ io, saver: { schedule() {} }, initialRooms });
  engines.push(engine);
  let n = 0;
  const connect = () => {
    const handlers = {};
    const socket = { id: `s${n++}`, data: {}, on: (e, fn) => (handlers[e] = fn), join() {}, emit() {} };
    io.sockets.sockets.set(socket.id, socket);
    engine.wire(socket);
    const call = (event, payload) => new Promise((resolve) => handlers[event](payload, resolve));
    return { socket, call };
  };
  const notices = (kind) => roomEvents.filter(([e, p]) => e === 'room:notice' && (!kind || p.kind === kind)).map(([, p]) => p);
  const logs = () => roomEvents.filter(([e]) => e === 'room:log').map(([, p]) => p.text);
  return { engine, connect, notices, logs };
}

async function table(initialRooms) {
  const ctx = setup(initialRooms);
  const lou = ctx.connect();
  const res = await lou.call('room:create', { name: 'Lou' });
  const hank = ctx.connect();
  const h = await hank.call('room:join', { code: res.code, name: 'Hank' });
  const room = ctx.engine.rooms[res.code];
  return { ...ctx, room, lou, hank, hostToken: res.hostToken, me: room.players[h.playerId] };
}

afterEach(() => {
  mock.timers.reset();
  for (const e of engines.splice(0)) for (const room of Object.values(e.rooms)) e.api.clearTimer(room);
});

// --- Streaks ---------------------------------------------------------------

const play = (engine, room, p, ...nets) => {
  for (const net of nets) engine.api.recordResult(room, p, { game: 'Roulette', label: 'test', net, wagered: 25 });
};

test('a win streak is announced to the room from 3 wins on, not before', async () => {
  const { engine, room, me, notices } = await table();
  play(engine, room, me, 25, 50);
  assert.equal(me.streak, 2);
  assert.equal(notices('hot').length, 0);
  play(engine, room, me, 10);
  assert.equal(me.streak, 3);
  assert.equal(notices('hot').length, 1);
  assert.match(notices('hot')[0].text, /Hank .* 3 wins in a row/);
  assert.equal(notices('hot')[0].playerId, me.id);
  play(engine, room, me, 10);
  assert.equal(notices('hot').length, 2, 'every extra win keeps the room posted');
  assert.match(notices('hot')[1].text, /4 wins/);
});

test('a losing streak of 3+ is announced as cold', async () => {
  const { engine, room, me, notices } = await table();
  play(engine, room, me, -25, -25, -25);
  assert.equal(me.streak, -3);
  assert.equal(notices('cold').length, 1);
  assert.match(notices('cold')[0].text, /3 losses in a row/);
  assert.equal(me.stats.worstStreak, -3);
});

test('pushes neither break nor extend a streak; the opposite result resets it', async () => {
  const { engine, room, me, notices, logs } = await table();
  play(engine, room, me, 25, 25, 0, 25);
  assert.equal(me.streak, 3, 'push between wins is ignored');
  assert.equal(notices('hot').length, 1);
  play(engine, room, me, 0);
  assert.equal(me.streak, 3);
  assert.equal(notices('hot').length, 1, 'a push does not re-announce');
  play(engine, room, me, -50);
  assert.equal(me.streak, -1);
  assert.ok(logs().some((t) => /3-win heater cools off/.test(t)));
  assert.equal(me.stats.bestStreak, 3);
});

test('streaks persist with room state and survive a restore', async () => {
  const { engine, room, me } = await table();
  play(engine, room, me, -25, -25, -25, -25);
  const saved = JSON.parse(serializeRooms(engine.rooms)).rooms;
  const restored = setup(saved);
  const p = restored.engine.rooms[room.code].players[me.id];
  assert.equal(p.streak, -4);
  assert.equal(restored.engine.publicRoom(restored.engine.rooms[room.code]).players.find((x) => x.id === me.id).streak, -4);
});

// --- Buy-ins ---------------------------------------------------------------

test('a buy-in between rounds is approved automatically and announced to the room', async () => {
  const { engine, room, hank, me, notices } = await table();
  engine.setMode(room, 'roulette', 'Lou');
  me.chips = 10;
  const res = await hank.call('rebuy:request');
  assert.ok(res.ok, res.error);
  assert.equal(me.chips, 1010);
  assert.equal(me.buyIns, 2);
  assert.equal(me.rebuyRequested, false);
  assert.equal(me.stats.totalRebuys, 1);
  assert.equal(notices('buyin').length, 1);
  assert.match(notices('buyin')[0].text, /Hank buys in/);
});

test('a buy-in requested mid-round is queued and lands when the round settles', async () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  const { engine, room, lou, hank, me, hostToken, notices } = await table();
  engine.setMode(room, 'roulette', 'Lou');
  assert.ok((await lou.call('roulette:bet', { type: 'red', amount: 25 })).ok);
  assert.ok((await lou.call('host:force', { action: 'spin', hostToken })).ok);
  assert.equal(room.roulette.phase, 'closed');
  assert.equal(engine.publicRoom(room).roundInProgress, true);

  me.chips = 10;
  const res = await hank.call('rebuy:request');
  assert.ok(res.ok, res.error);
  assert.equal(me.rebuyRequested, true);
  assert.equal(me.chips, 10, 'no chips until the round ends');
  assert.equal(notices('buyin').length, 0);
  assert.match((await hank.call('rebuy:request')).error, /already queued/);

  mock.timers.tick(ROULETTE_CLOSED_MS);
  assert.equal(room.roulette.phase, 'spinning');
  assert.equal(me.chips, 10, 'still no chips while the wheel spins');
  mock.timers.tick(ROULETTE_SPIN_MS + 250);
  assert.equal(room.roulette.phase, 'results');
  assert.equal(me.chips, 1010);
  assert.equal(me.buyIns, 2);
  assert.equal(me.rebuyRequested, false);
  assert.equal(notices('buyin').length, 1);
});

test('buy-ins are refused while the player has bets on the table', async () => {
  const { engine, room, hank, me } = await table();
  engine.setMode(room, 'roulette', 'Lou');
  me.chips = 40;
  assert.ok((await hank.call('roulette:bet', { type: 'red', amount: 25 })).ok);
  assert.equal(me.chips, 15);
  const res = await hank.call('rebuy:request');
  assert.equal(res.ok, false);
  assert.match(res.error, /bets on the table/);
  assert.equal(me.buyIns, 1);
  assert.equal(me.rebuyRequested, false);

  assert.ok((await hank.call('roulette:clear')).ok);
  me.chips = 15;
  assert.ok((await hank.call('rebuy:request')).ok, 'allowed once the bets are gone');
  assert.equal(me.chips, 1015);
});

test('live craps contract bets also block a buy-in', async () => {
  const { engine, room, hank, me } = await table();
  engine.setMode(room, 'craps', 'Lou');
  me.chips = 30;
  assert.ok((await hank.call('craps:bet', { type: 'pass', amount: 25 })).ok);
  assert.match((await hank.call('rebuy:request')).error, /bets on the table/);
});

test('buy-in eligibility: under the minimum bet and within max rebuys', async () => {
  const { room, hank, me } = await table();
  me.chips = 25;
  assert.match((await hank.call('rebuy:request')).error, /under 25 chips/);
  me.chips = 0;
  me.buyIns = room.settings.maxRebuys + 1;
  assert.match((await hank.call('rebuy:request')).error, /every buy-in/);
});

test('a queued buy-in lands if the Pit Boss switches games mid-round', async () => {
  const { engine, room, lou, hank, me, hostToken } = await table();
  engine.setMode(room, 'roulette', 'Lou');
  assert.ok((await lou.call('roulette:bet', { type: 'red', amount: 25 })).ok);
  assert.ok((await lou.call('host:force', { action: 'spin', hostToken })).ok);
  me.chips = 0;
  assert.ok((await hank.call('rebuy:request')).ok);
  assert.equal(me.rebuyRequested, true);
  assert.ok((await lou.call('host:mode', { mode: 'lobby', hostToken })).ok);
  assert.equal(me.chips, 1000);
  assert.equal(me.rebuyRequested, false);
});

test('a queued buy-in persists and is applied when the room is restored', async () => {
  const { engine, room, lou, hank, me, hostToken } = await table();
  engine.setMode(room, 'roulette', 'Lou');
  assert.ok((await lou.call('roulette:bet', { type: 'red', amount: 25 })).ok);
  assert.ok((await lou.call('host:force', { action: 'spin', hostToken })).ok);
  me.chips = 5;
  assert.ok((await hank.call('rebuy:request')).ok);
  const saved = JSON.parse(serializeRooms(engine.rooms)).rooms;
  assert.equal(saved[room.code].players[me.id].rebuyRequested, true);
  const restored = setup(saved);
  const p = restored.engine.rooms[room.code].players[me.id];
  assert.equal(p.chips, 1005);
  assert.equal(p.rebuyRequested, false);
});
