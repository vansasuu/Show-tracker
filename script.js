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
function fillStatus(list) {
  list.forEach(show => {
    if (!show.status) show.status = "watching";
  });
  return list;
}
fillStatus(shows);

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
const upNextSection = $("up-next-section");
const upNextList = $("up-next");
const recsSection = $("recs-section");
const recsSeed = $("recs-seed");
const recsList = $("recs");
const statsRoot = $("stats");
const regionSelect = $("region-select");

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
function toast(text, undo) {
  const box = $("toast");
  if (!box) return alert(text);
  // Everything outside an open dialog is unusable, so the message moves inside it
  (document.querySelector("dialog[open]") || document.body).appendChild(box);
  box.textContent = text;
  if (undo) {
    box.appendChild(makeButton("Undo", () => {
      box.classList.remove("show");
      undo();
    }, false, "btn-small"));
  }
  box.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove("show"), undo ? 6000 : 3200);
}

// ---------- CARDS ----------
// Set progress form, tucked away until needed
function editBlock(show, index) {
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
  return edit;
}

// variant: "wide" (landscape art) or "tile" (poster). The big screen is in room.js.
function createCard(show, index, variant = "tile") {
  const card = el("article", "show-card " + variant);
  card.style.setProperty("--i", Math.min(index, 12));

  const backdrop = variant !== "tile" && metaFor(show)?.backdrop;
  card.appendChild(backdrop
    ? posterNode(backdrop, show.title, "w780", "art")
    : posterNode(show.poster, show.title, variant === "tile" ? "w342" : "w780", variant === "tile" ? "poster" : "art"));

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
  if (show.status === "watching" && show.finished) {
    // Finished: nothing to mark. Kept on the list in case TMDB adds a season.
  } else if (show.status === "watching") {
    if (variant === "wide" && typeof tuneTo === "function") {
      actions.appendChild(makeButton("Put on screen", () => tuneTo(show), false, "btn-secondary"));
    }
    actions.appendChild(makeButton("Mark watched", () => markWatched(index), false, "btn-primary"));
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

  body.appendChild(editBlock(show, index));

  card.appendChild(body);
  return card;
}

// ---------- RENDER ----------
// Pass emptyText = null to hide the whole section when it has no shows
function fillList(container, entries, emptyText, variant) {
  container.innerHTML = "";
  container.closest(".section").hidden = entries.length === 0 && !emptyText;
  const count = document.querySelector(`[data-count-for="${container.id}"]`);
  if (count) count.textContent = entries.length ? String(entries.length) : "";

  if (entries.length === 0) {
    if (emptyText) container.appendChild(el("p", "empty", emptyText));
    return;
  }
  entries.forEach(({ show, index }) => {
    container.appendChild(createCard(show, index, variant));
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

// The banner show: the one watched most recently. It stays put while you're on
// the page, so marking another show watched doesn't shuffle the cards.
let spotlightShow = null;
function pickSpotlight(watching) {
  if (!watching.some(e => e.show === spotlightShow)) {
    const lastDate = s => (s.watched && s.watched.length ? s.watched[s.watched.length - 1].date : "");
    const [first] = [...watching].sort((a, b) => lastDate(b.show).localeCompare(lastDate(a.show)));
    spotlightShow = first ? first.show : null;
  }
  return watching.find(e => e.show === spotlightShow);
}

function refresh() {
  const entries = shows.map((show, index) => ({ show, index }));

  if (watchingList) {
    document.body.classList.toggle("is-new-user", shows.length === 0);
    const watching = entries.filter(e => e.show.status === "watching" && !e.show.finished);
    const top = pickSpotlight(watching);
    renderRoom(watching, top);
    fillList(
      watchingList,
      watching.filter(e => e !== top),
      top || shows.length === 0 ? null : "Nothing being watched yet. Search for a show to start.",
      "wide"
    );
  }
  if (finishedList) {
    fillList(
      finishedList,
      entries.filter(e => e.show.status === "watching" && e.show.finished),
      null
    );
  }
  if (watchlistList) {
    fillList(
      watchlistList,
      entries.filter(e => e.show.status === "watchlist"),
      shows.length ? "Your watchlist is empty. Search for something to save for later." : null
    );
  }
  if (pausedList) {
    fillList(
      pausedList,
      entries.filter(e => e.show.status === "paused"),
      null
    );
  }
  if (watchedHistory) {
    renderHistory(entries.filter(e => e.show.watched && e.show.watched.length > 0));
  }
  afterRefresh();
}

// Extra bits each page draws after the lists
function afterRefresh() {
  if (upNextList) renderUpNext();
  if (statsRoot) renderStats();
}

// ---------- SHOW META ----------
// TMDB extras (next episode, runtime, where to watch) are cached in their own
// localStorage key, "recc-meta", keyed by tmdbId, so the "shows" format stays as it was.
const meta = loadJSON("recc-meta", {});
const DAY = 24 * 60 * 60 * 1000;

// Where-to-watch region, saved in "recc-region"
const REGIONS = ["GB", "US", "IE", "IN", "CA", "AU", "NZ", "DE", "FR", "ES", "IT", "NL", "SE", "BR", "JP"];
let region = loadJSON("recc-region", "GB");
if (!REGIONS.includes(region)) region = "GB";

function regionName(code) {
  if (code === "GB") return "the UK";
  if (code === "US") return "the US";
  if (code === "NL") return "the Netherlands";
  return new Intl.DisplayNames(["en-GB"], { type: "region" }).of(code);
}

function saveMeta() {
  localStorage.setItem("recc-meta", JSON.stringify(meta));
}

function metaFor(show) {
  return show.tmdbId ? meta[show.tmdbId] || null : null;
}

function pickEpisode(e) {
  return e ? { season: e.season_number, episode: e.episode_number, air_date: e.air_date || null, name: e.name || "" } : null;
}

// Called with TMDB details whenever we fetch /show/:id
function onDetails(id, details) {
  const m = meta[id] || (meta[id] = {});
  const runtimes = (details.episode_run_time || []).filter(n => n > 0);
  const lastRuntime = details.last_episode_to_air && details.last_episode_to_air.runtime;
  m.runtime = runtimes.length
    ? Math.round(runtimes.reduce((a, b) => a + b, 0) / runtimes.length)
    : lastRuntime || m.runtime || null;
  m.next = pickEpisode(details.next_episode_to_air);
  m.last = pickEpisode(details.last_episode_to_air);
  m.tvStatus = details.status || null;
  m.backdrop = details.backdrop_path || null;
  m.detailsAt = Date.now();
  saveMeta();
}

// ---------- UP NEXT ----------
function dateKey(date) {
  const d = new Date(date);
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
}

function daysFromToday(isoDay) {
  const [y, m, d] = isoDay.split("-").map(Number);
  const today = new Date();
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((new Date(y, m - 1, d) - start) / DAY);
}

function friendlyDate(isoDay) {
  const days = daysFromToday(isoDay);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  const [y, m, d] = isoDay.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  if (days > 1 && days < 7) return date.toLocaleDateString("en-GB", { weekday: "long" });
  return date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" });
}

function cmpEpisode(aS, aE, bS, bE) {
  return aS - bS || aE - bE;
}

// What's happening with a show's next episode:
// { kind: "new" } when the episode you're on came out in the last 14 days,
// { kind: "soon", ep } when you're caught up and TMDB has a date for the next one.
function upNextInfo(show) {
  const m = metaFor(show);
  if (!m) return null;

  // Latest episode that has aired (next_episode_to_air can be today)
  let latest = m.last;
  if (m.next && m.next.air_date && daysFromToday(m.next.air_date) <= 0) latest = m.next;
  const upcoming = m.next && m.next.air_date && daysFromToday(m.next.air_date) > 0 ? m.next : null;

  if (!show.finished) {
    const aired = latest && cmpEpisode(show.season, show.episode, latest.season, latest.episode) <= 0;
    if (aired) {
      const recent = latest.air_date && daysFromToday(latest.air_date) >= -14;
      if (recent && show.season === latest.season) return { kind: "new", ep: latest };
      return null;
    }
  }
  if (upcoming) return { kind: "soon", ep: upcoming };
  return null;
}

function upNextLabel(info) {
  if (info.kind === "new") return "New episode out";
  const e = info.ep;
  const prefix = e.episode === 1 ? "Season " + e.season + " starts " : "S" + e.season + "E" + e.episode + " ";
  const when = friendlyDate(e.air_date);
  return prefix + (when === "today" || when === "tomorrow" ? when : "on " + when);
}

function renderUpNext() {
  const items = shows
    .filter(s => s.status === "watching")
    .map(show => ({ show, info: upNextInfo(show) }))
    .filter(x => x.info)
    .sort((a, b) => {
      if (a.info.kind !== b.info.kind) return a.info.kind === "new" ? -1 : 1;
      return (a.info.ep.air_date || "").localeCompare(b.info.ep.air_date || "");
    });

  upNextList.innerHTML = "";
  upNextSection.hidden = items.length === 0;
  items.forEach(({ show, info }, i) => {
    const item = el("div", "up-next-item" + (info.kind === "new" ? " is-new" : ""));
    item.style.setProperty("--i", i);
    item.appendChild(posterNode(show.poster, show.title, "w92", "thumb"));
    const text = el("div");
    text.appendChild(el("strong", "", show.title));
    text.appendChild(el("span", "", info.kind === "new"
      ? "New: S" + info.ep.season + "E" + info.ep.episode + " is out"
      : upNextLabel(info)));
    item.appendChild(text);
    upNextList.appendChild(item);
  });
}

// ---------- WHERE TO WATCH ----------
function providerList(p) {
  if (!p) return { logos: [], label: "" };
  let list = [...p.flatrate, ...p.free, ...p.ads];
  let label = "";
  if (list.length === 0) {
    list = [...p.rent, ...p.buy];
    if (list.length) label = "Rent or buy";
  }
  // Drop duplicates and "X Amazon Channel" style add-ons when the main service is there
  const seen = new Set();
  const unique = list.filter(x => !seen.has(x.provider_id) && seen.add(x.provider_id));
  const main = unique.filter(x => !/channel$/i.test(x.provider_name));
  return { logos: (main.length ? main : unique).slice(0, 5), label };
}

function providersNode(show) {
  const m = metaFor(show);
  if (!m || !m.providersAt || !m.providers || m.providers.region !== region) return null;
  const { logos, label } = providerList(m.providers);
  const node = el(m.providers.link ? "a" : "div", "providers");
  if (node.tagName === "A") {
    node.href = m.providers.link;
    node.target = "_blank";
    node.rel = "noopener";
  }
  node.title = "Where to watch in " + regionName(region) + ". Data by JustWatch via TMDB.";

  if (logos.length === 0) {
    node.appendChild(el("span", "", "Not streaming in " + regionName(region) + " right now"));
  } else {
    if (label) node.appendChild(el("span", "", label + ":"));
    logos.forEach(x => {
      const img = el("img");
      img.src = IMG + "w92" + x.logo_path;
      img.alt = x.provider_name;
      img.title = x.provider_name;
      img.loading = "lazy";
      node.appendChild(img);
    });
  }
  return node;
}

async function refreshProviders() {
  const asked = region;
  const due = shows.filter(s => {
    if (!s.tmdbId || (s.status === "watching" && s.finished)) return false;
    const m = meta[s.tmdbId];
    return !m || !m.providersAt || !m.providers || m.providers.region !== asked ||
      Date.now() - m.providersAt > DAY;
  });
  if (due.length === 0) return;

  let got = false;
  await Promise.all(due.map(async show => {
    try {
      const p = await serverGet(`/providers/${show.tmdbId}?region=${asked}`);
      if (asked !== region) return; // region changed while loading
      const m = meta[show.tmdbId] || (meta[show.tmdbId] = {});
      m.providers = p;
      m.providersAt = Date.now();
      got = true;
    } catch {
      // server off or TMDB hiccup: try again next load
    }
  }));
  if (got) {
    saveMeta();
    refresh();
  }
}

// Adds badges and the where-to-watch row to a card
function decorateCard(show, badges, body) {
  const info = upNextInfo(show);
  if (info && (show.status === "watching" || show.status === "paused")) {
    const badge = el("span", "badge " + (info.kind === "new" ? "badge-new" : "badge-soon"), upNextLabel(info));
    if (info.ep.name) badge.title = info.ep.name;
    badges.appendChild(badge);
  }
  const m = metaFor(show);
  if (m && m.tvStatus === "Ended" && show.status === "watchlist") {
    badges.appendChild(el("span", "badge", "Complete series"));
  }
  if (!(show.status === "watching" && show.finished)) {
    const providers = providersNode(show);
    if (providers) body.appendChild(providers);
  }
}

function setupRegion() {
  REGIONS.forEach(code => {
    const name = regionName(code).replace(/^the /, "");
    const option = el("option", "", name);
    option.value = code;
    regionSelect.appendChild(option);
  });
  regionSelect.value = region;
  regionSelect.addEventListener("change", () => {
    region = regionSelect.value;
    localStorage.setItem("recc-region", JSON.stringify(region));
    refresh();
    refreshProviders();
  });
}

// ---------- RECOMMENDATIONS ----------
// "Because you watched X": X defaults to the show you marked most recently
function recSeeds() {
  const lastDate = s => (s.watched && s.watched.length ? s.watched[s.watched.length - 1].date : "");
  return shows
    .map((show, i) => ({ show, i }))
    .filter(x => x.show.tmdbId && x.show.status !== "watchlist")
    .sort((a, b) => lastDate(b.show).localeCompare(lastDate(a.show)) || b.i - a.i)
    .map(x => x.show);
}

async function getRecommendations(id) {
  const key = "recc-recs-" + id;
  const cached = sessionStorage.getItem(key);
  if (cached) {
    try { return JSON.parse(cached); } catch { /* fetch again */ }
  }
  const data = await serverGet(`/recommendations/${id}`);
  const results = (data.results || []).map(r => ({
    id: r.id, name: r.name, poster_path: r.poster_path, first_air_date: r.first_air_date
  }));
  try { sessionStorage.setItem(key, JSON.stringify(results)); } catch { /* storage full */ }
  return results;
}

async function renderRecs() {
  const seedId = Number(recsSeed.value);
  if (!seedId) return;
  recsList.setAttribute("aria-busy", "true");

  let results;
  try {
    results = await getRecommendations(seedId);
  } catch {
    recsSection.hidden = true; // server off: hide quietly
    return;
  } finally {
    recsList.removeAttribute("aria-busy");
  }
  if (Number(recsSeed.value) !== seedId) return; // seed changed while loading

  const fresh = results.filter(r => !shows.some(s => s.tmdbId === r.id)).slice(0, 14);
  recsList.innerHTML = "";
  recsSection.hidden = false;
  if (fresh.length === 0) {
    recsList.appendChild(el("p", "empty", "No new recommendations for this one. Try another show."));
    return;
  }

  fresh.forEach((rec, i) => {
    const card = el("div", "rec");
    card.style.setProperty("--i", i);
    card.appendChild(posterNode(rec.poster_path, rec.name, "w342", "rec-poster"));
    card.appendChild(el("p", "rec-title", rec.name));
    card.appendChild(el("p", "rec-year", rec.first_air_date ? rec.first_air_date.slice(0, 4) : ""));
    const btn = makeButton("+ Watchlist", async () => {
      btn.disabled = true;
      const ok = await addFromResult(rec, "watchlist");
      btn.textContent = ok ? "Added" : "+ Watchlist";
      btn.disabled = ok;
    }, false, "btn-secondary btn-small");
    btn.setAttribute("aria-label", "Add " + rec.name + " to watchlist");
    card.appendChild(btn);
    recsList.appendChild(card);
  });
}

function setupRecs() {
  const seeds = recSeeds();
  if (seeds.length === 0) return;
  recsSeed.innerHTML = "";
  seeds.forEach(show => {
    const option = el("option", "", show.title);
    option.value = show.tmdbId;
    recsSeed.appendChild(option);
  });
  recsSeed.onchange = renderRecs;
  renderRecs();
}

// ---------- STATS ----------
const DEFAULT_RUNTIME = 45; // minutes, when TMDB has no runtime for a show

function streaks(dayKeys) {
  const days = new Set(dayKeys);
  const shift = (key, n) => {
    const [y, m, d] = key.split("-").map(Number);
    return dateKey(new Date(y, m - 1, d + n));
  };
  // Current streak: counts back from today, or from yesterday if nothing is marked today yet
  let cursor = dateKey(new Date());
  if (!days.has(cursor)) cursor = shift(cursor, -1);
  let current = 0;
  while (days.has(cursor)) {
    current++;
    cursor = shift(cursor, -1);
  }
  let longest = 0;
  days.forEach(key => {
    if (days.has(shift(key, -1))) return; // not the start of a run
    let run = 0;
    let k = key;
    while (days.has(k)) {
      run++;
      k = shift(k, 1);
    }
    longest = Math.max(longest, run);
  });
  return { current, longest };
}

function computeStats() {
  let episodes = 0;
  let minutes = 0;
  let estimated = false;
  const dayKeys = [];
  const perShow = [];

  shows.forEach(show => {
    const watched = show.watched || [];
    if (watched.length === 0) return;
    const m = metaFor(show);
    const runtime = m && m.runtime ? m.runtime : DEFAULT_RUNTIME;
    if (!(m && m.runtime)) estimated = true;
    episodes += watched.length;
    minutes += watched.length * runtime;
    watched.forEach(w => dayKeys.push(dateKey(w.date)));
    perShow.push({ title: show.title, count: watched.length });
  });

  const weekAgo = dateKey(new Date(Date.now() - 6 * DAY));
  return {
    episodes,
    hours: minutes / 60,
    estimated,
    finished: shows.filter(s => s.finished).length,
    watchingNow: shows.filter(s => s.status === "watching" && !s.finished).length,
    thisWeek: dayKeys.filter(k => k >= weekAgo).length,
    dayKeys,
    perShow: perShow.sort((a, b) => b.count - a.count),
    ...streaks(dayKeys)
  };
}

function tile(label, value, note, i) {
  const t = el("div", "tile");
  t.style.setProperty("--i", i);
  t.appendChild(el("p", "tile-label", label));
  t.appendChild(el("p", "tile-value", value));
  if (note) t.appendChild(el("p", "tile-note", note));
  return t;
}

function renderStats() {
  const st = computeStats();
  statsRoot.innerHTML = "";

  const tiles = el("div", "tiles");
  const hours = st.hours >= 10 ? Math.round(st.hours) : Math.round(st.hours * 10) / 10;
  tiles.append(
    tile("Episodes watched", st.episodes.toLocaleString("en-GB"), st.thisWeek + " in the last 7 days", 0),
    tile("Hours watched", "≈ " + hours.toLocaleString("en-GB"),
      st.estimated ? "Estimate. Uses " + DEFAULT_RUNTIME + " min where TMDB has no runtime" : "Estimate from TMDB runtimes", 1),
    tile("Shows finished", String(st.finished), st.watchingNow + " in progress", 2),
    tile("Current streak", st.current + (st.current === 1 ? " day" : " days"),
      "Longest: " + st.longest + (st.longest === 1 ? " day" : " days"), 3)
  );
  statsRoot.appendChild(tiles);

  // Episodes per day, last 30 days (one series, so no legend; hover shows the value)
  const section = el("section", "section");
  section.appendChild(el("h2", "section-title", "Last 30 days"));
  const chart = el("div", "chart");
  const bars = el("div", "bars");
  bars.setAttribute("role", "img");
  const counts = {};
  st.dayKeys.forEach(k => { counts[k] = (counts[k] || 0) + 1; });
  const days = [];
  for (let i = 29; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push({ key: dateKey(d), date: d, n: counts[dateKey(d)] || 0 });
  }
  const max = Math.max(1, ...days.map(d => d.n));
  const total30 = days.reduce((a, d) => a + d.n, 0);
  bars.setAttribute("aria-label", total30 + " episodes watched in the last 30 days");
  days.forEach((d, i) => {
    const bar = el("div", "bar" + (d.n === 0 ? " zero" : ""));
    bar.style.height = (d.n / max * 100) + "%";
    bar.style.setProperty("--i", i);
    bar.title = d.date.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" }) +
      ": " + d.n + " episode" + (d.n === 1 ? "" : "s");
    bars.appendChild(bar);
  });
  chart.appendChild(bars);
  const axis = el("div", "bars-axis");
  const fmt = d => d.toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  axis.append(el("span", "", fmt(days[0].date)), el("span", "", "Peak " + max + "/day"), el("span", "", "Today"));
  chart.appendChild(axis);
  section.appendChild(chart);
  statsRoot.appendChild(section);

  // Most watched shows
  if (st.perShow.length) {
    const top = el("section", "section");
    top.appendChild(el("h2", "section-title", "Most watched"));
    const list = el("ol", "top-shows chart");
    const most = st.perShow[0].count;
    st.perShow.slice(0, 8).forEach(x => {
      const li = el("li");
      li.appendChild(el("span", "", x.title));
      li.appendChild(el("span", "num", x.count + " ep"));
      const meter = el("div", "meter");
      const fill = el("span");
      fill.style.width = (x.count / most * 100) + "%";
      meter.appendChild(fill);
      li.appendChild(meter);
      list.appendChild(li);
    });
    top.appendChild(list);
    statsRoot.appendChild(top);
  } else {
    statsRoot.appendChild(el("p", "empty", "Mark some episodes watched and your stats will show up here."));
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

  lastMarked = { show, season: show.season, episode: show.episode };

  if (!show.watched) show.watched = [];
  show.watched.push({
    season: show.season,
    episode: show.episode,
    date: new Date().toISOString()
  });

  if (typeof onWatched === "function") onWatched(show);
  nextEpisode(index);
  if (show.finished) toast("You finished " + show.title + "!", undoMarkWatched);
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

// ---------- BACKUP ----------
// Shows live only in this browser, so the Stats page can save them to a file and load them back.
const STATUSES = ["watching", "watchlist", "paused"];
const isCount = n => Number.isInteger(n) && n >= 1;

// Turns one entry from a backup file into a valid show, or null if it can't be used
function cleanShow(raw) {
  if (!raw || typeof raw !== "object" || typeof raw.title !== "string" || !raw.title.trim()) return null;
  const show = {
    title: raw.title.trim(),
    season: isCount(raw.season) ? raw.season : 1,
    episode: isCount(raw.episode) ? raw.episode : 1,
    status: STATUSES.includes(raw.status) ? raw.status : "watching",
    finished: raw.finished === true,
    watched: (Array.isArray(raw.watched) ? raw.watched : [])
      .filter(w => w && isCount(w.season) && isCount(w.episode) &&
        typeof w.date === "string" && !Number.isNaN(Date.parse(w.date)))
      .map(w => ({ season: w.season, episode: w.episode, date: w.date }))
  };
  if (isCount(raw.tmdbId)) show.tmdbId = raw.tmdbId;
  if (typeof raw.poster === "string" && raw.poster.startsWith("/")) show.poster = raw.poster;
  if (isCount(raw.episodesPerSeason)) show.episodesPerSeason = raw.episodesPerSeason;
  if (Array.isArray(raw.seasonCounts)) {
    const counts = raw.seasonCounts
      .filter(s => s && isCount(s.season_number) && Number.isInteger(s.episode_count) && s.episode_count >= 0)
      .map(s => ({ season_number: s.season_number, episode_count: s.episode_count }));
    if (counts.length) show.seasonCounts = counts;
  }
  return show;
}

function makeBackup() {
  return JSON.stringify({ app: "recc", version: 1, savedAt: new Date().toISOString(), shows }, null, 2);
}

// Returns the shows in a backup file. Throws with a readable message if it isn't one.
function readBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file isn't a Recc backup.");
  }
  if (!data || data.app !== "recc" || !Array.isArray(data.shows)) {
    throw new Error("That file isn't a Recc backup.");
  }
  const list = data.shows.map(cleanShow);
  if (list.includes(null)) throw new Error("That backup is damaged, so nothing was changed.");
  return list;
}

// Swaps the whole list in place, because "shows" is shared by everything on the page
function replaceShows(list) {
  shows.splice(0, shows.length, ...fillStatus(list));
  lastMarked = null;
  spotlightShow = null;
}

function downloadBackup() {
  const url = URL.createObjectURL(new Blob([makeBackup()], { type: "application/json" }));
  const link = el("a");
  link.href = url;
  link.download = "recc-backup-" + dateKey(new Date()) + ".json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function restoreBackup(file) {
  let list;
  try {
    list = readBackup(await file.text());
  } catch (err) {
    toast(err.message);
    return;
  }
  const count = n => n + " show" + (n === 1 ? "" : "s");
  if (shows.length && !confirm(`Replace your ${count(shows.length)} with the ${count(list.length)} in this backup?`)) return;
  replaceShows(list);
  saveShows();
  refresh();
  toast("Restored " + count(list.length) + ".");
}

function setupBackup() {
  const fileInput = $("backup-file");
  $("backup-save").addEventListener("click", downloadBackup);
  $("backup-load").addEventListener("click", () => fileInput.click());
  fileInput.addEventListener("change", async () => {
    if (fileInput.files[0]) await restoreBackup(fileInput.files[0]);
    fileInput.value = ""; // so the same file can be picked again
  });
}

// ---------- SERVER ----------
// Fetch JSON from the API, with a clear message if it's not running
async function serverGet(path) {
  let res;
  try {
    res = await fetch(SERVER + path, { signal: AbortSignal.timeout(12000) });
  } catch {
    throw new Error(IS_LOCAL
      ? "Can't reach the server. In Terminal, run: node --env-file=.env server.js"
      : "Can't reach the server. Check your connection and try again.");
  }
  if (!res.ok) throw new Error("The server returned an error (" + res.status + "). Try again.");
  return res.json();
}

// ---------- SEARCH ----------
let searchTurn = 0; // only the newest search may fill the list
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
  if (status === "watching" && typeof tuneTo === "function") tuneTo(shows[shows.length - 1]);
  toast(result.name + (status === "watchlist" ? " is on your watchlist." : " is on the screen."));
  return true;
}

async function searchShows() {
  const query = searchInput.value.trim();
  const turn = ++searchTurn;
  if (query === "") {
    searchResults.innerHTML = "";
    return;
  }

  searchResults.innerHTML = "";
  for (let i = 0; i < 6; i++) searchResults.appendChild(el("div", "result bone"));
  searchResults.setAttribute("aria-busy", "true");
  let data;
  try {
    data = await serverGet(`/search?q=${encodeURIComponent(query)}`);
  } catch (err) {
    if (turn === searchTurn) showMessage(err.message);
    return;
  } finally {
    if (turn === searchTurn) searchResults.removeAttribute("aria-busy");
  }
  if (turn !== searchTurn) return;

  const tvResults = (data.results || []).filter(result => result.media_type === "tv");
  if (tvResults.length === 0) {
    showMessage("No TV shows found for \"" + query + "\".");
    return;
  }

  searchResults.innerHTML = "";
  const header = el("div", "results-head");
  header.appendChild(el("span", "", tvResults.length + " result" + (tvResults.length === 1 ? "" : "s")));
  header.appendChild(makeButton("Clear", () => {
    searchTurn++;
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
      const watchBtn = makeButton("+ Watching", () => {}, false, "btn-primary btn-small");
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
  // Details are good for 6 hours, so moving between pages doesn't ask for every show again
  const tracked = shows.filter(s => s.tmdbId && Date.now() - (meta[s.tmdbId]?.detailsAt || 0) > DAY / 4);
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

let searchTimer;
if (searchButton) {
  searchButton.addEventListener("click", searchShows);
  searchInput.addEventListener("keydown", e => {
    if (e.key === "Enter") {
      clearTimeout(searchTimer);
      searchShows();
    }
  });
  // Search once typing pauses
  searchInput.addEventListener("input", () => {
    clearTimeout(searchTimer);
    const n = searchInput.value.trim().length;
    if (n === 0 || n > 2) searchTimer = setTimeout(searchShows, n ? 450 : 0);
  });
}

if (input) {
  input.addEventListener("keydown", e => {
    if (e.key === "Enter") addButton.click();
  });
}

if (regionSelect) setupRegion();
if ($("backup-save")) setupBackup();

// Another tab changed the list: take its version, so this tab can't save an old copy over it
window.addEventListener("storage", e => {
  if (e.key !== "shows" && e.key !== null) return;
  replaceShows(loadJSON("shows", []));
  refresh();
});

// First visit: a few real shows to try the app out. room.js adds them.
const SAMPLES = [
  [{ id: 95396, name: "Severance" }, "watching"],
  [{ id: 136315, name: "The Bear" }, "watching"],
  [{ id: 95480, name: "Slow Horses" }, "watching"],
  [{ id: 126308, name: "Shōgun" }, "watchlist"],
  [{ id: 83867, name: "Andor" }, "watchlist"]
];

// ---------- START ----------
const savedTint = loadJSON("recc-tint", "");
if (/^(#[0-9a-f]{6}|rgb\([\d ]+\))$/.test(savedTint)) document.documentElement.style.setProperty("--tint", savedTint);
refresh();
// After the first paint, redraws (from background updates or actions) skip the entrance animation
setTimeout(() => document.body.classList.add("settled"), 1000);
refreshSeasonCounts();
if (watchingList) refreshProviders();
if (recsList) setupRecs();
if (typeof startRoom === "function") startRoom();

// ---------- OFFLINE (PWA) ----------
// Service workers need http(s); skipped when the page is opened as a file
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  });
}
