// Osobiste dane o pozycji zapisywane w Firestore, osobno dla każdego użytkownika:
// własna ocena chęci obejrzenia w skali 1-5 i własna notatka.
// Dane leżą w: users/{id użytkownika}/personal/{rodzaj}_{numer z TMDb}
// Ładowany jako moduł, po js/firebase.js.

import {
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Zwraca odwołanie do dokumentu pozycji albo błąd, gdy nikt nie jest zalogowany
function getPersonalRef(id, mediaType) {
  const user = window.mfFirebase.auth.currentUser;
  if (!user) {
    throw new Error("Zaloguj się, aby korzystać z ocen.");
  }
  return doc(window.mfFirebase.db, "users", user.uid, "personal", `${mediaType}_${id}`);
}

// Wczytuje dokument pozycji; gdy go jeszcze nie ma, zwraca pusty obiekt
async function getPersonalData(id, mediaType) {
  const snapshot = await getDoc(getPersonalRef(id, mediaType));
  return snapshot.exists() ? snapshot.data() : {};
}

// Zwraca ocenę chęci obejrzenia (1-5) albo null, gdy jej nie ma.
// Starsze oceny z dawnej skali 1-10, które nie mieszczą się w 1-5, traktujemy jak brak oceny.
async function getRating(id, mediaType) {
  const rating = (await getPersonalData(id, mediaType)).rating;
  return Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : null;
}

// Zwraca własną notatkę albo pusty tekst
async function getNote(id, mediaType) {
  return (await getPersonalData(id, mediaType)).note ?? "";
}

// Zapisuje ocenę. Opcja merge zachowuje inne pola dokumentu (np. przyszłe notatki).
// Zapisujemy też tytuł i plakat, żeby listy nie musiały pytać TMDb o każdą pozycję.
async function setRating(item, mediaType, rating) {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new Error("Ocena musi być liczbą od 1 do 5.");
  }
  await setDoc(
    getPersonalRef(item.id, mediaType),
    {
      id: item.id,
      mediaType: mediaType,
      title: item.title || item.name || "",
      posterPath: item.poster_path || null,
      rating: rating,
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );
}

// Zapisuje notatkę (do 2000 znaków). Pusta notatka usuwa tekst, ale zostawia resztę dokumentu.
async function setNote(item, mediaType, text) {
  const cleanText = String(text).trim().slice(0, 2000);
  await setDoc(
    getPersonalRef(item.id, mediaType),
    {
      id: item.id,
      mediaType: mediaType,
      title: item.title || item.name || "",
      posterPath: item.poster_path || null,
      note: cleanText || null,
      updatedAt: serverTimestamp()
    },
    { merge: true }
  );
}

// Usuwa ocenę (zostawia resztę dokumentu)
async function clearRating(id, mediaType) {
  await setDoc(
    getPersonalRef(id, mediaType),
    { rating: null, updatedAt: serverTimestamp() },
    { merge: true }
  );
}

// Udostępniamy funkcje skryptom, które nie są modułami (np. details.js)
window.mfPersonal = { getRating, setRating, clearRating, getNote, setNote };
