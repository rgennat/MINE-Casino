import { useEffect, useRef, useState } from 'react';
import { Dices, Undo2 } from 'lucide-react';
import { AVATARS, Avatar, ChipSelector, MiniStack, Popover, fmt, useElementWidth } from '../components/ui.jsx';

const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };

function Die({ value, rolling, landing, idx }) {
  return (
    <div
      className={`grid h-11 w-11 grid-cols-3 grid-rows-3 gap-0.5 rounded-lg bg-[#f8fafc] p-1.5 shadow-2 ${rolling ? 'anim-dice-roll' : landing ? 'anim-dice-land' : ''}`}
      style={{ '--dx': idx ? '6px' : '-6px', animationDelay: rolling ? `${idx * -90}ms` : undefined }}
      aria-label={rolling ? 'Die rolling' : `Die showing ${value}`}
      data-value={rolling ? undefined : value}
    >
      {Array.from({ length: 9 }).map((_, i) => (
        <span key={i} className={`rounded-full ${PIPS[value]?.includes(i) ? 'bg-[#111827]' : ''}`} />
      ))}
    </div>
  );
}

/** Betting zone showing each player's stack in their avatar colour, with a hover/tap popover. */
function Zone({ label, sub, bets, players, onClick, disabled, className = '', style, mine }) {
  const byPlayer = {};
  for (const b of bets) byPlayer[b.playerId] = (byPlayer[b.playerId] || 0) + b.amount;
  const entries = Object.entries(byPlayer);
  const playerOf = (pid) => players.find((p) => p.id === pid);
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      style={style}
      className={`relative flex min-h-[52px] w-full min-w-0 flex-col items-center justify-center rounded-lg border px-1 pb-4 pt-1.5 text-center transition-colors hover:bg-[rgba(255,255,255,0.06)] disabled:cursor-default disabled:hover:bg-transparent ${mine ? 'border-gold bg-[rgba(217,181,90,0.12)]' : 'border-[rgba(240,232,210,0.55)]'} ${className}`}
      aria-label={`${label}${sub ? `, ${sub}` : ''}`}
    >
      <span className="text-[13px] font-semibold uppercase leading-tight tracking-wide text-white">{label}</span>
      {sub && <span className="mt-0.5 text-[10px] font-medium leading-tight text-[#d1fae5]">{sub}</span>}
      {entries.length > 0 && (
        <span className="absolute -bottom-2.5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-0.5">
          {entries.slice(0, 4).map(([pid, amt]) => (
            <Popover
              key={pid}
              content={
                <>
                  <b>{playerOf(pid)?.name || 'Player'}</b>: {fmt(amt)} chips
                </>
              }
            >
              <MiniStack amount={amt} size={22} color={AVATARS[playerOf(pid)?.avatar]?.bg} drop />
            </Popover>
          ))}
          {entries.length > 4 && <span className="rounded bg-[rgba(0,0,0,0.7)] px-1 text-[10px] text-white">+{entries.length - 4}</span>}
        </span>
      )}
    </button>
  );
}

const POINTS = [4, 5, 6, 8, 9, 10];
const POINT_ODDS = { 4: '9 to 5', 10: '9 to 5', 5: '7 to 5', 9: '7 to 5', 6: '7 to 6', 8: '7 to 6' };

