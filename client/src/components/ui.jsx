import { memo, useEffect, useRef, useState } from 'react';
import { useNow } from '../lib/useClock.js';

/* ---------- Vintage casino avatars ---------- */
const AVATAR_ART = {
  dice: { bg: '#2b3a67', art: <><rect x="7" y="7" width="18" height="18" rx="4" fill="#f4efe2" /><circle cx="12" cy="12" r="1.8" fill="#1c1f26" /><circle cx="20" cy="20" r="1.8" fill="#1c1f26" /><circle cx="16" cy="16" r="1.8" fill="#1c1f26" /></> },
  tophat: { bg: '#3b2a4f', art: <><rect x="10" y="6" width="12" height="14" rx="1" fill="#1c1f26" /><rect x="10" y="15" width="12" height="3" fill="#d4af37" /><ellipse cx="16" cy="21" rx="10" ry="2.6" fill="#1c1f26" /></> },
  cat: { bg: '#1f2a24', art: <><path d="M8 24 L9 11 L13 15 L19 15 L23 11 L24 24 Z" fill="#0b0b0d" /><circle cx="13" cy="18" r="1.5" fill="#f3d77a" /><circle cx="19" cy="18" r="1.5" fill="#f3d77a" /></> },
  crown: { bg: '#5a3d12', art: <><path d="M7 22 L7 12 L11 16 L16 9 L21 16 L25 12 L25 22 Z" fill="#f3d77a" /><rect x="7" y="22" width="18" height="3" fill="#d4af37" /></> },
  clover: { bg: '#1c4a2e', art: <><g fill="#5ee0a0"><circle cx="16" cy="11" r="4" /><circle cx="11" cy="16" r="4" /><circle cx="21" cy="16" r="4" /><circle cx="16" cy="20" r="4" /></g><rect x="15" y="20" width="2" height="6" fill="#5ee0a0" /></> },
  cocktail: { bg: '#5a1f3a', art: <><path d="M7 9 L25 9 L16 18 Z" fill="#ff8ab8" /><rect x="15" y="18" width="2" height="6" fill="#f4efe2" /><rect x="11" y="24" width="10" height="2" fill="#f4efe2" /><circle cx="22" cy="8" r="2.2" fill="#f3d77a" /></> },
  horseshoe: { bg: '#3a2a1a', art: <path d="M10 26 L10 15 A6 6 0 0 1 22 15 L22 26 L18 26 L18 16 A2 2 0 0 0 14 16 L14 26 Z" fill="#c9a24a" /> },
  spade: { bg: '#1a1f2e', art: <><path d="M16 6 C16 6 7 13 7 18 A4 4 0 0 0 14 20 L13 25 L19 25 L18 20 A4 4 0 0 0 25 18 C25 13 16 6 16 6Z" fill="#f4efe2" /></> },
  diamond: { bg: '#4a1620', art: <path d="M16 5 L24 16 L16 27 L8 16 Z" fill="#ff6b7f" /> },
  star: { bg: '#2a2f55', art: <path d="M16 5 L19 12.5 L27 13 L21 18 L23 26 L16 21.5 L9 26 L11 18 L5 13 L13 12.5 Z" fill="#f3d77a" /> },
};

export const Avatar = memo(function Avatar({ id, size = 32, className = '' }) {
  const a = AVATAR_ART[id] || AVATAR_ART.star;
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} className={`shrink-0 rounded-full ${className}`} aria-hidden="true" style={{ boxShadow: '0 0 0 1.5px rgba(212,175,55,0.7)' }}>
      <circle cx="16" cy="16" r="16" fill={a.bg} />
      {a.art}
    </svg>
  );
});

/* ---------- Clay chip ---------- */
export function Chip({ value, size = 44, className = '' }) {
  return (
    <span className={`chip chip-${value} ${className}`} style={{ width: size, height: size, fontSize: Math.round(size * 0.3) }} aria-hidden="true">
      <span>{value}</span>
    </span>
  );
}

export function ChipSelector({ value, onChange, noMax }) {
  const values = noMax ? [25, 50, 100, 250, 500] : [25, 50, 100, 250];
  return (
    <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Chip value">
      {values.map((v) => (
        <button key={v} type="button" className="chip-btn" aria-pressed={value === v} aria-label={`${v} chip`} onClick={() => onChange(v)}>
          <Chip value={v} size={48} />
        </button>
      ))}
    </div>
  );
}

