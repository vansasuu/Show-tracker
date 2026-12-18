// GET /api/search?q=...  -> TMDB multi-search results
const { search, vercelHandler } = require("./_lib/tmdb");

module.exports = vercelHandler(query => search(query.q), 600);
