// Osobiste dane o pozycji zapisywane w Firestore, osobno dla każdego użytkownika:
// własna ocena chęci obejrzenia w skali 1-5 i własna notatka.
// Dane leżą w: users/{id użytkownika}/personal/{rodzaj}_{numer z TMDb}
// Ładowany jako moduł, po js/firebase.js.

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Zwraca zalogowanego użytkownika albo zgłasza błąd
function getCurrentUser() {
  const user = window.mfFirebase.auth.currentUser;
  if (!user) {
    throw new Error("Zaloguj się, aby korzystać z ocen.");
  }
  return user;
}

// Zwraca odwołanie do dokumentu pozycji
function getPersonalRef(id, mediaType) {
  return doc(window.mfFirebase.db, "users", getCurrentUser().uid, "personal", `${mediaType}_${id}`);
}

// Sprawdza, czy wartość mieści się w skali ocen 1-5
function isValidRating(rating) {
  return Number.isInteger(rating) && rating >= 1 && rating <= 5;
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
  return isValidRating(rating) ? rating : null;
}

// Zwraca wszystkie oceny użytkownika jako obiekt {"movie_123": 4, "tv_45": 5, ...}.
// Klucz ma taki sam kształt jak nazwa dokumentu: rodzaj_numer.
async function listRatings() {
  const snapshot = await getDocs(
    collection(window.mfFirebase.db, "users", getCurrentUser().uid, "personal")
  );
  const ratings = {};
  snapshot.forEach((entry) => {
    const rating = entry.data().rating;
    if (isValidRating(rating)) {
      ratings[entry.id] = rating;
    }
  });
  return ratings;
}

// Zwraca własną notatkę albo pusty tekst
async function getNote(id, mediaType) {
  return (await getPersonalData(id, mediaType)).note ?? "";
}

// Zapisuje ocenę. Opcja merge zachowuje inne pola dokumentu (np. przyszłe notatki).
// Zapisujemy też tytuł i plakat, żeby listy nie musiały pytać TMDb o każdą pozycję.
async function setRating(item, mediaType, rating) {
  if (!isValidRating(rating)) {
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
window.mfPersonal = { getRating, listRatings, setRating, clearRating, getNote, setNote };
