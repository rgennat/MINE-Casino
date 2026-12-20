import { useMemo } from 'react';
import { usePrefersReducedMotion } from '../lib/useClock.js';

const COLORS = ['#d4af37', '#f3d77a', '#c8102e', '#1f9d63', '#f4efe2', '#ff4f9a'];

/** Gold confetti + sparkles on big moments. Renders nothing when the user prefers reduced motion. */
export default function Effects({ celebration }) {
  const reduced = usePrefersReducedMotion();
  const pieces = useMemo(() => {
    if (!celebration) return [];
    return Array.from({ length: 70 }, (_, i) => ({
      left: `${Math.random() * 100}%`,
      color: COLORS[i % COLORS.length],
      delay: `${Math.random() * 0.5}s`,
      dur: `${2.2 + Math.random() * 1.4}s`,
      drift: `${(Math.random() - 0.5) * 160}px`,
    }));
  }, [celebration]);
  const sparkles = useMemo(() => {
    if (!celebration) return [];
    return Array.from({ length: 14 }, () => ({ left: `${10 + Math.random() * 80}%`, top: `${15 + Math.random() * 50}%`, delay: `${Math.random() * 0.8}s` }));
  }, [celebration]);

  if (!celebration) return null;
  return (
    <div aria-live="polite">
      {!reduced &&
        pieces.map((p, i) => (
          <span key={`${celebration.key}-${i}`} className="confetti-piece" style={{ left: p.left, background: p.color, '--delay': p.delay, '--dur': p.dur, '--drift': p.drift }} />
        ))}
      {!reduced &&
        sparkles.map((s, i) => (
          <span key={`s-${celebration.key}-${i}`} className="sparkle text-2xl" style={{ left: s.left, top: s.top, animationDelay: s.delay }}>
            ✦
          </span>
        ))}
      <div className="pointer-events-none fixed inset-x-0 top-24 z-[82] flex justify-center px-4">
        <div className="anim-banner rounded-2xl border-2 border-brass bg-obsidian/90 px-6 py-3 text-center font-display text-xl font-bold text-brass-light shadow-brass sm:text-2xl">{celebration.text}</div>
      </div>
    </div>
  );
}
