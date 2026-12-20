import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { emitAck } from '../lib/socket.js';
import { setHostToken, setSession } from '../lib/session.js';
import { Avatar, ErrorBanner } from './ui.jsx';

const SHOWCASE = ['dice', 'tophat', 'cat', 'crown', 'clover', 'cocktail', 'horseshoe', 'spade', 'diamond', 'star'];

export default function Landing() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [tab, setTab] = useState(params.get('code') ? 'join' : 'create');
  const [name, setName] = useState('');
  const [chips, setChips] = useState(1000);
  const [buyIn, setBuyIn] = useState(20);
  const [rebuys, setRebuys] = useState(2);
  const [code, setCode] = useState((params.get('code') || '').toUpperCase());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const fail = (message) => setError({ message, at: Date.now() });

  async function create(e) {
    e.preventDefault();
    if (!name.trim()) return fail('Every legend needs a name. What should the dealer call you?');
    setBusy(true);
    const res = await emitAck('room:create', { name, startingChips: Number(chips), buyIn: Number(buyIn), maxRebuys: Number(rebuys) });
    setBusy(false);
    if (!res.ok) return fail(res.error);
    setSession(res.code, res.sessionId);
    setHostToken(res.code, res.hostToken);
    navigate(`/room/${res.code}`);
  }

  async function join(e) {
    e.preventDefault();
    if (code.trim().length !== 4) return fail('Room codes are four characters, like K7QP.');
    if (!name.trim()) return fail('Add a display name so the table knows who just walked in.');
    setBusy(true);
    const res = await emitAck('room:join', { code: code.trim(), name });
    setBusy(false);
    if (!res.ok) return fail(res.error || 'Could not join that room.');
    setSession(res.code, res.sessionId);
    navigate(`/room/${res.code}`);
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-5xl flex-col items-center px-4 pb-12 pt-8 sm:pt-14">
      <div className="brass-frame card-panel w-full max-w-xl px-6 py-7 text-center">
        <p className="text-xs font-semibold uppercase tracking-[0.35em] text-brass">After hours • Members only</p>
        <h1 className="neon-text anim-flicker mt-2 font-display text-5xl font-bold tracking-wide sm:text-6xl">MINE Casino</h1>
        <p className="mt-3 text-sm text-muted">Open a private room, share the code, and play Roulette, Blackjack and Craps with up to 10 friends on one shared chip wallet.</p>
        <div className="mt-4 flex justify-center gap-1.5" aria-hidden="true">
          {SHOWCASE.map((a) => (
            <Avatar key={a} id={a} size={28} />
          ))}
        </div>
      </div>

      <ErrorBanner error={error} onDismiss={() => setError(null)} />

      <div className="card-panel mt-6 w-full max-w-xl p-5 sm:p-6">
        <div className="mb-5 grid grid-cols-2 gap-2 rounded-xl bg-obsidian p-1" role="tablist">
          {[
            ['create', 'Create Private Room'],
            ['join', 'Join Room'],
          ].map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              type="button"
              onClick={() => setTab(id)}
              className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${tab === id ? 'bg-brass text-[#1a1305]' : 'text-muted hover:text-ivory'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'create' ? (
          <form onSubmit={create} className="space-y-4">
            <div>
              <label className="label" htmlFor="create-name">Display name</label>
              <input id="create-name" className="input" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Lucky Lou" autoComplete="nickname" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="label" htmlFor="chips">Starting chips</label>
                <input id="chips" className="input" type="number" min={100} step={50} value={chips} onChange={(e) => setChips(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="buyin">Buy-in $</label>
                <input id="buyin" className="input" type="number" min={0} value={buyIn} onChange={(e) => setBuyIn(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="rebuys">Max rebuys</label>
                <input id="rebuys" className="input" type="number" min={0} max={50} value={rebuys} onChange={(e) => setRebuys(e.target.value)} />
              </div>
            </div>
            <p className="text-xs text-muted">You become the Pit Boss. Betting windows are a fixed 25 seconds at every table.</p>
            <button type="submit" className="btn btn-primary w-full text-base" disabled={busy}>
              {busy ? 'Unlocking the door…' : 'Open the Room'}
            </button>
          </form>
        ) : (
          <form onSubmit={join} className="space-y-4">
            <div>
              <label className="label" htmlFor="code">Room code</label>
              <input
                id="code"
                className="input text-center font-display text-2xl uppercase tracking-[0.4em]"
                maxLength={4}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="••••"
                autoCapitalize="characters"
              />
            </div>
            <div>
              <label className="label" htmlFor="join-name">Display name</label>
              <input id="join-name" className="input" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. High Roller Hank" autoComplete="nickname" />
            </div>
            <button type="submit" className="btn btn-primary w-full text-base" disabled={busy}>
              {busy ? 'Finding your seat…' : 'Take a Seat'}
            </button>
          </form>
        )}
      </div>
      <p className="mt-8 text-center text-xs text-muted">Play chips only. Nothing here is worth real money, except bragging rights.</p>
    </main>
  );
}
