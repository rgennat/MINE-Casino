import { randomInt } from '../rng.js';
import { BET_WINDOW_MS, ROULETTE_CLOSED_MS, ROULETTE_SPIN_MS, ROULETTE_RESULTS_MS } from '../constants.js';
import { isValidBet, settleRoulette, numberColor, betLabel } from './rouletteRules.js';
import { quip } from '../quips.js';

export function initState() {
  return { phase: 'idle', phaseEndsAt: null, bets: [], lastBets: {}, spinId: 0, result: null, history: [], roundResults: [] };
}

function st(room) {
  return (room.roulette ||= initState());
}

function playerTotal(s, playerId) {
  return s.bets.filter((b) => b.playerId === playerId).reduce((a, b) => a + b.amount, 0);
}

export function activeBet(room, playerId) {
  return playerTotal(st(room), playerId);
}

/** Bets are closed and the result is not yet settled. */
export function inRound(room) {
  return !['idle', 'betting', 'results'].includes(st(room).phase);
}

export function start(engine, room) {
  const s = st(room);
  s.bets = [];
  s.result = null;
  if (!engine.hasOnline(room)) {
    s.phase = 'idle';
    s.phaseEndsAt = null;
    engine.clearTimer(room);
    return;
  }
  s.phase = 'betting';
  s.phaseEndsAt = Date.now() + BET_WINDOW_MS;
  engine.schedule(room, BET_WINDOW_MS, () => closeBets(engine, room, false));
}

function closeBets(engine, room, force) {
  const s = st(room);
  if (s.phase !== 'betting') return;
  if (s.bets.length === 0 && !force) {
    start(engine, room);
    engine.broadcast(room);
    return;
  }
  // Bets stay locked and visible to the whole table for a beat before the ball drops.
  s.phase = 'closed';
  s.phaseEndsAt = Date.now() + ROULETTE_CLOSED_MS;
  engine.log(room, quip('rouletteClose'), 'dealer');
  engine.schedule(room, ROULETTE_CLOSED_MS, () => spin(engine, room));
  engine.broadcast(room);
}

function spin(engine, room) {
  const s = st(room);
  if (s.phase !== 'closed') return;
  s.result = randomInt(0, 37);
  s.spinId += 1;
  s.phase = 'spinning';
  s.phaseEndsAt = Date.now() + ROULETTE_SPIN_MS;
  engine.schedule(room, ROULETTE_SPIN_MS + 250, () => settle(engine, room));
  engine.broadcast(room);
}

function settle(engine, room) {
  const s = st(room);
  const n = s.result;
  const color = numberColor(n);
  const byPlayer = settleRoulette(s.bets, n);
  const payouts = [];
  const winners = [];
  for (const [pid, r] of Object.entries(byPlayer)) {
    const p = room.players[pid];
    if (!p) continue;
    p.chips += r.returned;
    engine.recordResult(room, p, { game: 'Roulette', label: r.labels.join(', '), net: r.net, wagered: r.wagered });
    payouts.push({ playerId: pid, delta: r.net });
    if (r.net > 0) winners.push(`${p.name} +${r.net}`);
    if (r.straightHit) {
      engine.celebrate(room, { kind: 'roulette35', playerId: pid, text: `${p.name} hit ${n} straight up!` });
      engine.log(room, `${quip('rouletteStraight')} ${p.name} nails ${n}.`, 'win');
    }
  }
  s.lastBets = { ...s.lastBets };
  for (const pid of Object.keys(byPlayer)) {
    s.lastBets[pid] = s.bets.filter((b) => b.playerId === pid).map(({ type, value, amount }) => ({ type, value, amount }));
  }
  s.roundResults = room.playerOrder
    .filter((pid) => byPlayer[pid] && room.players[pid])
    .map((pid) => ({ playerId: pid, wagered: byPlayer[pid].wagered, net: byPlayer[pid].net }));
  s.history = [n, ...s.history].slice(0, 14);
  const colorName = color === 'green' ? 'Green' : color === 'red' ? 'Red' : 'Black';
  engine.log(room, `The ball drops on ${n} ${colorName}.${winners.length ? ` Winners: ${winners.join(', ')}.` : ' The house sweeps the felt.'}`, 'dealer');
  engine.pushHistory(room, { game: 'Roulette', text: `${n} ${colorName}`, color, winners });
  engine.payouts(room, payouts);
  s.bets = [];
  s.phase = 'results';
  s.phaseEndsAt = Date.now() + ROULETTE_RESULTS_MS;
  engine.roundEnded(room);
  engine.schedule(room, ROULETTE_RESULTS_MS, () => {
    start(engine, room);
    engine.broadcast(room);
  });
  engine.broadcast(room);
}

