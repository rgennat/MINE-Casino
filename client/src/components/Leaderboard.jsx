import { memo } from 'react';
import { Avatar, fmt } from './ui.jsx';

function Floaters({ payouts, playerId }) {
  return payouts
    .filter((p) => p.playerId === playerId && p.delta !== 0)
    .map((p) => (
      <span
        key={p.key}
        className={`anim-float pointer-events-none absolute left-1/2 top-0 z-10 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold shadow-lift ${p.delta > 0 ? 'bg-emerald text-white' : 'bg-crimson text-white'}`}
      >
        {p.delta > 0 ? '+' : '−'}
        {fmt(Math.abs(p.delta))}
      </span>
    ));
}

const Row = memo(function Row({ p, rank, isHost, isMe, payouts }) {
  return (
    <li className={`relative flex items-center gap-2 rounded-xl px-2 py-2 ${isMe ? 'bg-brass/10 ring-1 ring-brass/50' : 'bg-black/20'} ${p.online ? '' : 'opacity-55'}`}>
      <Floaters payouts={payouts} playerId={p.id} />
      <span className="w-5 text-center font-display text-sm font-bold text-brass-light">{rank}</span>
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${p.online ? 'bg-emerald-text shadow-[0_0_6px_#5ee0a0]' : 'bg-slate-line'}`} title={p.online ? 'Online' : 'Away'} />
      <Avatar id={p.avatar} size={30} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1 truncate text-sm font-semibold">
          <span className="truncate">{p.name}</span>
          {isHost && <span title="Pit Boss" aria-label="Pit Boss">👑</span>}
          {p.streak >= 3 && <span title={`Hot: ${p.streak} wins in a row`} aria-label="Hot streak">🔥</span>}
          {p.streak <= -3 && <span title={`Cold: ${-p.streak} losses in a row`} aria-label="Cold streak">🧊</span>}
        </div>
        <div className="text-[11px] text-muted">
          {p.buyIns} buy-in{p.buyIns === 1 ? '' : 's'}
          {p.activeBet > 0 && <span className="ml-1.5 text-brass-light">• bet {fmt(p.activeBet)}</span>}
          {p.rebuyRequested && <span className="ml-1.5 text-crimson-text">• rebuy?</span>}
        </div>
      </div>
      <span className="font-display text-base font-bold tabular-nums">{fmt(p.chips)}</span>
    </li>
  );
});

export default memo(function Leaderboard({ state, me, payouts }) {
  const sorted = [...state.players].sort((a, b) => b.chips - a.chips || a.name.localeCompare(b.name));
  return (
    <section className="card-panel p-3" aria-label="Live leaderboard">
      <h2 className="mb-2 flex items-center justify-between font-display text-lg font-bold">
        Leaderboard
        <span className="text-xs font-sans font-semibold text-muted">{state.players.length}/{state.maxPlayers}</span>
      </h2>
      <ol className="space-y-1.5">
        {sorted.map((p, i) => (
          <Row key={p.id} p={p} rank={i + 1} isHost={p.id === state.hostId} isMe={p.id === me.id} payouts={payouts} />
        ))}
      </ol>
    </section>
  );
});
