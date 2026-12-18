// ---------- DATA ----------
// Saved format (localStorage "shows") is unchanged from earlier versions:
// { title, tmdbId, poster, season, episode, seasonCounts, status, finished, watched, episodesPerSeason }
function loadJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

const shows = loadJSON("shows", []);

// Local dev talks to server.js on port 4000; a deployed site (Vercel) uses its own /api functions
const IS_LOCAL = location.protocol === "file:" ||
  ["localhost", "127.0.0.1", ""].includes(location.hostname);
const SERVER = IS_LOCAL ? "http://127.0.0.1:4000" : "/api";

const IMG = "https://image.tmdb.org/t/p/";

// Remembers the last "Mark watched" so it can be undone
let lastMarked = null;

// Older saved shows may not have a status yet
shows.forEach(show => {
  if (!show.status) show.status = "watching";
});

// ---------- PAGE ELEMENTS ----------
// Each page has only some of these, so missing ones are null
const $ = id => document.getElementById(id);
const watchingList = $("watching-list");
const watchlistList = $("watchlist-list");
const pausedList = $("paused-list");
const finishedList = $("finished-list");
const watchedHistory = $("watched-history");
const input = $("show-input");
const addButton = $("add-button");
const searchInput = $("search-input");
const searchButton = $("search-button");
const searchResults = $("search-results");

// ---------- HELPERS ----------
function saveShows() {
  localStorage.setItem("shows", JSON.stringify(shows));
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function episodesInSeason(show) {
  const season = show.seasonCounts?.find(s => s.season_number === show.season);
  if (season) return season.episode_count;
  return show.episodesPerSeason ?? 10;
}

function epCode(season, episode) {
  return "S" + season + " · E" + episode;
}

function lastWatchedText(show) {
  if (!show.watched || show.watched.length === 0) return "";
  const last = show.watched[show.watched.length - 1];
  return "Last watched S" + last.season + "E" + last.episode;
}

// Episodes before the current one, and the total, from TMDB season counts
function progressOf(show) {
  if (!show.seasonCounts || show.seasonCounts.length === 0) return null;
  const total = show.seasonCounts.reduce((sum, s) => sum + s.episode_count, 0);
  if (total === 0) return null;
  if (show.finished) return { done: total, total };
  const before = show.seasonCounts
    .filter(s => s.season_number < show.season)
    .reduce((sum, s) => sum + s.episode_count, 0);
  return { done: Math.min(before + show.episode - 1, total), total };
}

function makeButton(text, onClick, disabled = false, variant = "") {
  const button = el("button", variant ? "btn " + variant : "btn", text);
  button.type = "button";
  button.disabled = disabled;
  button.addEventListener("click", onClick);
  return button;
}

function posterNode(path, title, size, className) {
  if (path) {
    const img = el("img", className);
    img.src = IMG + size + path;
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    return img;
  }
  const ph = el("div", className + " placeholder", (title || "?").trim().charAt(0).toUpperCase());
  ph.setAttribute("aria-hidden", "true");
  return ph;
}

let toastTimer;
function toast(text) {
  const box = $("toast");
  if (!box) return alert(text);
  box.textContent = text;
  box.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove("show"), 3200);
}

