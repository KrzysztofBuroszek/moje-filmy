// Test E2E drugiego przypadku: konto na próbę z danymi, a „Załóż konto” z
// NOŻYM e-mailem. Oczekiwane: konta się łączy (ten sam UID), dane zostają
// w tym samym miejscu, bez kopiowania i bez duplikatów.
//
// Uruchomienie: node tests/e2e-polaczenie.js
//
// Moduły Firebase są podmienione na mocki w pamięci (tests/mock-*.mjs).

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

async function nowaStrona(browser, port, seed, uzytkownicy, startZalogowany = null) {
  const page = await browser.newPage();
  const bledy = [];
  page.on("pageerror", (e) => bledy.push(e.message));

  await page.route("**/firebase-app.js", (route) =>
    route.fulfill({ status: 200, contentType: "text/javascript", body: fs.readFileSync(path.join(__dirname, "mock-app.mjs"), "utf8") })
  );
  await page.route("**/firebase-auth.js", (route) =>
    route.fulfill({ status: 200, contentType: "text/javascript", body: fs.readFileSync(path.join(__dirname, "mock-auth.mjs"), "utf8") })
  );
  await page.route("**/firebase-firestore.js", (route) =>
    route.fulfill({ status: 200, contentType: "text/javascript", body: fs.readFileSync(path.join(__dirname, "mock-firestore.mjs"), "utf8") })
  );

  await page.addInitScript(({ seed, uzytkownicy: uzy, start }) => {
    window.__MOCK_SEED = seed;
    window.__MOCK_AUTH_USERS = uzy;
    if (start) window.__MOCK_AUTH_START = start;
  }, { seed, uzytkownicy: uzytkownicy, start: startZalogowany });

  await page.goto(`http://127.0.0.1:${port}/?anon=1`, { waitUntil: "domcontentloaded" });
  const oczekiwany = startZalogowany || "Konto na próbę";
  await page.waitForFunction(
    (tekst) => (document.getElementById("uzytkownik") || {}).textContent?.includes(tekst),
    oczekiwany,
    { timeout: 15000 }
  );
  return { page, bledy };
}

async function zalozKonto(page, email, haslo) {
  await page.click("#ustawienia");
  await page.waitForSelector("#panel-ustawien:not([hidden])", { timeout: 5000 });
  await page.click("#przycisk-zaloz-konto");
  await page.fill("#logowanie-email", email);
  await page.fill("#logowanie-haslo", haslo);
  await page.click("#przycisk-zaloguj");
}

