// tests/top100.js
// Test zakładki Top 100: realny app.js + stub TMDb (bez internetu).
// Uruchomienie: node tests/top100.js   (wymaga playwright)
//
// Sprawdza:
//   1. Przycisk Top 100 pobiera 5 stron po 20 filmów i pokazuje 100 kart.
//   2. Top 100 zachowuje kolejność z TMDb (nie sortuje) i ma własne "Ukryj".
//   3. Ukrycie pozycji z Top 100 zmniejsza listę do 99 i zapisuje klucz
//      w osobnym localStorage (topHiddenMovies).
//   4. Powrót na Szukaj przywraca listę popularną, a Top 100 wraca do 99
//      bez mieszania danych.
//   5. Ukrycie z popularnej nie ukrywa tego samego tytułu z Top 100 (osobne klucze).
//   6. Ukrycie Top 100 przeżywa reload (odczyt z localStorage).
//   7. Baner "To strona testowa." jest widoczny na ?test=1 i ukryty na zwykłym adresie.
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

function tmdbPage(firstId, count, offset = 0) {
  return {
    page: 1,
    results: Array.from({ length: count }, (_, index) => {
      const id = firstId + index;
      return {
        id,
        title: `Tytuł ${id}`,
        poster_path: null,
        // popularność globalnie malejąca z numerem tytułu, więc sortowanie po popularności
        // daje ten sam pierwszy tytuł na każdej stronie i nie "rozjeżdża" kolejności
        popularity: 1000000 - id,
        vote_average: (id - (firstId - offset * 20)) / 10, // rosnące globalnie, więc sortowanie po ocenie miażdży kolejność stron
        release_date: "2020-01-01",
      };
    }),
  };
}

