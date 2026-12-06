// Logowanie użytkowników przez Firebase Authentication (e-mail i hasło).
// Ładowany jako moduł, po js/firebase.js.

import {
  onAuthStateChanged,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

// Elementy strony
const ekranLogowania = document.getElementById("logowanie");
const napisLadowanie = document.getElementById("logowanie-ladowanie");
const formularz = document.getElementById("formularz-logowania");
const poleEmail = document.getElementById("logowanie-email");
const poleHaslo = document.getElementById("logowanie-haslo");
const przyciskZaloguj = document.getElementById("przycisk-zaloguj");
const przyciskZaloz = document.getElementById("przycisk-zaloz");
const komunikat = document.getElementById("logowanie-komunikat");
const paskiKonta = document.getElementById("konto");
const napisUzytkownik = document.getElementById("uzytkownik");
const przyciskWyloguj = document.getElementById("wyloguj");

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

// Blokuje przyciski na czas zapytania, żeby nie wysłać go dwa razy
function ustawZajety(zajety) {
  przyciskZaloguj.disabled = zajety;
  przyciskZaloz.disabled = zajety;
}

// Odczytuje i sprawdza dane z formularza; zwraca null, gdy są błędne
function pobierzDane() {
  const email = poleEmail.value.trim();
  const haslo = poleHaslo.value;
  if (!email || !haslo) {
    komunikat.textContent = "Wpisz e-mail i hasło.";
    return null;
  }
  return { email: email, haslo: haslo };
}

// Wspólna obsługa logowania i zakładania konta
async function wykonaj(akcja) {
  komunikat.textContent = "";
  const dane = pobierzDane();
  if (!dane) return;
  ustawZajety(true);
  try {
    await akcja(window.mfFirebase.auth, dane.email, dane.haslo);
    poleHaslo.value = "";
  } catch (blad) {
    komunikat.textContent = opiszBlad(blad);
  } finally {
    ustawZajety(false);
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

  // Reaguje na każdą zmianę: zalogowanie, wylogowanie, powrót na stronę
  onAuthStateChanged(window.mfFirebase.auth, function (uzytkownik) {
    napisLadowanie.hidden = true;
    if (uzytkownik) {
      ekranLogowania.hidden = true;
      paskiKonta.hidden = false;
      napisUzytkownik.textContent = uzytkownik.email;
    } else {
      ekranLogowania.hidden = false;
      formularz.hidden = false;
      paskiKonta.hidden = true;
      napisUzytkownik.textContent = "";
    }
    // Informujemy resztę aplikacji, że zmieniło się konto (np. żeby nie zostały dane poprzedniej osoby)
    window.dispatchEvent(new Event("mf-konto-zmienione"));
  });
}

start();
