// Lista "Oczekujące": tytuły, których jeszcze nie ma w bazie TMDb, zapisywane w Firestore
// osobno dla każdego użytkownika.
// Dane leżą w: users/{id użytkownika}/pending/{zakodowany tytuł}
// Ładowany jako moduł, po js/firebase.js.

import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Zwraca identyfikator zalogowanego użytkownika albo zgłasza błąd
function getUserId() {
  const user = window.mfFirebase.auth.currentUser;
  if (!user) {
    throw new Error("Zaloguj się, aby korzystać z listy oczekujących.");
  }
  return user.uid;
}

// Zamienia tytuł na nazwę dokumentu. Małe litery sprawiają, że ten sam tytuł nie powtarza się;
// encodeURIComponent usuwa ukośniki, a prefiks "p_" chroni przed niedozwolonymi nazwami typu ".".
function makeId(title) {
  return "p_" + encodeURIComponent(title.toLowerCase());
}

// Dodaje tytuł do oczekujących (do 100 znaków) razem z oceną chęci 1-5.
// Ocena zostanie nadana pozycji, gdy przejdzie do "Chcę zobaczyć". Zwraca false, gdy tytuł jest pusty.
async function addPending(title, rating) {
  const cleanTitle = String(title).trim().slice(0, 100);
  if (!cleanTitle) {
    return false;
  }
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error("Ocena musi być liczbą od 1 do 5.");
  }
  await setDoc(doc(window.mfFirebase.db, "users", getUserId(), "pending", makeId(cleanTitle)), {
    title: cleanTitle,
    rating: rating,
    addedAt: serverTimestamp()
  });
  return true;
}

// Zwraca oczekujące pozycje: {id, title, rating}, od ostatnio dodanej.
// Wpisy z wersji 0.22.0 nie mają oceny, więc dostają środek skali (3).
async function listPending() {
  const snapshot = await getDocs(collection(window.mfFirebase.db, "users", getUserId(), "pending"));
  return snapshot.docs
    .sort((a, b) => (b.data().addedAt?.seconds ?? 0) - (a.data().addedAt?.seconds ?? 0))
    .map((entry) => {
      const data = entry.data();
      const rating = Number.isInteger(data.rating) && data.rating >= 1 && data.rating <= 5 ? data.rating : 3;
      return { id: entry.id, title: data.title || "", rating: rating };
    });
}

// Usuwa pozycję z oczekujących
async function removePending(id) {
  await deleteDoc(doc(window.mfFirebase.db, "users", getUserId(), "pending", id));
}

// Udostępniamy funkcje skryptom, które nie są modułami (np. app.js)
window.mfPending = { add: addPending, list: listPending, remove: removePending };
