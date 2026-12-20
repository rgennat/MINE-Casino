import { Avatar, fmt } from './ui.jsx';

const GAMES = [
  ['roulette', '🎡', 'European Roulette', 'Single zero, 37 pockets, 35:1 straight-ups.'],
  ['blackjack', '🃏', 'Blackjack', 'Six-deck shoe, insurance, splits, dealer stands on 17.'],
  ['craps', '🎲', 'Craps', 'Pass, Come, Place, Field, Hardways — full overhead table.'],
];

export default function Lobby({ state, isHost, hostSend }) {
  return (
    <div className="card-panel felt-surface relative overflow-hidden rounded-2xl p-5 sm:p-8">
      <div className="text-center">
        <p className="text-xs uppercase tracking-[0.3em] text-brass-light">The lounge</p>
        <h2 className="mt-1 font-display text-3xl font-bold text-ivory">Welcome to the back room</h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-[#d9e6dc]">
          Everyone starts with {fmt(state.settings.startingChips)} chips. Share the room code or invite link — up to {state.maxPlayers} players share this wallet.
        </p>
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {GAMES.map(([mode, icon, title, blurb]) => (
          <div key={mode} className="rounded-2xl border border-brass/40 bg-black/35 p-4 text-center">
            <div className="text-4xl" aria-hidden="true">{icon}</div>
            <h3 className="mt-2 font-display text-lg font-bold text-brass-light">{title}</h3>
            <p className="mt-1 text-xs text-[#d9e6dc]">{blurb}</p>
            {isHost && (
              <button type="button" className="btn btn-primary mt-3 w-full" onClick={() => hostSend('host:mode', { mode })}>
                Open {title.split(' ').pop()}
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        {state.players.map((p) => (
          <div key={p.id} className="flex items-center gap-2 rounded-full border border-brass/30 bg-black/40 py-1 pl-1 pr-3">
            <Avatar id={p.avatar} size={28} />
            <span className="text-sm font-semibold">
              {p.name} {p.id === state.hostId && '👑'}
            </span>
          </div>
        ))}
      </div>
      {!isHost && <p className="mt-6 text-center text-sm italic text-brass-light">The Pit Boss is choosing the first table…</p>}
    </div>
  );
}
