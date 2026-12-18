// GET /api/recommendations/:id  -> TMDB recommendations for a TV show
const { recommendations, vercelHandler } = require("../_lib/tmdb");

module.exports = vercelHandler(query => recommendations(query.id), 21600);
