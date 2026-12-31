const WHATSAPP_NUMBER = "201217738215";
const WHATSAPP_URL = `https://wa.me/${WHATSAPP_NUMBER}`;
const DISCOUNT_MARKUP = 1.3; // "before discount" price = sale price * 1.3

// Google Apps Script Web App — still used for the live "N browsing now"
// presence badge (see startPresenceHeartbeat below). Checkout itself goes
// through WhatsApp again, not this backend.
const ORDERS_WEBAPP_URL = "https://script.google.com/macros/s/AKfycbxdWFWzjk6ntqRpmqqUUjR-X5-P8EiAGqBNXyXmrGvnGoKgwBv_isyOakd60aO2tLg/exec";

let PRODUCTS = [];
let currentSort = "default";
let currentQuery = "";
let currentCat = "all";
let pinnedProductId = null;

function formatPrice(p, lang) {
  const locale = lang === "en" ? "en-US" : "en-US";
  const suffix = lang === "en" ? " EGP" : " ج.م";
  return Math.round(p).toLocaleString(locale) + suffix;
}

function productName(p) {
  const lang = getLang();
  if (lang === "en" && p.nameEn) return p.nameEn;
  if (lang === "ar" && p.name) return p.name;
  return t().productName(p.id);
}

/* ---------------- Size + category ----------------
   products.json: "size" (free text, optional "sizeEn") and "cat" (one of CATS). */

const CATS = ["wall", "boxes", "table", "ramadan", "wear"];

function sizeText(p) {
  return (getLang() === "en" && p.sizeEn) || p.size || "";
}

// Products added from the dashboard have no "cat" yet, so guess it from the name.
function productCat(p) {
  if (CATS.includes(p.cat)) return p.cat;
  const n = p.name || "";
  if (/شنط|حقيبة|تيشيرت|بلوزة|شال|مريلة/.test(n)) return "wear";
  if (/رمضان|فانوس|مبخرة|بخور|شمعدان|مصحف/.test(n)) return "ramadan";
  if (/صينية|كوستر|أكواب|سفرة|تقديم|بيض/.test(n)) return "table";
  if (/علبة|صندوق|بوكس/.test(n)) return "boxes";
  if (/لوحة|تابلو|ساعة|مرآة|مرايا|كلم[ةه]|حائط/.test(n)) return "wall";
  return "ramadan";
}

// /p/<id>.html is a tiny static page carrying the product's own photo and name
// for link previews (see generate-share-pages.cjs); it forwards to index.html?p=<id>.
function shareUrl(p) {
  return `https://art-corner.org/p/${p.id}.html`;
}

// Mobile browsers' Share menu uses the canonical link, so point it at the open product.
function setCanonical(product) {
  const link = document.querySelector('link[rel="canonical"]');
  if (link) link.href = product ? shareUrl(product) : "https://art-corner.org/";
}

async function shareProduct(product, btn) {
  const url = shareUrl(product);
  try {
    if (navigator.share) {
      await navigator.share({ title: productName(product), url });
    } else {
      await navigator.clipboard.writeText(url);
      btn.textContent = t().linkCopied;
    }
  } catch (e) {
    // The visitor closed the share sheet.
  }
}

function originalPrice(product) {
  if (product && typeof product.originalPrice === "number") return product.originalPrice;
  const price = typeof product === "number" ? product : product.price;
  return Math.round(price * DISCOUNT_MARKUP);
}

function hasDiscount(product) {
  if (product && product.hideOriginal) return false;
  return originalPrice(product) > product.price;
}

function discountPercent(product) {
  const price = typeof product === "number" ? product : product.price;
  const orig = originalPrice(product);
  return Math.round((1 - price / orig) * 100);
}

function webpSrc(image) {
  return image.replace(/\.jpe?g$/i, ".webp");
}

