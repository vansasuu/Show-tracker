# Recc

A web app for tracking the TV shows you're watching, so you always know which episode you're on.

## Features

- Search TMDB (The Movie Database) for TV shows.
- Add a show from search, with its real season and episode counts.
- Track your progress with a **Next Episode** button.
- Stops at the last season and marks the show as "Finished."
- Remove shows from your list.
- Your list is saved in the browser, so it survives a refresh.

## Project structure

- `index.html`: the page structure (search box, tracker list).
- `style.css`: the styling (cards, layout, hover effects).
- `script.js`: the page behaviour (search, add, progress, saving).
- `server.js`: a small local server that calls TMDB, so the API key stays secret.
- `.env`: holds your TMDB API key. Not committed to Git.

## Getting started

### 1. Get a TMDB API key

Create a free account at [themoviedb.org](https://www.themoviedb.org), then request an API key from your account settings.

### 2. Add your key

Create a file called `.env` in the project folder:

```
TMDB_API_KEY=your_key_here
```

Never share this key or commit it to Git.

### 3. Run the server

Requires [Node.js](https://nodejs.org) (version 18 or newer).

```
node --env-file=.env server.js
```

Leave this running. You should see `Server running at http://localhost:4000`.

### 4. Open the app

Open `index.html` with the VS Code Live Server extension, or any local web server. Make sure the server from step 3 is running, since search needs it.

## Notes

- Season and episode counts come from TMDB. Some shows have gaps or late updates on TMDB, so counts may occasionally be wrong.
- Shows added by hand have no season data and use a default of 10 episodes per season.
- Progress is saved per browser. It won't sync between devices yet.

## Roadmap

- Continue watching view.
- Accounts and a real database, so progress syncs across devices.
- Recommendations based on what you've watched and rated.
- Mobile app.

## Credits

This product uses the TMDB API but is not endorsed or certified by TMDB.
