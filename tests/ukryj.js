// tests/ukryj.js
// Automatyczny tester funkcji „Ukryj” na liście Popularne (realny app.js w Chromium).
// Uruchomienie: npm test   (wymaga: npm install && npx playwright install chromium)
//
// Każdy krok wykonuje się atomowo (seed + akcja + odczyt w jednym evaluate),
// żeby ewentualne odświeżenie danych przez aplikację nie wymieszało się z testem.
//
// Sprawdza:
//   1. Na liście Popularne karty mają przycisk „Ukryj” (limit 20).
//   2. Zakres: fabryka bez flagi showHide nie tworzy „Ukryj” (zakładki inne niż Popularne),
//      z flagą — tworzy; karta jako DIV bez zagnieżdżonego button.
//   3. Ukrycie jednej karty -> siatka napełnia się z powrotem do 20, karta znika,
//      klucz trafia do localStorage i hiddenKeys.
//   4. Klawiatura: Enter na karcie otwiera szczegóły; Enter na przycisku „Ukryj”
//      NIE otwiera szczegółów (brak podwójnego otwarcia).
//   5. Persistencja po „reload”: odczyt hiddenKeys z localStorage -> ukryta karta
//      nadal nie jest widoczna.
//   6. Klucz dla TV to „tv_<id>” (nie „movie_<id>”).
const http = require("http");
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let urlPath = decodeURIComponent((req.url || "/").split("?")[0]);
      if (urlPath.endsWith("/")) urlPath += "index.html";
      const file = path.join(ROOT, urlPath);
      if (!file.startsWith(ROOT)) {
        res.writeHead(403);
        res.end("forbidden");
        return;
      }
      fs.readFile(file, (err, data) => {
        if (err) {
          res.writeHead(404);
          res.end("not found");
          return;
        }
        res.writeHead(200, {
          "Content-Type": TYPES[path.extname(file).toLowerCase()] || "application/octet-stream",
        });
        res.end(data);
      });
    });
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

async function waitForApp(page) {
  await page.waitForFunction(() => typeof renderList === "function", null, { timeout: 15000 });
}

