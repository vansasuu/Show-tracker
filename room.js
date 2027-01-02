// The room: a big screen for the show you're on, neighbouring channels beside it,
// and a wall with one window for every episode. Loaded before script.js, which
// calls renderRoom() on every refresh and startRoom() once at the end.
const calm = matchMedia("(prefers-reduced-motion: reduce)");
const sets = new Map(); // show (or demo channel) -> its TV on the page
let roomShows = [];     // what the channels are right now
let onAir = null;       // the one in front
let demo = null;        // well-known shows, for a first visit
let demoTimer;
let justWatched = null; // { show, season, episode }: this window lights up with a flash

// ---------- COLOUR ----------
const tints = new Map();
// The strongest colour in a picture, read from a tiny copy of it
function readTint(img) {
  const c = document.createElement("canvas");
  c.width = 32;
  c.height = 18;
  const ctx = c.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, 32, 18);
  const px = ctx.getImageData(0, 0, 32, 18).data;
  const bins = Array.from({ length: 12 }, () => [0, 0, 0, 0]);
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
    const hi = Math.max(r, g, b);
    const d = hi - Math.min(r, g, b);
    if (d < 18) continue;
    const hue = (hi === r ? (g - b) / d + 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6;
    const bin = bins[Math.floor(hue * 2) % 12];
    bin[0] += d;
    bin[1] += r * d;
    bin[2] += g * d;
    bin[3] += b * d;
  }
  const top = bins.sort((a, b) => b[0] - a[0])[0];
  return top[0] < 300 ? "#a9adb5" : `rgb(${top.slice(1).map(v => Math.round(v / top[0])).join(" ")})`;
}

// Light from the screen: its colour for the buttons, a blurred copy of it for the walls
function lightRoom(src, tint) {
  if (tint) {
    document.documentElement.style.setProperty("--tint", tint);
    localStorage.setItem("recc-tint", JSON.stringify(tint)); // Watched and Stats use the same light
  }
  const box = $("ambient");
  if (!src || box.dataset.src === src) return;
  box.dataset.src = src;
  for (const old of box.children) {
    old.classList.remove("on");
    setTimeout(() => old.remove(), 1200);
  }
  const img = el("img");
  img.alt = "";
  img.onload = () => requestAnimationFrame(() => {
    if (box.dataset.src === src) img.classList.add("on");
  });
  img.src = src;
  box.appendChild(img);
}

// ---------- SCREENS ----------
const artOf = show => show.backdrop || metaFor(show)?.backdrop || show.poster || null;

function makeSet(show) {
  const tv = el("button", "tv");
  tv.type = "button";
  const screen = el("span", "screen");
  const img = el("img", "picture");
  img.alt = "";
  img.crossOrigin = "anonymous"; // so its colour can be read
  img.onload = () => {
    if (!tints.has(img.src)) tints.set(img.src, readTint(img));
    if (onAir === show) lightRoom(IMG + "w300" + tv.dataset.art, tints.get(img.src));
  };
  const name = el("span", "off-air", show.title);
  const noise = el("canvas", "noise");
  noise.width = 192;
  noise.height = 108;
  screen.append(name, img, el("span", "shade"), noise, el("span", "glass"));
  const floor = el("span", "floor");
  const mirror = el("img");
  mirror.alt = "";
  floor.appendChild(mirror);
  tv.append(screen, floor);
  tv.addEventListener("click", () => {
    if (onAir !== show) tuneTo(show);
  });
  return tv;
}

// TV static, drawn for a moment while the channel changes
function snow(tv, ms = 380) {
  if (calm.matches) return;
  const canvas = tv.querySelector(".noise");
  const ctx = canvas.getContext("2d");
  const frame = ctx.createImageData(canvas.width, canvas.height);
  const px = new Uint32Array(frame.data.buffer);
  const until = performance.now() + ms;
  canvas.style.opacity = 1;
  (function draw(now) {
    const roll = Math.floor(now / 9) % canvas.height;
    for (let i = 0; i < px.length; i++) {
      const y = Math.floor(i / canvas.width);
      const v = Math.random() * (Math.abs(y - roll) < 9 ? 255 : 150);
      px[i] = (255 << 24) | (v << 16) | (v << 8) | v;
    }
    ctx.putImageData(frame, 0, 0);
    if (now < until) requestAnimationFrame(draw);
    else canvas.style.opacity = 0;
  })(performance.now());
}

function tuneTo(show) {
  onAir = show;
  if (!demo || shows.length) spotlightShow = show;
  const tv = sets.get(show);
  if (tv) snow(tv);
  refresh();
  if (window.scrollY > 200) window.scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" });
}

function surf(step) {
  if (roomShows.length < 2) return;
  const i = roomShows.indexOf(onAir);
  tuneTo(roomShows[(i + step + roomShows.length) % roomShows.length]);
}

