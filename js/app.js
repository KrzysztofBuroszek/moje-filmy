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
const topTab = document.getElementById("zakladka-top");
const watchedTab = document.getElementById("zakladka-obejrzane");
const listsTab = document.getElementById("zakladka-listy");
const aboutScreen = document.getElementById("ekran-o-aplikacji");
const recentElement = document.getElementById("ostatnie-wyszukiwania");
const listSwitch = document.getElementById("przelacznik-list");
const wantButton = document.getElementById("lista-chce");
const pendingButton = document.getElementById("lista-oczekujace");
const pendingBox = document.getElementById("oczekujace");
const pendingForm = document.getElementById("formularz-oczekujace");
const pendingInput = document.getElementById("pole-oczekujace");
const pendingRatingSelect = document.getElementById("ocena-oczekujace");
const familyButton = document.getElementById("lista-rodzinna");
const familyBox = document.getElementById("rodzina");
const familyNone = document.getElementById("rodzina-brak");
const familyActive = document.getElementById("rodzina-jest");
const pendingListElement = document.getElementById("lista-oczekujacych");
const filterBar = document.getElementById("pasek-filtrow-listy");
const streamingSelect = document.getElementById("filtr-streaming-usluga");

// Pokazuje komunikat dla użytkownika (ładowanie, błąd, brak wyników)
function showMessage(text) {
  messageElement.textContent = text;
  messageElement.hidden = !text;
}

// Tworzy jedną kartę filmu. Karta jest przyciskiem, więc da się ją dotknąć palcem i obsłużyć z klawiatury.
// Używamy textContent, żeby dane z zewnątrz nie mogły wstrzyknąć kodu.
function createMovieCardWithHideButton(movie, showHide = false) {
  const card = document.createElement("div");
  card.className = "karta";
  card.setAttribute("role", "button");
  card.setAttribute("tabindex", "0");
  card.setAttribute("aria-label", `Szczegóły: ${movie.title}`);
  card.addEventListener("click", () => openDetails(movie.id, movie.mediaType));
  card.addEventListener("keydown", (e) => {
    // ignoruj klawisze, gdy fokus jest na wewnętrznym przycisku (Ukryj) -
    // inaczej Enter/Space na Ukryj otworzyłby też szczegóły filmu
    if (e.target !== card) return;
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      openDetails(movie.id, movie.mediaType);
    }
  });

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

  // ocena widzów z TMDb w prawym dolnym rogu plakatu: kwadrat do 15% szerokości plakatu
  const ratingBadge = document.createElement("span");
  ratingBadge.className = "karta-ocena-widow";
  ratingBadge.textContent = movie.rating > 0
    ? `${movie.rating.toFixed(1).replace(".", ",")}`
    : "–";
  poster.appendChild(ratingBadge);

  const title = document.createElement("div");
  title.className = "karta-tytul";
  title.textContent = movie.title;

  // plakietka z własną oceną, jeśli pozycja została oceniona
  const myRating = myRatings[`${movie.mediaType}_${movie.id}`];
  if (myRating) {
    const badge = document.createElement("span");
    badge.className = "karta-ocena";
    badge.append(document.createTextNode(String(myRating)));
    poster.appendChild(badge);
  }

    // Przycisk ukrywania filmu - pokazany na liście Popularne i Top 100
  let hideButton = null;
  if (showHide) {
    hideButton = document.createElement("button");
    hideButton.type = "button";
    hideButton.className = "karta-ukryj";
    const topList = searchHeading === "Top 100";
    const listLabel = topList ? "listy Top 100" : "listy popularnej";
    hideButton.textContent = "Ukryj";
    hideButton.setAttribute("aria-label", `Ukryj "${movie.title}" z ${listLabel}`);
    hideButton.addEventListener("click", (e) => {
      e.stopPropagation(); // zapobiega otwarcie karty po kliknięciu w ukryj
      if (confirm(`Czy na pewno chcesz ukryć "${movie.title}" z ${listLabel}?`)) {
        window.mfHideMovie(movie.mediaType, movie.id);
      }
    });
  }

  card.dataset.id = movie.id;
  card.dataset.mediaType = movie.mediaType;
  card.append(poster, title);
  if (hideButton) card.append(hideButton);
  return card;
}

function markMovieAsHidden(mediaType, id, removeCard = true) {
  const key = `${mediaType}_${id}`;
  const hiddenMovies = JSON.parse(localStorage.getItem('hiddenMovies') || '[]');
  if (hiddenMovies.includes(key)) {
    return;
  }
  hiddenMovies.push(key);
  localStorage.setItem('hiddenMovies', JSON.stringify(hiddenMovies));
  hiddenKeys.add(key);
  if (!removeCard) {
    return;
  }
  // ukryta karta znika z bieżącej siatki; renderList uzupełni ją do limitu
  const visibleItems = Array.from(gridElement.querySelectorAll('.karta'))
    .filter((el) => !(el.dataset.id === String(id) && el.dataset.mediaType === mediaType));
  gridElement.replaceChildren(...visibleItems);
}

