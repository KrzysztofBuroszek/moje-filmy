// Widok szczegółów filmu lub serialu: ekran nakłada się na listę, z przyciskiem powrotu.

const detailsElement = document.getElementById("szczegoly");
const detailsContentElement = document.getElementById("szczegoly-tresc");
const detailsMessageElement = document.getElementById("szczegoly-komunikat");
// dolny pasek z przyciskami (w zasięgu kciuka) i jego komunikat
const detailsBarElement = document.getElementById("szczegoly-pasek-przyciski");
const barMessageElement = document.getElementById("szczegoly-pasek-komunikat");

// Kraje sprawdzane w kolejności, gdy brakuje kategorii wiekowej dla Polski (najbliższe nam rynki)
const FALLBACK_COUNTRIES = ["DE", "CZ", "SK", "GB", "US"];

// Kategorie platform dostępności w kolejności prezentacji na ekranie szczegółów
const PROVIDER_CATEGORIES = [
  ["flatrate", "płatny streaming"],
  ["free", "darmowe"],
  ["ads", "z reklamami"],
  ["rent", "wynajem"],
  ["buy", "zakup"],
];

// Pokazuje komunikat w widoku szczegółów (ładowanie, błąd)
function showDetailsMessage(text) {
  detailsMessageElement.textContent = text;
  detailsMessageElement.hidden = !text;
}

// Pokazuje komunikat nad przyciskami w dolnym pasku (np. błąd zapisu), żeby był widoczny przy kciuku
function showBarMessage(text) {
  barMessageElement.textContent = text;
  barMessageElement.hidden = !text;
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

// Buduje tekst z platform dostępności w Polsce. Zwraca "brak danych", gdy TMDB
// nie ma danych dla Polski albo wszystkie kategorie są puste.
function formatWatchProviders(providers) {
  if (!providers) {
    return "brak danych";
  }

  const parts = [];
  for (const [key, label] of PROVIDER_CATEGORIES) {
    const names = (providers[key] || [])
      .map((provider) => provider.provider_name || provider.name)
      .filter((name) => name);
    if (names.length > 0) {
      parts.push(`${label}: ${names.join(", ")}`);
    }
  }

  return parts.length > 0 ? parts.join("; ") : "brak danych";
}

// Pobiera dane o platformach dostępności dla Polski (TMDB /watch/providers).
// Zwraca obiekt z TMDB albo null, gdy dla Polski nie ma danych.
async function fetchWatchProviders(id, mediaType) {
  if (!MEDIA_TYPES.includes(mediaType)) {
    throw new Error("Nieznany rodzaj pozycji.");
  }
  const data = await requestTmdb(`/${mediaType}/${encodeURIComponent(id)}/watch/providers`);
  return (data.results && data.results.PL) || null;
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
    button.textContent = "Obejrzane";
    button.classList.toggle("aktywny", watched);
    button.setAttribute("aria-pressed", String(watched));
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
      showBarMessage("");
    } catch (error) {
      showBarMessage("Nie udało się zapisać. Sprawdź połączenie i spróbuj ponownie.");
    }
    refreshLabel();
    button.disabled = false;
  });

  return button;
}

