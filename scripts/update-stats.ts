/**
 * update-stats.ts · pone al día las cifras de cada publicación y la lista de trabajos que la citan.
 *
 *   quarto run scripts/update-stats.ts
 *
 * Escribe data/stats.yml (visitas, descargas, recuento de Crossref y descargas de los paquetes) y data/citations.yml (quién cita).
 *
 * · Visitas y descargas: PsyArXiv (API pública de OSF), sumando todas las versiones, también las nuevas.
 * · Quién cita: OpenAlex + Semantic Scholar + OpenCitations, para el artículo y todas las versiones de su preprint,
 *   sin repetir. A mano se puede añadir o quitar alguna en data/citations-extra.yml.
 * · Crossref solo da un número, sin nombres: se guarda por si cuenta más de las que se han identificado.
 * · Paquetes de R: descargas totales del espejo de CRAN de Posit (cranlogs), el único que las publica.
 * · Si un servicio no responde, se conserva lo que había. Google Scholar y ResearchGate no tienen API y bloquean
 *   el acceso automático, así que no se consultan.
 */
import { type Item, load } from './lib/data.ts';
import { cleanDoi, cleanText, DOWN, get, noVersion, openalex, titleKey, wait } from './lib/net.ts';

const before = <T>(name: string, fallback: T): T => { try { return load<T>(name) ?? fallback; } catch { return fallback; } };
const old = before<Item>('stats', {}), oldStats = old.works ?? {}, oldCiting = before<Item>('citations', {}).works ?? {};
const extra = before<Item>('citations-extra', {});
const notes: string[] = [];

const cleanVenue = (s?: string | null) => cleanText(s).replace(/^(bioRxiv|PsyArXiv) \(.*\)$/, '$1').replace(/^(\w+) s (?=[A-Z])/, '$1’s ');
const people = (names: string[]) => (names.length > 2 ? `${names[0]} et al.` : names.join(' & '));

// ── visitas y descargas ────────────────────────────────────────────────────────
async function psyarxiv(id: string) {
  const [base, declared] = id.split('_v');
  let views = 0, downloads = 0, versions = 0;
  // sigue hasta dos números más allá de la última versión conocida: a veces falta alguno (de la v2 a la v4)
  for (let v = 1; v <= Math.max(versions, Number(declared ?? 1)) + 2; v++) {
    const r = await get(`https://api.osf.io/v2/preprints/${base}_v${v}/?metrics%5Bviews%5D=total&metrics%5Bdownloads%5D=total`);
    if (r === null) continue;
    const m = r === DOWN ? null : r.meta?.metrics;
    if (typeof m?.views !== 'number' || typeof m?.downloads !== 'number') return null;   // mejor lo anterior que una suma a medias
    views += m.views; downloads += m.downloads; versions = v;
  }
  return versions ? { views, downloads, versions } : null;
}

