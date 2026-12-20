import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { CopyPlus, RotateCcw, Trash2 } from 'lucide-react';
import { Avatar, ChipSelector, Countdown, MiniStack, fmt, signed, useElementWidth } from '../components/ui.jsx';
import { COLOR_HEX, COLOR_TEXT, WHEEL_SEQUENCE, numberColor } from '../lib/roulette.js';
import { usePrefersReducedMotion } from '../lib/useClock.js';
import { useMedia } from '../lib/useMedia.js';

const SEG = 360 / 37;
const SPIN_MS = 3500;

function polar(cx, cy, r, deg) {
  const a = ((deg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

function sectorPath(cx, cy, r0, r1, a0, a1) {
  const [x0, y0] = polar(cx, cy, r1, a0);
  const [x1, y1] = polar(cx, cy, r1, a1);
  const [x2, y2] = polar(cx, cy, r0, a1);
  const [x3, y3] = polar(cx, cy, r0, a0);
  return `M${x0} ${y0} A${r1} ${r1} 0 0 1 ${x1} ${y1} L${x2} ${y2} A${r0} ${r0} 0 0 0 ${x3} ${y3} Z`;
}

const WheelFace = memo(function WheelFace() {
  const uid = useId().replace(/:/g, '');
  const pockets = useMemo(
    () =>
      WHEEL_SEQUENCE.map((n, i) => {
        const [tx, ty] = polar(150, 150, 125, i * SEG);
        return { n, d: sectorPath(150, 150, 96, 142, i * SEG - SEG / 2, i * SEG + SEG / 2), tx, ty, rot: i * SEG };
      }),
    [],
  );
  return (
    <svg viewBox="0 0 300 300" className="h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id={`hub-${uid}`} cx="40%" cy="35%">
          <stop offset="0%" stopColor="#f1dc9c" />
          <stop offset="60%" stopColor="#c79c34" />
          <stop offset="100%" stopColor="#6b5216" />
        </radialGradient>
      </defs>
      <circle cx="150" cy="150" r="149" fill="#202634" />
      <circle cx="150" cy="150" r="143" fill="#12161e" stroke="#c79c34" strokeWidth="1.5" />
      {pockets.map((p) => (
        <g key={p.n}>
          <path d={p.d} fill={COLOR_HEX[numberColor(p.n)]} stroke="#3a4152" strokeWidth="0.75" />
          <text x={p.tx} y={p.ty} fill="#f8fafc" fontSize="9" fontWeight="600" fontFamily="Inter Variable, sans-serif" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${p.rot} ${p.tx} ${p.ty})`}>
            {p.n}
          </text>
        </g>
      ))}
      <circle cx="150" cy="150" r="95" fill="#0f5a3e" stroke="#c79c34" strokeWidth="1.25" />
      <circle cx="150" cy="150" r="70" fill="#0c4a33" />
      {[0, 45, 90, 135].map((a) => (
        <rect key={a} x="147.5" y="98" width="5" height="104" rx="2.5" fill="#c79c34" transform={`rotate(${a} 150 150)`} opacity="0.85" />
      ))}
      <circle cx="150" cy="150" r="22" fill={`url(#hub-${uid})`} />
    </svg>
  );
});

function Wheel({ game, size }) {
  const reduced = usePrefersReducedMotion();
  const wheelRef = useRef(null);
  const ballRef = useRef(null);
  const ballWrapRef = useRef(null);
  const angleRef = useRef(0);
  const lastSpin = useRef(game.spinId);

  useEffect(() => {
    if (game.phase !== 'spinning' || game.result == null || game.spinId === lastSpin.current) return;
    lastSpin.current = game.spinId;
    const pocketAngle = WHEEL_SEQUENCE.indexOf(game.result) * SEG;
    const start = angleRef.current;
    // Land the winning pocket under the pointer at the top; the ball counter-rotates onto it.
    const targetMod = (360 - pocketAngle) % 360;
    const currentMod = ((start % 360) + 360) % 360;
    const end = start + 4 * 360 + ((targetMod - currentMod + 360) % 360);
    const ballFrom = pocketAngle + end - 5 * 360;
    const ballTo = pocketAngle + end;
    const duration = reduced ? 1 : SPIN_MS;
    const t0 = performance.now();
    let raf;
    const ease = (t) => 1 - Math.pow(1 - t, 3.2);
    const frame = (now) => {
      const t = Math.min(1, (now - t0) / duration);
      const e = ease(t);
      const w = start + (end - start) * e;
      angleRef.current = w;
      if (wheelRef.current) wheelRef.current.style.transform = `rotate(${w}deg)`;
      const radius = 140 - Math.max(0, t - 0.65) * 60;
      if (ballWrapRef.current) ballWrapRef.current.style.transform = `rotate(${ballFrom + (ballTo - ballFrom) * e}deg)`;
      if (ballRef.current) ballRef.current.style.top = `${50 - (radius / 300) * 100}%`;
      if (t < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.phase, game.spinId, game.result, reduced]);

  const landed = game.phase === 'results' && game.result != null;
  return (
    <div className="relative mx-auto aspect-square w-full" style={{ maxWidth: size }} role="img" aria-label={landed ? `Winning number ${game.result}` : 'Roulette wheel'}>
      <div ref={wheelRef} className="absolute inset-0" style={{ willChange: 'transform' }}>
        <WheelFace />
      </div>
      <div ref={ballWrapRef} className="pointer-events-none absolute inset-0" style={{ willChange: 'transform' }}>
        <div
          ref={ballRef}
          className="absolute left-1/2 top-[4%] h-[5%] w-[5%] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ background: 'radial-gradient(circle at 35% 30%, #ffffff, #e5e7eb 55%, #9ca3af)', boxShadow: '0 1px 3px rgba(0,0,0,0.6)', opacity: game.phase === 'spinning' || landed ? 1 : 0 }}
        />
      </div>
      <div className="pointer-events-none absolute left-1/2 top-0 h-0 w-0 -translate-x-1/2 border-x-[7px] border-t-[12px] border-x-transparent border-t-[#d9b55a]" />
      {landed && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="anim-in flex h-[28%] w-[28%] items-center justify-center rounded-full border-2 border-[#f1dc9c] text-2xl font-bold text-white shadow-3" style={{ background: COLOR_HEX[numberColor(game.result)] }}>
            {game.result}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Mobile overlay over the wheel: table bets, then the round's results ---------- */
function PlayerLine({ player, isMe, right, children }) {
  return (
    <li className={`rounded-lg border px-2 py-1.5 ${isMe ? 'border-gold bg-gold-soft' : 'border-line bg-surface-2'}`}>
      <div className="flex min-w-0 items-center gap-2">
        <Avatar id={player.avatar} size={22} />
        <span className="min-w-0 flex-1 truncate text-xs font-semibold">{isMe ? 'You' : player.name}</span>
        {right}
      </div>
      {children}
    </li>
  );
}

function BetsOverlay({ state, me, game, offset }) {
  const locked = game.phase === 'closed';
  const rows = useMemo(() => {
    const map = new Map();
    for (const b of game.bets) {
      if (!locked && b.playerId === me.id) continue;
      const row = map.get(b.playerId) || { total: 0, bets: [] };
      row.total += b.amount;
      row.bets.push(b);
      map.set(b.playerId, row);
    }
    return state.players
      .filter((p) => map.has(p.id))
      .map((p) => ({ player: p, ...map.get(p.id) }))
      .sort((a, b) => (a.player.id === me.id ? -1 : b.player.id === me.id ? 1 : b.total - a.total));
  }, [game.bets, state.players, me.id, locked]);
  if (!locked && rows.length === 0) return null;
  return (
    <div className="anim-in absolute inset-0 z-20 flex flex-col rounded-xl border border-line-strong bg-[rgba(11,14,19,0.94)] p-2.5 shadow-3 backdrop-blur-sm" data-testid="roulette-bets-overlay" data-phase={game.phase}>
      <div className="mb-2 shrink-0">
        <p className="section-title">{locked ? 'Bets locked · wheel spins in' : 'Other players\u2019 bets · bets close in'}</p>
        <div className="mt-1">
          <Countdown endsAt={game.phaseEndsAt} totalMs={game.phaseMs} offset={offset} />
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="text-xs text-ink-muted">No bets on the table this round.</p>
      ) : (
        <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overflow-x-hidden">
          {rows.map((r) => (
            <PlayerLine key={r.player.id} player={r.player} isMe={r.player.id === me.id} right={<b className="shrink-0 text-xs text-gold tabular">{fmt(r.total)}</b>}>
              <div className="mt-1 flex flex-wrap gap-1">
                {r.bets.map((b) => (
                  <span key={`${b.type}-${b.value}`} className="rounded border border-line bg-surface-3 px-1.5 py-px text-[11px] text-ink-muted">
                    {b.label} <b className="text-ink tabular">{fmt(b.amount)}</b>
                  </span>
                ))}
              </div>
            </PlayerLine>
          ))}
        </ul>
      )}
    </div>
  );
}

function ResultsOverlay({ state, me, game }) {
  const n = game.result;
  const results = game.roundResults || [];
  const mine = results.find((r) => r.playerId === me.id);
  const others = results.filter((r) => r.playerId !== me.id);
  const playerOf = (id) => state.players.find((p) => p.id === id);
  const tone = (net) => (net > 0 ? 'text-success' : net < 0 ? 'text-danger' : 'text-ink-muted');
  return (
    <div className="anim-in absolute inset-0 z-20 flex flex-col rounded-xl border border-line-strong bg-[rgba(11,14,19,0.94)] p-2.5 shadow-3 backdrop-blur-sm" data-testid="roulette-results-overlay" role="status">
      <div className="mb-2 flex shrink-0 items-center gap-3">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#f1dc9c] text-xl font-bold text-white" style={{ background: COLOR_HEX[numberColor(n)] }}>
          {n}
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: COLOR_TEXT[numberColor(n)] }}>
            {numberColor(n)}
          </p>
          {mine ? (
            <p className={`text-lg font-bold leading-tight ${tone(mine.net)}`} data-testid="roulette-my-result">
              {mine.net > 0 ? `You won ${signed(mine.net)}` : mine.net < 0 ? `You lost ${fmt(-mine.net)}` : 'You broke even'}
            </p>
          ) : (
            <p className="text-sm font-semibold text-ink-muted">You sat this one out</p>
          )}
        </div>
      </div>
      {others.length > 0 ? (
        <ul className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overflow-x-hidden">
          {others.map((r) => {
            const p = playerOf(r.playerId);
            if (!p) return null;
            return (
              <PlayerLine
                key={r.playerId}
                player={p}
                right={
                  <span className="shrink-0 text-xs tabular">
                    <span className="text-ink-faint">bet {fmt(r.wagered)} · </span>
                    <b className={tone(r.net)}>{r.net === 0 ? 'even' : signed(r.net)}</b>
                  </span>
                }
              />
            );
          })}
        </ul>
      ) : (
        <p className="text-xs text-ink-muted">No other players bet this round.</p>
      )}
    </div>
  );
}

/* ---------- Betting board ---------- */
const POCKET_BG = { red: 'bg-pocket-red', black: 'bg-pocket-black', green: 'bg-pocket-green' };

function Spot({ label, amount, onClick, disabled, className = '', style, vertical }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={style}
      className={`relative flex min-h-[44px] min-w-0 items-center justify-center rounded-[6px] text-[13px] font-semibold text-white transition-[filter] hover:brightness-125 disabled:cursor-default disabled:hover:brightness-100 ${className}`}
      aria-label={`Bet on ${label}`}
    >
      <span className={vertical ? 'whitespace-nowrap [writing-mode:vertical-rl] rotate-180' : 'whitespace-nowrap'}>{label}</span>
      {amount > 0 && (
        <span className="absolute -right-1 -top-1 z-10">
          <MiniStack amount={amount} size={24} drop />
        </span>
      )}
    </button>
  );
}

const OUTSIDE = [
  ['low', '1–18'],
  ['even', 'Even'],
  ['red', 'Red'],
  ['black', 'Black'],
  ['odd', 'Odd'],
  ['high', '19–36'],
];
const DOZENS = ['1st 12', '2nd 12', '3rd 12'];
const outsideBg = (type) => (type === 'red' ? 'bg-pocket-red' : type === 'black' ? 'bg-pocket-black' : 'bg-[rgba(255,255,255,0.06)] ring-1 ring-inset ring-[rgba(240,232,210,0.35)]');
const OUTER = 'bg-[rgba(255,255,255,0.06)] ring-1 ring-inset ring-[rgba(240,232,210,0.35)]';

function Board({ bets, onBet, disabled }) {
  const [ref, width] = useElementWidth();
  const mine = (type, value) => bets.filter((b) => b.type === type && (b.value ?? null) === (value ?? null)).reduce((a, b) => a + b.amount, 0);
  const spot = (type, value, label, className, style, vertical) => (
    <Spot key={`${type}-${value}`} label={label} amount={mine(type, value)} onClick={() => onBet(type, value)} disabled={disabled} className={className} style={style} vertical={vertical} />
  );
  const horizontal = width >= 600;

  return (
    <div ref={ref} className="felt p-2 sm:p-3" data-testid="roulette-board" data-layout={width ? (horizontal ? 'horizontal' : 'vertical') : 'pending'}>
      {width > 0 &&
        (horizontal ? (
          <div className="grid gap-1" style={{ gridTemplateColumns: 'minmax(0,1.1fr) repeat(12, minmax(0,1fr)) minmax(0,1.1fr)' }}>
            {spot('straight', 0, '0', POCKET_BG.green, { gridRow: '1 / span 3' })}
            {[3, 2, 1].map((r, ri) =>
              Array.from({ length: 12 }, (_, ci) => {
                const n = ci * 3 + r;
                return spot('straight', n, String(n), POCKET_BG[numberColor(n)], { gridRow: ri + 1, gridColumn: ci + 2 });
              }),
            )}
            {[3, 2, 1].map((col, i) => spot('column', col, '2:1', OUTER, { gridRow: i + 1, gridColumn: 14 }))}
            {[1, 2, 3].map((d) => spot('dozen', d, DOZENS[d - 1], OUTER, { gridRow: 4, gridColumn: `${2 + (d - 1) * 4} / span 4` }))}
            {OUTSIDE.map(([type, label], i) => spot(type, null, label, outsideBg(type), { gridRow: 5, gridColumn: `${2 + i * 2} / span 2` }))}
          </div>
        ) : (
          <div className="grid gap-1" style={{ gridTemplateColumns: '40px repeat(3, minmax(0,1fr)) 52px', gridTemplateRows: 'repeat(14, 44px)' }}>
            {spot('straight', 0, '0', POCKET_BG.green, { gridRow: 1, gridColumn: '2 / span 3' })}
            {Array.from({ length: 12 }, (_, row) =>
              [1, 2, 3].map((c) => {
                const n = row * 3 + c;
                return spot('straight', n, String(n), POCKET_BG[numberColor(n)], { gridRow: row + 2, gridColumn: c + 1 });
              }),
            )}
            {[1, 2, 3].map((d) => spot('dozen', d, DOZENS[d - 1], OUTER, { gridRow: `${2 + (d - 1) * 4} / span 4`, gridColumn: 1 }, true))}
            {OUTSIDE.map(([type, label], i) => spot(type, null, label, outsideBg(type), { gridRow: `${2 + i * 2} / span 2`, gridColumn: 5 }, true))}
            {[1, 2, 3].map((col) => spot('column', col, '2:1', OUTER, { gridRow: 14, gridColumn: col + 1 }))}
          </div>
        ))}
    </div>
  );
}

export default function Roulette({ state, me, send, offset }) {
  const game = state.game;
  const [chip, setChip] = useState(25);
  const [ref, width] = useElementWidth();
  const betting = game.phase === 'betting';
  const myBets = game.bets.filter((b) => b.playerId === me.id);
  const myTotal = myBets.reduce((a, b) => a + b.amount, 0);
  const result = game.phase === 'results' ? game.result : null;
  const sideBySide = width >= 940;
  // Below desktop the wheel column keeps a fixed height and table activity shows as an overlay on it,
  // so other players' bets never push the betting board around under a thumb.
  const overlays = !useMedia('(min-width: 1024px)');
  const wheelAreaRef = useRef(null);
  const reducedMotion = usePrefersReducedMotion();
  // The board is locked once bets close, so bringing the wheel back into view can't cause a misclick.
  useEffect(() => {
    const el = wheelAreaRef.current;
    if (!overlays || game.phase !== 'closed' || !el) return;
    const r = el.getBoundingClientRect();
    if (r.top < 48 || r.bottom > window.innerHeight) el.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
  }, [overlays, game.phase, reducedMotion]);
  const status = { closed: 'Bets locked', spinning: 'No more bets', results: 'Paying winners' }[game.phase] || 'Waiting for players';

  return (
    <div ref={ref} className="panel p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h2 className="heading text-xl">European Roulette</h2>
        <div className="flex min-h-[24px] w-full items-center justify-end sm:w-72">
          {betting ? (
            <Countdown endsAt={game.phaseEndsAt} totalMs={game.phaseMs} offset={offset} label="Bets close" />
          ) : (
            <p className="text-right text-sm font-medium text-ink-muted">{status}</p>
          )}
        </div>
      </div>

      <div className={sideBySide ? 'grid grid-cols-[280px_minmax(0,1fr)] gap-5' : 'space-y-4'}>
        <div ref={wheelAreaRef} className="relative scroll-mt-16" data-testid="roulette-wheel-area">
          {overlays && (game.phase === 'betting' || game.phase === 'closed') && <BetsOverlay state={state} me={me} game={game} offset={offset} />}
          {overlays && game.phase === 'results' && game.result != null && <ResultsOverlay state={state} me={me} game={game} />}
          <Wheel game={game} size={sideBySide ? 280 : 240} />
          <p className={`mt-2 h-7 text-center text-lg font-semibold ${result == null ? 'invisible' : ''}`} style={result != null ? { color: COLOR_TEXT[numberColor(result)] } : undefined}>
            {result ?? 0} <span className="text-sm uppercase tracking-wide">{numberColor(result ?? 0)}</span>
          </p>
          {(overlays || game.history.length > 0) && (
            <div className={`mt-2 flex justify-center gap-1 ${overlays ? 'h-7 flex-nowrap overflow-hidden' : 'flex-wrap'}`} aria-label="Recent winning numbers">
              {game.history.slice(0, 10).map((n, i) => (
                <span key={i} className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white" style={{ background: COLOR_HEX[numberColor(n)] }}>
                  {n}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <ChipSelector value={chip} onChange={setChip} noMax={state.noMaxBets} />
            <span className="text-sm text-ink-muted">
              My bets <b className="text-gold tabular">{fmt(myTotal)}</b>
              {state.maxBet ? <span> / {state.maxBet}</span> : null}
            </span>
          </div>
          <div className="mb-3 grid grid-cols-3 gap-2">
            <button type="button" className="btn btn-secondary px-2 text-xs" disabled={!betting || !myTotal} onClick={() => send('roulette:double')}>
              <CopyPlus size={15} aria-hidden="true" /> Double Bet
            </button>
            <button type="button" className="btn btn-secondary px-2 text-xs" disabled={!betting || !game.hasLastBet?.[me.id]} onClick={() => send('roulette:repeat')}>
              <RotateCcw size={15} aria-hidden="true" /> Repeat Last Bet
            </button>
            <button type="button" className="btn btn-secondary px-2 text-xs" disabled={!betting || !myTotal} onClick={() => send('roulette:clear')}>
              <Trash2 size={15} aria-hidden="true" /> Clear My Bets
            </button>
          </div>
          <Board bets={myBets} disabled={!betting} onBet={(type, value) => send('roulette:bet', { type, value, amount: chip })} />
        </div>
      </div>
    </div>
  );
}
