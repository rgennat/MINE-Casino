import {
  BET_WINDOW_MS,
  ACTION_TIMER_MS,
  INSURANCE_MS,
  BJ_DEAL_STAGGER_MS,
  BJ_REVEAL_PAUSE_MS,
  BJ_DEALER_HIT_MS,
  BJ_RESULTS_MS,
} from '../constants.js';
import {
  buildShoe,
  handValue,
  isNatural,
  canSplitCards,
  dealerShouldHit,
  settleHand,
  settleInsurance,
  maxInsurance,
  cardValue,
} from './blackjackRules.js';
import { quip } from '../quips.js';

const RESHUFFLE_AT = 60;

export function initState() {
  return {
    phase: 'idle',
    phaseEndsAt: null,
    turnEndsAt: null,
    shoe: buildShoe(),
    bets: {},
    seats: [],
    dealer: { cards: [], holeHidden: true },
    turn: null,
    roundId: 0,
    dealCount: 0,
  };
}

function st(room) {
  return (room.blackjack ||= initState());
}

export function activeBet(room, playerId) {
  const s = st(room);
  if (s.phase === 'betting') return s.bets[playerId] || 0;
  const seat = s.seats.find((x) => x.playerId === playerId);
  return seat && !seat.settled ? seat.wagered : 0;
}

function draw(s) {
  if (s.shoe.length === 0) s.shoe = buildShoe();
  const c = s.shoe.pop();
  return { r: c.r, s: c.s, i: s.dealCount++ };
}

/** Cards are out and the hand is not yet settled. */
export function inRound(room) {
  return !['idle', 'betting', 'results'].includes(st(room).phase);
}

export function start(engine, room) {
  const s = st(room);
  s.bets = {};
  s.seats = [];
  s.dealer = { cards: [], holeHidden: true };
  s.turn = null;
  s.turnEndsAt = null;
  if (!engine.hasOnline(room)) {
    s.phase = 'idle';
    s.phaseEndsAt = null;
    engine.clearTimer(room);
    return;
  }
  s.phase = 'betting';
  s.phaseEndsAt = Date.now() + BET_WINDOW_MS;
  engine.schedule(room, BET_WINDOW_MS, () => closeBets(engine, room));
}

function closeBets(engine, room) {
  const s = st(room);
  if (s.phase !== 'betting') return;
  const order = room.playerOrder.filter((pid) => s.bets[pid] > 0 && room.players[pid]);
  if (order.length === 0) {
    start(engine, room);
    engine.broadcast(room);
    return;
  }
  if (s.shoe.length < RESHUFFLE_AT) {
    s.shoe = buildShoe();
    engine.log(room, 'A fresh six-deck shoe hits the felt. Shuffle up and deal!', 'dealer');
  }
  s.dealCount = 0;
  s.roundId += 1;
  s.seats = order.map((pid) => ({
    playerId: pid,
    hands: [{ cards: [], bet: s.bets[pid], doubled: false, done: false, natural: false, splitAces: false, outcome: null, returned: 0 }],
    wagered: s.bets[pid],
    originalBet: s.bets[pid],
    insurance: 0,
    insuranceDecided: false,
    insuranceReturned: 0,
    settled: false,
  }));
  s.bets = {};
  s.dealer = { cards: [], holeHidden: true };
  for (const seat of s.seats) seat.hands[0].cards.push(draw(s));
  s.dealer.cards.push(draw(s));
  for (const seat of s.seats) seat.hands[0].cards.push(draw(s));
  s.dealer.cards.push(draw(s));
  for (const seat of s.seats) seat.hands[0].natural = isNatural(seat.hands[0].cards);

  s.phase = 'dealing';
  s.phaseEndsAt = null;
  const dealMs = s.dealCount * BJ_DEAL_STAGGER_MS + 600;
  engine.schedule(room, dealMs, () => afterDeal(engine, room));
  engine.broadcast(room);
}

function afterDeal(engine, room) {
  const s = st(room);
  if (s.phase !== 'dealing') return;
  const up = s.dealer.cards[0];
  if (up.r === 'A') {
    s.phase = 'insurance';
    s.phaseEndsAt = Date.now() + INSURANCE_MS;
    for (const seat of s.seats) {
      const p = room.players[seat.playerId];
      if (!p || p.chips <= 0 || maxInsurance(seat.originalBet) <= 0) seat.insuranceDecided = true;
    }
    engine.log(room, quip('bjAce'), 'dealer');
    if (s.seats.every((x) => x.insuranceDecided)) return resolveInsurance(engine, room);
    engine.schedule(room, INSURANCE_MS, () => resolveInsurance(engine, room));
    engine.broadcast(room);
    return;
  }
  if (cardValue(up) === 10 && isNatural(s.dealer.cards)) {
    s.dealer.holeHidden = false;
    engine.log(room, `Dealer peeks under the ten… ${quip('bjDealerBj')}`, 'dealer');
    return settle(engine, room);
  }
  startTurns(engine, room);
}

