import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WHEEL_SEQUENCE, numberColor, betWins, betReturn, settleRoulette, isValidBet } from '../games/rouletteRules.js';

test('wheel has all 37 pockets in European order', () => {
  assert.equal(WHEEL_SEQUENCE.length, 37);
  assert.deepEqual([...WHEEL_SEQUENCE].sort((a, b) => a - b), Array.from({ length: 37 }, (_, i) => i));
  assert.deepEqual(WHEEL_SEQUENCE.slice(0, 5), [0, 32, 15, 19, 4]);
});

test('true colors: 0 green, reds and blacks', () => {
  assert.equal(numberColor(0), 'green');
  assert.equal(numberColor(1), 'red');
  assert.equal(numberColor(2), 'black');
  assert.equal(numberColor(19), 'red');
  assert.equal(numberColor(36), 'red');
  assert.equal(numberColor(35), 'black');
});

test('straight up pays 35:1 (stake returned)', () => {
  assert.equal(betReturn('straight', 17, 25, 17), 25 * 36);
  assert.equal(betReturn('straight', 17, 25, 18), 0);
  assert.equal(betReturn('straight', 0, 25, 0), 900);
});

test('dozens and columns pay 2:1', () => {
  assert.equal(betReturn('dozen', 1, 100, 12), 300);
  assert.equal(betReturn('dozen', 2, 100, 13), 300);
  assert.equal(betReturn('dozen', 3, 100, 36), 300);
  assert.equal(betReturn('dozen', 1, 100, 13), 0);
  assert.equal(betReturn('column', 1, 50, 34), 150);
  assert.equal(betReturn('column', 2, 50, 35), 150);
  assert.equal(betReturn('column', 3, 50, 36), 150);
  assert.equal(betReturn('column', 3, 50, 35), 0);
});

test('even-money bets pay 1:1 and all lose on zero', () => {
  for (const t of ['red', 'black', 'even', 'odd', 'low', 'high']) assert.equal(betWins(t, null, 0), false, t);
  assert.equal(betReturn('red', null, 100, 3), 200);
  assert.equal(betReturn('black', null, 100, 3), 0);
  assert.equal(betReturn('even', null, 100, 36), 200);
  assert.equal(betReturn('odd', null, 100, 35), 200);
  assert.equal(betReturn('low', null, 100, 18), 200);
  assert.equal(betReturn('high', null, 100, 19), 200);
  assert.equal(betReturn('high', null, 100, 18), 0);
  assert.equal(betReturn('dozen', 1, 100, 0), 0);
  assert.equal(betReturn('column', 1, 100, 0), 0);
});

test('settleRoulette aggregates per player', () => {
  const bets = [
    { playerId: 'a', type: 'straight', value: 7, amount: 25 },
    { playerId: 'a', type: 'black', value: null, amount: 100 },
    { playerId: 'b', type: 'red', value: null, amount: 50 },
  ];
  const r = settleRoulette(bets, 7);
  assert.equal(r.a.wagered, 125);
  assert.equal(r.a.returned, 900);
  assert.equal(r.a.net, 775);
  assert.equal(r.a.straightHit, true);
  assert.equal(r.b.net, 50);
});

test('bet validation', () => {
  assert.ok(isValidBet('straight', 36));
  assert.ok(!isValidBet('straight', 37));
  assert.ok(isValidBet('dozen', 3));
  assert.ok(!isValidBet('dozen', 4));
  assert.ok(isValidBet('red', null));
  assert.ok(!isValidBet('split', 1));
});
