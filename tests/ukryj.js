// tests/ukryj.js
// Automatyczny tester funkcji „Ukryj” na liście Popularne (realny app.js w Chromium).
// Uruchomienie: npm test   (wymaga: npm install && npx playwright install chromium)
//
// Inżynieria deterministyczna:
//  - po pierwszym wczytaniu źródła danych (siatka zrealizowana) blokujemy dalsze
//    żądania zewnętrzne, żeby aplikacja nie odświeżyła listy i nie nadpisała seeda;
//  - seed 21 filmów (limit Popularne = 20) wstrzykiwany przez window.__seed21;
//  - akcje ukrycia i klawiatura wykonywane PRAWDZIWYM UI (realny click / realny
//    Enter na realnym przycisku/karcie), nie syntetycznym dispatchem na body.
//
// Sprawdza:
//   1. Na liście Popularne karty mają przycisk „Ukryj” (limit 20).
//   2. Zakres: fabryka bez flagi showHide nie tworzy „Ukryj”; karta jako DIV.
//   3. Ukrycie jednej karty (realny click) -> siatka do 20, karta znika,
//      klucz trafia do localStorage i hiddenKeys.
//   4. Klawiatura (realny Enter): na karcie otwiera szczegóły; na przycisku „Ukryj”
//      NIE otwiera szczegółów (brak podwójnego otwarcia) i akcja wykona się raz.
//   5. Persistencja po „reload”: odczyt hiddenKeys z localStorage -> ukryta karta
//      nadal nie jest widoczna przy ponownym renderowaniu pełnej listy.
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

