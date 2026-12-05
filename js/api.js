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
  };
}

// Pobiera listę aktualnie popularnych filmów
async function fetchPopularMovies() {
  const data = await requestTmdb("/movie/popular", { page: 1 });
  return data.results.map((item) => normalizeItem(item, "movie"));
}

// Szuka filmów i seriali po tytule (pomijamy osoby, które TMDb też zwraca)
async function searchTitles(title) {
  const data = await requestTmdb("/search/multi", { query: title, page: 1 });
  return data.results
    .filter((item) => MEDIA_TYPES.includes(item.media_type))
    .map((item) => normalizeItem(item, item.media_type));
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
