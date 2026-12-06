// Logowanie użytkowników przez Firebase Authentication (e-mail i hasło):
// logowanie, zakładanie konta, wylogowanie, przypomnienie i zmiana hasła.
// Ładowany jako moduł, po js/firebase.js.

import {
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  EmailAuthProvider,
  reauthenticateWithCredential,
  updatePassword
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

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
    wykonaj(signInWithEmailAndPassword);
  });
  przyciskZaloz.addEventListener("click", function () {
    wykonaj(createUserWithEmailAndPassword);
  });
  przyciskWyloguj.addEventListener("click", function () {
    signOut(window.mfFirebase.auth);
  });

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
      napisUzytkownik.textContent = uzytkownik.email;
      ustawKomunikat(komunikat, "");
    } else {
      ekranLogowania.hidden = false;
      formularz.hidden = false;
      paskiKonta.hidden = true;
      napisUzytkownik.textContent = "";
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