function placeSets(stage) {
  for (const [show, tv] of sets) {
    if (!roomShows.includes(show)) {
      tv.remove();
      sets.delete(show);
    }
  }
  const at = roomShows.indexOf(onAir);
  const n = roomShows.length;
  roomShows.forEach((show, i) => {
    let tv = sets.get(show);
    if (!tv) {
      tv = makeSet(show);
      sets.set(show, tv);
      stage.appendChild(tv);
    }
    // The shorter way round, so the last channel sits beside the first
    let o = i - at;
    if (n > 2) {
      if (o > n / 2) o -= n;
      if (o < -n / 2) o += n;
    }
    const far = Math.abs(o) > 1;
    tv.style.setProperty("--o", o);
    tv.classList.toggle("live", o === 0);
    tv.classList.toggle("far", far);
    tv.tabIndex = o === 0 || far ? -1 : 0;
    tv.setAttribute("aria-label", o === 0 ? show.title + ", on the screen" : "Switch to " + show.title);
    const art = artOf(show);
    if (art && !far && tv.dataset.art !== art) {
      tv.dataset.art = art;
      tv.querySelector(".picture").src = IMG + "w1280" + art;
      tv.querySelector(".floor img").src = IMG + "w300" + art;
    }
  });
  const live = sets.get(onAir);
  if (live?.dataset.art) {
    lightRoom(IMG + "w300" + live.dataset.art, tints.get(live.querySelector(".picture").src));
  }
}

// ---------- THE WALL OF EPISODES ----------
function episodeWall(show, index) {
  const seasons = (show.seasonCounts || []).filter(s => s.episode_count > 0);
  if (!seasons.length) return null;
  const progress = progressOf(show);
  const wall = el("div", "windows");
  if (progress.total > 150) wall.classList.add("many");
  const line = el("p", "wall-count");
  line.append(el("b", "", String(progress.done)), " of " + progress.total + " episodes watched");
  wall.appendChild(line);

  const rows = el("div", "window-rows");
  seasons.forEach(s => {
    const row = el("div", "window-row");
    row.appendChild(el("span", "window-season", "Season " + s.season_number));
    const cells = el("div", "window-cells");
    for (let e = 1; e <= s.episode_count; e++) {
      const spot = cmpEpisode(s.season_number, e, show.season, show.episode);
      const now = spot === 0 && !show.finished;
      const seen = spot < 0 || show.finished;
      const cell = el("button", "window" + (now ? " now" : seen ? " lit" : ""));
      cell.type = "button";
      cell.tabIndex = now || (show.finished && spot === 0) ? 0 : -1;
      cell.title = "S" + s.season_number + " E" + e;
      cell.setAttribute("aria-label", "Season " + s.season_number + ", episode " + e +
        (now ? ", you are here" : seen ? ", watched" : ""));
      if (justWatched && justWatched.show === show &&
        justWatched.season === s.season_number && justWatched.episode === e) cell.classList.add("flash");
      cell.addEventListener("click", () => jumpTo(show, s.season_number, e));
      cells.appendChild(cell);
    }
    row.appendChild(cells);
    rows.appendChild(row);
  });
  rows.addEventListener("keydown", event => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    event.stopPropagation();
    const all = [...rows.querySelectorAll(".window")];
    all[all.indexOf(document.activeElement) + step]?.focus();
  });
  wall.appendChild(rows);
  return wall;
}

function jumpTo(show, season, episode) {
  const before = { season: show.season, episode: show.episode, finished: show.finished };
  if (!show.finished && before.season === season && before.episode === episode) return;
  setProgress(shows.indexOf(show), season, episode);
  toast(show.title + ": you're on S" + season + " E" + episode + ".", () => {
    Object.assign(show, before);
    saveShows();
    refresh();
  });
}

function onWatched(show) {
  justWatched = { show, season: show.season, episode: show.episode };
  setTimeout(() => { justWatched = null; }, 900);
}

