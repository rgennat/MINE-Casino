import { useMemo, useState } from 'react';
import { Hand, Layers, ShieldCheck, ShieldQuestion, Split, Trash2 } from 'lucide-react';
import { Avatar, ChipSelector, Countdown, MiniStack, PlayingCard, fmt, useElementWidth } from '../components/ui.jsx';
import { useNow } from '../lib/useClock.js';

const STAGGER = 160;
const dealStart = new Map();

/** Cards appear one at a time in deal order (by card index) while the server is in the dealing phase. */
function useDealReveal(game) {
  const dealing = game.phase === 'dealing';
  const now = useNow(dealing ? 50 : 1000);
  if (!dealing) return Infinity;
  if (!dealStart.has(game.roundId)) {
    dealStart.set(game.roundId, now);
    if (dealStart.size > 5) dealStart.delete(dealStart.keys().next().value);
  }
  return Math.floor((now - dealStart.get(game.roundId)) / STAGGER) + 1;
}

function CardRow({ cards, revealed, size = '', flipLast = false, overlap = '-space-x-3' }) {
  return (
    <div className={`flex ${overlap}`}>
      {cards.map((c, i) =>
        c.i < revealed ? (
          <PlayingCard key={c.i} card={c} size={size} className={`${c.hidden ? '' : 'anim-deal'} ${flipLast && i === cards.length - 1 && !c.hidden ? 'anim-flip' : ''}`} style={{ zIndex: i }} />
        ) : null,
      )}
    </div>
  );
}

const OUTCOME = {
  blackjack: ['Blackjack', 'bg-[#15803d] text-white'],
  win: ['Win', 'bg-[#15803d] text-white'],
  push: ['Push', 'bg-[#475569] text-white'],
  lose: ['Lose', 'bg-[#7f1d1d] text-red-100'],
  bust: ['Bust', 'bg-[#7f1d1d] text-red-100'],
};

/** Which players get a seat right now: everyone online, plus anyone offline whose hand has not settled. */
export function tableSeats(state) {
  const game = state.game;
  const betting = game.phase === 'betting' || game.phase === 'idle';
  const dealt = new Map(game.seats.map((s) => [s.playerId, s]));
  return state.players
    .filter((p) => {
      if (p.online) return true;
      if (betting) return (game.bets[p.id] || 0) > 0;
      return dealt.has(p.id) && game.phase !== 'results';
    })
    .map((p) => {
      if (betting) return { player: p, kind: 'betting', bet: game.bets[p.id] || 0 };
      if (dealt.has(p.id)) return { player: p, kind: 'dealt', seat: dealt.get(p.id) };
      return { player: p, kind: 'out' };
    });
}

function SeatShell({ player, isMe, isTurn, children, footer }) {
  return (
    <div
      className={`flex h-full min-w-0 flex-col items-center rounded-xl border px-1.5 pb-2 pt-1.5 ${isTurn ? 'turn-ring border-gold' : isMe ? 'border-gold' : 'border-[rgba(255,255,255,0.12)]'} ${isMe ? 'bg-[rgba(217,181,90,0.1)]' : 'bg-[rgba(0,0,0,0.22)]'} ${player.online ? '' : 'opacity-70'}`}
      data-testid="bj-seat"
      data-player={player.name}
    >
      <div className="flex w-full min-w-0 items-center justify-center gap-1.5 text-xs font-semibold">
        <Avatar id={player.avatar} size={22} />
        <span className="truncate">{isMe ? 'You' : player.name}</span>
      </div>
      <div className="flex w-full flex-1 flex-col items-center justify-center">{children}</div>
      {footer}
    </div>
  );
}

function BetTag({ amount, label = 'Bet' }) {
  if (!amount) return <span className="mt-1.5 text-[11px] text-ink-muted">No bet</span>;
  return (
    <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[rgba(0,0,0,0.45)] py-0.5 pl-0.5 pr-2 text-xs font-semibold text-white" data-testid="bj-bet">
      <MiniStack amount={amount} size={20} drop />
      {label} {fmt(amount)}
    </span>
  );
}

