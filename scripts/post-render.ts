/**
 * post-render.ts · se ejecuta solo al terminar cada `quarto render` (ver _quarto.yml).
 *
 *  1. Sello en línea: cambia <img src="…rrs-seal.svg"> por el SVG por capas, para que
 *     sus colores sigan al tema claro/oscuro (variables --seal-*).
 *  2. Botón EN/ES: lleva a la misma página en el otro idioma (o a su portada si aún
 *     no existe) y añade <link rel="alternate" hreflang> para los buscadores.
 *  3. Páginas de es/: cabecera en castellano (textos de data/i18n.yml) y enlaces del
 *     menú apuntando a las páginas de es/. En el pie, data-es="…" pone el texto en español.
 *  4. Publications y Software: quita lo que Quarto añade a los listados y aquí no se usa
 *     (su paginador, que además da un error, y MathJax si no hay fórmulas).
 *  5. La web no depende de nadie: avisa si una página carga algo (letras, scripts, estilos, imágenes…) de otro servidor.
 *  6. CV en PDF: compila _templates/cv.typ con el Typst que trae Quarto y lo deja en CV/CV_RRS.pdf.
 *
 *  7. Blog: pinta las fórmulas, mete las figuras dentro de la página y calcula el tiempo de lectura (lib/posts.ts).
 *  8. Para Google y las redes: dirección canónica, tarjeta para compartir, datos en JSON-LD, sitemap, RSS y llms.txt (lib/seo.ts).
 *  9. Sin servidor: deja la web lista para abrirla también con doble clic en _site/index.html (solo el buscador necesita servidor).
 *
 * Solo hace falta Deno (el que trae Quarto). Es idempotente.
 */
import { inlineFigures, minutes, renderMath, splitTitle, themeText } from './lib/posts.ts';
import { card, finish, head, pageOf } from './lib/seo.ts';

const OUT = (Deno.env.get('QUARTO_PROJECT_OUTPUT_DIR') ?? '_site').replaceAll('\\', '/');
const PROFILE = Deno.env.get('QUARTO_PROFILE') ?? '';