// Ukrycie pozycji z Top 100: osobny zestaw i osobny localStorage, żeby ukrycie
// z popularnej nie ukrywało tego samego tytułu z Top 100.
function markTopAsHidden(mediaType, id) {
  const key = `${mediaType}_${id}`;
  const topHidden = JSON.parse(localStorage.getItem("topHiddenMovies") || "[]");
  if (topHidden.includes(key)) {
    return;
  }
  topHidden.push(key);
  localStorage.setItem("topHiddenMovies", JSON.stringify(topHidden));
  topHiddenKeys.add(key);
  const card = Array.from(gridElement.querySelectorAll(".karta")).find(
    (el) => el.dataset.id === String(id) && el.dataset.mediaType === mediaType
  );
  if (card) {
    card.remove();
  }
}

// Odczytuje ręczne ukrycia z listy Top 100 (nie wymaga konta).
function loadTopHidden() {
  topHiddenKeys = new Set(JSON.parse(localStorage.getItem("topHiddenMovies") || "[]"));
}

// Ukrycie pozycji z listy popularnej - wspólne dla przycisku na karcie, ekranu
// szczegółów i dodania do listy rodzinnej. Na Popularne siatka uzupełnia się
// z powrotem do limitu; na innych listach pozycja zostaje (ukrywana jest tylko
// z popularnej). Na Top 100 ukrycie działa osobno i zdejmuje kartę z siatki.
window.mfHideMovie = (mediaType, id) => {
  if (activeTab === "top") {
    markTopAsHidden(mediaType, id);
    renderList();
    return;
  }
  const onPopular = activeTab === "search" && searchHeading === "Popularne";
  markMovieAsHidden(mediaType, id, onPopular);
  if (onPopular) {
    renderList();
    fillPopular();
  } else if (activeTab === "lists" && activeList === "family") {
    showFamilyList();
  } else if (activeTab === "watched") {
    showWatchedTab();
  }
};

// ===========================================================================

// Własne oceny chęci obejrzenia zalogowanego użytkownika: {"movie_123": 4, ...}.
// Służą do plakietki na kartach i do sortowania "Moja chęć obejrzenia".
let myRatings = {};

// Pozycje, które znikają z listy "Popularne": obejrzane, ocenione oraz ukryte ręcznie.
// Klucze mają postać "movie_123" / "tv_123". Ich miejsce zajmują kolejne popularne filmy.
let hiddenKeys = new Set();

// Pozycje, które użytkownik ukrył ręcznie na liście Top 100. Osobny zestaw, bo
// Top 100 pokazuje 100 pozycji i nie chcemy tam mieszać z historią i ocenami.
let topHiddenKeys = new Set();

// Tyle popularnych filmów pokazujemy po odfiltrowaniu
const POPULAR_LIMIT = 20;

// Następna strona popularnych z TMDb do dociągnięcia (pierwsze trzy pobiera start) i górna granica stron
let popularNextPage = 4;
const MAX_POPULAR_PAGE = 30;
let fillingPopular = false;

// Klucz pozycji w kształcie "movie_123", taki sam jak w hiddenKeys
function itemKey(item) {
  return `${item.mediaType}_${item.id}`;
}

// Dociąga kolejne strony popularnych, dopóki po odfiltrowaniu obejrzanych i ocenionych
// zostaje mniej niż POPULAR_LIMIT pozycji. Błąd sieci nie psuje listy: zostaje to, co już jest.
async function fillPopular() {
  if (fillingPopular) {
    return;
  }
  fillingPopular = true;
  try {
    while (
      activeTab === "search" &&
      searchHeading === "Popularne" &&
      currentItems.filter((item) => !hiddenKeys.has(itemKey(item))).length < POPULAR_LIMIT &&
      popularNextPage <= MAX_POPULAR_PAGE
    ) {
      const more = await fetchPopularMovies(popularNextPage, 3);
      popularNextPage += 3;
      if (searchHeading !== "Popularne") {
        return; // w międzyczasie na liście są już wyniki wyszukiwania
      }
      const known = new Set(currentItems.map(itemKey));
      currentItems = [...currentItems, ...more.filter((item) => !known.has(itemKey(item)))];
      renderList();
    }
  } catch (error) {
    // brak dodatkowych pozycji nie jest błędem krytycznym
  } finally {
    fillingPopular = false;
  }
}