// ── quién cita ─────────────────────────────────────────────────────────────────
type Citing = { title: string; authors: string; year: number | null; venue: string; doi: string; url: string; kind: string; via: string[] };
const FIELDS = 'select=id,doi,title,publication_year,type,authorships,primary_location&per-page=200';
const fromOpenAlex = (w: Item, via: string[]): Citing => {
  const doi = cleanDoi(w.doi);
  return {
    title: cleanText(w.title), authors: people((w.authorships ?? []).map((a: Item) => a.author?.display_name).filter(Boolean)),
    year: w.publication_year ?? null, venue: cleanVenue(w.primary_location?.source?.display_name), doi,
    url: doi ? `https://doi.org/${doi}` : w.primary_location?.landing_page_url ?? w.id, kind: w.type ?? '', via,
  };
};
/** Ficha de un DOI que ha encontrado otra fuente: OpenAlex y, si no lo tiene, Crossref. */
async function describe(doi: string, via: string[]): Promise<Citing | null> {
  const o = await openalex(`works?filter=doi:${doi}&${FIELDS}`);
  if (o && o !== DOWN && o.results?.[0]) return fromOpenAlex(o.results[0], via);
  const c = await get(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
  if (!c || c === DOWN) return null;
  const m = c.message;
  return {
    title: cleanText(m.title?.[0]), authors: people((m.author ?? []).map((a: Item) => [a.given, a.family].filter(Boolean).join(' '))),
    year: m.issued?.['date-parts']?.[0]?.[0] ?? null, venue: cleanVenue(m['container-title']?.[0] ?? (m.DOI?.startsWith('10.31234/') ? 'PsyArXiv' : '')), doi, url: `https://doi.org/${doi}`,
    kind: m.type === 'posted-content' ? 'preprint' : 'article', via,
  };
}

async function citedBy(p: Item, versions: number) {
  const base = p.psyarxiv?.split('_v')[0];
  const own = [cleanDoi(p.doi), ...(base ? [`10.31234/osf.io/${base}`, ...Array.from({ length: versions }, (_, i) => `10.31234/osf.io/${base}_v${i + 1}`)] : [])]
    .filter((d, i, all) => d && all.indexOf(d) === i);
  const ownKeys = new Set(own.map(noVersion)), failed = new Set<string>();
  const found: Citing[] = [], others = new Map<string, Set<string>>();          // DOI → fuentes
  const note = (doi: string, source: string) => { if (doi) others.set(doi, (others.get(doi) ?? new Set()).add(source)); };

  if (!own.length) {                                                             // un libro sin DOI: quién escribe su título entero en el texto
    const c = await openalex(`works?filter=fulltext.search:${encodeURIComponent(`"${p.title}"`)}&${FIELDS}`);
    if (!c || c === DOWN) failed.add('OpenAlex');
    else for (const w of c.results) if (titleKey(cleanText(w.title)) !== titleKey(p.title)) found.push(fromOpenAlex(w, ['OpenAlex, texto completo']));
  }
  const o = own.length ? await openalex(`works?filter=doi:${own.join('|')}&select=id&per-page=50`) : { results: [] };
  if (!o || o === DOWN) failed.add('OpenAlex');
  else if (o.results.length) {
    const c = await openalex(`works?filter=cites:${o.results.map((w: Item) => w.id.split('/').pop()).join('|')}&${FIELDS}`);
    if (!c || c === DOWN) failed.add('OpenAlex'); else for (const w of c.results) found.push(fromOpenAlex(w, ['OpenAlex']));
  }
  for (const doi of own) {
    const oc = await get(`https://api.opencitations.net/index/v2/citations/doi:${doi}`);
    if (oc === DOWN) failed.add('OpenCitations'); else for (const x of oc ?? []) note(cleanDoi(/doi:(\S+)/.exec(x.citing)?.[1]), 'OpenCitations');
    const s = await get(`https://api.semanticscholar.org/graph/v1/paper/DOI:${doi}/citations?fields=externalIds&limit=500`);
    if (s === DOWN) failed.add('Semantic Scholar'); else for (const x of s?.data ?? []) note(cleanDoi(x.citingPaper?.externalIds?.DOI), 'Semantic Scholar');
    await wait(1100);                                                            // Semantic Scholar: una consulta por segundo
  }
  for (const x of extra.add?.[p.id] ?? []) {
    if (typeof x === 'string') note(cleanDoi(x), 'a mano');
    else found.push({ title: x.title, authors: x.authors, year: x.year ?? null, venue: x.venue ?? '', doi: '', url: x.url, kind: 'manual', via: ['a mano'] });
  }

  for (const [doi, sources] of others) {
    const hit = found.find((f) => f.doi && noVersion(f.doi) === noVersion(doi));
    if (hit) { hit.via.push(...[...sources].filter((s) => !hit.via.includes(s))); continue; }
    const d = await describe(doi, [...sources]);
    if (d?.title) found.push(d); else failed.add('ficha de ' + doi);
  }
  if (failed.size) {
    notes.push(`${p.id}: sin respuesta de ${[...failed].join(', ')}; se conservan las citas que ya había`);
    found.push(...(oldCiting[p.id] ?? []).map((c: Item) => ({ kind: '', doi: cleanDoi(c.url.includes('doi.org/') ? c.url : ''), ...c } as Citing)));
  }

  // sin repetir: mismo DOI (sin contar la versión) o mismo título; entre preprint y artículo, se queda el artículo
  const removed = new Set((extra.remove?.[p.id] ?? []).map((d: string) => noVersion(cleanDoi(d))));
  const unique = new Map<string, Citing>();
  for (const c of found) {
    const doi = noVersion(c.doi);
    if (!c.title || ownKeys.has(doi) || removed.has(doi)) continue;
    const k = [...unique.entries()].find(([key, x]) => key === titleKey(c.title) || (doi && noVersion(x.doi) === doi))?.[0];
    if (!k) { unique.set(titleKey(c.title), c); continue; }
    const x = unique.get(k)!, best = x.kind === 'preprint' && c.kind !== 'preprint' && c.kind ? c : x;
    unique.set(k, { ...best, via: [...new Set([...x.via, ...c.via])] });
  }
  return [...unique.values()].sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.title.localeCompare(b.title));
}