// Przycisk "Rodzina": dodaje pozycję do wspólnej listy rodzinnej albo ją stamtąd usuwa.
// Gdy nie ma listy rodzinnej, przycisk pozwala ją założyć albo dołączyć kodem:
// szczegóły zamyka się, a po zapisaniu ta sama pozycja trafia na listę rodzinną.
function createFamilyButton(item, mediaType) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "przycisk-obejrzane przycisk-rodzina";
  button.hidden = false;
  button.disabled = true;

  let hasFamily = false;
  let onList = false;
  let sprawdzanie = false;
  let proba = 0;

  const refreshLabel = () => {
    if (!hasFamily) {
      button.textContent = "Dołącz do rodziny";
      button.classList.remove("aktywny");
      button.setAttribute("aria-pressed", "false");
      return;
    }
    button.textContent = "Rodzina";
    button.classList.toggle("aktywny", onList);
    button.setAttribute("aria-pressed", String(onList));
  };

  const odblokuj = () => {
    button.hidden = false;
    button.disabled = false;
  };

  const sprawdz = () => {
    if (!window.mfFamily) {
      // moduł listy rodzinnej jeszcze się nie wczytał: poczekaj, ale nie chowaj przycisku
      if (sprawdzanie || proba >= 20) {
        hasFamily = false;
        refreshLabel();
        odblokuj();
        return;
      }
      sprawdzanie = true;
      proba += 1;
      button.disabled = true;
      setTimeout(() => {
        sprawdzanie = false;
        sprawdz();
      }, 1200);
      return;
    }

    sprawdzanie = true;
    window.mfFamily
      .get()
      .then((family) => {
        if (!family) {
          hasFamily = false;
          refreshLabel();
          odblokuj();
          return;
        }
        hasFamily = true;
        return window.mfFamily.hasItem(item.id, mediaType);
      })
      .then((onFamily) => {
        if (!hasFamily) return;
        onList = Boolean(onFamily);
        refreshLabel();
        odblokuj();
      })
      .catch(() => {
        // brak dostępu do listy rodzinnej: przycisk zostaje widoczny, a komunikat pojawi się przy kliknięciu
        hasFamily = false;
        refreshLabel();
        odblokuj();
      })
      .finally(() => {
        sprawdzanie = false;
      });
  };

  sprawdz();

  button.addEventListener("click", async () => {
    // brak listy: otwieramy ekran założenia/dołączenia z tą pozycją w kolejce
    if (!window.mfFamily) {
      showBarMessage("Lista rodzinna jest niedostępna. Odśwież stronę.");
      return;
    }
    if (!hasFamily) {
      if (typeof window.mfCloseDetails !== "function" || typeof window.mfOpenFamilyList !== "function") {
        showBarMessage("Nie udało się otworzyć listy rodzinnej. Odśwież stronę.");
        button.disabled = false;
        return;
      }
      window.mfPendingFamilyItem = { item, mediaType };
      button.disabled = true;
      window.mfCloseDetails();
      window.mfOpenFamilyList();
      return;
    }

    button.disabled = true; // blokada na czas zapisu
    try {
      if (onList) {
        await window.mfFamily.removeItem(item.id, mediaType);
      } else {
        await window.mfFamily.addItem(item, mediaType);
        // dodanie na listę rodzinną też usuwa pozycję z listy popularnej
        if (typeof window.mfHideMovie === "function") {
          window.mfHideMovie(mediaType, item.id);
        }
      }
      onList = !onList;
      showBarMessage("");
    } catch (error) {
      showBarMessage("Nie udało się zapisać na liście rodzinnej. Sprawdź połączenie i spróbuj ponownie.");
    }
    refreshLabel();
    button.disabled = false;
  });

  return button;
}

// Własna ocena chęci obejrzenia w skali 1-5, zapisywana na koncie (window.mfPersonal z js/personal.js).
// Leży w dolnym pasku, w zasięgu kciuka. Dotknięcie wybranej oceny jeszcze raz usuwa ją.
function createRatingSection(item, mediaType) {
  const section = document.createElement("section");
  section.className = "ocena-wlasna";

  const caption = document.createElement("p");
  caption.className = "pasek-podpis";
  caption.textContent = "Moja chęć obejrzenia: 1 = nie chcę, 5 = bardzo chcę";
  section.appendChild(caption);

  if (!window.mfPersonal) {
    caption.textContent = "Oceny są niedostępne. Odśwież stronę.";
    return section;
  }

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

  for (let value = 1; value <= 5; value++) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "ocena-przycisk";
    button.textContent = String(value);
    button.disabled = true; // odblokujemy po wczytaniu zapisanej oceny
    button.setAttribute("aria-label", `Ocena ${value} z 5`);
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
        showBarMessage("");
      } catch (error) {
        showBarMessage("Nie udało się zapisać oceny. Sprawdź połączenie i spróbuj ponownie.");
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
      caption.textContent = "Nie udało się wczytać oceny.";
    });

  section.appendChild(row);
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
  button.textContent = "Wróć";
  button.addEventListener("click", closeDetails);
  return button;
}

// Przycisk "Ukryj" w dolnym pasku szczegółów: usuwa pozycję z listy popularnej
// (ta sama logika co przycisk "Ukryj" na karcie). Po ukryciu zamyka szczegóły,
// żeby od razu zobaczyć, że pozycji nie ma na liście.
function createHideButton(item, mediaType) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "przycisk-obejrzane przycisk-ukryj";
  const title = item.title || item.name;
  button.textContent = "Ukryj";
  button.setAttribute("aria-label", `Ukryj "${title}" z listy popularnej`);
  button.addEventListener("click", () => {
    if (!window.confirm(`Czy na pewno chcesz ukryć "${title}" z listy popularnej?`)) {
      return;
    }
    if (typeof window.mfHideMovie === "function") {
      window.mfHideMovie(mediaType, item.id);
    }
    closeDetails();
  });
  return button;
}

