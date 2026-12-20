import { useEffect, useState } from 'react';
import { Avatar, fmt } from './ui.jsx';

const MODES = [
  ['lobby', 'Lounge'],
  ['roulette', 'Roulette'],
  ['blackjack', 'Blackjack'],
  ['craps', 'Craps'],
  ['podium', 'Podium'],
];

export default function PitBoss({ state, me, hostSend, onClose }) {
  const [adjustFor, setAdjustFor] = useState(null);
  const [delta, setDelta] = useState(100);
  const [transferTo, setTransferTo] = useState('');
  const pending = state.players.filter((p) => p.rebuyRequested);
  const others = state.players.filter((p) => p.id !== me.id);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const forceButtons =
    state.mode === 'roulette'
      ? [['closeBets', 'Close Bets'], ['spin', 'Spin Now']]
      : state.mode === 'blackjack'
        ? [['deal', 'Deal Now'], ['nextTurn', 'Next Turn (AFK)']]
        : state.mode === 'craps'
          ? [['roll', 'Roll for Shooter']]
          : [];

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-black/60" onClick={onClose}>
      <aside
        role="dialog"
        aria-label="Pit Boss controls"
        className="h-full w-full max-w-md overflow-y-auto border-l-2 border-brass bg-gradient-to-b from-[#1d2333] to-[#121826] p-4 shadow-float"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold text-brass-light">👑 Pit Boss</h2>
          <button type="button" className="btn btn-ghost px-3" onClick={onClose} aria-label="Close Pit Boss panel">
            Close
          </button>
        </div>

        <section className="mb-5">
          <h3 className="label">Game mode — switches everyone</h3>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {MODES.map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={state.mode === mode}
                className={`btn px-2 text-xs ${state.mode === mode ? 'btn-primary' : 'btn-ghost'}`}
                onClick={() => hostSend('host:mode', { mode })}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        <section className="mb-5 space-y-2">
          <label className="flex min-h-[44px] cursor-pointer items-center justify-between rounded-xl border border-brass/40 bg-black/30 px-3">
            <span>
              <span className="block text-sm font-semibold">No Max Bets</span>
              <span className="block text-xs text-muted">Off: 250-chip max per player per round</span>
            </span>
            <input type="checkbox" className="h-6 w-6 accent-[#d4af37]" checked={state.noMaxBets} onChange={(e) => hostSend('host:noMax', { on: e.target.checked })} />
          </label>
          <button type="button" className="btn btn-danger w-full" disabled={state.finalShowdown} onClick={() => hostSend('host:showdown')}>
            {state.finalShowdown ? 'Final Showdown is live' : 'Final Showdown'}
          </button>
        </section>

        <section className="mb-5">
          <h3 className="label">Bank & rebuys</h3>
          {pending.length > 0 && (
            <ul className="mb-2 space-y-2">
              {pending.map((p) => (
                <li key={p.id} className="flex items-center gap-2 rounded-xl border border-crimson/60 bg-[#2a0d14] p-2">
                  <Avatar id={p.avatar} size={28} />
                  <span className="flex-1 text-sm">
                    <b>{p.name}</b> asks for a rebuy ({fmt(p.chips)} chips)
                  </span>
                  <button type="button" className="btn btn-primary px-3 text-xs" onClick={() => hostSend('host:rebuy', { playerId: p.id, approve: true })}>
                    +1,000 Rebuy
                  </button>
                  <button type="button" className="btn btn-ghost px-2 text-xs" onClick={() => hostSend('host:rebuy', { playerId: p.id, approve: false })}>
                    Deny
                  </button>
                </li>
              ))}
            </ul>
          )}
          <ul className="space-y-1.5">
            {state.players.map((p) => (
              <li key={p.id} className="flex items-center gap-2 rounded-lg bg-black/25 px-2 py-1.5">
                <Avatar id={p.avatar} size={24} />
                <span className="flex-1 truncate text-sm">{p.name}</span>
                <span className="text-xs text-muted">{fmt(p.chips)}</span>
                <button type="button" className="btn btn-ghost px-3 text-xs" onClick={() => setAdjustFor(p)}>
                  +/−
                </button>
              </li>
            ))}
          </ul>
          {adjustFor && (
            <form
              className="mt-2 flex items-center gap-2 rounded-xl border border-brass/40 p-2"
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await hostSend('host:adjust', { playerId: adjustFor.id, delta: Number(delta) });
                if (res.ok) setAdjustFor(null);
              }}
            >
              <span className="text-sm">{adjustFor.name}</span>
              <input className="input" type="number" value={delta} onChange={(e) => setDelta(e.target.value)} aria-label="Chip adjustment (negative removes)" />
              <button type="button" className="btn btn-ghost px-3" onClick={() => setDelta(-Math.abs(Number(delta) || 0))}>−</button>
              <button type="submit" className="btn btn-primary px-3">Apply</button>
            </form>
          )}
        </section>

        <section className="mb-5">
          <h3 className="label">Round controls</h3>
          <div className="flex flex-wrap gap-2">
            {forceButtons.map(([action, label]) => (
              <button key={action} type="button" className="btn btn-ghost text-xs" onClick={() => hostSend('host:force', { action })}>
                {label}
              </button>
            ))}
            {state.mode !== 'lobby' && state.mode !== 'podium' && (
              <button type="button" className="btn btn-ghost text-xs" onClick={() => hostSend('host:reset')}>
                Reset Round
              </button>
            )}
          </div>
        </section>

        <section>
          <h3 className="label">Transfer host</h3>
          <div className="flex gap-2">
            <select className="input" value={transferTo} onChange={(e) => setTransferTo(e.target.value)} aria-label="New Pit Boss">
              <option value="">Choose a player…</option>
              {others.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="btn btn-primary px-3"
              disabled={!transferTo}
              onClick={async () => {
                if (!window.confirm('Hand over the Pit Boss keys?')) return;
                const res = await hostSend('host:transfer', { playerId: transferTo });
                if (res.ok) onClose();
              }}
            >
              Transfer
            </button>
          </div>
        </section>
      </aside>
    </div>
  );
}
