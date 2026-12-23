// tests/baner-ikony.js
// Test nowych ikon PWA (180/192/512) i banera w nagłówku z logo Seansik.
// Uruchomienie: npm test   (wymaga: npm install && npx playwright install chromium)
//
// Sprawdza:
//   1. manifest.json wskazuje dokładnie ikony 180/192/512, typ PNG, purpose any,
//      a pliki faktycznie mają te wymiary i się ładują.
//   2. linki apple-touch-icon (180) i icon (192) w index.html istnieją, wskazują
//      na nowe pliki i się ładują z poprawnymi wymiarami.
//   3. baner w nagłówku (.logo-baner img) ma obraz img/baner.png 1135x400, alt
//      "Seansik moje filmy", proporcje 1135:400 bez ucinania i bez zniekształcenia.
//   4. baner w nagłówku jest nad formularzem wyszukiwania, a po ukryciu ekranu
//      logowania (czyli po zalogowaniu) jest widoczny; nie zasłania nawigacji
//      ani nie wystaje za krawędzie viewportu.
//   5. na telefonie 390x844 i desktopie 1280x800 baner jest responsywny, a strona
//      nie ma poziomego przewijania.
//   6. brak błędów konsoli ani pageerror.
//   7. baner testowy jest ukryty na głównej stronie i widoczny tylko na adresie testowym.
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
      if (urlPath === "/moje-filmy-test/" || urlPath.startsWith("/moje-filmy-test/")) {
        urlPath = urlPath.slice("/moje-filmy-test".length) || "/index.html";
      }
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

// Stabilny odpowiedź TMDb: test banera/ikon nie potrzebuje prawdziwych danych,
// a blokowanie API po pierwszym renderze mogłoby zostawić błędy w konsoli.
async function stubTMDb(page) {
  await page.route("**/api.themoviedb.org/**", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ results: [], total_pages: 0 }),
    })
  );
}

