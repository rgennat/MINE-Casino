import { test, afterEach, mock } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../engine.js';
import { BET_WINDOW_MS, ROULETTE_CLOSED_MS, ROULETTE_SPIN_MS } from '../constants.js';

const engines = [];

function setup() {
  const io = { to: () => ({ emit() {} }), sockets: { sockets: new Map() } };
  const engine = createEngine({ io, saver: { schedule() {} } });
  engines.push(engine);
  let n = 0;
  const connect = () => {
    const handlers = {};
    const socket = { id: `s${n++}`, data: {}, on: (e, fn) => (handlers[e] = fn), join() {}, emit() {} };
    io.sockets.sockets.set(socket.id, socket);
    engine.wire(socket);
    return (event, payload) => new Promise((resolve) => handlers[event](payload, resolve));
  };
  return { engine, connect };
}

afterEach(() => {
  mock.timers.reset();
  for (const e of engines.splice(0)) for (const room of Object.values(e.rooms)) e.api.clearTimer(room);
});

async function rouletteRoom() {
  const { engine, connect } = setup();
  const host = connect();
  const res = await host('room:create', { name: 'Lou' });
  const hank = connect();
  const joined = await hank('room:join', { code: res.code, name: 'Hank' });
  const room = engine.rooms[res.code];
  engine.setMode(room, 'roulette', 'Lou');
  return { engine, room, host, hank, hostId: res.playerId, hankId: joined.playerId, hostToken: res.hostToken };
}

test('betting closes into a 5s locked pause with bets visible before the wheel spins', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { engine, room, host, hank } = await rouletteRoom();
  assert.ok((await host('roulette:bet', { type: 'red', amount: 50 })).ok);
  assert.ok((await hank('roulette:bet', { type: 'straight', value: 17, amount: 25 })).ok);

  mock.timers.tick(BET_WINDOW_MS);
  let pub = engine.publicRoom(room).game;
  assert.equal(pub.phase, 'closed');
  assert.equal(pub.phaseMs, ROULETTE_CLOSED_MS);
  assert.equal(pub.phaseEndsAt - Date.now(), ROULETTE_CLOSED_MS);
  assert.equal(pub.result, null, 'the winning number is not drawn or leaked during the pause');
  assert.equal(pub.bets.length, 2, 'every open bet stays on the table for all players to see');
  assert.equal((await hank('roulette:bet', { type: 'black', amount: 25 })).ok, false, 'no new bets while locked');
  assert.equal((await hank('roulette:clear')).ok, false, 'no pulling bets while locked');

  mock.timers.tick(ROULETTE_CLOSED_MS - 1);
  assert.equal(room.roulette.phase, 'closed');
  mock.timers.tick(1);
  pub = engine.publicRoom(room).game;
  assert.equal(pub.phase, 'spinning');
  assert.equal(typeof pub.result, 'number');
});

test('results expose every player\'s net for the round', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { engine, room, host, hank, hostId, hankId } = await rouletteRoom();
  await host('roulette:bet', { type: 'red', amount: 50 });
  await hank('roulette:bet', { type: 'black', amount: 25 });
  mock.timers.tick(BET_WINDOW_MS);
  mock.timers.tick(ROULETTE_CLOSED_MS);
  mock.timers.tick(ROULETTE_SPIN_MS + 250);
  const pub = engine.publicRoom(room).game;
  assert.equal(pub.phase, 'results');
  const n = pub.result;
  const byId = Object.fromEntries(pub.roundResults.map((r) => [r.playerId, r]));
  assert.deepEqual(Object.keys(byId).sort(), [hostId, hankId].sort());
  assert.equal(byId[hostId].wagered, 50);
  assert.equal(byId[hankId].wagered, 25);
  if (n === 0) {
    assert.equal(byId[hostId].net, -50);
    assert.equal(byId[hankId].net, -25);
  } else {
    assert.equal(byId[hostId].net + byId[hankId].net === 25 || byId[hostId].net + byId[hankId].net === -25, true);
  }
});

test('host forcing the spin still goes through the pause, and a reset during it refunds', async () => {
  mock.timers.enable({ apis: ['setTimeout', 'Date'] });
  const { engine, room, host, hostId, hostToken } = await rouletteRoom();
  const before = room.players[hostId].chips;
  await host('roulette:bet', { type: 'odd', amount: 100 });
  assert.ok((await host('host:force', { action: 'spin', hostToken })).ok);
  assert.equal(room.roulette.phase, 'closed');
  assert.ok((await host('host:reset', { hostToken })).ok);
  assert.equal(room.players[hostId].chips, before, 'locked bets are refunded');
  assert.equal(engine.publicRoom(room).game.phase, 'betting');
});
