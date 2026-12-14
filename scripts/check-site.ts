/**
 * check-site.ts · después de un render: ¿todo enlace interno llega a un fichero que existe, con sus mayúsculas?
 * Windows no distingue mayúsculas y GitHub sí: «CV/» y «cv/» son carpetas distintas allí. Lo usa publish.yml antes de publicar.
 *
 *   quarto run scripts/check-site.ts
 */
const ROOT = '_site', files = new Set<string>(), pages: string[] = [];
(function walk(dir: string) {
  for (const e of Deno.readDirSync(`${ROOT}/${dir}`)) {
    const p = dir ? `${dir}/${e.name}` : e.name;
    if (e.isDirectory) walk(p); else { files.add(p); if (p.endsWith('.html') && !p.startsWith('site_libs/')) pages.push(p); }
  }
})('');

const bad: string[] = []; let n = 0;
for (const page of pages) {
  const html = Deno.readTextFileSync(`${ROOT}/${page}`).replace(/<!--[\s\S]*?-->/g, '');
  const body = html.replace(/<script\b(?![^>]*\bsrc=)[\s\S]*?<\/script>/g, '');
  for (const [, raw] of body.matchAll(/<[a-z][^>]*?\s(?:href|src)="([^"]*)"/gi)) {
    const url = raw.replaceAll('&amp;', '&');
    if (!url || /^(?:[a-z][a-z0-9+.-]*:|\/\/|#)/i.test(url)) continue;
    n++;
    const at = new URL(url, `http://x/${page === '404.html' ? '' : page}`), path = decodeURIComponent(at.pathname).slice(1);
    const hit = [path, `${path}index.html`, `${path}/index.html`].find((p) => files.has(p));
    if (!hit) { bad.push(`${page} → ${raw}`); continue; }
    const id = decodeURIComponent(at.hash.slice(1));
    if (id && hit.endsWith('.html') && !new RegExp(`\\b(?:id|name)="${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"`).test(Deno.readTextFileSync(`${ROOT}/${hit}`))) bad.push(`${page} → ${raw} (no existe esa parte de la página)`);
  }
}
if (bad.length) { console.error(`✖ ${bad.length} enlaces internos rotos:\n${[...new Set(bad)].map((b) => `  · ${b}`).join('\n')}`); Deno.exit(1); }
console.log(`enlaces internos: ${n} en ${pages.length} páginas, todos bien`);