// ── utilidades de rutas (todas relativas a la raíz del sitio, con «/») ─────────
const dirOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
function resolve(dir: string, href: string): string {
  const parts = dir ? dir.split('/') : [];
  for (const seg of href.split('/')) {
    if (seg === '..') parts.pop();
    else if (seg !== '.' && seg !== '') parts.push(seg);
  }
  return parts.join('/');
}
function relative(fromDir: string, to: string): string {
  const a = fromDir ? fromDir.split('/') : [], b = to.split('/');
  let i = 0;
  while (i < a.length && i < b.length - 1 && a[i] === b[i]) i++;
  return '../'.repeat(a.length - i) + b.slice(i).join('/');
}
const exists = (p: string) => { try { return Deno.statSync(`${OUT}/${p}`).isFile; } catch { return false; } };
const isLocal = (h: string) => !/^([a-z]+:|#|\/|$)/i.test(h);
const pretty = (p: string) => p.replace(/(^|\/)index\.html$/, '$1');

// ── configuración ──────────────────────────────────────────────────────────────
function readYamlFlat(path: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of Deno.readTextFileSync(path).split(/\r?\n/)) {
    const m = /^([^#\s][^:]*):\s*(.*?)\s*$/.exec(line);
    if (m) out[m[1].trim()] = m[2].replace(/^(["'])(.*)\1$/, '$2');
  }
  return out;
}
const UI_ES = readYamlFlat('data/i18n.yml');
function siteUrl(): string {
  for (const f of [PROFILE && `_quarto-${PROFILE}.yml`, '_quarto.yml']) {
    if (!f) continue;
    try {
      const m = /^\s*site-url:\s*(\S+)/m.exec(Deno.readTextFileSync(f));
      if (m) return m[1].replace(/\/?$/, '/');
    } catch { /* sin perfil */ }
  }
  return '/';
}
const BASE = siteUrl();

// ── el sello, con ids únicos por aparición ─────────────────────────────────────
const SEAL = Deno.readTextFileSync('assets/logo/rrs-seal.svg').replace(/^\s*<\?xml[^>]*>\s*/, '').trim();
function seal(n: number, cls: string, label: string): string {
  const p = `seal${n}-`;
  const svg = SEAL
    .replace(/\bid="([^"]+)"/g, (_, id) => `id="${p}${id}"`)
    .replace(/url\(#([^)]+)\)/g, (_, id) => `url(#${p}${id})`)
    .replace(/((?:xlink:)?href)="#([^"]+)"/g, (_, a, id) => `${a}="#${p}${id}"`);
  const a11y = label ? `role="img" aria-label="${label}"` : 'aria-hidden="true" focusable="false"';
  return svg.replace(/^<svg\b/, `<svg class="${cls}" ${a11y}`);
}

// ── página a página ────────────────────────────────────────────────────────────
function listHtml(dir = ''): string[] {
  const out: string[] = [];
  for (const e of Deno.readDirSync(`${OUT}/${dir}`)) {
    const p = dir ? `${dir}/${e.name}` : e.name;
    if (e.isDirectory && e.name !== 'site_libs') out.push(...listHtml(p));
    else if (e.isFile && e.name.endsWith('.html')) out.push(p);
  }
  return out;
}
// Quarto da las rutas relativas al proyecto («_site/es/index.html»); las queremos relativas a _site
const CWD = Deno.cwd().replaceAll('\\', '/');
const OUT_REL = OUT.startsWith(`${CWD}/`) ? OUT.slice(CWD.length + 1) : OUT;
const listed = (Deno.env.get('QUARTO_PROJECT_OUTPUT_FILES') ?? '').split(/\r?\n/).filter((f) => f.endsWith('.html'))
  .map((f) => f.replaceAll('\\', '/'))
  .map((f) => (f.startsWith(`${OUT}/`) ? f.slice(OUT.length + 1) : f.startsWith(`${OUT_REL}/`) ? f.slice(OUT_REL.length + 1) : f));
const files = listed.length ? listed : listHtml();
const isPost = (p: string) => /^(es\/)?blog\/.+\/index\.html$/.test(p);
files.sort((a, b) => +isPost(b) - +isPost(a));       // los posts, antes que los listados que los citan
const read = (p: string) => { try { return Deno.readTextFileSync(`${OUT}/${p}`); } catch { return undefined; } };

// Typst va en la misma carpeta que el Deno de Quarto: crea el PDF del CV y las tarjetas para compartir
const TYPST = Deno.execPath().replace(/deno(\.exe)?$/, 'typst$1');
const typst = (args: string[]) => {
  const here = (() => { try { return Deno.statSync(TYPST).isFile; } catch { return false; } })();
  return new Deno.Command(here ? TYPST : 'quarto', { args: here ? args : ['typst', ...args], stdout: 'piped', stderr: 'piped' }).outputSync();
};
// la portada de un post, desde su cabecera (image: …), como ruta dentro del proyecto
const coverOf = (rel: string) => {
  const image = /^image:\s*["']?([^"'\s]+)/m.exec(Deno.readTextFileSync(rel.replace(/\.html$/, '.qmd')))?.[1];
  return image ? resolve(dirOf(rel), image) : undefined;
};

// 9. para que la web funcione también al abrir _site/index.html con doble clic, sin servidor:
//    los iconos van dentro de su hoja de estilos…
const ICONS = `${OUT}/assets/css/icons.css`;
try {
  Deno.writeTextFileSync(ICONS, Deno.readTextFileSync(ICONS).replace(/url\(\.\.\/icons\/([\w-]+\.svg)\)/g, (_, f) =>
    `url("data:image/svg+xml,${encodeURIComponent(Deno.readTextFileSync(`assets/icons/${f}`).trim()).replace(/'/g, '%27')}")`));
} catch { /* sin iconos */ }
//    …y quarto.js deja de ser un módulo (el navegador los bloquea sin servidor). Si una versión futura cambia su forma, se queda como viene
const QJS = `${OUT}/site_libs/quarto-html`;
const classic = (() => {
  try {
    const main = Deno.readTextFileSync(`${QJS}/quarto.js`), tabs = Deno.readTextFileSync(`${QJS}/tabsets/tabsets.js`);
    const line = 'import * as tabsets from "./tabsets/tabsets.js";';
    if (!main.includes(line) || (main + tabs).match(/^(import|export)\b/gm)?.length !== 2 || !tabs.includes('export function init(')) return false;
    Deno.writeTextFileSync(`${QJS}/quarto-classic.js`, `(() => {\n"use strict";\nconst tabsets = (() => {\n${tabs.replace('export function init(', 'function init(')}\nreturn { init };\n})();\n${main.replace(line, '')}\n})();\n`);
    return true;
  } catch { return false; }
})();

let done = 0;
const outside = new Map<string, string>();      // lo que se carga de fuera → en qué página
for (const rel of files) {
  const path = `${OUT}/${rel}`;
  let html: string;
  try { html = Deno.readTextFileSync(path); } catch { continue; }
  if (html.includes('class="lang-switch"')) continue;           // ya procesada

  const is404 = rel === '404.html';
  const es = rel.startsWith('es/');
  const dir = dirOf(rel);

  // 1. sello en línea
  let n = 0;
  html = html.replace(/<img\b[^>]*\bsrc="[^"]*rrs-seal\.svg"[^>]*>/g, (tag) => {
    const cls = /\bclass="([^"]*)"/.exec(tag)?.[1] ?? '';
    if (/\bdark-content\b/.test(cls)) return '';                // Quarto duplica el logo para el tema oscuro
    const alt = /\balt="([^"]*)"/.exec(tag)?.[1] ?? '';
    return seal(++n, cls.replace(/\blight-content\b/, '').trim(), (es && UI_ES[alt]) || alt);
  });

  // 2. botón EN/ES y alternativas para buscadores
  const enRel = es ? rel.slice(3) : rel, esRel = es ? rel : `es/${rel}`;
  const other = es ? enRel : esRel;
  let target: string;
  if (is404) {
    const root = /class="navbar-brand"[^>]*href="([^"]*)index\.html"/.exec(html)?.[1] ?? '/';
    target = `${root.replace('/./', '/')}es/index.html`;
  } else {
    target = relative(dir, exists(other) ? other : (es ? 'index.html' : 'es/index.html'));
  }
  const sw = es
    ? `<a class="lang-switch" href="${target}" hreflang="en" lang="en" title="Read in English" aria-label="Read in English">EN</a>`
    : `<a class="lang-switch" href="${target}" hreflang="es" lang="es" title="Leer en español" aria-label="Leer en español">ES</a>`;
  html = html.replace('<div class="quarto-navbar-tools">', `<div class="quarto-navbar-tools">\n  ${sw}`);
  if (!is404 && exists(enRel) && exists(esRel)) {
    const alt = `<link rel="alternate" hreflang="en" href="${BASE}${pretty(enRel)}">\n` +
      `<link rel="alternate" hreflang="es" href="${BASE}${pretty(esRel)}">\n` +
      `<link rel="alternate" hreflang="x-default" href="${BASE}${pretty(enRel)}">\n`;
    html = html.replace('</head>', `${alt}</head>`);
  }

  // 3. castellano en las páginas de es/
  if (es) {
    html = html.replace(/<header id="quarto-header"[\s\S]*?<\/header>/, (header) => header
      .replace(/<a\b([^>]*?)\bhref="([^"]*)"([^>]*)>/g, (tag, pre, href, post) => {
        if (!isLocal(href) || /lang-switch/.test(tag)) return tag;
        const site = resolve(dir, href);
        if (site.startsWith('es/') || !exists(`es/${site}`)) return tag;
        const to = `es/${site}`, toDir = dirOf(to);
        let attrs = `${pre}href="${relative(dir, to)}"${post}`;
        const active = /\bnav-link\b/.test(attrs) && (rel === to || (toDir !== 'es' && rel.startsWith(`${toDir}/`)));
        if (active) attrs = attrs.replace(/class="nav-link"/, 'class="nav-link active"') + ' aria-current="page"';
        return `<a${attrs}>`;
      })
      .replace(/<span class="menu-text">([^<]*)<\/span>/g, (m, t) => (UI_ES[t.trim()] ? `<span class="menu-text">${UI_ES[t.trim()]}</span>` : m)));
    html = html
      .replace(/<span data-es="([^"]*)">[^<]*<\/span>/g, '<span>$1</span>')
      .replace(/<([a-z]+)\b([^>]*)>/g, (tag, name, attrs) => {
        if (!/data-es-(aria|title)=/.test(attrs)) return tag;
        const aria = /data-es-aria="([^"]*)"/.exec(attrs)?.[1], title = /data-es-title="([^"]*)"/.exec(attrs)?.[1];
        let a = attrs;
        if (aria) a = a.replace(/aria-label="[^"]*"/, `aria-label="${aria}"`);
        if (title) a = a.replace(/\btitle="[^"]*"/, `title="${title}"`);
        return `<${name}${a}>`;
      });
  }
  // blog: Quarto añade otra cabecera (vacía, o con el título en el listado); se queda solo la nuestra
  html = html.replace(/<header id="title-block-header" class="quarto-title-block">((?:<h1[\s\S]*?<\/h1>)?)<\/header>\s*(<header id="title-block-header" class="post-head">)/, '$2\n$1');
  // 9. sin servidor, los enlaces propios no son externos (Quarto los abriría en otra pestaña)…
  html = html.replace('|| mailtoRegex.test(href);', '|| mailtoRegex.test(href) || /^file:/.test(href);');
  //    …y quarto.js, sin módulos
  if (classic) html = html.replace(/<script src="([^"]*\/quarto-html\/)quarto\.js" type="module"><\/script>/, '<script src="$1quarto-classic.js" defer></script>')
    .replace(/<script src="[^"]*\/tabsets\/tabsets\.js" type="module"><\/script>\n?/, '');
  // 4. listados con plantilla propia: fuera lo que no usan
  if (html.includes('quarto-listing-container-custom') && !html.includes('quarto-listing-container-default')) {
    html = html.replace(/<script src="[^"]*\/quarto-listing\/[^"]*"><\/script>\n?/g, '')
      .replace(/<script>(?:(?!<\/script>)[\s\S])*?window\['quarto-listings'\][\s\S]*?<\/script>\n?/g, '');
    html = html.replace(/(<article class="post">[\s\S]*?<h2) class="anchored"(><a [^>]*>)([^<]+)/g, (_, a, b, t) => a + b + splitTitle(t));      // sin el enlace «#» que Quarto añade a cada título
    if (!/class="math /.test(html)) html = html.replace(/\s*<script\b[^>]*src="[^"]*(?:polyfill\.min\.js|mathjax)[^"]*"[^>]*><\/script>/gi, '');
  }
  // 7. blog: fórmulas, figuras y minutos de lectura
  const mins = (n: number | string) => (es ? `${n} min de lectura` : `${n} min read`);
  if (isPost(rel)) {
    const n = minutes(html);
    html = html.replace(/<span data-minutes(="")?><\/span>/, `<span data-minutes="${n}">${mins(n)}</span>`);
    html = themeText(html).replace(/(<h1 class="title[^>]*>)([^<]+)(<\/h1>)/, (_, a, t, b) => a + splitTitle(t) + b);
  }
  html = renderMath(html, '../'.repeat(dir ? dir.split('/').length : 0), rel);
  if (/^(es\/)?blog\//.test(rel)) html = inlineFigures(html, (src) => read(resolve(dir, src)));
  html = html.replace(/<span data-minutes-of="([^"]*)"><\/span>/g, (_, href) => {
    const n = /<span data-minutes="(\d+)"/.exec(read(resolve(dir, `${href}index.html`)) ?? '')?.[1];
    return n ? `<span>${mins(n)}</span>` : '';
  });
  // 8. Google y las redes
  if (!is404) {
    const page = pageOf(rel, html, BASE, exists(enRel) && exists(esRel));
    if (isPost(rel)) { page.cover = coverOf(rel); page.blog = pageOf('', read(`${es ? 'es/' : ''}blog/index.html`) ?? '', BASE, false).title; }
    const tags = head(page, await card(page, OUT, typst));
    html = html.replace(/<meta (?:property="og:|name="twitter:)[^>]*>\n?/g, '').replace('</head>', () => `${tags}</head>`);
  }
  // el menú marca «Blog» también dentro de un post
  if (isPost(rel) && !es) html = html.replace(/<a class="nav-link" (href="[^"]*blog\/(?:index\.html)?")/, '<a class="nav-link active" $1');
  // en inglés, los data-es* no hacen falta
  html = html.replace(/\s+data-es(?:-aria|-title)?="[^"]*"/g, '');

  // 5. ¿se carga algo de otro servidor? Google Analytics es la única excepción (D14), y solo está en la web definitiva
  for (const [tag] of html.matchAll(/<(?:script|img|iframe|source|video|audio|embed|link)\b[^>]*>/g)) {
    if (tag.startsWith('<link') && !/rel="(?:stylesheet|preload|modulepreload|preconnect|dns-prefetch|icon)"/.test(tag)) continue;
    const url = /\b(?:src|href)="((?:https?:)?\/\/[^"]+)"/.exec(tag)?.[1];
    if (url && !url.includes('googletagmanager.com')) outside.set(url, rel);
  }

  Deno.writeTextFileSync(path, html);
  done++;
}
console.log(`post-render: ${done} páginas · sello en línea, EN/ES y cabecera en castellano (${BASE})`);

