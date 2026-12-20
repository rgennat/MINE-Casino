import { memo, useMemo, useState } from 'react';
import { ChevronRight, Crown, Users } from 'lucide-react';
import { Avatar, fmt } from './ui.jsx';
import { LARGE_BET, isHighRoller, summarize } from '../lib/activeBets.js';

function AvatarStack({ players, size = 18, max = 4 }) {
  const shown = players.slice(0, max);
  return (
    <span className="inline-flex items-center">
      {shown.map(({ player }, i) => (
        <Avatar key={player.id} id={player.avatar} size={size} className={`ring-2 ring-[var(--surface-2)] ${i ? '-ml-1.5' : ''}`} />
      ))}
      {players.length > max && <span className="ml-1 text-[11px] text-ink-muted">+{players.length - max}</span>}
    </span>
  );
}

function SharedTag({ count }) {
  return (
    <span className="inline-flex items-center gap-0.5 rounded bg-[#1e3a5f] px-1 text-[10px] font-bold text-[#93c5fd]" title={`${count} players on this bet`}>
      <Users size={10} aria-hidden="true" />
      {count}
    </span>
  );
}

function HighRollerTag() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-gold px-1.5 py-px text-[10px] font-bold uppercase tracking-wide text-[#17130a]">
      <Crown size={10} aria-hidden="true" /> High roller
    </span>
  );
}

