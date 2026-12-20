import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { socket, emitAck } from '../lib/socket.js';
import { clearRoom, getHostToken, getSession, setHostToken, setSession } from '../lib/session.js';
import { Avatar, ErrorBanner, fmt } from './ui.jsx';
import Leaderboard from './Leaderboard.jsx';
import BetsLog from './BetsLog.jsx';
import PitBoss from './PitBoss.jsx';
import Lobby from './Lobby.jsx';
import Podium from './Podium.jsx';
import Effects from './Effects.jsx';
import Roulette from '../games/Roulette.jsx';
import Blackjack from '../games/Blackjack.jsx';
import Craps from '../games/Craps.jsx';

const MODE_LABEL = { lobby: 'Lounge', roulette: 'Roulette', blackjack: 'Blackjack', craps: 'Craps', podium: 'Podium' };
const MODE_ICON = { lobby: '🛋', roulette: '🎡', blackjack: '🃏', craps: '🎲', podium: '🏆' };

function JoinPrompt({ code, onJoined, notFound }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function submit(e) {
    e.preventDefault();
    if (!name.trim()) return setError({ message: 'Add a display name so the table knows who just walked in.', at: Date.now() });
    setBusy(true);
    const res = await emitAck('room:join', { code, name });
    setBusy(false);
    if (!res.ok) return setError({ message: res.error, at: Date.now() });
    onJoined(res);
  }
  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4">
      <div className="card-panel brass-frame p-6 text-center">
        <p className="text-xs uppercase tracking-[0.3em] text-brass">You're invited to</p>
        <h1 className="neon-text mt-1 font-display text-4xl font-bold">MINE Casino</h1>
        <p className="mt-2 text-sm text-muted">
          Room <span className="font-display text-lg tracking-[0.3em] text-ivory">{code}</span>
        </p>
        {notFound ? (
          <p className="mt-4 text-sm text-crimson-text">
            That room has closed or never existed. <Link className="underline" to="/">Open a new one?</Link>
          </p>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-3 text-left">
            <label className="label" htmlFor="invite-name">Pick a display name</label>
            <input id="invite-name" className="input" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Velvet Vic" autoFocus />
            <button className="btn btn-primary w-full" disabled={busy} type="submit">
              {busy ? 'Finding your seat…' : 'Join the Table'}
            </button>
          </form>
        )}
      </div>
      <ErrorBanner error={error} onDismiss={() => setError(null)} />
    </main>
  );
}

