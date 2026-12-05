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

// Kraje sprawdzane w kolejności, gdy brakuje kategorii wiekowej dla Polski (najbliższe nam rynki)
const FALLBACK_COUNTRIES = ["DE", "CZ", "SK", "GB", "US"];

// Zwraca pierwszą niepustą kategorię wiekową z wpisu jednego kraju (albo pusty tekst)
function certificationOf(countryEntry) {
  const found = countryEntry.release_dates.find((item) => item.certification);
  return found ? found.certification : "";
}

// Podaje kategorię wiekową: najpierw z Polski, potem z najbliższego kraju (z dopiskiem kraju),
// a gdy nigdzie jej nie ma, wpisuje "brak informacji"
function getAgeRating(movie) {
  const countries = (movie.release_dates && movie.release_dates.results) || [];

  for (const code of ["PL", ...FALLBACK_COUNTRIES]) {
    const entry = countries.find((country) => country.iso_3166_1 === code);
    const certification = entry ? certificationOf(entry) : "";
    if (certification) {
      return code === "PL" ? certification : `${certification} (${code})`;
    }
  }

  // ostatnia szansa: dowolny inny kraj
  for (const entry of countries) {
    const certification = certificationOf(entry);
    if (certification) {
      return `${certification} (${entry.iso_3166_1})`;
    }
  }
  return "brak informacji";
}

// Buduje sekcję z obsadą: pokazujemy tylko pierwszych 8 aktorów, żeby lista była czytelna
function createCastSection(movie) {
  const section = document.createElement("section");

  const heading = document.createElement("h3");
  heading.textContent = "Obsada";
  section.appendChild(heading);

  const cast = (movie.credits && movie.credits.cast) || [];
  if (cast.length === 0) {
    const empty = document.createElement("p");
    empty.className = "opis";
    empty.textContent = "Brak informacji o obsadzie.";
    section.appendChild(empty);
    return section;
  }

  const list = document.createElement("ul");
  list.className = "obsada";
  for (const actor of cast.slice(0, 8)) {
    const item = document.createElement("li");
    item.textContent = actor.character ? `${actor.name} jako ${actor.character}` : actor.name;
    list.appendChild(item);
  }
  section.appendChild(list);
  return section;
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

  const ageRating = document.createElement("p");
  ageRating.className = "opis";
  ageRating.textContent = `Kategoria wiekowa: ${getAgeRating(movie)}`;

  wrapper.append(title, release, ageRating, overview, createCastSection(movie));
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
