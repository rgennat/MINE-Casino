import { useEffect, useState } from 'react';
import { Shield, X, Zap } from 'lucide-react';
import { Avatar, fmt } from './ui.jsx';
import { MODE_META } from '../lib/modes.js';

const MODES = ['lobby', 'roulette', 'blackjack', 'craps', 'podium'];

function Section({ title, children }) {
  return (
    <section className="border-t border-line px-4 py-4 first:border-t-0">
      <h3 className="section-title mb-2.5">{title}</h3>
      {children}
    </section>
  );
}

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
      ? [
          ['closeBets', 'Close Bets'],
          ['spin', 'Spin Now'],
        ]
      : state.mode === 'blackjack'
        ? [
            ['deal', 'Deal Now'],
            ['nextTurn', 'Next Turn (AFK)'],
          ]
        : state.mode === 'craps'
          ? [['roll', 'Roll for Shooter']]
          : [];

  return (
    <div className="fixed inset-0 z-[70] flex justify-end bg-[rgba(0,0,0,0.6)]" onClick={onClose}>
      <aside role="dialog" aria-label="Pit Boss controls" className="anim-in h-full w-full max-w-md overflow-y-auto border-l border-line-strong bg-surface shadow-3" onClick={(e) => e.stopPropagation()}>
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-surface px-4 py-3">
          <h2 className="heading flex items-center gap-2 text-xl">
            <Shield size={20} className="text-gold" aria-hidden="true" /> Pit Boss
          </h2>
          <button type="button" className="btn btn-quiet w-11 px-0" onClick={onClose} aria-label="Close Pit Boss panel">
            <X size={20} />
          </button>
        </div>

        <Section title="Game mode (switches everyone)">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {MODES.map((mode) => {
              const { label, Icon } = MODE_META[mode];
              const on = state.mode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={on}
                  className={`flex min-h-[60px] flex-col items-center justify-center gap-1 rounded-xl border text-xs font-semibold transition-colors ${on ? 'border-gold bg-gold-soft text-gold' : 'border-line bg-surface-2 text-ink-muted hover:text-ink'}`}
                  onClick={() => hostSend('host:mode', { mode })}
                >
                  <Icon size={18} aria-hidden="true" />
                  {label}
                </button>
              );
            })}
          </div>
        </Section>

        <Section title="Table limits">
          <label className="flex min-h-[52px] cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-surface-2 px-3">
            <span>
              <span className="block text-sm font-semibold">No Max Bets</span>
              <span className="block text-xs text-ink-muted">When off, max {state.maxBet || 250} chips per player per round</span>
            </span>
            <input type="checkbox" className="h-5 w-5 accent-[#d9b55a]" checked={state.noMaxBets} onChange={(e) => hostSend('host:noMax', { on: e.target.checked })} />
          </label>
          <button type="button" className="btn btn-danger mt-2 w-full" disabled={state.finalShowdown} onClick={() => hostSend('host:showdown')}>
            <Zap size={16} aria-hidden="true" />
            {state.finalShowdown ? 'Final Showdown is live' : 'Final Showdown'}
          </button>
        </Section>

        <Section title="Bank & rebuys">
          {pending.length > 0 && (
            <ul className="mb-3 space-y-2">
              {pending.map((p) => (
                <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-[#7f1d1d] bg-danger-bg p-2.5">
                  <Avatar id={p.avatar} size={28} />
                  <span className="min-w-0 flex-1 text-sm">
                    <b>{p.name}</b> requests a rebuy ({fmt(p.chips)} chips)
                  </span>
                  <span className="flex gap-1.5">
                    <button type="button" className="btn btn-success px-3 text-xs" onClick={() => hostSend('host:rebuy', { playerId: p.id, approve: true })}>
                      Approve +1,000
                    </button>
                    <button type="button" className="btn btn-secondary px-3 text-xs" onClick={() => hostSend('host:rebuy', { playerId: p.id, approve: false })}>
                      Deny
                    </button>
                  </span>
                </li>
              ))}
            </ul>
          )}
          <ul className="space-y-1.5">
            {state.players.map((p) => (
              <li key={p.id} className="flex items-center gap-2.5 rounded-lg bg-surface-2 px-2.5 py-1.5">
                <Avatar id={p.avatar} size={26} />
                <span className="flex-1 truncate text-sm">{p.name}</span>
                <span className="text-xs text-ink-muted tabular">{fmt(p.chips)}</span>
                <button type="button" className="btn btn-quiet px-3 text-xs" onClick={() => setAdjustFor(p)} aria-label={`Adjust chips for ${p.name}`}>
                  Adjust
                </button>
              </li>
            ))}
          </ul>
          {adjustFor && (
            <form
              className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-line-strong p-2.5"
              onSubmit={async (e) => {
                e.preventDefault();
                const res = await hostSend('host:adjust', { playerId: adjustFor.id, delta: Number(delta) });
                if (res.ok) setAdjustFor(null);
              }}
            >
              <span className="w-full text-sm font-semibold">{adjustFor.name}</span>
              <input className="input min-w-0 flex-1" type="number" value={delta} onChange={(e) => setDelta(e.target.value)} aria-label="Chip adjustment (negative removes)" />
              <button type="button" className="btn btn-secondary px-3" onClick={() => setDelta(-Math.abs(Number(delta) || 0))} aria-label="Make negative">
                −
              </button>
              <button type="submit" className="btn btn-primary px-4">
                Apply
              </button>
            </form>
          )}
        </Section>

        <Section title="Round controls">
          <div className="flex flex-wrap gap-2">
            {forceButtons.map(([action, label]) => (
              <button key={action} type="button" className="btn btn-secondary text-xs" onClick={() => hostSend('host:force', { action })}>
                {label}
              </button>
            ))}
            {state.mode !== 'lobby' && state.mode !== 'podium' ? (
              <button type="button" className="btn btn-secondary text-xs" onClick={() => hostSend('host:reset')}>
                Reset Round
              </button>
            ) : (
              <p className="text-xs text-ink-muted">Open a game to use round controls.</p>
            )}
          </div>
        </Section>

        <Section title="Transfer host">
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
              className="btn btn-primary px-4"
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
        </Section>
      </aside>
    </div>
  );
}
