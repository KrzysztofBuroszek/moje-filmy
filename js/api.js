// Komunikacja z TMDb: tu są wszystkie zapytania do zewnętrznego API.

// Rodzaje pozycji, które obsługujemy: film ("movie") i serial ("tv")
const MEDIA_TYPES = ["movie", "tv"];

// Wspólna funkcja wysyłająca zapytanie do TMDb, z obsługą błędów po polsku
async function requestTmdb(path, params = {}) {
  // jeśli token nie został jeszcze wpisany, mówimy o tym wprost zamiast wysyłać zapytanie
  if (CONFIG.TMDB_TOKEN === "WKLEJ_TUTAJ_TOKEN") {
    throw new Error("Brak tokenu TMDb. Wpisz go w pliku config.js.");
  }

  // URLSearchParams sam zamienia polskie znaki i spacje na bezpieczny zapis w adresie
  const query = new URLSearchParams({ language: CONFIG.LANGUAGE, ...params });
  const url = `${CONFIG.TMDB_API_URL}${path}?${query}`;

  let response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${CONFIG.TMDB_TOKEN}` },
    });
  } catch (error) {
    // fetch rzuca błąd, gdy nie ma internetu
    throw new Error("Brak połączenia z internetem.");
  }

  if (response.status === 401) {
    throw new Error("Token TMDb jest nieprawidłowy. Sprawdź plik config.js.");
  }
  if (response.status === 404) {
    throw new Error("Nie znaleziono tej pozycji w TMDb.");
  }
  if (!response.ok) {
    throw new Error(`TMDb zwróciło błąd (kod ${response.status}).`);
  }

  return response.json();
}

// Ujednolica film i serial do jednego kształtu, bo TMDb nazywa pola inaczej
// (film ma "title", serial ma "name")
function normalizeItem(item, mediaType) {
  return {
    id: item.id,
    mediaType: mediaType,
    title: item.title || item.name,
    poster_path: item.poster_path,
    popularity: item.popularity || 0, // służy do ułożenia wyników wyszukiwania
    rating: item.vote_average || 0, // ocena widzów w TMDb (0-10)
    date: item.release_date || item.first_air_date || "", // data premiery lub pierwszego odcinka
  };
}

// Pobiera popularne filmy z kilku kolejnych stron TMDb (domyślnie strony 1-3, do 60 pozycji, bez powtórzeń).
// Zapas jest potrzebny, bo obejrzane i ocenione pozycje znikają z listy, a ich miejsce zajmują kolejne.
async function fetchPopularMovies(startPage = 1, pageCount = 3) {
  const pageNumbers = Array.from({ length: pageCount }, (_, index) => startPage + index);
  const pages = await Promise.all(
    pageNumbers.map((page) => requestTmdb("/movie/popular", { page }))
  );
  const seen = new Set();
  const items = [];
  for (const data of pages) {
    for (const item of data.results) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        items.push(normalizeItem(item, "movie"));
      }
    }
  }
  return items;
}

// Pobiera 100 najlepiej ocenianych filmów z TMDb. TMDB zwraca 20 pozycji na stronę,
// więc pięć stron daje dokładnie 100 unikalnych tytułów. Lista jest płaska,
// więc nie paginujemy jej w aplikacji.
async function fetchTopRatedMovies(pageCount = 5) {
  const pageNumbers = Array.from({ length: pageCount }, (_, index) => index + 1);
  const pages = await Promise.all(
    pageNumbers.map((page) => requestTmdb("/movie/top_rated", { page }))
  );
  const seen = new Set();
  const items = [];
  for (const data of pages) {
    for (const item of data.results) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        // orderIndex zachowuje kolejność z TMDb dla sortowania "tmdb"
        items.push({ ...normalizeItem(item, "movie"), orderIndex: items.length });
      }
    }
  }
  return items;
}

// Szuka seriali i filmów po tytule. Zapytania są osobne, bo wspólne wyszukiwanie TMDb ("multi")
// potrafi wypchnąć serial za dokumenty o jego powstawaniu. Wyniki scalamy według popularności.
async function searchTitles(title) {
  const [series, movies] = await Promise.all([
    requestTmdb("/search/tv", { query: title, page: 1 }),
    requestTmdb("/search/movie", { query: title, page: 1 }),
  ]);
  return [
    ...series.results.map((item) => normalizeItem(item, "tv")),
    ...movies.results.map((item) => normalizeItem(item, "movie")),
  ].sort((a, b) => b.popularity - a.popularity);
}

// Pobiera szczegóły filmu albo serialu: opis, daty, obsadę i kategorie wiekowe.
// append_to_response pozwala dostać dodatkowe dane w tym samym zapytaniu.
function fetchDetails(id, mediaType) {
  if (!MEDIA_TYPES.includes(mediaType)) {
    throw new Error("Nieznany rodzaj pozycji.");
  }
  const ratings = mediaType === "movie" ? "release_dates" : "content_ratings";
  return requestTmdb(`/${mediaType}/${encodeURIComponent(id)}`, {
    append_to_response: `credits,${ratings}`,
  });
}
