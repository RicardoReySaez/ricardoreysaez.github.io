/**
 * lib/seo.ts · cómo se ve la web desde fuera: Google, las redes y los asistentes de IA.
 *
 *  · En cada página: dirección canónica, tarjeta para compartir (Open Graph) y sus datos en JSON-LD (schema.org).
 *  · card(): la imagen de 1200 × 630 de cada página, con _templates/card.typ. Se guarda en data/_build/cards/ y solo se rehace si cambia algo.
 *  · finish(): sitemap con direcciones limpias, títulos del RSS y llms.txt (un resumen en texto para los asistentes de IA).
 * Lo usa post-render.ts. Los datos salen de data/*.yml: aquí no hay nada que escribir a mano.
 */
import { doiUrl, type Item, load, splitAuthors, yearOf } from './data.ts';

const me = load<Item>('profile');
const pubs = load('publications'), packages = load('software');
const esc = (s: string) => s.replace(/&(?!\w+;|#)/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const plain = (s: string) => s.replace(/&nbsp;/g, '\u00a0').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
const pretty = (p: string) => p.replace(/(^|\/)index\.html$/, '$1');
const readText = (p: string) => { try { return Deno.readTextFileSync(p); } catch { return ''; } };

export interface Page { rel: string; base: string; es: boolean; title: string; description: string; date?: string; cover?: string; blog?: string; twin?: boolean }

/** Saca del HTML lo que hace falta para la tarjeta y los datos. */
export function pageOf(rel: string, html: string, base: string, twin: boolean): Page {
  const meta = (name: string) => plain(new RegExp(`<meta name="${name}" content="([^"]*)"`).exec(html)?.[1] ?? '');
  const title = plain(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '').replace(/ – Ricardo Rey-Sáez$/, '');
  return { rel, base, twin, es: rel.startsWith('es/'), title, description: meta('description').replace(/\s+/g, ' '), date: meta('dcterms.date') || undefined };
}

// ── La tarjeta ─────────────────────────────────────────────────────────────────
const CARD = '_templates/card.typ', CACHE = 'data/_build/cards', FONTS = '_templates/fonts';
async function hash(s: string) { return [...new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 16); }
let seal = '';
export async function card(p: Page, out: string, typst: (args: string[]) => { success: boolean; stderr: Uint8Array }): Promise<string> {
  if (!seal) {              // el sello con los colores del tema claro: Typst no entiende las variables CSS
    const ink: Record<string, string> = { bg: '#FBF7EE', ring: '#14213D', ghost: '#1E5BB8', rho: '#14213D', crown: '#D9A21B' };
    seal = readText('assets/logo/rrs-seal.svg').replace(/var\(--seal-(\w+),[^)]*\)/g, (_, k) => ink[k]);
    Deno.mkdirSync(CACHE, { recursive: true }); Deno.writeTextFileSync('data/_build/seal.svg', seal);
  }
  const home = /^(es\/)?index\.html$/.test(p.rel);
  const inputs: Record<string, string> = { seal: '../data/_build/seal.svg', title: p.title.replace(/\? (?=\S)/, '?\n'), sub: home ? (p.es ? me.tagline_es : me.tagline) : p.cover ? '' : p.description, ...(home && { home: '1' }), ...(p.blog && { kicker: p.blog }), ...(p.cover && { cover: `../${p.cover}` }) };
  const key = await hash(JSON.stringify(inputs) + readText(CARD) + seal.length + (p.cover ? readText(p.cover) : ''));
  const file = `${CACHE}/${key}.png`, name = `${pretty(p.rel).replace(/\/$/, '').replaceAll('/', '-') || 'home'}.png`;
  if (!readable(file)) {
    const run = typst(['compile', '--root', '.', '--ignore-system-fonts', '--font-path', FONTS, '--ppi', '72', '--format', 'png', ...Object.entries(inputs).flatMap(([k, v]) => ['--input', `${k}=${v}`]), CARD, file]);
    if (!run.success) { console.warn(`post-render: ATENCIÓN, no he podido crear la tarjeta de ${p.rel}:\n${new TextDecoder().decode(run.stderr)}`); return ''; }
  }
  Deno.mkdirSync(`${out}/assets/cards`, { recursive: true });
  Deno.copyFileSync(file, `${out}/assets/cards/${name}`);
  return `${p.base}assets/cards/${name}`;
}
const readable = (f: string) => { try { return Deno.statSync(f).isFile; } catch { return false; } };

// ── Datos para buscadores (schema.org) ─────────────────────────────────────────
const person = (base: string) => ({
  '@type': 'Person', '@id': `${base}#me`, name: me.name, url: base, image: `${base}assets/img/ricardo-rey-saez.jpg`, jobTitle: me.role,
  affiliation: { '@type': 'CollegeOrUniversity', name: me.affiliation }, knowsAbout: me.tagline.split(' · '), sameAs: Object.values(me.links),
});
const author = (base: string) => ({ '@type': 'Person', '@id': `${base}#me`, name: me.name, url: base });
const authors = (p: Item, base: string) => splitAuthors(p.authors).map((a) => (a === me.cite_as ? author(base) : { '@type': 'Person', name: a }));
const work = (p: Item, base: string) => ({
  '@type': p.type === 'book' ? 'Book' : 'ScholarlyArticle', name: p.title, author: authors(p, base), datePublished: String(p.when), inLanguage: p.lang ?? 'en',
  ...(p.doi ? { identifier: doiUrl(p.doi), sameAs: doiUrl(p.doi) } : p.links?.web && { url: p.links.web }),
  ...(p.type === 'book' ? { publisher: p.venue } : { isPartOf: { '@type': p.type === 'preprint' ? 'Collection' : 'Periodical', name: p.venue } }),
});
const list = (items: object[]) => ({ '@type': 'ItemList', itemListElement: items.map((item, i) => ({ '@type': 'ListItem', position: i + 1, item })) });
function jsonLd(p: Page, url: string, image: string): object {
  const base = p.base, lang = p.es ? 'es' : 'en', key = p.rel.replace(/^es\//, '');
  const common = { url, name: p.title, description: p.description, inLanguage: lang };
  if (key === 'index.html') return { '@graph': [{ '@type': 'WebSite', '@id': `${base}#site`, url: base, name: me.name, inLanguage: ['en', 'es'], publisher: { '@id': `${base}#me` } }, person(base)] };
  if (key === 'about/index.html') return { '@type': 'ProfilePage', ...common, mainEntity: person(base) };
  if (key === 'publications/index.html') return { '@type': 'CollectionPage', ...common, mainEntity: list(pubs.map((x) => work(x, base))) };
  if (key === 'software/index.html') return { '@type': 'CollectionPage', ...common, mainEntity: list(packages.map((x) => ({ '@type': 'SoftwareSourceCode', name: x.name, description: x.description, programmingLanguage: 'R', codeRepository: x.github, url: x.docs, author: [author(base), ...splitAuthors(x.coauthors ?? '').map((name) => ({ '@type': 'Person', name }))] }))) };
  if (key === 'blog/index.html') return { '@type': 'Blog', ...common, author: author(base) };
  if (p.date) return { '@type': 'BlogPosting', headline: p.title, ...common, datePublished: p.date, image, author: author(base), license: 'https://creativecommons.org/licenses/by-sa/4.0/', isPartOf: { '@type': 'Blog', name: p.blog, url: `${base}${p.es ? 'es/' : ''}blog/` } };
  return { '@type': 'WebPage', ...common, author: author(base) };
}

/** Las etiquetas de la cabecera de una página. */
export function head(p: Page, image: string): string {
  const url = p.base + pretty(p.rel), og = (k: string, v?: string) => (v ? `<meta property="${k}" content="${esc(v)}">\n` : '');
  return `<link rel="canonical" href="${url}">\n` +
    og('og:type', p.date ? 'article' : 'website') + og('og:url', url) + og('og:site_name', me.name) + og('og:title', p.title) + og('og:description', p.description) +
    og('og:locale', p.es ? 'es_ES' : 'en_US') + (p.twin ? og('og:locale:alternate', p.es ? 'en_US' : 'es_ES') : '') + og('article:published_time', p.date) +
    (image ? og('og:image', image) + og('og:image:width', '1200') + og('og:image:height', '630') + og('og:image:alt', p.title) + '<meta name="twitter:card" content="summary_large_image">\n' : '') +
    `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', ...jsonLd(p, url, image) }).replace(/</g, '\\u003c')}</script>\n`;
}

// ── Al final ───────────────────────────────────────────────────────────────────
export function finish(out: string, base: string) {
  const map = `${out}/sitemap.xml`, xml = readText(map);
  if (xml) Deno.writeTextFileSync(map, xml.replace(/(<loc>[^<]*?)index\.html<\/loc>/g, '$1</loc>'));

  const posts: Page[] = [];
  for (const dir of ['blog', 'es/blog']) {
    const titleOf = (href: string) => { const rel = `${href.replace(base, '')}index.html`, html = readText(`${out}/${rel}`); return html ? pageOf(rel, html, base, false) : undefined; };
    const feed = `${out}/${dir}/index.xml`, rss = readText(feed), blog = titleOf(`${base}${dir}/`);
    if (!rss || !blog) continue;
    Deno.writeTextFileSync(feed, rss.replace(/(<channel>\s*<title>)[^<]*/, (_, a) => `${a}${esc(blog.title)} – ${me.name}`)
      .replace(/<item>\s*<title>[^<]*<\/title>([\s\S]*?<link>([^<]*)<\/link>)/g, (m, rest, link) => {
        const post = titleOf(link); if (!post) return m;
        posts.push(post); return `<item>\n  <title>${esc(post.title)}</title>${rest}`;
      })
      .replace(/<media:content url="[^"]*" medium="image"[^>]*\/>/g, ''));
  }

  const line = (p: Item) => `- [${p.title}](${p.doi ? doiUrl(p.doi) : p.links?.web ?? base}): ${splitAuthors(p.authors).join(', ')} (${yearOf(p.when)}). ${p.venue}.`;
  Deno.writeTextFileSync(`${out}/llms.txt`, [
    `# ${me.name}`, '', `> ${me.role} at ${me.affiliation} (${me.lab}). ${me.tagline}.`, '', me.about, '',
    '## Pages', '', ...['about/', 'publications/', 'software/', 'CV/', 'blog/'].map((p) => { const t = pageOf('', readText(`${out}/${p}index.html`), base, false); return `- [${t.title}](${base}${p}): ${t.description}`; }),
    `- [Curriculum vitae (PDF)](${base}CV/CV_RRS.pdf)`, `- [Spanish version](${base}es/)`, '',
    '## Publications', '', ...pubs.map(line), '', '## R packages', '', ...packages.map((x) => `- [${x.name}](${x.github}): ${x.description}.`), '',
    '## Blog', '', ...posts.filter((p) => !p.rel.startsWith('es/')).map((p) => `- [${p.title}](${base}${pretty(p.rel)}): ${p.date}`), '',
    '## Profiles', '', ...Object.entries(me.links).map(([k, v]) => `- ${k}: ${v}`), '',
  ].join('\n'));
}