(async () => {
  const server = await serwer();
  const port = server.address().port;
  const browser = await chromium.launch();
  const bledy = [];

  // A) nowy e-mail → połączenie konta (ten sam UID, dane bez zmian)
  {
    const { page, bledy: bledyStrony } = await nowaStrona(browser, port, {
      "users/anon-1/watched/movie_1": { typer: "movie", id: 1, hidden: false },
      "users/anon-1/personal/movie_1": { ocena: 9 },
      "users/anon-1/settings/family": { familyId: "F1" },
      "families/F1": { members: ["anon-1"], nazwa: "Rodzina" }
    }, {});

    await zalozKonto(page, "nowy@example.com", "haslo456");

    await page.waitForFunction(
      () => (document.getElementById("uzytkownik") || {}).textContent?.includes("nowy@example.com"),
      null,
      { timeout: 15000 }
    );

    const stan = await page.evaluate(() => ({
      uid: window.__mfAuth.obiekt?.uid,
      taSamaLista: window.__mockFirestore.zawiera("users/anon-1/watched/movie_1"),
      taSamaOcena: window.__mockFirestore.zawiera("users/anon-1/personal/movie_1"),
      taSamaUstawienie: window.__mockFirestore.zawiera("users/anon-1/settings/family"),
      duplikaty: window.__mockFirestore.klucze().filter((k) => k.startsWith("users/uid-")).length,
      rodzina: window.__mockFirestore.dane("families/F1")
    }));

    if (stan.uid !== "anon-1") bledy.push("A: UID się zmienił przy połączeniu (" + stan.uid + ")");
    if (!stan.taSamaLista || !stan.taSamaOcena || !stan.taSamaUstawienie) bledy.push("A: dane zniknęły po połączeniu");
    if (stan.duplikaty !== 0) bledy.push("A: pojawiły się duplikaty danych pod nowym UID");
    if (!stan.rodzina || !stan.rodzina.members.includes("anon-1")) bledy.push("A: lista rodzinna nie zachowała członkostwa");
    if (bledyStrony.length) bledy.push("A: błędy strony: " + bledyStrony.join(" | "));

    await page.close();
  }

  // B) istniejący e-mail, ale BEZ listy rodzinnej → migracja bez błędu
  {
    const { page, bledy: bledyStrony } = await nowaStrona(browser, port, {
      "users/anon-1/watched/movie_7": { typer: "movie", id: 7, hidden: false },
      "users/anon-1/pending/t_3": { tytul: "Oczekuje", ocena: 2 }
    }, { "user@example.com": { uid: "real-1", haslo: "haslo123" } });

    await zalozKonto(page, "user@example.com", "haslo123");

    await page.waitForFunction(
      () => (document.getElementById("uzytkownik") || {}).textContent?.includes("user@example.com"),
      null,
      { timeout: 15000 }
    );

    const stan = await page.evaluate(() => ({
      noweWatched: window.__mockFirestore.zawiera("users/real-1/watched/movie_7"),
      nowePending: window.__mockFirestore.zawiera("users/real-1/pending/t_3"),
      anonimowe: window.__mockFirestore.klucze().filter((k) => k.startsWith("users/anon-1/")).length
    }));

    if (!stan.noweWatched || !stan.nowePending) bledy.push("B: dane nie zostały skopiowane");
    if (stan.anonimowe !== 0) bledy.push("B: dane anonimowe nie zostały usunięte (" + stan.anonimowe + ")");
    if (bledyStrony.length) bledy.push("B: błędy strony: " + bledyStrony.join(" | "));

    await page.close();
  }

  // C) anonimowy + „Zaloguj się” z istniejącym e-mailem → migracja
  //    (użytkownik klika zwykłe „Zaloguj się”, nie „Załóż konto”)
  {
    const { page, bledy: bledyStrony } = await nowaStrona(browser, port, {
      "users/anon-1/watched/movie_3": { typer: "movie", id: 3, hidden: false },
      "users/anon-1/personal/movie_3": { ocena: 6 }
    }, { "user@example.com": { uid: "real-1", haslo: "haslo123" } });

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

    const stan = await page.evaluate(() => ({
      noweWatched: window.__mockFirestore.zawiera("users/real-1/watched/movie_3"),
      nowePersonal: window.__mockFirestore.zawiera("users/real-1/personal/movie_3"),
      anonimowe: window.__mockFirestore.klucze().filter((k) => k.startsWith("users/anon-1/")).length
    }));

    if (!stan.noweWatched || !stan.nowePersonal) bledy.push("C: dane nie zostały skopiowane przy „Zaloguj się”");
    if (stan.anonimowe !== 0) bledy.push("C: dane anonimowe nie zostały usunięte (" + stan.anonimowe + ")");
    if (bledyStrony.length) bledy.push("C: błędy strony: " + bledyStrony.join(" | "));

    await page.close();
  }

  // D) zalogowane prawdziwe konto nie może przejąć danych starego konta anonimowego
  //    (np. z innej przeglądarki) — migracja działa tylko przy łączeniu anonimowego
  //    z e-mailem w tej samej sesji.
  {
    const { page, bledy: bledyStrony } = await nowaStrona(browser, port, {
      "users/anon-1/watched/movie_4": { typer: "movie", id: 4, hidden: false },
      "users/real-1/watched/movie_5": { typer: "movie", id: 5, hidden: false }
    }, { "user@example.com": { uid: "real-1", haslo: "haslo123" } }, "user@example.com");

    await page.waitForTimeout(2500);

    const stan = await page.evaluate(() => ({
      anonimowe: window.__mockFirestore.klucze().filter((k) => k.startsWith("users/anon-1/")),
      realne: window.__mockFirestore.klucze().filter((k) => k.startsWith("users/real-1/")),
      uzytkownik: document.getElementById("uzytkownik").textContent
    }));

    if (stan.anonimowe.length !== 1) bledy.push("D: dane anonimowe zostały zmienione lub usunięte bez powodu");
    if (!stan.realne.some((k) => k.includes("movie_5"))) bledy.push("D: własne dane konta zniknęły");
    if (stan.realne.some((k) => k.includes("movie_4"))) bledy.push("D: dane anonimowe wniknęły do konta real-1");
    if (!stan.uzytkownik.includes("user@example.com")) bledy.push("D: nie zalogowano na koncie real-1");
    if (bledyStrony.length) bledy.push("D: błędy strony: " + bledyStrony.join(" | "));

    await page.close();
  }

  // E) „Wróć do konta próbnego” nie łączy konta i nie zmienia danych
  {
    const { page, bledy: bledyStrony } = await nowaStrona(browser, port, {
      "users/anon-1/watched/movie_8": { typer: "movie", id: 8, hidden: false },
      "users/anon-1/personal/movie_8": { ocena: 5 }
    }, {});

    await page.click("#ustawienia");
    await page.waitForSelector("#panel-ustawien:not([hidden])", { timeout: 5000 });
    await page.click("#przycisk-zaloz-konto");
    await page.waitForSelector("#przycisk-anuluj:not([hidden])", { timeout: 5000 });
    await page.click("#przycisk-anuluj");

    await page.waitForFunction(() => document.getElementById("logowanie").hidden, null, { timeout: 5000 });

    const stan = await page.evaluate(() => ({
      zalogowany: !!window.__mfAuth.obiekt,
      anonimowy: window.__mfAuth.obiekt?.isAnonymous === true,
      dane: window.__mockFirestore.klucze().filter((k) => k.startsWith("users/anon-1/")).length
    }));

    if (!stan.anonimowy) bledy.push("E: po „Wróć” nie jesteśmy już na koncie anonimowym");
    if (stan.dane !== 2) bledy.push("E: dane konta anonimowego zniknęły lub się zmieniły (" + stan.dane + ")");
    if (bledyStrony.length) bledy.push("E: błędy strony: " + bledyStrony.join(" | "));

    await page.close();
  }

  console.log("E2E POŁĄCZENIA I MIGRACJI: " + (bledy.length ? "NIE POWIODŁO SIĘ" : "OK"));
  bledy.forEach((b) => console.log(" - " + b));
  await browser.close();
  server.close();
  if (bledy.length) process.exit(1);
})();