import { useMemo, useState } from 'react';
import { Avatar, ChipSelector, Countdown, MiniStack, PlayingCard, fmt } from '../components/ui.jsx';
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

function CardRow({ cards, revealed, size = '', flipLast = false }) {
  return (
    <div className="flex -space-x-3">
      {cards.map((c, i) =>
        c.i < revealed ? (
          <PlayingCard key={c.i} card={c} size={size} className={`${c.hidden ? '' : 'anim-deal'} ${flipLast && i === cards.length - 1 && !c.hidden ? 'anim-flip' : ''}`} style={{ zIndex: i }} />
        ) : null,
      )}
    </div>
  );
}

function outcomeLabel(h) {
  if (!h.outcome) return null;
  return { blackjack: 'Blackjack!', win: 'Win', push: 'Push', lose: 'Lose', bust: 'Bust' }[h.outcome];
}

function Seat({ seat, player, game, revealed, isTurn, isMe, compact }) {
  const size = compact ? 'pcard-sm' : '';
  return (
    <div className={`relative flex flex-col items-center rounded-2xl border px-2 pb-2 pt-1 ${isTurn ? 'turn-glow border-brass' : 'border-white/10'} ${isMe ? 'bg-brass/10' : 'bg-black/25'}`}>
      <div className="flex items-center gap-1.5 text-xs font-semibold">
        <Avatar id={player?.avatar} size={compact ? 20 : 24} />
        <span className="max-w-[90px] truncate">{player?.name || 'Player'}</span>
        {isMe && <span className="text-brass-light">(you)</span>}
      </div>
      <div className="mt-1 flex gap-2">
        {seat.hands.map((h, hi) => {
          const active = isTurn && game.turn?.handIndex === hi;
          const label = outcomeLabel(h);
          return (
            <div key={hi} className={`flex flex-col items-center rounded-lg px-1 ${active ? 'bg-brass/15 ring-1 ring-brass' : ''}`}>
              <CardRow cards={h.cards} revealed={revealed} size={size} />
              <div className="mt-1 flex items-center gap-1 text-xs">
                <span className={`rounded px-1.5 font-bold ${h.total > 21 ? 'bg-crimson text-white' : 'bg-black/50 text-ivory'}`}>{h.cards.every((c) => c.i < revealed) ? h.total : '…'}</span>
                <MiniStack amount={h.bet} size={22} />
                {h.doubled && <span className="text-[10px] text-brass-light">2×</span>}
              </div>
              {label && <span className={`text-[11px] font-bold ${h.outcome === 'win' || h.outcome === 'blackjack' ? 'text-emerald-text' : h.outcome === 'push' ? 'text-muted' : 'text-crimson-text'}`}>{label}</span>}
            </div>
          );
        })}
      </div>
      {seat.insurance > 0 && <span className="mt-0.5 text-[10px] text-brass-light">Insured {seat.insurance}</span>}
    </div>
  );
}

function InsurancePrompt({ game, me, send, offset }) {
  const seat = game.seats.find((s) => s.playerId === me.id);
  const max = seat ? Math.floor(seat.originalBet / 2) : 0;
  return (
    <div className="anim-banner mx-auto my-3 max-w-md rounded-2xl border-2 border-brass bg-obsidian/90 p-4 text-center shadow-brass" role="dialog" aria-label="Insurance offer">
      <p className="font-display text-xl font-bold text-brass-light">Dealer shows an Ace — Insurance?</p>
      <div className="my-2">
        <Countdown endsAt={game.phaseEndsAt} totalMs={game.phaseMs} offset={offset} />
      </div>
      {!seat ? (
        <p className="text-sm text-muted">You're sitting this hand out.</p>
      ) : seat.insuranceDecided ? (
        <p className="text-sm text-muted">{seat.insurance ? `Insured for ${seat.insurance}.` : 'No insurance.'} Waiting for the table…</p>
      ) : (
        <div className="flex justify-center gap-2">
          <button type="button" className="btn btn-primary" disabled={max <= 0 || me.chips < max} onClick={() => send('bj:insurance', { amount: max })}>
            Insure {max}
          </button>
          <button type="button" className="btn btn-ghost" onClick={() => send('bj:insurance', { amount: 0 })}>
            No Thanks
          </button>
        </div>
      )}
    </div>
  );
}

