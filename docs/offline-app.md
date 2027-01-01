# Offline play and the store apps

One codebase serves the website, the installable web app and the iOS and Android apps. Playing bots and
reviewing those games work without a connection, and the games are sent to the server later. Everything that
involves other people stays online.

| | Offline |
|---|---|
| Play bots, Easy and Expert | Yes |
| Review of games played offline | Yes, the same Expert and the same 200 deals as the server |
| Stats and recent games | The last ones that loaded |
| Rooms, reviews of online games, linking a device, deleting data | No |

## How it works

- **Engine** (`src/offline/engine/`): the rules, the Expert network and the review, ported from
  `bigtwo-bot-svc` (`strategist/` and `services/reviewer.py`). The matrix maths runs in `kernel.wasm`,
  built from `kernel/` in Rust. The model, `expert.bin`, is `balanced_v1.npz` as flat float32.
- **Worker** (`src/offline/worker.ts`): runs the engine off the main thread. `engineClient.ts` calls it.
- **Local game** (`src/offline/localGame.ts`): deals, checks moves, asks the bots to move, and sends the page the
  same messages the server would (`GAME_STARTED`, `MOVE_PLAYED`, `TURN_CHANGE`, `GAME_WON`).
  So `GameScreen` is used unchanged apart from a few props.
- **Storage** (`src/offline/storage.ts`): the unfinished game and the finished ones, as deals and move lists, in
  `localStorage`. The last 50 are kept. Games still waiting to be sent are never dropped to make room, up to a
  limit of 500. Reviews are not stored.
- **Instant reviews**: after each of your moves, a second worker works out that turn's win chances, so the bots
  never wait. The review uses those results while the page stays open, and works them out again otherwise.
- **Service worker** (`src/sw.js`): keeps the site's files so that it opens offline. Pages come from the network
  first (3 s, then the kept `index.html`), so a deploy shows at once. A new version waits until every tab is closed,
  so nothing reloads during a game. The model is downloaded only by those who open `/offline` or run the installed
  app. The native apps do not use a service worker, because they ship with all their files.
- **Home page**: with no network, or no session because the server could not be reached, "Play bots" goes to
  `/offline`. Otherwise a "Play offline" link under the tiles goes there.
- **Capacitor** (`ios/`, `android/`): wraps the built site. The app id is `app.big2`. The apps also keep the
  session in `@capacitor/preferences`, because iOS may clear `localStorage`.

## What syncs

`src/offline/sync.ts` sends finished games to the server 20 at a time, then fetches the newest 50 and adds any
that are missing, such as those played on a linked device. It runs when the app starts, when the connection
returns, when the page becomes visible and after a game. A failure leaves games waiting for the next run.

The server replays each game and refuses one that does not follow the rules. It stores the rest as completed
games with bots in room `offline`, so they count in your stats and are never ranked.

Not synced: the unfinished game, settings and reviews.

## Linking devices

In Settings, "Use on another device" shows a code that works once, for 10 minutes. On the other device, "Enter a
code" joins that player: the other device's games move to them and its own name is replaced. There are no
accounts, so a player who loses every linked device cannot get back in.

"Delete my data" removes the name, seal, stats and games from the server and this device. Games played with other
people stay in their history without the name. Another linked device is signed out and gets a new player, but
keeps the offline games it already holds.

## Measured before building

| Check | Result |
|---|---|
| Expert's move, TypeScript against Python | 3,183 of 3,183 positions the same |
| Playouts from the same deals | 192 of 192 the same |
| Win chances for an opening turn (the slowest), Apple M4 | 0.6 s |
| Same on a phone | Not measured yet |
| Download | 2.9 MB for the model, 2 KB for the kernel |

The kernel needs WebAssembly SIMD: iOS 16.4, Chrome 91 or later.

## Keeping the two copies the same

`scripts/offline-fixtures.py` runs the Python service and writes the model and the test fixtures (about 20 s).
Run it with the service's Python and the path of a checkout, then `npm test`, whenever the Expert or the reviewer
changes in `bigtwo-bot-svc`:

    path/to/bigtwo-bot-svc/.venv/bin/python scripts/offline-fixtures.py path/to/bigtwo-bot-svc

After changing `kernel/`, run `npm run build:kernel` (needs the `wasm32-unknown-unknown` Rust target) and commit
`kernel.wasm`.

The Easy bot is a copy of `src/bot/basic_strategy.rs` in `bigtwo-svc`. No test compares the two.

## Building the apps

`npm run sync:native` builds the site and copies it into `ios/` and `android/`. It needs `VITE_API_URL` and
`VITE_WS_URL` and stops unless both are secure addresses, because a wrong address in a released app can only be
fixed by a store update. For a local server, run `npm run build && npx cap sync` instead. Then open the project with `npx cap open ios` or `npx cap open android`.
The app icons and splash screens are the wordmark from `components/Brand.tsx` on the jade table colour.

## Not included yet

- **Accounts.** Linking with a code is the only way to reach a player from another device.
- **Proof that an offline game was really played.** The server checks the rules, not who chose the moves, so
  anything ranked must leave offline games out.
- **The "AI" level.** It uses another model. Offline has Easy and Expert.
- **Playing habits** across offline games.

## Before a store release

1. Release `bigtwo-svc` before this client, website included. An older server has no endpoints for sync,
   linking or deletion.
2. Add `capacitor://localhost` and `https://localhost` to `ALLOWED_ORIGINS` on the production `bigtwo-svc`.
   Until then the apps can only play offline.
3. Play and review a game in each app, and time the review on a real phone. So far the iOS app has only been
   built and opened on a simulator, and the Android app has not been built. Check there too that the session
   survives clearing the web view's storage.
4. Confirm the app id (`app.big2`). It cannot change after the first release.
5. Developer accounts, signing, store listing and screenshots. The privacy policy is at `/privacy`, and
   `ios/App/App/PrivacyInfo.xcprivacy` declares the same to Apple. Change both when what we store changes.
