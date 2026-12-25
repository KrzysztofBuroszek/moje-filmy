// Mock modułu Firebase Auth używany w testach.
// Zastępuje oficjalny SDK z gstatic i udaje użytkowników w pamięci, żeby można
// było przetestować łączenie konta anonimowego z e-mailem bez projektu Firebase.
//
// Stan: window.__mfAuth = { uzytkownicy: { email: { uid, email, hasło } }, aktualny: UID|null }

const uzytkownicy = new Map(); // email -> { uid, email, haslo }
let aktywnyObiekt = null; // obiekt zalogowanego użytkownika (także anonimowego)
const listenerzy = new Set();

// Ekspozycja dla testów i debugowania
window.__mfAuth = {
  uzytkownicy,
  get aktualny() { return aktywnyObiekt ? aktywnyObiekt.uid : null; },
  get obiekt() { return aktywnyObiekt; }
};

function zapamietaj(email, haslo, uid) {
  uzytkownicy.set(email, { uid, email, haslo });
  return uzytkownicy.get(email);
}

function zaloguj(uzupelniany) {
  aktywnyObiekt = uzupelniany;
  listenerzy.forEach((listener) => listener(uzupelniany));
  return uzupelniany;
}

function wyloguj() {
  aktywnyObiekt = null;
  listenerzy.forEach((listener) => listener(null));
}

function obecny() {
  return aktywnyObiekt;
}

function nowyUid() {
  return "uid-" + Math.random().toString(36).slice(2, 10);
}

export function onAuthStateChanged(auth, listener) {
  listenerzy.add(listener);
  listener(obecny());
  return () => listenerzy.delete(listener);
}

export function signInAnonymously() {
  const uzytkownik = { uid: "anon-1", email: null, isAnonymous: true };
  zaloguj(uzytkownik);
  return Promise.resolve({ user: uzytkownik });
}

export function signInWithEmailAndPassword(auth, email, haslo) {
  const zarejestrowany = uzytkownicy.get(email);
  if (!zarejestrowany || zarejestrowany.haslo !== haslo) {
    return Promise.reject({ code: "auth/user-not-found" });
  }
  return Promise.resolve(zaloguj(zarejestrowany));
}

export function createUserWithEmailAndPassword(auth, email, haslo) {
  if (uzytkownicy.has(email)) return Promise.reject({ code: "auth/email-already-in-use" });
  const utworzone = zapamietaj(email, haslo, nowyUid());
  return Promise.resolve(zaloguj(utworzone));
}

export function linkWithCredential(auth, credential) {
  // credential to obiekt { email, password } od EmailAuthProvider.credential
  const email = credential.email;
  if (uzytkownicy.has(email)) return Promise.reject({ code: "auth/email-already-in-use" });
  const uzupelniany = { uid: obecny().uid, email, isAnonymous: false };
  uzytkownicy.set(email, { ...uzupelniany, haslo: credential.password });
  return Promise.resolve(zaloguj(uzupelniany));
}

export function signOut() {
  wyloguj();
  return Promise.resolve();
}

export function sendPasswordResetEmail() {
  return Promise.resolve();
}

export function reauthenticateWithCredential() {
  return Promise.resolve();
}

export function updatePassword() {
  return Promise.resolve();
}

export const EmailAuthProvider = {
  credential: (email, password) => ({ email, password })
};

// Dla testów: dostęp do magazynu użytkowników
export function __uzytkownicy() {
  return Object.fromEntries(uzytkownicy);
}

// Konta zasadzone przez test przed startem strony (addInitScript)
if (typeof window !== "undefined" && window.__MOCK_AUTH_USERS) {
  for (const [email, dane] of Object.entries(window.__MOCK_AUTH_USERS)) {
    uzytkownicy.set(email, { uid: dane.uid, email, haslo: dane.haslo });
  }
}

// Testy: start zalogowany na koncie (symulacja powrotu do przeglądarki)
if (typeof window !== "undefined" && window.__MOCK_AUTH_START) {
  const dane = window.__MOCK_AUTH_USERS?.[window.__MOCK_AUTH_START];
  if (dane) aktywnyObiekt = { uid: dane.uid, email: window.__MOCK_AUTH_START, isAnonymous: false };
}

// getAuth zwraca stabilny obiekt, który reszta kodu traktuje jak auth
let instancja = null;
export function getAuth() {
  if (!instancja) {
    instancja = {
      get currentUser() { return aktywnyObiekt; }
    };
  }
  return instancja;
}