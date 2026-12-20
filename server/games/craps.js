import { rollDie } from '../rng.js';
import { CRAPS_ROLL_MS } from '../constants.js';
import { resolveRoll, validateNewBet, isRemovable, betLabel, POINT_NUMBERS, HARDWAY_NUMBERS } from './crapsRules.js';
import { quip } from '../quips.js';

export function initState() {
  return { phase: 'idle', point: null, bets: [], dice: [3, 4], rollId: 0, shooterId: null, pointsMade: 0, lastRoll: null, rollHistory: [], nextBetId: 1, pending: null };
}

function st(room) {
  return (room.craps ||= initState());
}

export function activeBet(room, playerId) {
  return st(room).bets.filter((b) => b.playerId === playerId).reduce((a, b) => a + b.amount, 0);
}

export function ensureShooter(room) {
  const s = st(room);
  const online = room.playerOrder.filter((pid) => room.players[pid]?.online);
  if (s.shooterId && online.includes(s.shooterId)) return false;
  const prev = s.shooterId;
  s.shooterId = online[0] || null;
  if (prev !== s.shooterId) s.pointsMade = 0;
  return prev !== s.shooterId;
}

function passDice(room) {
  const s = st(room);
  const online = room.playerOrder.filter((pid) => room.players[pid]?.online);
  if (!online.length) {
    s.shooterId = null;
    return;
  }
  const idx = online.indexOf(s.shooterId);
  s.shooterId = online[(idx + 1) % online.length];
  s.pointsMade = 0;
}

/** A craps round is a single roll: the dice are in the air. */
export function inRound(room) {
  return st(room).phase === 'rolling';
}

export function start(engine, room) {
  const s = st(room);
  s.phase = 'open';
  ensureShooter(room);
  engine.clearTimer(room);
}

function roll(engine, room, byName) {
  const s = st(room);
  if (s.phase !== 'open') return 'The dice are already tumbling.';
  if (!s.bets.length) return 'Put some action on the felt before the dice fly.';
  s.phase = 'rolling';
  s.pending = [rollDie(), rollDie()];
  s.rollId += 1;
  if (byName) engine.log(room, `${byName} sends the dice flying…`, 'dealer');
  engine.schedule(room, CRAPS_ROLL_MS, () => resolve(engine, room));
  return null;
}

function resolve(engine, room) {
  const s = st(room);
  if (s.phase !== 'rolling') return;
  const dice = s.pending;
  s.pending = null;
  const prevPoint = s.point;
  const r = resolveRoll(s.point, s.bets, dice);
  s.dice = dice;
  s.point = r.point;
  s.bets = r.bets;
  s.rollHistory = [{ dice, sum: r.sum }, ...s.rollHistory].slice(0, 12);

  const perPlayer = {};
  for (const res of r.results) {
    if (res.outcome === 'move') continue;
    const p = room.players[res.playerId];
    if (!p) continue;
    p.chips += res.returned;
    const agg = (perPlayer[res.playerId] ||= { net: 0, wagered: 0, labels: [] });
    const stays = res.outcome === 'win' && (res.type === 'place' || res.type === 'hard');
    const net = res.outcome === 'win' ? (stays ? res.returned : res.returned - res.amount) : res.outcome === 'push' ? 0 : -res.amount;
    agg.net += net;
    agg.wagered += res.amount;
    agg.labels.push(`${res.label} ${net >= 0 ? '+' : ''}${net}`);
  }
  const payouts = [];
  const winners = [];
  for (const [pid, agg] of Object.entries(perPlayer)) {
    const p = room.players[pid];
    engine.recordResult(room, p, { game: 'Craps', label: agg.labels.join(', '), net: agg.net, wagered: agg.wagered });
    payouts.push({ playerId: pid, delta: agg.net });
    if (agg.net > 0) winners.push(`${p.name} +${agg.net}`);
  }

  const shooter = room.players[s.shooterId];
  const shooterName = shooter ? shooter.name : 'The shooter';
  let call = `${dice[0]} + ${dice[1]} = ${r.sum}${r.isHard && [4, 6, 8, 10].includes(r.sum) ? ' (the hard way!)' : ''}.`;
  if (prevPoint === null) {
    if (r.sum === 7 || r.sum === 11) call += r.sum === 11 ? ` ${quip('crapsYo')}` : ' Natural winner on the come-out!';
    else if ([2, 3, 12].includes(r.sum)) call += ` ${quip('crapsCraps')}`;
    else call += ` The point is ${r.sum}. Puck goes ON.`;
  } else if (r.pointMade) {
    s.pointsMade += 1;
    call += ` ${quip('crapsPoint')}`;
    engine.celebrate(room, { kind: 'crapsPoint', playerId: s.shooterId, text: `${shooterName} made the point!` });
  } else if (r.sevenOut) {
    call += ` ${quip('crapsSevenOut')}`;
  } else if (r.sum === 6 || r.sum === 8) {
    call += ` ${quip('crapsDodge')}`;
  }
  engine.log(room, call, r.pointMade ? 'win' : 'dealer');
  if (r.pointMade && s.pointsMade >= 2) engine.log(room, `${quip('hotShooter')} ${shooterName} has made ${s.pointsMade} points.`, 'pit');
  if (winners.length) engine.log(room, `Paid on the felt: ${winners.join(', ')}.`, 'win');
  engine.pushHistory(room, { game: 'Craps', text: `${r.sum}${r.pointMade ? ' • point made' : r.sevenOut ? ' • seven out' : ''}`, winners });
  s.lastRoll = { dice, sum: r.sum, pointMade: r.pointMade, sevenOut: r.sevenOut, rollId: s.rollId };
  if (r.sevenOut) {
    passDice(room);
    const next = room.players[s.shooterId];
    if (next) engine.log(room, `The stick slides the dice to ${next.name}. New shooter!`, 'dealer');
  }
  s.phase = 'open';
  engine.payouts(room, payouts);
  engine.roundEnded(room);
  engine.broadcast(room);
}