// ── una publicación detrás de otra ─────────────────────────────────────────────
const stats: Record<string, Item> = {}, citing: Record<string, Citing[]> = {};
for (const p of load('publications')) {
  if (!p.doi && p.type !== 'book') continue;
  const prev = oldStats[p.id] ?? {}, now: Item = {};
  let versions = Number(p.psyarxiv?.split('_v')[1] ?? 0);
  if (p.psyarxiv) {
    const m = await psyarxiv(p.psyarxiv);
    if (!m) notes.push(`${p.id}: sin respuesta de PsyArXiv; se conservan visitas y descargas`);
    else if (m.versions > versions) { notes.push(`${p.id}: hay una versión nueva en PsyArXiv (v${m.versions}); la pone sync-works.ts`); versions = m.versions; }
    now.views = m?.views ?? prev.views; now.downloads = m?.downloads ?? prev.downloads;
  }
  const c = p.doi ? await get(`https://api.crossref.org/works/${encodeURIComponent(p.doi)}`) : null;
  if (p.doi) now.crossref = c && c !== DOWN ? c.message['is-referenced-by-count'] : prev.crossref;
  citing[p.id] = await citedBy(p, versions);
  stats[p.id] = now;
  if ((now.crossref ?? 0) > citing[p.id].length) notes.push(`${p.id}: Crossref cuenta ${now.crossref} y se han identificado ${citing[p.id].length}`);
  console.log(`  ${p.id.padEnd(28)} ${citing[p.id].length} ${citing[p.id].length === 1 ? 'cita' : 'citas'}${now.views ? ` · ${now.views} visitas · ${now.downloads} descargas` : ''}`);
}

// ── paquetes de R ──────────────────────────────────────────────────────────────
const cran: Record<string, number> = {};
for (const s of load('software').filter((x) => x.cran)) {
  const yesterday = new Date(Date.now() - 864e5).toISOString().slice(0, 10);
  const r = await get(`https://cranlogs.r-pkg.org/downloads/total/2012-10-01:${yesterday}/${s.cran}`);
  const n = r && r !== DOWN ? r[0]?.downloads : null;
  if (typeof n !== 'number') notes.push(`${s.cran}: sin respuesta de cranlogs; se conservan las descargas`);
  cran[s.cran] = typeof n === 'number' ? n : old.cran?.[s.cran] ?? 0;
  console.log(`  ${s.cran.padEnd(28)} ${cran[s.cran]} descargas en CRAN`);
}

const today = new Date().toISOString().slice(0, 10), q = (s: string) => JSON.stringify(s);
const pairs = (w: Item) => Object.entries(w).filter(([, v]) => v !== undefined).map(([k, v]) => `${k}: ${v}`).join(', ');
Deno.writeTextFileSync('data/stats.yml', `# CIFRAS · las escribe scripts/update-stats.ts: no hace falta editarlas
# views y downloads: PsyArXiv, todas las versiones · crossref: citas que cuenta Crossref (sin decir de quién)
# cran: descargas de cada paquete, desde que salió

updated: ${today}
works:
${Object.entries(stats).map(([id, w]) => `  ${id}: { ${pairs(w)} }`).join('\n')}
cran: { ${pairs(cran)} }
`);
Deno.writeTextFileSync('data/citations.yml', `# QUIÉN CITA CADA TRABAJO · lo escribe scripts/update-stats.ts: no hace falta editarlo
# Para añadir una cita que falte o quitar una que sobre: data/citations-extra.yml

updated: ${today}
works:
${Object.entries(citing).map(([id, list]) => `  ${id}:${list.length ? '' : ' []'}${list.map((c) => `
    - title: ${q(c.title)}
      authors: ${q(c.authors)}
      year: ${c.year}
      venue: ${q(c.venue)}
      url: ${q(c.url)}
      via: [${c.via.map(q).join(', ')}]`).join('')}`).join('\n')}
`);
console.log(`\ncifras al día: ${Object.keys(stats).length} trabajos, ${Object.values(citing).flat().length} citas identificadas`);
for (const n of notes) console.log(`  ⚠ ${n}`);
