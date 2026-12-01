// ---------- DATA ----------
const saved = localStorage.getItem("shows");
const shows = saved
  ? JSON.parse(saved)
  : [
      { title: "Stranger Things", season: 4, episode: 7, episodesPerSeason: 9, status: "watching" },
      { title: "Attack on Titan", season: 2, episode: 3, episodesPerSeason: 12, status: "watching" }
    ];

// Older saved shows may not have a status yet, so give them one
shows.forEach(show => {
  if (!show.status) show.status = "watching";
});

// ---------- PAGE ELEMENTS ----------
const list = document.getElementById("show-list");
const continueList = document.getElementById("continue-list");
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

function isInProgress(show) {
  return !show.finished && (show.season > 1 || show.episode > 1);
}
// ---------- LAST WATCHED ----------
function lastWatchedText(show) {
  if (!show.watched || show.watched.length === 0) return "";
  const last = show.watched[show.watched.length - 1];
  return "Last watched: S" + last.season + "E" + last.episode;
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

  const watchButton = document.createElement("button");
  watchButton.textContent = "Mark watched";
  watchButton.disabled = show.finished === true;
  watchButton.addEventListener("click", () => markWatched(index));

  const removeButton = document.createElement("button");
  removeButton.textContent = "Remove Show";
  removeButton.addEventListener("click", () => removeShow(index));

  info.appendChild(title);
  info.appendChild(status);
  info.appendChild(lastWatched);
  info.appendChild(watchButton);
  info.appendChild(removeButton);
  card.appendChild(info);
  return card;
}

// ---------- RENDER ----------
function render() {
  list.innerHTML = "";
  shows.forEach((show, index) => {
    list.appendChild(createCard(show, index));
  });
}

function renderContinue() {
  continueList.innerHTML = "";
  const inProgress = shows
    .map((show, index) => ({ show, index }))
    .filter(item => isInProgress(item.show));

  if (inProgress.length === 0) {
    const empty = document.createElement("p");
    empty.textContent = "Search for a show to start tracking.";
    continueList.appendChild(empty);
    return;
  }

  inProgress.forEach(({ show, index }) => {
    continueList.appendChild(createCard(show, index));
  });
}

function refresh() {
  render();
  renderContinue();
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
}

function removeShow(index) {
  shows.splice(index, 1);
  saveShows();
  refresh();
}

addButton.addEventListener("click", () => {
  const title = input.value.trim();
  if (title === "") return;
shows.push({ title: title, season: 1, episode: 1, status: "watching" });
  input.value = "";
  saveShows();
  refresh();
});

// ---------- SEARCH ----------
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

      const addFromSearch = document.createElement("button");
      addFromSearch.textContent = "Add";
      addFromSearch.addEventListener("click", async () => {
        const detailsRes = await fetch(`http://127.0.0.1:4000/show/${result.id}`);
        const details = await detailsRes.json();
        const seasonCounts = details.seasons
          .filter(s => s.season_number > 0)
          .map(s => ({ season_number: s.season_number, episode_count: s.episode_count }));

        shows.push({ title: result.name, tmdbId: result.id, poster: details.poster_path, season: 1, episode: 1, seasonCounts, status: "watching" });
        saveShows();
        refresh();
        searchResults.innerHTML = "";
        searchInput.value = "";
      });

      item.appendChild(addFromSearch);
      searchResults.appendChild(item);
    });
}

searchButton.addEventListener("click", searchShows);

// ---------- START ----------
refresh();