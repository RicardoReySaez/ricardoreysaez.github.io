/**
 * check-links.ts · comprueba que los enlaces de la web a otros sitios siguen vivos.
 *
 *   quarto render; quarto run scripts/check-links.ts
 *
 * Mira las páginas ya hechas, en _site/, y escribe los rotos en data/_build/enlaces.md.
 * Roto es solo lo seguro: la página no existe (404 o 410), el DOI no está registrado o el servidor no aparece en tres intentos.
 * Muchas editoriales y redes no dejan entrar a un robot: esos enlaces no se dan por rotos, solo se cuentan.
 * Los DOI, PsyArXiv y OSF se preguntan a su propio registro, que sí responde.
 */
import { wait } from './lib/net.ts';

const OUT = '_site', REPORT = 'data/_build/enlaces.md';
const HOME = 'https://ricardoreysaez.github.io/';
const isFile = (p: string) => { try { return Deno.statSync(p).isFile; } catch { return false; } };
function* pages(dir = OUT): Generator<string> {
  for (const e of Deno.readDirSync(dir)) {
    if (e.isDirectory && e.name !== 'site_libs') yield* pages(`${dir}/${e.name}`);
    else if (e.name.endsWith('.html')) yield `${dir}/${e.name}`;
  }
}
const links = new Map<string, { text: string; on: Set<string> }>();
for (const page of pages()) {
  for (const m of Deno.readTextFileSync(page).matchAll(/<a\b[^>]*?\shref="(https?:[^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
    const url = m[1].replaceAll('&amp;', '&').split('#')[0], own = url.startsWith(HOME) ? url.slice(HOME.length) : undefined;
    if (own !== undefined && (isFile(`${OUT}/${own}`) || isFile(`${OUT}/${own}index.html`))) continue;      // una página de esta misma web
    const l = links.get(url) ?? { text: '', on: new Set<string>() };
    l.text ||= (m[2].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim() || /(?:aria-label|title)="([^"]+)"/.exec(m[0])?.[1]) ?? '';
    l.on.add(page.slice(OUT.length + 1).replace(/index\.html$/, '') || 'portada');
    links.set(url, l);
  }
}

type Verdict = 'ok' | 'roto' | 'sin respuesta' | 'no deja';
/** Dirección que de verdad dice si existe: el registro de DOI y la API de OSF; para lo demás, la propia página. */
function probe(url: string): string {
  let m = /^https?:\/\/(?:dx\.)?doi\.org\/(.+)$/i.exec(url);
  if (m) return `https://doi.org/api/handles/${m[1]}`;
  m = /^https?:\/\/(?:www\.)?psyarxiv\.org\/preprint\/(\w+?)(?:\/v(\d+))?\/?$/.exec(url);
  if (m) return `https://api.osf.io/v2/preprints/${m[1]}${m[2] ? `_v${m[2]}` : ''}/`;
  m = /^https?:\/\/osf\.io\/([a-z0-9]{5})(?:\/|$)/.exec(url);
  if (m) return `https://api.osf.io/v2/guids/${m[1]}/`;
  return url;
}
async function check(url: string): Promise<[Verdict, string]> {
  let why = '';
  for (let i = 0; i < 3; i++) {
    if (i) await wait(4000 * i);
    try {
      const r = await fetch(probe(url), { headers: { 'user-agent': 'Mozilla/5.0 (compatible; link check)', accept: '*/*' }, signal: AbortSignal.timeout(30000) });
      await r.body?.cancel();
      if (r.ok) return ['ok', ''];
      if (r.status === 404 || r.status === 410) { why = `no existe (${r.status})`; if (i) return ['roto', why]; continue; }   // se confirma con otro intento
      if (r.status < 500) return ['no deja', String(r.status)];
      why = `error ${r.status}`;
    } catch (e) { why = (e as Error).name === 'TimeoutError' ? 'tarda demasiado' : 'el servidor no responde'; }
  }
  return [why.startsWith('no existe') ? 'roto' : why.startsWith('error') ? 'no deja' : 'sin respuesta', why];
}

// cada servidor, de uno en uno; varios servidores a la vez
const hosts = new Map<string, string[]>();
for (const url of links.keys()) { const h = new URL(probe(url)).host; hosts.set(h, [...hosts.get(h) ?? [], url]); }
const bad: [string, string][] = [], shy: string[] = [];
const queue = [...hosts.values()];
await Promise.all(Array.from({ length: 8 }, async () => {
  for (let list; (list = queue.shift());) for (const url of list) {
    const [v, why] = await check(url);
    if (v === 'roto' || v === 'sin respuesta') bad.push([url, why]); else if (v === 'no deja') shy.push(`${new URL(url).host} (${why})`);
    if (list.length > 1) await wait(250);
  }
}));

console.log(`${links.size} enlaces a otros sitios: ${links.size - bad.length - shy.length} bien · ${bad.length} rotos · ${shy.length} que no se dejan comprobar`);
if (shy.length) console.log(`  no se dejan: ${[...new Set(shy)].sort().join(', ')}`);
const clean = (s: string) => `\`${s.replace(/[`\r\n]/g, ' ')}\``;
// si falla casi todo, el problema es la conexión: no se avisa de nada
if (bad.length > links.size / 2) { console.log('  ⚠ fallan demasiados: será la conexión; no se escribe el informe'); try { Deno.removeSync(REPORT); } catch { /* no había */ } Deno.exit(0); }
const report = bad.length ? `${bad.length === 1 ? 'Hay un enlace que ya no funciona' : `Hay ${bad.length} enlaces que ya no funcionan`}. Ábrelos para confirmarlo y corrígelos en \`data/\` o en la página.\n\n` +
  bad.sort().map(([url, why]) => `- ${clean(url)}\n  ${why}${links.get(url)!.text ? ` · ${clean(links.get(url)!.text.slice(0, 90))}` : ''} · en ${[...links.get(url)!.on].slice(0, 4).map(clean).join(', ')}`).join('\n') + '\n' : '';
Deno.mkdirSync('data/_build', { recursive: true });
Deno.writeTextFileSync(REPORT, report);
if (report) console.log(`\n${report}`);
