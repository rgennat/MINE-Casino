import { memo } from 'react';
import { Crown, Flame, Snowflake } from 'lucide-react';
import { Avatar, fmt } from './ui.jsx';

function Floaters({ payouts, playerId }) {
  return payouts
    .filter((p) => p.playerId === playerId && p.delta !== 0)
    .map((p) => (
      <span
        key={p.key}
        className={`anim-float pointer-events-none absolute left-1/2 top-0 z-10 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-bold text-white shadow-2 ${p.delta > 0 ? 'bg-[#15803d]' : 'bg-[#b91c1c]'}`}
      >
        {p.delta > 0 ? '+' : '−'}
        {fmt(Math.abs(p.delta))}
      </span>
    ));
}

const Row = memo(function Row({ p, rank, isHost, isMe, payouts }) {
  return (
    <li className={`relative flex items-center gap-2.5 rounded-xl border px-2.5 py-2 ${isMe ? 'border-gold bg-gold-soft' : 'border-transparent bg-surface-2'} ${p.online ? '' : 'opacity-60'}`}>
      <Floaters payouts={payouts} playerId={p.id} />
      <span className="w-4 text-center text-xs font-semibold text-ink-muted tabular">{rank}</span>
      <span className="relative">
        <Avatar id={p.avatar} size={32} />
        <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-surface-2 ${p.online ? 'bg-success' : 'bg-[#4b5563]'}`} title={p.online ? 'Online' : 'Away'} aria-label={p.online ? 'Online' : 'Away'} />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1 text-sm font-semibold">
          <span className="truncate">{p.name}</span>
          {isHost && <Crown size={14} className="shrink-0 text-gold" aria-label="Pit Boss" />}
          {p.streak >= 3 && <Flame size={14} className="shrink-0 text-[#fb923c]" aria-label={`Hot streak: ${p.streak} wins`} />}
          {p.streak <= -3 && <Snowflake size={14} className="shrink-0 text-[#7dd3fc]" aria-label={`Cold streak: ${-p.streak} losses`} />}
        </div>
        <div className="text-[11px] text-ink-muted">
          {p.buyIns} buy-in{p.buyIns === 1 ? '' : 's'}
          {p.activeBet > 0 && <span className="ml-1.5 text-gold">· bet {fmt(p.activeBet)}</span>}
          {p.rebuyRequested && <span className="ml-1.5 text-danger">· rebuy requested</span>}
        </div>
      </div>
      <span className="text-sm font-semibold tabular">{fmt(p.chips)}</span>
    </li>
  );
});

export default memo(function Leaderboard({ state, me, payouts }) {
  const sorted = [...state.players].sort((a, b) => b.chips - a.chips || a.name.localeCompare(b.name));
  return (
    <section className="panel p-3" aria-label="Live leaderboard">
      <h2 className="mb-2.5 flex items-center justify-between px-1">
        <span className="heading text-lg">Leaderboard</span>
        <span className="badge tabular">
          {state.players.length}/{state.maxPlayers}
        </span>
      </h2>
      <ol className="space-y-1.5">
        {sorted.map((p, i) => (
          <Row key={p.id} p={p} rank={i + 1} isHost={p.id === state.hostId} isMe={p.id === me.id} payouts={payouts} />
        ))}
      </ol>
    </section>
  );
});