// Pozycje z ostatniego pobrania. Trzymamy je, żeby filtrowanie i sortowanie
// nie wymagały ponownego zapytania do TMDb.
let currentItems = [];

// Nagłówek widoku wyszukiwania, żeby wrócić do niego po zakładce Obejrzane
let searchHeading = "Popularne";

// Dane Szukaj sprzed wejścia na Top 100, żeby nie stracić ich przy powrocie
let searchSnapshot = null;

// Aktywna zakładka: "search", "watched" albo "lists"
let activeTab = "search";

// Aktywna lista w zakładce Moje listy: "want" (Chcę zobaczyć) albo "pending" (Oczekujące)
let activeList = "want";

// Stan filtra dostępności streamingowej w "Chcę zobaczyć" i "Rodzinna".
let currentListItems = [];
// "all" = bez filtra, "any" = cokolwiek streamingowego, potem klucz STREAMING_PROVIDERS.
let streamingFilter = "all";
const STREAMING_PROVIDERS = {
  netflix: { label: "Netflix", ids: [8] },
  hbo: { label: "HBO", ids: [280, 384] }, // HBO Go i HBO Max
  skyshowtime: { label: "SkyShowTime", ids: [1773] },
  apple: { label: "Apple TV", ids: [350] },
  amazon: { label: "Amazon Prime Video", ids: [9] },
  disney: { label: "Disney+", ids: [337] },
};
const streamingAvailability = new Map(); // klucz "rodzaj_id" -> { ok, providers }
let listToken = 0; // zabija wyniki wcześniejszych wczytania listy

// Funkcje porównujące dla każdego sposobu sortowania (od największej wartości)
const SORTERS = {
  popularity: (a, b) => b.popularity - a.popularity,
  rating: (a, b) => b.rating - a.rating,
  // daty mają zapis RRRR-MM-DD, więc porównanie tekstu działa jak porównanie dat; puste idą na koniec
  date: (a, b) => b.date.localeCompare(a.date),
  // kolejność z TMDb; pozycje bez tego indeksu (np. wyniki wyszukiwania) lądują na końcu
  tmdb: (a, b) => (a.orderIndex ?? Number.MAX_SAFE_INTEGER) - (b.orderIndex ?? Number.MAX_SAFE_INTEGER) || b.popularity - a.popularity,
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
    hiddenKeys = new Set(JSON.parse(localStorage.getItem('hiddenMovies') || '[]'));
    return;
  }
  try {
    const [ratings, watched] = await Promise.all([
      window.mfPersonal.listRatings(),
      window.mfWatched ? window.mfWatched.listWatched() : [],
    ]);
    myRatings = ratings;
    hiddenKeys = new Set([
      ...Object.keys(ratings),
      ...watched.map((item) => `${item.mediaType}_${item.id}`),
      ...JSON.parse(localStorage.getItem('hiddenMovies') || '[]'),
    ]);
  } catch (error) {
    // zostają poprzednie dane albo ich brak
  }
}

// Wybiera pozycje według rodzaju i układa je według sortowania, potem pokazuje w siatce
function renderList() {
  // spóźniona odpowiedź z TMDb nie może nadpisać zakładki Obejrzane ani Top 100
  if (activeTab !== "search" && activeTab !== "top") {
    return;
  }
  const type = typeFilter.value;
  const popularView = searchHeading === "Popularne";
  const topView = searchHeading === "Top 100";
  let visible = currentItems
    .filter((item) => type === "all" || item.mediaType === type)
    // w "Popularne" nie pokazujemy tego, co już obejrzane albo ocenione
    .filter((item) => !popularView || !hiddenKeys.has(`${item.mediaType}_${item.id}`))
    // w "Top 100" pozycje ukryte ręcznie po prostu znikają
    .filter((item) => !topView || !topHiddenKeys.has(`${item.mediaType}_${item.id}`))
  // Sortowanie działa także na Top 100: "tmdb" zachowuje kolejność z TMDb,
  // pozostałe sortują listę po wybranym kryterium.
  visible = visible.sort(SORTERS[sortSelect.value] || SORTERS.popularity);
  if (popularView) {
    visible = visible.slice(0, POPULAR_LIMIT);
  }

  gridElement.replaceChildren(...visible.map((item) => createMovieCardWithHideButton(item, popularView || topView)));
  showMessage(visible.length ? "" : "Nie znaleziono żadnych wyników.");
}

