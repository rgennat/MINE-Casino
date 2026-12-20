import { memo, useEffect, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { Avatar, Popover, signed } from './ui.jsx';
import { COLOR_HEX, numberColor } from '../lib/roulette.js';
import { ActiveBetsPanel } from './ActiveBets.jsx';

const OUTCOME_STYLE = { W: 'bg-[#15803d] text-white', L: 'bg-[#b91c1c] text-white', P: 'bg-[#475569] text-white' };

export const LastTen = memo(function LastTen({ bets, singleRow = false }) {
  const ordered = [...bets].reverse();
  const net = bets.reduce((a, b) => a + b.net, 0);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h3 className="section-title">Last 10 Bets</h3>
        <span className={`text-sm font-semibold tabular ${net > 0 ? 'text-success' : net < 0 ? 'text-danger' : 'text-ink-muted'}`}>Net: {signed(net)}</span>
      </div>
      <div className={singleRow && ordered.length ? 'grid grid-cols-10 gap-1' : 'flex flex-wrap gap-1.5'} data-testid="last-ten">
        {ordered.length === 0 && <span className="text-xs text-ink-muted">Your settled bets will appear here.</span>}
        {ordered.map((b) => (
          <Popover
            key={b.id}
            className={singleRow ? 'min-w-0' : ''}
            content={
              <>
                <b>{b.game}</b> · {b.label} · <b>{signed(b.net)}</b> chips
              </>
            }
          >
            <span className={`flex items-center justify-center rounded-lg text-xs font-bold ${singleRow ? 'aspect-square w-full max-w-[32px]' : 'h-8 w-8'} ${OUTCOME_STYLE[b.outcome]}`} aria-label={`${b.outcome === 'W' ? 'Win' : b.outcome === 'L' ? 'Loss' : 'Push'}: ${b.game} ${b.label} ${signed(b.net)}`}>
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
    const text = { idle: 'Waiting for players', betting: 'Bets open', closed: 'Bets locked. Wheel spins in a moment.', spinning: 'Ball in play. No more bets.', results: `Result: ${g.result}` }[g.phase];
    return (
      <div>
        <p className="text-sm">{text}</p>
        {g.history.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {g.history.map((n, i) => (
              <span key={i} className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold text-white" style={{ background: COLOR_HEX[numberColor(n)] }}>
                {n}
              </span>
            ))}
          </div>
        )}
      </div>
    );
  }
  if (state.mode === 'blackjack' && g) {
    const text = { idle: 'Waiting for players', betting: 'Place your bets', dealing: 'Dealing', insurance: 'Insurance offered', playing: 'Players acting', dealer: 'Dealer playing', results: 'Hand settled' }[g.phase];
    return (
      <p className="text-sm">
        {text}
        {g.phase !== 'betting' && g.phase !== 'idle' ? ` · Dealer ${g.dealer.total}` : ''}
      </p>
    );
  }
  if (state.mode === 'craps' && g) {
    const shooter = state.players.find((p) => p.id === g.shooterId);
    return (
      <div className="text-sm">
        <p>
          {g.point ? `Point is ${g.point}` : 'Come-out roll'} · Last roll {g.dice[0]} + {g.dice[1]}
        </p>
        <p className="text-ink-muted">
          Shooter: {shooter?.name || '—'} · Points made: {g.pointsMade}
        </p>
      </div>
    );
  }
  return <p className="text-sm text-ink-muted">{state.mode === 'podium' ? 'The night is over.' : 'Waiting in the lounge.'}</p>;
}

const KIND_STYLE = {
  dealer: 'text-ink-muted italic',
  pit: 'text-gold',
  win: 'text-success font-medium',
  system: 'text-ink-faint text-xs',
  chat: 'text-ink',
};

export default function BetsLog({ state, me, log, send, mobile = false }) {
  const [text, setText] = useState('');
  const boxRef = useRef(null);
  useEffect(() => {
    const el = boxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log.length]);

  async function submit(e) {
    e.preventDefault();
    if (!text.trim()) return;
    const res = await send('chat:send', { text });
    if (res.ok) setText('');
  }

  return (
    <section className="panel flex flex-col divide-y divide-[var(--border)]" aria-label="Bets and log">
      {mobile && (
        <div className="p-3">
          <LastTen bets={me.recentBets} singleRow />
        </div>
      )}
      <div className="p-3">
        <h2 className="heading mb-1 text-lg">Round</h2>
        <RoundStatus state={state} />
      </div>
      <div className="p-3">
        <ActiveBetsPanel state={state} me={me} />
      </div>
      {!mobile && (
        <div className="p-3">
          <LastTen bets={me.recentBets} />
        </div>
      )}
      {state.history.length > 0 && (
        <div className="p-3">
          <h3 className="section-title mb-2">Recent rounds</h3>
          <ul className="space-y-1 text-xs">
            {state.history.slice(0, 6).map((h, i) => (
              <li key={i} className="truncate">
                <span className="font-semibold text-gold">{h.game}</span> <span className="text-ink-muted">{h.text}</span>
                {h.winners?.length ? <span className="text-success"> · {h.winners.join(', ')}</span> : null}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="flex flex-col p-3">
        <h3 className="section-title mb-2">Table talk</h3>
        <div ref={boxRef} className="h-[260px] space-y-1.5 overflow-y-auto rounded-xl bg-bg p-2.5 text-sm" aria-live="polite">
          {log.map((e) => (
            <div key={e.id} className={`leading-snug ${KIND_STYLE[e.kind] || ''}`}>
              {e.kind === 'chat' ? (
                <span className="flex items-start gap-1.5">
                  <Avatar id={e.avatar} size={18} className="mt-0.5" />
                  <span className="min-w-0 break-words">
                    <b className="text-gold">{e.name}</b> {e.text}
                  </span>
                </span>
              ) : (
                e.text
              )}
            </div>
          ))}
        </div>
        <form onSubmit={submit} className="mt-2 flex gap-2">
          <input className="input" maxLength={140} value={text} onChange={(e) => setText(e.target.value)} placeholder="Message the table" aria-label="Chat message" />
          <button type="submit" className="btn btn-secondary w-11 shrink-0 px-0" aria-label="Send">
            <Send size={16} />
          </button>
        </form>
        <p className="mt-3 text-[11px] text-ink-faint">
          Buy-in ${state.settings.buyInDollars} · up to {state.settings.maxRebuys} rebuys · min bet {state.minBet}
          {state.maxBet ? ` · max ${state.maxBet}/round` : ''}
        </p>
      </div>
    </section>
  );
}
