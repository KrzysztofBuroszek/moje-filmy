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
const listsTab = document.getElementById("zakladka-listy");
const recentElement = document.getElementById("ostatnie-wyszukiwania");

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

  // plakietka z własną oceną, jeśli pozycja została oceniona
  const myRating = myRatings[`${movie.mediaType}_${movie.id}`];
  if (myRating) {
    const badge = document.createElement("span");
    badge.className = "karta-ocena";
    badge.textContent = `★ ${myRating}`;
    poster.appendChild(badge);
  }

  card.append(poster, title);
  return card;
}

// Własne oceny chęci obejrzenia zalogowanego użytkownika: {"movie_123": 4, ...}.
// Służą do plakietki na kartach i do sortowania "Moja chęć obejrzenia".
let myRatings = {};

// Pozycje z ostatniego pobrania. Trzymamy je, żeby filtrowanie i sortowanie
// nie wymagały ponownego zapytania do TMDb.
let currentItems = [];

// Nagłówek widoku wyszukiwania, żeby wrócić do niego po zakładce Obejrzane
let searchHeading = "Popularne";

// Aktywna zakładka: "search", "watched" albo "lists"
let activeTab = "search";

// Funkcje porównujące dla każdego sposobu sortowania (od największej wartości)
const SORTERS = {
  popularity: (a, b) => b.popularity - a.popularity,
  rating: (a, b) => b.rating - a.rating,
  // daty mają zapis RRRR-MM-DD, więc porównanie tekstu działa jak porównanie dat; puste idą na koniec
  date: (a, b) => b.date.localeCompare(a.date),
  // pozycje bez oceny idą na koniec, a równe oceny układamy według popularności
  mine: (a, b) => (myRatingOf(b) - myRatingOf(a)) || (b.popularity - a.popularity),
};

// Własna ocena pozycji albo 0, gdy jej nie ma
function myRatingOf(item) {
  return myRatings[`${item.mediaType}_${item.id}`] || 0;
}

// Wczytuje własne oceny z konta. To dodatek, więc błąd nie psuje listy (jest po prostu bez ocen).
async function loadMyRatings() {
  const loggedIn = window.mfFirebase && window.mfFirebase.auth.currentUser;
  if (!window.mfPersonal || !loggedIn) {
    myRatings = {};
    return;
  }
  try {
    myRatings = await window.mfPersonal.listRatings();
  } catch (error) {
    // zostają poprzednie oceny albo ich brak
  }
}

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
  listsTab.classList.toggle("aktywna", tab === "lists");
  searchForm.hidden = tab !== "search";
  filtersElement.hidden = tab !== "search";
  // ostatnie wyszukiwania pokazujemy tylko w zakładce Szukaj i tylko gdy coś w nich jest
  recentElement.hidden = tab !== "search" || recentElement.childElementCount === 0;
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