export default function Craps({ state, me, send }) {
  const game = state.game;
  const [chip, setChip] = useState(25);
  const [ref, width] = useElementWidth();
  const rolling = game.phase === 'rolling';
  const [tumbleFaces, setTumbleFaces] = useState(game.dice);
  const [landing, setLanding] = useState(false);
  const landedRoll = useRef(game.lastRoll?.rollId ?? game.rollId);
  const open = game.phase === 'open';
  const isShooter = game.shooterId === me.id;
  const shooter = state.players.find((p) => p.id === game.shooterId);
  const point = game.point;
  const wide = width >= 640;

  // The server only reveals the dice when the roll resolves, so tumble random faces until then and
  // land on game.dice — the faces shown at rest are always the server's roll.
  useEffect(() => {
    if (!rolling) return;
    const face = () => 1 + Math.floor(Math.random() * 6);
    const id = setInterval(() => setTumbleFaces([face(), face()]), 90);
    return () => clearInterval(id);
  }, [rolling]);

  const resolvedId = game.lastRoll?.rollId;
  useEffect(() => {
    if (rolling || resolvedId == null || resolvedId === landedRoll.current) return;
    landedRoll.current = resolvedId;
    setLanding(true);
    const id = setTimeout(() => setLanding(false), 450);
    return () => clearTimeout(id);
  }, [rolling, resolvedId]);
  const shownDice = rolling ? tumbleFaces : game.dice;

  const betsOn = (type, number = null) => game.bets.filter((b) => b.type === type && (number == null || b.number === number));
  const mineOn = (type, number = null) => betsOn(type, number).some((b) => b.playerId === me.id);
  const place = (type, number = null) => send('craps:bet', { type, number, amount: chip });
  const myTotal = game.bets.filter((b) => b.playerId === me.id).reduce((a, b) => a + b.amount, 0);
  const zone = (key, props) => <Zone key={key} players={state.players} disabled={!open} {...props} />;

  const pointBoxes = POINTS.map((n) => (
    <div key={n} className="relative min-w-0">
      {zone(n, {
        label: n === 6 ? 'Six' : n === 9 ? 'Nine' : String(n),
        sub: `Place ${POINT_ODDS[n]}`,
        bets: [...betsOn('place', n), ...game.bets.filter((b) => (b.type === 'come' || b.type === 'dontCome') && b.number === n)],
        mine: mineOn('place', n),
        onClick: () => place('place', n),
        className: wide ? 'min-h-[76px] w-full' : 'min-h-[64px] w-full',
      })}
      <span
        className={`pointer-events-none absolute -top-1.5 right-1 flex h-6 w-6 items-center justify-center rounded-full border text-[9px] font-black ${point === n ? 'border-[#111827] bg-white text-[#111827]' : 'border-[#4b5563] bg-[#111827] text-[#d1d5db]'}`}
        aria-label={point === n ? `Puck on ${n}` : undefined}
        aria-hidden={point === n ? undefined : true}
      >
        {point === n ? 'ON' : 'OFF'}
      </span>
    </div>
  ));
  const come = zone('come', { label: 'Come', sub: point ? 'Open' : 'After a point', bets: betsOn('come').filter((b) => !b.number), mine: mineOn('come'), onClick: () => place('come') });
  const dontCome = zone('dontCome', { label: "Don't Come", sub: 'Bar 12', bets: betsOn('dontCome').filter((b) => !b.number), mine: mineOn('dontCome'), onClick: () => place('dontCome') });
  const field = zone('field', { label: 'Field', sub: '2, 3, 4, 9, 10, 11, 12 · 2 pays 2 · 12 pays 3', bets: betsOn('field'), mine: mineOn('field'), onClick: () => place('field') });
  const any7 = zone('any7', { label: 'Any 7', sub: '4 to 1', bets: betsOn('any7'), mine: mineOn('any7'), onClick: () => place('any7') });
  const hards = [4, 6, 8, 10].map((n) => zone(`hard${n}`, { label: `Hard ${n}`, sub: n === 6 || n === 8 ? '9 to 1' : '7 to 1', bets: betsOn('hard', n), mine: mineOn('hard', n), onClick: () => place('hard', n) }));
  const dontPass = zone('dontPass', { label: "Don't Pass Bar", sub: 'Bar 12', bets: betsOn('dontPass'), mine: mineOn('dontPass'), onClick: () => place('dontPass') });
  const pass = zone('pass', { label: 'Pass Line', sub: point ? 'Riding the point' : '7 or 11 wins · 2, 3, 12 lose', bets: betsOn('pass'), mine: mineOn('pass'), onClick: () => place('pass'), className: 'min-h-[60px] border-2' });

  return (
    <div className="panel p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="heading text-xl">Craps</h2>
        <div className="flex min-w-0 items-center gap-2 rounded-full border border-line bg-surface-2 py-1 pl-1 pr-1">
          <Avatar id={shooter?.avatar} size={26} />
          <span className="min-w-0 truncate text-xs">
            Shooter <b className="text-ink">{shooter?.name || '—'}</b>
          </span>
          <span className="shrink-0 rounded-full bg-gold-soft px-2 py-0.5 text-[11px] font-semibold text-gold">Points made {game.pointsMade}</span>
        </div>
      </div>

      <div className="mb-3 grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-start sm:gap-4">
          <ChipSelector value={chip} onChange={setChip} noMax={state.noMaxBets} />
          <span className="text-sm text-ink-muted">
            My action <b className="text-gold tabular">{fmt(myTotal)}</b>
            {state.maxBet ? <span> / {state.maxBet}</span> : null}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex gap-2" aria-live="polite" data-testid="craps-dice" data-rolling={rolling || undefined}>
            <Die value={shownDice[0]} rolling={rolling} landing={landing} idx={0} />
            <Die value={shownDice[1]} rolling={rolling} landing={landing} idx={1} />
          </div>
          <button type="button" className="btn btn-primary flex-1 sm:min-w-[128px] sm:flex-none" disabled={!open || !isShooter || game.bets.length === 0} onClick={() => send('craps:roll')}>
            <Dices size={18} aria-hidden="true" />
            {game.phase === 'rolling' ? 'Rolling…' : isShooter ? 'Roll Dice' : 'Shooter rolls'}
          </button>
          <button type="button" className="btn btn-secondary w-11 shrink-0 px-0" disabled={!open || !myTotal} onClick={() => send('craps:clear')} aria-label="Take Down My Bets" title="Take Down My Bets">
            <Undo2 size={16} />
          </button>
        </div>
      </div>
      <p className="mb-2 text-center text-sm text-ink-muted">
        {game.lastRoll ? (
          <>
            Last roll <b className="text-ink">{game.lastRoll.sum}</b>
            {game.lastRoll.pointMade ? ' · point made' : game.lastRoll.sevenOut ? ' · seven out' : ''} ·{' '}
          </>
        ) : null}
        {point ? (
          <>
            Point is <b className="text-gold">{point}</b>
          </>
        ) : (
          'Come-out roll'
        )}
      </p>

      <div ref={ref} className="felt p-2.5 pb-4 sm:p-3 sm:pb-5" data-testid="craps-table" data-layout={width ? (wide ? 'wide' : 'stacked') : 'pending'}>
        {width > 0 &&
          (wide ? (
            <div className="space-y-4">
              <div className="grid grid-cols-6 gap-2">{pointBoxes}</div>
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] gap-2">
                <div className="grid gap-3">
                  {come}
                  {dontCome}
                </div>
                <div className="grid gap-3">
                  {field}
                  <div className="grid grid-cols-5 gap-1.5">
                    {any7}
                    {hards}
                  </div>
                </div>
              </div>
              <div className="grid gap-3">
                {dontPass}
                {pass}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-x-2 gap-y-4">{pointBoxes}</div>
              <div className="grid grid-cols-2 gap-2">
                {come}
                {dontCome}
              </div>
              {field}
              <div className="grid grid-cols-2 gap-x-2 gap-y-4">
                {hards}
                <div className="col-span-2">{any7}</div>
              </div>
              {dontPass}
              {pass}
            </div>
          ))}
      </div>
      <p className="mt-3 text-xs text-ink-muted">
        Place, Field, Any 7 and Hardways are off on the come-out roll. Come bets move to their number. Contract bets ride until they win or lose. Take Down returns only bets you can still pull. Tap a chip stack to see whose it is.
      </p>
    </div>
  );
}