// Dolny pasek w zasięgu kciuka: ocena chęci obejrzenia oraz przyciski Wróć, Obejrzane, Rodzina i Ukryj
function renderActionBar(item, mediaType) {
  const row = document.createElement("div");
  row.className = "pasek-rzad";
  row.append(
    createBackButton(),
    createWatchedButton(item, mediaType),
    createFamilyButton(item, mediaType),
    createHideButton(item, mediaType)
  );
  detailsBarElement.replaceChildren(createRatingSection(item, mediaType), row);
}

// Na czas ładowania i przy błędzie pasek ma tylko przycisk Wróć
function renderBackOnlyBar() {
  const row = document.createElement("div");
  row.className = "pasek-rzad";
  row.appendChild(createBackButton());
  detailsBarElement.replaceChildren(row);
}

// Buduje zawartość ekranu szczegółów. Używamy textContent, żeby dane z zewnętrznego źródła
// nie mogły wstrzyknąć kodu.
function renderDetails(item, mediaType, providers) {
  const wrapper = document.createDocumentFragment();
  const title = item.title || item.name; // film ma "title", serial ma "name"

  if (item.poster_path) {
    const img = document.createElement("img");
    img.className = "szczegoly-plakat";
    img.src = CONFIG.TMDB_IMG_URL + item.poster_path;
    img.alt = `Plakat: ${title}`;
    wrapper.appendChild(img);
  }

  const heading = document.createElement("h2");
  heading.textContent = title;
  wrapper.appendChild(heading);

  const releaseDate = item.release_date || item.first_air_date;
  wrapper.appendChild(createInfoLine(`Premiera: ${formatReleaseDate(releaseDate)}`));
  // informacja o platformach dla Polski od razu pod datą premiery
  wrapper.appendChild(createInfoLine(`Gdzie oglądać (Polska): ${formatWatchProviders(providers)}`));

  // liczba sezonów i odcinków jest tylko w serialach
  if (mediaType === "tv") {
    wrapper.appendChild(
      createInfoLine(`Sezony: ${item.number_of_seasons ?? "?"}, odcinki: ${item.number_of_episodes ?? "?"}`)
    );
  }

  wrapper.appendChild(createInfoLine(`Kategoria wiekowa: ${getAgeRating(item)}`));

  wrapper.appendChild(createNoteSection(item, mediaType));

  const overview = document.createElement("p");
  overview.textContent = item.overview || "Brak opisu w języku polskim.";
  wrapper.appendChild(overview);

  wrapper.appendChild(createCastSection(item));
  detailsContentElement.replaceChildren(wrapper);
  // przyciski (ocena, Wróć, Obejrzane) są w dolnym pasku, w zasięgu kciuka
  renderActionBar(item, mediaType);
}

// Otwiera ekran szczegółów i pobiera dane pozycji o podanym numerze i rodzaju
async function openDetails(id, mediaType) {
  detailsElement.hidden = false;
  detailsContentElement.replaceChildren();
  showBarMessage("");
  renderBackOnlyBar(); // Wróć jest od razu, także na czas ładowania i przy błędzie
  showDetailsMessage("Ładowanie...");
  try {
    const item = await fetchDetails(id, mediaType);
    let providers = null;
    try {
      providers = await fetchWatchProviders(id, mediaType);
    } catch (error) {
      providers = null; // brak danych o platformach nie blokuje szczegółów
    }
    showDetailsMessage("");
    renderDetails(item, mediaType, providers);
  } catch (error) {
    showDetailsMessage(error.message);
  }
}

function closeDetails() {
  detailsElement.hidden = true;
  // sygnał dla widoku głównego, np. żeby odświeżył listę obejrzanych
  window.dispatchEvent(new Event("mf-szczegoly-zamkniete"));
}

// przycisk w szczegółach (bez listy rodzinnej) potrzebuje sposobu zamknięcia szczegółów
window.mfCloseDetails = closeDetails;

// klawisz Escape też zamyka szczegóły (przydatne na komputerze)
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeDetails();
  }
});