function Seat({ entry, game, revealed, meId, cardSize }) {
  const { player, kind } = entry;
  const isMe = player.id === meId;
  if (kind === 'betting') {
    return (
      <SeatShell player={player} isMe={isMe}>
        <BetTag amount={entry.bet} />
      </SeatShell>
    );
  }
  if (kind === 'out') {
    return (
      <SeatShell player={player} isMe={isMe}>
        <span className="mt-1.5 text-center text-[11px] leading-tight text-ink-muted">Sitting out until next hand</span>
      </SeatShell>
    );
  }
  const { seat } = entry;
  const isTurn = game.phase === 'playing' && game.turn?.playerId === player.id;
  return (
    <SeatShell
      player={player}
      isMe={isMe}
      isTurn={isTurn}
      footer={
        <div className="flex flex-wrap items-center justify-center gap-1">
          <BetTag amount={seat.wagered} />
          {seat.insurance > 0 && (
            <span className="mt-1.5 inline-flex items-center gap-0.5 rounded-full bg-[rgba(0,0,0,0.45)] px-1.5 py-0.5 text-[10px] font-semibold text-gold">
              <ShieldCheck size={11} aria-hidden="true" /> {seat.insurance}
            </span>
          )}
          {game.phase === 'insurance' && !seat.insuranceDecided && <span className="mt-1.5 text-[10px] text-ink-muted">deciding…</span>}
        </div>
      }
    >
      <div className="mt-1.5 flex flex-wrap justify-center gap-1.5">
        {seat.hands.map((h, hi) => {
          const active = isTurn && game.turn?.handIndex === hi;
          const shown = h.cards.every((c) => c.i < revealed);
          const out = h.outcome && OUTCOME[h.outcome];
          return (
            <div key={hi} className={`flex flex-col items-center rounded-lg p-0.5 ${active ? 'ring-2 ring-gold' : ''}`}>
              <CardRow cards={h.cards} revealed={revealed} size={cardSize} overlap={cardSize ? '-space-x-5' : '-space-x-6'} />
              <div className="mt-1 flex items-center gap-1">
                <span className={`rounded px-1.5 text-xs font-bold tabular ${h.total > 21 ? 'bg-[#b91c1c] text-white' : 'bg-[rgba(0,0,0,0.5)] text-white'}`}>{shown ? h.total : '…'}</span>
                {seat.hands.length > 1 && <span className="text-[10px] text-[#d1d5db] tabular">{h.bet}</span>}
                {h.doubled && <span className="rounded bg-[rgba(0,0,0,0.5)] px-1 text-[10px] font-bold text-gold">2×</span>}
                {out && <span className={`rounded px-1.5 text-[10px] font-bold ${out[1]}`}>{out[0]}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </SeatShell>
  );
}

/** Split n seats into balanced rows that fit the width, each row bowed like a table rail. */
function useSeatRows(count, width) {
  return useMemo(() => {
    if (!width || !count) return [];
    const minSeat = width < 520 ? 140 : 150;
    const perRowMax = Math.max(1, Math.min(5, Math.floor((width + 8) / (minSeat + 8))));
    const rows = Math.ceil(count / perRowMax);
    const per = Math.ceil(count / rows);
    const out = [];
    for (let r = 0, i = 0; r < rows; r++) {
      const n = Math.min(per, count - i);
      out.push({ start: i, n });
      i += n;
    }
    return { rows: out, per };
  }, [count, width]);
}

function InsuranceBar({ game, me, send, offset, mySeat }) {
  const max = mySeat ? Math.floor(mySeat.originalBet / 2) : 0;
  return (
    <div className="rounded-xl border border-gold bg-surface p-3" role="region" aria-label="Insurance offer" data-testid="insurance-bar">
      <div className="flex items-center gap-2">
        <ShieldQuestion size={18} className="shrink-0 text-gold" aria-hidden="true" />
        <p className="flex-1 text-sm font-semibold">Dealer shows an Ace. Insurance pays 2:1.</p>
      </div>
      <div className="mt-2">
        <Countdown endsAt={game.phaseEndsAt} totalMs={game.phaseMs} offset={offset} label="Decide" />
      </div>
      {!mySeat ? (
        <p className="mt-2 text-sm text-ink-muted">You're sitting this hand out.</p>
      ) : mySeat.insuranceDecided ? (
        <p className="mt-2 text-sm text-ink-muted">{mySeat.insurance ? `Insured for ${mySeat.insurance}.` : 'No insurance.'} Waiting for the table.</p>
      ) : (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <button type="button" className="btn btn-primary" disabled={max <= 0 || me.chips < max} onClick={() => send('bj:insurance', { amount: max })}>
            Insure {max}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => send('bj:insurance', { amount: 0 })}>
            No Thanks
          </button>
        </div>
      )}
    </div>
  );
}

function Actions({ game, me, send, offset, mySeat }) {
  const myTurn = game.phase === 'playing' && game.turn?.playerId === me.id;
  const hand = myTurn ? mySeat?.hands[game.turn.handIndex] : null;
  const canDouble = hand && hand.cards.length === 2 && !hand.splitAces && me.chips >= hand.bet;
  const canSplit = hand && mySeat.hands.length === 1 && hand.canSplit && me.chips >= hand.bet;
  const act = (action) => send('bj:action', { action });
  return (
    <div className={`rounded-xl border bg-surface p-3 ${myTurn ? 'border-gold' : 'border-line'}`}>
      {myTurn ? (
        <>
          <Countdown endsAt={game.turnEndsAt} totalMs={game.turnMs} offset={offset} label={mySeat.hands.length > 1 ? `Hand ${game.turn.handIndex + 1}` : 'Your move'} />
          <div className="mt-2 grid grid-cols-4 gap-2">
            <button type="button" className="btn btn-success px-1" onClick={() => act('hit')}>
              <Layers size={16} aria-hidden="true" className="hidden xs:block" /> Hit
            </button>
            <button type="button" className="btn btn-primary px-1" onClick={() => act('stand')}>
              <Hand size={16} aria-hidden="true" className="hidden xs:block" /> Stand
            </button>
            <button type="button" className="btn btn-secondary px-1" disabled={!canDouble} onClick={() => act('double')}>
              Double
            </button>
            <button type="button" className="btn btn-secondary px-1" disabled={!canSplit} onClick={() => act('split')}>
              <Split size={16} aria-hidden="true" className="hidden xs:block" /> Split
            </button>
          </div>
        </>
      ) : (
        <p className="py-1.5 text-center text-sm text-ink-muted">
          {game.phase === 'playing' && game.turn
            ? 'Waiting for the other players'
            : game.phase === 'dealer'
              ? 'Dealer is playing the hand'
              : game.phase === 'dealing'
                ? 'Dealing'
                : game.phase === 'results'
                  ? 'Hand settled. Next bets open shortly.'
                  : mySeat
                    ? 'Your bet is in. Good luck.'
                    : 'You are sitting out. Bet when the next hand opens.'}
        </p>
      )}
    </div>
  );
}

export default function Blackjack({ state, me, send, offset }) {
  const game = state.game;
  const [chip, setChip] = useState(25);
  const [ref, width] = useElementWidth();
  const revealed = useDealReveal(game);
  const betting = game.phase === 'betting';
  const myBet = game.bets[me.id] || 0;
  const mySeat = game.seats.find((s) => s.playerId === me.id);
  const dealerRevealed = game.dealer.cards.filter((c) => c.i < revealed).length;
  const seats = tableSeats(state);
  const layout = useSeatRows(seats.length, width);
  const cardSize = width && layout.per && width / layout.per < 190 ? 'pcard-sm' : '';
  const arcDepth = width < 520 ? 0 : 22;

  return (
    <div className="panel p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="heading text-xl">Blackjack</h2>
        <span className="text-xs text-ink-muted">Pays 3:2 · Dealer stands on 17 · Shoe {game.shoeCount}</span>
      </div>

      <div ref={ref} className="felt px-2 pb-3 pt-3 sm:px-4" data-testid="bj-table" data-seats={seats.length}>
        <div className="flex flex-col items-center">
          <div className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#e5e7eb]">
            Dealer{dealerRevealed > 0 && game.dealer.total ? ` · ${game.dealer.total}${game.dealer.holeHidden ? ' + ?' : ''}` : ''}
          </div>
          <div className="mt-1.5 flex min-h-[70px] items-center">
            <CardRow cards={game.dealer.cards} revealed={revealed} flipLast overlap="-space-x-4" />
          </div>
        </div>
        <div className="mx-auto my-3 h-px max-w-xs bg-[rgba(240,232,210,0.3)]" aria-hidden="true" />
        <div className="space-y-2">
          {layout.rows?.map(({ start, n }, r) => (
            <div key={r} className="grid gap-2" style={{ gridTemplateColumns: `repeat(${layout.per}, minmax(0, 1fr))` }}>
              {seats.slice(start, start + n).map((entry, i) => {
                const x = n > 1 ? (i / (n - 1)) * 2 - 1 : 0;
                const offsetPx = Math.round(arcDepth * (1 - x * x));
                const pad = layout.per - n;
                return (
                  <div key={entry.player.id} style={{ marginTop: offsetPx, gridColumn: i === 0 && pad ? `${Math.floor(pad / 2) + 1}` : undefined }}>
                    <Seat entry={entry} game={game} revealed={revealed} meId={me.id} cardSize={cardSize} />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      <div className={`mt-3 space-y-2 ${game.phase === 'playing' && game.turn?.playerId === me.id ? 'sticky bottom-[64px] z-30 lg:static' : ''}`}>
        {betting && (
          <div className="rounded-xl border border-line bg-surface p-3">
            <Countdown endsAt={game.phaseEndsAt} totalMs={game.phaseMs} offset={offset} label="Bets close" />
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
              <ChipSelector value={chip} onChange={setChip} noMax={state.noMaxBets} />
              <span className="text-sm text-ink-muted">
                My bet <b className="text-gold tabular">{fmt(myBet)}</b>
                {state.maxBet ? <span> / {state.maxBet}</span> : null}
              </span>
            </div>
            <div className="mt-2.5 grid grid-cols-[1fr_auto] gap-2">
              <button type="button" className="btn btn-primary" onClick={() => send('bj:bet', { amount: chip })}>
                Bet {chip}
              </button>
              <button type="button" className="btn btn-secondary" disabled={!myBet} onClick={() => send('bj:clear')} aria-label="Clear bet">
                <Trash2 size={16} aria-hidden="true" /> Clear
              </button>
            </div>
          </div>
        )}
        {game.phase === 'insurance' && <InsuranceBar game={game} me={me} send={send} offset={offset} mySeat={mySeat} />}
        {!betting && game.phase !== 'idle' && game.phase !== 'insurance' && <Actions game={game} me={me} send={send} offset={offset} mySeat={mySeat} />}
        {game.phase === 'idle' && <p className="rounded-xl border border-line bg-surface p-3 text-center text-sm text-ink-muted">Waiting for players.</p>}
      </div>
    </div>
  );
}
