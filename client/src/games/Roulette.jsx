import { memo, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Avatar, ChipSelector, Countdown, MiniStack, fmt } from '../components/ui.jsx';
import { COLOR_HEX, COLOR_TEXT, WHEEL_SEQUENCE, numberColor } from '../lib/roulette.js';
import { usePrefersReducedMotion } from '../lib/useClock.js';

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
  // Unique ids: the desktop and mobile layouts both mount a wheel, and duplicate gradient ids break painting.
  const uid = useId().replace(/:/g, '');
  const pockets = useMemo(
    () =>
      WHEEL_SEQUENCE.map((n, i) => {
        const a0 = i * SEG - SEG / 2;
        const a1 = i * SEG + SEG / 2;
        const [tx, ty] = polar(150, 150, 124, i * SEG);
        return { n, d: sectorPath(150, 150, 92, 142, a0, a1), tx, ty, rot: i * SEG };
      }),
    [],
  );
  return (
    <svg viewBox="0 0 300 300" className="h-full w-full" aria-hidden="true">
      <defs>
        <radialGradient id={`wood-${uid}`} cx="50%" cy="40%">
          <stop offset="0%" stopColor="#5a3a22" />
          <stop offset="80%" stopColor="#2a1a0e" />
          <stop offset="100%" stopColor="#120a05" />
        </radialGradient>
        <radialGradient id={`brass-${uid}`} cx="40%" cy="35%">
          <stop offset="0%" stopColor="#fff1b8" />
          <stop offset="45%" stopColor="#d4af37" />
          <stop offset="100%" stopColor="#6e5518" />
        </radialGradient>
      </defs>
      <circle cx="150" cy="150" r="149" fill={`url(#wood-${uid})`} />
      <circle cx="150" cy="150" r="144" fill="#0b0f17" stroke="#d4af37" strokeWidth="2" />
      {pockets.map((p) => (
        <g key={p.n}>
          <path d={p.d} fill={COLOR_HEX[numberColor(p.n)]} stroke="#d9c27a" strokeWidth="0.8" />
          <text x={p.tx} y={p.ty} fill="#f4efe2" fontSize="8.5" fontWeight="700" textAnchor="middle" dominantBaseline="middle" transform={`rotate(${p.rot} ${p.tx} ${p.ty})`}>
            {p.n}
          </text>
        </g>
      ))}
      <circle cx="150" cy="150" r="91" fill="#0d2a1c" stroke="#d4af37" strokeWidth="1.5" />
      {[0, 45, 90, 135].map((a) => (
        <rect key={a} x="146.5" y="92" width="7" height="116" rx="3" fill={`url(#brass-${uid})`} transform={`rotate(${a} 150 150)`} opacity="0.9" />
      ))}
      <circle cx="150" cy="150" r="62" fill="#0a1f15" stroke="#8a6d1f" strokeWidth="1" />
      <circle cx="150" cy="150" r="26" fill={`url(#brass-${uid})`} />
      <circle cx="150" cy="150" r="8" fill="#3a2c0a" />
    </svg>
  );
});