// wa.me links can only pre-fill text, not attach a file - WhatsApp doesn't
// allow forcing a media send through a URL. The closest we can get to
// "send the product photo too" is putting the image's direct URL in the
// message text: WhatsApp auto-generates a link preview thumbnail for raw
// image URLs, so the picture still shows up in the chat, just as a link
// preview rather than a real attachment.
function whatsappLink(product) {
  const lang = getLang();
  const msg = product
    ? t().orderMsg(productName(product), formatPrice(product.price, lang), shareUrl(product), sizeText(product))
    : t().welcomeMsg;
  return `${WHATSAPP_URL}?text=${encodeURIComponent(msg)}`;
}

/* ---------------- Meta Pixel events ---------------- */

// eventId is optional — pass it for Purchase so the server-side Conversions
// API call (Code.gs) can report the exact same event and Meta de-duplicates
// the two instead of double-counting.
function trackPixel(event, params, eventId) {
  if (typeof fbq !== "function") return;
  if (eventId) fbq("track", event, params, { eventID: eventId });
  else fbq("track", event, params);
}

// One ViewContent per product per page load: this is what tells Meta who looked at what.
const viewedProducts = new Set();
function trackProductView(product) {
  if (viewedProducts.has(product.id)) return;
  viewedProducts.add(product.id);
  trackPixel("ViewContent", {
    content_ids: [String(product.id)],
    content_type: "product",
    content_name: productName(product),
    value: product.price,
    currency: "EGP",
  });
}

/* ---------------- GA4 events (mirrors the Pixel events above so we get a
   funnel + per-product interest breakdown in Google Analytics too) ------ */

function trackGA(event, params) {
  if (typeof gtag === "function") gtag("event", event, params);
}

function gaItem(product, qty) {
  return {
    item_id: String(product.id),
    item_name: productName(product),
    price: product.price,
    quantity: qty || 1,
  };
}

/* ---------------- Product image lightbox (click-to-zoom) ----------------
   Reuses the already-loaded <img> element (currentSrc, whichever the
   <picture> already picked and downloaded — webp or jpeg fallback) so
   opening the zoom costs zero extra network requests and can't slow the
   site down, no matter how many products/images the catalog grows to. */

// Tapping "ask about this piece" (card or lightbox) is the buying-intent
// moment: fire the same Pixel/GA4 events as before, then open WhatsApp.
function orderViaWhatsApp(product) {
  // Checkout happens inside WhatsApp, so tapping this button is a *contact*,
  // not a cart/checkout/purchase. One honest event per tap: Meta "Contact"
  // and GA4 "generate_lead" (real purchases are uploaded from the orders sheet).
  // AddToCart is kept (alongside Contact) only because Meta's catalog health check
  // needs it to match catalog items; InitiateCheckout/begin_checkout stay removed.
  trackPixel("AddToCart", {
    content_ids: [String(product.id)],
    content_type: "product",
    content_name: productName(product),
    value: product.price,
    currency: "EGP",
  });
  trackPixel("Contact", {
    content_ids: [String(product.id)],
    content_type: "product",
    content_name: productName(product),
    value: product.price,
    currency: "EGP",
  });
  trackGA("generate_lead", {
    currency: "EGP",
    value: product.price,
    items: [gaItem(product)],
  });
  window.open(whatsappLink(product), "_blank", "noopener");
}

function openLightbox(product, imgEl) {
  const overlay = document.getElementById("lightboxOverlay");
  const img = document.getElementById("lightboxImg");
  if (!overlay || !img) return;
  img.src = imgEl.currentSrc || imgEl.src;
  img.alt = imgEl.alt;

  const info = document.getElementById("lightboxInfo");
  if (info) {
    const lang = getLang();
    info.innerHTML = `
      <div class="lname">${productName(product)}</div>
      ${sizeText(product) ? `<div class="gsize">${t().sizeLabel}: ${sizeText(product)}</div>` : ""}
      <div class="gprice">
        ${hasDiscount(product) ? `<span class="old">${formatPrice(originalPrice(product), lang)}</span>` : ""}
        <span class="new">${formatPrice(product.price, lang)}</span>
      </div>
      <div class="ltrust">${t().trustShipping}</div>
      ${product.soldOut ? "" : `<button class="lask" type="button">${t().orderNow}</button>`}
      <button class="lshare" type="button">${t().share}</button>
    `;
    info.querySelector(".lask")?.addEventListener("click", () => orderViaWhatsApp(product));
    info.querySelector(".lshare").addEventListener("click", (e) => shareProduct(product, e.currentTarget));
  }
  overlay.classList.add("open");
  document.body.style.overflow = "hidden";
  setCanonical(product);
  trackProductView(product);

  trackGA("view_item", {
    currency: "EGP",
    value: product.price,
    items: [gaItem(product)],
  });
}

