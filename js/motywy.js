/* Wybór motywu interfejsu.
   Classic to bez zmian; Miejski seans, Stone i CityRT podmieniają zmienne CSS
   przez data-theme na <html>. Wybór zapamiętujemy w localStorage. */
const MOTYWA_KLASYCZNY = "klasyczny";
const MOTYW_MIESTSKI = "miejski-seans";
const MOTYW_STONE = "stone";
const MOTYW_CITYRT = "cityrt";
const KLUCZ_MOTYWU = "mf-theme";
const MOTYWY = {
  [MOTYWA_KLASYCZNY]: "Classic",
  [MOTYW_MIESTSKI]: "Miejski seans",
  [MOTYW_STONE]: "Stone",
  [MOTYW_CITYRT]: "CityRT",
};
const KOLORY_PASKA = {
  [MOTYW_MIESTSKI]: "#F6F8FB",
  [MOTYW_STONE]: "#F4F1EA",
  [MOTYW_CITYRT]: "#F3EDE0",
};

const kolorPaska = document.querySelector('meta[name="theme-color"]');

function zastosujMotyw(nazwa, zapisz) {
  if (!MOTYWY[nazwa]) return;

  const html = document.documentElement;
  if (nazwa === MOTYWA_KLASYCZNY) {
    html.removeAttribute("data-theme");
  } else {
    html.setAttribute("data-theme", nazwa);
  }

  if (zapisz !== false) {
    try {
      localStorage.setItem(KLUCZ_MOTYWU, nazwa);
    } catch (e) {
      /* np. tryb prywatny bez dostępu do localStorage – motyw działa bez zapisu */
    }
  }

  document.querySelectorAll("[data-theme-wybor]").forEach((przycisk) => {
    przycisk.setAttribute("aria-pressed", przycisk.dataset.themeWybor === nazwa ? "true" : "false");
  });

  if (kolorPaska) {
    kolorPaska.setAttribute("content", KOLORY_PASKA[nazwa] || "#1e1e1e");
  }
}

document.addEventListener("click", (event) => {
  const przycisk = event.target.closest("[data-theme-wybor]");
  if (!przycisk) return;
  event.preventDefault();
  zastosujMotyw(przycisk.dataset.themeWybor, true);
});

// Inicjalizacja po ponownym wejściu: motyw ma być widoczny od pierwszego renderu.
try {
  zastosujMotyw(localStorage.getItem(KLUCZ_MOTYWU) || MOTYWA_KLASYCZNY, false);
} catch (e) {
  zastosujMotyw(MOTYWA_KLASYCZNY, false);
}