# Recc

Recc is a web app for tracking the TV shows you're watching. Search for a show, add it to your watchlist, start watching it, and never lose your place. Your progress is saved in the browser, and every show uses real season and episode data from TMDB.

## Features

- **Search TMDB** for TV shows, with posters, years, and descriptions.
- **Real episode counts.** Each season's length comes from TMDB, so Next Episode and Mark watched stop at the right place.
- **Four lists:** Currently watching, Watchlist, Paused, and Watched.
- **Set progress** to start a show at any season and episode, with validation so impossible values are rejected.
- **Mark watched** records each episode with a date, then moves you on.
- **Finished state.** Shows stop at their last season and show "Finished."
- **Persistent storage.** Your list survives a refresh.
- **Dark, responsive design** with card hover effects and a grid that works on phones.

## How it works

Recc has three parts:

| File | Role |
| --- | --- |
| `index.html` | Page structure: search, add, and the four lists. |
| `style.css` | Look and layout: the dark theme, cards, and responsive grid. |
| `script.js` | Behaviour in the browser: searching, adding, progress, and saving. |
| `server.js` | A small local server that calls TMDB with your secret key. |

The browser never sees your TMDB key. A search goes like this:

1. You type a title and click **Search**.
2. `script.js` asks the local server: `http://127.0.0.1:4000/search?q=...`.
3. `server.js` adds your key and asks TMDB.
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

Open `index.html` with the VS Code Live Server extension (right-click the file, then **Open with Live Server**).

## Using the app

- **Add a show:** search for it and click **Add** (currently watching) or **Add to watchlist**.
- **Start watching:** on a watchlist show, click **Start watching**.
- **Set progress:** type a season and episode, then click **Set progress**.
- **Mark watched:** records the current episode and moves to the next one.
- **Pause / Resume:** moves a show between Currently watching and Paused.
- **Remove Show:** deletes the show and its history.

## Notes

- Season and episode counts come from TMDB. Some shows have gaps or late updates there, so counts can occasionally be wrong.
- Shows you add by hand have no season data, so they use a default of 10 episodes per season.
- Progress is saved per browser and doesn't sync between devices yet.

## Roadmap

- Show the last watched episode on each card.
- Replace the starter shows with TMDB-backed entries.
- "Where to watch" using TMDB watch providers.
- Recommendations based on genres and ratings.
- Accounts and a real database, so progress syncs across devices.
- A mobile app.

## Credits

This product uses the TMDB API but is not endorsed or certified by TMDB.
