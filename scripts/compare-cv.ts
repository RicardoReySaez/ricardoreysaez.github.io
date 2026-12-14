/**
 * compare-cv.ts · compara data/*.yml con el CV de la web antigua, línea a línea.
 *
 *   quarto run scripts/compare-cv.ts
 *
 * Reconstruye el texto del CV a partir de los datos y lo enfrenta al de cv-body.qmd (que solo lee).
 * Sirve hasta el lanzamiento: si añades algo al CV antiguo, aquí sale qué falta en data/.
 * Ninguna línea del CV antiguo se queda sin mirar: las que no encajan en ningún sitio también se listan.
 */
import { apaAuthors, apaCitation, doiUrl, type Item, load, period, psyarxivUrl, splitAuthors, stop, yearOf } from './lib/data.ts';

const SRC = Deno.args[0] ?? '../ricardoreysaez.github.io/CV/_includes/cv-body.qmd';

// ── el CV antiguo, en texto plano y por secciones ──────────────────────────────
const clean = (s: string) => s
  .replace(/\{\{<.*?>\}\}/g, '')
  .replace(/\[([^\]]*)\]\{\.underline\}/g, '$1')
  .replace(/\[([^\]]*)\]\(([^)]*)\)(\{[^}]*\})?/g, '$1 <$2>')
  .replace(/\*+/g, '').replace(/\s+/g, ' ').trim();
const sections: Record<string, string[]> = { header: [] };
let current = 'header';
for (const line of Deno.readTextFileSync(SRC).split(/\r?\n/)) {
  const h = /^## .*\{#([\w-]+)\}/.exec(line);
  if (h) { sections[current = h[1]] = []; continue; }
  if (line.trim() === '' || /^\s*:::/.test(line)) continue;       // huecos y bloques de maquetación
  sections[current].push(clean(line.replace(/^\s*(?:-|\d+\.)\s+/, '')));
}

// ── lo mismo, escrito desde los datos ──────────────────────────────────────────
const pubs = load('publications'), talks = load('talks'), software = load('software');
const cv = load<Record<string, Item[]>>('cv'), profile = load<Item>('profile');

const cite = (p: Item) => `${apaCitation(p)} <${doiUrl(p.doi)}>`;
const buttons = (p: Item) => [
  `Data <${p.links?.data ?? ''}>`, `Code <${p.links?.code ?? ''}>`,
  `PDF <${p.links?.pdf ?? (p.psyarxiv ? psyarxivUrl(p.psyarxiv) : '')}>`, `OSF <${p.links?.osf ?? ''}>`,
];
const KIND: Record<string, string> = { oral: 'Oral presentation', poster: 'Poster presentation', organizer: 'Symposium Organizer' };
const initialsFirst = (a: string) => a.replace(/^([^,]+), (.*)$/, '$2 $1');

// publicaciones que están en data/ a propósito y no en el CV antiguo
const NEW = ['school-well-being', 'SIPS Commendation'];
const papers = pubs.filter((p) => p.type !== 'book' && !NEW.includes(p.id));
const expected: Record<string, string[]> = {
  education: cv.education.flatMap((e) => [`${period(e.when, e.until)} | ${e.degree} ${e.field}, ${e.institution}`, ...(e.details ? [e.details] : [])]),
  'international-research-visits': cv.visits.flatMap((v) => [`${period(v.when, v.until)} | ${v.title}, ${v.institution}`, `Supervised by ${v.supervisor} (see the ${v.lab} <${v.lab_url}>)`]),
  'additional-training': cv.training.flatMap((t) => [
    `${period(t.when)} | ${t.title}${t.hours ? ` (${t.hours} hours)` : ''}, ${t.institution}${t.certificate ? ` | Verified Certificate <${t.certificate}>` : ''}`,
    ...(t.courses ?? []).map((c: Item) => `${c.title} | Verified Certificate <${c.certificate}>`),
  ]),
  'teaching-and-educational-activities': cv.teaching.flatMap((t) => [`${period(t.when, t.until)} | ${t.title}`, `${t.role}, ${t.program}`, `Organized by ${t.organizer}`]),
  textbooks: pubs.filter((p) => p.type === 'book').map((p) => `${apaAuthors(p.authors)} (${p.when}). ${p.title}. ${p.venue}: <${p.links.web}>`),
  software: software.map((s) => `${s.name} <${s.docs}>. ${s.description}.` +
    (s.coauthors ? ` Co-developed with ${splitAuthors(s.coauthors).slice(0, -1).map(initialsFirst).join(', ')}, and ${initialsFirst(splitAuthors(s.coauthors).at(-1)!)}.` : '') +
    (s.cran ? ` Available on CRAN: <https://CRAN.R-project.org/package=${s.cran}> (DOI: ${s.doi} <${doiUrl(s.doi)}>).` : '') + ` Source code: <${s.github}>`),
  awards: cv.awards.filter((a) => !NEW.includes(a.title)).flatMap((a) => [
    `${a.when} | ${a.title} <${a.url}> | ${a.organization}`,
    ...(a.talk ? [`Presentation Title: ${a.talk}`] : []),
    ...(a.project ? [`${a.type === 'grant' ? 'Funding to carry out the research project' : 'Project'} ${a.project}`] : []),
    ...(a.prize ? [`Prize: ${a.prize} <${a.prize_url}>`] : []),
    ...(a.funding ? [`Funding: ${a.funding}`] : []),
  ]),
  // en el CV antiguo cada publicación está dos veces: la lista del PDF y la de la web, con sus botones
  publications: [...papers.map(cite), ...papers.flatMap((p) => [cite(p), ...buttons(p)])],
  'conference-presentations': talks.flatMap((e) => e.works.map((w: Item) =>
    `${apaAuthors(w.authors)} (${yearOf(e.when)}). ${stop(w.title)} [${KIND[w.type]}] ${w.symposium ? `Symposium: ${w.symposium}. ` : ''}${e.name}.`)),
  header: [`# ${profile.name}`, ...['x', 'bluesky', 'github', 'orcid', 'researchgate', 'youtube', 'scholar'].map((k) => `<${profile.links[k]}>`), `<mailto:${profile.email}>`],
};