// Pokazuje listę filmów w siatce pod podanym nagłówkiem.
// loadMovies to funkcja, która pobiera filmy (popularne albo z wyszukiwania).
async function showMovies(heading, loadMovies) {
  searchHeading = heading;
  popularNextPage = 4; // pierwsze trzy strony popularnych pobiera fetchPopularMovies
  headingElement.textContent = heading;
  showMessage("Ładowanie...");
  try {
    currentItems = await loadMovies();
    renderList();
    fillPopular();
  } catch (error) {
    currentItems = [];
    if (activeTab === "search" || activeTab === "top") {
      gridElement.replaceChildren();
      showMessage(error.message);
    }
  }
}

// Sortowanie zachowuje stan Szukaj i po każdym powrocie na Top 100 wraca do kolejności TMDb.
let searchSortValue = sortSelect.value;

// Przełącza zakładkę: podświetla ją i pokazuje albo chowa wyszukiwarkę z filtrami
function setActiveTab(tab) {
  activeTab = tab;
  searchTab.classList.toggle("aktywna", tab === "search");
  topTab.classList.toggle("aktywna", tab === "top");
  watchedTab.classList.toggle("aktywna", tab === "watched");
  listsTab.classList.toggle("aktywna", tab === "lists");
  if (tab === "top") {
    // zapisz sortowanie Szukaj i użyj kolejności TMDb na Top 100
    searchSortValue = sortSelect.value;
    sortSelect.value = "tmdb";
    sortSelect.disabled = false;
  } else if (tab === "search") {
    sortSelect.value = searchSortValue;
    sortSelect.disabled = false;
  } else {
    sortSelect.disabled = true;
  }
  searchForm.hidden = tab !== "search";
  filtersElement.hidden = tab !== "search" && tab !== "top";
  // przełącznik list i pole Oczekujących są tylko w zakładce Moje listy
  listSwitch.hidden = tab !== "lists";
  filterBar.hidden = tab !== "lists" || activeList === "pending";
  if (streamingSelect) streamingSelect.disabled = activeList === "pending";
  updateStreamingSelect();
  pendingBox.hidden = true; // showListsTab pokaże je, gdy aktywna jest lista Oczekujące
  familyBox.hidden = true; // tak samo lista rodzinna
  // ostatnie wyszukiwania pokazujemy tylko w zakładce Szukaj i tylko gdy coś w nich jest
  recentElement.hidden = tab !== "search" || recentElement.childElementCount === 0;
}

// Zakładka Szukaj: wraca do ostatniej listy (popularne albo wyniki wyszukiwania)
function showSearchTab() {
  // Po powrocie na Szukaj przywracamy dane sprzed wejścia na Top 100.
  if (searchHeading === "Top 100") {
    if (searchSnapshot) {
      searchHeading = searchSnapshot.heading;
      currentItems = searchSnapshot.items;
    } else {
      searchHeading = "Popularne";
      currentItems = [];
    }
    searchSnapshot = null;
  }
  setActiveTab("search");
  headingElement.textContent = searchHeading;
  renderList();
}

// Zakładka Top 100: 100 najlepiej ocenianych filmów z TMDb. Przed wejściem
// zapisujemy stan Szukaj, żeby powrót do niego nie tracił wyników.
function showTopTab() {
  if (activeTab !== "top") {
    searchSnapshot = { heading: searchHeading, items: currentItems };
  }
  setActiveTab("top");
  headingElement.textContent = "Top 100";
  showMovies("Top 100", fetchTopRatedMovies);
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
    gridElement.replaceChildren(...items.map(createMovieCardWithHideButton));
    showMessage(items.length ? "" : "Nie masz jeszcze obejrzanych pozycji.");
  } catch (error) {
    showMessage("Nie udało się wczytać historii. Spróbuj ponownie.");
  }
}

// Czy pozycja pasuje do wybranego filtra: wszystkie, cokolwiek albo konkretna usługa.
function matchesStreamingFilter(providers, value) {
  if (value === "all") return true;
  if (!providers) return false;
  const buckets = [providers.flatrate || [], providers.free || [], providers.ads || []];
  if (value === "any") return buckets.some((list) => list.length > 0);
  const wanted = new Set((STREAMING_PROVIDERS[value] || {}).ids || []);
  if (wanted.size === 0) return false;
  return buckets.some((list) => list.some((provider) => wanted.has(Number(provider.provider_id))));
}

function itemKey(item) {
  return `${item.mediaType}_${item.id}`;
}

// Uzupełnia listę rozwijaną o sześć usług i ustawia aktualny filtr.
function updateStreamingSelect() {
  if (!streamingSelect) return;
  if (streamingSelect.options.length === 2) {
    for (const [value, service] of Object.entries(STREAMING_PROVIDERS)) {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = service.label;
      streamingSelect.appendChild(option);
    }
  }
  streamingSelect.value = streamingFilter;
}

