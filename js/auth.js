// Logowanie użytkowników przez Firebase Authentication (e-mail i hasło):
// logowanie, zakładanie konta, wylogowanie, przypomnienie i zmiana hasła.
// Ładowany jako moduł, po js/firebase.js.

import {
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInAnonymously,
  linkWithCredential,
  signOut,
  sendPasswordResetEmail,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { przeniesDane } from "./migracja.js";
import { decyzjaPrzyZalozeniu } from "./logika-konta.js";

// Elementy strony: ekran logowania
const ekranLogowania = document.getElementById("logowanie");
const napisLadowanie = document.getElementById("logowanie-ladowanie");
const formularz = document.getElementById("formularz-logowania");
const poleEmail = document.getElementById("logowanie-email");
const poleHaslo = document.getElementById("logowanie-haslo");
const przyciskZaloguj = document.getElementById("przycisk-zaloguj");
const przyciskZaloz = document.getElementById("przycisk-zaloz");
const przyciskZapomnialem = document.getElementById("przycisk-zapomnialem");
const komunikat = document.getElementById("logowanie-komunikat");

// Elementy strony: pasek konta w nagłówku
const paskiKonta = document.getElementById("konto");
const napisUzytkownik = document.getElementById("uzytkownik");
const przyciskZmienHaslo = document.getElementById("zmien-haslo");
const przyciskWyloguj = document.getElementById("wyloguj");
const przyciskZalozKonto = document.getElementById("przycisk-zaloz-konto");
const przyciskAnuluj = document.getElementById("przycisk-anuluj");
const przyciskUdostepnij = document.getElementById("udostepnij");

// Tryb „Załóż konto” (otwiera ekran logowania w trybie rejestracji)
let trybZalozenia = false;

// Elementy strony: ekran zmiany hasła
const panelHasla = document.getElementById("zmiana-hasla");
const formularzHasla = document.getElementById("formularz-zmiany-hasla");
const poleHasloObecne = document.getElementById("haslo-obecne");
const poleHasloNowe = document.getElementById("haslo-nowe");
const poleHasloPowtorz = document.getElementById("haslo-nowe-powtorz");
const przyciskZapiszHaslo = document.getElementById("przycisk-zapisz-haslo");
const przyciskZamknijHaslo = document.getElementById("przycisk-zamknij-haslo");
const komunikatHasla = document.getElementById("zmiana-hasla-komunikat");

// Pokazuje komunikat: domyślnie jako błąd (czerwony), a z udany=true jako powodzenie (zielony)
function ustawKomunikat(element, tekst, udany) {
  if (!element) return; // starsza wersja strony może nie mieć tego elementu
  element.textContent = tekst;
  element.classList.toggle("udany", Boolean(udany));
}

// Zamiana kodów błędów Firebase na zrozumiałe komunikaty
function opiszBlad(blad) {
  switch (blad.code) {
    case "auth/invalid-email":
      return "Niepoprawny adres e-mail.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Błędny e-mail lub hasło.";
    case "auth/email-already-in-use":
      return "Konto z tym adresem już istnieje. Zaloguj się.";
    case "auth/weak-password":
      return "Hasło jest za słabe (minimum 6 znaków).";
    case "auth/too-many-requests":
      return "Zbyt wiele prób. Spróbuj za chwilę.";
    case "auth/network-request-failed":
      return "Brak połączenia z internetem.";
    default:
      return "Coś poszło nie tak. Spróbuj ponownie.";
  }
}

// Blokuje przyciski logowania na czas zapytania, żeby nie wysłać go dwa razy
function ustawZajety(zajety) {
  przyciskZaloguj.disabled = zajety;
  przyciskZaloz.disabled = zajety;
  if (przyciskZapomnialem) przyciskZapomnialem.disabled = zajety;
}

// Odczytuje i sprawdza dane z formularza; zwraca null, gdy są błędne
function pobierzDane() {
  const email = poleEmail.value.trim();
  const haslo = poleHaslo.value;
  if (!email || !haslo) {
    ustawKomunikat(komunikat, "Wpisz e-mail i hasło.");
    return null;
  }
  return { email: email, haslo: haslo };
}

// Wspólna obsługa logowania i zakładania konta
async function wykonaj(akcja) {
  ustawKomunikat(komunikat, "");
  const dane = pobierzDane();
  if (!dane) return;
  ustawZajety(true);
  try {
    await akcja(window.mfFirebase.auth, dane.email, dane.haslo);
    poleHaslo.value = "";
  } catch (blad) {
    ustawKomunikat(komunikat, opiszBlad(blad));
  } finally {
    ustawZajety(false);
  }
}

// Logowanie albo zakładanie konta. Na koncie anonimowym (konto na próbę):
//  - łączymy je z nowym e-mailem (ten sam UID, więc listy zostają na miejscu);
//  - jeśli e-mail już ma konto, logujemy się nim i przenosimy dane z konta
//    anonimowego (kopiujemy listy, oceny, oczekujące i historię, potem kasujemy
//    dane konta anonimowego).
async function zalogujLubZaloz(auth, email, haslo) {
  const obecny = auth.currentUser;
  if (obecny && obecny.isAnonymous) {
    try {
      await linkWithCredential(obecny, EmailAuthProvider.credential(email, haslo));
      return;
    } catch (blad) {
      if (blad.code !== "auth/email-already-in-use") throw blad;
      const staryUid = obecny.uid;
      const decyzja = decyzjaPrzyZalozeniu({ anonimowy: true, emailIstnieje: true, rejestracja: trybZalozenia });
      if (decyzja !== "przeniesienie") throw blad;
      await signInWithEmailAndPassword(auth, email, haslo);
      await przeniesDane(staryUid, auth.currentUser.uid);
      // odświeżamy listy, które app wczytała dla nowego konta przed kopiowaniem
      window.dispatchEvent(new Event("mf-konto-zmienione"));
      return;
    }
  }
  if (trybZalozenia) {
    await createUserWithEmailAndPassword(auth, email, haslo);
  } else {
    await signInWithEmailAndPassword(auth, email, haslo);
  }
}

// "Nie pamiętam hasła": Firebase wysyła na podany adres e-mail link do ustawienia nowego hasła
async function wyslijLinkResetu() {
  ustawKomunikat(komunikat, "");
  const email = poleEmail.value.trim();
  if (!email) {
    ustawKomunikat(komunikat, "Wpisz swój e-mail, a potem kliknij „Nie pamiętam hasła”.");
    return;
  }
  ustawZajety(true);
  try {
    await sendPasswordResetEmail(window.mfFirebase.auth, email);
    ustawKomunikat(komunikat, "Jeśli konto istnieje, wysłaliśmy e-mail z linkiem do nowego hasła. Sprawdź też folder ze spamem.", true);
  } catch (blad) {
    ustawKomunikat(komunikat, opiszBlad(blad));
  } finally {
    ustawZajety(false);
  }
}

// Czyści pola i komunikat ekranu zmiany hasła
function wyczyscPanelHasla() {
  if (formularzHasla) formularzHasla.reset();
  ustawKomunikat(komunikatHasla, "");
}

// Zmiana hasła zalogowanego użytkownika. Firebase wymaga świeżego potwierdzenia obecnym hasłem.
async function zmienHaslo() {
  const uzytkownik = window.mfFirebase.auth.currentUser;
  const obecne = poleHasloObecne.value;
  const nowe = poleHasloNowe.value;
  ustawKomunikat(komunikatHasla, "");

  if (!uzytkownik) return;
  if (!obecne || !nowe || !poleHasloPowtorz.value) {
    ustawKomunikat(komunikatHasla, "Wypełnij wszystkie pola.");
    return;
  }
  if (nowe.length < 6) {
    ustawKomunikat(komunikatHasla, "Nowe hasło musi mieć co najmniej 6 znaków.");
    return;
  }
  if (nowe !== poleHasloPowtorz.value) {
    ustawKomunikat(komunikatHasla, "Nowe hasła nie są takie same.");
    return;
  }
  if (nowe === obecne) {
    ustawKomunikat(komunikatHasla, "Nowe hasło musi się różnić od obecnego.");
    return;
  }

  przyciskZapiszHaslo.disabled = true;
  try {
    const dane = EmailAuthProvider.credential(uzytkownik.email, obecne);
    await reauthenticateWithCredential(uzytkownik, dane);
    await updatePassword(uzytkownik, nowe);
    formularzHasla.reset();
    ustawKomunikat(komunikatHasla, "Hasło zostało zmienione.", true);
  } catch (blad) {
    const zleObecneHaslo = blad.code === "auth/invalid-credential" || blad.code === "auth/wrong-password";
    ustawKomunikat(komunikatHasla, zleObecneHaslo ? "Obecne hasło jest błędne." : opiszBlad(blad));
  } finally {
    przyciskZapiszHaslo.disabled = false;
  }
}

function start() {
  // Jeśli Firebase się nie wczytał, mówimy o tym zamiast zostawiać pusty ekran
  if (!window.mfFirebase) {
    napisLadowanie.textContent = "Nie udało się połączyć z Firebase. Odśwież stronę.";
    return;
  }

  formularz.addEventListener("submit", function (zdarzenie) {
    zdarzenie.preventDefault();
    // „Zaloguj się” nigdy nie tworzy konta; na koncie anonimowym próbuje je
    // połączyć z e-mailem, a gdy e-mail już istnieje - przenosi dane
    trybZalozenia = false;
    wykonaj(zalogujLubZaloz);
  });
  przyciskZaloz.addEventListener("click", function () {
    trybZalozenia = true;
    wykonaj(zalogujLubZaloz);
  });
  przyciskWyloguj.addEventListener("click", function () {
    signOut(window.mfFirebase.auth);
  });

  // Konto na próbę: jeśli nikt nie jest zalogowany, tworzymy anonimowe konto,
  // żeby listy, oceny i oczekujące trafiały do bazy od razu. Użytkownik może
  // je później połączyć z e-mailem (to samo konto i UID) albo, gdy e-mail
  // już ma konto, przenieść tam dane.
  // W testach (localhost, ?test=1, strona moje-filmy-test) nie tworzymy
  // anonimowego konta, żeby testy nie zależały od bazy użytkowników.
  const jestTest =
    new URLSearchParams(location.search).has("test") ||
    location.pathname.indexOf("moje-filmy-test") !== -1 ||
    location.hostname === "127.0.0.1" ||
    location.hostname === "localhost";
  // ?anon=1 pozwala przetestować konto anonimowe także na localhost
  const moznaAnonimowo = !jestTest || new URLSearchParams(location.search).has("anon");

  if (moznaAnonimowo && !window.mfFirebase.auth.currentUser) {
    signInAnonymously(window.mfFirebase.auth).catch(function (blad) {
      // np. logowanie anonimowe wyłączone w konsoli Firebase: zostaje ekran logowania
      console.error("Nie udało się utworzyć konta anonimowego:", blad);
      ustawKomunikat(komunikat, "Konto na próbę jest niedostępne. Zaloguj się lub załóż konto.");
    });
  }

  // Przycisk „Załóż konto” w panelu ustawień: pokazuje ekran logowania
  // w trybie rejestracji (nawet jeśli jesteśmy na koncie anonimowym).
  if (przyciskZalozKonto) {
    przyciskZalozKonto.addEventListener("click", function () {
      trybZalozenia = true;
      ekranLogowania.hidden = false;
      formularz.hidden = false;
      napisLadowanie.hidden = true;
      // Na koncie anonimowym warto dać wyraźną informację i sposób powrotu:
      // podanie cudzego e-maila nie może przypadkiem przenieść danych
      const uzytkownikAnonimowy = window.mfFirebase.auth.currentUser && window.mfFirebase.auth.currentUser.isAnonymous;
      if (uzytkownikAnonimowy) {
        ustawKomunikat(komunikat, "Jesteś na koncie próbnym. Podaj swój e-mail, żeby go połączyć. Jeśli ten e-mail ma już konto, dane z konta próbnego zostaną przeniesione na nie. Możesz wrócić, nie podając e-maila.", true);
        if (przyciskAnuluj) przyciskAnuluj.hidden = false;
      } else {
        ustawKomunikat(komunikat, "Załóż konto. Twoje listy zostaną przeniesione na nowe konto.", true);
        if (przyciskAnuluj) przyciskAnuluj.hidden = true;
      }
      if (poleEmail) poleEmail.focus();
    });
  }

  // „Udostępnij”: wysyła link do aplikacji (Web Share API lub schowek)
  if (przyciskUdostepnij) {
    przyciskUdostepnij.addEventListener("click", async function () {
      const url = location.href;
      try {
        if (navigator.share && navigator.canShare) {
          await navigator.share({ title: "Seansik moje filmy", text: "Zobacz moje filmy i seriale", url });
        } else {
          await navigator.clipboard.writeText(url);
          ustawKomunikat(komunikat, "Skopiowano link do schowka.", true);
        }
      } catch (blad) {
        if (blad.name !== "AbortError") {
          ustawKomunikat(komunikat, "Nie udało się udostępnić linku.", true);
        }
      }
    });
  }

  // „Wróć do konta próbnego”: zamyka ekran logowania bez łączenia konta
  if (przyciskAnuluj) {
    przyciskAnuluj.addEventListener("click", function () {
      ekranLogowania.hidden = true;
      formularz.hidden = true;
      trybZalozenia = false;
      ustawKomunikat(komunikat, "");
      if (przyciskAnuluj) przyciskAnuluj.hidden = true;
    });
  }

  // Przypomnienie i zmiana hasła to dodatki: gdyby strona była w starszej wersji
  // (bez ich elementów), logowanie i tak ma działać
  try {
    przyciskZapomnialem.addEventListener("click", wyslijLinkResetu);
    przyciskZmienHaslo.addEventListener("click", function () {
      wyczyscPanelHasla();
      panelHasla.hidden = false;
    });
    przyciskZamknijHaslo.addEventListener("click", function () {
      panelHasla.hidden = true;
      wyczyscPanelHasla();
    });
    formularzHasla.addEventListener("submit", function (zdarzenie) {
      zdarzenie.preventDefault();
      zmienHaslo();
    });
  } catch (blad) {
    console.error("Nie udało się podłączyć obsługi hasła:", blad);
  }

  // Reaguje na każdą zmianę: zalogowanie, wylogowanie, powrót na stronę
  onAuthStateChanged(window.mfFirebase.auth, function (uzytkownik) {
    napisLadowanie.hidden = true;
    if (panelHasla) panelHasla.hidden = true;
    wyczyscPanelHasla();
    if (uzytkownik) {
      ekranLogowania.hidden = true;
      paskiKonta.hidden = false;
      // Konto anonimowe pokazujemy jako „Konto na próbę”, bez e-maila
      napisUzytkownik.textContent = uzytkownik.isAnonymous ? "Konto na próbę" : uzytkownik.email;
      // Na koncie anonimowym nie ma hasła ani czego logować (wylogowanie
      // porzuciłoby dane konta próbnego), więc chowamy te przyciski
      if (przyciskZmienHaslo) przyciskZmienHaslo.hidden = uzytkownik.isAnonymous;
      if (przyciskWyloguj) przyciskWyloguj.hidden = uzytkownik.isAnonymous;
      // „Załóż konto” tylko na koncie próbnym (anonimowym); na koncie e-mail
      // niepotrzebne, bo użytkownik już ma konto
      if (przyciskZalozKonto) przyciskZalozKonto.hidden = !uzytkownik.isAnonymous;
      if (przyciskAnuluj) przyciskAnuluj.hidden = true;
      ustawKomunikat(komunikat, "");
    } else {
      ekranLogowania.hidden = false;
      formularz.hidden = false;
      paskiKonta.hidden = true;
      napisUzytkownik.textContent = "";
      trybZalozenia = false;
      if (przyciskAnuluj) przyciskAnuluj.hidden = true;
      if (przyciskZalozKonto) przyciskZalozKonto.hidden = true;
      if (przyciskZmienHaslo) przyciskZmienHaslo.hidden = false;
      if (przyciskWyloguj) przyciskWyloguj.hidden = false;
    }
    // Informujemy resztę aplikacji, że zmieniło się konto (np. żeby nie zostały dane poprzedniej osoby)
    window.dispatchEvent(new Event("mf-konto-zmienione"));
  });

  // Jeśli nic się nie wydarzy, nie zostawiamy użytkownika z samym napisem „Sprawdzam…”
  setTimeout(function () {
    if (!napisLadowanie.hidden) {
      napisLadowanie.textContent =
        "Logowanie nie odpowiada. Odśwież stronę. Jeśli to nie pomoże, sprawdź, czy wszystkie pliki z ostatniej wersji są wgrane.";
    }
  }, 10000);
}

start();
