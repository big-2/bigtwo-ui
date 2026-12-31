# Offline play and the store apps

One codebase serves the website, the installable web app and the iOS and Android apps. Playing bots and
reviewing those games work without a connection. Everything that involves other people stays online.

| | Offline |
|---|---|
| Play bots, Easy and Expert | Yes |
| Review of games played offline | Yes, the same Expert and the same 200 deals as the server |
| Rooms, stats, reviews of online games | No |

## How it works

- **Engine** (`src/offline/engine/`): the rules, the Expert network and the review, ported from
  `bigtwo-bot-svc` (`strategist/` and `services/reviewer.py`). The matrix maths runs in `kernel.wasm`,
  built from `kernel/` in Rust. The model, `expert.bin`, is `balanced_v1.npz` as flat float32.
- **Worker** (`src/offline/worker.ts`): runs the engine off the main thread. `engineClient.ts` calls it.
- **Local game** (`src/offline/localGame.ts`): deals, checks moves, asks the bots to move, and sends the page the
  same messages the server would (`GAME_STARTED`, `MOVE_PLAYED`, `TURN_CHANGE`, `GAME_WON`).
  So `GameScreen` is used unchanged apart from a few props.
- **Storage** (`src/offline/storage.ts`): the unfinished game and the last 50 finished ones, as deals and move
  lists, in `localStorage`. Reviews are worked out again each time and never stored.
- **Service worker** (`src/sw.js`): keeps the site's files so that it opens offline. Pages come from the network
  first (3 s, then the kept `index.html`), so a deploy shows at once. A new version waits until every tab is closed,
  so nothing reloads during a game. The model is downloaded only by those who open `/offline` or run the installed
  app. The native apps do not use a service worker, because they ship with all their files.
- **Home page**: with no network, or no session because the server could not be reached, "Play bots" goes to
  `/offline`. Otherwise a "Play offline" link under the tiles goes there.
- **Capacitor** (`ios/`, `android/`): wraps the built site. The app id is `app.big2`.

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
`VITE_WS_URL`, like any production build. Then open the project with `npx cap open ios` or `npx cap open android`.
The app icons and splash screens are the wordmark from `components/Brand.tsx` on the jade table colour.

## Not included yet

- **Sending offline games to the server.** They stay on the device and do not count in online stats. The server
  would need an endpoint that accepts games it did not see, kept apart from anything ranked.
- **The "AI" level.** It uses another model. Offline has Easy and Expert.
- **Playing habits** across offline games.

## Before a store release

1. Add `capacitor://localhost` and `https://localhost` to `ALLOWED_ORIGINS` on the production `bigtwo-svc`.
   Until then the apps can only play offline.
2. Play and review a game in each app, and time the review on a real phone. So far the iOS app has only been
   built and opened on a simulator, and the Android app has not been built.
3. Confirm the app id (`app.big2`). It cannot change after the first release.
4. Developer accounts, signing, privacy policy, store listing and screenshots.