function Actions({ game, me, send, offset, mySeat, className = '' }) {
  const myTurn = game.phase === 'playing' && game.turn?.playerId === me.id;
  const hand = myTurn ? mySeat?.hands[game.turn.handIndex] : null;
  const canDouble = hand && hand.cards.length === 2 && !hand.splitAces && me.chips >= hand.bet;
  const canSplit = hand && mySeat.hands.length === 1 && hand.canSplit && me.chips >= hand.bet;
  const act = (action) => send('bj:action', { action });
  return (
    <div className={`rounded-2xl border border-brass/40 bg-obsidian/85 p-3 ${className}`}>
      {myTurn ? (
        <>
          <Countdown endsAt={game.turnEndsAt} totalMs={game.turnMs} offset={offset} label={mySeat.hands.length > 1 ? `Hand ${game.turn.handIndex + 1}` : 'Your move'} />
          <div className="mt-2 grid grid-cols-4 gap-2">
            <button type="button" className="btn btn-felt text-base" onClick={() => act('hit')}>Hit</button>
            <button type="button" className="btn btn-primary text-base" onClick={() => act('stand')}>Stand</button>
            <button type="button" className="btn btn-ghost" disabled={!canDouble} onClick={() => act('double')}>Double</button>
            <button type="button" className="btn btn-ghost" disabled={!canSplit} onClick={() => act('split')}>Split</button>
          </div>
        </>
      ) : (
        <p className="py-2 text-center text-sm text-muted">
          {game.phase === 'playing' && game.turn
            ? 'Waiting for the other players…'
            : game.phase === 'dealer'
              ? 'Dealer is playing the hand…'
              : game.phase === 'dealing'
                ? 'Cards are flying…'
                : game.phase === 'results'
                  ? 'Hand settled — next bets open shortly.'
                  : mySeat
                    ? 'Your bet is in. Good luck!'
                    : 'Place a bet to join the next hand.'}
        </p>
      )}
    </div>
  );
}

