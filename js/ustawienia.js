// Panel ustawień konta: zębatka w nagłówku otwiera panel z adresem e-mail
// i przyciskami: O aplikacji, Zmień hasło i Wyloguj.
// Ładowany jako moduł, po js/auth.js.

const przyciskUstawien = document.getElementById("ustawienia");
const panelUstawien = document.getElementById("panel-ustawien");

if (przyciskUstawien && panelUstawien) {
  function pokazPanel() {
    panelUstawien.hidden = false;
    przyciskUstawien.setAttribute("aria-expanded", "true");
    const pierwszyPrzycisk = panelUstawien.querySelector("button");
    if (pierwszyPrzycisk) pierwszyPrzycisk.focus();
  }

  function ukryjPanel(przywrocFocus) {
    if (panelUstawien.hidden) return;
    panelUstawien.hidden = true;
    przyciskUstawien.setAttribute("aria-expanded", "false");
    if (przywrocFocus) przyciskUstawien.focus();
  }

  przyciskUstawien.addEventListener("click", function (zdarzenie) {
    zdarzenie.stopPropagation();
    if (panelUstawien.hidden) pokazPanel();
    else ukryjPanel(false);
  });

  // Klik poza panelem zamyka go.
  document.addEventListener("click", function (zdarzenie) {
    if (panelUstawien.hidden) return;
    if (panelUstawien.contains(zdarzenie.target) || przyciskUstawien.contains(zdarzenie.target)) return;
    ukryjPanel(false);
  });

  // Po wyborze motywu zamykamy panel, żeby zmiana była widoczna na stronie.
  panelUstawien.addEventListener("click", function (zdarzenie) {
    if (zdarzenie.target.closest("[data-theme-wybor]")) ukryjPanel(true);
  });

  // Esc zamyka panel i wraca do zębatki.
  document.addEventListener("keydown", function (zdarzenie) {
    if (zdarzenie.key === "Escape" && !panelUstawien.hidden) {
      ukryjPanel(true);
    }
  });

  // Po wylogowaniu lub zmianie konta panel nie może zostać otwarty.
  window.addEventListener("mf-konto-zmienione", function () {
    ukryjPanel(false);
  });
}