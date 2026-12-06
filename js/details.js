// Widok szczegółów filmu lub serialu: ekran nakładany na listę, z przyciskiem powrotu.

const detailsElement = document.getElementById("szczegoly");
const detailsContentElement = document.getElementById("szczegoly-tresc");
const detailsMessageElement = document.getElementById("szczegoly-komunikat");

// Kraje sprawdzane w kolejności, gdy brakuje kategorii wiekowej dla Polski (najbliższe nam rynki)
const FALLBACK_COUNTRIES = ["DE", "CZ", "SK", "GB", "US"];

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

// Zbiera kategorie wiekowe do jednej listy {kraj, kategoria}.
// Film ma je w "release_dates", a serial w "content_ratings", w innym kształcie.
function collectRatings(item) {
  const ratings = [];

  if (item.release_dates) {
    for (const country of item.release_dates.results) {
      const found = country.release_dates.find((entry) => entry.certification);
      if (found) {
        ratings.push({ country: country.iso_3166_1, value: found.certification });
      }
    }
  }
  if (item.content_ratings) {
    for (const entry of item.content_ratings.results) {
      if (entry.rating) {
        ratings.push({ country: entry.iso_3166_1, value: entry.rating });
      }
    }
  }
  return ratings;
}

// Podaje kategorię wiekową: najpierw z Polski, potem z najbliższego kraju (z dopiskiem kraju),
// potem z dowolnego, a gdy nigdzie jej nie ma, wpisuje "brak informacji"
function getAgeRating(item) {
  const ratings = collectRatings(item);

  for (const code of ["PL", ...FALLBACK_COUNTRIES]) {
    const found = ratings.find((rating) => rating.country === code);
    if (found) {
      return code === "PL" ? found.value : `${found.value} (${code})`;
    }
  }
  if (ratings.length > 0) {
    return `${ratings[0].value} (${ratings[0].country})`;
  }
  return "brak informacji";
}

// Tworzy akapit z opisem; klasa "opis" daje przygaszony kolor
function createInfoLine(text) {
  const line = document.createElement("p");
  line.className = "opis";
  line.textContent = text;
  return line;
}

// Buduje sekcję z obsadą: pokazujemy tylko pierwszych 8 aktorów, żeby lista była czytelna
function createCastSection(item) {
  const section = document.createElement("section");

  const heading = document.createElement("h3");
  heading.textContent = "Obsada";
  section.appendChild(heading);

  const cast = (item.credits && item.credits.cast) || [];
  if (cast.length === 0) {
    section.appendChild(createInfoLine("Brak informacji o obsadzie."));
    return section;
  }

  const list = document.createElement("ul");
  list.className = "obsada";
  for (const actor of cast.slice(0, 8)) {
    const entry = document.createElement("li");
    entry.textContent = actor.character ? `${actor.name} jako ${actor.character}` : actor.name;
    list.appendChild(entry);
  }
  section.appendChild(list);
  return section;
}

// Przycisk "Obejrzane": dodaje pozycję do historii zalogowanego użytkownika albo ją stamtąd usuwa.
// Funkcje historii (window.mfWatched) pochodzą z js/watched.js.
function createWatchedButton(item, mediaType) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "przycisk-obejrzane";
  button.disabled = true;
  button.textContent = "Sprawdzam...";

  if (!window.mfWatched) {
    button.textContent = "Historia niedostępna";
    return button;
  }

  let watched = false;

  // ustawia napis i wygląd zależnie od tego, czy pozycja jest w historii
  const refreshLabel = () => {
    button.textContent = watched ? "✓ Obejrzane (kliknij, by cofnąć)" : "Oznacz jako obejrzane";
    button.classList.toggle("aktywny", watched);
  };

  window.mfWatched
    .isWatched(item.id, mediaType)
    .then((result) => {
      watched = result;
      refreshLabel();
      button.disabled = false;
    })
    .catch(() => {
      button.textContent = "Nie udało się sprawdzić historii";
    });

  button.addEventListener("click", async () => {
    button.disabled = true; // blokada na czas zapisu, żeby nie kliknąć dwa razy
    try {
      if (watched) {
        await window.mfWatched.unmarkWatched(item.id, mediaType);
      } else {
        await window.mfWatched.markWatched(item, mediaType);
      }
      watched = !watched;
      showDetailsMessage("");
    } catch (error) {
      showDetailsMessage("Nie udało się zapisać. Sprawdź połączenie i spróbuj ponownie.");
    }
    refreshLabel();
    button.disabled = false;
  });

  return button;
}