function resolveInsurance(engine, room) {
  const s = st(room);
  if (s.phase !== 'insurance') return;
  const dealerBj = isNatural(s.dealer.cards);
  for (const seat of s.seats) {
    seat.insuranceDecided = true;
    seat.insuranceReturned = settleInsurance(seat.insurance, dealerBj);
  }
  s.phaseEndsAt = null;
  if (dealerBj) {
    s.dealer.holeHidden = false;
    const insured = s.seats.filter((x) => x.insurance > 0).map((x) => room.players[x.playerId]?.name).filter(Boolean);
    engine.log(room, `${quip('bjDealerBj')}${insured.length ? ` Insurance pays 2:1 to ${insured.join(', ')}.` : ''}`, 'dealer');
    return settle(engine, room);
  }
  engine.log(room, quip('bjNoBj'), 'dealer');
  startTurns(engine, room);
}

function startTurns(engine, room) {
  const s = st(room);
  s.phase = 'playing';
  s.phaseEndsAt = null;
  for (const seat of s.seats) {
    const h = seat.hands[0];
    if (h.natural) {
      h.done = true;
      const p = room.players[seat.playerId];
      if (p) engine.log(room, `${quip('bjPlayerBj')} (${p.name})`, 'win');
    }
  }
  advance(engine, room, 0, 0);
}

function advance(engine, room, fromSeat, fromHand) {
  const s = st(room);
  for (let si = fromSeat; si < s.seats.length; si++) {
    const hands = s.seats[si].hands;
    for (let hi = si === fromSeat ? fromHand : 0; hi < hands.length; hi++) {
      if (!hands[hi].done) return setTurn(engine, room, si, hi);
    }
  }
  dealerPlay(engine, room);
}

function setTurn(engine, room, seatIndex, handIndex) {
  const s = st(room);
  s.turn = { seatIndex, handIndex, playerId: s.seats[seatIndex].playerId };
  s.turnEndsAt = Date.now() + ACTION_TIMER_MS;
  engine.schedule(room, ACTION_TIMER_MS, () => {
    const p = room.players[s.turn?.playerId];
    if (p) engine.log(room, `${p.name} dozed off — the dealer taps the felt and auto-stands.`, 'pit');
    standCurrent(engine, room);
  });
  engine.broadcast(room);
}

function standCurrent(engine, room) {
  const s = st(room);
  if (s.phase !== 'playing' || !s.turn) return;
  const { seatIndex, handIndex } = s.turn;
  s.seats[seatIndex].hands[handIndex].done = true;
  advance(engine, room, seatIndex, handIndex + 1);
}

function dealerPlay(engine, room) {
  const s = st(room);
  s.phase = 'dealer';
  s.turn = null;
  s.turnEndsAt = null;
  engine.schedule(room, BJ_REVEAL_PAUSE_MS, () => {
    s.dealer.holeHidden = false;
    const live = s.seats.some((seat) => seat.hands.some((h) => handValue(h.cards).total <= 21 && !h.natural));
    const { total } = handValue(s.dealer.cards);
    engine.log(room, `Dealer flips the hole card… ${total}.`, 'dealer');
    engine.broadcast(room);
    if (!live) {
      engine.schedule(room, BJ_DEALER_HIT_MS, () => settle(engine, room));
      return;
    }
    const step = () => {
      if (dealerShouldHit(s.dealer.cards)) {
        engine.schedule(room, BJ_DEALER_HIT_MS, () => {
          s.dealer.cards.push(draw(s));
          engine.broadcast(room);
          step();
        });
      } else {
        engine.schedule(room, BJ_DEALER_HIT_MS, () => settle(engine, room));
      }
    };
    step();
  });
  engine.broadcast(room);
}

