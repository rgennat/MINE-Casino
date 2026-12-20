# MINE Casino

Real-time multiplayer casino night in the browser: **European Roulette**, **Blackjack** and **Craps** in private rooms of up to 10 players, all sharing one persistent chip wallet. Anyone can open a room, share the 4-character code or invite link, and the room creator becomes the **Pit Boss**.

## Stack

- **Server:** Node.js, Express, Socket.IO. Authoritative game state lives in memory and is saved to `data/state.json` by a debounced writer (at most once every 2.5 s). All randomness uses `crypto.randomInt()`.
- **Client:** React 18 (Vite), Tailwind CSS, Socket.IO client. Sessions live in `sessionStorage`, so each tab or Incognito window is its own player.
- **Production:** one process serves the built client and Socket.IO on a single port, with an `index.html` fallback so `/room/:code` links survive refreshes.

## Run locally

```bash
npm install
npm run dev      # Express + Socket.IO on :3001, Vite dev server on :5173 (proxies the socket)
```

Open http://localhost:5173.

Production build:

```bash
npm run build    # builds client/dist
npm start        # serves everything on PORT (default 3001)
```

Tests for the payout and rules logic:

```bash
npm test
```

## Deploy on Render

Create a **Web Service** from this repository with:

| Setting | Value |
| --- | --- |
| Environment | Node |
| Build Command | `npm install && npm run build` |
| Start Command | `npm start` |

Render sets `PORT` automatically. Room state is written to the local disk, which is ephemeral on Render; rooms survive restarts only while the instance keeps its filesystem.

## House rules

- Betting windows and Blackjack turns are fixed at **25 seconds**. Minimum bet 25; maximum 250 chips per player per round unless the Pit Boss turns on **No Max Bets** or starts the **Final Showdown**.
- Buy-ins (+1,000 chips) are approved automatically once a player drops below 25 chips, up to the room's max rebuys. They are refused while the player has live bets on the table, and a request made mid-round (roulette spinning, blackjack cards out, craps dice in the air) is queued and lands when that round settles. Every buy-in is announced to the room.
- Streaks: each settled round counts once per player, using the net of all their bets in it (rounds they sat out are skipped; a net-zero push neither breaks nor extends a streak). Win or loss runs of 3+ are announced to the room, and the leaderboard shows the current run (W/L) from 2.
- Rooms with nobody online are removed after 24 hours.
- **Rejoining:** joining with the display name of a player who is offline (case and spacing ignored) reclaims that player: same seat, chips, buy-ins, streak, live bets and Pit Boss status. A name that belongs to someone online is rejected. Rejoins don't count toward the 10-player cap.
- **Blackjack seats** follow the room: one seat per online player, plus anyone who left mid-hand until that hand settles. Players who join mid-hand sit out until the next betting phase.
- **Active bets** highlight any bet or player total of 100+ chips, tag the top wager at the table as High Roller (when it is 100+), and mark bets shared by two or more players.

Setting `MINE_E2E=1` enables a test-only socket event used by the browser tests to stack the Blackjack shoe. Leave it unset in production.
