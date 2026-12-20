import { useEffect, useState } from 'react';
import { Award, Flame, Snowflake, TrendingUp, Trophy } from 'lucide-react';
import { Avatar, fmt, signed } from './ui.jsx';
import Effects from './Effects.jsx';

const HEIGHT = ['h-32', 'h-24', 'h-16'];
const MEDAL = ['#d9b55a', '#c0c7d2', '#c08457'];
const ORDER = [1, 0, 2];
const AWARD_ICON = { highRoller: TrendingUp, hotStreak: Flame, biggestWin: Trophy, cooler: Snowflake };

export default function Podium({ state }) {
  const podium = state.podium;
  const [burst, setBurst] = useState(null);
  useEffect(() => {
    if (podium) setBurst({ key: podium.at, text: 'The night is over. Final standings are in.' });
  }, [podium?.at]);
  if (!podium) return null;
  const player = (id) => state.players.find((p) => p.id === id);
  return (
    <div className="panel p-4 sm:p-8">
      <Effects celebration={burst} />
      <h2 className="heading text-center text-2xl sm:text-3xl">End of Night</h2>
      <div className="mt-8 grid grid-cols-3 items-end gap-2 sm:mx-auto sm:max-w-md sm:gap-4">
        {ORDER.map((idx) => {
          const s = podium.standings[idx];
          if (!s) return <div key={idx} />;
          const p = player(s.playerId);
          return (
            <div key={idx} className="flex min-w-0 flex-col items-center">
              <Avatar id={p?.avatar} size={idx === 0 ? 52 : 42} />
              <div className="mt-1.5 max-w-full truncate text-sm font-semibold">{p?.name}</div>
              <div className="text-xs text-ink-muted tabular">{fmt(s.chips)}</div>
              <div className={`mt-2 flex w-full items-start justify-center rounded-t-lg border border-b-0 border-line-strong bg-surface-3 pt-2 ${HEIGHT[idx]}`}>
                <span className="flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold text-[#17130a]" style={{ background: MEDAL[idx] }}>
                  {idx + 1}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-8 grid gap-2.5 sm:grid-cols-2">
        {podium.awards.map((a) => {
          const p = player(a.playerId);
          const Icon = AWARD_ICON[a.key] || Award;
          return (
            <div key={a.key} className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 p-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-gold-soft text-gold" aria-hidden="true">
                <Icon size={20} />
              </span>
              <div className="min-w-0">
                <div className="section-title">{a.title}</div>
                <div className="flex items-center gap-1.5 text-sm font-semibold">
                  <Avatar id={p?.avatar} size={18} /> <span className="truncate">{p?.name}</span>
                </div>
                <div className="text-xs text-ink-muted">{a.detail}</div>
              </div>
            </div>
          );
        })}
      </div>
      <table className="mt-6 w-full table-fixed text-sm">
        <thead className="section-title">
          <tr>
            <th className="w-8 py-1.5 text-left font-semibold">#</th>
            <th className="text-left font-semibold">Player</th>
            <th className="w-20 text-right font-semibold">Chips</th>
            <th className="w-20 text-right font-semibold">Net</th>
          </tr>
        </thead>
        <tbody>
          {podium.standings.map((s, i) => (
            <tr key={s.playerId} className="border-t border-line">
              <td className="py-2 text-ink-muted">{i + 1}</td>
              <td className="truncate">{player(s.playerId)?.name}</td>
              <td className="text-right tabular">{fmt(s.chips)}</td>
              <td className={`text-right tabular ${s.net >= 0 ? 'text-success' : 'text-danger'}`}>{signed(s.net)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
