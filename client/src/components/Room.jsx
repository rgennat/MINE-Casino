import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { LogOut, ScrollText, Shield, Users, Zap } from 'lucide-react';
import { MODE_META } from '../lib/modes.js';
import { socket, emitAck } from '../lib/socket.js';
import { clearRoom, getHostToken, getSession, setHostToken, setSession } from '../lib/session.js';
import { useMedia } from '../lib/useMedia.js';
import { Avatar, ErrorBanner, fmt } from './ui.jsx';
import Brand from './Brand.jsx';
import Leaderboard from './Leaderboard.jsx';
import BetsLog from './BetsLog.jsx';
import PitBoss from './PitBoss.jsx';
import Lobby from './Lobby.jsx';
import Podium from './Podium.jsx';
import Effects from './Effects.jsx';
import Notices from './Notices.jsx';
import BuyInBar from './BuyIn.jsx';
import { ActiveBetsStrip } from './ActiveBets.jsx';
import Roulette from '../games/Roulette.jsx';
import Blackjack from '../games/Blackjack.jsx';
import Craps from '../games/Craps.jsx';

function JoinPrompt({ code, onJoined, notFound }) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  async function submit(e) {
    e.preventDefault();
    if (!name.trim()) return setError({ message: 'Add a display name so the table knows who you are.', at: Date.now() });
    setBusy(true);
    const res = await emitAck('room:join', { code, name });
    setBusy(false);
    if (!res.ok) return setError({ message: res.error, at: Date.now() });
    onJoined(res);
  }
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center px-4">
      <div className="mb-6 text-center">
        <Brand size="lg" />
      </div>
      <div className="panel p-5">
        <p className="text-sm text-ink-muted">You're invited to room</p>
        <p className="mt-1 text-2xl font-semibold tracking-[0.3em]">{code}</p>
        {notFound ? (
          <p className="mt-4 text-sm text-danger">
            This room has closed or doesn't exist.{' '}
            <Link className="font-semibold underline" to="/">
              Open a new one
            </Link>
          </p>
        ) : (
          <form onSubmit={submit} className="mt-5 space-y-3">
            <label className="label" htmlFor="invite-name">Display name</label>
            <input id="invite-name" className="input" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} placeholder="Velvet Vic" autoFocus />
            <button className="btn btn-primary w-full" disabled={busy} type="submit">
              {busy ? 'Finding your seat…' : 'Join the table'}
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
  const isDesktop = useMedia('(min-width: 1024px)');
  const [state, setState] = useState(null);
  const [playerId, setPlayerId] = useState(null);
  const [log, setLog] = useState([]);
  const [needProfile, setNeedProfile] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState(null);
  const [tab, setTab] = useState('table');
  const [hostOpen, setHostOpen] = useState(false);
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
      const stamp = `${Date.now()}-${Math.random()}`;
      setPayouts((p) => [...p, ...list.map((x, i) => ({ ...x, batch: stamp, key: `${stamp}-${i}` }))]);
      setTimeout(() => setPayouts((p) => p.filter((x) => x.batch !== stamp)), 2000);
    };
    const onCelebrate = (c) => {
      const key = Date.now();
      setCelebration({ ...c, key });
      setTimeout(() => setCelebration((cur) => (cur?.key === key ? null : cur)), 3200);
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

  function leave() {
    if (!window.confirm('Leave this room? Your chips stay saved and you can rejoin with the room code.')) return;
    socket.emit('room:leave');
    navigate('/');
  }

  if (needProfile || notFound) return <JoinPrompt code={code} notFound={notFound} onJoined={applyJoin} />;
  if (!state || !me) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <p className="text-sm text-ink-muted">Joining room {code}…</p>
      </main>
    );
  }

  const offset = offsetRef.current;
  const gameProps = { state, me, send, offset, isHost, payouts };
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
  const betsLog = <BetsLog state={state} me={me} log={log} send={send} mobile={!isDesktop} />;
  const mode = MODE_META[state.mode];

  return (
    <div className="flex min-h-screen flex-col">
      <Effects celebration={celebration} />
      <Notices meId={me.id} />
      <header className="sticky top-0 z-40 border-b border-line bg-[rgba(11,14,19,0.95)] backdrop-blur" data-testid="room-header">
        {isDesktop ? (
          <div className="mx-auto flex max-w-[1600px] items-center gap-3 px-4 py-2">
            <Brand />
            <span className="rounded-lg border border-line-strong bg-surface-2 px-2.5 py-1.5 text-sm font-semibold tracking-[0.2em]" data-testid="room-code" aria-label={`Room code ${code}`}>
              {code}
            </span>
            <span className="badge py-1 text-ink">
              <mode.Icon size={13} aria-hidden="true" /> {mode.label}
            </span>
            <div className="ml-auto flex min-w-0 items-center gap-2">
              <Avatar id={me.avatar} size={32} />
              <div className="min-w-0 leading-tight">
                <div className="truncate text-sm font-semibold">{me.name}</div>
                <div className="text-xs text-ink-muted">
                  <span className="font-semibold text-gold tabular" data-testid="my-chips">{fmt(me.chips)}</span> chips · {me.buyIns} buy-in{me.buyIns === 1 ? '' : 's'}
                </div>
              </div>
              {isHost && (
                <button type="button" className="btn btn-primary relative px-3" onClick={() => setHostOpen(true)} aria-label="Pit Boss">
                  <Shield size={16} aria-hidden="true" />
                  <span>Pit Boss</span>
                </button>
              )}
              <button type="button" className="btn btn-quiet px-3" onClick={leave} aria-label="Leave room" title="Leave room">
                <LogOut size={16} />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex h-12 items-center gap-1.5 px-2.5">
            <Brand size="sm" />
            <span className="shrink-0 rounded-md border border-line-strong bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold tracking-[0.12em]" data-testid="room-code" aria-label={`Room code ${code}`}>
              {code}
            </span>
            <div className="ml-auto flex min-w-0 items-center gap-1.5">
              <Avatar id={me.avatar} size={24} />
              <div className="min-w-0 leading-tight">
                <div className="truncate text-[11px] font-semibold">{me.name}</div>
                <div className="truncate text-[11px] font-semibold text-gold tabular" data-testid="my-chips" aria-label={`${fmt(me.chips)} chips, ${me.buyIns} buy-ins`}>
                  {fmt(me.chips)}
                </div>
              </div>
              {isHost && (
                <button type="button" className="btn btn-primary relative h-8 min-h-0 w-8 shrink-0 px-0" onClick={() => setHostOpen(true)} aria-label="Pit Boss">
                  <Shield size={15} aria-hidden="true" />
                </button>
              )}
              <button type="button" className="btn btn-secondary h-8 min-h-0 w-8 shrink-0 px-0" onClick={leave} aria-label="Leave room" title="Leave room" data-testid="leave-room">
                <LogOut size={15} />
              </button>
            </div>
          </div>
        )}
      </header>

      <div className="px-3">
        <ErrorBanner error={error} onDismiss={() => setError(null)} />
        <BuyInBar state={state} me={me} send={send} />
        {state.finalShowdown ? (
          <div className="anim-in mx-auto mt-3 flex max-w-3xl items-center justify-center gap-2 rounded-xl border border-gold bg-gold-soft px-4 py-2 text-center text-sm font-bold uppercase tracking-[0.12em] text-gold" role="status">
            <Zap size={16} aria-hidden="true" /> FINAL SHOWDOWN — NO MAX BETS!
          </div>
        ) : (
          state.noMaxBets && <div className="mx-auto mt-3 max-w-3xl rounded-lg border border-line px-3 py-1.5 text-center text-xs font-semibold text-gold">No Max Bets is on</div>
        )}
      </div>

      {isDesktop ? (
        <main className="mx-auto grid w-full max-w-[1600px] flex-1 grid-cols-[248px_minmax(0,1fr)_300px] gap-4 p-4 xl:grid-cols-[272px_minmax(0,1fr)_320px]">
          <aside className="min-w-0">{leaderboard}</aside>
          <section className="min-w-0">{stage}</section>
          <aside className="min-w-0">{betsLog}</aside>
        </main>
      ) : (
        <>
          <main className="w-full min-w-0 flex-1 p-3 pb-24">
            {tab === 'table' && (
              <>
                {state.game && state.mode === 'craps' && <ActiveBetsStrip state={state} me={me} onOpen={() => setTab('bets')} />}
                {stage}
              </>
            )}
            {tab === 'board' && leaderboard}
            {tab === 'bets' && betsLog}
          </main>
          <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-3 border-t border-line bg-[rgba(11,14,19,0.95)] pb-[env(safe-area-inset-bottom)] backdrop-blur" aria-label="Room sections">
            {[
              ['table', 'Table', mode.Icon],
              ['board', `Leaderboard (${state.players.length})`, Users],
              ['bets', 'My Bets & Log', ScrollText],
            ].map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                aria-current={tab === id ? 'page' : undefined}
                className={`flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-semibold ${tab === id ? 'text-gold' : 'text-ink-muted'}`}
              >
                <Icon size={20} aria-hidden="true" />
                {label}
              </button>
            ))}
          </nav>
        </>
      )}

      {isHost && hostOpen && <PitBoss state={state} me={me} hostSend={hostSend} onClose={() => setHostOpen(false)} />}
    </div>
  );
}
