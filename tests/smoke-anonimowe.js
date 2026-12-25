// Test dymny: strona działa i nie zostawia użytkownika z samym „Sprawdzam…”.
//
// Dwa przypadki:
//  1. bez ?anon=1 (localhost = środowisko testowe) nie tworzymy konta anonimowego,
//     więc zostaje ekran logowania — ale bez błędów skryptu,
//  2. z ?anon=1 sprawdzamy, czy pojawia się „Konto na próbę” (gdy logowanie
//     anonimowe jest włączone w projekcie) albo czysta informacja, że jest
//     niedostępne (gdy wyłączone). W obu przypadkach aplikacja ma działać.
//
// Uruchomienie: node tests/smoke-anonimowe.js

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

async function odczytajStan(page, port, zapytanie) {
  await page.goto(`http://127.0.0.1:${port}/${zapytanie}`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(6000);
  return page.evaluate(() => ({
    uzytkownik: (document.getElementById("uzytkownik") || {}).textContent || "",
    przyciskZaloz: (document.getElementById("przycisk-zaloz-konto") || {}).hidden,
    logowanieHidden: (document.getElementById("logowanie") || {}).hidden,
    napis: (document.getElementById("logowanie-komunikat") || {}).textContent || ""
  }));
}

(async () => {
  const server = await serwer();
  const port = server.address().port;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const bledy = [];
  page.on("pageerror", (e) => bledy.push("pageerror: " + e.message));

  // 1) środowisko testowe: bez anonimowego konta, ekran logowania
  const podstawowy = await odczytajStan(page, port, "");
  if (podstawowy.logowanieHidden !== false) {
    bledy.push("bez ?anon=1: oczekiwano ekranu logowania, jest ukryty");
  }

  // 2) z ?anon=1: albo konto anonimowe, albo jasna informacja o braku
  const anonimowy = await odczytajStan(page, port, "?anon=1");
  const jestAnonimowo = anonimowy.uzytkownik.includes("Konto na próbę");
  const brakAnonimowo = anonimowy.napis.includes("niedostępne");
  if (!jestAnonimowo && !brakAnonimowo) {
    bledy.push("z ?anon=1: nie ma anonimowego konta ani informacji o braku dostępu");
  }
  if (anonimowy.logowanieHidden !== false && !jestAnonimowo) {
    bledy.push("z ?anon=1: ekran logowania powinien być widoczny, gdy anonimowe jest niedostępne");
  }

  console.log("BEZ ?anon=1:", JSON.stringify(podstawowy));
  console.log("Z ?anon=1:", JSON.stringify(anonimowy), jestAnonimowo ? "(konto anonimowe aktywne)" : "(anonimowe wyłączone w projekcie)");

  if (bledy.length) {
    console.log("\nTEST DYMNY: NIE POWIODŁÓW SIĘ");
    bledy.forEach((b) => console.log(" - " + b));
    await browser.close();
    server.close();
    process.exit(1);
  }
  console.log("\nTEST DYMNY: OK — aplikacja nie wywala się, konta anonimowe zachowują się poprawnie");
  await browser.close();
  server.close();
})();