/** Miniature chip stack with a total, used on felt betting spots. */
export function MiniStack({ amount, color, size = 26, drop = false }) {
  if (!amount) return null;
  const layers = Math.min(4, 1 + Math.floor(Math.log10(Math.max(1, amount))));
  return (
    <span className={`relative inline-block ${drop ? 'anim-chip-drop' : ''}`} style={{ width: size, height: size + (layers - 1) * 3 }} aria-hidden="true">
      {Array.from({ length: layers }).map((_, i) => (
        <span
          key={i}
          className="chip chip-stack absolute left-0"
          style={{ width: size, height: size, bottom: i * 3, ...(color ? { '--chip': color } : {}) }}
        >
          {i === layers - 1 && <span style={{ fontSize: Math.max(9, size * 0.34) }}>{amount >= 1000 ? `${(amount / 1000).toFixed(1)}k` : amount}</span>}
        </span>
      ))}
    </span>
  );
}

/* ---------- Playing card ---------- */
const SUIT = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const PlayingCard = memo(function PlayingCard({ card, size = '', className = '', style }) {
  if (!card || card.hidden) return <div className={`pcard pcard-back ${size} ${className}`} style={style} aria-label="Face-down card" />;
  const red = card.s === 'H' || card.s === 'D';
  return (
    <div className={`pcard ${red ? 'red' : ''} ${size} ${className}`} style={style} aria-label={`${card.r} of ${{ S: 'spades', H: 'hearts', D: 'diamonds', C: 'clubs' }[card.s]}`}>
      <span className="corner">
        {card.r}
        <small>{SUIT[card.s]}</small>
      </span>
      <span className="pip">{SUIT[card.s]}</span>
    </div>
  );
});

/* ---------- Hover + tap popover ---------- */
export function Popover({ content, children, className = '', as: Tag = 'span' }) {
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
    <Tag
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
    >
      {children}
      {open && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 z-50 mb-2 w-max max-w-[220px] -translate-x-1/2 rounded-lg border border-brass/60 bg-obsidian px-2.5 py-1.5 text-left text-xs leading-snug text-ivory shadow-float"
        >
          {content}
        </span>
      )}
    </Tag>
  );
}

/* ---------- Countdown + progress bar (memoised; ticks on its own) ---------- */
export const Countdown = memo(function Countdown({ endsAt, totalMs, offset = 0, label, compact = false }) {
  const now = useNow(100);
  if (!endsAt) return null;
  const remaining = Math.max(0, endsAt - (now + offset));
  const pct = Math.max(0, Math.min(100, (remaining / totalMs) * 100));
  const secs = Math.ceil(remaining / 1000);
  const urgent = remaining <= 5000;
  const tone = urgent ? 'var(--crimson)' : pct < 40 ? 'var(--amber)' : 'var(--emerald)';
  return (
    <div className={`flex items-center gap-2 ${compact ? '' : 'w-full'}`} role="timer" aria-label={`${label || 'Time left'}: ${secs} seconds`}>
      {label && !compact && <span className="shrink-0 text-xs font-semibold uppercase tracking-wider text-muted">{label}</span>}
      <div className={`relative h-2.5 flex-1 overflow-hidden rounded-full bg-black/50 ${urgent ? 'anim-pulse rounded-full' : ''}`} style={{ minWidth: compact ? 48 : 80 }}>
        <div className="h-full rounded-full" style={{ width: `${pct}%`, background: tone, transition: 'background-color 300ms ease' }} />
      </div>
      <span className={`w-8 shrink-0 text-right font-display text-lg font-bold tabular-nums ${urgent ? 'text-crimson-text' : 'text-ivory'}`}>{secs}</span>
    </div>
  );
});

/* ---------- Error banner: auto-dismisses after 10s, resets on a new error ---------- */
export function ErrorBanner({ error, onDismiss }) {
  useEffect(() => {
    if (!error) return;
    const id = setTimeout(onDismiss, 10_000);
    return () => clearTimeout(id);
  }, [error, onDismiss]);
  if (!error) return null;
  return (
    <div role="alert" className="mx-auto mt-2 flex max-w-3xl items-center gap-3 rounded-xl border border-crimson/70 bg-[#2a0d14] px-4 py-2.5 text-sm text-[#ffd6dc] shadow-lift">
      <span aria-hidden="true">⚠</span>
      <span className="flex-1">{error.message}</span>
      <button type="button" className="min-h-[44px] min-w-[44px] rounded-lg text-lg" aria-label="Dismiss error" onClick={onDismiss}>
        ×
      </button>
    </div>
  );
}

export function fmt(n) {
  return Number(n || 0).toLocaleString('en-US');
}

export function signed(n) {
  return `${n > 0 ? '+' : ''}${fmt(n)}`;
}