// ── comparación ────────────────────────────────────────────────────────────────
// Cambios hechos a propósito: [texto antiguo, texto nuevo, por qué]
const ON_PURPOSE: [string, string, string][] = [
  ['https://github.com/rreysa>', 'https://github.com/RicardoReySaez>', 'GitHub pasa a RicardoReySaez (D1)'],
  ['user=SxTNYh4AAAAJ&hl>', 'user=SxTNYh4AAAAJ>', 'Scholar: la misma dirección, sin el «&hl» suelto'],
  ['Organized by Autonomous University of Madrid', 'Organized by Universidad Autónoma de Madrid', 'un solo nombre para la UAM (D27)'],
  ['Estrada, E. (2023). Análisis de datos con R', 'Estrada, E. (2024). Análisis de datos con R', 'el manual es de 2024, según la editorial (D34)'],
  ['Zaragoza University', 'University of Zaragoza', 'nombre habitual en inglés (D27)'],
  ['Franco-Martínez, A., Rey-Sáez, R., Shanks, D. R., Soto, D., & Vadillo, M. A. (2026). Replicating the unconscious working memory effect: A multisite preregistered study. Neuroscience of Consciousness.',
    cite(pubs.find((p) => p.id === 'unconscious-wm-multisite')!).split(' <')[0], 'artículo multisite: título, 49 autores y volumen, según Crossref (D27)'],
];
/** Quita una línea de la lista, una sola vez. Devuelve si estaba. */
const take = (from: string[], line: string) => { const i = from.indexOf(line); if (i >= 0) from.splice(i, 1); return i >= 0; };

let total = 0, bad = 0;
for (const name of new Set([...Object.keys(sections), ...Object.keys(expected)])) {
  const old = sections[name] ?? [], now = expected[name] ?? [];
  const extra = [...now], lost = old.filter((l) => !take(extra, l));
  const same = old.length - lost.length;
  const notes = new Set<string>();
  for (const line of [...lost]) {
    const fix = ON_PURPOSE.find(([o, n]) => line.includes(o) && extra.includes(line.replace(o, () => n)));
    if (fix) { take(lost, line); take(extra, line.replace(fix[0], () => fix[1])); notes.add(fix[2]); }
  }
  const moved = same === old.length && same === now.length ? old.filter((l, i) => l !== now[i]) : [];
  total += old.length; bad += lost.length + extra.length;
  console.log(`${lost.length || extra.length ? '✖' : '✔'} ${name}: ${same}/${old.length} líneas iguales`);
  for (const why of notes) console.log(`    · a propósito: ${why}`);
  for (const l of lost) console.log(`    − en el CV antiguo: ${l}`);
  for (const l of extra) console.log(`    + en data/:         ${l}`);
  for (const l of moved) console.log(`    ↕ en otro orden: ${l.slice(0, 110)}…`);
}
console.log(bad ? `\n✖ ${bad} diferencias sin explicar` : `\n✔ Las ${total} líneas del CV antiguo están en data/, sin diferencias sin explicar`);
if (bad) Deno.exit(1);