// ---------- CARDS ----------
function createCard(show, index) {
  const card = el("article", "show-card");
  card.style.setProperty("--i", Math.min(index, 12));

  card.appendChild(posterNode(show.poster, show.title, "w342", "poster"));

  const body = el("div", "show-body");

  const head = el("div", "show-head");
  head.appendChild(el("h3", "show-title", show.title));
  const badges = el("div", "badges");
  head.appendChild(badges);
  body.appendChild(head);

  body.appendChild(el("p", "show-status",
    show.finished ? "Finished" : epCode(show.season, show.episode)));

  const progress = progressOf(show);
  if (progress) {
    const bar = el("div", "progress");
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", String(progress.total));
    bar.setAttribute("aria-valuenow", String(progress.done));
    bar.setAttribute("aria-label", show.title + " progress");
    const fill = el("span");
    fill.style.width = (progress.done / progress.total * 100).toFixed(1) + "%";
    bar.appendChild(fill);
    body.appendChild(bar);
  }

  const metaLine = [];
  if (progress) metaLine.push(progress.done + " of " + progress.total + " episodes");
  const last = lastWatchedText(show);
  if (last) metaLine.push(last);
  if (metaLine.length) body.appendChild(el("p", "show-meta", metaLine.join(" · ")));

  // Feature hooks (where to watch, up next) fill these in
  decorateCard(show, badges, body);

  // Main actions depend on the show's status
  const actions = el("div", "actions");
  if (show.status === "watching") {
    actions.appendChild(makeButton("Mark watched", () => markWatched(index), show.finished === true, "btn-primary"));
    if (lastMarked && lastMarked.show === show) {
      actions.appendChild(makeButton("Undo", () => undoMarkWatched(), false, "btn-ghost"));
    }
    actions.appendChild(makeButton("Pause", () => setStatus(index, "paused"), false, "btn-ghost"));
  } else if (show.status === "paused") {
    actions.appendChild(makeButton("Resume", () => setStatus(index, "watching"), false, "btn-primary"));
  } else if (show.status === "watchlist") {
    actions.appendChild(makeButton("Start watching", () => setStatus(index, "watching"), false, "btn-primary"));
  }
  body.appendChild(actions);

  // Set progress form, tucked away until needed
  const edit = el("details", "edit-progress");
  edit.appendChild(el("summary", "", "Edit progress"));
  const row = el("div", "edit-row");

  const seasonInput = el("input");
  seasonInput.type = "number";
  seasonInput.min = 1;
  seasonInput.value = show.season;
  seasonInput.placeholder = "Season";
  seasonInput.setAttribute("aria-label", "Season");

  const episodeInput = el("input");
  episodeInput.type = "number";
  episodeInput.min = 1;
  episodeInput.value = show.episode;
  episodeInput.placeholder = "Episode";
  episodeInput.setAttribute("aria-label", "Episode");

  if (show.seasonCounts && show.seasonCounts.length) {
    seasonInput.max = Math.max(...show.seasonCounts.map(s => s.season_number));
  }
  episodeInput.max = episodesInSeason(show);

  row.append(
    seasonInput,
    episodeInput,
    makeButton("Set", () => setProgress(index, Number(seasonInput.value), Number(episodeInput.value)), false, "btn-secondary")
  );
  edit.appendChild(row);
  edit.appendChild(makeButton("Remove show", () => removeShow(index), false, "btn-danger"));
  body.appendChild(edit);

  card.appendChild(body);
  return card;
}

// Replaced by feature code further down; kept as a no-op default
function decorateCard() {}

// ---------- RENDER ----------
function fillList(container, entries, emptyText) {
  container.innerHTML = "";
  const count = document.querySelector(`[data-count-for="${container.id}"]`);
  if (count) count.textContent = entries.length ? String(entries.length) : "";

  if (entries.length === 0) {
    container.appendChild(el("p", "empty", emptyText));
    return;
  }
  entries.forEach(({ show, index }) => {
    container.appendChild(createCard(show, index));
  });
}

