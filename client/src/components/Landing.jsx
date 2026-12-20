import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Dices, Disc3, Spade, Users } from 'lucide-react';
import { emitAck } from '../lib/socket.js';
import { setHostToken, setSession } from '../lib/session.js';
import { ErrorBanner } from './ui.jsx';
import Brand from './Brand.jsx';

const FEATURES = [
  [Disc3, 'European Roulette'],
  [Spade, 'Blackjack'],
  [Dices, 'Craps'],
  [Users, 'Up to 10 players'],
];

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
    if (!name.trim()) return fail('Add a display name so the table knows who you are.');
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
    if (!name.trim()) return fail('Add a display name so the table knows who you are.');
    setBusy(true);
    const res = await emitAck('room:join', { code: code.trim(), name });
    setBusy(false);
    if (!res.ok) return fail(res.error || 'Could not join that room.');
    setSession(res.code, res.sessionId);
    if (res.hostToken) setHostToken(res.code, res.hostToken);
    navigate(`/room/${res.code}`);
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col px-4 pb-10 pt-12 sm:pt-20">
      <div className="text-center">
        <Brand size="lg" />
        <p className="mx-auto mt-4 max-w-sm text-[15px] text-ink-muted">Private casino rooms for friends. Share a code, play live, and settle up on one shared chip wallet.</p>
        <ul className="mt-5 flex flex-wrap justify-center gap-2">
          {FEATURES.map(([Icon, label]) => (
            <li key={label} className="badge py-1">
              <Icon size={13} aria-hidden="true" /> {label}
            </li>
          ))}
        </ul>
      </div>

      <ErrorBanner error={error} onDismiss={() => setError(null)} />

      <div className="panel mt-6 p-5 sm:p-6">
        <div className="mb-5 grid grid-cols-2 gap-1 rounded-xl bg-bg p-1" role="tablist">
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
              className={`min-h-[44px] rounded-lg text-sm font-semibold transition-colors ${tab === id ? 'bg-surface-3 text-ink shadow-1' : 'text-ink-muted hover:text-ink'}`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === 'create' ? (
          <form onSubmit={create} className="space-y-4">
            <div>
              <label className="label" htmlFor="create-name">Display name</label>
              <input id="create-name" className="input" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} placeholder="Lucky Lou" autoComplete="nickname" />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="label" htmlFor="chips">Starting chips</label>
                <input id="chips" className="input tabular" type="number" min={100} step={50} value={chips} onChange={(e) => setChips(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="buyin">Buy-in ($)</label>
                <input id="buyin" className="input tabular" type="number" min={0} value={buyIn} onChange={(e) => setBuyIn(e.target.value)} />
              </div>
              <div>
                <label className="label" htmlFor="rebuys">Max rebuys</label>
                <input id="rebuys" className="input tabular" type="number" min={0} max={50} value={rebuys} onChange={(e) => setRebuys(e.target.value)} />
              </div>
            </div>
            <p className="text-xs text-ink-muted">You'll be the Pit Boss. Betting windows are 25 seconds at every table.</p>
            <button type="submit" className="btn btn-primary w-full" disabled={busy}>
              {busy ? 'Opening…' : 'Open the room'}
            </button>
          </form>
        ) : (
          <form onSubmit={join} className="space-y-4">
            <div>
              <label className="label" htmlFor="code">Room code</label>
              <input
                id="code"
                className="input text-center text-xl font-semibold uppercase tracking-[0.35em]"
                maxLength={4}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                placeholder="ABCD"
                autoCapitalize="characters"
              />
            </div>
            <div>
              <label className="label" htmlFor="join-name">Display name</label>
              <input id="join-name" className="input" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} placeholder="High Roller Hank" autoComplete="nickname" />
            </div>
            <button type="submit" className="btn btn-primary w-full" disabled={busy}>
              {busy ? 'Finding your seat…' : 'Take a seat'}
            </button>
          </form>
        )}
      </div>
      <p className="mt-6 text-center text-xs text-ink-faint">Play chips only. No real money is involved.</p>
    </main>
  );
}
