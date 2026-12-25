// Decyzja przy próbie założenia/połączenia konta — czysta logika, bez Firebase.
//
//  - konto anonimowe + e-mail już ma konto: logujemy się nowym kontem i
//    przenosimy dane z konta anonimowego (inaczej dane zostałyby w martwym UID),
//  - konto anonimowe + nowy e-mail: łączymy konta (ten sam UID, listy zostają),
//  - zalogowany + „Załóż konto”: nowe konto (a gdy e-mail zajęty, błąd obsługuje auth.js
//    z komunikatem „konto już istnieje, zaloguj się”),
//  - zalogowany + „Zaloguj się”: logowanie.
//
// Ładowany jako moduł; testy działają bez przeglądarki i bez Firebase.

export function decyzjaPrzyZalozeniu({ anonimowy, emailIstnieje, rejestracja }) {
  if (anonimowy && emailIstnieje) return "przeniesienie";
  if (anonimowy) return "polaczenie";
  return rejestracja ? "nowe-konto" : "logowanie";
}