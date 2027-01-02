# Handoff: Recc (Show Tracker)

## Goal

A web app where people track the TV shows they're watching and never lose their place. Shows come from TMDB (The Movie Database), so search results include real posters and season/episode counts. Progress is saved in the browser for now. Longer term: accounts, a real database, streaming-service status via APIs, recommendations, and a mobile app.

## Upgrade (branch `upgrade`, Dec 2026)

Built on top of `quick-fixes`. Not merged or pushed yet.
- Vercel-ready: `api/` serverless functions (search, show, providers, recommendations) share `api/_lib/tmdb.js` with `server.js`. `script.js` uses port 4000 on localhost/file, `/api` elsewhere.
- Up next badges and strip, where to watch (GB, JustWatch via TMDB), "Because you watched" recommendations, Stats page, PWA (manifest, icons, `sw.js`), full redesign.
- TMDB extras cached in localStorage `recc-meta`; `shows` format unchanged.
- To deploy: merge `upgrade` into `main`, push, import the repo on Vercel, set `TMDB_API_KEY`. See README.

## Where things stand (before the upgrade)

**Working (on `main`, pushed to GitHub at `76340da`)**
- Search TMDB for TV shows through the local server, and add a show with "Add" (Currently watching) or "Add to watchlist".
- Real season and episode counts from TMDB (Season 0 specials excluded).
- Posters and a status line on each card.
- Set progress: enter a season and episode directly, with validation that rejects seasons or episodes that don't exist.
- Mark watched: records the episode and date to `watched` history, then advances.
- Finished state once the last season ends.
- Pause and Resume, and Start watching for shows on the watchlist.
- Two pages: Tracker (`index.html`) and Watched (`watched.html`), with a nav bar.
- Dark theme, card grid, hover and fade effects, responsive layout.
- Removing a show deletes it and its history.

**Pending (uncommitted)**
- `script.js`: `markWatched` no longer moves the show to Paused. Mark watched keeps the show in Currently watching. The change is on disk but not committed or pushed. Commit with:
  ```
  git add script.js
  git commit -m "Keep shows in Currently watching when marking an episode watched"
  git push
  ```

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Tracker page: nav, search, add, Currently watching, Watchlist, Paused lists. |
| `watched.html` | Watched page: history grouped by show, newest first. |
| `style.css` | Dark theme, cards, grid, nav, history blocks, responsive rules. |
| `script.js` | All browser logic: data, saving, rendering, actions, search. |
| `server.js` | Local Node server on port 4000. Holds the TMDB key and calls TMDB. |
| `.env` | Holds `TMDB_API_KEY`. Git-ignored. Never commit it. |
| `.gitignore` | Ignores `.env`, `node_modules/`, `.DS_Store`. |
| `README.md` | Project overview and setup steps. |
| `package.json` | Created by `npm init`. Not needed for the current code. |

**Server routes (`server.js`)**
- `GET /search?q=...` returns TMDB multi-search results.
- `GET /show/:id` returns TMDB TV details, including `seasons`.
- Sends `Access-Control-Allow-Origin: *`, so the page on port 5500 can call it.

**Saved data (browser `localStorage`, key `shows`)**
Each show: `title`, `tmdbId`, `poster`, `season`, `episode`, `seasonCounts` (`[{season_number, episode_count}]`), `status` (`watching` | `watchlist` | `paused`), `finished`, `watched` (`[{season, episode, date}]`), and `episodesPerSeason` (manual shows only).

**Branches**
- `main`: stable, pushed.
- Feature branches already merged: `tmdb-api`, `real-episode-counts`, `end-of-show`, `continue-watching`, `mark-watched`, `last-watched`, `currently-watching`, `two-pages`, `design-polish`.
- Current branch: `main`.

## How to run

1. Terminal, in the project folder: `node --env-file=.env server.js`. Keep this tab open.
2. Open `index.html` with VS Code's Live Server (right-click, Open with Live Server).
3. Always hard refresh (Cmd + Shift + R) after editing files.

## What changed (key decisions)

- **Two-file split for the server:** the TMDB key lives only in `.env` and `server.js`, never in `script.js`.
- **Status field:** replaced the old "Continue watching" section with Currently watching, Watchlist, Paused, and Watched.
- **Single `refresh()`:** redraws whichever lists exist on the current page. `script.js` is shared by both pages, so listeners are guarded with `if (addButton)` and `if (searchButton)`.
- **Mark watched stays in Currently watching.** Pausing only happens when the user presses Pause.

## What failed and why

- **Search "does nothing" or "Failed to fetch":** the local server was stopped, or an old copy was still holding port 4000 (`EADDRINUSE`). Fix: `lsof -nP -iTCP:4000 -sTCP:LISTEN`, `kill <PID>`, then restart the server.
- **Port 3000 conflict:** VS Code's Live Preview owns port 3000, so the server moved to 4000.
- **Blank or broken pages:** caused by code fragments left behind when pasting partial edits into `script.js`. Fix: replace the whole file rather than patching pieces.
- **Missing posters on shows:** shows added before the poster change have no `poster` field. Fix: remove and re-add them.
- **Continue watching not appearing:** the page was running a stale `script.js`. Fix: hard refresh and check `typeof renderContinue`.
- **`git push` rejected:** GitHub had a commit `main` lacked. Fix: `git pull --no-rebase --no-edit`, then push.
- **Terminal vs console confusion:** `curl` and `git` run in Terminal, JavaScript runs in Chrome's console. Several rounds were lost to mixing them.
- **Typos in pasted code:** `getIteam`, `apijey`, `--env.file`, `add-add-show`, and a missing `=` each caused a failed run.

## Known gaps

- Shows added by hand (Stranger Things, Attack on Titan, and any manual "Enter show name" add) have no TMDB data, so they use a default of 10 episodes per season and never finish. Fix: remove them and re-add from search.
- Next Episode button was removed in favour of Mark watched. Re-add if wanted.
- Progress is per browser and doesn't sync.
- The Watched page only lists history. It doesn't link to a show or show its last entry on the card.
- Layout feels basic in places (the user has said the look could be nicer).
- The server must be running for search to work, and it stops when its Terminal tab closes or the Mac sleeps.
- `package.json` exists but isn't used.

## Next steps

1. Commit and push the pending `script.js` change (see above).
2. Replace the two manual starter shows with TMDB-backed entries, or remove them, so every show has real season data.
3. Polish the design further (the user wants it "neat and dynamic").
4. Add "Where to watch" using TMDB watch providers (same key).
5. Add a "Remove from Currently watching" option that hides a show without deleting its history, if wanted.
6. Later: accounts and a real database, so progress syncs across devices; OTT APIs for status; recommendations; mobile app.

## Working notes for the next session

- Keep answers short and give one step at a time.
- Give complete files when a file has been patched many times, rather than partial snippets.
- Check `git status` and confirm the server is running before debugging the page.

## 2 Jan 2027: the TV room (branch `tv-room`)

New look on top of `safer-data`. `room.js` draws the screen and episode windows; `script.js` still owns all the data.
The page colour comes from the picture (`--tint`, kept in `recc-tint`). Pushing `main` puts it live.
