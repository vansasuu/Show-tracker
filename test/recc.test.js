// Run: npm test
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "script.js"), "utf8");

// Loads script.js on a page with none of its elements, like a blank page would.
// run("code") evaluates inside the page, so tests can reach its functions and data.
function loadPage(saved = {}) {
  const store = new Map(Object.entries(saved).map(([k, v]) => [k, JSON.stringify(v)]));
  const listeners = {};
  const context = vm.createContext({
    localStorage: {
      getItem: k => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v))
    },
    location: { protocol: "https:", hostname: "recc.test" },
    document: { getElementById: () => null, body: { classList: { add() {}, toggle() {} } } },
    window: { addEventListener: (type, fn) => { listeners[type] = fn; } },
    navigator: {},
    fetch: () => Promise.reject(new Error("offline")),
    AbortSignal,
    alert() {},
    setTimeout() {},
    clearTimeout() {}
  });
  vm.runInContext(source, context);
  const run = code => vm.runInContext(code, context);
  const json = code => JSON.parse(run(`JSON.stringify(${code})`));
  return { run, json, store, listeners };
}

const show = extra => ({
  title: "Test", tmdbId: 1, season: 1, episode: 1, status: "watching",
  seasonCounts: [{ season_number: 1, episode_count: 2 }, { season_number: 2, episode_count: 1 }],
  ...extra
});

test("mark watched moves through seasons and then finishes", () => {
  const { run, json } = loadPage({ shows: [show()] });
  run("markWatched(0)");
  assert.deepEqual(json("[shows[0].season, shows[0].episode]"), [1, 2]);
  run("markWatched(0)");
  assert.deepEqual(json("[shows[0].season, shows[0].episode]"), [2, 1]);
  run("markWatched(0)");
  assert.equal(run("shows[0].finished"), true);
  assert.equal(run("shows[0].watched.length"), 3);
});

test("undo puts back the episode and the history", () => {
  const { run, json } = loadPage({ shows: [show({ season: 2 })] });
  run("markWatched(0); undoMarkWatched()");
  assert.deepEqual(json("[shows[0].season, shows[0].episode, shows[0].finished, shows[0].watched.length]"), [2, 1, false, 0]);
});

test("set progress rejects episodes that don't exist", () => {
  const { run, json } = loadPage({ shows: [show()] });
  run("setProgress(0, 1, 3); setProgress(0, 9, 1)");
  assert.deepEqual(json("[shows[0].season, shows[0].episode]"), [1, 1]);
});

test("a new season on TMDB reopens a finished show", () => {
  const { run, json } = loadPage({ shows: [show({ season: 2, finished: true })] });
  run(`applySeasonCounts(shows[0], { seasons: [
    { season_number: 1, episode_count: 2 }, { season_number: 2, episode_count: 1 }, { season_number: 3, episode_count: 5 }] })`);
  assert.deepEqual(json("[shows[0].season, shows[0].episode, shows[0].finished]"), [3, 1, false]);
});

test("streaks count days in a row", () => {
  const { run, json } = loadPage();
  run(`const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return dateKey(d); };`);
  assert.deepEqual(json("streaks([day(1), day(2), day(10), day(11), day(12)])"), { current: 2, longest: 3 });
});

test("a backup restores the same shows", () => {
  const original = show({ poster: "/a.jpg", finished: false, watched: [{ season: 1, episode: 1, date: "2026-12-01T10:00:00.000Z" }] });
  const from = loadPage({ shows: [original] });
  const to = loadPage();
  to.run(`replaceShows(readBackup(${JSON.stringify(from.run("makeBackup()"))}))`);
  assert.deepEqual(to.json("shows"), [original]);
});

test("a bad backup is refused", () => {
  const { run } = loadPage();
  const read = text => () => run(`readBackup(${JSON.stringify(text)})`);
  assert.throws(read("not json"), /isn't a Recc backup/);
  assert.throws(read('{"shows":[]}'), /isn't a Recc backup/);
  assert.throws(read('{"app":"recc","shows":[{"season":2}]}'), /damaged/);
});

test("a backup entry with odd values is cleaned", () => {
  const { json } = loadPage();
  assert.deepEqual(
    json(`cleanShow({ title: " X ", season: -1, episode: "3", status: "nope", poster: "https://evil.test/x.png",
      watched: [{ season: 1, episode: 1, date: "never" }, null] })`),
    { title: "X", season: 1, episode: 1, status: "watching", finished: false, watched: [] }
  );
});

test("a change in another tab replaces this tab's copy", () => {
  const { run, store, listeners } = loadPage({ shows: [show()] });
  store.set("shows", JSON.stringify([show({ episode: 2 }), show({ title: "New", tmdbId: 2 })]));
  listeners.storage({ key: "shows" });
  assert.equal(run("shows.length"), 2);
  assert.equal(run("shows[0].episode"), 2);
});

test("an unknown saved region falls back to the UK", () => {
  assert.equal(loadPage({ "recc-region": "XX" }).run("region"), "GB");
  assert.equal(loadPage({ "recc-region": "IN" }).run("regionName(region)"), "India");
});

test("show details are not asked for again within 6 hours", async () => {
  const page = loadPage({
    shows: [show(), show({ tmdbId: 2 })],
    "recc-meta": { 1: { detailsAt: Date.now() }, 2: { detailsAt: Date.now() - 7 * 60 * 60 * 1000 } }
  });
  page.run("var paths = []; fetch = url => { paths.push(url); return Promise.reject(new Error()); };");
  await page.run("refreshSeasonCounts()");
  assert.deepEqual(page.json("paths"), ["/api/show/2"]);
});

test("search asks TMDB for TV only and labels the results", async t => {
  process.env.TMDB_API_KEY = "test";
  let asked;
  t.mock.method(globalThis, "fetch", async url => {
    asked = new URL(url);
    return { ok: true, json: async () => ({ results: [{ id: 1, name: "Dark" }] }) };
  });
  const { search } = require("../api/_lib/tmdb");
  const { status, body } = await search(" dark ");
  assert.equal(status, 200);
  assert.equal(asked.pathname, "/3/search/tv");
  assert.equal(asked.searchParams.get("query"), "dark");
  assert.deepEqual(body.results, [{ id: 1, name: "Dark", media_type: "tv" }]);
});
