// Sprawdza, ile przycisków jest w dolnej belce po zalogowaniu (mocki Firebase):
// 1) bez listy rodzinnej,
// 2) z listą rodzinną,
// 3) gdy odczyt listy rodzinnej kończy się błędem.
const { chromium } = require("playwright");
const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = "/Users/alicehermes/brain/Alice/Templates/moje-filmy-cloned";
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

const ZASIAZ = {
  "users/anon-1/watched/movie_1": { typer: "movie", id: 1, hidden: false },
  "users/anon-1/personal/movie_1": { ocena: 7 },
  "users/anon-1/searches/q_1": { fraza: "test" }
};

async function scenariusz(nazwa, extra, zebrajGet) {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const bledy = [];
  page.on("pageerror", (e) => bledy.push("pageerror: " + e.message));
  page.on("console", (m) => {
    if (m.type() === "error") bledy.push("console: " + m.text());
  });

  await page.route("**/firebase-app.js", (r) =>
    r.fulfill({ status: 200, contentType: "text/javascript", body: fs.readFileSync(path.join(ROOT, "tests/mock-app.mjs"), "utf8") })
  );
  await page.route("**/firebase-auth.js", (r) =>
    r.fulfill({ status: 200, contentType: "text/javascript", body: fs.readFileSync(path.join(ROOT, "tests/mock-auth.mjs"), "utf8") })
  );
  await page.route("**/firebase-firestore.js", (r) =>
    r.fulfill({ status: 200, contentType: "text/javascript", body: fs.readFileSync(path.join(ROOT, "tests/mock-firestore.mjs"), "utf8") })
  );

  const ziarno = { ...ZASIAZ, ...extra };
  await page.addInitScript(({ ziarno, zebrajGet }) => {
    window.__MOCK_SEED = ziarno;
    window.__MOCK_AUTH_USERS = { "user@example.com": { uid: "real-1", haslo: "haslo123" } };
    if (zebrajGet) {
      // wymusimy błąd odczytu listy rodzinnej, zanim otworzymy szczegóły
      window.__MOCK_ZEBAJ_GET = zebrajGet;
    }
  }, { ziarno, zebrajGet });

  await page.goto(`http://127.0.0.1:${PORT}/?anon=1`, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(
    () => (document.getElementById("uzytkownik") || {}).textContent?.includes("Konto na próbę"),
    null,
    { timeout: 15000 }
  );

  await page.click("#ustawienia");
  await page.waitForSelector("#panel-ustawien:not([hidden])", { timeout: 5000 });
  await page.click("#przycisk-zaloz-konto");
  await page.fill("#logowanie-email", "user@example.com");
  await page.fill("#logowanie-haslo", "haslo123");
  await page.click("#przycisk-zaloguj");
  await page.waitForFunction(
    () => (document.getElementById("uzytkownik") || {}).textContent?.includes("user@example.com"),
    null,
    { timeout: 15000 }
  );

  if (zebrajGet) {
    await page.evaluate(() => {
      window.mfFamily.get = () => Promise.reject(new Error("test: brak dostępu"));
    });
  }

  await page.waitForSelector("#siatka .karta", { timeout: 15000 });
  await page.locator("#siatka .karta").first().locator(".karta-tytul").click();
  await page.waitForSelector("#szczegoly:not([hidden])", { timeout: 5000 });

  const raport = await page.evaluate(async () => {
    const root = document.getElementById("szczegoly-pasek-przyciski");
    const zbierz = () =>
      [...root.querySelectorAll("button")]
        .filter((b) => !b.classList.contains("ocena-przycisk"))
        .map((b) => ({
          tekst: b.textContent,
          hidden: b.hidden,
          widoczny: !b.hidden && b.offsetParent !== null && b.getBoundingClientRect().height > 0
        }));
    let poprzedni = null;
    let stabilny = 0;
    const poczatek = Date.now();
    let stan;
    while (Date.now() - poczatek < 10000) {
      stan = zbierz();
      const klucz = JSON.stringify(stan);
      if (klucz === poprzedni) stabilny++;
      else { stabilny = 0; poprzedni = klucz; }
      if (stabilny >= 4) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    return {
      przyciski: stan,
      rodzina: (document.querySelector(".przycisk-rodzina") || {}).textContent || null,
      mfFamily: typeof window.mfFamily
    };
  });

  console.log(`\n=== ${nazwa} ===`);
  console.log(JSON.stringify(raport, null, 2));
  console.log("BŁĘDY:", bledy.length ? bledy.join("\n") : "brak");
  const dobre = raport.przyciski.filter((p) => p.widoczny).length;
  console.log(`WYNIK: ${dobre}/4 przycisków widocznych`);
  await browser.close();
  return dobre === 4 && raport.przyciski.every((p) => p.widoczny);
}

(async () => {
  const server = await serwer();
  global.PORT = server.address().port;
  const wyniki = [];
  wyniki.push(await scenariusz("bez listy rodzinnej", {}));
  wyniki.push(
    await scenariusz(
      "z listą rodzinną",
      {
        "users/anon-1/settings/family": { familyId: "F2" },
        "families/F2": { members: ["anon-1", "real-1"], nazwa: "Rodzina" }
      }
    )
  );
  wyniki.push(await scenariusz("błąd odczytu listy", {}, true));
  console.log(`\nPODSUMOWANIE: ${wyniki.filter(Boolean).length}/${wyniki.length} scenariuszy OK`);
  server.close();
  process.exit(wyniki.every(Boolean) ? 0 : 1);
})();