// Ogranicza liczbę równoległych zapytań do TMDb, żeby nie obciążać serwisu
async function mapWithLimit(items, limit, task) {
  const results = new Array(items.length);
  let nextIndex = 0;
  async function worker() {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await task(items[index], index);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

// Pobiera dostępność dla pozycji, których jeszcze nie znamy; wyniki zapisuje pod klucz
async function ensureStreamingProviders(items) {
  const missing = items.filter((item) => !streamingAvailability.has(itemKey(item)));
  if (!missing.length) return;
  const entries = await mapWithLimit(missing, 4, async (item) => {
    try {
      return { ok: true, providers: await fetchWatchProviders(item.id, item.mediaType) };
    } catch (error) {
      return { ok: false, providers: null };
    }
  });
  missing.forEach((item, index) => streamingAvailability.set(itemKey(item), entries[index]));
}

// Rysuje aktualną listę; przy filtrze po usłudze ukrywa pozycje bez tej usługi
function renderCurrentList(fallbackMessage = "") {
  const visible = currentListItems.filter((item) => {
    if (streamingFilter === "all") return true;
    const entry = streamingAvailability.get(itemKey(item));
    return Boolean(entry && entry.ok && matchesStreamingFilter(entry.providers, streamingFilter));
  });

  gridElement.replaceChildren(...visible.map(createMovieCardWithHideButton));

  if (currentListItems.length === 0) {
    showMessage(fallbackMessage || "Lista jest pusta.");
    return;
  }
  if (streamingFilter === "all") {
    showMessage(fallbackMessage || "");
    return;
  }
  const hidden = currentListItems.length - visible.length;
  if (visible.length === 0) {
    showMessage("Brak tytułów w tej usłudze na tej liście.");
  } else if (hidden > 0) {
    showMessage(`Pokazano ${visible.length} z ${currentListItems.length}. Ukryto ${hidden} bez tej usługi.`);
  } else {
    showMessage("");
  }
}

// Jeśli filtr jest włączony, najpierw pobiera brakującą dostępność, potem rysuje.
async function refreshCurrentList(fallbackMessage = "", token = listToken) {
  if (activeTab !== "lists" || token !== listToken) return;
  if (streamingFilter !== "all") {
    if (currentListItems.length === 0) {
      showMessage(fallbackMessage || "Lista jest pusta.");
      return;
    }
    showMessage("Sprawdzam dostępność streamingową...");
    try {
      await ensureStreamingProviders(currentListItems);
    } catch (error) {
      showMessage("Nie udało się sprawdzić dostępności streamingowej. Spróbuj ponownie.");
      return;
    }
    if (activeTab !== "lists" || token !== listToken) return;
  }
  renderCurrentList(fallbackMessage);
}

// Zakładka Moje listy: przełącznik między listą "Chcę zobaczyć", "Oczekujące" i "Rodzinna".
async function showListsTab() {
  setActiveTab("lists");
  // pozycja czekająca na listę rodzinną nie przetrwa przejścia na inną kartę
  if (activeList !== "family") {
    window.mfPendingFamilyItem = null;
  }
  wantButton.classList.toggle("aktywna", activeList === "want");
  pendingButton.classList.toggle("aktywna", activeList === "pending");
  familyButton.classList.toggle("aktywna", activeList === "family");
  gridElement.replaceChildren();
  pendingListElement.replaceChildren();

  if (activeList === "pending") {
    await showPendingList();
  } else if (activeList === "family") {
    refreshPendingCount();
    await showFamilyList();
  } else {
    refreshPendingCount(); // liczba oczekujących na przycisku, bez czekania na nią
    await showWantList();
  }
}

// Lista "Chcę zobaczyć": pozycje z własną oceną chęci obejrzenia,
// których jeszcze nie oznaczono jako obejrzane. Najpierw te z najwyższą oceną.
async function showWantList() {
  const token = ++listToken;
  currentListItems = [];
  gridElement.replaceChildren();
  headingElement.textContent = "Chcę zobaczyć";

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

    gridElement.replaceChildren(...items.map(createMovieCardWithHideButton));
    currentListItems = items;
    await refreshCurrentList(items.length ? "" : "Lista jest pusta. Oceń chęć obejrzenia filmu (1-5), a pojawi się tutaj.", token);
  } catch (error) {
    showMessage("Nie udało się wczytać listy. Spróbuj ponownie.");
  }
}

// Szuka w TMDb wszystkich pozycji o identycznym tytule (bez rozróżniania wielkości liter).
// Wyniki są ułożone według popularności.
async function findExactTitles(title) {
  const wanted = title.trim().toLowerCase();
  const results = await searchTitles(title);
  return results.filter((item) => (item.title || "").trim().toLowerCase() === wanted);
}

// Wybory użytkownika dla oczekujących tytułów, które w TMDb mają kilka pozycji:
// {id oczekującego: [pozycje z TMDb]}. Wypełnia je sprawdzanie przy wejściu w listę.
let pendingChoices = {};

// Pokazuje komunikat na chwilę (domyślnie 2,5 s), chyba że w międzyczasie pojawił się inny
function flashMessage(text, ms = 2500) {
  showMessage(text);
  setTimeout(() => {
    if (messageElement.textContent === text) {
      showMessage("");
    }
  }, ms);
}

// Pokazuje liczbę oczekujących na przycisku (bez liczby, gdy lista jest pusta)
function updatePendingCount(count) {
  pendingButton.textContent = count > 0 ? `Oczekujące (${count})` : "Oczekujące";
}

// Pobiera liczbę oczekujących do przycisku. To dodatek, więc błąd nic nie psuje.
async function refreshPendingCount() {
  const loggedIn = window.mfFirebase && window.mfFirebase.auth.currentUser;
  if (!window.mfPending || !loggedIn) {
    updatePendingCount(0);
    return;
  }
  try {
    updatePendingCount((await window.mfPending.list()).length);
  } catch (error) {
    // zostaje poprzednia liczba
  }
}

// Przenosi oczekujący tytuł na "Chcę zobaczyć": zapisuje ocenę znalezionej pozycji i usuwa wpis
async function movePending(pending, found) {
  await window.mfPersonal.setRating(found, found.mediaType, pending.rating);
  await window.mfPending.remove(pending.id);
}

// Sprawdza oczekujące tytuły w TMDb. Jedno trafienie przenosimy od razu.
// Gdy tytuł ma kilka pozycji (np. film i serial), zapisujemy je w pendingChoices, żeby wybrał użytkownik.
// Błąd jednej pozycji nie blokuje pozostałych.
async function checkPending(items) {
  const moved = [];
  pendingChoices = {};
  await Promise.all(items.map(async (pending) => {
    try {
      const matches = await findExactTitles(pending.title);
      if (matches.length === 1) {
        await movePending(pending, matches[0]);
        moved.push(pending);
      } else if (matches.length > 1) {
        pendingChoices[pending.id] = matches;
      }
    } catch (error) {
      // pozycja zostaje na liście i zostanie sprawdzona przy następnym wejściu
    }
  }));
  return moved;
}

// Lista "Oczekujące": tytuły jeszcze niedostępne w bazie, od ostatnio dodanego.
// Po wczytaniu sprawdzamy w TMDb, czy któryś tytuł już się pojawił.
// notice to krótka informacja pokazywana na chwilę (np. po dodaniu tytułu).
async function showPendingList(skipCheck = false, notice = "") {
  headingElement.textContent = "Oczekujące";
  currentListItems = [];
  listToken += 1;
  pendingBox.hidden = false;

  if (!window.mfPending) {
    showMessage("Lista jest niedostępna. Odśwież stronę.");
    return;
  }
  showMessage("Ładowanie...");
  try {
    const items = await window.mfPending.list();
    if (activeTab !== "lists" || activeList !== "pending") {
      return; // w międzyczasie przeszliśmy gdzie indziej
    }
    updatePendingCount(items.length);
    pendingListElement.replaceChildren(...items.map(createPendingRow));
    if (items.length === 0) {
      showMessage("Nic tu jeszcze nie ma. Dodaj tytuł, którego nie ma jeszcze w bazie.");
      return;
    }
    if (notice) {
      flashMessage(notice);
    } else {
      showMessage("");
    }
    if (skipCheck || !window.mfPersonal) {
      return;
    }

    if (!notice) {
      showMessage("Sprawdzam, czy tytuły są już w bazie...");
    }
    const moved = await checkPending(items);
    if (activeTab !== "lists" || activeList !== "pending") {
      return;
    }
    const ambiguous = items.filter((item) => pendingChoices[item.id]);
    if (moved.length === 0 && ambiguous.length === 0) {
      if (!notice) {
        showMessage("");
      }
      return;
    }

    const left = items.filter((item) => !moved.includes(item));
    updatePendingCount(left.length);
    pendingListElement.replaceChildren(...left.map(createPendingRow));
    const parts = [];
    if (moved.length > 0) {
      parts.push(`Przeniesiono do "Chcę zobaczyć": ${moved.map((item) => item.title).join(", ")}.`);
    }
    if (ambiguous.length > 0) {
      parts.push("Kilka pozycji ma ten sam tytuł. Wybierz właściwą pod tytułem.");
    }
    // komunikat o wyborze zostaje, dopóki użytkownik nie wybierze; resztę pokazujemy na chwilę
    if (ambiguous.length > 0) {
      showMessage(parts.join(" "));
    } else {
      flashMessage(parts.join(" "), 4000);
    }
  } catch (error) {
    showMessage("Nie udało się wczytać listy. Spróbuj ponownie.");
  }
}

// Opis pozycji z TMDb do przycisku wyboru: rodzaj i rok premiery
function describeMatch(match) {
  const kind = match.mediaType === "tv" ? "Serial" : "Film";
  const year = match.date ? match.date.slice(0, 4) : "bez daty";
  return `${kind}, ${year}`;
}

// Tworzy jeden wiersz oczekującego tytułu z przyciskiem usuwania.
// Gdy tytuł ma kilka pozycji w TMDb, pod nim pokazujemy przyciski wyboru.
function createPendingRow(item) {
  const row = document.createElement("li");
  row.className = "oczekujace-wiersz";

  const title = document.createElement("span");
  title.textContent = `${item.title} (★ ${item.rating})`; // textContent, bo tytuł pochodzi od użytkownika

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.textContent = "Usuń";
  removeButton.setAttribute("aria-label", `Usuń z oczekujących: ${item.title}`);
  removeButton.addEventListener("click", async () => {
    removeButton.disabled = true;
    try {
      await window.mfPending.remove(item.id);
      delete pendingChoices[item.id];
      showPendingList(true); // po samym usunięciu nie trzeba znów pytać TMDb
    } catch (error) {
      removeButton.disabled = false;
      showMessage("Nie udało się usunąć. Spróbuj ponownie.");
    }
  });

  row.append(title, removeButton);

  const matches = pendingChoices[item.id];
  if (matches) {
    const choices = document.createElement("div");
    choices.className = "oczekujace-wybor";
    for (const match of matches) {
      const choice = document.createElement("button");
      choice.type = "button";
      choice.className = "wybor-przycisk";
      choice.textContent = describeMatch(match);
      choice.addEventListener("click", async () => {
        choice.disabled = true;
        try {
          await movePending(item, match);
          delete pendingChoices[item.id];
          showPendingList(true, `Przeniesiono do "Chcę zobaczyć": ${item.title}.`);
        } catch (error) {
          choice.disabled = false;
          showMessage("Nie udało się przenieść. Spróbuj ponownie.");
        }
      });
      choices.appendChild(choice);
    }
    row.appendChild(choices);
  }
  return row;
}

// Dodawanie tytułu do oczekujących
pendingForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const title = pendingInput.value.trim().slice(0, 100);
  if (!title || !window.mfPending) {
    return;
  }
  const submitButton = pendingForm.querySelector("button");
  submitButton.disabled = true;
  try {
    await window.mfPending.add(title, Number(pendingRatingSelect.value));
    pendingInput.value = "";
    // pokazujemy potwierdzenie i od razu sprawdzamy, czy tytuł nie jest już w bazie
    await showPendingList(false, `Dodano do oczekujących: ${title}`);
  } catch (error) {
    showMessage("Nie udało się dodać. Spróbuj ponownie.");
  } finally {
    submitButton.disabled = false;
  }
});