export default function Blackjack({ state, me, send, offset }) {
  const game = state.game;
  const [chip, setChip] = useState(25);
  const revealed = useDealReveal(game);
  const betting = game.phase === 'betting';
  const myBet = game.bets[me.id] || 0;
  const mySeat = game.seats.find((s) => s.playerId === me.id);
  const playerOf = (id) => state.players.find((p) => p.id === id);
  const dealerRevealed = game.dealer.cards.filter((c) => c.i < revealed).length;

  // Always render all 10 seats; players fill them in join order.
  const seats = useMemo(() => {
    const dealt = new Map(game.seats.map((s) => [s.playerId, s]));
    return Array.from({ length: 10 }, (_, i) => {
      const p = state.players[i];
      if (!p) return { empty: true, seatNo: i + 1 };
      if (!betting && dealt.has(p.id)) return dealt.get(p.id);
      return { playerId: p.id, hands: [{ cards: [], bet: betting ? game.bets[p.id] || 0 : 0, total: 0 }], insurance: 0, bettingOnly: true, sittingOut: !betting };
    });
  }, [betting, game, state.players]);

  const others = seats.filter((s) => s.playerId && s.playerId !== me.id);
  const mine = seats.find((s) => s.playerId === me.id);

  const dealerBlock = (
    <div className="flex flex-col items-center">
      <div className="text-xs font-semibold uppercase tracking-[0.25em] text-brass-light">Dealer {dealerRevealed > 0 && game.dealer.total ? `• ${game.dealer.total}${game.dealer.holeHidden ? ' + ?' : ''}` : ''}</div>
      <div className="mt-1 min-h-[76px]">
        <CardRow cards={game.dealer.cards} revealed={revealed} flipLast />
      </div>
      <div className="mt-1 h-4 w-24 rounded-sm border border-brass/40 bg-black/30" aria-hidden="true" title="Dealing shoe" />
    </div>
  );

  const betControls = betting && (
    <div className="rounded-2xl border border-brass/40 bg-obsidian/85 p-3">
      <Countdown endsAt={game.phaseEndsAt} totalMs={game.phaseMs} offset={offset} label="Bets close" />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <ChipSelector value={chip} onChange={setChip} noMax={state.noMaxBets} />
        <button type="button" className="btn btn-primary" onClick={() => send('bj:bet', { amount: chip })}>
          Bet {chip}
        </button>
        <button type="button" className="btn btn-ghost" disabled={!myBet} onClick={() => send('bj:clear')}>
          Clear
        </button>
        <span className="ml-auto text-sm">
          My bet: <b className="text-brass-light">{fmt(myBet)}</b>
          {state.maxBet ? <span className="text-muted"> / {state.maxBet}</span> : null}
        </span>
      </div>
    </div>
  );

  return (
    <div className="card-panel felt-surface relative rounded-2xl p-3 sm:p-4">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3">
        <h2 className="shrink-0 font-display text-xl font-bold text-brass-light">Blackjack</h2>
        <span className="text-right text-xs text-[#d9e6dc]">Blackjack pays 3:2 • Dealer stands on all 17s • Shoe {game.shoeCount}</span>
      </div>

      {/* Desktop: staggered two-row pit */}
      <div className="hidden lg:block">
        {dealerBlock}
        <div className="mx-auto mt-4 grid max-w-4xl grid-cols-5 gap-3">
          {seats.slice(0, 5).map((s, i) => (
            <div key={s.playerId || `e${i}`} style={{ marginTop: [28, 10, 0, 10, 28][i] }}>
              <SeatOrEmpty seat={s} {...{ game, revealed, me, playerOf }} />
            </div>
          ))}
        </div>
        <div className="mx-auto mt-3 grid max-w-3xl grid-cols-5 gap-3">
          {seats.slice(5, 10).map((s, i) => (
            <div key={s.playerId || `e${i}`} style={{ marginTop: [22, 8, 0, 8, 22][i] }}>
              <SeatOrEmpty seat={s} {...{ game, revealed, me, playerOf }} />
            </div>
          ))}
        </div>
        <div className="mx-auto mt-4 max-w-xl">
          {game.phase === 'insurance' && <InsurancePrompt game={game} me={me} send={send} offset={offset} />}
          {betControls}
          {!betting && game.phase !== 'idle' && <Actions game={game} me={me} send={send} offset={offset} mySeat={mySeat} />}
        </div>
      </div>

      {/* Mobile: pit strip on top, my hand + actions pinned at the bottom */}
      <div className="lg:hidden">
        {dealerBlock}
        <div className="scroll-x -mx-3 mt-3 flex gap-2 px-3 pb-2" aria-label="Other players">
          {others.map((s) => (
            <div key={s.playerId} className="shrink-0">
              <SeatOrEmpty seat={s} compact {...{ game, revealed, me, playerOf }} />
            </div>
          ))}
          {others.length === 0 && <p className="text-xs text-[#d9e6dc]">No other players seated yet.</p>}
        </div>
        {game.phase === 'insurance' && <InsurancePrompt game={game} me={me} send={send} offset={offset} />}
        <div className="sticky bottom-[64px] z-30 mt-3 space-y-2">
          {mine && !betting && (
            <div className="flex justify-center">
              <Seat seat={mine} player={me} game={game} revealed={revealed} isTurn={game.turn?.playerId === me.id} isMe />
            </div>
          )}
          {betControls}
          {!betting && game.phase !== 'idle' && <Actions game={game} me={me} send={send} offset={offset} mySeat={mySeat} />}
        </div>
      </div>
    </div>
  );
}

function SeatOrEmpty({ seat, game, revealed, me, playerOf, compact }) {
  if (seat.empty) {
    return (
      <div className="flex min-h-[64px] flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 text-[11px] uppercase tracking-wider text-white/40">
        Seat {seat.seatNo}
      </div>
    );
  }
  if (seat.sittingOut) {
    const p = playerOf(seat.playerId);
    return (
      <div className="flex flex-col items-center rounded-2xl border border-white/10 bg-black/25 px-2 py-2 opacity-70">
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <Avatar id={p?.avatar} size={compact ? 20 : 24} />
          <span className="max-w-[90px] truncate">{p?.name}</span>
        </div>
        <div className="mt-2 text-[11px] text-muted">sitting out</div>
      </div>
    );
  }
  if (seat.bettingOnly) {
    const p = playerOf(seat.playerId);
    return (
      <div className={`flex flex-col items-center rounded-2xl border px-2 py-2 ${seat.playerId === me.id ? 'border-brass/70 bg-brass/10' : 'border-white/10 bg-black/25'}`}>
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <Avatar id={p?.avatar} size={compact ? 20 : 24} />
          <span className="max-w-[90px] truncate">{p?.name}</span>
        </div>
        <div className="mt-2 flex h-8 items-center">{seat.hands[0].bet ? <MiniStack amount={seat.hands[0].bet} size={28} drop /> : <span className="text-[11px] text-muted">no bet</span>}</div>
      </div>
    );
  }
  return <Seat seat={seat} player={playerOf(seat.playerId)} game={game} revealed={revealed} isTurn={game.turn?.playerId === seat.playerId} isMe={seat.playerId === me.id} compact={compact} />;
}
