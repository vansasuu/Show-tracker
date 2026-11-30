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
  return show.episodesPerSeason ?? 10; // default if the count is unknown
}

// ---------- ACTIONS ----------
function render() {
  list.innerHTML = "";
  shows.forEach((show, index) => {
    const item = document.createElement("p");
    item.className = "show-card";
    item.textContent = show.title + " (S" + show.season + "E" + show.episode + ")";

    const nextButton = document.createElement("button");
    nextButton.textContent = "Next Episode";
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
  const total = episodesInSeason(show);
  if (show.episode < total) {
    show.episode++;
  } else {
    show.episode = 1;
    show.season++;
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
        addFromSearch.addEventListener("click", () => {
          shows.push({ title: result.name, season: 1, episode: 1 });
          saveShows();
          render();
        });
        item.appendChild(addFromSearch);
      searchResults.appendChild(item);
    });
}

searchButton.addEventListener("click", searchShows);