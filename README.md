# Data Kingdom

An English SQL adventure with 12 trials, a Star Map, a Grimoire and a Journal. This directory is a complete Vite project. It can be copied and run on its own.

Use Node.js 24 and npm 11. Run `npm ci`, then `npm run dev` and open [Data Kingdom](http://127.0.0.1:5173/). The game opens at `#/guild`. Existing links such as `#/guild/map/1` and `#/guild/trial/1` still work.

| Command | Result |
| --- | --- |
| `npm run build` | Type-check the project and create the static website in `dist/` |
| `npm run preview` | Preview the built site on port 4173 |
| `npm run build:offline` | Create the self-contained `outputs/数据王国-离线游戏.html` |
| `npm test` | Run the game unit tests |
| `npm run check:m0` | Check types, lint, design tokens, glyphs and all 12 trial answers |

Deploy all files in `dist/` together. The browser runs sql.js in a worker and creates a fresh practice database for each trial. No backend is required. For a quick file-based launch, use the offline HTML instead of opening `dist/index.html` directly.

Progress stays in the browser under `data-kingdom.v1`. Keep the same browser, profile, host and port to continue an existing game. For offline play, keep the HTML at its original path. File storage depends on browser policy.

The design specifications in `docs/` are fixtures for the visual checks. Install Chrome to run the browser checks. The project lockfile includes Playwright for browser tests and sharp for exporting existing game art. Run `npm run test:m0:browser` after `npm run check:m0` and `npm run test:m1:browser` after `npm run build`.

## M2 continuous integration

See [M2 CI and acceptance](docs/M2-CI.md) for setup, checks, evidence and rollback. Run npm run hooks:install once per clone and npm run ci:full on a clean candidate. The workflow never publishes a release.
