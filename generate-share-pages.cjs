// Writes p/<id>.html for every product: a tiny page whose only job is to give
// WhatsApp/Facebook the product's own photo and name, then forward the visitor
// to index.html?p=<id>. Run after adding products or changing names/photos:
//   node generate-share-pages.cjs
// Products without a page yet still open correctly through 404.html.
const fs = require('fs');
const BASE = 'https://art-corner.org';
const products = JSON.parse(fs.readFileSync('products.json', 'utf-8')).filter(p => !p.hidden);
const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

fs.rmSync('p', { recursive: true, force: true });
fs.mkdirSync('p');
for (const p of products) {
  const title = esc(p.name);
  const url = `${BASE}/p/${p.id}.html`;
  fs.writeFileSync(`p/${p.id}.html`, `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${title} | Art Corner</title>
<link rel="canonical" href="${url}" />
<meta property="og:type" content="product" />
<meta property="og:site_name" content="Art Corner" />
<meta property="og:title" content="${title}" />
<meta property="og:description" content="قطعة يدوية الصنع من Art Corner. الدفع عند الاستلام." />
<meta property="og:image" content="${BASE}/${p.image}" />
<meta property="og:url" content="${url}" />
<meta name="twitter:card" content="summary_large_image" />
<script>
var q = new URLSearchParams(location.search); q.set("p", "${p.id}");
location.replace("/index.html?" + q);
</script>
</head>
<body><a href="/index.html?p=${p.id}">${title}</a></body>
</html>
`);
}
console.log('Generated', products.length, 'share pages');
