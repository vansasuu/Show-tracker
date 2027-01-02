# Recc

**Live: https://show-tracker-mauve.vercel.app**

Recc is a web app for tracking the TV shows you're watching. Search for a show, add it to your watchlist, start watching it, and never lose your place. Your progress is saved in the browser, and every show uses real season and episode data from TMDB.

## Features

- **Search TMDB** for TV shows, with posters, years, and descriptions.
- **Real episode counts.** Each season's length comes from TMDB, so Next Episode and Mark watched stop at the right place.
- **Four lists:** Watching, Watchlist, Paused, and Watched.
- **Set progress** to start a show at any season and episode, with validation so impossible values are rejected.
- **Mark watched** records each episode with a date, then moves you on.
- **Finished state.** Shows stop at their last season and show "Finished."
- **Up next.** "New episode out" badges and next air dates (from TMDB), plus an Up next strip at the top.
- **Where to watch.** Pick your country at the bottom of the Tracker page (UK by default). Streaming service logos on each card, linking to the TMDB watch page. Data by JustWatch via TMDB.
- **Because you watched…** TMDB recommendations with one-click add to your watchlist.
- **Stats page.** Episodes watched, estimated hours, shows finished, current and longest streak, last 30 days, most watched.
- **Installable (PWA).** Add Recc to your phone's home screen; the app shell opens offline.
- **Backup and restore.** Save your shows to a file from the Stats page, and load them on another device.
- **Persistent storage.** Your list survives a refresh. Older saved lists still load unchanged.
- **A TV room.** The show you're on fills a big screen and lights the whole page. Arrow keys or a swipe change the channel, with static in between.
- **Every episode is a window.** Mark one watched and it lights up; press any window to jump there, with undo.
- **Motion switches off** if your system asks for reduced motion.

## How it works

Recc has three parts:

| File | Role |
| --- | --- |
| `room.js`, `room.css` | The TV room: screen, channels, static, light and episode windows |
| `wall.json` | Pictures shown before you have any shows |
| `index.html` | Tracker: search, Up next, the four lists, recommendations. |
| `watched.html` | Watched history, grouped by show. |
| `stats.html` | Stats page. |
| `style.css` | Look and layout: theme, cards, grid, motion. |
| `script.js` | Behaviour in the browser, shared by all pages. |
| `server.js` | Local dev server (port 4000) that calls TMDB with your secret key. |
| `api/` | The same routes as Vercel serverless functions, for the deployed site. |
| `manifest.json`, `sw.js`, `icons/` | PWA: install info, offline app shell, app icons. |

The browser never sees your TMDB key. A search goes like this:

1. You type a title and click **Search**.
2. `script.js` asks the server: `http://127.0.0.1:4000/search?q=...` locally, or `/api/search?q=...` on Vercel.
3. `server.js` (or the Vercel function) adds your key and asks TMDB.
4. TMDB's results come back to the page and are shown as options to add.

## Getting started

### 1. Get a TMDB API key

Create a free account at [themoviedb.org](https://www.themoviedb.org), then request an API key from your account settings.

### 2. Add your key

Create a file named `.env` in the project folder:

```
TMDB_API_KEY=your_key_here
```

Never share this key or commit it to Git. `.gitignore` already excludes `.env`.

### 3. Start the server

You need [Node.js](https://nodejs.org) 18 or newer.

```
node --env-file=.env server.js
```

Keep this running. You should see `Server running at http://localhost:4000`. Search won't work while it's stopped.

### 4. Open the app

Open `index.html` with the VS Code Live Server extension (right-click the file, then **Open with Live Server**). Any static server works too, for example `python3 -m http.server 5500`.

The service worker fetches fresh files first, so a normal refresh picks up your edits. It only caches the app shell, never TMDB data.

## Tests

```
npm test
```

Uses Node's built-in test runner, so there is nothing to install. No TMDB key needed.

## Deploy on Vercel (no terminal needed)

The `api/` folder holds Vercel serverless functions that do the same job as `server.js`, so the deployed site needs no separate server.

1. Push the repo to GitHub (the `main` branch is what Vercel deploys).
2. On [vercel.com](https://vercel.com), click **Add New → Project** and import the GitHub repo. Leave the framework preset as **Other** and the build settings empty.
3. Under **Settings → Environment Variables**, add `TMDB_API_KEY` with your TMDB key (v3 key or v4 read token both work). Apply it to Production and Preview.
4. Deploy (or **Redeploy** after adding the variable). Every push to `main` redeploys automatically.

On the deployed site, `script.js` calls same-origin `/api/...`. When you open the app on `localhost`, `127.0.0.1`, or as a file, it calls `http://127.0.0.1:4000` (your local `server.js`) instead.

### API routes

| Local (`server.js`) | Vercel | Returns |
| --- | --- | --- |
| `/search?q=` | `/api/search?q=` | TMDB TV search |
| `/show/:id` | `/api/show/:id` | TMDB TV details |
| `/providers/:id?region=GB` | `/api/providers/:id?region=GB` | Where to watch in one region |
| `/recommendations/:id` | `/api/recommendations/:id` | TMDB recommendations |

The shared TMDB code lives in `api/_lib/tmdb.js` (files starting with `_` are not turned into routes).

## Using the app

- **Add a show:** search for it and click **Add** (currently watching) or **Add to watchlist**.
- **Start watching:** on a watchlist show, click **Start watching**.
- **Set progress:** type a season and episode, then click **Set progress**.
- **Mark watched:** records the current episode and moves to the next one.
- **Pause / Resume:** moves a show between Currently watching and Paused.
- **Remove Show:** deletes the show and its history.

## Notes

- Saved data: the `shows` key keeps its original format. TMDB extras (next episode, runtime, where to watch) are cached separately under `recc-meta`, so deleting that key is always safe.
- Hours watched is an estimate: TMDB's episode runtime, or 45 minutes when TMDB has none.

- Season and episode counts come from TMDB. Some shows have gaps or late updates there, so counts can occasionally be wrong.
- Shows you add by hand have no season data, so they use a default of 10 episodes per season.
- Progress is saved per browser and doesn't sync between devices yet.

## Roadmap

- Replace the starter shows with TMDB-backed entries.
- Accounts and a real database, so progress syncs across devices.
- A mobile app.

## Credits

This product uses the TMDB API but is not endorsed or certified by TMDB. Where-to-watch data is provided by JustWatch via TMDB.

The footer uses a text "TMDB" link. To use TMDB's official logo instead, download it from themoviedb.org/about/logos-attribution, save it in `icons/`, and swap it into the footer.
