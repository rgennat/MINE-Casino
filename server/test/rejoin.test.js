import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../engine.js';

const engines = [];

function setup() {
  const io = { to: () => ({ emit() {} }), sockets: { sockets: new Map() } };
  const engine = createEngine({ io, saver: { schedule() {} } });
  engines.push(engine);
  let n = 0;
  const connect = () => {
    const handlers = {};
    const socket = { id: `s${n++}`, data: {}, emitted: [], on: (e, fn) => (handlers[e] = fn), join() {}, emit: (e, p) => socket.emitted.push([e, p]) };
    io.sockets.sockets.set(socket.id, socket);
    engine.wire(socket);
    const call = (event, payload) => new Promise((resolve) => handlers[event](payload, resolve));
    const drop = () => {
      handlers.disconnect();
      io.sockets.sockets.delete(socket.id);
    };
    return { socket, call, drop };
  };
  return { engine, connect };
}

async function openRoom(connect, hostName = 'Lou') {
  const host = connect();
  const res = await host.call('room:create', { name: hostName });
  assert.ok(res.ok);
  return { host, res, room: null };
}

afterEach(() => {
  for (const e of engines.splice(0)) for (const room of Object.values(e.rooms)) e.api.clearTimer(room);
});

test('rejoining with an offline player name reclaims the same seat, chips and bets', async () => {
  const { engine, connect } = setup();
  const { res: hostRes } = await openRoom(connect);
  const code = hostRes.code;
  const room = engine.rooms[code];

  const hank = connect();
  const first = await hank.call('room:join', { code, name: 'Hank' });
  assert.ok(first.ok);
  const p = room.players[first.playerId];
  p.chips = 640;
  p.buyIns = 2;
  p.streak = 3;
  p.recentBets = [{ game: 'roulette', label: 'Red', amount: 50, net: 50 }];
  engine.setMode(room, 'roulette', 'Lou');
  assert.ok((await hank.call('roulette:bet', { type: 'straight', value: 17, amount: 100 })).ok);
  const seatIndex = room.playerOrder.indexOf(p.id);

  hank.drop();
  assert.equal(p.online, false);

  const back = connect();
  const again = await back.call('room:join', { code, name: '  hANK ' });
  assert.ok(again.ok);
  assert.equal(again.playerId, first.playerId);
  assert.notEqual(again.sessionId, first.sessionId, 'a fresh session id is issued');
  assert.equal(again.hostToken, null);
  assert.equal(Object.keys(room.players).length, 2, 'no duplicate player record');
  assert.equal(room.playerOrder.indexOf(p.id), seatIndex);
  const me = again.state.players.find((x) => x.id === p.id);
  assert.equal(me.chips, 540);
  assert.equal(me.buyIns, 2);
  assert.equal(me.streak, 3);
  assert.equal(me.recentBets.length, 1);
  assert.equal(me.activeBet, 100, 'live roulette bet survives the reconnect');
  assert.equal(p.online, true);

  // The tab that held the old session can no longer resume it.
  const stale = await connect().call('room:join', { code, sessionId: first.sessionId });
  assert.equal(stale.ok, false);
});

test('joining with the name of an online player is rejected', async () => {
  const { engine, connect } = setup();
  const { res } = await openRoom(connect);
  await connect().call('room:join', { code: res.code, name: 'Hank' });
  const dup = await connect().call('room:join', { code: res.code, name: 'hank' });
  assert.equal(dup.ok, false);
  assert.equal(dup.nameTaken, true);
  assert.match(dup.error, /already in use/);
  assert.equal(Object.keys(engine.rooms[res.code].players).length, 2);
});

test('rejoining does not count against the 10-player cap', async () => {
  const { engine, connect } = setup();
  const { res } = await openRoom(connect);
  const code = res.code;
  const guests = [];
  for (let i = 2; i <= 10; i++) {
    const c = connect();
    assert.ok((await c.call('room:join', { code, name: `Player ${i}` })).ok);
    guests.push(c);
  }
  assert.equal(Object.keys(engine.rooms[code].players).length, 10);
  assert.equal((await connect().call('room:join', { code, name: 'Eleven' })).ok, false, 'an 11th new player is turned away');

  guests[4].drop();
  const back = await connect().call('room:join', { code, name: 'Player 6' });
  assert.ok(back.ok);
  assert.equal(Object.keys(engine.rooms[code].players).length, 10);
});

test('a host who rejoins by name keeps Pit Boss with a fresh host token', async () => {
  const { engine, connect } = setup();
  const { host, res } = await openRoom(connect, 'Lou');
  const room = engine.rooms[res.code];
  await connect().call('room:join', { code: res.code, name: 'Hank' });
  host.drop();

  const back = connect();
  const again = await back.call('room:join', { code: res.code, name: 'lou' });
  assert.ok(again.ok);
  assert.equal(again.playerId, res.playerId);
  assert.equal(room.hostId, res.playerId);
  assert.ok(again.hostToken);
  assert.notEqual(again.hostToken, res.hostToken);
  assert.equal((await back.call('host:noMax', { on: true, hostToken: res.hostToken })).ok, false, 'old token is dead');
  assert.ok((await back.call('host:noMax', { on: true, hostToken: again.hostToken })).ok);
});

test('a player mid-hand in blackjack keeps the hand on reconnect', async () => {
  const { engine, connect } = setup();
  const { host, res } = await openRoom(connect);
  const room = engine.rooms[res.code];
  const hank = connect();
  const first = await hank.call('room:join', { code: res.code, name: 'Hank' });
  engine.setMode(room, 'blackjack', 'Lou');
  assert.ok((await hank.call('bj:bet', { amount: 100 })).ok);
  assert.ok((await host.call('host:force', { action: 'deal', hostToken: res.hostToken })).ok);
  const seatBefore = structuredClone(room.blackjack.seats.find((s) => s.playerId === first.playerId));
  assert.ok(seatBefore);

  hank.drop();
  const again = await connect().call('room:join', { code: res.code, name: 'Hank' });
  assert.ok(again.ok);
  const seatAfter = room.blackjack.seats.find((s) => s.playerId === first.playerId);
  assert.deepEqual(seatAfter, seatBefore);
  assert.equal(again.state.players.find((p) => p.id === first.playerId).activeBet, seatBefore.settled ? 0 : 100);
});

test('live craps bets survive a reconnect', async () => {
  const { engine, connect } = setup();
  const { res } = await openRoom(connect);
  const room = engine.rooms[res.code];
  const hank = connect();
  const first = await hank.call('room:join', { code: res.code, name: 'Hank' });
  engine.setMode(room, 'craps', 'Lou');
  assert.ok((await hank.call('craps:bet', { type: 'field', amount: 50 })).ok);
  hank.drop();
  const again = await connect().call('room:join', { code: res.code, name: 'Hank' });
  assert.equal(again.state.players.find((p) => p.id === first.playerId).activeBet, 50);
});
