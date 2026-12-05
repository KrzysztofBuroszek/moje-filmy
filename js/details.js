// Widok szczegółów filmu: ekran nakładany na listę, z przyciskiem powrotu.

const detailsElement = document.getElementById("szczegoly");
const detailsContentElement = document.getElementById("szczegoly-tresc");
const detailsMessageElement = document.getElementById("szczegoly-komunikat");
const closeButton = document.getElementById("zamknij");

// Pokazuje komunikat w widoku szczegółów (ładowanie, błąd)
function showDetailsMessage(text) {
  detailsMessageElement.textContent = text;
  detailsMessageElement.hidden = !text;
}

// Zamienia datę z TMDb (np. 2024-03-01) na zapis polski, a przy braku daty zwraca informację
function formatReleaseDate(dateText) {
  if (!dateText) {
    return "brak informacji";
  }
  return new Date(dateText).toLocaleDateString("pl-PL", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

// Buduje zawartość ekranu szczegółów. Używamy textContent, żeby dane z zewnątrz nie mogły wstrzyknąć kodu.
function renderDetails(movie) {
  const wrapper = document.createDocumentFragment();

  if (movie.poster_path) {
    const img = document.createElement("img");
    img.className = "szczegoly-plakat";
    img.src = CONFIG.TMDB_IMG_URL + movie.poster_path;
    img.alt = `Plakat: ${movie.title}`;
    wrapper.appendChild(img);
  }

  const title = document.createElement("h2");
  title.textContent = movie.title;

  const release = document.createElement("p");
  release.className = "opis";
  release.textContent = `Premiera: ${formatReleaseDate(movie.release_date)}`;

  const overview = document.createElement("p");
  overview.textContent = movie.overview || "Brak opisu w języku polskim.";

  wrapper.append(title, release, overview);
  detailsContentElement.replaceChildren(wrapper);
}

// Otwiera ekran szczegółów i pobiera dane filmu o podanym numerze
async function openDetails(movieId) {
  detailsElement.hidden = false;
  detailsContentElement.replaceChildren();
  showDetailsMessage("Ładowanie...");
  try {
    const movie = await fetchMovieDetails(movieId);
    showDetailsMessage("");
    renderDetails(movie);
  } catch (error) {
    showDetailsMessage(error.message);
  }
}

function closeDetails() {
  detailsElement.hidden = true;
}

closeButton.addEventListener("click", closeDetails);
// klawisz Escape też zamyka szczegóły (przydatne na komputerze)
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeDetails();
  }
});
