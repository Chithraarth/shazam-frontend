// Runs after `vite build` and `vite build --ssr src/prerender.tsx`.
// Writes each public page as its own static HTML file (dist/<path>/index.html)
// with its content, title, description, canonical URL and structured data
// baked in, writes dist/sitemap.xml, and keeps the empty app shell as
// dist/app.html (marked noindex) for signed-in routes and 404s.
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const SITE = "https://videofy.co.in";
const SITE_NAME = "Videofy";
const dist = resolve("dist");
const ssrDir = resolve("dist-ssr");

const pages = [
  {
    path: "/",
    title: "Videofy: Identify Any Movie, Show or Reel from a Clip",
    description:
      "Point your phone at any screen and Videofy names the movie, web series, TV show or reel playing on it, with the cast, the episode and where to watch it. Android and iPhone.",
    changefreq: "weekly",
    priority: "1.0",
  },
  {
    path: "/terms",
    title: "Terms of Service · Videofy",
    description: "The terms for using Videofy, the app that names any movie, show or reel from a clip.",
    changefreq: "yearly",
    priority: "0.3",
  },
  {
    path: "/privacy",
    title: "Privacy Policy · Videofy",
    description: "How Videofy collects, uses and protects your data.",
    changefreq: "yearly",
    priority: "0.3",
  },
  {
    path: "/delete-account",
    title: "Delete your account · Videofy",
    description: "How to delete your Videofy account and the data stored with it.",
    changefreq: "yearly",
    priority: "0.2",
  },
];

const shell = readFileSync(join(dist, "index.html"), "utf8");

const esc = (s) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
function setTag(html, re, replacement) {
  if (!re.test(html)) throw new Error(`prerender: pattern not found in index.html: ${re}`);
  return html.replace(re, replacement);
}

// The signed-in app shell: never meant for search results.
writeFileSync(
  join(dist, "app.html"),
  setTag(shell, /<meta name="robots" content="[^"]*"\s*\/?>/, `<meta name="robots" content="noindex, nofollow" />`),
);

const { render } = await import(pathToFileURL(join(ssrDir, "prerender.js")).href);

const decode = (s) =>
  s
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .replace(/\s+([.,!?;:])/g, "$1")
    .trim();

// FAQ structured data, read from the page's own <details><summary> blocks so
// it always matches what visitors see.
function faqJsonLd(body) {
  const items = [...body.matchAll(/<details[^>]*>\s*<summary[^>]*>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)]
    .map(([, q, a]) => ({ q: decode(q), a: decode(a) }))
    .filter((x) => x.q && x.a);
  if (!items.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: items.map(({ q, a }) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: a },
    })),
  };
}

function breadcrumbJsonLd(page) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: SITE_NAME, item: SITE + "/" },
      { "@type": "ListItem", position: 2, name: page.title.split(" · ")[0], item: SITE + page.path },
    ],
  };
}

const ldScript = (obj) => `<script type="application/ld+json">${JSON.stringify(obj).replace(/</g, "\\u003c")}</script>`;

for (const page of pages) {
  const url = SITE + page.path;
  const body = render(page.path);
  const extraLd = [page.path === "/" ? faqJsonLd(body) : breadcrumbJsonLd(page)].filter(Boolean);
  let html = shell;
  html = setTag(html, /<title>[^<]*<\/title>/, `<title>${esc(page.title)}</title>`);
  html = setTag(html, /<meta name="description" content="[^"]*"\s*\/?>/, `<meta name="description" content="${esc(page.description)}" />`);
  html = setTag(html, /<link rel="canonical" href="[^"]*"\s*\/?>/, `<link rel="canonical" href="${url}" />`);
  html = setTag(html, /<meta property="og:url" content="[^"]*"\s*\/?>/, `<meta property="og:url" content="${url}" />`);
  html = setTag(html, /<meta property="og:title" content="[^"]*"\s*\/?>/, `<meta property="og:title" content="${esc(page.title)}" />`);
  html = setTag(html, /<meta property="og:description" content="[^"]*"\s*\/?>/, `<meta property="og:description" content="${esc(page.description)}" />`);
  html = setTag(html, /<meta name="twitter:title" content="[^"]*"\s*\/?>/, `<meta name="twitter:title" content="${esc(page.title)}" />`);
  html = setTag(html, /<meta name="twitter:description" content="[^"]*"\s*\/?>/, `<meta name="twitter:description" content="${esc(page.description)}" />`);
  html = setTag(html, /<\/head>/, `${extraLd.map(ldScript).join("\n")}\n</head>`);
  html = setTag(html, /<div id="root"><\/div>/, `<div id="root">${body}</div>`);
  const out = page.path === "/" ? join(dist, "index.html") : join(dist, page.path.slice(1), "index.html");
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  console.log(`prerendered ${page.path} -> ${out.replace(dist, "dist")}${extraLd.length ? ` (+${extraLd.map((x) => x["@type"]).join(", ")})` : ""}`);
}

// Sitemap, dated with the build so search engines see when pages changed.
const today = new Date().toISOString().slice(0, 10);
const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${pages
  .map(
    (p) =>
      `  <url><loc>${SITE}${p.path}</loc><lastmod>${today}</lastmod><changefreq>${p.changefreq}</changefreq><priority>${p.priority}</priority></url>`,
  )
  .join("\n")}
</urlset>
`;
writeFileSync(join(dist, "sitemap.xml"), sitemap);
console.log("wrote dist/sitemap.xml");

rmSync(ssrDir, { recursive: true, force: true });
