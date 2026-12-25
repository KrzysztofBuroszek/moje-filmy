// Test decyzji konta: połączenie z e-mailem vs przeniesienie przy istniejącym koncie.
//
// Uruchomienie: node tests/logika-konta.test.js
//
// logika-konta.js jest modułem ES, a package.json ma type: commonjs, więc
// Node wczytałby go jako CJS i zgłosił błąd składni. Czytamy tekst i ładujemy
// jako moduł przez adres danych — bez kopii plików.

const fs = require("fs");
const path = require("path");

function main() {
  const sciezka = path.join(__dirname, "..", "js", "logika-konta.js");
  return fs.promises.readFile(sciezka, "utf8")
    .then((kod) => import("data:text/javascript;base64," + Buffer.from(kod).toString("base64")))
    .then(({ decyzjaPrzyZalozeniu }) => {
      const przypadki = [
        { opis: "anonimowy + istniejący e-mail → przeniesienie danych", wejscie: { anonimowy: true, emailIstnieje: true, rejestracja: false }, chce: "przeniesienie" },
        { opis: "anonimowy + nowy e-mail → połączenie konta", wejscie: { anonimowy: true, emailIstnieje: false, rejestracja: false }, chce: "polaczenie" },
        { opis: "anonimowy + rejestracja + nowy e-mail → połączenie", wejscie: { anonimowy: true, emailIstnieje: false, rejestracja: true }, chce: "polaczenie" },
        { opis: "zalogowany + „Załóż konto” + nowy e-mail → nowe konto", wejscie: { anonimowy: false, emailIstnieje: false, rejestracja: true }, chce: "nowe-konto" },
        { opis: "zalogowany + „Zaloguj się” → logowanie", wejscie: { anonimowy: false, emailIstnieje: true, rejestracja: false }, chce: "logowanie" }
      ];

      const bledy = [];
      for (const przypadek of przypadki) {
        const chce = decyzjaPrzyZalozeniu(przypadek.wejscie);
        if (chce !== przypadek.chce) {
          bledy.push(`${przypadek.opis}: dostałem „${chce}”, chciałem „${przypadek.chce}”`);
        }
      }

      // Przeniesienie może dotyczyć wyłącznie konta anonimowego — nigdy zalogowanego,
      // żeby nie przepisać danych z jednego prawdziwego konta do drugiego.
      if (decyzjaPrzyZalozeniu({ anonimowy: false, emailIstnieje: true, rejestracja: false }) === "przeniesienie") {
        bledy.push("przeniesienie wybrano dla zalogowanego konta (to by utraciło dane)");
      }
      if (decyzjaPrzyZalozeniu({ anonimowy: false, emailIstnieje: false, rejestracja: true }) === "przeniesienie") {
        bledy.push("przeniesienie wybrano przy tworzeniu nowego konta");
      }

      if (bledy.length) {
        console.log("TEST LOGIKI KONTA: NIE POWIODŁÓW SIĘ");
        bledy.forEach((b) => console.log(" - " + b));
        process.exitCode = 1;
        return;
      }
      console.log(`TEST LOGIKI KONTA: OK — ${przypadki.length} przypadków zgodnie z oczekiwaniami`);
    })
    .catch((blad) => {
      console.log("TEST LOGIKI KONTA: NIE POWIODŁÓW SIĘ (błąd wczytywania):", blad.message);
      process.exitCode = 1;
    });
}

main();