export default function Room() {
  const { code: rawCode } = useParams();
  const code = rawCode.toUpperCase();
  const navigate = useNavigate();
  const [state, setState] = useState(null);
  const [playerId, setPlayerId] = useState(null);
  const [log, setLog] = useState([]);
  const [needProfile, setNeedProfile] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('table');
  const [hostOpen, setHostOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [payouts, setPayouts] = useState([]);
  const [celebration, setCelebration] = useState(null);
  const offsetRef = useRef(0);
  const sessionRef = useRef(getSession(code));

  const showError = useCallback((message) => setError({ message, at: Date.now() }), []);

  const applyJoin = useCallback(
    (res) => {
      sessionRef.current = res.sessionId;
      setSession(code, res.sessionId);
      if (res.hostToken) setHostToken(code, res.hostToken);
      offsetRef.current = res.state.serverNow - Date.now();
      setPlayerId(res.playerId);
      setState(res.state);
      setLog(res.log || []);
      setNeedProfile(false);
      setNotFound(false);
    },
    [code],
  );

  useEffect(() => {
    let alive = true;
    async function join() {
      const sessionId = sessionRef.current;
      if (!sessionId) {
        const check = await emitAck('room:check', { code });
        if (!alive) return;
        if (!check.exists) setNotFound(true);
        setNeedProfile(true);
        return;
      }
      const res = await emitAck('room:join', { code, sessionId });
      if (!alive) return;
      if (res.ok) applyJoin(res);
      else if (res.notFound) {
        clearRoom(code);
        setNotFound(true);
        setNeedProfile(true);
      } else {
        clearRoom(code);
        sessionRef.current = null;
        setNeedProfile(true);
      }
    }
    const onState = (s) => {
      if (s.code !== code) return;
      offsetRef.current = s.serverNow - Date.now();
      setState(s);
    };
    const onLog = (entry) => setLog((l) => [...l, entry].slice(-30));
    const onPayouts = (list) => {
      const stamp = Date.now();
      setPayouts((p) => [...p, ...list.map((x, i) => ({ ...x, key: `${stamp}-${i}` }))]);
      setTimeout(() => setPayouts((p) => p.filter((x) => stamp + 1900 < Date.now() || !x.key.startsWith(String(stamp)))), 2000);
    };
    const onCelebrate = (c) => {
      setCelebration({ ...c, key: Date.now() });
      setTimeout(() => setCelebration((cur) => (cur && Date.now() - cur.key >= 3400 ? null : cur)), 3500);
    };
    const onHostToken = ({ code: c, hostToken }) => {
      if (c === code) setHostToken(code, hostToken);
    };
    socket.on('room:state', onState);
    socket.on('room:log', onLog);
    socket.on('room:payouts', onPayouts);
    socket.on('room:celebrate', onCelebrate);
    socket.on('host:token', onHostToken);
    socket.on('connect', join);
    if (socket.connected) join();
    return () => {
      alive = false;
      socket.off('room:state', onState);
      socket.off('room:log', onLog);
      socket.off('room:payouts', onPayouts);
      socket.off('room:celebrate', onCelebrate);
      socket.off('host:token', onHostToken);
      socket.off('connect', join);
    };
  }, [code, applyJoin]);

  const send = useCallback(
    async (event, payload = {}) => {
      const res = await emitAck(event, payload);
      if (!res.ok && res.error) showError(res.error);
      return res;
    },
    [showError],
  );

  const hostSend = useCallback((event, payload = {}) => send(event, { ...payload, hostToken: getHostToken(code) }), [send, code]);

  const me = useMemo(() => state?.players.find((p) => p.id === playerId) || null, [state, playerId]);
  const isHost = !!state && state.hostId === playerId && !!getHostToken(code);

  async function copyInvite() {
    const url = `${window.location.origin}/room/${code}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      window.prompt('Copy this invite link', url);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  async function leave() {
    socket.emit('room:leave');
    navigate('/');
  }

  if (needProfile || notFound) return <JoinPrompt code={code} notFound={notFound} onJoined={applyJoin} />;
  if (!state || !me) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <p className="neon-text font-display text-2xl">Pulling up a chair…</p>
      </main>
    );
  }

  const offset = offsetRef.current;
  const gameProps = { state, me, send, offset, isHost };
  const stage = (
    <>
      {state.mode === 'lobby' && <Lobby state={state} isHost={isHost} hostSend={hostSend} />}
      {state.mode === 'roulette' && <Roulette {...gameProps} />}
      {state.mode === 'blackjack' && <Blackjack {...gameProps} />}
      {state.mode === 'craps' && <Craps {...gameProps} />}
      {state.mode === 'podium' && <Podium state={state} />}
    </>
  );
  const leaderboard = <Leaderboard state={state} me={me} payouts={payouts} />;
  const betsLog = <BetsLog state={state} me={me} log={log} send={send} />;

  return (
    <div className="flex min-h-screen flex-col">
      <Effects celebration={celebration} />
      <header className="sticky top-0 z-40 border-b border-brass/30 bg-obsidian/95 px-3 py-2 backdrop-blur">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-3 gap-y-2">
          <Link to="/" className="neon-text font-display text-xl font-bold tracking-wide sm:text-2xl" onClick={(e) => e.preventDefault()}>
            MINE Casino
          </Link>
          <div className="flex items-center gap-1.5">
            <span className="rounded-lg border border-brass/50 bg-slate-card px-2 py-1 font-display text-lg font-bold tracking-[0.25em]" data-testid="room-code">
              {code}
            </span>
            <button type="button" className="btn btn-ghost px-3 text-xs" onClick={copyInvite}>
              {copied ? 'Copied!' : 'Copy Invite Link'}
            </button>
          </div>
          <span className="rounded-full border border-slate-line bg-slate-card px-3 py-1 text-xs font-semibold uppercase tracking-wider text-brass-light">
            <span aria-hidden="true">{MODE_ICON[state.mode]}</span> {MODE_LABEL[state.mode]}
          </span>
          <div className="ml-auto flex items-center gap-2">
            <Avatar id={me.avatar} size={34} />
            <div className="leading-tight">
              <div className="max-w-[110px] truncate text-sm font-semibold">
                {me.name} {isHost && <span title="Pit Boss">👑</span>}
              </div>
              <div className="text-xs text-muted">
                <span className="font-semibold text-brass-light" data-testid="my-chips">{fmt(me.chips)}</span> chips • {me.buyIns} buy-in{me.buyIns === 1 ? '' : 's'}
              </div>
            </div>
            {me.canRebuy && (
              <button type="button" className="btn btn-danger px-3 text-xs" disabled={me.rebuyRequested} onClick={() => send('rebuy:request')}>
                {me.rebuyRequested ? 'Rebuy pending…' : 'Request Rebuy'}
              </button>
            )}
            {isHost && (
              <button type="button" className="btn btn-primary px-3 text-xs" onClick={() => setHostOpen(true)}>
                Pit Boss
              </button>
            )}
            <button type="button" className="btn btn-ghost hidden px-3 text-xs sm:inline-flex" onClick={leave}>
              Leave
            </button>
          </div>
        </div>
      </header>

      <div className="px-3">
        <ErrorBanner error={error} onDismiss={() => setError(null)} />
        {state.finalShowdown && (
          <div className="anim-banner mx-auto mt-2 max-w-3xl rounded-xl border-2 border-brass bg-gradient-to-r from-[#3a0d16] via-[#5a1420] to-[#3a0d16] px-4 py-2 text-center font-display text-lg font-bold uppercase tracking-[0.12em] text-brass-light shadow-brass" role="status">
            FINAL SHOWDOWN — NO MAX BETS!
          </div>
        )}
        {!state.finalShowdown && state.noMaxBets && (
          <div className="mx-auto mt-2 max-w-3xl rounded-lg border border-brass/50 px-3 py-1 text-center text-xs font-semibold uppercase tracking-wider text-brass-light">No Max Bets is on</div>
        )}
      </div>

      {/* Desktop: 3 columns */}
      <main className="mx-auto hidden w-full max-w-[1600px] flex-1 grid-cols-[260px_minmax(0,1fr)_320px] gap-3 p-3 lg:grid">
        <aside className="min-w-0">{leaderboard}</aside>
        <section className="min-w-0">{stage}</section>
        <aside className="min-w-0">{betsLog}</aside>
      </main>

      {/* Mobile / tablet: one panel at a time */}
      <main className="flex-1 p-2 pb-24 lg:hidden">
        {tab === 'table' && stage}
        {tab === 'board' && leaderboard}
        {tab === 'bets' && betsLog}
      </main>
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t border-brass/30 bg-obsidian/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label="Room sections">
        {[
          ['table', 'Table', MODE_ICON[state.mode]],
          ['board', `Leaderboard (${state.players.length})`, '🏅'],
          ['bets', 'My Bets & Log', '📜'],
        ].map(([id, label, icon]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            aria-current={tab === id ? 'page' : undefined}
            className={`flex min-h-[56px] flex-col items-center justify-center text-xs font-semibold ${tab === id ? 'text-brass-light' : 'text-muted'}`}
          >
            <span aria-hidden="true" className="text-lg leading-none">{icon}</span>
            {label}
          </button>
        ))}
      </nav>

      {isHost && hostOpen && <PitBoss state={state} me={me} hostSend={hostSend} onClose={() => setHostOpen(false)} />}
    </div>
  );
}
