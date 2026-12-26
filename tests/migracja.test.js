// Test logiki migracji danych konta anonimowego na pełne konto.
//
// Uruchomienie: node tests/migracja.test.js
//
// Podmieniamy moduł firebase-firestore.js z gstatic na nasz mock (tests/
// mock-firestore.js), więc test nie wymaga projektu Firebase ani sieci.
// Sprawdza: kopiowanie wszystkich kolekcji, dodanie nowego UID do listy
// rodzinnej, usunięcie danych konta anonimowego i to, że nie zostają duplikaty.

const { chromium } = require("playwright");
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const TYPY = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8"
};

const GSTATIC = "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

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
  const bledy = [];
  page.on("pageerror", (e) => bledy.push("pageerror: " + e.message));

  // podmieniamy oficjalny SDK Firestore na mock w pamięci
  await page.route("https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js", (route) =>
    route.fulfill({ status: 200, contentType: "text/javascript", body: fs.readFileSync(path.join(__dirname, "mock-firestore.mjs"), "utf8") })
  );

  await page.goto(`http://127.0.0.1:${port}/tests/migracja-strona.html`, { waitUntil: "load" });

  const raport = await page.waitForFunction(() => window.__wynik, null, { timeout: 10000 })
    .then((handle) => handle.jsonValue())
    .catch(() => null);

  const bledyTestu = [];
  if (!raport) bledyTestu.push("brak wyniku migracji (błąd skryptu?)");
  if (raport && raport.blad) bledyTestu.push("wyjątek: " + raport.blad);
  if (raport) {
    if (raport.skopiowane.watched !== 2) bledyTestu.push("skopiowano nie 2 pozycje watched: " + JSON.stringify(raport.skopiowane));
    if (raport.skopiowane.personal !== 1) bledyTestu.push("skopiowano nie 1 ocenę: " + JSON.stringify(raport.skopiowane));
    if (raport.skopiowane.pending !== 1) bledyTestu.push("skopiowano nie 1 oczekującą: " + JSON.stringify(raport.skopiowane));
    if (raport.skopiowane.searches !== 1) bledyTestu.push("skopiowano nie 1 wyszukiwanie: " + JSON.stringify(raport.skopiowane));
    if (raport.noweWatched[0] !== true || raport.noweWatched[1] !== true) bledyTestu.push("nowe konto nie ma pozycji watched");
    if (raport.nowePersonal !== true || raport.nowePending !== true || raport.noweSearches !== true) bledyTestu.push("nowe konto nie ma ocen/oczekujących/wyszukiwań");
    if (raport.stareUsunięte.some((v) => !v)) bledyTestu.push("dane konta anonimowego nie zostały usunięte");
    if (raport.stareUsunięte[4] !== true) bledyTestu.push("ustawienie rodzinne anonimowego nie zostało usunięte");
    if (!raport.rodzina || !raport.rodzina.members.includes("nowy")) bledyTestu.push("nowe konto nie jest członkiem rodziny");
    if (raport.rodzina && raport.rodzina.members.includes("stary")) bledyTestu.push("stary UID nadal jest członkiem rodziny (powinien zniknąć po pełnej migracji)");
    if (raport.daneOsobiste && raport.daneOsobiste.ocena !== 8) bledyTestu.push("nie skopiowano treści oceny");
  }

  console.log("RAPORT:", JSON.stringify(raport, null, 2));
  if (bledy.length) console.log("BŁĘDY STRONY:\n" + bledy.join("\n"));
  if (bledyTestu.length) {
    console.log("\nTEST MIGRACJI: NIE POWIODŁÓW SIĘ");
    bledyTestu.forEach((b) => console.log(" - " + b));
    await browser.close();
    server.close();
    process.exit(1);
  }
  console.log("\nTEST MIGRACJI: OK — dane skopiowane, rodzina dodana, anonimowe posprzątane");
  await browser.close();
  server.close();
})();