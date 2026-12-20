import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveRoll, validateNewBet, placeWinnings, isRemovable } from '../games/crapsRules.js';

const bet = (type, amount = 100, extra = {}) => ({ id: Math.random(), playerId: 'p', type, amount, number: null, ...extra });
const one = (point, b, dice) => {
  const r = resolveRoll(point, [b], dice);
  return { ...r, res: r.results[0], kept: r.bets[0] };
};

test('pass line: come-out 7/11 win, 2/3/12 lose, point set', () => {
  assert.equal(one(null, bet('pass'), [3, 4]).res.returned, 200);
  assert.equal(one(null, bet('pass'), [5, 6]).res.returned, 200);
  for (const d of [[1, 1], [1, 2], [6, 6]]) assert.equal(one(null, bet('pass'), d).res.outcome, 'lose');
  const set = one(null, bet('pass'), [2, 4]);
  assert.equal(set.point, 6);
  assert.equal(set.results.length, 0);
  assert.equal(set.kept.type, 'pass');
});

test('pass line: point made wins 1:1, seven-out loses', () => {
  const made = one(6, bet('pass'), [4, 2]);
  assert.equal(made.res.outcome, 'win');
  assert.equal(made.res.returned, 200);
  assert.equal(made.pointMade, true);
  assert.equal(made.point, null);
  const out = one(6, bet('pass'), [3, 4]);
  assert.equal(out.res.outcome, 'lose');
  assert.equal(out.sevenOut, true);
  const noAction = one(6, bet('pass'), [4, 4]);
  assert.equal(noAction.results.length, 0);
  assert.equal(noAction.point, 6);
});

test("don't pass: bar 12 pushes, 2/3 win, 7/11 lose; 7 beats the point", () => {
  assert.equal(one(null, bet('dontPass'), [6, 6]).res.outcome, 'push');
  assert.equal(one(null, bet('dontPass'), [6, 6]).res.returned, 100);
  assert.equal(one(null, bet('dontPass'), [1, 2]).res.returned, 200);
  assert.equal(one(null, bet('dontPass'), [5, 6]).res.outcome, 'lose');
  assert.equal(one(8, bet('dontPass'), [3, 4]).res.returned, 200);
  assert.equal(one(8, bet('dontPass'), [4, 4]).res.outcome, 'lose');
});

test('come bet: 7/11 win, 2/3/12 lose, other numbers move to that point', () => {
  assert.equal(one(5, bet('come'), [3, 4]).res.returned, 200);
  assert.equal(one(5, bet('come'), [6, 5]).res.returned, 200);
  assert.equal(one(5, bet('come'), [1, 1]).res.outcome, 'lose');
  const moved = one(5, bet('come'), [4, 5]);
  assert.equal(moved.res.outcome, 'move');
  assert.equal(moved.kept.number, 9);
  const hit = one(5, bet('come', 100, { number: 9 }), [4, 5]);
  assert.equal(hit.res.outcome, 'win');
  assert.equal(hit.res.returned, 200);
  const sevenOut = one(5, bet('come', 100, { number: 9 }), [3, 4]);
  assert.equal(sevenOut.res.outcome, 'lose');
});

test('come point moved on the roll that makes the line point stays up', () => {
  const r = resolveRoll(5, [bet('come')], [2, 3]);
  assert.equal(r.pointMade, true);
  assert.equal(r.bets[0].number, 5);
});

test("don't come: moves on numbers, 7 wins after move", () => {
  const moved = one(6, bet('dontCome'), [2, 2]);
  assert.equal(moved.kept.number, 4);
  assert.equal(one(6, bet('dontCome', 100, { number: 4 }), [3, 4]).res.returned, 200);
  assert.equal(one(6, bet('dontCome', 100, { number: 4 }), [1, 3]).res.outcome, 'lose');
  assert.equal(one(6, bet('dontCome'), [6, 6]).res.outcome, 'push');
});

test('place bets pay 9:5, 7:5, 7:6 and stay up; lose on 7; off on come-out', () => {
  assert.equal(placeWinnings(4, 25), 45);
  assert.equal(placeWinnings(10, 50), 90);
  assert.equal(placeWinnings(5, 25), 35);
  assert.equal(placeWinnings(9, 100), 140);
  assert.equal(placeWinnings(6, 60), 70);
  assert.equal(placeWinnings(8, 25), 29);
  const win = one(5, bet('place', 25, { number: 6 }), [3, 3]);
  assert.equal(win.res.outcome, 'win');
  assert.equal(win.res.returned, 29);
  assert.equal(win.kept.amount, 25);
  assert.equal(one(5, bet('place', 25, { number: 6 }), [3, 4]).res.outcome, 'lose');
  const comeOut = one(null, bet('place', 25, { number: 6 }), [3, 4]);
  assert.equal(comeOut.results.length, 0);
  assert.equal(comeOut.kept.number, 6);
});

test('field: 2 pays 2:1, 12 pays 3:1, 3/4/9/10/11 even money, 5-8 lose', () => {
  assert.equal(one(null, bet('field'), [1, 1]).res.returned, 300);
  assert.equal(one(null, bet('field'), [6, 6]).res.returned, 400);
  for (const d of [[1, 2], [2, 2], [4, 5], [5, 5], [5, 6]]) assert.equal(one(4, bet('field'), d).res.returned, 200, d.join('+'));
  for (const d of [[1, 4], [3, 3], [3, 4], [4, 4]]) assert.equal(one(4, bet('field'), d).res.outcome, 'lose', d.join('+'));
  assert.equal(one(4, bet('field'), [1, 2]).bets.length, 0);
});

test('any 7 pays 4:1 and is one-roll', () => {
  assert.equal(one(null, bet('any7'), [2, 5]).res.returned, 500);
  assert.equal(one(null, bet('any7'), [2, 6]).res.outcome, 'lose');
});

test('hardways: hard 6/8 pay 9:1, hard 4/10 pay 7:1, lose easy way or 7', () => {
  const h8 = one(5, bet('hard', 25, { number: 8 }), [4, 4]);
  assert.equal(h8.res.returned, 225);
  assert.equal(h8.kept.amount, 25);
  assert.equal(one(5, bet('hard', 25, { number: 4 }), [2, 2]).res.returned, 175);
  assert.equal(one(5, bet('hard', 25, { number: 10 }), [5, 5]).res.returned, 175);
  assert.equal(one(5, bet('hard', 25, { number: 6 }), [3, 3]).res.returned, 225);
  assert.equal(one(5, bet('hard', 25, { number: 8 }), [5, 3]).res.outcome, 'lose');
  assert.equal(one(5, bet('hard', 25, { number: 8 }), [3, 4]).res.outcome, 'lose');
  assert.equal(one(5, bet('hard', 25, { number: 8 }), [2, 2]).results.length, 0);
});

test('bet placement rules follow the puck', () => {
  assert.equal(validateNewBet('pass', null, null), null);
  assert.ok(validateNewBet('pass', null, 6));
  assert.ok(validateNewBet('come', null, null));
  assert.equal(validateNewBet('come', null, 6), null);
  assert.ok(validateNewBet('place', 7, 6));
  assert.ok(validateNewBet('hard', 5, 6));
  assert.ok(!isRemovable({ type: 'pass' }, 6));
  assert.ok(isRemovable({ type: 'place', number: 6 }, 6));
});
