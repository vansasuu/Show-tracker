// GET /api/search?q=...  -> TMDB TV search results
const { search, vercelHandler } = require("./_lib/tmdb");

module.exports = vercelHandler(query => search(query.q), 600);