function BetPill({ bet }) {
  const large = bet.amount >= LARGE_BET;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs ${large ? 'border-gold bg-gold-soft font-semibold text-ink' : 'border-line bg-surface-3 text-ink-muted'}`}
      data-large={large || undefined}
      data-shared={bet.sharedWith ? bet.sharedWith.length : undefined}
    >
      {bet.label}
      <b className={`tabular ${large ? 'text-gold' : 'text-ink'}`}>{fmt(bet.amount)}</b>
      {bet.sharedWith && <SharedTag count={bet.sharedWith.length} />}
    </span>
  );
}

function PlayerRow({ row, topTotal, meId }) {
  const high = isHighRoller(row, topTotal);
  const large = row.total >= LARGE_BET;
  return (
    <li className={`rounded-xl border p-2.5 ${high ? 'border-gold bg-gold-soft' : 'border-line bg-surface-2'}`} data-testid="active-bets-player">
      <div className="flex items-center gap-2">
        <Avatar id={row.player.avatar} size={28} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className="truncate text-sm font-semibold">{row.player.name}</span>
            {row.player.id === meId && <span className="text-[11px] text-ink-muted">(you)</span>}
            {high && <HighRollerTag />}
          </div>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-[rgba(255,255,255,0.08)]" aria-hidden="true">
            <div className={`h-full rounded-full ${large ? 'bg-gold' : 'bg-[#64748b]'}`} style={{ width: `${Math.max(6, (row.total / (topTotal || 1)) * 100)}%` }} />
          </div>
        </div>
        <span className={`shrink-0 text-right tabular ${large ? 'text-base font-bold text-gold' : 'text-sm font-semibold'}`}>{fmt(row.total)}</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1">
        {row.bets.map((b) => (
          <BetPill key={b.key} bet={b} />
        ))}
      </div>
    </li>
  );
}

function BetRow({ spot }) {
  const large = spot.total >= LARGE_BET;
  return (
    <li className={`rounded-xl border p-2.5 ${spot.shared ? 'border-[#2b4c75] bg-[#111c2b]' : 'border-line bg-surface-2'}`} data-testid="active-bets-spot">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-sm font-semibold">{spot.label}</span>
        {spot.shared && (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#93c5fd]">
            <AvatarStack players={spot.players} />
            {spot.players.length} players
          </span>
        )}
        <span className={`shrink-0 tabular ${large ? 'font-bold text-gold' : 'font-semibold'}`}>{fmt(spot.total)}</span>
      </div>
      <ul className="mt-1.5 space-y-0.5">
        {spot.players.map(({ player, amount }) => (
          <li key={player.id} className="flex items-center gap-1.5 text-xs text-ink-muted">
            <Avatar id={player.avatar} size={16} />
            <span className="min-w-0 flex-1 truncate">{player.name}</span>
            <span className={`tabular ${amount >= LARGE_BET ? 'font-semibold text-gold' : ''}`}>{fmt(amount)}</span>
          </li>
        ))}
      </ul>
    </li>
  );
}

export const ActiveBetsPanel = memo(function ActiveBetsPanel({ state, me }) {
  const [view, setView] = useState('player');
  const s = useMemo(() => summarize(state), [state]);
  return (
    <div data-testid="active-bets">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="section-title">Active bets</h3>
          <p className="text-xs text-ink-muted">
            <b className="text-ink tabular">{fmt(s.tableTotal)}</b> on the table · {s.byPlayer.length} player{s.byPlayer.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="grid grid-cols-2 rounded-lg bg-bg p-0.5 text-[11px] font-semibold" role="tablist" aria-label="Group active bets">
          {[
            ['player', 'By player'],
            ['bet', 'By bet'],
          ].map(([id, label]) => (
            <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => setView(id)} className={`min-h-[32px] rounded-md px-2.5 ${view === id ? 'bg-surface-3 text-ink' : 'text-ink-muted'}`}>
              {label}
            </button>
          ))}
        </div>
      </div>
      {s.byPlayer.length === 0 ? (
        <p className="text-xs text-ink-muted">No bets on the table yet.</p>
      ) : view === 'player' ? (
        <ul className="space-y-1.5">
          {s.byPlayer.map((row) => (
            <PlayerRow key={row.player.id} row={row} topTotal={s.topTotal} meId={me.id} />
          ))}
        </ul>
      ) : (
        <ul className="space-y-1.5">
          {s.byBet.map((spot) => (
            <BetRow key={spot.key} spot={spot} />
          ))}
        </ul>
      )}
      {s.byPlayer.length > 0 && (
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-faint">
          <span className="inline-flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm border border-gold bg-gold-soft" /> {LARGE_BET}+ chips
          </span>
          <span className="inline-flex items-center gap-1">
            <SharedTag count={2} /> players sharing a bet
          </span>
        </p>
      )}
    </div>
  );
});

/** Compact summary for the mobile Table view: leaders and shared bets, wrapping instead of scrolling. */
export const ActiveBetsStrip = memo(function ActiveBetsStrip({ state, me, onOpen }) {
  const s = useMemo(() => summarize(state), [state]);
  if (!s.byPlayer.length) return null;
  const top = s.byPlayer.slice(0, 4);
  return (
    <section className="panel mb-3 p-2.5" aria-label="Active bets summary" data-testid="active-bets-strip">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="section-title">
          Active bets <span className="normal-case tracking-normal text-ink">· {fmt(s.tableTotal)}</span>
        </span>
        <button type="button" onClick={onOpen} className="-my-2 inline-flex min-h-[44px] items-center gap-0.5 text-xs font-semibold text-gold">
          All bets <ChevronRight size={14} aria-hidden="true" />
        </button>
      </div>
      <ul className="grid grid-cols-2 gap-1.5">
        {top.map((row) => {
          const high = isHighRoller(row, s.topTotal);
          const large = row.total >= LARGE_BET;
          return (
            <li key={row.player.id} className={`flex min-w-0 items-center gap-1.5 rounded-lg border px-1.5 py-1 ${high ? 'border-gold bg-gold-soft' : 'border-line bg-surface-2'}`}>
              <Avatar id={row.player.avatar} size={22} />
              <span className="min-w-0 flex-1 truncate text-xs font-medium">
                {row.player.id === me.id ? 'You' : row.player.name}
              </span>
              {high && <Crown size={12} className="shrink-0 text-gold" aria-label="High roller" />}
              <span className={`shrink-0 text-xs tabular ${large ? 'font-bold text-gold' : 'font-semibold'}`}>{fmt(row.total)}</span>
            </li>
          );
        })}
      </ul>
      {s.byPlayer.length > top.length && <p className="mt-1 text-[11px] text-ink-faint">+{s.byPlayer.length - top.length} more players betting</p>}
      {s.shared.length > 0 && (
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] font-semibold text-[#93c5fd]">Shared:</span>
          {s.shared.slice(0, 4).map((spot) => (
            <span key={spot.key} className="inline-flex items-center gap-1 rounded-md border border-[#2b4c75] bg-[#111c2b] px-1.5 py-0.5 text-[11px]">
              {spot.label}
              <AvatarStack players={spot.players} size={14} max={3} />
              <span className="font-semibold text-[#93c5fd]">×{spot.players.length}</span>
            </span>
          ))}
        </div>
      )}
    </section>
  );
});
