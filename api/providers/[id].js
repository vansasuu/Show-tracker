// GET /api/providers/:id?region=GB  -> where to watch (data by JustWatch via TMDB)
const { providers, vercelHandler } = require("../_lib/tmdb");

module.exports = vercelHandler(query => providers(query.id, query.region || "GB"), 21600);
