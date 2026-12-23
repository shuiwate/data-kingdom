# Data Kingdom

**[Play Data Kingdom in your browser](https://shuiwate.github.io/data-kingdom/)**

Learn SQL by casting spells across 12 trials. Follow the Star Map, look up spells in the Grimoire and review your progress in the Journal. No installation or account is required.

For your first spell, open the Grimoire and enter **The Lost Roster**. Choose **Test** to preview the village roster. Replace `*` with `name`, then choose **Cast**.

Progress is saved in this browser under `data-kingdom.v1`. The public site, a local preview and the offline file each have separate saves.

## Local development

Use Node.js 24.13.0 and npm 11.6.2. Run `npm ci`, then `npm run dev`. Open the local address printed by Vite. The game opens at `#/guild`. Direct links such as `#/guild/map/1` and `#/guild/trial/1` also work.

Builds check the tool versions and LF line endings. If an older Windows checkout still has CRLF files, keep any local changes safe and use a fresh clone. See [M2 CI](docs/M2-CI.md) for the reproducibility checks.

| Command | Result |
| --- | --- |
| `npm run build` | Type-check the project and create the static website in `dist/` |
| `npm run preview` | Preview the built site on port 4173 |
| `npm run build:offline` | Create the self-contained `outputs/数据王国-离线游戏.html` |
| `npm test` | Run the game unit tests |
| `npm run check:m0` | Check types, lint, design tokens, glyphs and all 12 trial answers |

## Hosting and offline play

GitHub Pages serves the static files at the root of the `gh-pages` branch. Updating `dev/m2` runs CI independently. To publish an approved build, keep all generated files together with their relative paths and include an empty `.nojekyll` file.

The browser runs sql.js in a worker and creates a fresh practice database for each trial. No backend is required. To play offline, run `npm run build:offline` and open the generated HTML file. Keep the file in the same location to help preserve progress.

## Browser checks

The design specifications in `docs/` are fixtures for the visual checks. Install Chrome to run the browser checks. The project lockfile includes Playwright for browser tests and sharp for exporting existing game art. Run `npm run test:m0:browser` after `npm run check:m0` and `npm run test:m1:browser` after `npm run build`.

## M2 continuous integration

See [M2 CI and acceptance](docs/M2-CI.md) for setup, checks, evidence and rollback. Run npm run hooks:install once per clone and npm run ci:full on a clean candidate. The workflow never publishes a release.
