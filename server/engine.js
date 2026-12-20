import { randomUUID } from 'node:crypto';
import { pick } from './rng.js';
import {
  AVATARS,
  LOG_CAP,
  MAX_PLAYERS,
  MIN_BET,
  MODES,
  RECENT_BETS_CAP,
  REBUY_CHIPS,
  ROOM_CODE_ALPHABET,
  ROOM_TTL_MS,
  ROUND_CAP,
  STREAK_ALERT,
} from './constants.js';
import * as roulette from './games/roulette.js';
import * as blackjack from './games/blackjack.js';
import * as craps from './games/craps.js';
import { quip } from './quips.js';

const GAMES = { roulette, blackjack, craps };
const CHIP_VALUES = [25, 50, 100, 250, 500];

function cleanName(name) {
  return String(name || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
}

function clampInt(v, min, max, fallback) {
  const n = Math.floor(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function createEngine({ io, saver, initialRooms = {} }) {
  const rooms = initialRooms;

  const api = {
    rooms,

    schedule(room, ms, fn) {
      clearTimeout(room.timerHandle);
      room.timerHandle = setTimeout(() => {
        room.timerHandle = null;
        try {
          fn();
        } catch (err) {
          console.error('[timer]', err);
        }
        saver.schedule();
      }, ms);
    },

    clearTimer(room) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    },

    hasOnline(room) {
      return Object.values(room.players).some((p) => p.online);
    },

    log(room, text, kind = 'dealer', extra = {}) {
      const entry = { id: randomUUID().slice(0, 8), ts: Date.now(), kind, text, ...extra };
      room.log.push(entry);
      if (room.log.length > LOG_CAP) room.log.splice(0, room.log.length - LOG_CAP);
      io.to(room.code).emit('room:log', entry);
    },

    pushHistory(room, item) {
      room.history = [{ ...item, ts: Date.now() }, ...room.history].slice(0, 10);
    },

    payouts(room, list) {
      if (list.length) io.to(room.code).emit('room:payouts', list);
    },

    celebrate(room, payload) {
      io.to(room.code).emit('room:celebrate', payload);
    },

    capFor(room) {
      return room.noMaxBets ? Infinity : ROUND_CAP;
    },

    validChip(room, amount) {
      if (!Number.isInteger(amount) || !CHIP_VALUES.includes(amount)) return 'Use one of the table chips.';
      if (amount === 500 && !room.noMaxBets) return 'The 500 chip only comes out when No Max Bets is on.';
      return null;
    },

    checkWager(room, player, current, add) {
      if (add < MIN_BET && current === 0) return `Minimum bet is ${MIN_BET} chips.`;
      if (add > player.chips) return `Not enough chips — you have ${player.chips}.`;
      const cap = api.capFor(room);
      if (current + add > cap) return `Table max is ${cap} chips per round. Ask the Pit Boss about No Max Bets!`;
      return null;
    },

    notice(room, payload) {
      io.to(room.code).emit('room:notice', { id: randomUUID().slice(0, 8), ...payload });
    },

    /** Called once per player per settled round with the net of all their bets in it. Pushes (net 0) leave the streak untouched. */
    recordResult(room, player, { game, label, net, wagered }) {
      const outcome = net > 0 ? 'W' : net < 0 ? 'L' : 'P';
      player.recentBets = [{ id: randomUUID().slice(0, 8), game, label, net, outcome, ts: Date.now() }, ...player.recentBets].slice(0, RECENT_BETS_CAP);
      const prev = player.streak || 0;
      if (net > 0) player.streak = prev > 0 ? prev + 1 : 1;
      else if (net < 0) player.streak = prev < 0 ? prev - 1 : -1;
      if (player.streak !== prev) announceStreak(room, player, prev);
      const s = player.stats;
      s.totalWagered += wagered;
      s.biggestWin = Math.max(s.biggestWin, net);
      s.bestStreak = Math.max(s.bestStreak, player.streak);
      s.worstStreak = Math.min(s.worstStreak, player.streak);
      s.netProfit = player.chips - s.bankIn;
    },

    broadcast(room) {
      io.to(room.code).emit('room:state', publicRoom(room));
    },

    touch(room) {
      room.lastActivity = Date.now();
      saver.schedule();
    },

    /** Games call this once a round has settled; queued buy-ins land here. */
    roundEnded(room) {
      for (const id of room.playerOrder) {
        const p = room.players[id];
        if (!p?.rebuyRequested) continue;
        p.rebuyRequested = false;
        if (buyInError(room, p)) api.log(room, `${p.name}'s queued buy-in was dropped — no longer eligible.`, 'system');
        else grantBuyIn(room, p);
      }
    },
  };

  function announceStreak(room, player, prev) {
    const n = Math.abs(player.streak);
    if (n >= STREAK_ALERT) {
      const hot = player.streak > 0;
      const text = hot ? `${player.name} is on fire — ${n} wins in a row!` : `${player.name} is ice cold — ${n} losses in a row.`;
      api.log(room, text, hot ? 'win' : 'pit');
      api.notice(room, { kind: hot ? 'hot' : 'cold', playerId: player.id, streak: player.streak, text });
    } else if (Math.abs(prev) >= STREAK_ALERT) {
      api.log(room, prev > 0 ? `${player.name}'s ${prev}-win heater cools off.` : `${player.name} snaps a ${-prev}-loss skid!`, 'system');
    }
  }

  function roundInProgress(room) {
    const g = GAMES[room.mode];
    return !!g && g.inRound(room);
  }

  function buyInError(room, player) {
    if (player.chips >= MIN_BET) return `Buy-ins open once you are under ${MIN_BET} chips.`;
    if (player.buyIns > room.settings.maxRebuys) return 'You have used every buy-in for this room.';
    if (activeBetFor(room, player.id) > 0) return 'You still have bets on the table — buy in once they settle.';
    return null;
  }

  function grantBuyIn(room, p) {
    p.chips += REBUY_CHIPS;
    p.buyIns += 1;
    p.stats.totalRebuys += 1;
    p.stats.bankIn += REBUY_CHIPS;
    const text = `${p.name} buys in for another ${REBUY_CHIPS.toLocaleString()} chips (buy-in #${p.buyIns}).`;
    api.log(room, text, 'pit');
    api.notice(room, { kind: 'buyin', playerId: p.id, text });
    api.payouts(room, [{ playerId: p.id, delta: REBUY_CHIPS, kind: 'rebuy' }]);
  }

  // Restored rooms: nobody is connected yet, and any round cut off by a restart is voided and refunded.
  for (const room of Object.values(rooms)) {
    room.timerHandle = null;
    room.sockets = {};
    for (const p of Object.values(room.players)) p.online = false;
    for (const g of Object.values(GAMES)) g.stop(api, room);
    api.roundEnded(room);
  }

  function newCode() {
    for (let i = 0; i < 1000; i++) {
      let code = '';
      for (let j = 0; j < 4; j++) code += pick(ROOM_CODE_ALPHABET);
      if (!rooms[code]) return code;
    }
    throw new Error('Out of room codes');
  }

  function newPlayer(room, name) {
    const used = new Set(Object.values(room.players).map((p) => p.avatar));
    const avatar = AVATARS.find((a) => !used.has(a)) || AVATARS[Object.keys(room.players).length % AVATARS.length];
    let finalName = cleanName(name) || 'Guest';
    const names = new Set(Object.values(room.players).map((p) => p.name.toLowerCase()));
    if (names.has(finalName.toLowerCase())) {
      let i = 2;
      while (names.has(`${finalName} ${i}`.toLowerCase())) i++;
      finalName = `${finalName.slice(0, 13)} ${i}`;
    }
    const chips = room.settings.startingChips;
    const player = {
      id: randomUUID().slice(0, 12),
      sessionId: randomUUID(),
      name: finalName,
      avatar,
      chips,
      buyIns: 1,
      rebuyRequested: false,
      recentBets: [],
      streak: 0,
      online: false,
      joinedAt: Date.now(),
      stats: { biggestWin: 0, totalRebuys: 0, netProfit: 0, totalWagered: 0, bestStreak: 0, worstStreak: 0, bankIn: chips },
    };
    room.players[player.id] = player;
    room.playerOrder.push(player.id);
    return player;
  }

  function createRoom({ name, startingChips, buyIn, maxRebuys }) {
    const code = newCode();
    const room = {
      code,
      createdAt: Date.now(),
      lastActivity: Date.now(),
      settings: {
        startingChips: clampInt(startingChips, 100, 1_000_000, 1000),
        buyInDollars: clampInt(buyIn, 0, 100_000, 20),
        maxRebuys: clampInt(maxRebuys, 0, 50, 2),
      },
      hostToken: randomUUID(),
      hostId: null,
      noMaxBets: false,
      finalShowdown: false,
      mode: 'lobby',
      players: {},
      playerOrder: [],
      log: [],
      history: [],
      podium: null,
      roulette: roulette.initState(),
      blackjack: blackjack.initState(),
      craps: craps.initState(),
      timerHandle: null,
      sockets: {},
    };
    rooms[code] = room;
    const host = newPlayer(room, name);
    room.hostId = host.id;
    api.log(room, `${host.name} opens the doors to MINE Casino. The Pit Boss is in!`, 'pit');
    saver.schedule();
    return { room, player: host };
  }

  function activeBetFor(room, pid) {
    const g = GAMES[room.mode];
    return g ? g.activeBet(room, pid) : 0;
  }

  function computePodium(room) {
    const players = room.playerOrder.map((id) => room.players[id]).filter(Boolean);
    const standings = [...players].sort((a, b) => b.chips - a.chips).map((p) => ({ playerId: p.id, chips: p.chips, net: p.chips - p.stats.bankIn }));
    const best = (fn, min = 1) => {
      let top = null;
      for (const p of players) if (fn(p) >= min && (!top || fn(p) > fn(top))) top = p;
      return top;
    };
    const awards = [];
    const hr = best((p) => p.stats.totalWagered);
    if (hr) awards.push({ key: 'highRoller', title: 'High Roller', playerId: hr.id, detail: `${hr.stats.totalWagered.toLocaleString()} chips wagered` });
    const hs = best((p) => p.stats.bestStreak, 2);
    if (hs) awards.push({ key: 'hotStreak', title: 'Hot Streak', playerId: hs.id, detail: `${hs.stats.bestStreak} wins in a row` });
    const bw = best((p) => p.stats.biggestWin);
    if (bw) awards.push({ key: 'biggestWin', title: 'Biggest Single Win', playerId: bw.id, detail: `+${bw.stats.biggestWin.toLocaleString()} in one round` });
    const mr = best((p) => p.stats.totalRebuys);
    if (mr) awards.push({ key: 'cooler', title: 'The Cooler / Most Rebuys', playerId: mr.id, detail: `${mr.stats.totalRebuys} rebuy${mr.stats.totalRebuys === 1 ? '' : 's'}` });
    else {
      const cold = best((p) => -p.stats.worstStreak, 2);
      if (cold) awards.push({ key: 'cooler', title: 'The Cooler', playerId: cold.id, detail: `${-cold.stats.worstStreak} losses in a row` });
    }
    return { standings, awards, at: Date.now() };
  }

  function publicRoom(room) {
    const g = GAMES[room.mode];
    return {
      code: room.code,
      mode: room.mode,
      hostId: room.hostId,
      noMaxBets: room.noMaxBets,
      finalShowdown: room.finalShowdown,
      settings: room.settings,
      minBet: MIN_BET,
      maxBet: room.noMaxBets ? null : ROUND_CAP,
      rebuyChips: REBUY_CHIPS,
      roundInProgress: roundInProgress(room),
      maxPlayers: MAX_PLAYERS,
      serverNow: Date.now(),
      players: room.playerOrder
        .map((id) => room.players[id])
        .filter(Boolean)
        .map((p) => ({
          id: p.id,
          name: p.name,
          avatar: p.avatar,
          chips: p.chips,
          buyIns: p.buyIns,
          rebuyRequested: p.rebuyRequested,
          canRebuy: p.chips < MIN_BET && p.buyIns <= room.settings.maxRebuys,
          recentBets: p.recentBets,
          streak: p.streak,
          online: p.online,
          stats: { ...p.stats, netProfit: p.chips - p.stats.bankIn },
          activeBet: activeBetFor(room, p.id),
        })),
      history: room.history,
      podium: room.mode === 'podium' ? room.podium : null,
      game: g ? g.publicState(room) : null,
    };
  }

  function setMode(room, mode, byName) {
    if (!MODES.includes(mode)) return 'Unknown game mode.';
    if (room.mode === mode) return null;
    const cur = GAMES[room.mode];
    api.clearTimer(room);
    if (cur) cur.stop(api, room);
    api.roundEnded(room);
    room.mode = mode;
    const next = GAMES[mode];
    if (next) next.start(api, room);
    if (mode === 'podium') room.podium = computePodium(room);
    const open = {
      lobby: `${byName} calls everyone back to the lounge.`,
      roulette: quip('rouletteOpen'),
      blackjack: quip('bjOpen'),
      craps: quip('crapsOpen'),
      podium: quip('podium'),
    };
    api.log(room, open[mode], 'pit');
    return null;
  }

  function ensureRunning(room) {
    const g = GAMES[room.mode];
    if (!g) return;
    if (room.mode === 'craps') {
      craps.ensureShooter(room);
      if (room.craps.phase === 'idle') g.start(api, room);
      return;
    }
    if (room[room.mode].phase === 'idle') g.start(api, room);
  }

  function attach(socket, room, player, announce = true) {
    socket.join(room.code);
    socket.data.code = room.code;
    socket.data.playerId = player.id;
    room.sockets[player.id] = (room.sockets[player.id] || 0) + 1;
    const wasOnline = player.online;
    player.online = true;
    room.emptySince = null;
    if (!wasOnline && announce) api.log(room, `${player.name} is back at the table.`, 'system');
    ensureRunning(room);
    api.touch(room);
  }

  function detach(socket) {
    const { code, playerId } = socket.data;
    const room = rooms[code];
    if (!room) return;
    const player = room.players[playerId];
    socket.data.code = null;
    socket.data.playerId = null;
    if (!player) return;
    room.sockets[playerId] = Math.max(0, (room.sockets[playerId] || 1) - 1);
    if (room.sockets[playerId] === 0) {
      player.online = false;
      api.log(room, `${player.name} steps away from the table.`, 'system');
      if (room.mode === 'craps' && craps.ensureShooter(room) && room.craps.shooterId) {
        api.log(room, `Dice pass to ${room.players[room.craps.shooterId].name}.`, 'dealer');
      }
      if (!api.hasOnline(room)) room.emptySince = Date.now();
    }
    api.touch(room);
    api.broadcast(room);
  }

  function findByName(room, name) {
    const key = cleanName(name).toLowerCase();
    return Object.values(room.players).find((p) => p.name.toLowerCase() === key) || null;
  }

  /** Reattach a returning (offline) player by name. Fresh credentials lock out whatever tab held the old ones. */
  function reclaim(room, player) {
    player.sessionId = randomUUID();
    if (room.hostId === player.id) room.hostToken = randomUUID();
    return player;
  }

  function joinPayload(room, player) {
    return {
      ok: true,
      code: room.code,
      playerId: player.id,
      sessionId: player.sessionId,
      hostToken: room.hostId === player.id ? room.hostToken : null,
      log: room.log.slice(-LOG_CAP),
      state: publicRoom(room),
    };
  }

  function isHost(socket, room, token) {
    return room.hostId === socket.data.playerId && token === room.hostToken;
  }

  const hostActions = {
    mode(room, host, { mode }) {
      return setMode(room, mode, host.name);
    },
    noMax(room, host, { on }) {
      room.noMaxBets = !!on;
      if (!room.noMaxBets) room.finalShowdown = false;
      api.log(room, room.noMaxBets ? 'Pit Boss lifts the ceiling — No Max Bets! Wager up to your whole stack.' : `Table max is back to ${ROUND_CAP} chips per round.`, 'pit');
      return null;
    },
    showdown(room) {
      room.noMaxBets = true;
      room.finalShowdown = true;
      api.log(room, quip('showdown'), 'pit');
      api.celebrate(room, { kind: 'showdown', text: 'FINAL SHOWDOWN — NO MAX BETS!' });
      return null;
    },
    adjust(room, host, { playerId, delta }) {
      const p = room.players[playerId];
      if (!p) return 'No such player.';
      const d = Math.trunc(Number(delta));
      if (!Number.isFinite(d) || d === 0 || Math.abs(d) > 1_000_000) return 'Enter a chip amount to add or remove.';
      if (p.chips + d < 0) return `${p.name} only has ${p.chips} chips.`;
      p.chips += d;
      p.stats.bankIn += d;
      api.log(room, `Pit Boss ${d > 0 ? 'adds' : 'removes'} ${Math.abs(d).toLocaleString()} chips ${d > 0 ? 'to' : 'from'} ${p.name}'s stack.`, 'pit');
      api.payouts(room, [{ playerId: p.id, delta: d, kind: 'adjust' }]);
      return null;
    },
    force(room, host, { action }) {
      const g = GAMES[room.mode];
      if (!g) return 'Switch to a game first.';
      return g.force(api, room, action);
    },
    reset(room, host) {
      const g = GAMES[room.mode];
      if (!g) return 'Nothing to reset in the lounge.';
      api.clearTimer(room);
      g.stop(api, room);
      api.log(room, `${host.name} resets the round — all bets returned. Clean slate!`, 'pit');
      api.roundEnded(room);
      g.start(api, room);
      return null;
    },
    transfer(room, host, { playerId }) {
      const p = room.players[playerId];
      if (!p || p.id === host.id) return 'Pick another player to hand the keys to.';
      room.hostId = p.id;
      room.hostToken = randomUUID();
      api.log(room, `${host.name} hands the Pit Boss keys to ${p.name}. New management!`, 'pit');
      for (const s of io.sockets.sockets.values()) {
        if (s.data.code === room.code && s.data.playerId === p.id) s.emit('host:token', { code: room.code, hostToken: room.hostToken });
      }
      return null;
    },
  };

  function wire(socket) {
    const reply = (ack, payload) => (typeof ack === 'function' ? ack(payload) : undefined);

    socket.on('room:check', (payload, ack) => {
      const code = String(payload?.code || '').toUpperCase();
      const room = rooms[code];
      reply(ack, { exists: !!room, full: room ? Object.keys(room.players).length >= MAX_PLAYERS : false });
    });

    socket.on('room:create', (payload, ack) => {
      try {
        if (!cleanName(payload?.name)) return reply(ack, { ok: false, error: 'Every legend needs a name. Add yours!' });
        if (socket.data.code) detach(socket);
        const { room, player } = createRoom(payload || {});
        attach(socket, room, player, false);
        reply(ack, joinPayload(room, player));
        api.broadcast(room);
      } catch (err) {
        console.error(err);
        reply(ack, { ok: false, error: 'Could not open a room right now.' });
      }
    });

    socket.on('room:join', (payload, ack) => {
      const code = String(payload?.code || '').toUpperCase().trim();
      const room = rooms[code];
      if (!room) return reply(ack, { ok: false, notFound: true, error: `No room with code ${code || '????'}. Double-check the code?` });
      let player = payload?.sessionId ? Object.values(room.players).find((p) => p.sessionId === payload.sessionId) : null;
      let announce = true;
      if (!player) {
        const name = cleanName(payload?.name);
        if (!name) return reply(ack, { ok: false, needProfile: true });
        const existing = findByName(room, name);
        if (existing?.online) return reply(ack, { ok: false, nameTaken: true, error: `The name "${existing.name}" is already in use at this table. Pick another one.` });
        if (existing) {
          player = reclaim(room, existing);
        } else {
          announce = false;
          if (Object.keys(room.players).length >= MAX_PLAYERS) return reply(ack, { ok: false, error: 'This table is full (10 players). Ask the Pit Boss for a new room!' });
          player = newPlayer(room, name);
          api.log(room, `${player.name} walks in, fresh ${room.settings.startingChips.toLocaleString()} chips in hand.`, 'pit');
        }
      }
      if (socket.data.code && (socket.data.code !== code || socket.data.playerId !== player.id)) detach(socket);
      if (socket.data.code !== code) attach(socket, room, player, announce);
      reply(ack, joinPayload(room, player));
      api.broadcast(room);
    });

    const withPlayer = (event, fn) => {
      socket.on(event, (payload, ack) => {
        const room = rooms[socket.data.code];
        const player = room?.players[socket.data.playerId];
        if (!room || !player) return reply(ack, { ok: false, error: 'You are not seated in a room. Refresh to rejoin.' });
        try {
          const err = fn(room, player, payload || {});
          if (err) return reply(ack, { ok: false, error: err });
          reply(ack, { ok: true });
          api.touch(room);
          api.broadcast(room);
        } catch (e) {
          console.error(`[${event}]`, e);
          reply(ack, { ok: false, error: 'The dealer fumbled that one. Try again?' });
        }
      });
    };

    for (const g of Object.values(GAMES)) {
      for (const [event, h] of Object.entries(g.handlers)) {
        const gameName = event.startsWith('bj:') ? 'blackjack' : event.split(':')[0];
        withPlayer(event, (room, player, payload) => {
          if (room.mode !== gameName) return 'That table is not open right now.';
          return h(api, room, player, payload);
        });
      }
    }

    let lastChat = 0;
    withPlayer('chat:send', (room, player, { text }) => {
      const msg = String(text || '').replace(/\s+/g, ' ').trim().slice(0, 140);
      if (!msg) return 'Say something sparkling!';
      if (Date.now() - lastChat < 700) return 'Easy, tiger — one message at a time.';
      lastChat = Date.now();
      api.log(room, msg, 'chat', { playerId: player.id, name: player.name, avatar: player.avatar });
      return null;
    });

    // Buy-ins are approved automatically but only land between rounds; a mid-round request is queued for roundEnded().
    withPlayer('rebuy:request', (room, player) => {
      if (player.rebuyRequested) return 'Your buy-in is already queued for the end of this round.';
      const err = buyInError(room, player);
      if (err) return err;
      if (roundInProgress(room)) {
        player.rebuyRequested = true;
        api.log(room, `${player.name}'s buy-in is queued — chips land when this round ends.`, 'system');
        return null;
      }
      grantBuyIn(room, player);
      return null;
    });

    for (const [name, fn] of Object.entries(hostActions)) {
      withPlayer(`host:${name}`, (room, player, payload) => {
        if (!isHost(socket, room, payload.hostToken)) return 'Only the Pit Boss can do that.';
        return fn(room, player, payload);
      });
    }

    socket.on('room:leave', () => detach(socket));
    socket.on('disconnect', () => detach(socket));
  }

  function sweep() {
    const now = Date.now();
    for (const [code, room] of Object.entries(rooms)) {
      if (!api.hasOnline(room) && now - room.lastActivity > ROOM_TTL_MS) {
        api.clearTimer(room);
        delete rooms[code];
        saver.schedule();
      }
    }
  }

  return { api, wire, sweep, createRoom, newPlayer, publicRoom, setMode, rooms };
}