function Wheel({ game, offset }) {
  const reduced = usePrefersReducedMotion();
  const wheelRef = useRef(null);
  const ballRef = useRef(null);
  const ballWrapRef = useRef(null);
  const angleRef = useRef(0);
  const lastSpin = useRef(game.spinId);

  useEffect(() => {
    if (game.phase !== 'spinning' || game.result == null || game.spinId === lastSpin.current) return;
    lastSpin.current = game.spinId;
    const idx = WHEEL_SEQUENCE.indexOf(game.result);
    const pocketAngle = idx * SEG;
    const start = angleRef.current;
    // Land the winning pocket under the pointer at the top.
    const targetMod = (360 - pocketAngle) % 360;
    const currentMod = ((start % 360) + 360) % 360;
    const end = start + 4 * 360 + ((targetMod - currentMod + 360) % 360);
    // Ball counter-rotates and finishes exactly over the winning pocket.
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
      const ballAngle = ballFrom + (ballTo - ballFrom) * e;
      const radius = 142 - Math.max(0, t - 0.65) * 74; // px in the 300 viewBox: outer track -> pocket ring
      if (ballWrapRef.current) ballWrapRef.current.style.transform = `rotate(${ballAngle}deg)`;
      if (ballRef.current) {
        ballRef.current.style.top = `${50 - (radius / 300) * 100}%`;
      }
      if (t < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game.phase, game.spinId, game.result, reduced]);

  const showResult = (game.phase === 'results' || game.phase === 'spinning') && game.result != null;
  const landed = game.phase === 'results' && game.result != null;
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[300px] sm:max-w-[340px]" role="img" aria-label={landed ? `Winning number ${game.result}` : 'Roulette wheel'}>
      <div ref={wheelRef} className="absolute inset-0" style={{ willChange: 'transform' }}>
        <WheelFace />
      </div>
      <div ref={ballWrapRef} className="pointer-events-none absolute inset-0" style={{ willChange: 'transform' }}>
        <div
          ref={ballRef}
          className="absolute left-1/2 top-[3%] h-[5.5%] w-[5.5%] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{
            background: 'radial-gradient(circle at 35% 30%, #ffffff, #f4efe2 45%, #b9b09a)',
            boxShadow: '0 0 10px 3px rgba(255, 250, 230, 0.85)',
            opacity: game.phase === 'spinning' || landed ? 1 : 0.0,
          }}
        />
      </div>
      <div className="pointer-events-none absolute left-1/2 top-0 h-0 w-0 -translate-x-1/2 border-x-[8px] border-t-[14px] border-x-transparent border-t-brass-light" />
      {showResult && landed && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div
            className="anim-banner flex h-20 w-20 flex-col items-center justify-center rounded-full border-2 border-brass-light font-display text-3xl font-bold text-white shadow-float"
            style={{ background: COLOR_HEX[numberColor(game.result)] }}
          >
            {game.result}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Betting board ---------- */
function Spot({ label, amount, onClick, disabled, className = '', style, color, textClass = '' }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={style}
      className={`relative flex min-h-[44px] min-w-[44px] items-center justify-center border border-[#e9d9a0]/60 text-sm font-bold text-white transition-colors hover:bg-white/10 disabled:cursor-default ${className}`}
      aria-label={`Bet on ${label}`}
    >
        <span className={`${textClass} ${amount > 0 ? 'absolute left-1 top-0.5 text-[11px]' : ''}`} style={color ? { color } : undefined}>
          {label}
        </span>
        {amount > 0 && (
          <span className="absolute bottom-0.5 right-0.5">
            <MiniStack amount={amount} size={26} drop />
          </span>
        )}
    </button>
  );
}

