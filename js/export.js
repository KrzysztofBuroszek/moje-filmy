// Kopia zapasowa: składa listy, historię i notatki zalogowanego użytkownika w jeden plik Markdown
// (np. do Obsidiana). Dane pobiera z modułów Firebase dopiero po kliknięciu, więc kolejność skryptów nie ma znaczenia.

const exportButton = document.getElementById("przycisk-eksport");
const exportMessage = document.getElementById("eksport-komunikat");
const exportResult = document.getElementById("eksport-wynik");
const exportShareButton = document.getElementById("eksport-udostepnij");
const exportDownloadButton = document.getElementById("eksport-pobierz");
const exportCopyButton = document.getElementById("eksport-kopiuj");

// Gotowa kopia: tekst i nazwa pliku (po przygotowaniu)
let exportText = "";
let exportFileName = "";

function showExportMessage(text) {
  exportMessage.textContent = text;
}

// Zamienia rodzaj z TMDb na słowo po polsku
function kindOf(mediaType) {
  return mediaType === "tv" ? "serial" : "film";
}

// Tytuł w jednej linii, bez znaków, które psułyby listę Markdown
function cleanTitle(title) {
  return String(title || "bez tytułu").replace(/\s+/g, " ").trim();
}

// Data w zapisie RRRR-MM-DD z sekund (czas lokalny)
function formatDay(seconds) {
  const date = new Date(seconds * 1000);
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// Zamienia notatkę na cytat Markdown, żeby wieloliniowy tekst nie rozbił struktury pliku
function quoteNote(note) {
  return note
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
}

// Dodaje sekcję tylko wtedy, gdy ma jakieś linie
function addSection(parts, heading, lines) {
  if (lines.length > 0) {
    parts.push(`## ${heading}\n\n${lines.join("\n")}`);
  }
}

// Składa cały plik Markdown z pobranych danych
function buildMarkdown({ watched, personal, pending, family, familyItems }) {
  const today = formatDay(Date.now() / 1000);
  const watchedKeys = new Set(watched.map((item) => `${item.mediaType}_${item.id}`));
  const parts = [`---\ntyp: kopia-moje-filmy\ndata: ${today}\n---\n\n# Seansik moje filmy: kopia z ${today}`];

  const want = personal
    .filter((item) => item.rating && !watchedKeys.has(`${item.mediaType}_${item.id}`))
    .sort((a, b) => b.rating - a.rating);
  addSection(parts, "Chcę zobaczyć", want.map(
    (item) => `- ${cleanTitle(item.title)} (${kindOf(item.mediaType)}) ★${item.rating}`
  ));

  addSection(parts, "Obejrzane", watched.map((item) => {
    const year = item.date ? `, ${item.date.slice(0, 4)}` : "";
    const when = item.watchedAt ? ` - obejrzano ${formatDay(item.watchedAt)}` : "";
    return `- ${cleanTitle(item.title)} (${kindOf(item.mediaType)}${year})${when}`;
  }));

  addSection(parts, "Oczekujące", pending.map(
    (item) => `- ${cleanTitle(item.title)} ★${item.rating}`
  ));

  if (family) {
    addSection(parts, `Lista rodzinna: ${cleanTitle(family.name)}`, familyItems.map(
      (item) => `- ${cleanTitle(item.title)} (${kindOf(item.mediaType)})`
    ));
  }

  const notes = personal.filter((item) => item.note);
  addSection(parts, "Notatki", notes.map(
    (item) => `### ${cleanTitle(item.title)} (${kindOf(item.mediaType)})\n\n${quoteNote(item.note)}\n`
  ));

  return parts.join("\n\n") + "\n";
}

// Pobiera dane z konta. Każda część jest osobna, żeby błąd jednej nie zablokował całej kopii.
async function collectData() {
  const loggedIn = window.mfFirebase && window.mfFirebase.auth.currentUser;
  if (!loggedIn) {
    throw new Error("Zaloguj się, aby przygotować kopię.");
  }
  const safe = (promise, fallback) => promise.catch(() => fallback);

  const [watched, personal, pending, family] = await Promise.all([
    window.mfWatched ? window.mfWatched.listWatched() : [],
    window.mfPersonal ? window.mfPersonal.listAllPersonal() : [],
    window.mfPending ? safe(window.mfPending.list(), []) : [],
    window.mfFamily ? safe(window.mfFamily.get(), null) : null,
  ]);
  const familyItems = family ? await safe(window.mfFamily.listItems(), []) : [];
  return { watched, personal, pending, family, familyItems };
}

// Przygotowuje kopię i pokazuje przyciski do udostępnienia, pobrania i skopiowania
async function prepareExport() {
  exportButton.disabled = true;
  exportResult.hidden = true;
  showExportMessage("Przygotowuję kopię...");
  try {
    exportText = buildMarkdown(await collectData());
    exportFileName = `seansik-moje-filmy-kopia-${formatDay(Date.now() / 1000)}.md`;
    // udostępnianie plików jest dostępne w Safari na iPhonie; gdzie go nie ma, zostaje pobieranie
    const testFile = new File([exportText], exportFileName, { type: "text/plain" });
    exportShareButton.hidden = !(navigator.canShare && navigator.canShare({ files: [testFile] }));
    exportResult.hidden = false;
    showExportMessage("Kopia gotowa. Wybierz, co z nią zrobić.");
  } catch (error) {
    showExportMessage(error.message || "Nie udało się przygotować kopii. Spróbuj ponownie.");
  }
  exportButton.disabled = false;
}

// Menu "Udostępnij" systemu: stąd plik trafia do Plików albo prosto do Obsidiana
async function shareExport() {
  try {
    const file = new File([exportText], exportFileName, { type: "text/plain" });
    await navigator.share({ files: [file] });
  } catch (error) {
    // AbortError to zamknięcie menu przez użytkownika, nie błąd
    if (error.name !== "AbortError") {
      showExportMessage("Nie udało się udostępnić. Spróbuj pobrać plik.");
    }
  }
}

function downloadExport() {
  const blob = new Blob([exportText], { type: "text/markdown" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = exportFileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

async function copyExport() {
  try {
    await navigator.clipboard.writeText(exportText);
    showExportMessage("Skopiowano. Wklej tekst do nowej notatki w Obsidianie.");
  } catch (error) {
    showExportMessage("Nie udało się skopiować. Spróbuj pobrać plik.");
  }
}

exportButton.addEventListener("click", prepareExport);
exportShareButton.addEventListener("click", shareExport);
exportDownloadButton.addEventListener("click", downloadExport);
exportCopyButton.addEventListener("click", copyExport);
