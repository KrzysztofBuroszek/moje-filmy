// Historia obejrzanych pozycji zapisywana w Firestore, osobno dla każdego użytkownika.
// Dane leżą w: users/{id użytkownika}/watched/{rodzaj}_{numer z TMDb}
// Ładowany jako moduł, po js/firebase.js i js/auth.js.

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Zwraca odwołanie do dokumentu pozycji albo błąd, gdy nikt nie jest zalogowany
function getWatchedRef(id, mediaType) {
  const user = window.mfFirebase.auth.currentUser;
  if (!user) {
    throw new Error("Zaloguj się, aby korzystać z historii.");
  }
  // rodzaj w nazwie dokumentu, bo film i serial mogą mieć ten sam numer w TMDb
  return doc(window.mfFirebase.db, "users", user.uid, "watched", `${mediaType}_${id}`);
}

// Sprawdza, czy pozycja jest już w historii
async function isWatched(id, mediaType) {
  const snapshot = await getDoc(getWatchedRef(id, mediaType));
  return snapshot.exists();
}

// Dodaje pozycję do historii. Zapisujemy tytuł i plakat, żeby lista nie wymagała
// ponownego pytania TMDb o każdą pozycję.
async function markWatched(item, mediaType) {
  await setDoc(getWatchedRef(item.id, mediaType), {
    id: item.id,
    mediaType: mediaType,
    title: item.title || item.name || "",
    posterPath: item.poster_path || null,
    releaseDate: item.release_date || item.first_air_date || null,
    watchedAt: serverTimestamp()
  });
}

// Usuwa pozycję z historii
async function unmarkWatched(id, mediaType) {
  await deleteDoc(getWatchedRef(id, mediaType));
}

// Zwraca całą historię zalogowanego użytkownika, od ostatnio obejrzanych.
// Kształt pozycji jest taki sam jak z wyszukiwania, więc pasuje do kart na liście.
async function listWatched() {
  const user = window.mfFirebase.auth.currentUser;
  if (!user) {
    throw new Error("Zaloguj się, aby zobaczyć historię.");
  }
  const snapshot = await getDocs(collection(window.mfFirebase.db, "users", user.uid, "watched"));
  return snapshot.docs
    .map((entry) => entry.data())
    .sort((a, b) => (b.watchedAt?.seconds ?? 0) - (a.watchedAt?.seconds ?? 0))
    .map((entry) => ({
      id: entry.id,
      mediaType: entry.mediaType,
      title: entry.title,
      poster_path: entry.posterPath,
      date: entry.releaseDate || "",
      watchedAt: entry.watchedAt?.seconds ?? 0 // sekundy; potrzebne do kopii zapasowej
    }));
}

// Udostępniamy funkcje skryptom, które nie są modułami (np. details.js)
window.mfWatched = { isWatched, markWatched, unmarkWatched, listWatched };