async function main() {
  const server = await startServer();
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/`;
  const browser = await chromium.launch();
  const page = await browser.newPage();

  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e)));

  try {
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await waitForApp(page);

    // Jednorazowo wstrzyknij helper: siew 21 filmów (limit Popularne = 20).
    await page.evaluate(() => {
      window.__seed21 = () => {
        currentItems = Array.from({ length: 21 }, (_, i) => ({
          id: 1000 + i,
          title: "Film " + i,
          mediaType: "movie",
        }));
        searchHeading = "Popularne";
        activeTab = "search";
        hiddenKeys = new Set();
        localStorage.removeItem("hiddenMovies");
        renderList();
      };
    });

    // --- 1. Popularne: 20 kart, każda z Ukryj ---
    const s1 = await page.evaluate(() => {
      window.__seed21();
      return {
        cards: document.querySelectorAll("#siatka .karta").length,
        ukryj: document.querySelectorAll(".karta-ukryj").length,
        firstId: document.querySelector("#siatka .karta").dataset.id,
      };
    });
    assert.strictEqual(s1.cards, 20, "oczekiwano 20 kart (limit Popularne)");
    assert.strictEqual(s1.ukryj, 20, "każda karta Popularne powinna mieć przycisk Ukryj");
    assert.strictEqual(s1.firstId, "1000", "pierwsza karta to Film 0 (id 1000)");

    // --- 2. Zakres: fabryka bez flagi -> brak Ukryj; z flagą -> jest ---
    const scope = await page.evaluate(() => {
      const no = createMovieCardWithHideButton({ id: 1, title: "X", mediaType: "movie" }, false);
      const yes = createMovieCardWithHideButton({ id: 2, title: "Y", mediaType: "movie" }, true);
      return {
        no: !!no.querySelector(".karta-ukryj"),
        yes: !!yes.querySelector(".karta-ukryj"),
        noIsDiv: no.tagName === "DIV",
      };
    });
    assert.strictEqual(scope.no, false, "zakładki bez Popularne nie mogą mieć Ukryj");
    assert.strictEqual(scope.yes, true, "Popularne z Ukryj");
    assert.strictEqual(scope.noIsDiv, true, "karta jako DIV (bez zagnieżdżonego button)");

    // --- 3. Ukryj jedną kartę -> refill do 20, karta znika, localStorage ---
    const s3 = await page.evaluate(() => {
      window.__seed21();
      window.confirm = () => true;
      const first = document.querySelector("#siatka .karta");
      const firstId = first.dataset.id;
      first.querySelector(".karta-ukryj").click();
      return {
        firstId,
        cards: document.querySelectorAll("#siatka .karta").length,
        firstGone: !document.querySelector(`#siatka .karta[data-id="${firstId}"]`),
        stored: localStorage.getItem("hiddenMovies"),
        hiddenKeys: Array.from(hiddenKeys),
      };
    });
    assert.strictEqual(s3.cards, 20, "po ukryciu siatka napełnia się z powrotem do 20");
    assert.strictEqual(s3.firstGone, true, "ukryta karta nie może być na liście");
    assert(
      s3.stored && s3.stored.includes("movie_" + s3.firstId),
      "localStorage ma klucz movie_" + s3.firstId
    );
    assert(s3.hiddenKeys.includes("movie_" + s3.firstId), "hiddenKeys zawiera movie_" + s3.firstId);

    // --- 4. Klawiatura: Enter na karcie otwiera; Enter na Ukryj NIE otwiera ---
    const s4 = await page.evaluate(() => {
      window.__seed21();
      window.__opened = 0;
      const _orig = openDetails;
      openDetails = function () {
        window.__opened++;
      };
      const card = document.querySelector("#siatka .karta");
      card.focus();
      card.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })
      );
      const onCard = window.__opened;
      window.__opened = 0;
      const card2 = document.querySelector("#siatka .karta");
      const btn = card2.querySelector(".karta-ukryj");
      btn.focus();
      btn.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true })
      );
      const onBtn = window.__opened;
      const btnTag = btn.tagName;
      openDetails = _orig;
      return { onCard, onBtn, btnTag };
    });
    assert.strictEqual(s4.onCard, 1, "Enter na karcie otwiera szczegóły (kontrola pozytywna)");
    assert.strictEqual(
      s4.onBtn,
      0,
      "Enter na przycisku Ukryj NIE otwiera szczegółów (brak podwójnego otwarcia)"
    );
    assert.strictEqual(s4.btnTag, "BUTTON");

    // --- 5. Persistencja po „reload”: hiddenKeys z localStorage ---
    const s5 = await page.evaluate(() => {
      window.__seed21();
      window.confirm = () => true;
      const firstId = document.querySelector("#siatka .karta").dataset.id;
      document.querySelector("#siatka .karta .karta-ukryj").click();
      // symulacja reload: odczyt hiddenKeys z localStorage i ponowne renderowanie
      hiddenKeys = new Set(JSON.parse(localStorage.getItem("hiddenMovies") || "[]"));
      renderList();
      const ids = Array.from(document.querySelectorAll("#siatka .karta")).map((c) => c.dataset.id);
      return { firstId, hidden: ids.includes(firstId), count: ids.length };
    });
    assert.strictEqual(s5.hidden, false, "po reload-sim ukryta karta nadal niewidoczna");
    assert.strictEqual(s5.count, 20, "po reload-sim siatka nadal 20");

    // --- 6. Klucz dla TV to "tv_<id>" ---
    const s6 = await page.evaluate(() => {
      currentItems = [{ id: 777777, title: "Serial Test", mediaType: "tv" }];
      searchHeading = "Popularne";
      hiddenKeys = new Set();
      localStorage.removeItem("hiddenMovies");
      markMovieAsHidden("tv", 777777);
      return {
        stored: localStorage.getItem("hiddenMovies"),
        keys: Array.from(hiddenKeys),
      };
    });
    assert(
      s6.stored && s6.stored.includes("tv_777777"),
      "klucz TV to tv_777777 w localStorage"
    );
    assert(s6.keys.includes("tv_777777"), "klucz TV to tv_777777 w hiddenKeys");

    console.log("✅ Testy „Ukryj” przeszły:");
    console.log("   1. Popularne: 20 kart, każda z Ukryj");
    console.log("   2. Zakres fabryki: tylko Popularne ma Ukryj");
    console.log("   3. Ukrycie + refill do 20 + localStorage");
    console.log("   4. Enter na karcie otwiera, Enter na Ukryj nie (bez podwójnego otwarcia)");
    console.log("   5. Persistencja po reload");
    console.log("   6. Klucz TV: tv_<id>");
  } catch (e) {
    console.error("❌ Testy „Ukryj” NIE przeszły:");
    console.error(e && e.message ? e.message : e);
    if (pageErrors.length) {
      console.error("\nBłędy strony (pageerror):");
      pageErrors.forEach((p) => console.error("  -", p));
    }
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
}

main();