for (const [url, page] of outside) console.warn(`post-render: ATENCIÓN, ${page} carga algo de fuera: ${url}\n             Cópialo a assets/ y enlaza esa copia.`);

// ── CV en PDF ──────────────────────────────────────────────────────────────────
// --ignore-system-fonts: solo las letras que trae Typst, para que salga idéntico aquí y en GitHub.
// --pdf-standard ua-1: comprueba que el PDF sea accesible (título, idioma, etiquetas) y, si no, da error.
function buildPdf() {
  const pdf = `${OUT}/CV/CV_RRS.pdf`;
  if (!exists('CV/index.html')) return;                                     // se está renderizando otra parte de la web
  const run = typst(['compile', '--root', '.', '--ignore-system-fonts', '--pdf-standard', 'ua-1', '_templates/cv.typ', pdf]);
  const said = new TextDecoder().decode(run.stderr).trim();
  if (run.success) { if (said) console.warn(said); console.log(`post-render: CV en PDF (${Math.round(Deno.statSync(pdf).size / 1024)} kB)`); return; }
  if (/failed to write/.test(said) && exists('CV/CV_RRS.pdf')) { console.warn('⚠ No he podido actualizar CV_RRS.pdf: seguramente lo tienes abierto en otro programa.'); return; }
  console.error(`\n✖ No se ha podido crear el PDF del CV (_templates/cv.typ):\n\n${said}\n`);
  Deno.exit(1);
}
buildPdf();

// ── direcciones de la web anterior (F10) ─────────────────────────────────────
// Lo que hay en antiguas/ se copia tal cual, en la misma ruta. El PDF del CV también respondía en /CV/index.pdf.
function copyOld(from: string, to: string) {
  Deno.mkdirSync(to, { recursive: true });
  for (const e of Deno.readDirSync(from)) e.isDirectory ? copyOld(`${from}/${e.name}`, `${to}/${e.name}`) : Deno.copyFileSync(`${from}/${e.name}`, `${to}/${e.name}`);
}
if (exists('index.html')) copyOld('antiguas', OUT);
if (exists('CV/CV_RRS.pdf')) Deno.copyFileSync(`${OUT}/CV/CV_RRS.pdf`, `${OUT}/CV/index.pdf`);

if (exists('blog/index.html')) finish(OUT, BASE);