// Lista rodzinna: pokazuje albo ekran zakładania i dołączania, albo dane listy z kodem zaproszenia
async function showFamilyList() {
  const token = ++listToken;
  currentListItems = [];
  gridElement.replaceChildren();
  headingElement.textContent = "Lista rodzinna";
  familyBox.hidden = false;
  familyNone.hidden = true;
  familyActive.hidden = true;

  if (!window.mfFamily) {
    showMessage("Lista rodzinna jest niedostępna. Odśwież stronę.");
    return;
  }
  showMessage("Ładowanie...");
  try {
    const family = await window.mfFamily.get();
    if (activeTab !== "lists" || activeList !== "family") {
      return;
    }
    if (!family) {
      gridElement.replaceChildren();
      showMessage("");
      familyNone.hidden = false;
      return;
    }
    document.getElementById("rodzina-nazwa").textContent = family.name; // textContent, bo nazwę wpisuje użytkownik
    document.getElementById("rodzina-kod").textContent = family.code;
    document.getElementById("rodzina-liczba").textContent = `Osób na liście: ${family.memberCount}`;
    familyActive.hidden = false;

    // pozycje wspólnej listy; dodaje się je przyciskiem "Rodzina" w szczegółach filmu
    const items = await window.mfFamily.listItems();
    if (activeTab !== "lists" || activeList !== "family") {
      return;
    }
    currentListItems = items;
    await refreshCurrentList(items.length ? "" : 'Lista jest pusta. Otwórz film i dotknij "Rodzina", żeby go tu dodać.', token);
  } catch (error) {
    showMessage("Nie udało się wczytać listy rodzinnej. Spróbuj ponownie.");
  }
}