function settle(engine, room) {
  const s = st(room);
  s.dealer.holeHidden = false;
  s.turn = null;
  s.turnEndsAt = null;
  const dealerTotal = handValue(s.dealer.cards).total;
  if (dealerTotal > 21) engine.log(room, quip('bjBust'), 'dealer');
  const payouts = [];
  const winners = [];
  for (const seat of s.seats) {
    const p = room.players[seat.playerId];
    let returned = seat.insuranceReturned;
    const labels = [];
    for (const h of seat.hands) {
      const r = settleHand(h, s.dealer.cards);
      h.outcome = r.outcome;
      h.returned = r.returned;
      h.done = true;
      returned += r.returned;
      labels.push(`${h.splitAces || seat.hands.length > 1 ? 'Split ' : ''}${h.doubled ? 'Double ' : ''}${h.bet} → ${r.outcome}`);
      if (r.outcome === 'blackjack' && p) engine.celebrate(room, { kind: 'blackjack', playerId: p.id, text: `${p.name} hits Blackjack!` });
    }
    if (seat.insurance) labels.push(`Insurance ${seat.insurance}`);
    seat.settled = true;
    if (!p) continue;
    p.chips += returned;
    const net = returned - seat.wagered;
    engine.recordResult(room, p, { game: 'Blackjack', label: labels.join(', '), net, wagered: seat.wagered });
    payouts.push({ playerId: p.id, delta: net });
    if (net > 0) winners.push(`${p.name} +${net}`);
  }
  const dealerText = isNatural(s.dealer.cards) ? 'Blackjack' : dealerTotal > 21 ? `bust (${dealerTotal})` : `${dealerTotal}`;
  engine.log(room, `Dealer shows ${dealerText}.${winners.length ? ` Paid: ${winners.join(', ')}.` : ' House takes the round.'}`, 'dealer');
  engine.pushHistory(room, { game: 'Blackjack', text: `Dealer ${dealerText}`, winners });
  engine.payouts(room, payouts);
  s.phase = 'results';
  s.phaseEndsAt = Date.now() + BJ_RESULTS_MS;
  engine.roundEnded(room);
  engine.schedule(room, BJ_RESULTS_MS, () => {
    start(engine, room);
    engine.broadcast(room);
  });
  engine.broadcast(room);
}

export function stop(engine, room) {
  const s = st(room);
  if (s.phase === 'betting') {
    for (const [pid, amt] of Object.entries(s.bets)) if (room.players[pid]) room.players[pid].chips += amt;
  } else if (s.phase !== 'idle' && s.phase !== 'results') {
    for (const seat of s.seats) if (!seat.settled && room.players[seat.playerId]) room.players[seat.playerId].chips += seat.wagered;
  }
  const shoe = s.shoe;
  const roundId = s.roundId;
  room.blackjack = { ...initState(), shoe, roundId };
}

function currentHand(s, player) {
  if (s.phase !== 'playing' || !s.turn || s.turn.playerId !== player.id) return null;
  const seat = s.seats[s.turn.seatIndex];
  return { seat, hand: seat.hands[s.turn.handIndex] };
}

