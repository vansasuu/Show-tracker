// GET /api/show/:id  -> TMDB TV details (seasons, next/last episode, runtime)
const { show, vercelHandler } = require("../_lib/tmdb");

module.exports = vercelHandler(query => show(query.id), 3600);
