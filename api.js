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
  if (!response.ok) {
    throw new Error(`TMDb zwróciło błąd (kod ${response.status}).`);
  }

  const data = await response.json();
  return data.results;
}

// Pobiera listę aktualnie popularnych filmów
function fetchPopularMovies() {
  return requestTmdb("/movie/popular", { page: 1 });
}

// Szuka filmów po tytule
function searchMovies(title) {
  return requestTmdb("/search/movie", { query: title, page: 1 });
}
