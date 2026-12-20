import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handValue, isNatural, canSplitCards, dealerShouldHit, settleHand, settleInsurance, maxInsurance, buildShoe } from '../games/blackjackRules.js';
import * as bj from '../games/blackjack.js';

const c = (r, s = 'S') => ({ r, s });
const cards = (...ranks) => ranks.map((r) => c(r));

test('hand values with soft aces', () => {
  assert.deepEqual(handValue(cards('A', '6')), { total: 17, soft: true });
  assert.deepEqual(handValue(cards('A', '6', '10')), { total: 17, soft: false });
  assert.equal(handValue(cards('A', 'A', '9')).total, 21);
  assert.equal(handValue(cards('K', 'Q', '2')).total, 22);
  assert.ok(isNatural(cards('A', 'K')));
  assert.ok(!isNatural(cards('7', '7', '7')));
});

test('shoe is six full decks', () => {
  const shoe = buildShoe();
  assert.equal(shoe.length, 312);
  assert.equal(shoe.filter((x) => x.r === 'A').length, 24);
});

test('split eligibility: matching rank or any two 10-value cards', () => {
  assert.ok(canSplitCards(cards('8', '8')));
  assert.ok(canSplitCards(cards('K', '10')));
  assert.ok(canSplitCards(cards('A', 'A')));
  assert.ok(!canSplitCards(cards('9', '10')));
  assert.ok(!canSplitCards(cards('8', '8', '2')));
});

test('dealer hits 16 and stands on all 17s including soft 17', () => {
  assert.ok(dealerShouldHit(cards('10', '6')));
  assert.ok(!dealerShouldHit(cards('10', '7')));
  assert.ok(!dealerShouldHit(cards('A', '6')));
  assert.ok(dealerShouldHit(cards('A', '5')));
});

test('hand settlement: blackjack 3:2, win 1:1, push, bust, dealer natural', () => {
  assert.deepEqual(settleHand({ cards: cards('A', 'K'), bet: 100, natural: true }, cards('10', '7')), { outcome: 'blackjack', returned: 250 });
  assert.deepEqual(settleHand({ cards: cards('A', 'K'), bet: 100, natural: true }, cards('A', 'Q')), { outcome: 'push', returned: 100 });
  assert.deepEqual(settleHand({ cards: cards('10', '9'), bet: 100 }, cards('10', '8')), { outcome: 'win', returned: 200 });
  assert.deepEqual(settleHand({ cards: cards('10', '8'), bet: 100 }, cards('10', '8')), { outcome: 'push', returned: 100 });
  assert.deepEqual(settleHand({ cards: cards('10', '8', '5'), bet: 100 }, cards('10', '6', '9')), { outcome: 'bust', returned: 0 });
  assert.deepEqual(settleHand({ cards: cards('10', '2'), bet: 100 }, cards('10', '6', '9')), { outcome: 'win', returned: 200 });
  assert.deepEqual(settleHand({ cards: cards('10', '5', '6'), bet: 100 }, cards('A', 'K')), { outcome: 'lose', returned: 0 });
  // 21 on split aces is not a natural: pays 1:1.
  assert.deepEqual(settleHand({ cards: cards('A', 'K'), bet: 100, natural: false }, cards('10', '8')), { outcome: 'win', returned: 200 });
});

test('insurance pays 2:1 and is capped at half the bet', () => {
  assert.equal(settleInsurance(50, true), 150);
  assert.equal(settleInsurance(50, false), 0);
  assert.equal(maxInsurance(100), 50);
  assert.equal(maxInsurance(25), 12);
});

// Controller-level tests with a stacked shoe and a fake engine that steps timers manually.
function setup(order, chips = 1000) {
  const timers = [];
  const engine = {
    schedule(_room, _ms, fn) {
      timers.length = 0;
      timers.push(fn);
    },
    clearTimer() {
      timers.length = 0;
    },
    hasOnline: () => true,
    log() {},
    pushHistory() {},
    payouts() {},
    roundsEnded: 0,
    roundEnded() {
      engine.roundsEnded += 1;
    },
    celebrations: [],
    celebrate(_r, p) {
      engine.celebrations.push(p);
    },
    validChip: () => null,
    checkWager: (_room, player, cur, add) => (add > player.chips ? 'chips' : cur + add > 250 ? 'cap' : null),
    recordResult(_room, p, r) {
      p.results.push(r);
    },
    broadcast() {},
    tick() {
      const fn = timers.shift();
      assert.ok(fn, 'expected a pending timer');
      fn();
    },
  };
  const room = { players: { a: { id: 'a', name: 'Ava', chips, results: [] } }, playerOrder: ['a'], blackjack: bj.initState() };
  bj.start(engine, room);
  const filler = Array.from({ length: 80 }, () => c('2', 'C'));
  room.blackjack.shoe = [...filler, ...order.map((r) => c(r)).reverse()];
  return { engine, room, player: room.players.a, s: () => room.blackjack };
}

const act = (ctx, action) => bj.handlers['bj:action'](ctx.engine, ctx.room, ctx.player, { action });

