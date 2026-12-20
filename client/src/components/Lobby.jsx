import { Crown } from 'lucide-react';
import { Avatar, fmt } from './ui.jsx';
import { MODE_META } from '../lib/modes.js';

const GAMES = [
  ['roulette', 'European Roulette', 'Single zero, 37 pockets, 35:1 straight-ups.'],
  ['blackjack', 'Blackjack', 'Six-deck shoe, insurance and splits. Dealer stands on 17.'],
  ['craps', 'Craps', 'Pass, Come, Place, Field and Hardways.'],
];

export default function Lobby({ state, isHost, hostSend }) {
  return (
    <div className="panel p-5 sm:p-8">
      <div className="text-center">
        <p className="section-title">The lounge</p>
        <h2 className="heading mt-1 text-2xl sm:text-3xl">Welcome to the table</h2>
        <p className="mx-auto mt-2 max-w-lg text-sm text-ink-muted">
          Everyone starts with {fmt(state.settings.startingChips)} chips. Share the room code or invite link. Up to {state.maxPlayers} players share this wallet.
        </p>
        <p className="mx-auto mt-3 max-w-lg rounded-lg border border-line bg-surface-2 px-3 py-2 text-sm text-ink" data-testid="lounge-rules">
          The Pit Boss moves the whole table between Roulette, Blackjack and Craps whenever they like. Whoever holds the most chips at the end of the night wins everyone's buy-ins.
        </p>
      </div>
      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {GAMES.map(([mode, title, blurb]) => {
          const { Icon } = MODE_META[mode];
          return (
            <div key={mode} className="flex flex-col rounded-xl border border-line bg-surface-2 p-4">
              <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-gold-soft text-gold" aria-hidden="true">
                <Icon size={22} />
              </span>
              <h3 className="mt-3 text-base font-semibold">{title}</h3>
              <p className="mt-1 flex-1 text-xs text-ink-muted">{blurb}</p>
              {isHost && (
                <button type="button" className="btn btn-primary mt-4 w-full" onClick={() => hostSend('host:mode', { mode })}>
                  Open {MODE_META[mode].label}
                </button>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        {state.players.map((p) => (
          <div key={p.id} className={`flex items-center gap-2 rounded-full border border-line bg-surface-2 py-1 pl-1 pr-3 ${p.online ? '' : 'opacity-60'}`}>
            <Avatar id={p.avatar} size={28} />
            <span className="text-sm font-medium">{p.name}</span>
            {p.id === state.hostId && <Crown size={14} className="text-gold" aria-label="Pit Boss" />}
          </div>
        ))}
      </div>
      {!isHost && <p className="mt-6 text-center text-sm text-ink-muted">Waiting for the Pit Boss to open a table.</p>}
    </div>
  );
}
