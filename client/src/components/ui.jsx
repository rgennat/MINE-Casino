import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Cat, Clover, Crown, Diamond, Dice5, Drama, Magnet, Martini, Spade, Star, TriangleAlert, X } from 'lucide-react';
import { useNow } from '../lib/useClock.js';

/* ---------- Player avatars: one icon set, distinct muted tones ---------- */
export const AVATARS = {
  dice: { Icon: Dice5, bg: '#2f4a7a', label: 'Lucky dice' },
  tophat: { Icon: Drama, bg: '#5b3f7a', label: 'Showman' },
  cat: { Icon: Cat, bg: '#3b4250', label: 'Black cat' },
  crown: { Icon: Crown, bg: '#8a6a1f', label: 'Golden crown' },
  clover: { Icon: Clover, bg: '#22694a', label: 'Four-leaf clover' },
  cocktail: { Icon: Martini, bg: '#8a3557', label: 'Cocktail' },
  horseshoe: { Icon: Magnet, bg: '#7a4a2a', label: 'Horseshoe' },
  spade: { Icon: Spade, bg: '#334155', label: 'Spade' },
  diamond: { Icon: Diamond, bg: '#9b2c3a', label: 'Diamond' },
  star: { Icon: Star, bg: '#2c5f73', label: 'Star' },
};

export const PLAYER_TONES = Object.fromEntries(Object.entries(AVATARS).map(([k, v]) => [k, v.bg]));

export const Avatar = memo(function Avatar({ id, size = 32, className = '' }) {
  const a = AVATARS[id] || AVATARS.star;
  const { Icon } = a;
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full text-white ring-1 ring-white/15 ${className}`}
      style={{ width: size, height: size, background: a.bg }}
      aria-hidden="true"
      title={a.label}
    >
      <Icon size={Math.round(size * 0.55)} strokeWidth={2} />
    </span>
  );
});

/* ---------- Chips ---------- */
export function Chip({ value, size = 44, className = '' }) {
  return (
    <span className={`chip chip-${value} ${className}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.3) }} aria-hidden="true">
      <span>{value}</span>
    </span>
  );
}

export function ChipSelector({ value, onChange, noMax, size = 44 }) {
  const values = noMax ? [25, 50, 100, 250, 500] : [25, 50, 100, 250];
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label="Chip value">
      {values.map((v) => (
        <button key={v} type="button" className="chip-btn" aria-pressed={value === v} aria-label={`${v} chip`} onClick={() => onChange(v)}>
          <Chip value={v} size={size} />
        </button>
      ))}
    </div>
  );
}

/** Compact chip with amount, used on betting spots. */
export function MiniStack({ amount, color, size = 24, drop = false }) {
  if (!amount) return null;
  return (
    <span className={`chip chip-stack ${drop ? 'anim-chip-drop' : ''}`} style={{ width: size, height: size, ...(color ? { '--chip': color } : {}) }} aria-hidden="true">
      <span style={{ fontSize: Math.max(8, Math.round(size * 0.34)) }}>{amount >= 1000 ? `${Math.round(amount / 100) / 10}k` : amount}</span>
    </span>
  );
}

/* ---------- Playing card ---------- */
const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
const SUIT_NAME = { S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' };
export const PlayingCard = memo(function PlayingCard({ card, size = '', className = '', style }) {
  if (!card || card.hidden) return <div className={`pcard pcard-back ${size} ${className}`} style={style} aria-label="Face-down card" />;
  const red = card.s === 'H' || card.s === 'D';
  return (
    <div className={`pcard ${red ? 'red' : ''} ${size} ${className}`} style={style} aria-label={`${card.r} of ${SUIT_NAME[card.s]}`}>
      <span className="corner">
        {card.r}
        <small>{SUIT[card.s]}</small>
      </span>
      <span className="pip">{SUIT[card.s]}</span>
    </div>
  );
});

/* ---------- Hover (desktop) + tap (touch) popover ---------- */
export function Popover({ content, children, className = '' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);
  return (
    <span
      ref={ref}
      className={`relative inline-flex ${className}`}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onClick={(e) => {
        e.stopPropagation();
        setOpen((o) => !o);
      }}
      tabIndex={0}
      role="button"
    >
      {children}
      {open && (
        <span role="tooltip" className="anim-in absolute bottom-full left-1/2 z-50 mb-2 w-max max-w-[200px] -translate-x-1/2 rounded-lg border border-line-strong bg-surface-3 px-2.5 py-1.5 text-left text-xs leading-snug text-ink shadow-3">
          {content}
        </span>
      )}
    </span>
  );
}

/* ---------- Countdown + progress bar (memoised; owns its own tick) ---------- */
export const Countdown = memo(function Countdown({ endsAt, totalMs, offset = 0, label }) {
  const now = useNow(100);
  if (!endsAt) return null;
  const remaining = Math.max(0, endsAt - (now + offset));
  const pct = Math.max(0, Math.min(100, (remaining / totalMs) * 100));
  const secs = Math.ceil(remaining / 1000);
  const urgent = remaining <= 5000;
  const tone = urgent ? '#ef4444' : pct < 40 ? '#f59e0b' : '#22c55e';
  return (
    <div className="flex w-full items-center gap-3" role="timer" aria-label={`${label || 'Time left'}: ${secs} seconds`}>
      {label && <span className="shrink-0 text-xs font-medium text-ink-muted">{label}</span>}
      <div className="relative h-1.5 min-w-[60px] flex-1 overflow-hidden rounded-full bg-white/10">
        <div className={`h-full rounded-full ${urgent ? 'anim-pulse' : ''}`} style={{ width: `${pct}%`, background: tone }} />
      </div>
      <span className={`w-7 shrink-0 text-right text-sm font-semibold tabular ${urgent ? 'text-danger' : 'text-ink'}`}>{secs}s</span>
    </div>
  );
});

/* ---------- Error banner: auto-dismisses after 10s, timer resets on a new error ---------- */
export function ErrorBanner({ error, onDismiss }) {
  useEffect(() => {
    if (!error) return;
    const id = setTimeout(onDismiss, 10_000);
    return () => clearTimeout(id);
  }, [error, onDismiss]);
  if (!error) return null;
  return (
    <div role="alert" className="anim-in mx-auto mt-3 flex w-full max-w-3xl items-center gap-3 rounded-xl border border-red-500/40 bg-danger-bg px-3 py-2 text-sm text-red-100">
      <TriangleAlert size={18} className="shrink-0 text-danger" aria-hidden="true" />
      <span className="flex-1">{error.message}</span>
      <button type="button" className="btn btn-quiet h-9 min-h-[40px] w-10 px-0 text-red-100" aria-label="Dismiss error" onClick={onDismiss}>
        <X size={18} />
      </button>
    </div>
  );
}

/** Width of an element, for layouts that reflow by available space instead of scrolling. */
export function useElementWidth() {
  const ref = useRef(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    if (!ref.current) return;
    setWidth(ref.current.getBoundingClientRect().width);
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, width];
}

export function fmt(n) {
  return Number(n || 0).toLocaleString('en-US');
}

export function signed(n) {
  return `${n > 0 ? '+' : n < 0 ? '−' : ''}${fmt(Math.abs(n))}`;
}