// Wykonuje akcję listy rodzinnej (założenie, dołączenie, opuszczenie): blokuje przycisk,
// pokazuje błąd po polsku i odświeża ekran
async function runFamilyAction(button, action) {
  button.disabled = true;
  try {
    await action();
    // jeśli pozycję czekała ekran szczegółów, dopisujemy ją teraz do nowej listy
    const pending = window.mfPendingFamilyItem;
    window.mfPendingFamilyItem = null;
    if (pending) {
      await window.mfFamily.addItem(pending.item, pending.mediaType);
      if (typeof window.mfHideMovie === "function") {
        window.mfHideMovie(pending.mediaType, pending.item.id);
      }
    }
    await showFamilyList();
    if (pending) {
      const title = pending.item.title || pending.item.name || "pozycję";
      showMessage(`Dodano "${title}" do listy rodzinnej.`);
    }
  } catch (error) {
    showMessage(error.message || "Nie udało się. Spróbuj ponownie.");
  } finally {
    button.disabled = false;
  }
}

document.getElementById("formularz-rodzina-zaloz").addEventListener("submit", (event) => {
  event.preventDefault();
  const name = document.getElementById("pole-rodzina-nazwa").value;
  runFamilyAction(event.submitter || event.target.querySelector("button"), () => window.mfFamily.create(name));
});