// Własna ocena chęci obejrzenia w skali 1-10, zapisywana na koncie (window.mfPersonal z js/personal.js).
// Dotknięcie wybranej oceny jeszcze raz usuwa ją.
function createRatingSection(item, mediaType) {
  const section = document.createElement("section");
  section.className = "ocena-wlasna";

  const heading = document.createElement("h3");
  heading.textContent = "Moja chęć obejrzenia";
  section.appendChild(heading);

  if (!window.mfPersonal) {
    section.appendChild(createInfoLine("Oceny są niedostępne. Odśwież stronę."));
    return section;
  }

  const hint = createInfoLine("1 = nie chcę, 10 = bardzo chcę. Dotknij ponownie, żeby usunąć ocenę.");
  const row = document.createElement("div");
  row.className = "ocena-przyciski";

  const buttons = [];
  let current = null; // aktualna ocena albo null

  // zaznacza przycisk odpowiadający aktualnej ocenie
  const refresh = () => {
    buttons.forEach((button, index) => {
      const selected = current === index + 1;
      button.classList.toggle("aktywny", selected);
      button.setAttribute("aria-pressed", String(selected));
    });
  };
  const setDisabled = (disabled) => buttons.forEach((button) => (button.disabled = disabled));

  for (let value = 1; value <= 10; value++) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ocena-przycisk";
    button.textContent = String(value);
    button.disabled = true; // odblokujemy po wczytaniu zapisanej oceny
    button.setAttribute("aria-label", `Ocena ${value} z 10`);
    button.addEventListener("click", async () => {
      setDisabled(true); // blokada na czas zapisu
      try {
        if (current === value) {
          await window.mfPersonal.clearRating(item.id, mediaType);
          current = null;
        } else {
          await window.mfPersonal.setRating(item, mediaType, value);
          current = value;
        }
        showDetailsMessage("");
      } catch (error) {
        showDetailsMessage("Nie udało się zapisać oceny. Sprawdź połączenie i spróbuj ponownie.");
      }
      refresh();
      setDisabled(false);
    });
    buttons.push(button);
    row.appendChild(button);
  }

  window.mfPersonal
    .getRating(item.id, mediaType)
    .then((rating) => {
      current = rating;
      refresh();
      setDisabled(false);
    })
    .catch(() => {
      hint.textContent = "Nie udało się wczytać oceny.";
    });

  section.append(row, hint);
  return section;
}

