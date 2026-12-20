/** A single bet or a player's total at or above this many chips counts as large. */
export const LARGE_BET = 100;

/** Flatten every game's live bets into { playerId, key, label, amount, shareable }. */
export function liveBets(state) {
  const g = state.game;
  if (!g) return [];
  if (state.mode === 'roulette') return g.bets.map((b) => ({ playerId: b.playerId, key: `${b.type}:${b.value ?? ''}`, label: b.label, amount: b.amount, shareable: true }));
  if (state.mode === 'craps') return g.bets.map((b) => ({ playerId: b.playerId, key: `${b.type}:${b.number ?? ''}`, label: b.label, amount: b.amount, shareable: true }));
  if (state.mode === 'blackjack') {
    if (g.phase === 'betting') return Object.entries(g.bets).filter(([, a]) => a > 0).map(([playerId, amount]) => ({ playerId, key: 'hand', label: 'Hand', amount, shareable: false }));
    const out = [];
    for (const seat of g.seats) {
      seat.hands.forEach((h, i) => {
        if (h.bet > 0 && !h.outcome) out.push({ playerId: seat.playerId, key: `hand${i}`, label: seat.hands.length > 1 ? `Hand ${i + 1}` : 'Hand', amount: h.bet, shareable: false });
      });
      if (seat.insurance > 0 && g.phase !== 'results') out.push({ playerId: seat.playerId, key: 'insurance', label: 'Insurance', amount: seat.insurance, shareable: true });
    }
    return out;
  }
  return [];
}

export function summarize(state) {
  const bets = liveBets(state);
  const players = new Map(state.players.map((p) => [p.id, p]));
  const byPlayerMap = new Map();
  const byBetMap = new Map();
  for (const b of bets) {
    const p = players.get(b.playerId);
    if (!p) continue;
    const row = byPlayerMap.get(p.id) || { player: p, total: 0, bets: new Map() };
    row.total += b.amount;
    const merged = row.bets.get(b.key) || { key: b.key, label: b.label, amount: 0, shareable: b.shareable };
    merged.amount += b.amount;
    row.bets.set(b.key, merged);
    byPlayerMap.set(p.id, row);

    const spot = byBetMap.get(b.key) || { key: b.key, label: b.label, total: 0, shareable: b.shareable, players: new Map() };
    spot.total += b.amount;
    spot.players.set(p.id, { player: p, amount: (spot.players.get(p.id)?.amount || 0) + b.amount });
    byBetMap.set(b.key, spot);
  }
  const byBet = [...byBetMap.values()]
    .map((s) => ({ ...s, players: [...s.players.values()].sort((a, b) => b.amount - a.amount), shared: s.shareable && s.players.size > 1 }))
    .sort((a, b) => b.players.length - a.players.length || b.total - a.total);
  const sharedCount = new Map(byBet.filter((s) => s.shared).map((s) => [s.key, s.players]));
  const byPlayer = [...byPlayerMap.values()]
    .map((r) => ({ ...r, bets: [...r.bets.values()].sort((a, b) => b.amount - a.amount).map((b) => ({ ...b, sharedWith: sharedCount.get(b.key) || null })) }))
    .sort((a, b) => b.total - a.total || a.player.name.localeCompare(b.player.name));
  const topTotal = byPlayer[0]?.total || 0;
  const tableTotal = byPlayer.reduce((a, r) => a + r.total, 0);
  return { byPlayer, byBet, shared: byBet.filter((s) => s.shared), topTotal, tableTotal };
}

/** Top wager at the table, if it clears the large-bet bar. */
export function isHighRoller(row, topTotal) {
  return topTotal >= LARGE_BET && row.total === topTotal;
}
