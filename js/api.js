// Komunikacja z TMDb: tu są wszystkie zapytania do zewnętrznego API.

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

// Pobiera listę aktualnie popularnych filmów
async function fetchPopularMovies() {
  const data = await requestTmdb("/movie/popular", { page: 1 });
  return data.results;
}

// Szuka filmów po tytule
async function searchMovies(title) {
  const data = await requestTmdb("/search/movie", { query: title, page: 1 });
  return data.results;
}

// Pobiera szczegóły jednego filmu (opis, data premiery, obsada, kategorie wiekowe)
// append_to_response pozwala dostać obsadę i kategorie wiekowe w tym samym zapytaniu
function fetchMovieDetails(movieId) {
  return requestTmdb(`/movie/${encodeURIComponent(movieId)}`, {
    append_to_response: "credits,release_dates",
  });
}