async function main() {
  const server = await startServer();
  const port = server.address().port;
  const browser = await chromium.launch();
  const page = await browser.newPage();

  const pageErrors = [];
  page.on("pageerror", (e) => pageErrors.push(String(e)));

  // Stub TMDb: popularne (3 strony po 20) i Top 100 (5 stron po 20).
  await page.route("**/movie/popular*", (route) => {
    const pageNumber = Number(new URL(route.request().url()).searchParams.get("page") || 1);
    const offset = (pageNumber - 1) * 20;
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(tmdbPage(1000 + offset, 20, offset)),
    });
  });
  await page.route("**/movie/top_rated*", (route) => {
    const pageNumber = Number(new URL(route.request().url()).searchParams.get("page") || 1);
    const offset = (pageNumber - 1) * 20;
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(tmdbPage(2000 + offset, 20, offset)),
    });
  });

  try {
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(
      () => document.querySelectorAll("#siatka .karta").length === 20,
      null,
      { timeout: 10000, polling: 100 }
    );
    // Ekran logowania zasłania aplikację, ale dane są już narysowane; test działa
    // na UI pod gołym textem, więc tylko na czas kliknięć chowamy overlay.
    await page.evaluate(() => {
      document
        .querySelectorAll("#logowanie, [role=\"dialog\"], .modal, .modal-overlay, .logowanie")
        .forEach((el) => el.style.setProperty("display", "none", "important"));
    });
    assert.strictEqual(
      await page.textContent("#naglowek-listy"),
      "Popularne",
      "start na Popularne"
    );

    // --- 1. Top 100: 5 stron, 100 kart, kolejność z TMDb, sortowanie aktywne
    await page.click("#zakladka-top");
    await page.waitForFunction(
      () => document.querySelectorAll("#siatka .karta").length === 100,
      null,
      { timeout: 10000, polling: 100 }
    );
    const s1 = await page.evaluate(() => ({
      heading: document.querySelector("#naglowek-listy").textContent,
      cards: document.querySelectorAll("#siatka .karta").length,
      ukryj: document.querySelectorAll(".karta-ukryj").length,
      first: document.querySelector("#siatka .karta")?.dataset.id,
      last: [...document.querySelectorAll("#siatka .karta")].at(-1)?.dataset.id,
      sort: document.querySelector("#sortowanie").value,
      sortDisabled: document.querySelector("#sortowanie").disabled,
      topActive: document.querySelector("#zakladka-top").classList.contains("aktywna"),
    }));
    assert.strictEqual(s1.heading, "Top 100", "nagłówek Top 100");
    assert.strictEqual(s1.cards, 100, "Top 100 pokazuje 100 kart");
    assert.strictEqual(s1.ukryj, 100, "każda karta Top 100 ma Ukryj");
    assert.strictEqual(s1.first, "2000", "zachowuje kolejność z TMDb (pierwszy 2000)");
    assert.strictEqual(s1.last, "2099", "zachowuje kolejność z TMDb (ostatni 2099)");
    assert.strictEqual(s1.sort, "tmdb", "sortowanie Top 100 domyślnie pokazuje kolejność TMDb");
    assert.strictEqual(s1.sortDisabled, false, "sortowanie jest aktywne na Top 100");
    assert.strictEqual(s1.topActive, true, "zakładka Top 100 jest aktywna");

    // --- 2. Sortowanie i filtr działają na Top 100
    await page.selectOption("#sortowanie", "rating");
    await page.waitForFunction(
      () => document.querySelector("#siatka .karta")?.dataset.id === "2099",
      null,
      { timeout: 5000, polling: 100 }
    );
    const s2sort = await page.evaluate(() => ({
      cards: document.querySelectorAll("#siatka .karta").length,
      first: document.querySelector("#siatka .karta")?.dataset.id,
      last: [...document.querySelectorAll("#siatka .karta")].at(-1)?.dataset.id,
      sort: document.querySelector("#sortowanie").value,
      sortDisabled: document.querySelector("#sortowanie").disabled,
      filter: document.querySelector("#filtr-rodzaj").value,
    }));
    assert.strictEqual(s2sort.cards, 100, "sortowanie nie zmienia liczby kart");
    assert.strictEqual(s2sort.first, "2099", "sortowanie oceną umieszcza najwyższą ocenę na początku");
    assert.strictEqual(s2sort.last, "2000", "sortowanie oceną kończy listę najniższą oceną");
    assert.strictEqual(s2sort.sort, "rating", "wybrane sortowanie pozostaje wybrane");
    assert.strictEqual(s2sort.sortDisabled, false, "sortowanie nadal jest aktywne");
    assert.strictEqual(s2sort.filter, "all", "filtr nadal obejmuje wszystkie filmy");

    // Filtr "Tylko seriale" na liście filmowej jest pusty; "Wszystkie" przywraca listę
    await page.selectOption("#filtr-rodzaj", "tv");
    await page.waitForFunction(
      () => document.querySelectorAll("#siatka .karta").length === 0,
      null,
      { timeout: 5000, polling: 100 }
    );
    const s2filterEmpty = await page.evaluate(() => ({
      cards: document.querySelectorAll("#siatka .karta").length,
      message: document.querySelector("#komunikat").textContent,
      messageHidden: document.querySelector("#komunikat").hidden,
      sortDisabled: document.querySelector("#sortowanie").disabled,
    }));
    assert.strictEqual(s2filterEmpty.cards, 0, "filtr „Tylko seriale” odcina wszystkie filmy");
    assert.strictEqual(s2filterEmpty.messageHidden, false, "pusty filtr pokazuje komunikat");
    assert.match(s2filterEmpty.message, /Nie znaleziono/, "pusty filtr ma komunikat");
    assert.strictEqual(s2filterEmpty.sortDisabled, false, "filtr nie wyłącza sortowania");

    await page.selectOption("#filtr-rodzaj", "all");
    await page.selectOption("#sortowanie", "tmdb");
    await page.waitForFunction(
      () => document.querySelector("#siatka .karta")?.dataset.id === "2000",
      null,
      { timeout: 5000, polling: 100 }
    );
    const s2restored = await page.evaluate(() => ({
      cards: document.querySelectorAll("#siatka .karta").length,
      first: document.querySelector("#siatka .karta")?.dataset.id,
      last: [...document.querySelectorAll("#siatka .karta")].at(-1)?.dataset.id,
      sort: document.querySelector("#sortowanie").value,
      filter: document.querySelector("#filtr-rodzaj").value,
    }));
    assert.strictEqual(s2restored.cards, 100, "przywrócenie filtru i sortowania daje 100 kart");
    assert.strictEqual(s2restored.first, "2000", "kolejność TMDb wraca po resetie sortowania");
    assert.strictEqual(s2restored.last, "2099", "kolejność TMDb zostaje zachowana");
    assert.strictEqual(s2restored.sort, "tmdb", "sortowanie TMDb jest znów wybrane");
    assert.strictEqual(s2restored.filter, "all", "filtr Wszystkie jest znów wybrany");

    // --- 3. Ukrycie pierwszego z Top 100 -> 99, osobny klucz w localStorage
    await page.evaluate(() => {
      window.confirm = () => true;
    });
    const firstIdTop = await page.locator("#siatka .karta").first().getAttribute("data-id");
    await page.locator("#siatka .karta").first().locator(".karta-ukryj").click();
    await page.waitForFunction(
      (id) =>
        document.querySelectorAll("#siatka .karta").length === 99 &&
        !document.querySelector(`#siatka .karta[data-id="${id}"]`),
      firstIdTop,
      { timeout: 5000, polling: 100 }
    );
    const s2 = await page.evaluate((hiddenId) => ({
      cards: document.querySelectorAll("#siatka .karta").length,
      first: document.querySelector("#siatka .karta")?.dataset.id,
      hiddenId,
      topStored: JSON.parse(localStorage.getItem("topHiddenMovies") || "[]"),
      popularHidden: localStorage.getItem("hiddenMovies"),
    }), firstIdTop);
    assert.strictEqual(s2.cards, 99, "po ukryciu z Top 100 jest 99 kart");
    assert.strictEqual(s2.first, "2001", "ukryta karta znika z początku listy");
    assert(s2.topStored.includes("movie_" + s2.hiddenId), "topHiddenMovies zawiera ukryty tytuł");
    assert(!s2.popularHidden || !s2.popularHidden.includes("movie_" + s2.hiddenId), "ukrycie z Top 100 nie psuje listy popularnej");

    // --- 4. Powrót na Szukaj i z powrotem na Top 100: bez mieszania danych
    await page.click("#zakladka-szukaj");
    await page.waitForFunction(
      () => document.querySelectorAll("#siatka .karta").length === 20,
      null,
      { timeout: 5000, polling: 100 }
    );
    const s3a = await page.evaluate(() => ({
      heading: document.querySelector("#naglowek-listy").textContent,
      first: document.querySelector("#siatka .karta")?.dataset.id,
      topActive: document.querySelector("#zakladka-top").classList.contains("aktywna"),
      hiddenMovies: localStorage.getItem("hiddenMovies"),
      topHidden: localStorage.getItem("topHiddenMovies"),
      sort: document.querySelector("#sortowanie").value,
      sortDisabled: document.querySelector("#sortowanie").disabled,
    }));
    assert.strictEqual(s3a.heading, "Popularne", "powrót na Szukaj wraca do Popularne");
    assert.strictEqual(s3a.first, "1000", "powrót przywraca listę popularną");
    assert.strictEqual(s3a.sort, "popularity", "powrót przywraca sortowanie Szukaj");
    assert.strictEqual(s3a.sortDisabled, false, "sortowanie Szukaj jest aktywne");
    assert.strictEqual(s3a.topActive, false, "zakładka Top 100 przestaje być aktywna");

    await page.click("#zakladka-top");
    await page.waitForFunction(
      () => document.querySelectorAll("#siatka .karta").length === 99,
      null,
      { timeout: 5000, polling: 100 }
    );
    const s3b = await page.evaluate(() => ({
      first: document.querySelector("#siatka .karta")?.dataset.id,
      last: [...document.querySelectorAll("#siatka .karta")].at(-1)?.dataset.id,
    }));
    assert.strictEqual(s3b.first, "2001", "Top 100 po powrocie nadal ma 99 i pierwszy 2001");
    assert.strictEqual(s3b.last, "2099", "Top 100 po powrocie kończy się na 2099");

    // --- 5. Ukrycie z popularnej nie ukrywa tego samego tytułu z Top 100
    // (ukrywamy 1000 na Popularne, ale 2000 jest już ukryty z Top; testujemy
    //  osobny klucz: po ukryciu 1000 Top 100 nadal ma 99, a Popularne nadal 20)
    await page.click("#zakladka-szukaj");
    await page.waitForFunction(
      () => document.querySelectorAll("#siatka .karta").length === 20,
      null,
      { timeout: 5000, polling: 100 }
    );
    await page.evaluate(() => {
      window.confirm = () => true;
    });
    const popularFirst = await page.locator("#siatka .karta").first().getAttribute("data-id");
    await page.locator("#siatka .karta").first().locator(".karta-ukryj").click();
    await page.waitForFunction(
      (id) =>
        document.querySelectorAll("#siatka .karta").length === 20 &&
        !document.querySelector(`#siatka .karta[data-id="${id}"]`),
      popularFirst,
      { timeout: 5000, polling: 100 }
    );
    const s4 = await page.evaluate(() => ({
      popularCards: document.querySelectorAll("#siatka .karta").length,
      popularHidden: localStorage.getItem("hiddenMovies"),
      topHidden: localStorage.getItem("topHiddenMovies"),
      firstPopular: document.querySelector("#siatka .karta")?.dataset.id,
    }));
    assert.strictEqual(s4.popularCards, 20, "Popularne napełnia się z powrotem do 20");
    assert(s4.popularHidden && s4.popularHidden.includes("movie_" + popularFirst), "Popularne zapisuje swój klucz");
    assert(s4.topHidden && s4.topHidden.includes("movie_2000"), "Top 100 nadal ma swój klucz");
    assert.strictEqual(s4.firstPopular, "1001", "ukryty 1000 zastąpiony następnym tytułem");

    // --- 6. Reload: ukrycie Top 100 nadal działa z localStorage
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForFunction(
      () => document.querySelectorAll("#siatka .karta").length === 20,
      null,
      { timeout: 5000, polling: 100 }
    );
    await page.evaluate(() => {
      document
        .querySelectorAll("#logowanie, [role=\"dialog\"], .modal, .modal-overlay, .logowanie")
        .forEach((el) => el.style.setProperty("display", "none", "important"));
    });
    await page.click("#zakladka-top");
    await page.waitForFunction(
      () => document.querySelectorAll("#siatka .karta").length === 99,
      null,
      { timeout: 10000, polling: 100 }
    );
    const s5 = await page.evaluate(() => ({
      first: document.querySelector("#siatka .karta")?.dataset.id,
      cards: document.querySelectorAll("#siatka .karta").length,
      topStored: JSON.parse(localStorage.getItem("topHiddenMovies") || "[]"),
    }));
    assert.strictEqual(s5.cards, 99, "po reloadu Top 100 ma 99 kart");
    assert.strictEqual(s5.first, "2001", "po reloadu ukryty 2000 nadal znika");
    assert(s5.topStored.includes("movie_2000"), "po reloadu klucz Top 100 jest wczytany");

    // --- 7. Baner testowy: ?test=1 pokazuje baner, zwykły adres go nie pokazuje
    await page.goto(`http://127.0.0.1:${port}/?test=1`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(
      () => {
        const baner = document.getElementById("baner-testowy");
        return baner && !baner.hidden && document.body.classList.contains("mf-test");
      },
      null,
      { timeout: 5000, polling: 100 }
    );
    assert.match((await page.textContent("#baner-testowy")) || "", /strona testowa/i, "baner: widoczny na ?test=1");
    const geom = await page.evaluate(() => {
      const baner = document.getElementById("baner-testowy").getBoundingClientRect();
      const naglowek = document.querySelector(".naglowek").getBoundingClientRect();
      return {
        banerTop: Math.round(baner.top),
        banerHeight: Math.round(baner.height),
        naglowekTop: Math.round(naglowek.top),
        bodyPadding: getComputedStyle(document.body).paddingTop,
      };
    });
    assert.strictEqual(geom.banerTop, 0, "baner: przyklejony do góry");
    assert(geom.banerHeight >= 40 && geom.banerHeight <= 48, `baner: wysokość kompaktowa (obecnie ${geom.banerHeight}px)`);
    assert.strictEqual(geom.naglowekTop, 40, "baner: nagłówek startuje pod baner");
    assert.strictEqual(geom.bodyPadding, "40px", "baner: treść nie wchodzi pod baner");
    await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(
      () => {
        const baner = document.getElementById("baner-testowy");
        return baner && baner.hidden;
      },
      null,
      { timeout: 5000, polling: 100 }
    );

    console.log("✅ Testy „Top 100” przeszły (realny UI + stub TMDb):");
    console.log("   1. Top 100: 5 stron -> 100 kart, kolejność TMDb, sortowanie aktywne");
    console.log("   2. Sortowanie (ocena/TMDb) i filtr typu na Top 100");
    console.log("   3. Ukrycie z Top 100 -> 99, klucz w topHiddenMovies");
    console.log("   4. Szukaj <-> Top 100 bez mieszania danych i z powrotem do sortowania Szukaj");
    console.log("   5. Osobne klucze: ukrycie z popularnej nie zmienia Top 100");
    console.log("   6. Persistencja ukrycia Top 100 po reload");
    console.log("   7. Baner testowy: widoczny na ?test=1, ukryty na zwykłym adresie");
  } catch (e) {
    console.error("❌ Testy „Top 100” NIE przeszły:");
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