function closeLightbox() {
  const overlay = document.getElementById("lightboxOverlay");
  if (!overlay) return;
  overlay.classList.remove("open");
  document.body.style.overflow = "";
  setCanonical(PRODUCTS.find(p => String(p.id) === String(pinnedProductId)));
}

/* ---------------- Live visitor presence badge ----------------
   One tiny GET every ~25s to the same order backend — no new server, no
   library, and it's deferred to run-when-idle so it never competes with
   the page's own render. If it ever fails, it just fails silently and
   the badge stays hidden; it never blocks or slows anything else. */

const PRESENCE_SESSION_KEY = "amira_art_corner_sid";
const PRESENCE_INTERVAL_MS = 10000;

function getSessionId() {
  let sid = sessionStorage.getItem(PRESENCE_SESSION_KEY);
  if (!sid) {
    sid = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`;
    sessionStorage.setItem(PRESENCE_SESSION_KEY, sid);
  }
  return sid;
}

async function sendPresenceHeartbeat() {
  try {
    // "vid", not "sid"/"session" — those two names break the Apps Script
    // exec redirect on Google's end (confirmed by testing).
    const res = await fetch(`${ORDERS_WEBAPP_URL}?action=presence&vid=${encodeURIComponent(getSessionId())}`);
    const data = await res.json();
    if (typeof data.online !== "number") return;
    const badge = document.getElementById("liveBadge");
    const countEl = document.getElementById("liveCount");
    if (badge && countEl) {
      countEl.textContent = data.online;
      badge.hidden = false;
    }
  } catch (e) {
    // Nice-to-have only — never worth surfacing an error for.
  }
}

function startPresenceHeartbeat() {
  sendPresenceHeartbeat();
  setInterval(sendPresenceHeartbeat, PRESENCE_INTERVAL_MS);
}

/* ---------------- Static text ---------------- */

function applyStaticText() {
  const T = t();
  applyDocumentLang();

  document.querySelectorAll("[data-i18n]").forEach(el => {
    const key = el.dataset.i18n;
    if (T[key] !== undefined) el.textContent = T[key];
  });
  document.querySelectorAll("[data-i18n-html]").forEach(el => {
    const key = el.dataset.i18nHtml;
    if (T[key] !== undefined) el.innerHTML = T[key];
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach(el => {
    const key = el.dataset.i18nPlaceholder;
    if (T[key] !== undefined) el.placeholder = T[key];
  });

  document.querySelectorAll("[data-i18n-label]").forEach(el => {
    el.setAttribute("aria-label", T[el.dataset.i18nLabel]);
  });

  const langBtn = document.getElementById("langToggleBtn");
  if (langBtn) langBtn.textContent = T.langToggle;

  const sortSelect = document.getElementById("sortSelect");
  if (sortSelect) {
    sortSelect.options[0].textContent = T.sortDefault;
    sortSelect.options[1].textContent = T.sortPriceAsc;
    sortSelect.options[2].textContent = T.sortPriceDesc;
  }
}

function toggleLang() {
  setLang(getLang() === "ar" ? "en" : "ar");
  applyStaticText();
  render();
}

/* ---------------- Category chips ---------------- */

function renderCats() {
  const box = document.getElementById("cats");
  if (!box) return;
  box.innerHTML = ["all", ...CATS].map(c => {
    const n = c === "all" ? PRODUCTS.length : PRODUCTS.filter(p => productCat(p) === c).length;
    const on = !pinnedProductId && c === currentCat;
    return `<button type="button" class="cat" data-cat="${c}" aria-pressed="${on}">${t().cats[c]} <span>${n}</span></button>`;
  }).join("");
}

/* ---------------- Product grid ---------------- */

function render() {
  const grid = document.getElementById("grid");
  if (!grid) return;
  const countLabel = document.getElementById("countLabel");
  const T = t();
  const lang = getLang();

  const pinnedBanner = document.getElementById("pinnedBanner");
  if (pinnedBanner) pinnedBanner.hidden = !pinnedProductId;
  renderCats();

  let items;
  if (pinnedProductId) {
    items = PRODUCTS.filter(p => String(p.id) === String(pinnedProductId));
  } else {
    items = PRODUCTS.filter(p =>
      (currentCat === "all" || productCat(p) === currentCat) &&
      (productName(p).toLowerCase().includes(currentQuery.toLowerCase()) ||
        String(p.id).includes(currentQuery))
    );
  }

  if (currentSort === "price-asc") items.sort((a, b) => a.price - b.price);
  if (currentSort === "price-desc") items.sort((a, b) => b.price - a.price);
  // default order: products with a "priority" first (1 = top), then the rest by id
  if (currentSort === "default") items.sort((a, b) => (a.priority ?? 1e9) - (b.priority ?? 1e9) || a.id - b.id);
  // Sold-out pieces always sink to the end (the sort is stable, so the order above is kept).
  items.sort((a, b) => Number(!!a.soldOut) - Number(!!b.soldOut));

  countLabel.textContent = `${items.length} ${T.countSuffix}`;

  if (items.length === 0) {
    grid.innerHTML = `<div class="empty-state">${T.emptySearch}</div>`;
    return;
  }

  grid.innerHTML = items.map((p, idx) => {
    const orig = originalPrice(p);
    const pct = discountPercent(p);
    const disc = hasDiscount(p);
    // The first card in the grid is the LCP candidate: load it eagerly with
    // high priority instead of lazily, so the browser discovers and fetches
    // it immediately rather than waiting to notice it after layout.
    const imgAttrs = idx === 0 ? `fetchpriority="high"` : `loading="lazy"`;
    const sold = !!p.soldOut;

    return `
    <article class="gcard${sold ? " sold-out" : ""}">
      <span class="tape" aria-hidden="true"></span>
      <button class="thumb gphoto" type="button" data-zoom-id="${p.id}" aria-label="${productName(p)}">
        <picture>
          ${p.noWebp ? "" : `<source srcset="${webpSrc(p.image)}" type="image/webp" />`}
          <img src="${p.image}" alt="${productName(p)}" ${imgAttrs} width="600" height="600" />
        </picture>
        ${(sold || disc) ? `<span class="gbadge${sold ? " sold" : ""}">${sold ? T.soldOut : "-" + pct + "%"}</span>` : ""}
      </button>
      <div class="gname">${productName(p)}</div>
      ${sizeText(p) ? `<div class="gsize">${T.sizeLabel}: ${sizeText(p)}</div>` : ""}
      <div class="gprice">
        ${disc ? `<span class="old">${formatPrice(orig, lang)}</span>` : ""}
        <span class="new">${formatPrice(p.price, lang)}</span>
      </div>
      ${sold
        ? `<button class="gask" type="button" disabled>${T.soldOut}</button>`
        : `<button class="gask" data-order-id="${p.id}" type="button">🤍 ${T.orderNow}</button>`}
    </article>
  `;
  }).join("");

  grid.querySelectorAll("button[data-order-id]").forEach(btn => {
    btn.addEventListener("click", () => {
      const product = PRODUCTS.find(p => String(p.id) === btn.dataset.orderId);
      if (product) orderViaWhatsApp(product);
    });
  });

  grid.querySelectorAll(".thumb[data-zoom-id]").forEach(thumb => {
    thumb.addEventListener("click", () => {
      const product = PRODUCTS.find(p => String(p.id) === thumb.dataset.zoomId);
      const imgEl = thumb.querySelector("img");
      if (product && imgEl) openLightbox(product, imgEl);
    });
  });
}

function injectProductSchema() {
  const data = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    "itemListElement": PRODUCTS.map((p, i) => ({
      "@type": "ListItem",
      "position": i + 1,
      "item": {
        "@type": "Product",
        "name": productName(p),
        "image": `https://art-corner.org/${p.image}`,
        "url": `https://art-corner.org/index.html?p=${p.id}`,
        "offers": {
          "@type": "Offer",
          "priceCurrency": "EGP",
          "price": p.price,
          "availability": p.soldOut ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
        },
      },
    })),
  };
  let script = document.getElementById("product-ld");
  if (!script) {
    script = document.createElement("script");
    script.type = "application/ld+json";
    script.id = "product-ld";
    document.head.appendChild(script);
  }
  script.textContent = JSON.stringify(data);
}