// ---------- THE ROOM ----------
function renderRoom(watching, top) {
  const room = $("room");
  const fresh = shows.length === 0;
  document.body.classList.toggle("is-new-user", fresh);
  roomShows = fresh ? demo || [] : watching.map(e => e.show);
  if (!fresh) {
    clearInterval(demoTimer);
    onAir = top ? top.show : null;
  } else if (!roomShows.includes(onAir)) {
    onAir = roomShows[0] || null;
  }

  let stage = room.querySelector(".stage");
  if (!stage) {
    stage = el("div", "stage");
    room.append(stage, el("div", "below"));
    watchPointer(stage);
  }
  const below = room.querySelector(".below");
  const had = below.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  stage.querySelectorAll(fresh ? ".osd, .caption:not(.intro)" : ".osd, .caption").forEach(n => n.remove());
  below.innerHTML = "";
  stage.hidden = !onAir;
  placeSets(stage);

  if (fresh) {
    stage.hidden = false;
    if (stage.querySelector(".intro")) return; // it stays put while the channels change
    const intro = el("div", "caption intro");
    intro.appendChild(el("h1", "", "Never lose your place."));
    intro.appendChild(el("p", "", "Every show you're watching, the exact episode you're on, and where to stream it."));
    const row = el("div", "actions");
    row.append(
      makeButton("Find your first show", openFinder, false, "btn-primary"),
      makeButton("Show me a full one", event => fillSamples(event.currentTarget))
    );
    intro.appendChild(row);
    stage.appendChild(intro);
    return;
  }
  if (!onAir) {
    below.appendChild(el("p", "nothing", "Nothing on right now. Start something from your watchlist, or find a new show."));
    return;
  }

  const { show, index } = top;
  const osd = el("div", "osd", "CH " + String(roomShows.indexOf(show) + 1).padStart(2, "0"));
  const caption = el("div", "caption");
  const title = el("h1", "", show.title);
  if (show.title.length > 18) title.className = show.title.length > 32 ? "longest" : "long";
  caption.append(title, el("p", "", "Season " + show.season + ", episode " + show.episode));
  stage.append(osd, caption);

  const actions = el("div", "actions main-actions");
  const key = (button, name) => {
    button.dataset.key = name;
    return button;
  };
  if (roomShows.length > 1) actions.appendChild(key(arrow("Previous channel", "M15 5l-7 7 7 7", () => surf(-1)), "prev"));
  actions.appendChild(key(makeButton(`Watched S${show.season} E${show.episode}`, () => markWatched(shows.indexOf(show)), false, "btn-primary btn-big"), "watched"));
  if (roomShows.length > 1) actions.appendChild(key(arrow("Next channel", "M9 5l7 7-7 7", () => surf(1)), "next"));
  below.appendChild(actions);

  const more = el("div", "more");
  const badges = el("div", "badges");
  more.appendChild(badges);
  decorateCard(show, badges, more);
  if (lastMarked && lastMarked.show === show) more.appendChild(key(makeButton("Undo", undoMarkWatched, false, "btn-small"), "undo"));
  more.appendChild(makeButton("Pause", () => setStatus(index, "paused"), false, "btn-small"));
  more.appendChild(editBlock(show, index));
  below.appendChild(more);

  const wall = episodeWall(show, index);
  if (wall) below.appendChild(wall);
  if (had) below.querySelector(`[data-key="${had}"]`)?.focus({ preventScroll: true });
}

function arrow(label, path, onClick) {
  const button = makeButton("", onClick, false, "btn-arrow");
  button.setAttribute("aria-label", label);
  button.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>`;
  return button;
}

async function fillSamples(button) {
  button.disabled = true;
  clearInterval(demoTimer);
  for (const [show, status] of SAMPLES) {
    if (!await addFromResult(show, status)) break; // the toast says what went wrong
  }
  // Part-way through, so the wall of episodes has lights on
  const spots = { 95396: [2, 4], 136315: [2, 6], 95480: [3, 2] };
  shows.forEach(s => {
    const spot = spots[s.tmdbId];
    if (!spot || s.season !== 1 || s.episode !== 1) return;
    [s.season, s.episode] = spot;
    // The last few episodes, one every other evening, so Watched and Stats have something to show
    s.watched = [];
    for (let e = 1; e < spot[1]; e++) {
      s.watched.push({ season: spot[0], episode: e, date: new Date(Date.now() - (spot[1] - e) * 2 * DAY).toISOString() });
    }
  });
  saveShows();
  if (shows.length) tuneTo(shows[0]);
  refreshProviders();
  setupRecs();
}

// ---------- POINTER, SWIPE, KEYS ----------
function watchPointer(stage) {
  let from = null;
  stage.addEventListener("pointerdown", e => { from = e.clientX; });
  stage.addEventListener("pointerup", e => {
    if (from !== null && Math.abs(e.clientX - from) > 60) surf(e.clientX < from ? 1 : -1);
    from = null;
  });
  let frame;
  addEventListener("pointermove", e => {
    if (e.pointerType !== "mouse" || calm.matches || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      stage.style.setProperty("--mx", (e.clientX / innerWidth * 2 - 1).toFixed(3));
      stage.style.setProperty("--my", (e.clientY / innerHeight * 2 - 1).toFixed(3));
    });
  });
}

function openFinder() {
  const finder = $("finder");
  if (!finder.open) finder.showModal();
  searchInput.focus();
  searchInput.select();
}

function startRoom() {
  if (!$("room")) return;
  const finder = $("finder");
  $("open-finder").addEventListener("click", openFinder);
  $("close-finder").addEventListener("click", () => finder.close());
  finder.addEventListener("close", () => document.body.appendChild($("toast")));
  addEventListener("keydown", e => {
    if (e.metaKey || e.ctrlKey || e.altKey || finder.open || e.target.matches("input, select, textarea")) return;
    if (e.key === "/") {
      e.preventDefault();
      openFinder();
    } else if (e.key === "ArrowRight") surf(1);
    else if (e.key === "ArrowLeft") surf(-1);
  });

  if (shows.length) return;
  fetch("wall.json").then(r => r.json()).then(list => {
    demo = list;
    if (shows.length) return;
    refresh();
    if (calm.matches) return;
    demoTimer = setInterval(() => {
      if (!document.hidden && !finder.open && shows.length === 0) surf(1);
    }, 4200);
  }).catch(() => {}); // no demo channels, the intro still works
}
