import { useEffect, useRef, useState } from 'react';
import { Avatar, ChipSelector, MiniStack, Popover, fmt } from '../components/ui.jsx';

const PLAYER_COLORS = ['#2f6fd6', '#c8102e', '#1f8f4e', '#6d3bbd', '#d97706', '#0e7490', '#be185d', '#4d7c0f', '#7c3aed', '#b45309'];
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

function Die({ value, rolling, idx }) {
  return (
    <div
      className={`grid h-12 w-12 grid-cols-3 grid-rows-3 gap-0.5 rounded-lg bg-gradient-to-br from-white to-[#e6dfcc] p-1.5 shadow-float ${rolling ? 'anim-dice' : ''}`}
      style={{ '--dx': idx ? '90px' : '-90px', '--dy': '-50px' }}
      aria-label={`Die showing ${value}`}
    >
      {Array.from({ length: 9 }).map((_, i) => (
        <span key={i} className={`rounded-full ${PIPS[value]?.includes(i) ? 'bg-[#1c1f26]' : ''}`} />
      ))}
    </div>
  );
}

/** Betting zone with every player's chip stack and a hover/tap popover. */
function Zone({ label, sub, bets, players, onClick, disabled, className = '', style, mine, puck }) {
  const byPlayer = {};
  for (const b of bets) byPlayer[b.playerId] = (byPlayer[b.playerId] || 0) + b.amount;
  const entries = Object.entries(byPlayer);
  const colorOf = (pid) => PLAYER_COLORS[Math.max(0, players.findIndex((p) => p.id === pid)) % PLAYER_COLORS.length];
  const nameOf = (pid) => players.find((p) => p.id === pid)?.name || 'Player';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={style}
      className={`relative flex min-h-[52px] flex-col items-center justify-center rounded-md border-2 px-1 py-1 text-center transition-colors hover:bg-white/10 disabled:cursor-default ${mine ? 'border-brass-light bg-brass/10' : 'border-[#f4efe2]/70'} ${className}`}
      aria-label={`${label}${sub ? ` ${sub}` : ''}`}
    >
      <span className="font-display text-sm font-bold uppercase leading-tight tracking-wide text-[#f8f1d8] sm:text-base">{label}</span>
      {sub && <span className="text-[10px] font-semibold uppercase tracking-wider text-brass-light">{sub}</span>}
      {puck}
      {entries.length > 0 && (
        <span className="absolute -bottom-2 left-1/2 flex -translate-x-1/2 gap-0.5">
          {entries.slice(0, 5).map(([pid, amt]) => (
            <Popover
              key={pid}
              content={
                <>
                  <b>{nameOf(pid)}</b>: {fmt(amt)} chips
                </>
              }
            >
              <MiniStack amount={amt} size={24} color={colorOf(pid)} drop />
            </Popover>
          ))}
          {entries.length > 5 && <span className="rounded bg-black/60 px-1 text-[10px]">+{entries.length - 5}</span>}
        </span>
      )}
    </button>
  );
}