export function stop(engine, room) {
  const s = st(room);
  for (const b of s.bets) if (room.players[b.playerId]) room.players[b.playerId].chips += b.amount;
  s.bets = [];
  s.point = null;
  s.pending = null;
  s.phase = 'idle';
}

export const handlers = {
  'craps:bet'(engine, room, player, { type, number, amount }) {
    const s = st(room);
    if (s.phase !== 'open') return s.phase === 'rolling' ? 'Dice are in the air — hands off!' : 'The craps table is closed.';
    const num = number == null ? null : Number(number);
    const ruleErr = validateNewBet(type, num, s.point);
    if (ruleErr) return ruleErr;
    const err = engine.validChip(room, amount) || engine.checkWager(room, player, activeBet(room, player.id), amount);
    if (err) return err;
    const needsNumber = type === 'place' || type === 'hard';
    const existing = s.bets.find((b) => b.playerId === player.id && b.type === type && (b.number ?? null) === (needsNumber ? num : null));
    if (existing) existing.amount += amount;
    else s.bets.push({ id: s.nextBetId++, playerId: player.id, type, number: needsNumber ? num : null, amount });
    player.chips -= amount;
    return null;
  },
  'craps:clear'(engine, room, player) {
    const s = st(room);
    if (s.phase !== 'open') return 'Wait for the dice to settle.';
    const mine = s.bets.filter((b) => b.playerId === player.id && isRemovable(b, s.point));
    if (!mine.length) return 'Nothing you can take down — contract bets ride until they resolve.';
    player.chips += mine.reduce((a, b) => a + b.amount, 0);
    const ids = new Set(mine.map((b) => b.id));
    s.bets = s.bets.filter((b) => !ids.has(b.id));
    return null;
  },
  'craps:roll'(engine, room, player) {
    const s = st(room);
    ensureShooter(room);
    if (s.shooterId !== player.id) return 'Only the shooter can roll. Wait for the dice to come around!';
    return roll(engine, room, null);
  },
};

export function force(engine, room, action) {
  if (action === 'roll') {
    ensureShooter(room);
    if (st(room).phase === 'open') engine.clearTimer(room);
    return roll(engine, room, 'The Pit Boss');
  }
  return 'That control does not apply to Craps.';
}

export function publicState(room) {
  const s = st(room);
  return {
    phase: s.phase,
    point: s.point,
    bets: s.bets.map((b) => ({ ...b, label: betLabel(b) })),
    dice: s.dice,
    rollId: s.rollId,
    shooterId: s.shooterId,
    pointsMade: s.pointsMade,
    lastRoll: s.lastRoll,
    rollHistory: s.rollHistory,
    pointNumbers: POINT_NUMBERS,
    hardways: HARDWAY_NUMBERS,
  };
}