/** Refund every unsettled bet and go idle. */
export function stop(engine, room) {
  const s = st(room);
  if (s.phase === 'betting' || s.phase === 'closed' || s.phase === 'spinning') {
    for (const b of s.bets) if (room.players[b.playerId]) room.players[b.playerId].chips += b.amount;
  }
  s.bets = [];
  s.phase = 'idle';
  s.phaseEndsAt = null;
  s.result = null;
}

function addBets(engine, room, player, list) {
  const s = st(room);
  const add = list.reduce((a, b) => a + b.amount, 0);
  const err = engine.checkWager(room, player, playerTotal(s, player.id), add);
  if (err) return err;
  for (const b of list) {
    const existing = s.bets.find((x) => x.playerId === player.id && x.type === b.type && (x.value ?? null) === (b.value ?? null));
    if (existing) existing.amount += b.amount;
    else s.bets.push({ playerId: player.id, type: b.type, value: b.value ?? null, amount: b.amount });
  }
  player.chips -= add;
  return null;
}

export const handlers = {
  'roulette:bet'(engine, room, player, { type, value, amount }) {
    const s = st(room);
    if (s.phase !== 'betting') return 'Bets are closed — wait for the next spin.';
    const v = type === 'straight' || type === 'dozen' || type === 'column' ? Number(value) : null;
    if (!isValidBet(type, v)) return 'That spot is not on this layout.';
    const err = engine.validChip(room, amount);
    if (err) return err;
    return addBets(engine, room, player, [{ type, value: v, amount }]);
  },
  'roulette:clear'(engine, room, player) {
    const s = st(room);
    if (s.phase !== 'betting') return 'Too late — the ball is rolling.';
    const mine = s.bets.filter((b) => b.playerId === player.id);
    player.chips += mine.reduce((a, b) => a + b.amount, 0);
    s.bets = s.bets.filter((b) => b.playerId !== player.id);
    return null;
  },
  'roulette:double'(engine, room, player) {
    const s = st(room);
    if (s.phase !== 'betting') return 'Bets are closed.';
    const mine = s.bets.filter((b) => b.playerId === player.id);
    if (!mine.length) return 'Nothing on the felt to double yet.';
    return addBets(engine, room, player, mine.map((b) => ({ ...b })));
  },
  'roulette:repeat'(engine, room, player) {
    const s = st(room);
    if (s.phase !== 'betting') return 'Bets are closed.';
    const last = s.lastBets[player.id];
    if (!last || !last.length) return 'No previous bet to repeat.';
    return addBets(engine, room, player, last);
  },
};

export function force(engine, room, action) {
  const s = st(room);
  if (action === 'closeBets' || action === 'spin') {
    if (s.phase !== 'betting') return 'The wheel is not taking bets right now.';
    engine.clearTimer(room);
    closeBets(engine, room, action === 'spin');
    return null;
  }
  return 'That control does not apply to Roulette.';
}

export function publicState(room) {
  const s = st(room);
  return {
    phase: s.phase,
    phaseEndsAt: s.phaseEndsAt,
    phaseMs: { betting: BET_WINDOW_MS, closed: ROULETTE_CLOSED_MS, spinning: ROULETTE_SPIN_MS }[s.phase] ?? ROULETTE_RESULTS_MS,
    bets: s.bets.map((b) => ({ ...b, label: betLabel(b.type, b.value) })),
    spinId: s.spinId,
    result: s.phase === 'spinning' || s.phase === 'results' ? s.result : null,
    roundResults: s.phase === 'results' ? s.roundResults || [] : [],
    history: s.history,
    hasLastBet: Object.fromEntries(Object.entries(s.lastBets).map(([k, v]) => [k, v.length > 0])),
  };
}
