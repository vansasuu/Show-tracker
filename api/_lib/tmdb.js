// Shared TMDB helpers, used by server.js (local dev) and the Vercel functions in api/.
// The key only ever lives on the server side (process.env.TMDB_API_KEY).

async function tmdbGet(path, params = new URLSearchParams()) {
  const apiKey = process.env.TMDB_API_KEY;
  if (!apiKey) throw new Error("TMDB_API_KEY is not set");

  const headers = {};
  if (apiKey.startsWith("eyJ")) {
    headers.Authorization = `Bearer ${apiKey}`;
  } else {
    params.set("api_key", apiKey);
  }

  const res = await fetch(`https://api.themoviedb.org/3${path}?${params}`, { headers, signal: AbortSignal.timeout(8000) });
  if (!res.ok) {
    const err = new Error(`TMDB returned status ${res.status}`);
    err.status = res.status === 404 ? 404 : 502;
    throw err;
  }
  return res.json();
}

// Each route returns { status, body }. Same logic for local and Vercel.
async function search(query) {
  query = (query || "").trim();
  if (query === "") return { status: 400, body: { error: "Missing search text" } };
  // TV only: multi-search fills the page with films and people, which pushed shows out.
  // media_type is kept because the page (and older cached copies of it) filters on it.
  const data = await tmdbGet("/search/tv", new URLSearchParams({ query, include_adult: "false" }));
  const results = (data.results || []).map(r => ({ ...r, media_type: "tv" }));
  return { status: 200, body: { ...data, results } };
}

function badId(id) {
  return !/^\d+$/.test(String(id || ""));
}

async function show(id) {
  if (badId(id)) return { status: 400, body: { error: "Invalid show id" } };
  return { status: 200, body: await tmdbGet(`/tv/${id}`) };
}

// Where to watch, for one region (default GB). Returns
// { region, link, flatrate: [], free: [], ads: [], rent: [], buy: [] }
async function providers(id, region = "GB") {
  if (badId(id)) return { status: 400, body: { error: "Invalid show id" } };
  region = /^[A-Z]{2}$/.test(String(region).toUpperCase()) ? String(region).toUpperCase() : "GB";
  const data = await tmdbGet(`/tv/${id}/watch/providers`);
  const r = (data.results && data.results[region]) || {};
  const pick = list => (list || []).map(p => ({
    provider_id: p.provider_id,
    provider_name: p.provider_name,
    logo_path: p.logo_path
  }));
  return {
    status: 200,
    body: {
      region,
      link: r.link || null,
      flatrate: pick(r.flatrate),
      free: pick(r.free),
      ads: pick(r.ads),
      rent: pick(r.rent),
      buy: pick(r.buy)
    }
  };
}

async function recommendations(id) {
  if (badId(id)) return { status: 400, body: { error: "Invalid show id" } };
  return { status: 200, body: await tmdbGet(`/tv/${id}/recommendations`) };
}

// Wraps a route for a Vercel Node function: (req, res) => void
function vercelHandler(run, cacheSeconds = 3600) {
  return async (req, res) => {
    const url = new URL(req.url || "/", "http://localhost");
    const query = req.query || Object.fromEntries(url.searchParams);
    let status, body;
    try {
      ({ status, body } = await run(query, url));
    } catch (err) {
      status = err.status || 500;
      body = { error: err.message };
    }
    res.statusCode = status;
    res.setHeader("Content-Type", "application/json");
    if (status === 200) {
      res.setHeader("Cache-Control", `public, s-maxage=${cacheSeconds}, stale-while-revalidate=86400`);
    }
    res.end(JSON.stringify(body));
  };
}

module.exports = { tmdbGet, search, show, providers, recommendations, vercelHandler };
