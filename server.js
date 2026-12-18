// Local development server on port 4000.
// Run: node --env-file=.env server.js
// On Vercel the same routes live in api/ and are served under /api.
const http = require("http");
const routes = require("./api/_lib/tmdb");

const routeTable = [
  [/^\/search$/, (m, url) => routes.search(url.searchParams.get("q"))],
  [/^\/show\/(\d+)$/, m => routes.show(m[1])],
  [/^\/providers\/(\d+)$/, (m, url) => routes.providers(m[1], url.searchParams.get("region") || "GB")],
  [/^\/recommendations\/(\d+)$/, m => routes.recommendations(m[1])]
];

const server = http.createServer(async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  const url = new URL(req.url, "http://localhost:4000");

  for (const [pattern, run] of routeTable) {
    const match = url.pathname.match(pattern);
    if (!match) continue;
    try {
      const { status, body } = await run(match, url);
      res.writeHead(status, { "Content-Type": "application/json" });
      res.end(JSON.stringify(body));
    } catch (err) {
      res.writeHead(err.status || 500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: err.message }));
    }
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Not found" }));
});

if (!process.env.TMDB_API_KEY) {
  console.log("No TMDB_API_KEY found. Check your .env file.");
} else {
  server.listen(4000, () => {
    console.log("Server running at http://localhost:4000");
  });
}