// Własna notatka o pozycji, zapisywana na koncie (window.mfPersonal z js/personal.js).
// Tekst zapisuje się dopiero po dotknięciu przycisku "Zapisz notatkę".
function createNoteSection(item, mediaType) {
  const section = document.createElement("section");
  section.className = "notatka";

  const heading = document.createElement("h3");
  heading.textContent = "Moja notatka";
  section.appendChild(heading);

  if (!window.mfPersonal) {
    section.appendChild(createInfoLine("Notatki są niedostępne. Odśwież stronę."));
    return section;
  }

  const field = document.createElement("textarea");
  field.className = "notatka-pole";
  field.rows = 4;
  field.maxLength = 2000;
  field.placeholder = "Wpisz własną notatkę o tej pozycji";
  field.setAttribute("aria-label", "Moja notatka");
  field.disabled = true; // odblokujemy po wczytaniu zapisanej notatki

  const saveButton = document.createElement("button");
  saveButton.type = "button";
  saveButton.className = "przycisk-notatki";
  saveButton.textContent = "Zapisz notatkę";
  saveButton.disabled = true;

  const status = createInfoLine("");

  window.mfPersonal
    .getNote(item.id, mediaType)
    .then((note) => {
      field.value = note; // textarea.value nie interpretuje kodu HTML
      field.disabled = false;
      saveButton.disabled = false;
    })
    .catch(() => {
      status.textContent = "Nie udało się wczytać notatki.";
    });

  saveButton.addEventListener("click", async () => {
    saveButton.disabled = true; // blokada na czas zapisu
    status.textContent = "";
    try {
      await window.mfPersonal.setNote(item, mediaType, field.value);
      status.textContent = "Zapisano.";
    } catch (error) {
      status.textContent = "Nie udało się zapisać notatki. Sprawdź połączenie i spróbuj ponownie.";
    }
    saveButton.disabled = false;
  });

  section.append(field, saveButton, status);
  return section;
}

// Przycisk powrotu do listy
function createBackButton() {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "zamknij";
  button.textContent = "← Wróć";
  button.addEventListener("click", closeDetails);
  return button;
}

// Buduje zawartość ekranu szczegółów. Używamy textContent, żeby dane z zewnątrz nie mogły wstrzyknąć kodu.
function renderDetails(item, mediaType) {
  const wrapper = document.createDocumentFragment();
  const title = item.title || item.name; // film ma "title", serial ma "name"

  if (item.poster_path) {
    const img = document.createElement("img");
    img.className = "szczegoly-plakat";
    img.src = CONFIG.TMDB_IMG_URL + item.poster_path;
    img.alt = `Plakat: ${title}`;
    wrapper.appendChild(img);
  }

  // przycisk powrotu leży pod plakatem (a gdy plakatu brak, na samej górze)
  wrapper.appendChild(createBackButton());

  const heading = document.createElement("h2");
  heading.textContent = title;
  wrapper.appendChild(heading);

  const releaseDate = item.release_date || item.first_air_date;
  wrapper.appendChild(createInfoLine(`Premiera: ${formatReleaseDate(releaseDate)}`));

  // liczba sezonów i odcinków jest tylko w serialach
  if (mediaType === "tv") {
    wrapper.appendChild(
      createInfoLine(`Sezony: ${item.number_of_seasons ?? "?"}, odcinki: ${item.number_of_episodes ?? "?"}`)
    );
  }

  wrapper.appendChild(createInfoLine(`Kategoria wiekowa: ${getAgeRating(item)}`));

  wrapper.appendChild(createWatchedButton(item, mediaType));
  wrapper.appendChild(createRatingSection(item, mediaType));
  wrapper.appendChild(createNoteSection(item, mediaType));

  const overview = document.createElement("p");
  overview.textContent = item.overview || "Brak opisu w języku polskim.";
  wrapper.appendChild(overview);

  wrapper.appendChild(createCastSection(item));
  detailsContentElement.replaceChildren(wrapper);
}

// Otwiera ekran szczegółów i pobiera dane pozycji o podanym numerze i rodzaju
async function openDetails(id, mediaType) {
  detailsElement.hidden = false;
  // przycisk powrotu jest od razu, także na czas ładowania i przy błędzie
  detailsContentElement.replaceChildren(createBackButton());
  showDetailsMessage("Ładowanie...");
  try {
    const item = await fetchDetails(id, mediaType);
    showDetailsMessage("");
    renderDetails(item, mediaType);
  } catch (error) {
    showDetailsMessage(error.message);
  }
}

function closeDetails() {
  detailsElement.hidden = true;
  // sygnał dla widoku głównego, np. żeby odświeżył listę obejrzanych
  window.dispatchEvent(new Event("mf-szczegoly-zamkniete"));
}

// klawisz Escape też zamyka szczegóły (przydatne na komputerze)
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeDetails();
  }
});
