// ---------- DATA ----------
const saved = localStorage.getItem("shows");
const shows = saved
  ? JSON.parse(saved)
  : [
      { title: "Stranger Things", season: 4, episode: 7, episodesPerSeason: 9, status: "watching" },
      { title: "Attack on Titan", season: 2, episode: 3, episodesPerSeason: 12, status: "watching" }
    ];

// Older saved shows may not have a status yet
shows.forEach(show => {
  if (!show.status) show.status = "watching";
});

// ---------- PAGE ELEMENTS ----------
// Each page has only some of these, so missing ones are null
const watchingList = document.getElementById("watching-list");
const watchlistList = document.getElementById("watchlist-list");
const pausedList = document.getElementById("paused-list");
const watchedHistory = document.getElementById("watched-history");
const input = document.getElementById("show-input");
const addButton = document.getElementById("add-button");
const searchInput = document.getElementById("search-input");
const searchButton = document.getElementById("search-button");
const searchResults = document.getElementById("search-results");

// ---------- HELPERS ----------
function saveShows() {
  localStorage.setItem("shows", JSON.stringify(shows));
}

function episodesInSeason(show) {
  const season = show.seasonCounts?.find(s => s.season_number === show.season);
  if (season) return season.episode_count;
  return show.episodesPerSeason ?? 10;
}

function lastWatchedText(show) {
  if (!show.watched || show.watched.length === 0) return "";
  const last = show.watched[show.watched.length - 1];
  return "Last watched: S" + last.season + "E" + last.episode;
}

function makeButton(text, onClick, disabled = false) {
  const button = document.createElement("button");
  button.textContent = text;
  button.disabled = disabled;
  button.addEventListener("click", onClick);
  return button;
}

// ---------- CARDS ----------
function createCard(show, index) {
  const card = document.createElement("div");
  card.className = "show-card";

  if (show.poster) {
    const img = document.createElement("img");
    img.src = "https://image.tmdb.org/t/p/w200" + show.poster;
    img.alt = show.title;
    img.className = "poster";
    card.appendChild(img);
  }

  const info = document.createElement("div");
  info.className = "show-info";

  const title = document.createElement("h2");
  title.textContent = show.title;

  const status = document.createElement("p");
  status.textContent = show.finished
    ? "Finished"
    : "Season " + show.season + ", Episode " + show.episode;

  const lastWatched = document.createElement("p");
  lastWatched.textContent = lastWatchedText(show);
  lastWatched.className = "last-watched";

  // Set progress form
  const seasonInput = document.createElement("input");
  seasonInput.type = "number";
  seasonInput.min = 1;
  seasonInput.value = show.season;
  seasonInput.placeholder = "Season";

  const episodeInput = document.createElement("input");
  episodeInput.type = "number";
  episodeInput.min = 1;
  episodeInput.value = show.episode;
  episodeInput.placeholder = "Episode";

  if (show.seasonCounts) {
    const seasons = show.seasonCounts.map(s => s.season_number);
    seasonInput.max = Math.max(...seasons);
  }
  episodeInput.max = episodesInSeason(show);

  const setButton = makeButton("Set progress", () => {
    setProgress(index, Number(seasonInput.value), Number(episodeInput.value));
  });

  info.appendChild(title);
  info.appendChild(status);
  info.appendChild(lastWatched);
  info.appendChild(seasonInput);
  info.appendChild(episodeInput);
  info.appendChild(setButton);

  // Buttons depend on the show's status
  if (show.status === "watching") {
    info.appendChild(makeButton("Mark watched", () => markWatched(index), show.finished === true));
    info.appendChild(makeButton("Pause", () => setStatus(index, "paused")));
  } else if (show.status === "paused") {
    info.appendChild(makeButton("Resume", () => setStatus(index, "watching")));
  } else if (show.status === "watchlist") {
    info.appendChild(makeButton("Start watching", () => setStatus(index, "watching")));
  }

  info.appendChild(makeButton("Remove Show", () => removeShow(index)));

  card.appendChild(info);
  return card;
}

// ---------- RENDER ----------
function fillList(container, entries, emptyText) {
  container.innerHTML = "";
  if (entries.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = emptyText;
    container.appendChild(empty);
    return;
  }
  entries.forEach(({ show, index }) => {
    container.appendChild(createCard(show, index));
  });
}

function renderHistory(entries) {
  watchedHistory.innerHTML = "";
  if (entries.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "No watched episodes yet.";
    watchedHistory.appendChild(empty);
    return;
  }

  entries.forEach(({ show }) => {
    const block = document.createElement("div");
    block.className = "history-block";

    const heading = document.createElement("h3");
    heading.textContent = show.title;
    block.appendChild(heading);

    const list = document.createElement("ul");
    [...show.watched].reverse().forEach(w => {
      const li = document.createElement("li");
      const date = new Date(w.date).toLocaleDateString("en-GB");
      li.textContent = "S" + w.season + "E" + w.episode + "  ·  " + date;
      list.appendChild(li);
    });

    block.appendChild(list);
    watchedHistory.appendChild(block);
  });
}

