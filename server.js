const http = require("http");

const apiKey = process.env.TMDB_API_KEY;

async function searchTMDB(query) {
  const params = new URLSearchParams({ query, include_adult: "false" });
  const headers = {};

  if (apiKey.startsWith("eyJ")) {
    // Long token: send it in a header
    headers.Authorization = `Bearer ${apiKey}`;
  } else {
    // Short key: send it in the address
    params.set("api_key", apiKey);
  }

  const res = await fetch(`https://api.themoviedb.org/3/search/multi?${params}`, { headers });
  if (!res.ok) {
    throw new Error(`TMDB returned status ${res.status}`);
  }
  return res.json();
}

const server = http.createServer(async (req, res) => {
  // Let the page (on another port) read these answers
  res.setHeader("Access-Control-Allow-Origin", "*");

  const url = new URL(req.url, "http://localhost:4000");

  if (url.pathname === "/search") {
    const query = url.searchParams.get("q") || "";
    if (query.trim() === "") {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Missing search text" }));
      return;
    }

    try {
      const data = await searchTMDB(query.trim());
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(data));
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  res.writeHead(404);
  res.end("Not found");
});

if (!apiKey) {
  console.log("No TMDB_API_KEY found. Check your .env file.");
} else {
  server.listen(4000, () => {
    console.log("Server running at http://localhost:4000");
  });
}