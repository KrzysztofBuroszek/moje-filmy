// Test E2E: konto na próbę z listą, a potem „Załóż konto” z e-mailem, który
// już ma konto. Oczekiwane: dane przenoszą się na nowe konto, a dane
// anonimowe są sprzątnięte.
//
// Uruchomienie: node tests/e2e-zalozenie-konto.js
//
// Wszystkie moduły Firebase są podmienione na mocki w pamięci (tests/mock-*.mjs),
// więc test nie wymaga projektu Firebase ani sieci.

const { chromium } = require("playwright");
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const TYPY = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".json": "application/json"
};

const GCS = "https://www.gstatic.com/firebasejs/10.14.1/";

function serwer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
      if (urlPath.endsWith("/")) urlPath += "index.html";
      const plik = path.join(ROOT, urlPath);
      if (!plik.startsWith(ROOT) || !fs.existsSync(plik) || fs.statSync(plik).isDirectory()) {
        res.writeHead(404);
        res.end("brak");
        return;
      }
      res.writeHead(200, { "Content-Type": TYPY[path.extname(plik)] || "application/octet-stream" });
      fs.createReadStream(plik).pipe(res);
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

(async () => {
  const server = await serwer();
  const port = server.address().port;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const bledyStrony = [];
  page.on("pageerror", (e) => bledyStrony.push("pageerror: " + e.message));

  // podmieniamy trzy moduły Firebase na mocki
  await page.route("**/firebase-app.js", (route) =>
    route.fulfill({ status: 200, contentType: "text/javascript", body: fs.readFileSync(path.join(__dirname, "mock-app.mjs"), "utf8") })
  );
  await page.route("**/firebase-auth.js", (route) =>
    route.fulfill({ status: 200, contentType: "text/javascript", body: fs.readFileSync(path.join(__dirname, "mock-auth.mjs"), "utf8") })
  );
  await page.route("**/firebase-firestore.js", (route) =>
    route.fulfill({ status: 200, contentType: "text/javascript", body: fs.readFileSync(path.join(__dirname, "mock-firestore.mjs"), "utf8") })
  );

  // dane konta anonimowego z listą i oceną oraz istniejące konto z tym samym e-mailem
  await page.addInitScript(() => {
    window.__MOCK_SEED = {
      "users/anon-1/watched/movie_1": { typer: "movie", id: 1, hidden: false },
      "users/anon-1/watched/series_2": { typer: "tv", id: 2, hidden: false },
      "users/anon-1/personal/movie_1": { ocena: 7, przemyślenia: "dobre" },
      "users/anon-1/pending/t_9": { tytul: "Oczekuje", ocena: 4 },
      "users/anon-1/searches/q_1": { fraza: "test" },
      "users/anon-1/settings/family": { familyId: "F1" },
      "families/F1": { members: ["anon-1"], nazwa: "Rodzina" }
    };
    window.__MOCK_AUTH_USERS = {
      "user@example.com": { uid: "real-1", haslo: "haslo123" }
    };
  });

  await page.goto(`http://127.0.0.1:${port}/?anon=1`, { waitUntil: "domcontentloaded" });

  // czekaj, aż pojawi się konto anonimowe
  await page.waitForFunction(
    () => (document.getElementById("uzytkownik") || {}).textContent?.includes("Konto na próbę"),
    null,
    { timeout: 15000 }
  );

  const przed = await page.evaluate(() => window.__mockFirestore.klucze());
  if (!przed.includes("users/anon-1/watched/movie_1")) {
    console.log("E2E: NIE POWIODŁÓW SIĘ — brak danych konta anonimowego w mocku");
    console.log("Klucze:", przed);
    await browser.close();
    server.close();
    process.exit(1);
  }

  // otwieramy panel ustawień (zębatka) i klikamy „Załóż konto”
  await page.click("#ustawienia");
  await page.waitForSelector("#panel-ustawien:not([hidden])", { timeout: 5000 });
  await page.click("#przycisk-zaloz-konto");
  await page.fill("#logowanie-email", "user@example.com");
  await page.fill("#logowanie-haslo", "haslo123");
  await page.click("#przycisk-zaloguj");

  // czekaj, aż aplikacja pokaże nowe konto (e-mail) — to znaczy, że migracja się wykonała
  await page.waitForFunction(
    () => (document.getElementById("uzytkownik") || {}).textContent?.includes("user@example.com"),
    null,
    { timeout: 15000 }
  );

  const po = await page.evaluate(() => window.__mockFirestore.klucze());
  const raport = await page.evaluate(() => ({
    noweWatched: window.__mockFirestore.zawiera("users/real-1/watched/movie_1"),
    noweWatchedSerial: window.__mockFirestore.zawiera("users/real-1/watched/series_2"),
    nowePersonal: window.__mockFirestore.zawiera("users/real-1/personal/movie_1"),
    nowePending: window.__mockFirestore.zawiera("users/real-1/pending/t_9"),
    noweSearches: window.__mockFirestore.zawiera("users/real-1/searches/q_1"),
    nowaUstawienieRodziny: window.__mockFirestore.zawiera("users/real-1/settings/family"),
    anonimoweWatched: window.__mockFirestore.zawiera("users/anon-1/watched/movie_1"),
    anonimowePersonal: window.__mockFirestore.zawiera("users/anon-1/personal/movie_1"),
    anonimowePending: window.__mockFirestore.zawiera("users/anon-1/pending/t_9"),
    anonimoweSearches: window.__mockFirestore.zawiera("users/anon-1/searches/q_1"),
    anonimoweUstawienie: window.__mockFirestore.zawiera("users/anon-1/settings/family"),
    rodzina: window.__mockFirestore.dane("families/F1")
  }));

  const bledy = [];
  if (!raport.noweWatched || !raport.noweWatchedSerial) bledy.push("nowe konto nie ma pozycji z listy");
  if (!raport.nowePersonal) bledy.push("nowe konto nie ma oceny");
  if (!raport.nowePending) bledy.push("nowe konto nie ma pozycji oczekującej");
  if (!raport.noweSearches) bledy.push("nowe konto nie ma historii wyszukiwań");
  if (!raport.nowaUstawienieRodziny) bledy.push("nowe konto nie ma ustawienia listy rodzinnej");
  if (raport.anonimoweWatched || raport.anonimowePersonal || raport.anonimowePending || raport.anonimoweSearches || raport.anonimoweUstawienie) {
    bledy.push("dane konta anonimowego nie zostały usunięte");
  }
  const czlonkowie = raport.rodzina?.members || [];
  if (!czlonkowie.includes("real-1")) bledy.push("nowe konto nie jest członkiem listy rodzinnej");
  if (czlonkowie.includes("anon-1")) bledy.push("stary UID anonimowy nadal jest członkiem listy rodzinnej");

  console.log("PRZED:", przed.length, "dokumentów");
  console.log("PO:", po.length, "dokumentów");
  console.log("RAPORT:", JSON.stringify(raport, null, 2));
  if (bledyStrony.length) bledy.push("Błędy strony: " + bledyStrony.join(" | "));

  if (bledy.length) {
    console.log("\nE2E ZAŁOŻENIA KONTA: NIE POWIODŁÓW SIĘ");
    bledy.forEach((b) => console.log(" - " + b));
    await browser.close();
    server.close();
    process.exit(1);
  }
  console.log("\nE2E ZAŁOŻENIA KONTA: OK — dane z konta próbnego przeniesione, anonimowe posprzątane");
  await browser.close();
  server.close();
})();