# FUSE CRYSTAL

**Match to crystallize. Grow it. Detonate it all at once.** — a 1v1 real-time chain-detonation puzzle battle that runs in the browser (PC & mobile). Single `index.html`, vanilla JS + Canvas, no build step, no server.

Play: https://dorondo0000.github.io/fuse-crystal/

## Rules
- Match 3+ tiles: they don't vanish, they **crystallize** in place. Crystals don't count toward matches — grow a crystal by making another 3-match next to it. Touching same-color crystals merge into one blob (3 cells ×1 · 6 ×2 · 9 ×4 · 12 ×8 · 15 ×16). Matches created by refills just explode.
- **Ignite** a crystal: every touching blob of another color chain-detonates; linked blobs share the highest multiplier, +15% per extra blob.
- Attacks drop **garbage shards** (colored 1-cell blobs) on the opponent after a 2.5s warning, at most 7 per wave. Detonating while garbage is incoming offsets it first.
- 1-cell blobs can be dragged freely — stick them to a same-color blob or chain them in to send them back. 14 shards on your board = defeat. From 1:30, sudden death drips shards on both sides and boosts attacks.

## Modes
- **Online 1v1 (P2P)** — public room list or private room (code / `?room=CODE` link), nickname, one-line chat
- **Score Attack** (2 min, garbage keeps dripping in) · **Daily Challenge** (same date-based seed for everyone) · **vs Bot** (3 levels) · Practice · Watch bots
- Local records (best score, today's best, best hit, vs-bot W/L) in `localStorage`. English by default, Korean toggle.
- **Online leaderboard** for Daily Challenge (per day) and Score Attack (all-time), best entry per player.

## Structure
- `/*LOGIC-BEGIN*/ ~ /*LOGIC-END*/`: pure, deterministic game logic (60 tick fixed step, seeded RNG, `Match.input(p, action, tick)` input queue) + `Lockstep` (inputs scheduled 8 ticks ahead and exchanged, simulation only advances to the tick both sides' inputs are known, state hash compared every 60 ticks).
- Below that: rendering, input, sound, i18n, networking (reads logic state only).
- Online: PeerJS (WebRTC data channel). Only signaling uses the public PeerJS server; game data goes peer-to-peer.
- Public room lobby without a server: one of the players on the main menu holds a fixed PeerJS id (`fusecrystal-lobby-v1`) and keeps the room list; if they leave, another player takes over within ~10s.
- Tuning knobs are in `CFG` at the top of the logic block. Bump `LOGIC_VER` whenever rules change, then redeploy the server.

## Leaderboard server (`server/`)
Cloudflare Worker + D1 — `https://fusecrystal.dorondo0000.workers.dev`
- `GET /top?board=score|daily:YYYYMMDD&limit=20&pid=...` · `POST /submit {ver,board,seed,nick,pid,score,log}`
- Anti-cheat: the client sends its input log; the Worker **replays the whole game with the exact same logic code** (`server/build.mjs` extracts the LOGIC block from `index.html` into `logic.gen.js`) and only stores the score if it matches. A 2-minute replay takes ~2–3 ms of CPU.
- Deploy: `cd server && node build.mjs && wrangler deploy` (schema: `wrangler d1 execute fusecrystal --remote --file=schema.sql`)

## Tests
```
node test/logic.test.js   # 15 bot-vs-bot matches headless: exceptions, invariants, determinism, score attack
node test/net.test.js     # two peers over a fake laggy network: lockstep stays in sync
CFG='{"G_LIMIT":12}' node test/logic.test.js   # try tuning values
```
