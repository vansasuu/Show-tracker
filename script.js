console.log(localStorage.getItem("lastEpisode"));
// Check if there are saved shows in localStorage
const saved = localStorage.getItem("shows");
const shows = saved
? JSON.parse(saved) : [
// Display the last episode watched
  { title: "Stranger Things", season: 4, episode: 7 },
  { title: "Attack on Titan", season: 2, episode: 3 }
];

console.log("Loaded shows:", shows.length);

shows.forEach(show => console.log(show.title));
// Display the shows in the HTML    
const list = document.getElementById("show-list");

shows.forEach(show => {
  const item = document.createElement("p");
  item.textContent = show.title + " (S" + show.season + "E" + show.episode + ")";
  list.appendChild(item);
});
// this is for testing purposes
const input = document.getElementById("show-input");
const addButton = document.getElementById("add-button");

addButton.addEventListener("click", () => {
  const title = input.value.trim();
  if (title === "") {
    console.log("Please enter a show name.");
    return;
  }
  shows.push({ title: title, season: 1, episode: 1 });
  saveShows();
  input.value = "";
    render();
});
// Function to render the shows list 
function render() {

   list.innerHTML = "";
    shows.forEach((show, index) => {
    const item = document.createElement("p");
    
    item.className = "show-card";

    item.textContent = show.title + " (S" + show.season + "E" + show.episode + ")";

    const nextButton = document.createElement("button");
    nextButton.textContent = "Next Episode";
    nextButton.addEventListener("click", () => nextEpisode(index));

    const removeButton = document.createElement("button");
    removeButton.textContent = "Remove Show";
    removeButton.addEventListener("click", () => removeShow(index));

    item.appendChild(removeButton);
    item.appendChild(nextButton);
    list.appendChild(item);
  });
}

render();

function saveShows() {
    console.log("saveShow ran");
  localStorage.setItem("shows", JSON.stringify(shows));

 
}   

function nextEpisode(index) { // next episode function
    const show = shows[index];
    const total = episodesInSeason(show);
    if (show.episode < total) { // Assuming each season has 10 episodes
        show.episode++;
    } else {
        show.episode = 1;
        show.season++;
    }
    saveShows();
    render();
}
// to remove the show fuction 
function removeShow(index) {
    shows.splice(index, 1);
    saveShows();
    render();
}
function episodesInSeason(show) {
    return show.episodesPerSeason ?? 10; // Default to 10 episodes if not specified
}