function renderHistory(entries) {
  watchedHistory.innerHTML = "";
  if (entries.length === 0) {
    watchedHistory.appendChild(el("p", "empty", "No watched episodes yet. Mark an episode watched on the Tracker page."));
    return;
  }

  // Most recently watched show first
  const lastDate = show => show.watched[show.watched.length - 1].date;
  entries.sort((a, b) => lastDate(b.show).localeCompare(lastDate(a.show)));

  entries.forEach(({ show }, i) => {
    const block = el("section", "history-block");
    block.style.setProperty("--i", Math.min(i, 12));

    const head = el("div", "history-head");
    head.appendChild(posterNode(show.poster, show.title, "w92", "history-poster"));
    const titles = el("div");
    titles.appendChild(el("h3", "", show.title));
    const n = show.watched.length;
    titles.appendChild(el("p", "show-meta", n + " episode" + (n === 1 ? "" : "s") + " watched"));
    head.appendChild(titles);
    block.appendChild(head);

    const list = el("ul", "history-list");
    [...show.watched].reverse().forEach(w => {
      const li = el("li");
      li.appendChild(el("span", "ep", "S" + w.season + "E" + w.episode));
      li.appendChild(el("span", "date", new Date(w.date).toLocaleDateString("en-GB", {
        day: "numeric", month: "short", year: "numeric"
      })));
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
      entries.filter(e => e.show.status === "watching" && !e.show.finished),
      "Nothing being watched yet. Search for a show to start."
    );
  }
  if (finishedList) {
    fillList(
      finishedList,
      entries.filter(e => e.show.status === "watching" && e.show.finished),
      "No finished shows yet."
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
  afterRefresh();
}

// Replaced by feature code further down; kept as a no-op default
function afterRefresh() {}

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

  lastMarked = { show, season: show.season, episode: show.episode };

  if (!show.watched) show.watched = [];
  show.watched.push({
    season: show.season,
    episode: show.episode,
    date: new Date().toISOString()
  });

  nextEpisode(index);
  if (show.finished) toast("You finished " + show.title + "!");
}

function undoMarkWatched() {
  if (!lastMarked) return;
  const { show, season, episode } = lastMarked;
  show.watched.pop();
  show.season = season;
  show.episode = episode;
  show.finished = false;
  lastMarked = null;
  saveShows();
  refresh();
}

function setProgress(index, season, episode) {
  const show = shows[index];
  let max;

  if (!Number.isInteger(season) || season < 1) {
    toast("Season must be 1 or higher.");
    return;
  }

  if (show.seasonCounts) {
    const seasonInfo = show.seasonCounts.find(s => s.season_number === season);
    if (!seasonInfo || seasonInfo.episode_count === 0) {
      toast("Season " + season + " doesn't exist for this show.");
      return;
    }
    max = seasonInfo.episode_count;
  } else {
    // manual shows have no season data, so only check the default
    max = episodesInSeason(show);
  }

  if (!Number.isInteger(episode) || episode < 1 || episode > max) {
    toast("Episode must be between 1 and " + max + " for season " + season + ".");
    return;
  }

  show.season = season;
  show.episode = episode;
  show.finished = false;
  lastMarked = null;
  saveShows();
  refresh();
}

function setStatus(index, status) {
  shows[index].status = status;
  lastMarked = null;
  saveShows();
  refresh();
}

function removeShow(index) {
  const show = shows[index];
  const count = show.watched ? show.watched.length : 0;
  const warning = count > 0
    ? `Remove ${show.title}? This also deletes ${count} watched episode${count === 1 ? "" : "s"} from your history.`
    : `Remove ${show.title}?`;
  if (!confirm(warning)) return;

  if (lastMarked && lastMarked.show === show) lastMarked = null;
  shows.splice(index, 1);
  saveShows();
  refresh();
}

// ---------- SERVER ----------
// Fetch JSON from the API, with a clear message if it's not running
async function serverGet(path) {
  let res;
  try {
    res = await fetch(SERVER + path);
  } catch {
    throw new Error(IS_LOCAL
      ? "Can't reach the server. In Terminal, run: node --env-file=.env server.js"
      : "Can't reach the server. Check your connection and try again.");
  }
  if (!res.ok) throw new Error("The server returned an error (" + res.status + "). Try again.");
  return res.json();
}

// ---------- SEARCH ----------
function showMessage(text) {
  searchResults.innerHTML = "";
  searchResults.appendChild(el("p", "search-message", text));
}

function toSeasonCounts(details) {
  return (details.seasons || [])
    .filter(s => s.season_number > 0)
    .map(s => ({ season_number: s.season_number, episode_count: s.episode_count }));
}

// Adds a TMDB show (from search or recommendations). Returns true if added.
async function addFromResult(result, status) {
  const existing = shows.find(s => s.tmdbId === result.id);
  if (existing) {
    toast(existing.title + " is already in your tracker.");
    return false;
  }

  let details;
  try {
    details = await serverGet(`/show/${result.id}`);
  } catch (err) {
    toast(err.message);
    return false;
  }
  if (shows.some(s => s.tmdbId === result.id)) return false; // double click

  shows.push({
    title: result.name,
    tmdbId: result.id,
    poster: details.poster_path,
    season: 1,
    episode: 1,
    seasonCounts: toSeasonCounts(details),
    status
  });
  onDetails(result.id, details);
  saveShows();
  refresh();
  toast(result.name + (status === "watchlist" ? " added to your watchlist." : " added to Currently watching."));
  return true;
}

// Replaced by feature code further down; kept as a no-op default
function onDetails() {}

async function searchShows() {
  const query = searchInput.value.trim();
  if (query === "") return;

  showMessage("Searching…");
  searchResults.setAttribute("aria-busy", "true");
  let data;
  try {
    data = await serverGet(`/search?q=${encodeURIComponent(query)}`);
  } catch (err) {
    showMessage(err.message);
    return;
  } finally {
    searchResults.removeAttribute("aria-busy");
  }

  const tvResults = (data.results || []).filter(result => result.media_type === "tv");
  if (tvResults.length === 0) {
    showMessage("No TV shows found for \"" + query + "\".");
    return;
  }

  searchResults.innerHTML = "";
  const header = el("div", "results-head");
  header.appendChild(el("span", "", tvResults.length + " result" + (tvResults.length === 1 ? "" : "s")));
  header.appendChild(makeButton("Clear", () => {
    searchResults.innerHTML = "";
    searchInput.value = "";
    searchInput.focus();
  }, false, "btn-ghost btn-small"));
  searchResults.appendChild(header);

  tvResults.forEach((result, i) => {
    const item = el("div", "result");
    item.style.setProperty("--i", Math.min(i, 12));
    item.appendChild(posterNode(result.poster_path, result.name, "w154", "result-poster"));

    const text = el("div", "result-text");
    const year = result.first_air_date ? result.first_air_date.slice(0, 4) : "Year unknown";
    text.appendChild(el("h3", "result-title", result.name || "Untitled"));
    text.appendChild(el("p", "result-year", year));
    if (result.overview) text.appendChild(el("p", "result-overview", result.overview));
    item.appendChild(text);

    const buttons = el("div", "result-buttons");
    if (shows.some(s => s.tmdbId === result.id)) {
      buttons.appendChild(makeButton("Added", () => {}, true, "btn-secondary btn-small"));
    } else {
      const add = (status, btn) => async () => {
        btn.disabled = true;
        const ok = await addFromResult(result, status);
        if (ok) {
          buttons.innerHTML = "";
          buttons.appendChild(makeButton("Added", () => {}, true, "btn-secondary btn-small"));
        } else {
          btn.disabled = false;
        }
      };
      const watchBtn = makeButton("Watching", () => {}, false, "btn-primary btn-small");
      const listBtn = makeButton("+ Watchlist", () => {}, false, "btn-secondary btn-small");
      watchBtn.addEventListener("click", add("watching", watchBtn));
      listBtn.addEventListener("click", add("watchlist", listBtn));
      buttons.append(watchBtn, listBtn);
    }
    item.appendChild(buttons);
    searchResults.appendChild(item);
  });
}

// When a show gets new seasons on TMDB, update the saved counts.
// Runs quietly on page load; if the server is off, it just skips.
function applySeasonCounts(show, details) {
  const fresh = toSeasonCounts(details);
  if (fresh.length === 0) return false;
  if (JSON.stringify(fresh) === JSON.stringify(show.seasonCounts)) return false;

  const hadMore = show.finished && fresh.some(s =>
    s.episode_count > 0 &&
    (s.season_number > show.season ||
      (s.season_number === show.season && s.episode_count > show.episode))
  );
  show.seasonCounts = fresh;
  if (hadMore) {
    // Pick up right after the last watched episode
    show.finished = false;
    const current = fresh.find(s => s.season_number === show.season);
    if (current && current.episode_count > show.episode) {
      show.episode++;
    } else {
      const next = fresh.find(s => s.season_number > show.season && s.episode_count > 0);
      show.season = next.season_number;
      show.episode = 1;
    }
  }
  return true;
}

async function refreshSeasonCounts() {
  const tracked = shows.filter(s => s.tmdbId);
  if (tracked.length === 0) return;

  const results = await Promise.all(tracked.map(async show => {
    try {
      return { show, details: await serverGet(`/show/${show.tmdbId}`) };
    } catch {
      return null;
    }
  }));

  let changed = false;
  for (const r of results) {
    if (!r) continue;
    onDetails(r.show.tmdbId, r.details);
    if (applySeasonCounts(r.show, r.details)) changed = true;
  }

  if (changed) saveShows();
  if (results.some(Boolean)) refresh();
}

// ---------- LISTENERS ----------
// Guarded, because other pages don't have these elements
if (addButton) {
  addButton.addEventListener("click", () => {
    const title = input.value.trim();
    if (title === "") return;
    shows.push({ title: title, season: 1, episode: 1, status: "watching" });
    input.value = "";
    saveShows();
    refresh();
    toast(title + " added. Search TMDB next time for real episode counts.");
  });
}

if (searchButton) {
  searchButton.addEventListener("click", searchShows);
  searchInput.addEventListener("keydown", e => {
    if (e.key === "Enter") searchShows();
  });
}

if (input) {
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") addButton.click();
  });
}

// ---------- START ----------
refresh();
refreshSeasonCounts();
