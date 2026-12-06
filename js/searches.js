// Historia wyszukiwania zapisywana w Firestore, osobno dla każdego użytkownika.
// Dane leżą w: users/{id użytkownika}/searches/{zakodowany tytuł}
// Ładowany jako moduł, po js/firebase.js.

import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Tyle ostatnich wyszukiwań pokazujemy; starsze są usuwane z bazy
const MAX_SHOWN = 10;

// Zwraca identyfikator zalogowanego użytkownika albo zgłasza błąd
function getUserId() {
  const user = window.mfFirebase.auth.currentUser;
  if (!user) {
    throw new Error("Zaloguj się, aby korzystać z historii.");
  }
  return user.uid;
}

// Zapisuje wyszukiwany tytuł. Nazwa dokumentu zależy od tytułu (małymi literami),
// więc to samo wyszukiwanie nie powtarza się na liście, tylko wędruje na jej początek.
async function saveSearch(title) {
  const cleanTitle = title.trim().slice(0, 100);
  if (!cleanTitle) {
    return;
  }
  // encodeURIComponent usuwa ukośniki; prefiks "s_" chroni przed niedozwolonymi nazwami typu "."
  const id = "s_" + encodeURIComponent(cleanTitle.toLowerCase());
  await setDoc(doc(window.mfFirebase.db, "users", getUserId(), "searches", id), {
    title: cleanTitle,
    searchedAt: serverTimestamp()
  });
}

// Zwraca tytuły ostatnich wyszukiwań, od najnowszego
async function listSearches() {
  const uid = getUserId();
  const snapshot = await getDocs(collection(window.mfFirebase.db, "users", uid, "searches"));
  const sorted = snapshot.docs.sort(
    (a, b) => (b.data().searchedAt?.seconds ?? 0) - (a.data().searchedAt?.seconds ?? 0)
  );

  // porządkujemy bazę: starsze wpisy ponad limit usuwamy (błąd nie jest tu istotny)
  for (const old of sorted.slice(MAX_SHOWN)) {
    deleteDoc(old.ref).catch(() => {});
  }
  return sorted.slice(0, MAX_SHOWN).map((entry) => entry.data().title);
}

// Udostępniamy funkcje skryptom, które nie są modułami (np. app.js)
window.mfSearches = { save: saveSearch, list: listSearches };