async function bannerInfo(page) {
  return page.evaluate(() => {
    const section = document.querySelector(".logo-baner");
    const img = section ? section.querySelector("img") : null;
    if (!section || !img) return null;
    const sectionRect = section.getBoundingClientRect();
    const imgRect = img.getBoundingClientRect();
    const cs = getComputedStyle(img);
    const form = document.getElementById("formularz-szukania");
    const nav = document.querySelector(".nawigacja");
    const account = document.querySelector(".konto");
    const version = document.querySelector(".wersja");
    return {
      alt: img.alt,
      src: img.getAttribute("src"),
      naturalWidth: img.naturalWidth,
      naturalHeight: img.naturalHeight,
      complete: img.complete,
      sectionWidth: sectionRect.width,
      sectionHeight: sectionRect.height,
      bannerWidth: sectionRect.width,
      bannerHeight: sectionRect.height,
      bannerLeft: sectionRect.left,
      bannerRight: sectionRect.right,
      imgWidth: imgRect.width,
      imgHeight: imgRect.height,
      imgTop: imgRect.top,
      imgBottom: imgRect.bottom,
      imgLeft: imgRect.left,
      imgRight: imgRect.right,
      headerTop: sectionRect.top,
      headerBottom: sectionRect.bottom,
      formTop: form ? form.getBoundingClientRect().top : null,
      navTop: nav ? nav.getBoundingClientRect().top : null,
      navBottom: nav ? nav.getBoundingClientRect().bottom : null,
      accountLeft: account ? account.getBoundingClientRect().left : null,
      accountRight: account ? account.getBoundingClientRect().right : null,
      accountWidth: account ? account.getBoundingClientRect().width : 0,
      accountTop: account ? account.getBoundingClientRect().top : null,
      accountBottom: account ? account.getBoundingClientRect().bottom : null,
      versionLeft: version ? version.getBoundingClientRect().left : null,
      versionRight: version ? version.getBoundingClientRect().right : null,
      versionWidth: version ? version.getBoundingClientRect().width : 0,
      versionTop: version ? version.getBoundingClientRect().top : null,
      versionBottom: version ? version.getBoundingClientRect().bottom : null,
      maxWidth: cs.maxWidth,
      objectFit: cs.objectFit,
      aspectRatio: cs.aspectRatio,
      position: cs.position,
      borderRadius: cs.borderRadius,
      innerWidth: window.innerWidth,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
}

async function checkResponsive(page, width, height) {
  await page.setViewportSize({ width, height });
  await page.waitForTimeout(150);
  const info = await bannerInfo(page);
  assert(info, `brak .logo-baner przy ${width}x${height}`);
  assert(info.scrollWidth <= info.innerWidth + 1, `poziome przewijanie przy ${width}x${height}: ${info.scrollWidth} > ${info.innerWidth}`);
  assert(info.imgWidth > 0 && info.imgHeight > 0, `baner ma zerowe wymiary przy ${width}x${height}`);
  assert(info.bannerWidth > 0 && info.bannerHeight > 0, `baner ma zerową wysokość przy ${width}x${height}`);
  assert(info.bannerWidth <= width + 1, `baner szerszy niż viewport przy ${width}x${height}: ${info.bannerWidth}`);
  assert(info.bannerWidth <= 230, `baner na desktopie/zboczu jest za szeroki: ${info.bannerWidth}`);
  assert(info.bannerWidth >= 170, `baner na telefonie jest za mały: ${info.bannerWidth}`);
  assert(Math.abs(info.bannerWidth - info.imgWidth) < 1, "szerokość kontenera i obrazu się różni");
  assert(Math.abs(info.bannerHeight - info.imgHeight) < 2, "wysokość kontenera i obrazu się różni");
  const expectedHeight = (info.bannerWidth * 400) / 1135;
  assert(
    Math.abs(info.imgHeight - expectedHeight) < 2,
    `obraz banera jest zniekształcony przy ${width}x${height}: ${info.imgHeight} != ${expectedHeight}`
  );
  assert(info.formTop !== null && info.formTop >= info.headerBottom - 1, "baner nachodzi na formularz wyszukiwania");
  const navOverlap =
    info.navTop !== null &&
    info.navBottom !== null &&
    info.headerBottom > info.navTop &&
    info.navBottom > info.headerTop;
  assert(!navOverlap, "baner nachodzi na nawigację");
  if (info.accountLeft !== null && info.accountWidth > 0) {
    assert(info.bannerRight <= info.accountLeft - 1, "baner nachodzi na przycisk konta");
  }
  if (info.versionLeft !== null && info.versionWidth > 0) {
    assert(info.bannerRight <= info.versionLeft - 1, `baner nachodzi na status Firebase: bannerRight=${info.bannerRight}, versionLeft=${info.versionLeft}`);
    assert(info.versionRight <= width + 1, "status Firebase wychodzi za prawą krawędź");
  }
  return info;
}

async function main() {
  const server = await startServer();
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/`;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

  const consoleErrors = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });
  page.on("pageerror", (err) => consoleErrors.push(`pageerror: ${err}`));

  try {
    await stubTMDb(page);
    await page.goto(url, { waitUntil: "domcontentloaded" });

    // Baner ma się pojawić i obraz ma się wgrać; nie czekamy na dane TMDb.
    await page.waitForFunction(
      () => {
        const img = document.querySelector(".logo-baner img");
        return img && img.complete && img.naturalWidth === 1135 && img.naturalHeight === 400;
      },
      null,
      { timeout: 15000 }
    );

    // --- 1. manifest.json: ikony 180/192/512, PNG, purpose any, prawdziwe wymiary ---
    const manifest = await page.evaluate(async () => {
      const response = await fetch("manifest.json", { cache: "no-store" });
      if (!response.ok) throw new Error(`manifest.json: HTTP ${response.status}`);
      return response.json();
    });
    assert(Array.isArray(manifest.icons), "manifest.json nie ma tablicy icons");
    const expectedIcons = new Map([
      ["img/icon-180.png", 180],
      ["img/icon-192.png", 192],
      ["img/icon-512.png", 512],
    ]);
    for (const [src, size] of expectedIcons) {
      const icon = manifest.icons.find((entry) => entry.src === src);
      assert(icon, `manifest.json brak ikony ${src}`);
      assert.strictEqual(icon.sizes, `${size}x${size}`, `źle sizes dla ${src}`);
      assert.strictEqual(icon.type, "image/png", `źle type dla ${src}`);
      assert.strictEqual(icon.purpose, "any", `źle purpose dla ${src}`);
      const dims = await page.evaluate(async (imageSrc) => {
        const image = new Image();
        image.src = imageSrc;
        await image.decode();
        return { width: image.naturalWidth, height: image.naturalHeight };
      }, src);
      assert.strictEqual(dims.width, size, `rzeczywista szerokość ${src} to ${dims.width}, oczekiwano ${size}`);
      assert.strictEqual(dims.height, size, `rzeczywista wysokość ${src} to ${dims.height}, oczekiwano ${size}`);
    }

    // --- 2. linki w index.html: apple-touch-icon 180 i icon 192 ---
    const links = await page.evaluate(() => ({
      apple: document.querySelector('link[rel="apple-touch-icon"]')?.getAttribute("href"),
      icon: document.querySelector('link[rel="icon"]')?.getAttribute("href"),
      manifest: document.querySelector('link[rel="manifest"]')?.getAttribute("href"),
    }));
    assert.strictEqual(links.manifest, "manifest.json", "link rel=manifest nie wskazuje manifest.json");
    assert.strictEqual(links.apple, "img/icon-180.png", "apple-touch-icon nie wskazuje img/icon-180.png");
    assert.strictEqual(links.icon, "img/icon-192.png", "icon nie wskazuje img/icon-192.png");
    for (const [src, size] of [
      ["img/icon-180.png", 180],
      ["img/icon-192.png", 192],
    ]) {
      const dims = await page.evaluate(async (imageSrc) => {
        const image = new Image();
        image.src = imageSrc;
        await image.decode();
        return { width: image.naturalWidth, height: image.naturalHeight };
      }, src);
      assert.strictEqual(dims.width, size, `link ${src} ma ${dims.width}x${dims.height}, oczekiwano ${size}`);
    }

    // --- 3. baner w nagłówku: obraz 1135x400, alt, proporcje i brak zniekształceń ---
    const banner = await bannerInfo(page);
    assert(banner, "brak .logo-baner w nagłówku");
    assert.strictEqual(banner.alt, "Seansik moje filmy", "alt banera nie jest 'Seansik moje filmy'");
    assert.strictEqual(banner.src, "img/baner.png", "src banera nie jest img/baner.png");
    assert.strictEqual(banner.naturalWidth, 1135, `naturalWidth banera to ${banner.naturalWidth}, oczekiwano 1135`);
    assert.strictEqual(banner.naturalHeight, 400, `naturalHeight banera to ${banner.naturalHeight}, oczekiwano 400`);
    assert.match(banner.aspectRatio, /1135\s*\/\s*400/, `aspect-ratio banera to ${banner.aspectRatio}`);
    assert.strictEqual(banner.position, "static", "baner nie może być przypięty/absolute");
    assert(banner.sectionWidth > 0 && banner.sectionHeight > 0, "baner ma zerowe wymiary");
    assert(Math.abs(banner.sectionWidth - banner.imgWidth) < 1, "kontener banera nie jest identyczny z obrazem");
    assert(Math.abs(banner.sectionHeight - banner.imgHeight) < 2, "kontener banera nie ma wysokości obrazu");
    assert(
      Math.abs(banner.imgHeight - banner.imgWidth * (400 / 1135)) < 2,
      "obraz banera jest zniekształcony"
    );

    // --- 4. baner w nagłówku, nad formularzem, a po zalogowaniu (ukryciu #logowanie) jest widoczny ---
    const loginState = await page.evaluate(() => {
      const login = document.getElementById("logowanie");
      const banner = document.querySelector(".logo-baner img");
      const header = document.querySelector(".naglowek");
      if (!login || !banner || !header) return null;
      const loginRect = login.getBoundingClientRect();
      const bannerRect = banner.getBoundingClientRect();
      const headerRect = header.getBoundingClientRect();
      return {
        hidden: login.hidden,
        loginVisible:
          loginRect.width > 0 && loginRect.height > 0 && getComputedStyle(login).visibility !== "hidden",
        bannerVisible:
          bannerRect.width > 0 && bannerRect.height > 0 && getComputedStyle(banner).visibility !== "hidden",
        headerVisible:
          headerRect.width > 0 && headerRect.height > 0 && getComputedStyle(header).visibility !== "hidden",
        loginCoversHeader:
          loginRect.left <= headerRect.left &&
          loginRect.right >= headerRect.right &&
          loginRect.top <= headerRect.top &&
          loginRect.bottom >= headerRect.bottom,
      };
    });
    assert(loginState, "nie udało się odczytać stanu nagłówka i ekranu logowania");
    assert(!loginState.hidden, "ekran logowania nie jest widoczny przed zalogowaniem");
    assert(loginState.loginVisible, "ekran logowania jest ukryty/niewidoczny");
    assert(loginState.bannerVisible, "obraz banera nie ładuje się pod ekranem logowania");
    assert(loginState.headerVisible, "nagłówek z banerem nie jest widoczny pod ekranem logowania");
    assert(loginState.loginCoversHeader, "ekran logowania nie zasłania nagłówka przed zalogowaniem");

    // auth.js po zalogowaniu ustawia hidden=true; symulujemy ten stan, żeby sprawdzić widoczność nagłówka.
    await page.evaluate(() => {
      document.getElementById("logowanie").hidden = true;
    });
    await page.waitForTimeout(100);
    const afterLogin = await page.evaluate(() => {
      const login = document.getElementById("logowanie");
      const banner = document.querySelector(".logo-baner img");
      const header = document.querySelector(".naglowek");
      const form = document.getElementById("formularz-szukania");
      if (!login || !banner || !header || !form) return null;
      const loginRect = login.getBoundingClientRect();
      const bannerRect = banner.getBoundingClientRect();
      const headerRect = header.getBoundingClientRect();
      const formRect = form.getBoundingClientRect();
      const account = document.querySelector(".konto");
      const accountRect = account ? account.getBoundingClientRect() : null;
      return {
        hidden: login.hidden,
        bannerVisible: bannerRect.width > 0 && bannerRect.height > 0 && getComputedStyle(banner).visibility !== "hidden",
        headerVisible: headerRect.width > 0 && headerRect.height > 0 && getComputedStyle(header).visibility !== "hidden",
        headerTop: headerRect.top,
        headerBottom: headerRect.bottom,
        formTop: formRect.top,
        innerHeight: window.innerHeight,
        accountVisible: accountRect ? accountRect.width > 0 && accountRect.height > 0 : false,
        accountLeft: accountRect ? accountRect.left : null,
        bannerRight: bannerRect.right,
      };
    });
    assert.strictEqual(afterLogin.hidden, true, "nie udało się ukryć ekranu logowania");
    assert(afterLogin.bannerVisible, "baner nie jest widoczny po zalogowaniu (po ukryciu ekranu logowania)");
    assert(afterLogin.headerVisible, "nagłówek nie jest widoczny po zalogowaniu");
    assert(afterLogin.headerTop >= 0, "nagłówek wychodzi za lewą/górną krawędź");
    assert(afterLogin.headerBottom <= afterLogin.innerHeight, "nagłówek wychodzi za dolną krawędź viewportu");
    assert(afterLogin.formTop >= afterLogin.headerBottom - 1, "baner nachodzi na formularz wyszukiwania");
    if (afterLogin.accountVisible) {
      assert(afterLogin.bannerRight <= afterLogin.accountLeft - 1, "baner nachodzi na przycisk konta");
    }

    // --- 5. responsywność: telefon 390x844, tablet 768x1024 i desktop 1280x800 ---
    const mobile = await checkResponsive(page, 390, 844);
    const tablet = await checkResponsive(page, 768, 1024);
    const desktop = await checkResponsive(page, 1280, 800);
    assert(mobile.bannerWidth > 0 && desktop.bannerWidth > 0, "baner nie ma wymiarów");
    assert(tablet.bannerWidth > 0 && tablet.bannerWidth <= 768 + 1, "baner ma nieprawidłowe wymiary na tablecie");
    assert(mobile.bannerWidth >= 170 && mobile.bannerWidth <= 230, `baner na telefonie ma zły rozmiar: ${mobile.bannerWidth}`);
    assert(desktop.bannerWidth >= 200 && desktop.bannerWidth <= 230, `baner na desktopie ma zły rozmiar: ${desktop.bannerWidth}`);
    assert(mobile.bannerWidth <= 390 + 1, `baner na telefonie szerszy niż viewport: ${mobile.bannerWidth}`);

    // --- 7. baner testowy: ukryty na głównej, widoczny tylko na adresie testowym ---
    const productionBanner = await page.evaluate(() => {
      const banner = document.getElementById("baner-testowy");
      return {
        hidden: banner ? banner.hidden : true,
        mfTest: document.body.classList.contains("mf-test"),
        text: banner ? banner.textContent.trim() : "",
      };
    });
    assert.strictEqual(productionBanner.hidden, true, "baner testowy jest widoczny na stronie głównej");
    assert.strictEqual(productionBanner.mfTest, false, "klasa mf-test jest ustawiona na stronie głównej");
    assert.match(productionBanner.text, /To strona testowa/, "baner testowy nie zawiera komunikatu");

    await page.goto(`${url}moje-filmy-test/`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(200);
    const testBanner = await page.evaluate(() => {
      const banner = document.getElementById("baner-testowy");
      return {
        hidden: banner ? banner.hidden : true,
        mfTest: document.body.classList.contains("mf-test"),
        text: banner ? banner.textContent.trim() : "",
      };
    });
    assert.strictEqual(testBanner.hidden, false, "baner testowy nie jest widoczny na adresie testowym");
    assert.strictEqual(testBanner.mfTest, true, "klasa mf-test nie jest ustawiona na adresie testowym");
    assert.match(testBanner.text, /To strona testowa/, "baner testowy nie zawiera komunikatu");

    await page.goto(url, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(100);

    // --- 6. brak błędów konsoli ---
    assert.strictEqual(consoleErrors.length, 0, `błędy konsoli:\n${consoleErrors.join("\n")}`);

    console.log("✅ Test banera i ikon przeszedł:");
    console.log("   1. manifest: ikony 180/192/512 (PNG, purpose any), pliki o właściwych wymiarach");
    console.log("   2. linki: apple-touch-icon 180, icon 192, manifest.json");
    console.log("   3. baner w nagłówku: img/baner.png 1135x400, alt 'Seansik moje filmy', proporcje 1135:400, bez zniekształceń");
    console.log("   4. baner w nagłówku nad formularzem; po ukryciu #logowanie nagłówek jest widoczny i nie wychodzi za viewport");
    console.log(`   5. responsywność: 390x844 (szerokość ${mobile.bannerWidth}px), 768x1024 (szerokość ${tablet.bannerWidth}px) i 1280x800 (szerokość ${desktop.bannerWidth}px), bez poziomego przewijania`);
    console.log("   6. brak błędów konsoli i pageerror");
    console.log("   7. baner testowy: ukryty na głównej i widoczny na adresie testowym");
  } finally {
    await browser.close();
    await new Promise((resolve) => server.close(resolve));
  }
}

main().catch((err) => {
  console.error("❌ Test banera i ikon nie przeszedł:");
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});