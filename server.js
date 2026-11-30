const apikey = process.env.TMDB_API_KEY;

if (apikey) {
    console.log("Key loaded: true");
    }else {
    console.log("Key loaded: false");
    }