function refresh() {
  const entries = shows.map((show, index) => ({ show, index }));

  if (watchingList) {
    fillList(
      watchingList,
      entries.filter(e => e.show.status === "watching"),
      "Nothing being watched yet. Search for a show to start."
    );
  }
  if (watchlistList) {
    fillList(
      watchlistList,
      entries.filter(e => e.show.status === "watchlist"),
      "Your watchlist is empty."
    );
  }
  if (pausedList) {
    fillList(
      pausedList,
      entries.filter(e => e.show.status === "paused"),
      "No paused shows."
    );
  }
  if (watchedHistory) {
    renderHistory(entries.filter(e => e.show.watched && e.show.watched.length > 0));
  }
}

// ---------- ACTIONS ----------
function nextEpisode(index) {
  const show = shows[index];
  if (show.finished) return;

  const total = episodesInSeason(show);
  if (show.episode < total) {
    show.episode++;
  } else if (!show.seasonCounts) {
    show.episode = 1;
    show.season++;
  } else {
    const nextSeason = show.seasonCounts.find(s => s.season_number === show.season + 1);
    if (nextSeason && nextSeason.episode_count > 0) {
      show.season++;
      show.episode = 1;
    } else {
      show.finished = true;
    }
  }
  saveShows();
  refresh();
}

function markWatched(index) {
  const show = shows[index];
  if (show.finished) return;

  if (!show.watched) show.watched = [];
  show.watched.push({
    season: show.season,
    episode: show.episode,
    date: new Date().toISOString()
  });

  nextEpisode(index);
  shows[index].status = "paused"; // Automatically pause after marking watched
  saveShows();
  refresh();
}

function setProgress(index, season, episode) {
  const show = shows[index];
  let max;

  if (show.seasonCounts) {
    const seasonInfo = show.seasonCounts.find(s => s.season_number === season);
    if (!seasonInfo || seasonInfo.episode_count === 0) {
      alert("Season " + season + " doesn't exist for this show.");
      return;
    }
    max = seasonInfo.episode_count;
  } else {
    // manual shows have no season data, so only check the default
    max = episodesInSeason(show);
  }

  if (!Number.isInteger(episode) || episode < 1 || episode > max) {
    alert("Episode must be between 1 and " + max + " for season " + season + ".");
    return;
  }
  if (!Number.isInteger(season) || season < 1) {
    alert("Season must be 1 or higher.");
    return;
  }

  show.season = season;
  show.episode = episode;
  show.finished = false;
  saveShows();
  refresh();
}

function setStatus(index, status) {
  shows[index].status = status;
  saveShows();
  refresh();
}

function removeShow(index) {
  shows.splice(index, 1);
  saveShows();
  refresh();
}

// ---------- SEARCH ----------
async function addFromResult(result, status) {
  const detailsRes = await fetch(`http://127.0.0.1:4000/show/${result.id}`);
  const details = await detailsRes.json();
  const seasonCounts = details.seasons
    .filter(s => s.season_number > 0)
    .map(s => ({ season_number: s.season_number, episode_count: s.episode_count }));

  shows.push({
    title: result.name,
    tmdbId: result.id,
    poster: details.poster_path,
    season: 1,
    episode: 1,
    seasonCounts,
    status
  });
  saveShows();
  refresh();
  searchResults.innerHTML = "";
  searchInput.value = "";
}

async function searchShows() {
  const query = searchInput.value.trim();
  if (query === "") return;

  const res = await fetch(`http://127.0.0.1:4000/search?q=${encodeURIComponent(query)}`);
  const data = await res.json();

  searchResults.innerHTML = "";
  data.results
    .filter(result => result.media_type === "tv")
    .forEach(result => {
      const item = document.createElement("p");
      item.textContent = (result.name || "") + " (" + (result.first_air_date || "unknown year") + ")";

      item.appendChild(makeButton("Add", () => addFromResult(result, "watching")));
      item.appendChild(makeButton("Add to watchlist", () => addFromResult(result, "watchlist")));
      searchResults.appendChild(item);
    });
}

// ---------- LISTENERS ----------
// Guarded, because the Watched page doesn't have these buttons
if (addButton) {
  addButton.addEventListener("click", () => {
    const title = input.value.trim();
    if (title === "") return;
    shows.push({ title: title, season: 1, episode: 1, status: "watching" });
    input.value = "";
    saveShows();
    refresh();
  });
}

if (searchButton) {
  searchButton.addEventListener("click", searchShows);
}

// ---------- START ----------
refresh();