# 🏏 Auction Arena — Real-time Multiplayer Cricket Auction Game

Host a live IPL-style player auction with friends: create a room, share a 6-character code,
pick one of 10 franchises, bid on the top 150 IPL 2026 players in real time, then run a
Monte Carlo simulation to predict who wins the season. No signup required.

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | Next.js 14 (App Router) · Tailwind CSS · Recharts · socket.io-client |
| Backend | Node.js · Express · Socket.io · better-sqlite3 |
| Data | `ipl_2026_players.csv` seeded into SQLite (swap for Postgres in prod) |
| Ads | Google AdSense via a central `<AdSlot />` component (env-driven, lazy-loaded) |

## Quick start

```bash
npm install     # installs both workspaces (backend + frontend)
npm run dev     # seeds SQLite (top 150 players) + starts backend :4000 and frontend :3000
```

Open http://localhost:3000, create a room, and open a second browser/incognito window to
join with the code. That's a full multiplayer auction on one machine.

Other scripts:

```bash
npm test        # 29 unit tests (auction rules + win-prediction simulation)
npm run seed    # force-reload the player pool from the CSV
npm run build   # production build of the frontend
```

Environment: copy `backend/.env.example` → `backend/.env` and
`frontend/.env.example` → `frontend/.env.local` to override defaults (everything
works with zero config locally).

## Project layout

```
backend/
  data/ipl_2026_players.csv   seed data (top 150 players by rating)
  src/db.js                   SQLite setup
  src/seed.js                 idempotent CSV → DB loader (--force to reload)
  src/lib/auctionEngine.js    PURE auction rules: bid slabs, purse/min-squad guards
  src/lib/simulateWinner.js   PURE simulateWinner(teams, weights, iterations, rng)
  src/weights.json            editable simulation weights
  src/rooms.js                in-memory room manager + live auction loop/timers
  src/index.js                Express + Socket.io server
  tests/                      node --test unit tests
frontend/
  src/app/page.jsx            home: create/join room
  src/app/room/[code]/        lobby → live auction → results (single socket-driven page)
  src/components/AdSlot.jsx   centralized, policy-safe ad placements
  src/components/...          Lobby, AuctionView, Timer, RostersPanel, ResultsView, InterstitialAd
  public/robots.txt, ads.txt  AdSense plumbing (fill ads.txt after approval)
```

## How it works

- **Rooms** — 6-char unambiguous codes. The creator is host. State lives in memory
  (Redis pub/sub is the drop-in upgrade for multi-instance scaling); rooms auto-expire
  after 2h of inactivity (`ROOM_TTL_MINUTES`). Rejoin/refresh works via a token stored
  in `localStorage`.
- **Auction** — two formats: **Mega** (all 150 players, ₹120 Cr purse, 18–25 squads) or
  **Mini** (top 60 players, ₹60 Cr purse, 8–12 squads). Players are drawn one at a time in
  **marquee order** by default — GOAT-tier players first (rating tiers of 10, shuffled
  within each tier) for maximum adrenaline — or fully random.
  Server-owned countdown (`endsAt` timestamp, default 12s, host-configurable 5–60s)
  resets on every bid; highest bidder wins at zero, no bids ⇒ unsold. IPL-style bid
  slabs (+0.1 below ₹2 Cr, +0.2 to ₹5, +0.25 to ₹10, +0.5 above). Teams can never bid
  themselves below what's needed to fill the 18-player minimum squad; max 25 players.
- **Host controls** — start / pause / resume / skip / force-unsold / kick / end early.
- **Prediction** — `simulateWinner(teams, weights, iterations, rng)` is a pure function:
  squad strength = weighted best-XI rating + star power + bench depth, scaled by role
  balance and squad size, then N simulated seasons with gaussian form noise + toss luck.
  Tune everything in `backend/src/weights.json`. Results render as an animated Recharts
  bar chart with per-team strengths/weaknesses.

## Ad monetization (AdSense)

All placements go through `frontend/src/components/AdSlot.jsx` — one file to add,
remove, or move ads.

1. Get approved, then set in `frontend/.env.local`:
   `NEXT_PUBLIC_ADSENSE_CLIENT_ID` (ca-pub-…) and the five
   `NEXT_PUBLIC_ADSENSE_SLOT_{LOBBY,AUCTION,RESULTS,INTERSTITIAL,SIDEBAR}` slot IDs.
2. Replace the placeholder line in `frontend/public/ads.txt` with your publisher line.

Placement map (standard IAB sizes for reference — responsive units flex to fit, the
size listed is what typically fills on desktop):

| Screen | Placement | Slot env | Reference size (W×H px) |
|---|---|---|---|
| Home | top + bottom banners | `LOBBY` | 728×90 leaderboard (responsive) |
| Home / Join screen | left + right side rails (xl+ screens only) | `SIDEBAR` | 160×600 skyscraper |
| Join screen | below the form | `LOBBY` | 320×100 mobile banner (responsive) |
| Lobby | settings column unit | `LOBBY` | 300×250 medium rectangle |
| Lobby | footer banner | `SIDEBAR` | 728×90 leaderboard |
| Auction | between-lots banner (only while **no lot is live**) | `AUCTION` | 468×60 banner (responsive) |
| Auction | sidebar unit below the bid feed | `SIDEBAR` | 300×250 medium rectangle |
| Auction | footer banner | `AUCTION` | 728×90 leaderboard |
| Results | mid-page + footer banners | `RESULTS`/`SIDEBAR` | 728×90 leaderboard |
| Results | column unit beside squads | `RESULTS` | 300×250 medium rectangle |
| Room end | once-per-session interstitial | `INTERSTITIAL` | 336×280 large rectangle |

Every unit renders through `AdSlot.jsx` with reserved height (no CLS) and an
"Advertisement" label. The side rails are fixed at the viewport edges and only appear on
xl+ (≥1280px) viewports where the page content leaves genuine empty side space — they
never overlap content or controls; everything else sits in normal document flow away
from clickable game controls. The AdSense script is injected on `requestIdleCallback`
after first paint so it never blocks the WebSocket or bidding; slots reserve their height
(no CLS) and are labelled "Advertisement" with clear separation from game controls. With
no client ID configured you get neutral placeholder boxes.

## Deployment

The repo is already split for the standard free-tier combo:

- **Frontend → Vercel**: root directory `frontend`, set `NEXT_PUBLIC_SOCKET_URL` to your
  backend URL (plus the AdSense vars).
- **Backend → Railway/Render**: root directory `backend`, start command `npm start`
  (seeds then serves). Set `FRONTEND_ORIGIN=https://your-app.vercel.app` (comma-separate
  multiple origins) and optionally `DATABASE_PATH` to a mounted volume so the player DB
  persists. WebSockets work out of the box on both platforms.

## Tests

`npm test` runs `node --test` against the pure logic:

- **auction.test.js** — bid slab increments, first-bid-at-base, float safety, purse and
  squad-cap guards, min-squad purse protection, immutability of sales.
- **simulate.test.js** — probabilities sum to 100 %, stronger squads win more, seeded-rng
  determinism, sorting, empty/thin/lopsided squad handling, balance scoring.

---

*Original, unaffiliated fan project. Player names/ratings are seed data for a game;
franchise names are used as game labels only — no logos, assets, or branding from any
existing product.*