document.getElementById("formularz-rodzina-dolacz").addEventListener("submit", (event) => {
  event.preventDefault();
  const code = document.getElementById("pole-rodzina-kod").value;
  runFamilyAction(event.submitter || event.target.querySelector("button"), () => window.mfFamily.join(code));
});

document.getElementById("rodzina-opusc").addEventListener("click", (event) => {
  if (window.confirm("Opuścić listę rodzinną?")) {
    runFamilyAction(event.currentTarget, () => window.mfFamily.leave());
  }
});

// Przełącznik list w zakładce Moje listy
familyButton.addEventListener("click", () => {
  activeList = "family";
  showListsTab();
});
wantButton.addEventListener("click", () => {
  activeList = "want";
  showListsTab();
});
pendingButton.addEventListener("click", () => {
  activeList = "pending";
  showListsTab();
});

// Otwiera kartę "Moje listy" na liście rodzinnej (np. z ekranu szczegółów, gdy brak listy)
window.mfOpenFamilyList = () => {
  activeList = "family";
  showListsTab();
};

// Filtr dostępności streamingowej w "Chcę zobaczyć" i "Rodzinna"
streamingSelect.addEventListener("change", async () => {
  if (activeTab !== "lists") return;
  if (activeList === "pending") return;
  streamingFilter = streamingSelect.value || "all";
  updateStreamingSelect();
  if (currentListItems.length === 0) {
    renderCurrentList("Lista jest pusta.");
    return;
  }
  const token = listToken;
  streamingSelect.disabled = true;
  try {
    await refreshCurrentList("", token);
  } finally {
    streamingSelect.disabled = false;
  }
});

searchTab.addEventListener("click", (event) => {
  event.preventDefault(); // to linki z href="#", więc bez tego strona skoczyłaby na górę
  showSearchTab();
});
topTab.addEventListener("click", (event) => {
  event.preventDefault();
  showTopTab();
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
    fillPopular();
  }
});

// Po zalogowaniu lub wylogowaniu wracamy do wyszukiwania, żeby nie zostały dane poprzedniej osoby
window.addEventListener("mf-konto-zmienione", () => {
  // dane poprzedniej osoby nie mogą przetrwać zmiany konta, także na Top 100
  searchSnapshot = null;
  if (activeTab !== "search" || searchHeading === "Top 100") {
    showSearchTab();
  }
  searchInput.value = ""; // wpisany tekst też należy do poprzedniej osoby
  pendingInput.value = "";
  pendingRatingSelect.value = "3";
  pendingChoices = {};
  updatePendingCount(0);
  activeList = "want";
  refreshRecentSearches(); // historia wyszukiwania jest przypisana do konta
  myRatings = {}; // oceny też są przypisane do konta
  hiddenKeys = new Set();
  loadMyRatings().then(() => {
    // odświeżamy listę także po powrocie z Top 100
    if (activeTab === "search") {
      renderList();
      fillPopular();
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

// Ekran "O aplikacji": otwiera i zamyka go przycisk w nagłówku oraz przycisk Zamknij
document.getElementById("o-aplikacji").addEventListener("click", () => {
  aboutScreen.hidden = false;
});
document.getElementById("przycisk-zamknij-o-aplikacji").addEventListener("click", () => {
  aboutScreen.hidden = true;
});

loadMyRatings();
loadTopHidden();
showMovies("Popularne", fetchPopularMovies);