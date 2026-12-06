// Inicjalizacja Firebase (logowanie i baza danych).
// Ten plik ładujemy jako moduł: <script type="module" src="js/firebase.js"></script>
// Konfiguracja Firebase jest przeznaczona do użycia w przeglądarce, więc może być
// w publicznym repozytorium. Dane użytkowników chronią reguły bezpieczeństwa w Firestore.

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyA7CXlUzEbkzQ4nxkKJoxG2j4SwBjSemuw",
  authDomain: "moje-filmy-1b309.firebaseapp.com",
  projectId: "moje-filmy-1b309",
  storageBucket: "moje-filmy-1b309.firebasestorage.app",
  messagingSenderId: "870437939502",
  appId: "1:870437939502:web:a0a8fec7f8b872e72cf2bf"
};

const app = initializeApp(firebaseConfig);

// Udostępniamy auth i bazę reszcie aplikacji (pozostałe skrypty nie są modułami).
window.mfFirebase = {
  app: app,
  auth: getAuth(app),
  db: getFirestore(app)
};

// Sygnał dla reszty aplikacji, że Firebase jest gotowy.
window.dispatchEvent(new Event("mf-firebase-gotowy"));
