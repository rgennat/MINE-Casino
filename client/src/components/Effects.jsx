import { useMemo } from 'react';
import { Sparkles } from 'lucide-react';
import { usePrefersReducedMotion } from '../lib/useClock.js';

const COLORS = ['#d9b55a', '#f1dc9c', '#e9edf3', '#4ade80', '#c79c34'];

/** Light confetti and a toast on big moments. Confetti is skipped for reduced motion. */
export default function Effects({ celebration }) {
  const reduced = usePrefersReducedMotion();
  const pieces = useMemo(() => {
    if (!celebration) return [];
    return Array.from({ length: 48 }, (_, i) => ({
      left: `${Math.random() * 100}%`,
      color: COLORS[i % COLORS.length],
      delay: `${Math.random() * 0.4}s`,
      dur: `${2 + Math.random() * 1.2}s`,
      drift: `${(Math.random() - 0.5) * 140}px`,
    }));
  }, [celebration]);

  if (!celebration) return null;
  return (
    <div aria-live="polite">
      {!reduced &&
        pieces.map((p, i) => <span key={`${celebration.key}-${i}`} className="confetti-piece" style={{ left: p.left, background: p.color, '--delay': p.delay, '--dur': p.dur, '--drift': p.drift }} />)}
      <div className="pointer-events-none fixed inset-x-0 top-20 z-[82] flex justify-center px-4">
        <div className="anim-in flex items-center gap-2.5 rounded-xl border border-gold bg-surface-3 px-4 py-3 text-sm font-semibold text-ink shadow-3 sm:text-base">
          <Sparkles size={18} className="shrink-0 text-gold" aria-hidden="true" />
          {celebration.text}
        </div>
      </div>
    </div>
  );
}
