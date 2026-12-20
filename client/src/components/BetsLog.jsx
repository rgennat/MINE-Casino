import { memo, useEffect, useRef, useState } from 'react';
import { Avatar, Popover, fmt, signed } from './ui.jsx';
import { COLOR_HEX, numberColor } from '../lib/roulette.js';

const OUTCOME_STYLE = { W: 'bg-emerald text-white', L: 'bg-crimson text-white', P: 'bg-[#4a5568] text-white' };

export const LastTen = memo(function LastTen({ bets }) {
  const ordered = [...bets].reverse();
  const net = bets.reduce((a, b) => a + b.net, 0);
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">Last 10 Bets</h3>
        <span className={`text-sm font-bold tabular-nums ${net > 0 ? 'text-emerald-text' : net < 0 ? 'text-crimson-text' : 'text-muted'}`}>Net: {signed(net)}</span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {ordered.length === 0 && <span className="text-xs text-muted">Your settled bets will line up here.</span>}
        {ordered.map((b) => (
          <Popover key={b.id} content={<><b>{b.game}</b> • {b.label} • <b>{signed(b.net)}</b> chips</>}>
            <span className={`flex h-8 w-8 items-center justify-center rounded-md text-sm font-bold ${OUTCOME_STYLE[b.outcome]}`} aria-label={`${b.outcome === 'W' ? 'Win' : b.outcome === 'L' ? 'Loss' : 'Push'}: ${b.game} ${b.label} ${signed(b.net)}`}>
              {b.outcome}
            </span>
          </Popover>
        ))}
      </div>
    </div>
  );
});

function RoundStatus({ state }) {
  const g = state.game;
  if (state.mode === 'roulette' && g) {
    const text = { idle: 'Waiting for players', betting: 'Bets open', spinning: 'Ball in play — no more bets', results: `Result: ${g.result}` }[g.phase];
    return (
      <div>
        <p className="text-sm">{text}</p>
        {g.history.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {g.history.map((n, i) => (
              <span key={i} className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: COLOR_HEX[numberColor(n)] }}>
                {n}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  }
  if (state.mode === 'blackjack' && g) {
    const text = { idle: 'Waiting for players', betting: 'Place your bets', dealing: 'Dealing…', insurance: 'Insurance?', playing: 'Players acting', dealer: 'Dealer playing', results: 'Hand settled' }[g.phase];
    return <p className="text-sm">{text}{g.phase !== 'betting' && g.phase !== 'idle' ? ` • Dealer ${g.dealer.total}` : ''}</p>;
  }
  if (state.mode === 'craps' && g) {
    const shooter = state.players.find((p) => p.id === g.shooterId);
    return (
      <div className="text-sm">
        <p>{g.point ? `Point is ${g.point}` : 'Come-out roll'} • Last roll {g.dice[0]}+{g.dice[1]}</p>
        <p className="text-muted">Shooter: {shooter?.name || '—'} • Points made: {g.pointsMade}</p>
      </div>
    );
  }
  return <p className="text-sm text-muted">{state.mode === 'podium' ? 'The night is over.' : 'Waiting in the lounge.'}</p>;
}

function ActiveBets({ state }) {
  const g = state.game;
  const name = (id) => state.players.find((p) => p.id === id)?.name || 'Player';
  let rows = [];
  if (state.mode === 'roulette' && g) {
    const by = {};
    for (const b of g.bets) (by[b.playerId] ||= []).push(`${b.label} ${b.amount}`);
    rows = Object.entries(by).map(([pid, list]) => `${name(pid)}: ${list.join(', ')}`);
  } else if (state.mode === 'blackjack' && g) {
    rows = g.phase === 'betting' ? Object.entries(g.bets).map(([pid, amt]) => `${name(pid)}: ${amt}`) : g.seats.map((s) => `${name(s.playerId)}: ${s.wagered}`);
  } else if (state.mode === 'craps' && g) {
    const by = {};
    for (const b of g.bets) (by[b.playerId] ||= []).push(`${b.label} ${b.amount}`);
    rows = Object.entries(by).map(([pid, list]) => `${name(pid)}: ${list.join(', ')}`);
  }
  if (!rows.length) return <p className="text-xs text-muted">No bets on the felt yet.</p>;
  return (
    <ul className="space-y-1 text-xs">
      {rows.map((r) => (
        <li key={r} className="truncate" title={r}>{r}</li>
      ))}
    </ul>
  );
}

const KIND_STYLE = {
  dealer: 'text-brass-light italic',
  pit: 'text-neon-rose',
  win: 'text-emerald-text font-semibold',
  system: 'text-muted text-xs',
  chat: 'text-ivory',
};

export default function BetsLog({ state, me, log, send }) {
  const [text, setText] = useState('');
  const endRef = useRef(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [log.length]);

  async function submit(e) {
    e.preventDefault();
    if (!text.trim()) return;
    const res = await send('chat:send', { text });
    if (res.ok) setText('');
  }

  return (
    <section className="card-panel flex flex-col gap-4 p-3" aria-label="Bets and log">
      <div>
        <h2 className="mb-1 font-display text-lg font-bold">Round</h2>
        <RoundStatus state={state} />
      </div>
      <div>
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Active bets</h3>
        <ActiveBets state={state} />
      </div>
      <LastTen bets={me.recentBets} />
      {state.history.length > 0 && (
        <div>
          <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Recent rounds</h3>
          <ul className="space-y-1 text-xs">
            {state.history.slice(0, 6).map((h, i) => (
              <li key={i} className="truncate">
                <span className="text-brass-light">{h.game}</span> {h.text}
                {h.winners?.length ? <span className="text-emerald-text"> — {h.winners.join(', ')}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-col">
        <h3 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Table talk</h3>
        <div className="max-h-[320px] min-h-[140px] flex-1 space-y-1.5 overflow-y-auto rounded-xl bg-black/30 p-2 text-sm" aria-live="polite">
          {log.map((e) => (
            <div key={e.id} className={`leading-snug ${KIND_STYLE[e.kind] || ''}`}>
              {e.kind === 'chat' ? (
                <span className="flex items-start gap-1.5">
                  <Avatar id={e.avatar} size={18} />
                  <span>
                    <b className="text-brass-light">{e.name}:</b> {e.text}
                  </span>
                </span>
              ) : (
                e.text
              )}
            </div>
          ))}
          <div ref={endRef} />
        </div>
        <form onSubmit={submit} className="mt-2 flex gap-2">
          <input className="input" maxLength={140} value={text} onChange={(e) => setText(e.target.value)} placeholder="Say something to the table…" aria-label="Chat message" />
          <button type="submit" className="btn btn-ghost px-3">Send</button>
        </form>
      </div>
      <p className="text-[11px] text-muted">Buy-in ${state.settings.buyInDollars} • up to {state.settings.maxRebuys} rebuys • min bet {state.minBet}{state.maxBet ? ` • max ${state.maxBet}/round` : ''}</p>
      <span className="hidden">{fmt(0)}</span>
    </section>
  );
}
