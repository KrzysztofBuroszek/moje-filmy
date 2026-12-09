// Lista rodzinna: wspólna lista dla kilku kont, do której dołącza się kodem zaproszenia.
// Dane leżą w:
//   families/{kod}                    nazwa listy i identyfikatory członków (members)
//   users/{uid}/settings/family       do której listy rodzinnej należy dane konto
// Kod zaproszenia jest jednocześnie nazwą dokumentu, więc jest tajny: kto go zna, może dołączyć.
// Ładowany jako moduł, po js/firebase.js.

import {
  doc,
  getDoc,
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
}

// Opuszcza listę rodzinną (lista zostaje dla pozostałych członków)
async function leaveFamily() {
  const user = getCurrentUser();
  const setting = await getDoc(getSettingRef());
  if (setting.exists()) {
    await updateDoc(getFamilyRef(setting.data().familyId), { members: arrayRemove(user.uid) });
  }
  await deleteDoc(getSettingRef());
}

// Udostępniamy funkcje skryptom, które nie są modułami (np. app.js)
window.mfFamily = { get: getFamily, create: createFamily, join: joinFamily, leave: leaveFamily };