export const handlers = {
  'bj:bet'(engine, room, player, { amount }) {
    const s = st(room);
    if (s.phase !== 'betting') return 'Betting is closed for this hand.';
    const err = engine.validChip(room, amount) || engine.checkWager(room, player, s.bets[player.id] || 0, amount);
    if (err) return err;
    player.chips -= amount;
    s.bets[player.id] = (s.bets[player.id] || 0) + amount;
    return null;
  },
  'bj:clear'(engine, room, player) {
    const s = st(room);
    if (s.phase !== 'betting') return 'Cards are already out.';
    player.chips += s.bets[player.id] || 0;
    delete s.bets[player.id];
    return null;
  },
  'bj:insurance'(engine, room, player, { amount }) {
    const s = st(room);
    if (s.phase !== 'insurance') return 'Insurance is not on offer right now.';
    const seat = s.seats.find((x) => x.playerId === player.id);
    if (!seat) return 'You are not in this hand.';
    if (seat.insuranceDecided) return 'You already decided on insurance.';
    const amt = Math.floor(Number(amount) || 0);
    if (amt < 0 || amt > maxInsurance(seat.originalBet)) return `Insurance is up to half your bet (${maxInsurance(seat.originalBet)}).`;
    if (amt > player.chips) return 'Not enough chips for that insurance.';
    player.chips -= amt;
    seat.insurance = amt;
    seat.wagered += amt;
    seat.insuranceDecided = true;
    if (amt > 0) engine.log(room, `${player.name} buys ${amt} in insurance. Cautious!`, 'pit');
    if (s.seats.every((x) => x.insuranceDecided)) {
      engine.clearTimer(room);
      setImmediate(() => resolveInsurance(engine, room));
    }
    return null;
  },
  'bj:action'(engine, room, player, { action }) {
    const s = st(room);
    const cur = currentHand(s, player);
    if (!cur) return 'Hold your horses — it is not your turn.';
    const { seat, hand } = cur;
    const { seatIndex, handIndex } = s.turn;
    switch (action) {
      case 'hit': {
        hand.cards.push(draw(s));
        const { total } = handValue(hand.cards);
        if (total > 21) {
          hand.done = true;
          engine.log(room, `${player.name} busts with ${total}. Ouch.`, 'dealer');
          advance(engine, room, seatIndex, handIndex + 1);
        } else if (total === 21) {
          hand.done = true;
          advance(engine, room, seatIndex, handIndex + 1);
        } else {
          setTurn(engine, room, seatIndex, handIndex);
        }
        return null;
      }
      case 'stand':
        standCurrent(engine, room);
        return null;
      case 'double': {
        if (hand.cards.length !== 2 || hand.splitAces) return 'Double Down needs a fresh two-card hand.';
        // Like a split, a double only matches a bet that already passed the round cap.
        if (player.chips < hand.bet) return 'Not enough chips to double.';
        player.chips -= hand.bet;
        seat.wagered += hand.bet;
        hand.bet *= 2;
        hand.doubled = true;
        hand.cards.push(draw(s));
        hand.done = true;
        const { total } = handValue(hand.cards);
        engine.log(room, `${player.name} doubles down… and draws to ${total}${total > 21 ? '. Bust!' : '.'}`, 'dealer');
        advance(engine, room, seatIndex, handIndex + 1);
        return null;
      }
      case 'split': {
        if (seat.hands.length !== 1 || !canSplitCards(hand.cards)) return 'Only a matching pair can be split.';
        if (player.chips < hand.bet) return 'Not enough chips to match your bet for a split.';
        player.chips -= hand.bet;
        seat.wagered += hand.bet;
        const aces = hand.cards[0].r === 'A';
        const [c1, c2] = hand.cards;
        const mk = (c) => ({ cards: [c, draw(s)], bet: hand.bet, doubled: false, done: false, natural: false, splitAces: aces, outcome: null, returned: 0 });
        seat.hands = [mk(c1), mk(c2)];
        for (const h of seat.hands) if (aces || handValue(h.cards).total === 21) h.done = true;
        engine.log(room, aces ? `${player.name} splits Aces — one card each, fingers crossed.` : `${player.name} splits the pair. Double the trouble!`, 'dealer');
        advance(engine, room, seatIndex, 0);
        return null;
      }
      default:
        return 'Unknown action.';
    }
  },
};

export function force(engine, room, action) {
  const s = st(room);
  if ((action === 'closeBets' || action === 'deal') && s.phase === 'betting') {
    if (!Object.values(s.bets).some((v) => v > 0)) return 'Nobody has a bet down yet.';
    engine.clearTimer(room);
    closeBets(engine, room);
    return null;
  }
  if (action === 'nextTurn') {
    if (s.phase === 'insurance') {
      engine.clearTimer(room);
      resolveInsurance(engine, room);
      return null;
    }
    if (s.phase === 'dealing') {
      engine.clearTimer(room);
      afterDeal(engine, room);
      return null;
    }
    if (s.phase === 'playing' && s.turn) {
      engine.clearTimer(room);
      const p = room.players[s.turn.playerId];
      engine.log(room, `Pit Boss waves ${p ? p.name : 'the seat'} along — standing.`, 'pit');
      standCurrent(engine, room);
      return null;
    }
  }
  return 'Nothing to force at this moment.';
}

export function publicState(room) {
  const s = st(room);
  const hideHole = s.dealer.holeHidden && s.dealer.cards.length >= 2;
  const dealerCards = s.dealer.cards.map((c, idx) => (idx === 1 && hideHole ? { hidden: true, i: c.i } : c));
  const visible = hideHole ? [s.dealer.cards[0]] : s.dealer.cards;
  return {
    phase: s.phase,
    phaseEndsAt: s.phaseEndsAt,
    phaseMs: s.phase === 'insurance' ? INSURANCE_MS : s.phase === 'results' ? BJ_RESULTS_MS : BET_WINDOW_MS,
    turnEndsAt: s.turnEndsAt,
    turnMs: ACTION_TIMER_MS,
    roundId: s.roundId,
    bets: s.bets,
    turn: s.turn,
    dealer: { cards: dealerCards, total: visible.length ? handValue(visible).total : 0, holeHidden: hideHole },
    seats: s.seats.map((seat) => ({
      playerId: seat.playerId,
      wagered: seat.wagered,
      originalBet: seat.originalBet,
      insurance: seat.insurance,
      insuranceDecided: seat.insuranceDecided,
      hands: seat.hands.map((h) => ({ ...h, total: handValue(h.cards).total, soft: handValue(h.cards).soft, canSplit: canSplitCards(h.cards) })),
    })),
    shoeCount: s.shoe.length,
  };
}
