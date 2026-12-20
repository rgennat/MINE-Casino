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
- Rebuys (+1,000 chips) can be requested once a player drops below 25 chips, up to the room's max rebuys, and need Pit Boss approval.
- Rooms with nobody online are removed after 24 hours.