function Board({ bets, onBet, disabled }) {
  const mine = (type, value) => bets.filter((b) => b.type === type && (b.value ?? null) === (value ?? null)).reduce((a, b) => a + b.amount, 0);
  const rows = [3, 2, 1];
  return (
    <div className="scroll-x -mx-1 px-1 pb-2">
      <div className="min-w-[640px] rounded-xl bg-[#0c4a30] p-2 shadow-[inset_0_0_30px_rgba(0,0,0,0.5)]">
        <div className="grid gap-[2px]" style={{ gridTemplateColumns: '52px repeat(12, minmax(44px, 1fr)) 52px' }}>
          <Spot label="0" amount={mine('straight', 0)} onClick={() => onBet('straight', 0)} disabled={disabled} color="#5ee0a0" className="rounded-l-lg bg-[#0f7a45]" style={{ gridRow: '1 / span 3' }} />
          {rows.map((r, ri) =>
            Array.from({ length: 12 }, (_, ci) => {
              const n = ci * 3 + r;
              return (
                <Spot
                  key={n}
                  label={String(n)}
                  amount={mine('straight', n)}
                  onClick={() => onBet('straight', n)}
                  disabled={disabled}
                  className={numberColor(n) === 'red' ? 'bg-[#a50f27]' : 'bg-[#15181e]'}
                  style={{ gridRow: ri + 1, gridColumn: ci + 2 }}
                />
              );
            }),
          )}
          {[3, 2, 1].map((col, i) => (
            <Spot key={col} label="2:1" amount={mine('column', col)} onClick={() => onBet('column', col)} disabled={disabled} className="bg-[#0c4a30]" style={{ gridRow: i + 1, gridColumn: 14 }} />
          ))}
          {[1, 2, 3].map((d) => (
            <Spot key={d} label={['1st 12', '2nd 12', '3rd 12'][d - 1]} amount={mine('dozen', d)} onClick={() => onBet('dozen', d)} disabled={disabled} className="bg-[#0c4a30]" style={{ gridRow: 4, gridColumn: `${2 + (d - 1) * 4} / span 4` }} />
          ))}
          {[
            ['low', '1–18'],
            ['even', 'EVEN'],
            ['red', 'RED'],
            ['black', 'BLACK'],
            ['odd', 'ODD'],
            ['high', '19–36'],
          ].map(([type, label], i) => (
            <Spot
              key={type}
              label={label}
              amount={mine(type)}
              onClick={() => onBet(type, null)}
              disabled={disabled}
              className={type === 'red' ? 'bg-[#a50f27]' : type === 'black' ? 'bg-[#15181e]' : 'bg-[#0c4a30]'}
              style={{ gridRow: 5, gridColumn: `${2 + i * 2} / span 2` }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

function ActiveBets({ state, game }) {
  const groups = state.players
    .map((p) => ({ p, bets: game.bets.filter((b) => b.playerId === p.id) }))
    .filter((g) => g.bets.length);
  return (
    <div className="mt-3 rounded-xl border border-brass/30 bg-black/30 p-3">
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-brass-light">Active bets this spin</h3>
      {groups.length === 0 ? (
        <p className="text-xs text-[#d9e6dc]">The felt is bare. Somebody be brave.</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {groups.map(({ p, bets }) => (
            <li key={p.id} className="flex items-start gap-2 text-sm">
              <Avatar id={p.avatar} size={24} />
              <div className="min-w-0">
                <b>{p.name}</b>
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {bets.map((b, i) => (
                    <span key={i} className="rounded-md bg-white/10 px-1.5 py-0.5 text-xs">
                      {b.label} <b className="text-brass-light">{b.amount}</b>
                    </span>
                  ))}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default function Roulette({ state, me, send, offset }) {
  const game = state.game;
  const [chip, setChip] = useState(25);
  const betting = game.phase === 'betting';
  const myBets = game.bets.filter((b) => b.playerId === me.id);
  const myTotal = myBets.reduce((a, b) => a + b.amount, 0);
  const result = game.phase === 'results' ? game.result : null;

  return (
    <div className="card-panel felt-surface rounded-2xl p-3 sm:p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-xl font-bold text-brass-light">European Roulette</h2>
        <div className="w-full sm:w-72">
          {betting ? (
            <Countdown endsAt={game.phaseEndsAt} totalMs={game.phaseMs} offset={offset} label="Bets close" />
          ) : (
            <p className="text-right text-sm font-semibold text-ivory">
              {game.phase === 'spinning' ? 'No more bets!' : game.phase === 'results' ? 'Paying winners…' : 'Waiting for players'}
            </p>
          )}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[340px_minmax(0,1fr)]">
        <div>
          <Wheel game={game} offset={offset} />
          {result != null && (
            <p className="mt-1 text-center font-display text-2xl font-bold" style={{ color: COLOR_TEXT[numberColor(result)] }}>
              {result} <span className="text-base uppercase">{numberColor(result)}</span>
            </p>
          )}
          {game.history.length > 0 && (
            <div className="mt-2 flex flex-wrap justify-center gap-1" aria-label="Recent winning numbers">
              {game.history.slice(0, 10).map((n, i) => (
                <span key={i} className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold text-white" style={{ background: COLOR_HEX[numberColor(n)] }}>
                  {n}
                </span>
              ))}
            </div>
          )}
        </div>
        <div className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <ChipSelector value={chip} onChange={setChip} noMax={state.noMaxBets} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="btn btn-ghost text-xs" disabled={!betting || !myTotal} onClick={() => send('roulette:double')}>
                Double Bet
              </button>
              <button type="button" className="btn btn-ghost text-xs" disabled={!betting || !game.hasLastBet?.[me.id]} onClick={() => send('roulette:repeat')}>
                Repeat Last Bet
              </button>
              <button type="button" className="btn btn-ghost text-xs" disabled={!betting || !myTotal} onClick={() => send('roulette:clear')}>
                Clear My Bets
              </button>
            </div>
            <span className="ml-auto text-sm">
              My bets: <b className="text-brass-light">{fmt(myTotal)}</b>
              {state.maxBet ? <span className="text-muted"> / {state.maxBet}</span> : null}
            </span>
          </div>
          <Board bets={myBets} disabled={!betting} onBet={(type, value) => send('roulette:bet', { type, value, amount: chip })} />
          <p className="mt-1 text-xs text-[#d9e6dc] lg:hidden">Swipe the layout sideways to reach every number →</p>
        </div>
      </div>
      <ActiveBets state={state} game={game} />
    </div>
  );
}
