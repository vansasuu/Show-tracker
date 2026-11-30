// ---------- DATA ----------
// Load saved shows, or use the defaults
const saved = localStorage.getItem("shows");
const shows = saved
  ? JSON.parse(saved)
  : [
      { title: "Stranger Things", season: 4, episode: 7, episodesPerSeason: 9 },
      { title: "Attack on Titan", season: 2, episode: 3, episodesPerSeason: 12 }
    ];

// ---------- PAGE ELEMENTS ----------
const list = document.getElementById("show-list");
const input = document.getElementById("show-input");
const addButton = document.getElementById("add-button");

// ---------- HELPERS ----------
function saveShows() {
  localStorage.setItem("shows", JSON.stringify(shows));
}

function episodesInSeason(show) {
  const season = show.seasonCounts?.find(s => s.season_number === show.season);
  if (season) return season.episode_count;
  return show.episodesPerSeason ?? 10; // fallback for manual shows
}

// ---------- ACTIONS ----------
function render() {
  list.innerHTML = "";
  shows.forEach((show, index) => {
    const item = document.createElement("p");
    item.className = "show-card";
    item.textContent = show.title + (show.finished
      ? " (Finished)"
      : " (S" + show.season + "E" + show.episode + ")");

    const nextButton = document.createElement("button");
    nextButton.textContent = "Next Episode";
    nextButton.disabled = show.finished === true;
    nextButton.addEventListener("click", () => nextEpisode(index));

    const removeButton = document.createElement("button");
    removeButton.textContent = "Remove Show";
    removeButton.addEventListener("click", () => removeShow(index));

    item.appendChild(nextButton);
    item.appendChild(removeButton);
    list.appendChild(item);
  });
}

function nextEpisode(index) {
  const show = shows[index];
  if (show.finished) return;

  const total = episodesInSeason(show);
  if (show.episode < total) {
    show.episode++;
  } else if (!show.seasonCounts) {
    // manual shows have no season data, so keep the old behaviour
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
  render();
}

function removeShow(index) {
  shows.splice(index, 1);
  saveShows();
  render();
}

addButton.addEventListener("click", () => {
  const title = input.value.trim();
  if (title === "") {
    return;
  }
  shows.push({ title: title, season: 1, episode: 1 });
  input.value = "";
  saveShows();
  render();
});

render();
// ---------- SEARCH ----------
const searchInput = document.getElementById("search-input");
const searchButton = document.getElementById("search-button");
const searchResults = document.getElementById("search-results");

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
        const res = await fetch(`http://127.0.0.1:4000/show/${result.id}`);
        const details = await res.json();
        const seasonCounts = details.seasons
          .filter(s => s.season_number > 0)
          .map(s => ({ season_number: s.season_number, episode_count: s.episode_count }));

        shows.push({ title: result.name, tmdbId: result.id, season: 1, episode: 1, seasonCounts });
        saveShows();
        render();
      });
        item.appendChild(addFromSearch);
      searchResults.appendChild(item);
    });
}

searchButton.addEventListener("click", searchShows);