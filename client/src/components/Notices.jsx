import { useEffect, useState } from 'react';
import { Coins, Flame, Snowflake } from 'lucide-react';
import { socket } from '../lib/socket.js';

const KIND = {
  hot: { Icon: Flame, tone: 'text-[#fb923c]', border: 'border-[#9a3412]' },
  cold: { Icon: Snowflake, tone: 'text-[#7dd3fc]', border: 'border-[#0c4a6e]' },
  buyin: { Icon: Coins, tone: 'text-gold', border: 'border-gold' },
};
const VISIBLE = 3;
const TTL_MS = 5000;

/** Room-wide announcements (streaks, buy-ins) as a small stack of auto-dismissing toasts. */
export default function Notices({ meId }) {
  const [items, setItems] = useState([]);
  useEffect(() => {
    const onNotice = (n) => {
      setItems((cur) => [...cur, n].slice(-VISIBLE));
      setTimeout(() => setItems((cur) => cur.filter((x) => x.id !== n.id)), TTL_MS);
    };
    socket.on('room:notice', onNotice);
    return () => socket.off('room:notice', onNotice);
  }, []);

  return (
    <div
      className="pointer-events-none fixed inset-x-3 bottom-[calc(72px+env(safe-area-inset-bottom))] z-[75] flex flex-col items-center gap-2 lg:inset-x-auto lg:bottom-6 lg:right-6 lg:items-end"
      aria-live="polite"
      data-testid="notices"
    >
      {items.map((n) => {
        const k = KIND[n.kind] || KIND.buyin;
        return (
          <div key={n.id} role="status" className={`anim-in flex w-full max-w-sm items-center gap-2.5 rounded-xl border bg-surface-3 px-3.5 py-2.5 text-sm font-medium text-ink shadow-3 ${k.border}`}>
            <k.Icon size={18} className={`shrink-0 ${k.tone}`} aria-hidden="true" />
            <span className="min-w-0 flex-1">{n.text}</span>
            {n.playerId === meId && <span className="badge shrink-0 py-0.5 text-[10px]">You</span>}
          </div>
        );
      })}
    </div>
  );
}
