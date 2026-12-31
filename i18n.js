const LANG_KEY = "amira_lang";

const TRANSLATIONS = {
  ar: {
    dir: "rtl",
    brand: "Art Corner",
    navShop: "المتجر",
    navAbout: "من نحن",
    navContact: "تواصل معنا",
    fbLink: "صفحتنا على فيسبوك",
    heroEyebrow: "من دفتر أميرة",
    heroTitle: "ولكِ في الحياة لمساتك الجميلة",
    heroSubtitle: "كل قطعة فنية لدينا رسمت بأيدي أتقنت الجمال ... لتصنع قطعة فنية لا شبيه لها داخل بيتك",
    searchPlaceholder: "ابحث باسم القطعة...",
    sortSelectLabel: "ترتيب المنتجات",
    sortDefault: "الترتيب الافتراضي",
    sortPriceAsc: "السعر: من الأقل للأعلى",
    sortPriceDesc: "السعر: من الأعلى للأقل",
    countSuffix: "منتج",
    trustCod: "الدفع عند الاستلام",
    trustShipping: "توصيل لكل المحافظات",
    catsLabel: "أقسام المنتجات",
    cats: { all: "الكل", wall: "لوحات وساعات ومرايا", boxes: "علب ومجوهرات", table: "صواني وسفرة", ramadan: "رمضان وديكور", wear: "شنط وملابس" },
    sizeLabel: "المقاس",
    share: "ابعتيها لحد",
    linkCopied: "اتنسخ اللينك",
    orderNow: "اسألي عنها",
    soldOut: "نفدت الكمية",
    loading: "جاري تحميل المنتجات...",
    emptySearch: "مفيش منتجات مطابقة للبحث",
    footer: "Art Corner © 2026 — لطلب أي قطعة، تواصل معنا مباشرة عبر",
    footerAnd: "أو",
    whatsapp: "واتساب",
    facebook: "فيسبوك",
    langToggle: "English",
    productName: (id) => `تصميم يدوي #${id}`,
    welcomeMsg: "مرحبًا بيكم في عالم Art Corner المميز 🎨 جاهزين لاستفساراتكم",
    orderMsg: (name, price, url, size) => `مرحبًا، عايزة أعرف تفاصيل أكتر عن: ${name} — ${price}${size ? `\nالمقاس: ${size}` : ""}\n${url}\n${size ? "ممكن تقوليلي تفاصيل التوصيل؟" : "ممكن تقوليلي المقاس والتوصيل؟"}`,
    liveBrowsing: "بيتصفحوا المتجر دلوقتي",
    pinnedShowing: "بتشوف القطعة اللي اخترتها من الإعلان 👇",
    viewAllProducts: "عرض كل المنتجات",
  },
  en: {
    dir: "ltr",
    brand: "Art Corner",
    navShop: "Shop",
    navAbout: "About",
    navContact: "Contact",
    fbLink: "Our Facebook Page",
    heroEyebrow: "From Amira's notebook",
    heroTitle: "Your life, with your own beautiful touches",
    heroSubtitle: "Every piece of ours is painted by hands that mastered beauty ... to create a one-of-a-kind piece inside your home",
    searchPlaceholder: "Search by product name...",
    sortSelectLabel: "Sort products",
    sortDefault: "Default order",
    sortPriceAsc: "Price: low to high",
    sortPriceDesc: "Price: high to low",
    countSuffix: "products",
    trustCod: "Cash on delivery",
    trustShipping: "Delivery to all governorates",
    catsLabel: "Product categories",
    cats: { all: "All", wall: "Wall art, clocks & mirrors", boxes: "Boxes & jewelry", table: "Trays & dining", ramadan: "Ramadan & decor", wear: "Bags & clothing" },
    sizeLabel: "Size",
    share: "Share",
    linkCopied: "Link copied",
    orderNow: "Ask about this piece",
    soldOut: "Sold Out",
    loading: "Loading products...",
    emptySearch: "No matching products",
    footer: "Art Corner © 2026 — to order any piece, contact us directly via",
    footerAnd: "or",
    whatsapp: "WhatsApp",
    facebook: "Facebook",
    langToggle: "عربي",
    productName: (id) => `Handmade Design #${id}`,
    welcomeMsg: "Welcome to the wonderful world of Art Corner 🎨 We're ready for your questions",
    orderMsg: (name, price, url, size) => `Hello, I'd like more details about: ${name} — ${price}${size ? `\nSize: ${size}` : ""}\n${url}\n${size ? "Could you tell me the delivery details?" : "Could you tell me the size and delivery info?"}`,
    liveBrowsing: "browsing the store right now",
    pinnedShowing: "Showing the piece you picked from the ad 👇",
    viewAllProducts: "View all products",
  }
};

function getLang() {
  return localStorage.getItem(LANG_KEY) || "ar";
}

function setLang(lang) {
  localStorage.setItem(LANG_KEY, lang);
}

function t() {
  return TRANSLATIONS[getLang()];
}

function applyDocumentLang() {
  const lang = getLang();
  document.documentElement.lang = lang;
  document.documentElement.dir = TRANSLATIONS[lang].dir;
}
