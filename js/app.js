// Widok główny: pobiera popularne filmy i pokazuje je w siatce kart.

const gridElement = document.getElementById("siatka");
const messageElement = document.getElementById("komunikat");

// Pokazuje komunikat dla użytkownika (ładowanie, błąd, brak wyników)
function showMessage(text) {
  messageElement.textContent = text;
  messageElement.hidden = !text;
}

// Tworzy jedną kartę filmu. Używamy textContent, żeby dane z zewnątrz nie mogły wstrzyknąć kodu.
function createMovieCard(movie) {
  const card = document.createElement("article");
  card.className = "karta";

  const poster = document.createElement("div");
  poster.className = "karta-plakat";
  if (movie.poster_path) {
    const img = document.createElement("img");
    img.src = CONFIG.TMDB_IMG_URL + movie.poster_path;
    img.alt = `Plakat: ${movie.title}`;
    img.loading = "lazy"; // obrazki ładują się dopiero przy przewijaniu
    poster.appendChild(img);
  } else {
    poster.textContent = "Brak plakatu";
  }

  const title = document.createElement("h3");
  title.className = "karta-tytul";
  title.textContent = movie.title;

  card.append(poster, title);
  return card;
}

async function showPopularMovies() {
  showMessage("Ładowanie...");
  try {
    const movies = await fetchPopularMovies();
    gridElement.replaceChildren(...movies.map(createMovieCard));
    showMessage(movies.length ? "" : "Brak wyników.");
  } catch (error) {
    showMessage(error.message);
  }
}

showPopularMovies();