// Ukryj nakładki UI (np. panel logowania), które mogą blokować realny klik.
async function hideOverlays(page) {
  await page.evaluate(() => {
    document
      .querySelectorAll("#logowanie, [role=\"dialog\"], .modal, .modal-overlay, .logowanie")
      .forEach((el) => el.style.setProperty("display", "none", "important"));
  });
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

    // Poczekaj, aż aplikacja realnie narysuje pierwszą siatkę (dane wczytane),
    // potem zablokuj dalsze żądania zewnętrzne (żeby nic nie nadpisało seeda).
    await page
      .waitForFunction(() => document.querySelectorAll("#siatka .karta").length > 0, null, {
        timeout: 10000,
      })
      .catch(() => {});
    await page.waitForTimeout(500);
    await page.route("**/*", (route) => {
      const u = route.request().url();
      if (u.startsWith(`http://127.0.0.1:${port}`)) return route.continue();
      return route.abort();
    });

    // Jednorazowo wstrzyknij helper: siew 21 filmów (limit Popularne = 20).
    // Ukrywamy też confirm() (headless wywaliłby się na prawdziwym oknie).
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
        window.confirm = () => true;
        renderList();
      };
      // Symulacja reload: pełna lista 21 + hiddenKeys z localStorage -> render.
      window.__reloadSim = () => {
        hiddenKeys = new Set(JSON.parse(localStorage.getItem("hiddenMovies") || "[]"));
        currentItems = Array.from({ length: 21 }, (_, i) => ({
          id: 1000 + i,
          title: "Film " + i,
          mediaType: "movie",
        }));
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

    // --- 2. Zakres: fabryka bez flagi -> brak Ukryj; z flagą -> jest; karta jako DIV ---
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

    // --- 3. Ukryj jedną kartę PRAWDZIWYM klikiem -> refill do 20, karta znika, localStorage ---
    await page.evaluate(() => window.__seed21());
    await hideOverlays(page);
    const firstId = await page.locator("#siatka .karta").first().getAttribute("data-id");
    await page.locator("#siatka .karta").first().locator(".karta-ukryj").click();
    await page.waitForFunction(
      (id) =>
        document.querySelectorAll("#siatka .karta").length === 20 &&
        !document.querySelector(`#siatka .karta[data-id="${id}"]`),
      firstId,
      { timeout: 5000 }
    );
    const s3 = await page.evaluate((id) => ({
      firstId: id,
      cards: document.querySelectorAll("#siatka .karta").length,
      firstGone: !document.querySelector(`#siatka .karta[data-id="${id}"]`),
      stored: localStorage.getItem("hiddenMovies"),
      hiddenKeys: Array.from(hiddenKeys),
    }), firstId);
    assert.strictEqual(s3.cards, 20, "po ukryciu siatka napełnia się z powrotem do 20");
    assert.strictEqual(s3.firstGone, true, "ukryta karta nie może być na liście");
    assert(
      s3.stored && s3.stored.includes("movie_" + s3.firstId),
      "localStorage ma klucz movie_" + s3.firstId
    );
    assert(s3.hiddenKeys.includes("movie_" + s3.firstId), "hiddenKeys zawiera movie_" + s3.firstId);

    // --- 4. Klawiatura PRAWDZIWYM Enter: karta otwiera; przycisk NIE otwiera ---
    // Spy na openDetails/markMovieAsHidden, żeby zmierzyć liczbę wywołań (raz, nie dwa).
    await page.evaluate(() => {
      window.__seed21();
      window.__opened = 0;
      window.__hides = 0;
      window._o = openDetails;
      openDetails = function () {
        window.__opened++;
      };
      window._h = markMovieAsHidden;
      markMovieAsHidden = function (...a) {
        window.__hides++;
        return window._h.apply(null, a);
      };
    });
    // Enter na KARCIE (realny focus + realny keydown) -> otwiera szczegóły, nie ukrywa.
    await page.locator("#siatka .karta").first().focus();
    await page.keyboard.press("Enter");
    const r1 = await page.evaluate(() => ({ opened: window.__opened, hides: window.__hides }));
    assert.strictEqual(r1.opened, 1, "Enter na karcie otwiera szczegóły (kontrola pozytywna)");
    assert.strictEqual(r1.hides, 0, "Enter na karcie NIE ukrywa");

    // Enter na PRZYCISKU „Ukryj” (realny focus + realny Enter na BUTTON) ->
    // guard klawiatury nie może otworzyć szczegółów, a akcja ukrycia musi wykonać się RAZ.
    await page.evaluate(() => {
      window.__opened = 0;
      window.__hides = 0;
    });
    const btn = page.locator("#siatka .karta").first().locator(".karta-ukryj");
    await btn.focus();
    await page.keyboard.press("Enter");
    const r2 = await page.evaluate(() => ({ opened: window.__opened, hides: window.__hides }));
    assert.strictEqual(r2.opened, 0, "Enter na przycisku Ukryj NIE otwiera szczegółów (brak podwójnego otwarcia)");
    assert.strictEqual(r2.hides, 1, "Enter na przycisku Ukryj wykonuje akcję ukrycia RAZ");
    // Przywróć oryginalne funkcje.
    await page.evaluate(() => {
      openDetails = window._o;
      markMovieAsHidden = window._h;
    });

    // --- 5. Persistencja po „reload”: pełna lista + hiddenKeys z localStorage ---
    await page.evaluate(() => window.__seed21());
    await hideOverlays(page);
    await page.locator("#siatka .karta").first().locator(".karta-ukryj").click();
    await page.waitForFunction(() => document.querySelectorAll("#siatka .karta").length === 20, null, { timeout: 5000 });
    const s5 = await page.evaluate(() => {
      window.__reloadSim(); // jak reload: hiddenKeys z localStorage, pełna lista, render
      const ids = Array.from(document.querySelectorAll("#siatka .karta")).map((c) => c.dataset.id);
      return { hidden: ids.includes("1000"), count: ids.length, has1000: ids.includes("1000") };
    });
    assert.strictEqual(s5.hidden, false, "po reload-sim ukryta karta (1000) nadal niewidoczna");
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

    // --- 7. Przycisk "Ukryj" w ekranie szczegółów (dolny pasek) ---
    await page.evaluate(() => {
      // stabilny stub listy rodzinnej (bez Firebase): get/hasItem/addItem/removeItem
      window.__familyAdds = 0;
      window.__familyStub = {
        get: async () => ({ code: "TEST", name: "Test", memberCount: 1 }),
        hasItem: async () => false,
        addItem: async () => { window.__familyAdds += 1; },
        removeItem: async () => {},
        listItems: async () => [],
        create: async () => "TEST",
        join: async () => {},
        leave: async () => {},
      };
      Object.defineProperty(window, "mfFamily", {
        configurable: true,
        get: () => window.__familyStub,
        set: () => {}, // ignorujemy ewentualne nadpisanie przez family.js
      });
      // dane szczegółów bez zewnętrznych żądań (tester blokuje je)
      window.fetchDetails = async () => ({
        id: 1000,
        title: "Film Test",
        mediaType: "movie",
        poster_path: null,
        overview: "Opis testowy.",
        release_date: "2020-01-01",
        credits: { cast: [] },
      });
      window.fetchWatchProviders = async () => null;
      window.__seed21(); // czyści ukryte i buduje 20 kart (pierwsza: 1000)
    });
    await hideOverlays(page);
    await page.locator("#siatka .karta").first().locator(".karta-tytul").click();
    await page.waitForSelector("#szczegoly:not([hidden]) .przycisk-ukryj", { timeout: 5000 });
    const s7a = await page.evaluate(() => {
      const btn = document.querySelector("#szczegoly .przycisk-ukryj");
      return {
        ukryj: !!btn,
        label: btn ? btn.textContent : null,
        inBar: !!btn && btn.closest("#szczegoly-pasek-przyciski") !== null,
        rodzina: !!document.querySelector("#szczegoly .przycisk-rodzina"),
      };
    });
    assert.strictEqual(s7a.ukryj, true, "ekran szczegółów ma przycisk Ukryj w dolnym pasku");
    assert.strictEqual(s7a.label, "Ukryj", "przycisk nazywa się Ukryj");
    assert.strictEqual(s7a.inBar, true, "przycisk Ukryj jest w dolnym pasku przycisków");
    assert.strictEqual(s7a.rodzina, true, "ekran szczegółów ma też przycisk Rodzina");

    // realny click na Ukryj (confirm zastąpiony przez __seed21 na true)
    await page.locator("#szczegoly .przycisk-ukryj").click();
    await page.waitForFunction(() => document.querySelector("#szczegoly").hidden, null, { timeout: 5000 });
    const s7b = await page.evaluate(() => ({
      detailsHidden: document.querySelector("#szczegoly").hidden,
      cardGone: !document.querySelector('#siatka .karta[data-id="1000"]'),
      stored: localStorage.getItem("hiddenMovies"),
    }));
    assert.strictEqual(s7b.detailsHidden, true, "po ukryciu ekran szczegółów zamyka się");
    assert.strictEqual(s7b.cardGone, true, "ukryta pozycja znika z listy popularnej");
    assert(s7b.stored && s7b.stored.includes("movie_1000"), "ukrycie z szczegółów zapisuje klucz movie_1000");

    // --- 8. Dodanie na listę rodzinną z ekranu szczegółów też usuwa z popularnej ---
    await page.evaluate(() => {
      window.__seed21(); // czyści ukryte, pierwsza karta z powrotem 1000
      window.__familyAdds = 0;
    });
    await hideOverlays(page);
    await page.locator("#siatka .karta").first().locator(".karta-tytul").click();
    await page.waitForSelector("#szczegoly:not([hidden]) .przycisk-rodzina", { timeout: 5000 });
    const s8a = await page.evaluate(() => {
      const btn = document.querySelector("#szczegoly .przycisk-rodzina");
      return { label: btn ? btn.textContent : null, adds: window.__familyAdds };
    });
    assert.strictEqual(s8a.label, "Rodzina", "przycisk Rodzina startuje jako Rodzina (bez plusa)");
    assert.strictEqual(s8a.adds, 0, "jeszcze nic nie dodano");
    // realny click na "Rodzina" (dodanie + ukrycie z popularnej)
    await page.locator("#szczegoly .przycisk-rodzina").click();
    await page.waitForFunction(
      () => document.querySelector("#szczegoly .przycisk-rodzina")?.textContent === "Rodzina",
      null,
      { timeout: 5000 }
    );
    const s8b = await page.evaluate(() => ({
      label: document.querySelector("#szczegoly .przycisk-rodzina")?.textContent,
      adds: window.__familyAdds,
      hidden: localStorage.getItem("hiddenMovies"),
      cardGone: !document.querySelector('#siatka .karta[data-id="1000"]'),
    }));
    assert.strictEqual(s8b.label, "Rodzina", "po dodaniu przycisk nadal nazywa się Rodzina (bez znaku)");
    assert.strictEqual(s8b.adds, 1, "dodanie do listy rodzinnej wykonane raz");
    assert(s8b.hidden && s8b.hidden.includes("movie_1000"), "dodanie do listy rodzinnej też ukrywa z popularnej (movie_1000)");
    assert.strictEqual(s8b.cardGone, true, "po dodaniu do rodziny pozycja znika z listy popularnej");

    // --- 9. Brak listy rodzinnej: przycisk "Dołącz do rodziny" i dopisanie po zapisie ---
    await page.evaluate(() => {
      window.__familyAdds = 0;
      window.__familyState = { family: null, items: [] };
      window.__familyStub = {
        get: async () => window.__familyState.family,
        hasItem: async (id, mediaType) =>
          window.__familyState.items.some((entry) => entry.id === id && entry.mediaType === mediaType),
        addItem: async (item, mediaType) => {
          window.__familyState.items.push({ id: item.id, mediaType, title: item.title || item.name });
          window.__familyAdds += 1;
        },
        removeItem: async () => {},
        listItems: async () => window.__familyState.items,
        create: async (name) => {
          window.__familyState.family = { code: "TEST", name, memberCount: 1 };
          return "TEST";
        },
        join: async () => {},
        leave: async () => {},
      };
      Object.defineProperty(window, "mfFamily", {
        configurable: true,
        get: () => window.__familyStub,
        set: () => {}, // ignorujemy nadpisanie przez family.js
      });
      window.__seed21(); // czyści ukryte i buduje 20 kart (pierwsza: 1000)
    });
    await hideOverlays(page);
    // szczegóły z poprzedniego kroku są otwarte — zamykamy, żeby karta była klikalna
    const detailsOpen9 = await page.evaluate(() => !document.querySelector("#szczegoly").hidden);
    if (detailsOpen9) {
      await page.keyboard.press("Escape");
      await page.waitForFunction(() => document.querySelector("#szczegoly").hidden, null, { timeout: 5000 });
    }
    await page.locator("#siatka .karta").first().locator(".karta-tytul").click();
    await page.waitForSelector("#szczegoly:not([hidden]) .przycisk-rodzina", { timeout: 5000 });
    const s9a = await page.evaluate(() => {
      const btn = document.querySelector("#szczegoly .przycisk-rodzina");
      return { label: btn ? btn.textContent : null, hidden: btn ? btn.hidden : null };
    });
    assert.strictEqual(s9a.label, "Dołącz do rodziny", "bez listy rodzinnej przycisk nazywa się Dołącz do rodziny");
    assert.strictEqual(s9a.hidden, false, "bez listy rodzinnej przycisk jest widoczny");
    // realny click: szczegóły zamykają się i pokazuje się ekran założenia listy
    await page.locator("#szczegoly .przycisk-rodzina").click();
    await page.waitForFunction(() => document.querySelector("#szczegoly").hidden, null, { timeout: 5000 });
    const s9b = await page.evaluate(() => ({
      pending: window.mfPendingFamilyItem
        ? { id: window.mfPendingFamilyItem.item.id, mediaType: window.mfPendingFamilyItem.mediaType }
        : null,
      formVisible: !document.querySelector("#rodzina-brak").hidden,
      familyVisible: !document.querySelector("#rodzina-jest").hidden,
      familyTabActive: document.querySelector("#lista-rodzinna").classList.contains("aktywna"),
    }));
    assert(
      s9b.pending && s9b.pending.id === 1000 && s9b.pending.mediaType === "movie",
      "pozycja czeka na listę rodzinną (film 1000, movie)"
    );
    assert.strictEqual(s9b.formVisible, true, "pokazuje się formularz założenia listy rodzinnej");
    assert.strictEqual(s9b.familyVisible, false, "blok listy rodzinnej jest ukryty");
    assert.strictEqual(s9b.familyTabActive, true, "zakładka Rodzinna jest aktywna");
    // założenie listy: ta sama pozycja dopisuje się do listy
    await page.fill("#pole-rodzina-nazwa", "Rodzina Test");
    await page.click("#formularz-rodzina-zaloz button");
    await page.waitForFunction(() => !document.querySelector("#rodzina-jest").hidden, null, { timeout: 5000 });
    const s9c = await page.evaluate(() => ({
      adds: window.__familyAdds,
      pending: window.mfPendingFamilyItem || null,
      items: window.__familyState.items,
      family: window.__familyState.family,
    }));
    assert.strictEqual(s9c.adds, 1, "po założeniu dopisano dokładnie jedną pozycję");
    assert.strictEqual(s9c.pending, null, "po zapisie pozycja czekająca jest wyczyszczona");
    assert.strictEqual(s9c.items.length, 1, "na liście jest dokładnie jedna pozycja");
    assert.strictEqual(s9c.items[0] && s9c.items[0].id, 1000, "dodał się film 1000");
    assert.strictEqual(s9c.family && s9c.family.name, "Rodzina Test", "lista została założona z nazwą");

    console.log("✅ Testy „Ukryj” przeszły (realny UI: click + Enter):");
    console.log("   1. Popularne: 20 kart, każda z Ukryj");
    console.log("   2. Zakres fabryki: tylko Popularne ma Ukryj; karta jako DIV");
    console.log("   3. Ukrycie (realny click) + refill do 20 + localStorage");
    console.log("   4. Enter na karcie otwiera, Enter na Ukryj nie (bez podwójnego otwarcia), akcja raz");
    console.log("   5. Persistencja po reload (pełna lista + hiddenKeys)");
    console.log("   6. Klucz TV: tv_<id>");
    console.log("   7. Przycisk Ukryj w ekranie szczegółów (dolny pasek) + zamknięcie + znika z popularnej");
    console.log("   8. Dodanie na listę rodzinną z szczegółów też usuwa z popularnej (i wykonaje raz)");
    console.log("   9. Brak listy rodzinnej: przycisk „Dołącz do rodziny”, dopisanie po założeniu listy");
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