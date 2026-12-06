// Widok główny: popularne filmy, wyniki wyszukiwania i zakładka z historią obejrzanych.

const gridElement = document.getElementById("siatka");
const messageElement = document.getElementById("komunikat");
const headingElement = document.getElementById("naglowek-listy");
const searchForm = document.getElementById("formularz-szukania");
const searchInput = document.getElementById("pole-szukania");
const typeFilter = document.getElementById("filtr-rodzaj");
const sortSelect = document.getElementById("sortowanie");
const filtersElement = document.getElementById("pasek-filtrow");
const searchTab = document.getElementById("zakladka-szukaj");
const watchedTab = document.getElementById("zakladka-obejrzane");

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

// Nagłówek widoku wyszukiwania, żeby wrócić do niego po zakładce Obejrzane
let searchHeading = "Popularne";

// Aktywna zakładka: "search" albo "watched"
let activeTab = "search";

// Funkcje porównujące dla każdego sposobu sortowania (od największej wartości)
const SORTERS = {
  popularity: (a, b) => b.popularity - a.popularity,
  rating: (a, b) => b.rating - a.rating,
  // daty mają zapis RRRR-MM-DD, więc porównanie tekstu działa jak porównanie dat; puste idą na koniec
  date: (a, b) => b.date.localeCompare(a.date),
};

// Wybiera pozycje według rodzaju i układa je według sortowania, potem pokazuje w siatce
function renderList() {
  // spóźniona odpowiedź z TMDb nie może nadpisać zakładki Obejrzane
  if (activeTab !== "search") {
    return;
  }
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
  searchHeading = heading;
  headingElement.textContent = heading;
  showMessage("Ładowanie...");
  try {
    currentItems = await loadMovies();
    renderList();
  } catch (error) {
    currentItems = [];
    if (activeTab === "search") {
      gridElement.replaceChildren();
      showMessage(error.message);
    }
  }
}

// Przełącza zakładkę: podświetla ją i pokazuje albo chowa wyszukiwarkę z filtrami
function setActiveTab(tab) {
  activeTab = tab;
  searchTab.classList.toggle("aktywna", tab === "search");
  watchedTab.classList.toggle("aktywna", tab === "watched");
  searchForm.hidden = tab !== "search";
  filtersElement.hidden = tab !== "search";
}

// Zakładka Szukaj: wraca do ostatniej listy (popularne albo wyniki wyszukiwania)
function showSearchTab() {
  setActiveTab("search");
  headingElement.textContent = searchHeading;
  renderList();
}

// Zakładka Obejrzane: historia zalogowanego użytkownika, od ostatnio obejrzanych
async function showWatchedTab() {
  setActiveTab("watched");
  headingElement.textContent = "Obejrzane";
  gridElement.replaceChildren();

  if (!window.mfWatched) {
    showMessage("Historia jest niedostępna. Odśwież stronę.");
    return;
  }
  showMessage("Ładowanie...");
  try {
    const items = await window.mfWatched.listWatched();
    if (activeTab !== "watched") {
      return; // w międzyczasie przeszliśmy do innej zakładki
    }
    gridElement.replaceChildren(...items.map(createMovieCard));
    showMessage(items.length ? "" : "Nie masz jeszcze obejrzanych pozycji.");
  } catch (error) {
    showMessage("Nie udało się wczytać historii. Spróbuj ponownie.");
  }
}

searchTab.addEventListener("click", (event) => {
  event.preventDefault(); // to linki z href="#", więc bez tego strona skoczyłaby na górę
  showSearchTab();
});
watchedTab.addEventListener("click", (event) => {
  event.preventDefault();
  showWatchedTab();
});

// Po zamknięciu szczegółów odświeżamy historię, bo pozycję można było dodać albo cofnąć
window.addEventListener("mf-szczegoly-zamkniete", () => {
  if (activeTab === "watched") {
    showWatchedTab();
  }
});

// Po zalogowaniu lub wylogowaniu wracamy do wyszukiwania, żeby nie zostały dane poprzedniej osoby
window.addEventListener("mf-konto-zmienione", () => {
  if (activeTab !== "search") {
    showSearchTab();
  }
});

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