export default function Craps({ state, me, send, offset }) {
  const game = state.game;
  const [chip, setChip] = useState(25);
  const [rolling, setRolling] = useState(false);
  const lastRoll = useRef(game.rollId);
  const open = game.phase === 'open';
  const isShooter = game.shooterId === me.id;
  const shooter = state.players.find((p) => p.id === game.shooterId);
  const point = game.point;

  useEffect(() => {
    if (game.rollId !== lastRoll.current) {
      lastRoll.current = game.rollId;
      setRolling(true);
      const id = setTimeout(() => setRolling(false), 1250);
      return () => clearTimeout(id);
    }
  }, [game.rollId]);

  const betsOn = (type, number = null) => game.bets.filter((b) => b.type === type && (number == null || b.number === number));
  const mineOn = (type, number = null) => betsOn(type, number).some((b) => b.playerId === me.id);
  const place = (type, number = null) => send('craps:bet', { type, number, amount: chip });
  const myTotal = game.bets.filter((b) => b.playerId === me.id).reduce((a, b) => a + b.amount, 0);
  const zone = (props) => <Zone players={state.players} disabled={!open} {...props} />;

  return (
    <div className="card-panel felt-surface rounded-2xl p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold text-brass-light">Craps</h2>
        <div className="flex items-center gap-2 rounded-full border border-brass/50 bg-black/40 py-1 pl-1 pr-3">
          <Avatar id={shooter?.avatar} size={26} />
          <span className="text-xs font-semibold">
            Shooter: <b className="text-brass-light">{shooter?.name || '—'}</b>
          </span>
          <span className="rounded-full bg-brass px-2 text-xs font-bold text-[#1a1305]">Points made {game.pointsMade}</span>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <ChipSelector value={chip} onChange={setChip} noMax={state.noMaxBets} />
        <button type="button" className="btn btn-ghost text-xs" disabled={!open || !myTotal} onClick={() => send('craps:clear')}>
          Take Down My Bets
        </button>
        <span className="text-sm">
          My action: <b className="text-brass-light">{fmt(myTotal)}</b>
          {state.maxBet ? <span className="text-muted"> / {state.maxBet}</span> : null}
        </span>
        <div className="ml-auto flex items-center gap-3">
          <div className="flex gap-2" aria-live="polite">
            <Die value={game.dice[0]} rolling={rolling} idx={0} />
            <Die value={game.dice[1]} rolling={rolling} idx={1} />
          </div>
          <button type="button" className="btn btn-primary min-w-[120px] text-base" disabled={!open || !isShooter || game.bets.length === 0} onClick={() => send('craps:roll')}>
            {game.phase === 'rolling' ? 'Rolling…' : isShooter ? 'Roll Dice' : 'Shooter rolls'}
          </button>
        </div>
      </div>
      {game.lastRoll && (
        <p className="mb-2 text-center text-sm text-ivory">
          Last roll: <b>{game.lastRoll.sum}</b>
          {game.lastRoll.pointMade ? ' — point made!' : game.lastRoll.sevenOut ? ' — seven out' : ''} • {point ? `Point is ${point}` : 'Come-out roll'}
        </p>
      )}

      {/* Overhead felt with horizontal pan on small screens */}
      <div className="relative">
        <div className="pointer-events-none absolute inset-y-0 left-0 z-10 w-6 bg-gradient-to-r from-black/60 to-transparent lg:hidden" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-y-0 right-0 z-10 w-6 bg-gradient-to-l from-black/60 to-transparent lg:hidden" aria-hidden="true" />
        <div className="scroll-x rounded-2xl">
          <div className="rail min-w-[760px] rounded-[28px] p-3">
            <div className="rounded-[20px] bg-[#0d5234] p-3 shadow-[inset_0_0_40px_rgba(0,0,0,0.55)]">
              {/* Point boxes */}
              <div className="grid grid-cols-6 gap-2">
                {[4, 5, 6, 8, 9, 10].map((n) => (
                  <div key={n} className="relative">
                    {zone({
                      label: n === 6 ? 'SIX' : n === 9 ? 'NINE' : String(n),
                      sub: n === 4 || n === 10 ? '9 to 5' : n === 5 || n === 9 ? '7 to 5' : '7 to 6',
                      bets: [...betsOn('place', n), ...game.bets.filter((b) => (b.type === 'come' || b.type === 'dontCome') && b.number === n)],
                      mine: mineOn('place', n),
                      onClick: () => place('place', n),
                      className: 'min-h-[84px] pb-4',
                    })}
                    <span
                      className={`pointer-events-none absolute -top-2 right-1 flex h-7 w-7 items-center justify-center rounded-full border-2 text-[10px] font-black ${point === n ? 'border-white bg-white text-black' : 'border-black bg-black text-white'}`}
                      aria-label={point === n ? 'Puck ON' : 'Puck OFF'}
                    >
                      {point === n ? 'ON' : 'OFF'}
                    </span>
                  </div>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-[1fr_1.2fr] gap-2">
                <div className="grid gap-2">
                  {zone({ label: 'Come', sub: point ? 'open' : 'after point', bets: betsOn('come').filter((b) => !b.number), mine: mineOn('come'), onClick: () => place('come'), className: 'min-h-[64px] pb-3' })}
                  {zone({ label: "Don't Come", sub: 'bar 12', bets: betsOn('dontCome').filter((b) => !b.number), mine: mineOn('dontCome'), onClick: () => place('dontCome'), className: 'min-h-[56px] pb-3' })}
                </div>
                <div className="grid gap-2">
                  {zone({ label: 'Field', sub: '2 pays 2 • 12 pays 3', bets: betsOn('field'), mine: mineOn('field'), onClick: () => place('field'), className: 'min-h-[56px] pb-3' })}
                  <div className="grid grid-cols-5 gap-1.5">
                    {zone({ label: 'Any 7', sub: '4 to 1', bets: betsOn('any7'), mine: mineOn('any7'), onClick: () => place('any7'), className: 'pb-3' })}
                    {[4, 6, 8, 10].map((n) => (
                      <Zone key={n} players={state.players} disabled={!open} label={`Hard ${n}`} sub={n === 6 || n === 8 ? '9 to 1' : '7 to 1'} bets={betsOn('hard', n)} mine={mineOn('hard', n)} onClick={() => place('hard', n)} className="pb-3" />
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-4 grid gap-2">
                {zone({ label: "Don't Pass Bar", sub: 'bar 12', bets: betsOn('dontPass'), mine: mineOn('dontPass'), onClick: () => place('dontPass'), className: 'min-h-[52px] pb-3' })}
                {zone({ label: 'Pass Line', sub: point ? 'riding the point' : '7 or 11 wins • 2, 3, 12 lose', bets: betsOn('pass'), mine: mineOn('pass'), onClick: () => place('pass'), className: 'min-h-[64px] border-[3px] pb-3' })}
              </div>
            </div>
          </div>
        </div>
        <p className="mt-1 text-xs text-[#d9e6dc] lg:hidden">Swipe across the table to reach every box. Tap a chip stack to see whose it is.</p>
      </div>
      <p className="mt-2 text-xs text-[#d9e6dc]">
        Place, Field, Any 7 and Hardways are off on the come-out roll. Come bets move to their number; contract bets ride until they win or lose. “Take Down” returns only bets you can still pull.
      </p>
    </div>
  );
}
