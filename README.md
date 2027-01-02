# mystwiz.net

Wonsik Shin's site, built as the **MZ Line**: a loop line styled after Tokyo station wayfinding.
Every page is a station with a station name board, moving between pages is a ride (doors close,
tunnel lights rush past, doors open), anything live sits on an LED departure board, and the site
is a toy: hold to depart, click to the beat, print a ticket, stretch the name.

Built with Astro 7 and Tailwind 4, hosted on Cloudflare Workers. Pages are prerendered; the live
board endpoint runs on request.

## Commands

| Command        | What it does                                                    |
| -------------- | --------------------------------------------------------------- |
| `pnpm dev`     | Dev server at `localhost:4321` (runs in Cloudflare's `workerd`) |
| `pnpm build`   | Build to `dist/` (`dist/client` assets, `dist/server` Worker)   |
| `pnpm preview` | Run the built Worker locally                                    |
| `pnpm check`   | Type-check `.astro` and `.ts` files                             |
| `pnpm test`    | Unit tests (Vitest)                                             |
| `pnpm lint`    | ESLint                                                          |
| `pnpm format`  | Prettier                                                        |

## Where things live

- **Copy:** every visible string is in `src/i18n/en.ts`. Korean or Japanese can be added as new
  files next to it once Astro i18n routing is set up.
- **Stations:** `src/data/stations.ts` (order, numbers, paths, departure melodies, fares). The
  sitemap (`src/pages/sitemap.xml.ts`) lists every station, so a new page shows up there once it
  joins the line.
- **Lines and transfers:** `src/data/lines.ts` (accounts, transfer links, departure board rows,
  platforms, bio-link arrivals).
- **Projects and the network map:** `src/data/projects.ts`. Adding a project is a data change: add
  it to `PROJECTS`, give it a line and stations in `NETWORK`, and add its description to
  `projects.lines` in `src/i18n/en.ts`. A test checks the map matches each project's stops.
- **PC specs:** `src/data/specs.ts` (the 8 cars and the cab equipment).
- **Pictograms:** `src/assets/pictos/*.svg`, 16 × 16 pixel art, one path each.
- **Design tokens:** `src/styles/global.css` (colors for night and day service, fonts, motion).
  Components keep their own styles in their `<style>` blocks.

Layouts: `src/layouts/Base.astro` is the document shell (route bar, doors, footer, effects);
`src/layouts/Station.astro` adds a station's board and its "Next train" block.

Interactive parts are custom elements or small modules in `src/scripts/`, written for Astro's
client router: rides (`ride.ts`), hold to depart (`hold.ts`), effects (`fx.ts`, `parallax.ts`),
sound (`sound.ts`), the ticket machine (`tickets.ts`) and live data (`live.ts`).

## Bio links

Each platform's bio links to its own short path, so visitors get a welcome and their platform first:
`/gh`, `/yt`, `/tw` and `/osu` redirect to `/?via=github` (and so on). To add one (X, Instagram,
TikTok, Discord...), add an entry to `ARRIVALS` in `src/data/lines.ts` and its welcome message to
`arrivals.messages` in `src/i18n/en.ts`.

## Live departure board

`/api/board.json` fetches Twitch, YouTube, osu!, GitHub and Steam in parallel, caches each source
separately, and rides out a failing source on its last good values. The board polls it every
minute. It never makes values up: a row without a key reads "Not connected", and a source that
hasn't answered, or whose last answer is five times its cache time old, reads "No data". Both
are dimmed. Each failure is logged, so a wrong key shows up in the Worker's logs.

Keys are listed in `.env.example`. All are optional, and GitHub works without one, but set
`GITHUB_TOKEN` in production anyway: without a token GitHub allows 60 requests an hour per IP
address, and a Worker's requests come from IP addresses it shares with other Cloudflare
customers. When that limit runs out, the board waits for it to reset (the Worker logs say until
when) and the GitHub row reads "No data" in the meantime.

- **Local:** copy `.env.example` to `.env` and fill in what you have.
- **Production:** add each key as a Worker secret, for example
  `pnpm wrangler secret put TWITCH_CLIENT_ID`, or in the Cloudflare dashboard under the Worker's
  Settings > Variables and Secrets.
- **Build:** Home is prerendered with the board's values at build time, so also set the keys as
  build variables (Workers Builds: Settings > Build > Variables and secrets). Otherwise those
  rows read "Not connected" until the first poll.

## Line status

The pill on each Projects card follows [status.mystwiz.net](https://status.mystwiz.net/). The
board endpoint also fetches `https://status.mystwiz.net/api/status` (cached for a minute) and maps
the status page's components to lines in `src/lib/services.ts`. Up is "In service", slow or
unstable is "Delays", down is "Suspended", and the status page's maintenance and paused states
read "Maintenance" and "Not running". A line with several parts (ElectricalWizard's bot and
dashboard) shows its worst part. The status page Worker is on a Custom Domain in the same zone,
so a plain `fetch` reaches it without a service binding.

Only lines marked in service follow the status page. Yorimichi stays "Under construction" and
this site stays "You are here". A card keeps its own status when the status page has no answer
for it, or when the status page's checks are more than 5 minutes old (then mystwiz status itself
reads "Delays").

**Manual override:** set `STATUS_OVERRIDE` to a JSON object from line id to status, for example

```json
{ "yr": "suspended", "cp": "maintenance" }
```

The line ids are `yr`, `mz`, `ms`, `ew` and `cp`, and the statuses are `service`, `delayed`,
`suspended`, `maintenance` and `paused`. An override wins over the status page on any line, also
when the status page doesn't answer. Set it as a secret, with
`pnpm wrangler secret put STATUS_OVERRIDE` or in the Cloudflare dashboard (the Worker's Settings >
Variables and Secrets, type Secret). Don't use the Text type: the next deploy from `main` removes
text variables that aren't in the Wrangler config, and secrets stay. It's read on request, so it
needs no rebuild: open pages pick it up on their next poll, within about two and a half minutes with
the edge cache. To clear it, delete the secret. A value it can't use (bad JSON, an unknown line or
status) is logged in the Worker's logs, and the parts it can use still apply.

## Deploying

The Cloudflare adapter generates the Worker config at build time (`dist/server/wrangler.json`) and
merges in `wrangler.jsonc`, which only holds what the adapter doesn't set: the Worker's name
(`mystwiz-net`), Workers Cache, Workers Logs, and assets routing. Paths with no page get `404.html` from the
assets without running the Worker, and only `/api/*` runs it. Workers Cache serves the board
endpoint from Cloudflare's cache for as long as its cache headers allow, and refreshes it in the
background for a minute after that; it only runs on Cloudflare, not in `pnpm dev` or `pnpm preview`.

```sh
pnpm build
pnpm wrangler deploy
```

With Workers Builds (Git integration), use `pnpm build` as the build command and
`npx wrangler deploy` as the deploy command. Open Graph images are rendered during the build with
fonts fetched from Google Fonts (cached in `node_modules/.cache`), so the build needs network access.