test('deal order: player 1st, dealer up, player 2nd, dealer hole', () => {
  const ctx = setup(['9', '5', '7', '10']);
  bj.handlers['bj:bet'](ctx.engine, ctx.room, ctx.player, { amount: 100 });
  ctx.engine.tick();
  const s = ctx.s();
  assert.equal(s.phase, 'dealing');
  assert.deepEqual(s.seats[0].hands[0].cards.map((x) => x.r), ['9', '7']);
  assert.deepEqual(s.dealer.cards.map((x) => x.r), ['5', '10']);
  assert.deepEqual([s.seats[0].hands[0].cards[0].i, s.dealer.cards[0].i, s.seats[0].hands[0].cards[1].i, s.dealer.cards[1].i], [0, 1, 2, 3]);
  const pub = bj.publicState(ctx.room);
  assert.equal(pub.dealer.cards[1].hidden, true);
  assert.equal(pub.dealer.cards[1].r, undefined);
});

test('insurance vs dealer blackjack pays 2:1 and settles immediately', async () => {
  const ctx = setup(['10', 'A', '9', 'K']);
  bj.handlers['bj:bet'](ctx.engine, ctx.room, ctx.player, { amount: 100 });
  ctx.engine.tick();
  ctx.engine.tick();
  assert.equal(ctx.s().phase, 'insurance');
  assert.equal(bj.handlers['bj:insurance'](ctx.engine, ctx.room, ctx.player, { amount: 60 }), 'Insurance is up to half your bet (50).');
  assert.equal(bj.handlers['bj:insurance'](ctx.engine, ctx.room, ctx.player, { amount: 50 }), null);
  await new Promise((r) => setImmediate(r));
  assert.equal(ctx.s().phase, 'results');
  assert.equal(ctx.player.chips, 1000);
  assert.equal(ctx.player.results[0].net, 0);
});

test('insurance lost when dealer has no blackjack, play continues', async () => {
  const ctx = setup(['10', 'A', '9', '7']);
  bj.handlers['bj:bet'](ctx.engine, ctx.room, ctx.player, { amount: 100 });
  ctx.engine.tick();
  ctx.engine.tick();
  bj.handlers['bj:insurance'](ctx.engine, ctx.room, ctx.player, { amount: 50 });
  await new Promise((r) => setImmediate(r));
  assert.equal(ctx.s().phase, 'playing');
  assert.equal(act(ctx, 'stand'), null);
  assert.equal(ctx.s().phase, 'dealer');
  ctx.engine.tick(); // flip hole: A+7 = soft 18, stands
  ctx.engine.tick(); // settle
  assert.equal(ctx.s().phase, 'results');
  assert.equal(ctx.player.chips, 1050);
  assert.equal(ctx.player.results[0].net, 50);
});

test('split 8s, double after split, dealer draws and busts', () => {
  // p:8, d:6, p:8, d:10 | split draws: 3 (hand1), 10 (hand2) | double draws 10 | dealer hits 10
  const ctx = setup(['8', '6', '8', '10', '3', '10', '10', '10']);
  bj.handlers['bj:bet'](ctx.engine, ctx.room, ctx.player, { amount: 100 });
  ctx.engine.tick();
  ctx.engine.tick();
  assert.equal(ctx.s().phase, 'playing');
  assert.equal(act(ctx, 'split'), null);
  const seat = ctx.s().seats[0];
  assert.equal(seat.hands.length, 2);
  assert.deepEqual(seat.hands[0].cards.map((x) => x.r), ['8', '3']);
  assert.deepEqual(seat.hands[1].cards.map((x) => x.r), ['8', '10']);
  assert.equal(act(ctx, 'split'), 'Only a matching pair can be split.');
  assert.equal(act(ctx, 'double'), null);
  assert.equal(ctx.s().turn.handIndex, 1);
  assert.equal(act(ctx, 'stand'), null);
  ctx.engine.tick(); // flip: 16
  ctx.engine.tick(); // dealer hit -> 26
  ctx.engine.tick(); // settle
  assert.equal(handValue(ctx.s().dealer.cards).total, 26);
  assert.equal(ctx.player.chips, 1300);
  assert.equal(ctx.player.results[0].wagered, 300);
});

test('split aces get one card each, auto-stand, 21 pays 1:1', () => {
  const ctx = setup(['A', '9', 'A', '8', 'K', '5']);
  bj.handlers['bj:bet'](ctx.engine, ctx.room, ctx.player, { amount: 100 });
  ctx.engine.tick();
  ctx.engine.tick();
  assert.equal(act(ctx, 'split'), null);
  assert.equal(ctx.s().phase, 'dealer');
  ctx.engine.tick(); // flip 17 -> stand
  ctx.engine.tick(); // settle
  const hands = ctx.s().seats[0].hands;
  assert.equal(hands[0].outcome, 'win');
  assert.equal(hands[0].returned, 200);
  assert.equal(hands[1].outcome, 'lose');
  assert.equal(ctx.player.chips, 1000);
});

test('player natural pays 3:2 and celebrates', () => {
  const ctx = setup(['A', '9', 'K', '8']);
  bj.handlers['bj:bet'](ctx.engine, ctx.room, ctx.player, { amount: 100 });
  ctx.engine.tick();
  ctx.engine.tick();
  assert.equal(ctx.s().phase, 'dealer');
  ctx.engine.tick();
  ctx.engine.tick();
  assert.equal(ctx.player.chips, 1150);
  assert.equal(ctx.engine.celebrations[0].kind, 'blackjack');
});

test('round cap: initial bet above 250 rejected', () => {
  const ctx = setup([]);
  assert.equal(bj.handlers['bj:bet'](ctx.engine, ctx.room, ctx.player, { amount: 250 }), null);
  assert.equal(bj.handlers['bj:bet'](ctx.engine, ctx.room, ctx.player, { amount: 25 }), 'cap');
});
