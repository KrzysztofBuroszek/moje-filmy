// Mock modułu Firestore używany w testach migracji.
// Zastępuje oficjalny SDK z gstatic i trzyma dane w pamięci, żeby można było
// sprawdzić logikę kopiowania/usuwania bez realnego projektu Firebase.
//
// Używany przez tests/migracja-strona.html przez interception requestów
// (patrz tests/migracja.test.js).

const store = new Map(); // "ścieżka/dokument" -> dane

// Dane zasadzone z testu przez addInitScript (window.__MOCK_SEED) przed startem strony
if (typeof window !== "undefined" && window.__MOCK_SEED) {
  for (const [sciezka, dane] of Object.entries(window.__MOCK_SEED)) store.set(sciezka, dane);
}

export function __reset() {
  store.clear();
}

export function __seed(sciezka, dane) {
  store.set(sciezka, dane);
}

export function __zawiera(sciezka) {
  return store.has(sciezka);
}

export function __dane(sciezka) {
  return store.get(sciezka);
}

export function collection(...args) {
  return { path: args.slice(1).join("/") };
}

export function doc(...args) {
  // doc(db, "users", uid, "kolekcja", id) albo doc(kolekcja, id)
  if (args[0] && typeof args[0] === "object" && typeof args[0].path === "string") {
    return { path: args[0].path + "/" + args.slice(1).join("/") };
  }
  return { path: args.slice(1).join("/") };
}

export async function getDoc(ref) {
  return {
    exists: () => store.has(ref.path),
    data: () => store.get(ref.path)
  };
}

export async function getDocs(kolekcja) {
  const dokumenty = [];
  for (const [sciezka, dane] of store) {
    if (sciezka.startsWith(kolekcja.path + "/")) {
      dokumenty.push({ id: sciezka.split("/").pop(), data: () => dane, ref: { path: sciezka } });
    }
  }
  return { empty: dokumenty.length === 0, docs: dokumenty };
}

export function setDoc(ref, dane) {
  store.set(ref.path, dane);
}

export async function deleteDoc(ref) {
  store.delete(ref.path);
}

export async function updateDoc(ref, zmiany) {
  const aktualne = store.get(ref.path) || {};
  const scalone = { ...aktualne };
  for (const [klucz, wartosc] of Object.entries(zmiany)) {
    if (wartosc && typeof wartosc === "object" && "arrayUnion" in wartosc) {
      const obecne = Array.isArray(aktualne[klucz]) ? aktualne[klucz] : [];
      scalone[klucz] = Array.from(new Set([...obecne, ...wartosc.arrayUnion]));
    } else if (wartosc && typeof wartosc === "object" && "arrayRemove" in wartosc) {
      const obecne = Array.isArray(aktualne[klucz]) ? aktualne[klucz] : [];
      scalone[klucz] = obecne.filter((element) => !wartosc.arrayRemove.includes(element));
    } else {
      scalone[klucz] = wartosc;
    }
  }
  store.set(ref.path, scalone);
}

export function writeBatch() {
  const operacje = [];
  return {
    set(ref, dane) {
      operacje.push(() => store.set(ref.path, dane));
    },
    delete(ref) {
      operacje.push(() => store.delete(ref.path));
    },
    async commit() {
      for (const operacja of operacje) operacja();
      operacje.length = 0;
    }
  };
}

export function arrayUnion(wartosci) {
  // Firebase przyjmuje wiele elementów; strona woła arrayUnion(uid),
  // więc normalizujemy pojedynczy element do tablicy
  return { arrayUnion: Array.isArray(wartosci) ? wartosci : [wartosci] };
}

export function arrayRemove(wartosci) {
  return { arrayRemove: Array.isArray(wartosci) ? wartosci : [wartosci] };
}

// getFirestore zwraca pusty obiekt — nasze funkcje nie używają db
export function getFirestore() {
  return {};
}

// Ekspozycja magazynu dla testów E2E (sprawdzanie, gdzie skończyły się dane)
if (typeof window !== "undefined") {
  window.__mockFirestore = {
    klucze: () => [...store.keys()],
    zawiera: (sciezka) => store.has(sciezka),
    dane: (sciezka) => store.get(sciezka)
  };
}

export function serverTimestamp() {
  return { __serverTimestamp: true };
}