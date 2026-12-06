// Widok główny: pokazuje popularne filmy albo wyniki wyszukiwania w siatce kart.

const gridElement = document.getElementById("siatka");
const messageElement = document.getElementById("komunikat");
const headingElement = document.getElementById("naglowek-listy");
const searchForm = document.getElementById("formularz-szukania");
const searchInput = document.getElementById("pole-szukania");
const typeFilter = document.getElementById("filtr-rodzaj");
const sortSelect = document.getElementById("sortowanie");

// Pokazuje komunikat dla użytkownika (ładowanie, błąd, brak wyników)
function showMessage(text) {
  messageElement.textContent = text;
  messageElement.hidden = !text;
}

// Tworzy jedną kartę filmu. Karta jest przyciskiem, więc da się ją dotknąć palcem i obsłużyć z klawiatury.
// Używamy textContent, żeby dane z zewnątrz nie mogły wstrzyknąć kodu.
function createMovieCard(movie) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "karta";
  card.addEventListener("click", () => openDetails(movie.id, movie.mediaType));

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

  const title = document.createElement("div");
  title.className = "karta-tytul";
  title.textContent = movie.title;

  card.append(poster, title);
  return card;
}

// Pozycje z ostatniego pobrania. Trzymamy je, żeby filtrowanie i sortowanie
// nie wymagały ponownego zapytania do TMDb.
let currentItems = [];

// Funkcje porównujące dla każdego sposobu sortowania (od największej wartości)
const SORTERS = {
  popularity: (a, b) => b.popularity - a.popularity,
  rating: (a, b) => b.rating - a.rating,
  // daty mają zapis RRRR-MM-DD, więc porównanie tekstu działa jak porównanie dat; puste idą na koniec
  date: (a, b) => b.date.localeCompare(a.date),
};

// Wybiera pozycje według rodzaju i układa je według sortowania, potem pokazuje w siatce
function renderList() {
  const type = typeFilter.value;
  const visible = currentItems
    .filter((item) => type === "all" || item.mediaType === type)
    .sort(SORTERS[sortSelect.value] || SORTERS.popularity);

  gridElement.replaceChildren(...visible.map(createMovieCard));
  showMessage(visible.length ? "" : "Nie znaleziono żadnych wyników.");
}

// Pokazuje listę filmów w siatce pod podanym nagłówkiem.
// loadMovies to funkcja, która pobiera filmy (popularne albo z wyszukiwania).
async function showMovies(heading, loadMovies) {
  headingElement.textContent = heading;
  showMessage("Ładowanie...");
  try {
    currentItems = await loadMovies();
    renderList();
  } catch (error) {
    currentItems = [];
    gridElement.replaceChildren();
    showMessage(error.message);
  }
}

typeFilter.addEventListener("change", renderList);
sortSelect.addEventListener("change", renderList);

// Obsługa formularza wyszukiwania
searchForm.addEventListener("submit", (event) => {
  event.preventDefault(); // bez tego strona przeładowałaby się po wysłaniu
  // przycinamy spacje i ograniczamy długość wpisanego tekstu
  const title = searchInput.value.trim().slice(0, 100);

  if (!title) {
    showMovies("Popularne", fetchPopularMovies);
    return;
  }
  showMovies(`Wyniki dla: ${title}`, () => searchTitles(title));
});

showMovies("Popularne", fetchPopularMovies);