// Zakładka Moje listy: lista "Chcę zobaczyć" to pozycje z własną oceną chęci obejrzenia,
// których jeszcze nie oznaczono jako obejrzane. Najpierw te z najwyższą oceną.
// (Później dojdą tu "Oczekujące" i lista rodzinna.)
async function showListsTab() {
  setActiveTab("lists");
  headingElement.textContent = "Chcę zobaczyć";
  gridElement.replaceChildren();

  if (!window.mfPersonal || !window.mfWatched) {
    showMessage("Listy są niedostępne. Odśwież stronę.");
    return;
  }
  showMessage("Ładowanie...");
  try {
    const [rated, watched] = await Promise.all([
      window.mfPersonal.listRatedItems(),
      window.mfWatched.listWatched(),
    ]);
    if (activeTab !== "lists") {
      return; // w międzyczasie przeszliśmy do innej zakładki
    }
    // plakietki na kartach biorą oceny z myRatings, więc odświeżamy je z tych samych danych
    myRatings = Object.fromEntries(rated.map((item) => [`${item.mediaType}_${item.id}`, item.rating]));

    const watchedKeys = new Set(watched.map((item) => `${item.mediaType}_${item.id}`));
    const items = rated
      .filter((item) => !watchedKeys.has(`${item.mediaType}_${item.id}`))
      .sort((a, b) => b.rating - a.rating || b.updatedAt - a.updatedAt);

    gridElement.replaceChildren(...items.map(createMovieCard));
    showMessage(items.length ? "" : "Lista jest pusta. Oceń chęć obejrzenia filmu (1-5), a pojawi się tutaj.");
  } catch (error) {
    showMessage("Nie udało się wczytać listy. Spróbuj ponownie.");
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
listsTab.addEventListener("click", (event) => {
  event.preventDefault();
  showListsTab();
});

// Po zamknięciu szczegółów odświeżamy historię, bo pozycję można było dodać albo cofnąć
// Odświeżamy też własne oceny, bo mogły się zmienić na ekranie szczegółów.
window.addEventListener("mf-szczegoly-zamkniete", async () => {
  await loadMyRatings();
  if (activeTab === "watched") {
    showWatchedTab();
  } else if (activeTab === "lists") {
    showListsTab();
  } else if (activeTab === "search" && currentItems.length > 0) {
    renderList();
  }
});

// Po zalogowaniu lub wylogowaniu wracamy do wyszukiwania, żeby nie zostały dane poprzedniej osoby
window.addEventListener("mf-konto-zmienione", () => {
  if (activeTab !== "search") {
    showSearchTab();
  }
  searchInput.value = ""; // wpisany tekst też należy do poprzedniej osoby
  refreshRecentSearches(); // historia wyszukiwania jest przypisana do konta
  myRatings = {}; // oceny też są przypisane do konta
  loadMyRatings().then(() => {
    // odświeżamy listę, ale dopiero gdy ma już pozycje (inaczej zniknęłoby "Ładowanie...")
    if (activeTab === "search" && currentItems.length > 0) {
      renderList();
    }
  });
});

typeFilter.addEventListener("change", renderList);
sortSelect.addEventListener("change", renderList);

// Uruchamia wyszukiwanie tytułu (puste pole oznacza powrót do popularnych)
function startSearch(title) {
  if (!title) {
    showMovies("Popularne", fetchPopularMovies);
    return;
  }
  showMovies(`Wyniki dla: ${title}`, () => searchTitles(title));
  saveSearch(title);
}

// Zapisuje wyszukiwanie w historii konta. To dodatek, więc błąd nie może psuć wyszukiwania.
async function saveSearch(title) {
  if (!window.mfSearches) {
    return;
  }
  try {
    await window.mfSearches.save(title);
    await refreshRecentSearches();
  } catch (error) {
    // celowo pomijamy: brak historii nie przeszkadza w korzystaniu z aplikacji
  }
}

// Pokazuje pod polem szukania ostatnie wyszukiwania jako przyciski
async function refreshRecentSearches() {
  recentElement.replaceChildren();
  const loggedIn = window.mfFirebase && window.mfFirebase.auth.currentUser;

  if (window.mfSearches && loggedIn) {
    try {
      const titles = await window.mfSearches.list();
      if (titles.length > 0) {
        const label = document.createElement("span");
        label.textContent = "Ostatnie:";
        const buttons = titles.map((title) => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "chip-szukania";
          button.textContent = title; // textContent, bo tytuł pochodzi od użytkownika
          button.addEventListener("click", () => {
            searchInput.value = title;
            startSearch(title);
          });
          return button;
        });
        recentElement.replaceChildren(label, ...buttons);
      }
    } catch (error) {
      // bez historii aplikacja działa normalnie
    }
  }
  recentElement.hidden = activeTab !== "search" || recentElement.childElementCount === 0;
}

// Obsługa formularza wyszukiwania
searchForm.addEventListener("submit", (event) => {
  event.preventDefault(); // bez tego strona przeładowałaby się po wysłaniu
  // przycinamy spacje i ograniczamy długość wpisanego tekstu
  startSearch(searchInput.value.trim().slice(0, 100));
});

showMovies("Popularne", fetchPopularMovies);
