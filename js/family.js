// Lista rodzinna: wspólna lista dla kilku kont, do której dołącza się kodem zaproszenia.
// Dane leżą w:
//   families/{kod}                    nazwa listy i identyfikatory członków (members)
//   users/{uid}/settings/family       do której listy rodzinnej należy dane konto
// Kod zaproszenia jest jednocześnie nazwą dokumentu, więc jest tajny: kto go zna, może dołączyć.
// Ładowany jako moduł, po js/firebase.js.

import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  arrayUnion,
  arrayRemove,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

// Litery i cyfry bez łatwych do pomylenia znaków (O/0, I/1), żeby kod dało się przepisać z telefonu
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const CODE_LENGTH = 8;

// Zwraca zalogowanego użytkownika albo zgłasza błąd
function getCurrentUser() {
  const user = window.mfFirebase.auth.currentUser;
  if (!user) {
    throw new Error("Zaloguj się, aby korzystać z listy rodzinnej.");
  }
  return user;
}

// Odwołanie do ustawienia konta: do której listy rodzinnej należy użytkownik
function getSettingRef() {
  return doc(window.mfFirebase.db, "users", getCurrentUser().uid, "settings", "family");
}

function getFamilyRef(code) {
  return doc(window.mfFirebase.db, "families", code);
}

// Losuje kod zaproszenia z bezpiecznego generatora przeglądarki
function generateCode() {
  const values = crypto.getRandomValues(new Uint32Array(CODE_LENGTH));
  return Array.from(values, (value) => CODE_ALPHABET[value % CODE_ALPHABET.length]).join("");
}

// Czyści wpisany kod: wielkie litery, bez spacji i myślników
function cleanCode(code) {
  return String(code).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);
}

// Zwraca listę rodzinną użytkownika {code, name, memberCount} albo null, gdy do żadnej nie należy.
// Gdy lista już nie istnieje albo użytkownik został z niej usunięty, porządkujemy ustawienie konta.
async function getFamily() {
  const setting = await getDoc(getSettingRef());
  if (!setting.exists()) {
    return null;
  }
  const code = setting.data().familyId;
  try {
    const family = await getDoc(getFamilyRef(code));
    const members = family.exists() ? family.data().members || [] : [];
    if (members.includes(getCurrentUser().uid)) {
      return { code: code, name: family.data().name || "Rodzina", memberCount: members.length };
    }
  } catch (error) {
    // brak dostępu traktujemy jak brak członkostwa
  }
  await deleteDoc(getSettingRef());
  return null;
}

// Zapamiętana odpowiedź getFamily, żeby ekran szczegółów nie pytał bazy przy każdym otwarciu.
// Czyścimy ją przy każdej zmianie członkostwa i konta.
let cachedFamily = null;

function getFamilyCached() {
  if (!cachedFamily) {
    cachedFamily = getFamily().catch((error) => {
      cachedFamily = null;
      throw error;
    });
  }
  return cachedFamily;
}

window.addEventListener("mf-konto-zmienione", () => {
  cachedFamily = null;
});

// Zwraca kolekcję pozycji listy rodzinnej użytkownika albo zgłasza błąd, gdy nie należy do żadnej
async function getItemsPath() {
  const family = await getFamilyCached();
  if (!family) {
    throw new Error("Najpierw załóż listę rodzinną albo dołącz do niej.");
  }
  return ["families", family.code, "items"];
}

// Zwraca pozycje listy rodzinnej (id, mediaType, title, poster_path), od ostatnio dodanej
async function listItems() {
  const path = await getItemsPath();
  const snapshot = await getDocs(collection(window.mfFirebase.db, ...path));
  return snapshot.docs
    .map((entry) => entry.data())
    .sort((a, b) => (b.addedAt?.seconds ?? 0) - (a.addedAt?.seconds ?? 0))
    .map((data) => ({
      id: data.id,
      mediaType: data.mediaType,
      title: data.title || "",
      poster_path: data.posterPath || null
    }));
}

// Czy pozycja jest już na liście rodzinnej
async function hasItem(id, mediaType) {
  const path = await getItemsPath();
  return (await getDoc(doc(window.mfFirebase.db, ...path, `${mediaType}_${id}`))).exists();
}

// Dodaje pozycję do listy rodzinnej (tytuł i plakat zapisujemy, żeby lista nie pytała TMDb o każdą)
async function addItem(item, mediaType) {
  const user = getCurrentUser();
  const path = await getItemsPath();
  await setDoc(doc(window.mfFirebase.db, ...path, `${mediaType}_${item.id}`), {
    id: item.id,
    mediaType: mediaType,
    title: item.title || item.name || "",
    posterPath: item.poster_path || null,
    addedBy: user.uid,
    addedAt: serverTimestamp()
  });
}

// Usuwa pozycję z listy rodzinnej
async function removeItem(id, mediaType) {
  const path = await getItemsPath();
  await deleteDoc(doc(window.mfFirebase.db, ...path, `${mediaType}_${id}`));
}

// Zakłada nową listę rodzinną; twórca jest pierwszym członkiem. Zwraca kod zaproszenia.
async function createFamily(name) {
  const user = getCurrentUser();
  const cleanName = String(name).trim().slice(0, 40) || "Rodzina";
  const code = generateCode();
  await setDoc(getFamilyRef(code), {
    name: cleanName,
    members: [user.uid],
    createdAt: serverTimestamp()
  });
  await setDoc(getSettingRef(), { familyId: code });
  cachedFamily = null;
  return code;
}

// Dołącza do istniejącej listy po kodzie
async function joinFamily(rawCode) {
  const user = getCurrentUser();
  const code = cleanCode(rawCode);
  if (code.length !== CODE_LENGTH) {
    throw new Error("Kod ma 8 znaków. Sprawdź i spróbuj ponownie.");
  }
  const family = await getDoc(getFamilyRef(code));
  if (!family.exists()) {
    throw new Error("Nie ma listy o takim kodzie.");
  }
  await updateDoc(getFamilyRef(code), { members: arrayUnion(user.uid) });
  await setDoc(getSettingRef(), { familyId: code });
  cachedFamily = null;
}

// Opuszcza listę rodzinną (lista zostaje dla pozostałych członków)
async function leaveFamily() {
  const user = getCurrentUser();
  const setting = await getDoc(getSettingRef());
  if (setting.exists()) {
    await updateDoc(getFamilyRef(setting.data().familyId), { members: arrayRemove(user.uid) });
  }
  await deleteDoc(getSettingRef());
  cachedFamily = null;
}

// Udostępniamy funkcje skryptom, które nie są modułami (np. app.js)
window.mfFamily = {
  get: getFamilyCached,
  create: createFamily,
  join: joinFamily,
  leave: leaveFamily,
  listItems,
  hasItem,
  addItem,
  removeItem
};
