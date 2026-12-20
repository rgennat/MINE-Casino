import { useEffect, useState } from 'react';
import { Avatar, fmt, signed } from './ui.jsx';
import Effects from './Effects.jsx';

const HEIGHT = ['h-40', 'h-28', 'h-20'];
const MEDAL = ['🥇', '🥈', '🥉'];
const ORDER = [1, 0, 2];

export default function Podium({ state }) {
  const podium = state.podium;
  const [burst, setBurst] = useState(null);
  useEffect(() => {
    if (podium) setBurst({ key: podium.at, text: 'The night is over — take a bow!' });
  }, [podium?.at]);
  if (!podium) return null;
  const player = (id) => state.players.find((p) => p.id === id);
  return (
    <div className="card-panel felt-surface rounded-2xl p-5 sm:p-8">
      <Effects celebration={burst} />
      <h2 className="neon-text text-center font-display text-3xl font-bold sm:text-4xl">End of Night</h2>
      <div className="mt-8 flex items-end justify-center gap-3 sm:gap-6">
        {ORDER.map((idx) => {
          const s = podium.standings[idx];
          if (!s) return <div key={idx} className="w-24 sm:w-32" />;
          const p = player(s.playerId);
          return (
            <div key={idx} className="flex w-24 flex-col items-center sm:w-32">
              <Avatar id={p?.avatar} size={idx === 0 ? 56 : 44} />
              <div className="mt-1 max-w-full truncate text-sm font-semibold">{p?.name}</div>
              <div className="text-xs text-brass-light">{fmt(s.chips)} chips</div>
              <div className={`mt-2 flex w-full items-start justify-center rounded-t-xl border border-brass/60 bg-gradient-to-b from-[#3a2f12] to-[#1b1608] pt-2 font-display text-3xl font-bold text-brass-light ${HEIGHT[idx]}`}>
                <span aria-hidden="true">{MEDAL[idx]}</span>
                <span className="ml-1">{idx + 1}</span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-8 grid gap-3 sm:grid-cols-2">
        {podium.awards.map((a) => {
          const p = player(a.playerId);
          return (
            <div key={a.key} className="flex items-center gap-3 rounded-xl border border-brass/40 bg-black/35 p-3">
              <Avatar id={p?.avatar} size={36} />
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-brass-light">{a.title}</div>
                <div className="text-sm font-semibold">{p?.name}</div>
                <div className="text-xs text-[#d9e6dc]">{a.detail}</div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-6 overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="text-xs uppercase tracking-wider text-brass-light">
            <tr>
              <th className="py-1 text-left">#</th>
              <th className="text-left">Player</th>
              <th className="text-right">Chips</th>
              <th className="text-right">Net</th>
            </tr>
          </thead>
          <tbody>
            {podium.standings.map((s, i) => (
              <tr key={s.playerId} className="border-t border-white/10">
                <td className="py-1.5">{i + 1}</td>
                <td>{player(s.playerId)?.name}</td>
                <td className="text-right tabular-nums">{fmt(s.chips)}</td>
                <td className={`text-right tabular-nums ${s.net >= 0 ? 'text-emerald-text' : 'text-crimson-text'}`}>{signed(s.net)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