async function init() {
  applyStaticText();

  const res = await fetch("products.json");
  PRODUCTS = (await res.json()).filter(p => !p.hidden);   // dashboard can hide a product ("hidden": true)

  const params = new URLSearchParams(window.location.search);
  const productParam = params.get("p");
  if (productParam) {
    pinnedProductId = productParam;
  }

  render();

  // Structured data is only for crawlers, not for the visible page, so build
  // it once the browser is idle instead of competing with the initial render.
  if ("requestIdleCallback" in window) {
    requestIdleCallback(injectProductSchema);
    requestIdleCallback(startPresenceHeartbeat);
  } else {
    setTimeout(injectProductSchema, 200);
    setTimeout(startPresenceHeartbeat, 300);
  }

  if (productParam) {
    document.getElementById("grid")?.scrollIntoView({ behavior: "smooth", block: "start" });
    const product = PRODUCTS.find(p => String(p.id) === String(productParam));
    if (product) {
      setCanonical(product);
      trackProductView(product);
      trackGA("view_item", {
        currency: "EGP",
        value: product.price,
        items: [gaItem(product)],
      });
    }
  } else {
    // No Pixel ViewContent here: opening the catalog is not viewing a product, and
    // sending every id would make Meta think each visitor viewed everything.
    // Only the first screenful: sending all 96 items (long Arabic names) made
    // the GA request too large and Google rejected it with HTTP 413.
    trackGA("view_item_list", {
      item_list_name: "catalog",
      items: PRODUCTS.slice(0, 8).map(p => gaItem(p)),
    });
  }

  document.getElementById("viewAllBtn")?.addEventListener("click", () => {
    pinnedProductId = null;
    setCanonical(null);
    currentCat = "all";
    currentQuery = "";
    const si = document.getElementById("searchInput");
    if (si) si.value = "";
    history.replaceState(null, "", window.location.pathname);
    render();
  });

  document.getElementById("cats")?.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-cat]");
    if (!btn) return;
    currentCat = btn.dataset.cat;
    if (pinnedProductId) {
      pinnedProductId = null;
      setCanonical(null);
      history.replaceState(null, "", window.location.pathname);
    }
    render();
    document.querySelector(`#cats [data-cat="${currentCat}"]`)?.focus({ preventScroll: true });
  });

  const searchInput = document.getElementById("searchInput");
  if (searchInput) {
    searchInput.addEventListener("input", (e) => {
      pinnedProductId = null;
      currentQuery = e.target.value;
      render();
    });
  }

  const sortSelect = document.getElementById("sortSelect");
  if (sortSelect) {
    sortSelect.addEventListener("change", (e) => {
      currentSort = e.target.value;
      render();
    });
  }

  document.getElementById("langToggleBtn")?.addEventListener("click", toggleLang);

  document.getElementById("lightboxCloseBtn")?.addEventListener("click", closeLightbox);
  document.getElementById("lightboxOverlay")?.addEventListener("click", (e) => {
    if (e.target.id === "lightboxOverlay") closeLightbox();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeLightbox();
  });
}

init();
