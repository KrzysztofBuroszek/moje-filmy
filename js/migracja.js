// Migracja danych konta anonimowego ("konto na próbę") na pełne konto e-mail.
//
// Konto anonimowe ma własny UID, więc jego dane leżą w users/{uid}/... obok
// danych prawdziwego konta. Gdy użytkownik łączy konto anonimowe z e-mailem
// (linkWithCredential), UID się nie zmienia i nic nie trzeba przenosić.
// Przenoszenie potrzebne jest tylko wtedy, gdy e-mail już ma konto: wtedy
// logujemy się nowym UID i kopiujemy dane z konta anonimowego.
//
// Kolekcje użytkownika:
//   users/{uid}/watched, /personal, /pending, /searches
//   users/{uid}/settings/family
//
// Ładowany jako moduł, po js/firebase.js. auth.js importuje przeniesDane.

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  updateDoc,
  writeBatch,
  arrayUnion,
  arrayRemove
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Kolekcje, które trzymamy per użytkownik. Kolejność nie ma znaczenia.
const KOLEKTIONE = ["watched", "personal", "pending", "searches"];

// Ile dokumentów wrzucamy w jednym batchu (Firestore pozwala na maks. 500).
const ROZMIAR_BATCH = 400;

function db() {
  return window.mfFirebase.db;
}

// Kopiuje wszystkie dokumenty z jednej kolekcji konta źródłowego do celu.
async function skopiujKolekcje(staryUid, nowyUid, nazwaKolekcji) {
  const zrodlo = collection(db(), "users", staryUid, nazwaKolekcji);
  const cel = collection(db(), "users", nowyUid, nazwaKolekcji);
  const snapshot = await getDocs(zrodlo);
  if (snapshot.empty) return 0;

  let skopiowane = 0;
  for (let i = 0; i < snapshot.docs.length; i += ROZMIAR_BATCH) {
    const batch = writeBatch(db());
    snapshot.docs.slice(i, i + ROZMIAR_BATCH).forEach((dokument) => {
      batch.set(doc(cel, dokument.id), dokument.data());
    });
    await batch.commit();
    skopiowane += snapshot.docs.slice(i, i + ROZMIAR_BATCH).length;
  }
  return skopiowane;
}

// Usuwa dokumenty kolekcji konta źródłowego. Rzuca błędem, gdy kasowanie
// się nie udało (wołamy ją tylko po udanym kopii, ale świadomie).
async function usunKolekcje(staryUid, nazwaKolekcji) {
  const zrodlo = collection(db(), "users", staryUid, nazwaKolekcji);
  const snapshot = await getDocs(zrodlo);
  if (snapshot.empty) return;
  for (let i = 0; i < snapshot.docs.length; i += ROZMIAR_BATCH) {
    const batch = writeBatch(db());
    snapshot.docs.slice(i, i + ROZMIAR_BATCH).forEach((dokument) => {
      batch.delete(dokument.ref);
    });
    await batch.commit();
  }
}

// Kopiuje ustawienie rodzinne i dodaje nowe konto do listy rodzinnej.
// Zwraca kod listy rodzinnej albo null, gdy konto nie należało do żadnej.
async function przeniesUstawienieRodziny(staryUid, nowyUid) {
  const zrodlo = doc(db(), "users", staryUid, "settings", "family");
  const ustawienie = await getDoc(zrodlo);
  if (!ustawienie.exists()) return null;

  await setDoc(doc(db(), "users", nowyUid, "settings", "family"), ustawienie.data());

  const kod = ustawienie.data().familyId;
  if (!kod) return null;

  const rodzina = doc(db(), "families", kod);
  const snapshot = await getDoc(rodzina);
  if (!snapshot.exists()) return kod;

  await updateDoc(rodzina, { members: arrayUnion(nowyUid) });
  return kod;
}

// Przenosi dane konta anonimowego (staryUid) na pełne konto (nowyUid).
//
// Zwraca raport: liczby skopiowanych pozycji, kod listy rodzinnej i to, które
// dane udało się usunąć ze starego konta. Rzuca błędem, gdy kopiowanie się
// nie udało — wtedy wywołujący nie może usunąć danych źródłowych.
export async function przeniesDane(staryUid, nowyUid) {
  if (!staryUid || !nowyUid) throw new Error("Brak identyfikatorów konta.");
  if (staryUid === nowyUid) return { skopiowane: {}, rodzina: null, usunięte: {} };

  // 1. kopiujemy wszystko, zanim cokolwiek usuniemy
  const skopiowane = {};
  for (const nazwa of KOLEKTIONE) {
    skopiowane[nazwa] = await skopiujKolekcje(staryUid, nowyUid, nazwa);
  }
  const rodzina = await przeniesUstawienieRodziny(staryUid, nowyUid);

  // 2. dopiero teraz porządkujemy konto anonimowe
  const usunięte = {};
  for (const nazwa of KOLEKTIONE) {
    try {
      await usunKolekcje(staryUid, nazwa);
      usunięte[nazwa] = true;
    } catch (blad) {
      // zachowujemy dane źródłowe, nie tracimy ich
      console.error(`Nie udało się usunąć ${nazwa} konta anonimowego:`, blad);
    }
  }
  try {
    const zrodloUstawien = doc(db(), "users", staryUid, "settings", "family");
    const ustawienie = await getDoc(zrodloUstawien);
    if (ustawienie.exists()) await deleteDoc(zrodloUstawien);
    usunięte.ustawienieRodzinne = true;
  } catch (blad) {
    console.error("Nie udało się usunąć ustawienia rodzinnego konta anonimowego:", blad);
  }

  // 3. jeśli usunęliśmy wszystkie dane anonimowe, wywalamy stary UID z listy
  // rodzinnej. Gdy czegoś nie udało się skopiować/usunąć, zostawiamy go:
  // mogło się okazać, że w tej przeglądarce jest jeszcze otwarte konto anonimowe.
  const usuniętoWszystko = KOLEKTIONE.every((nazwa) => usunięte[nazwa] === true) && usunięte.ustawienieRodzinne === true;
  if (rodzina && usuniętoWszystko) {
    try {
      await updateDoc(doc(db(), "families", rodzina), { members: arrayRemove(staryUid) });
    } catch (blad) {
      console.error("Nie udało się usunąć starego UID z listy rodzinnej:", blad);
    }
  }

  return { skopiowane, rodzina, usunięte };
}

// Skrót globalny dla wygodnego testowania w konsoli (auth.js importuje funkcję
// bezpośrednio, więc nie jest to potrzebne do działania).
window.mfMigracja = { przeniesDane };