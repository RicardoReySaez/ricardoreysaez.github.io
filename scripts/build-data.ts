/**
 * build-data.ts · prepara los datos para las plantillas, antes de cada render (después de check-data.ts).
 *
 * Lee data/*.yml y escribe en data/_build/ lo que necesitan _templates/*.ejs: número de cada publicación,
 * citas en APA y BibTeX, resumen, temas, estadísticas, artículo de cada paquete, el CV entero (lib/cv.ts) y el
 * globo con su cuaderno (lib/worlds.ts).
 * data/_build/ no se edita ni va a git.
 */
import { buildCv } from './lib/cv.ts';
import { apaCitation, bibtex, doiUrl, type Item, load, psyarxivUrl, splitAuthors, yearOf } from './lib/data.ts';
import { buildWorlds } from './lib/worlds.ts';

const pubs = load('publications'), software = load('software'), profile = load<Item>('profile');
const tags = load<Record<string, Item>>('tags'), abstracts = load<Record<string, string>>('abstracts');
const stats = load<Item>('stats'), citations = load<Item>('citations');

/** El DOI de un preprint de PsyArXiv redirige a OSF: se enlaza a psyarxiv.org. */
const toPsyarxiv = (url: string) => {
  const id = /^https:\/\/doi\.org\/10\.31234\/osf\.io\/(\w+)$/.exec(url)?.[1];
  return id ? psyarxivUrl(id) : url;
};

const total = pubs.filter((p) => p.type !== 'book').length;
let n = total;
const publications = pubs.map((p) => ({
  ...p,
  n: p.type === 'book' ? null : n--,
  year: yearOf(p.when),
  when: String(p.when),
  authors: splitAuthors(p.authors).map((name) => ({ name, me: name === profile.cite_as })),
  url: p.type === 'preprint' && p.psyarxiv ? psyarxivUrl(p.psyarxiv) : p.doi ? doiUrl(p.doi) : p.links?.web,
  cite_url: p.doi ? doiUrl(p.doi) : p.links?.web,
  preprint: p.psyarxiv ? psyarxivUrl(p.psyarxiv) : null,
  version: p.psyarxiv?.split('_')[1] ?? null,
  tags: (p.tags ?? []).map((id: string) => ({ id, ...tags[id] })),
  abstract: abstracts[p.id] ?? null,
  // la cifra es la de citas identificadas; si Crossref cuenta más, la de Crossref (y la lista lo explica)
  stats: { ...stats.works?.[p.id], citations: Math.max(citations.works?.[p.id]?.length ?? 0, stats.works?.[p.id]?.crossref ?? 0) },
  citing: (citations.works?.[p.id] ?? []).map((c: Item) => ({ ...c, url: toPsyarxiv(c.url) })),
  apa: apaCitation(p, true),
  bibtex: bibtex(p),
}));
// los temas, en el orden de tags.yml y solo los que se usan
const topics = Object.entries(tags).map(([id, t]) => ({ id, ...t })).filter((t) => pubs.some((p) => p.tags?.includes(t.id)));

const packages = software.map((s) => {
  const paper = pubs.find((p) => p.id === s.paper);
  return { ...s, downloads: s.cran ? stats.cran?.[s.cran] : undefined, coauthors: s.coauthors ? splitAuthors(s.coauthors) : [], paper: paper ? { id: paper.id, title: paper.title, url: doiUrl(paper.doi) } : null };
});

/** Escribe solo si cambia algo, para no despertar a «quarto preview» sin motivo. */
function write(name: string, data: unknown, ext = 'yml') {
  const json = `${JSON.stringify(data, null, 1)}\n`;
  const path = `data/_build/${name}.${ext}`, text = ext === 'yml' ? `# Generado por scripts/build-data.ts: no lo edites\n${json}` : json;
  let old = '';
  try { old = Deno.readTextFileSync(path); } catch { /* aún no existe */ }
  if (old !== text) Deno.writeTextFileSync(path, text);
}
Deno.mkdirSync('data/_build', { recursive: true });
write('publications', publications.map((p, i) => (i ? p : { ...p, topics, updated: String(stats.updated) })));   // los temas y la fecha viajan con el primero
write('software', packages);
const cv = buildCv(publications, packages);
write('cv', [cv]);            // la página: un único elemento con todo
write('cv', cv, 'json');      // el PDF (_templates/cv.typ)
write('worlds', [buildWorlds()]);
