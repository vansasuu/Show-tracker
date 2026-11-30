const http = require("http");

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost:4000");

  if (url.pathname === "/search") {
    const query = url.searchParams.get("q") || "";
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ youSearched: query }));
    return;
  }

  res.writeHead(404);
  res.end("Not found");
});

server.listen(4000, () => {
  console.log("Server running at http://localhost:4000");
});