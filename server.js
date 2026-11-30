const http = require("http");

const apiKey = process.env.TMDB_API_KEY;

async function tmdbGet(path, params = new URLSearchParams()) {
  const headers = {};
  if (apiKey.startsWith("eyJ")) {
    headers.Authorization = `Bearer ${apiKey}`;
  } else {
    params.set("api_key", apiKey);
  }

  const res = await fetch(`https://api.themoviedb.org/3${path}?${params}`, { headers });
  if (!res.ok) {
    throw new Error(`TMDB returned status ${res.status}`);
  }
  return res.json();
}

const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  const url = new URL(req.url, "http://localhost:4000");

  try {
    // /search?q=...
    if (url.pathname === "/search") {
      const query = (url.searchParams.get("q") || "").trim();
      if (query === "") {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Missing search text" }));
        return;
      }
      const data = await tmdbGet("/search/multi", new URLSearchParams({ query, include_adult: "false" }));
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
      return;
    }

    // /show/95396 -> details for one TV show, including seasons
    const showMatch = url.pathname.match(/^\/show\/(\d+)$/);
    if (showMatch) {
      const data = await tmdbGet(`/tv/${showMatch[1]}`);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
      return;
    }

    res.writeHead(404);
    res.end("Not found");
  } catch (err) {
    res.writeHead(500, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: err.message }));
  }
});

if (!apiKey) {
  console.log("No TMDB_API_KEY found. Check your .env file.");
} else {
  server.listen(4000, () => {
    console.log("Server running at http://localhost:4000");
  });
}