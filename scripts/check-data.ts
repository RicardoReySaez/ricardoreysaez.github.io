/**
 * check-data.ts · comprueba data/*.yml antes de cada render (ver _quarto.yml).
 * También a mano:  quarto run scripts/check-data.ts
 *
 * Los errores (✖) paran el render y dicen qué entrada y qué campo falla.
 * Los avisos (⚠) solo informan.
 */
import { CV_LISTS, SECTIONS } from './lib/cv.ts';
import { type Item, load, splitAuthors, yearOf } from './lib/data.ts';

const errors: string[] = [], warnings: string[] = [];
const err = (where: string, msg: string) => errors.push(`${where}: ${msg}`);
const warn = (where: string, msg: string) => warnings.push(`${where}: ${msg}`);

function read<T>(name: string, fallback: T): T {
  try { return load<T>(name) ?? fallback; } catch (e) { errors.push((e as Error).message); return fallback; }
}
const pubs = read<Item[]>('publications', []), talks = read<Item[]>('talks', []), software = read<Item[]>('software', []);
const cv = read<Record<string, Item[]>>('cv', {}), places = read<Record<string, Item>>('places', {}), profile = read<Item>('profile', {});
const news = read<Item>('news', {}), tags = read<Record<string, Item>>('tags', {}), abstracts = read<Record<string, string>>('abstracts', {});

function stopIfErrors() {
  if (errors.length) {
    console.error(`\n✖ ${errors.length === 1 ? 'Hay 1 error' : `Hay ${errors.length} errores`} en los datos (carpeta data/):\n`);
    for (const e of errors) console.error(`  ✖ ${e}`);
    console.error('');
    Deno.exit(1);
  }
}
stopIfErrors();   // si un fichero no se puede leer, lo demás daría errores falsos

// ── campos: [obligatorios], [opcionales] ───────────────────────────────────────
const GLOBE = ['place', 'online', 'logo', 'short', 'short_es'];
const FIELDS: Record<string, [string[], string[]]> = {
  publications: [['id', 'type', 'title', 'authors', 'when', 'venue'], ['volume', 'issue', 'pages', 'status', 'doi', 'psyarxiv', 'tags', 'lang', 'links']],
  talks: [['id', 'name', 'short', 'place', 'when', 'works'], ['short_es', 'name_es', 'until', 'url', 'logo', 'online']],
  works: [['title', 'authors', 'type'], ['symposium']],
  software: [['id', 'name', 'description', 'install'], ['description_es', 'coauthors', 'docs', 'github', 'cran', 'doi', 'hex', 'paper']],
  education: [['degree', 'field', 'institution', 'when', 'short'], ['until', 'expected', 'short_es', 'details', 'details_es', 'degree_es', 'field_es', 'institution_es']],
  positions: [['title', 'institution', 'when', 'until', 'short'], ['expected', 'details', 'details_es', 'title_es', 'institution_es', 'short_es']],
  visits: [['title', 'institution', 'when', 'place', 'short'], ['until', 'supervisor', 'lab', 'lab_url', 'title_es', 'institution_es', ...GLOBE]],
  training: [['title', 'institution', 'when', 'place', 'short'], ['until', 'hours', 'certificate', 'courses', 'title_es', 'institution_es', ...GLOBE]],
  courses: [['title'], ['certificate']],
  teaching: [['title', 'role', 'program', 'organizer', 'when', 'place', 'short'], ['until', 'title_es', 'role_es', 'program_es', 'organizer_es', ...GLOBE]],
  awards: [['title', 'type', 'organization', 'when'], ['url', 'talk', 'project', 'project_url', 'funding', 'prize', 'prize_url', 'title_es', 'organization_es', 'project_es', 'prize_es']],
  places: [['name', 'country', 'lat', 'lon'], ['name_es', 'country_es', 'home']],
  tags: [['name', 'name_es'], []],
  news: [['when', 'text'], ['until', 'text_es']],
  now: [['text'], ['text_es']],
};
const TYPES: Record<string, string[]> = {
  publications: ['article', 'preprint', 'book'], works: ['oral', 'poster', 'organizer'], awards: ['award', 'grant'],
};
const LINKS = ['pdf', 'data', 'code', 'materials', 'prereg', 'osf', 'web'];

/** Distancia de edición, para sugerir el campo correcto cuando hay una errata. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length];
}
function unknown(where: string, key: string, known: string[]) {
  const near = known.map((k) => [distance(key, k), k] as const).sort((a, b) => a[0] - b[0])[0];
  err(where, `no conozco el campo «${key}»${near[0] <= 2 ? `. ¿Querías poner «${near[1]}»?` : ''}`);
}
const isUrl = (u: unknown) => typeof u === 'string' && /^https:\/\/\S+$/.test(u);
const isFile = (p: string) => { try { return Deno.statSync(p).isFile; } catch { return false; } };

function check(kind: string, it: Item, where: string) {
  const [req, opt] = FIELDS[kind];
  for (const k of req) if (it[k] === undefined || it[k] === null || it[k] === '') err(where, `falta «${k}»`);
  for (const [k, v] of Object.entries(it)) {
    if (!req.includes(k) && !opt.includes(k)) unknown(where, k, [...req, ...opt]);
    else if (v === null && !req.includes(k)) err(where, `«${k}» está vacío: rellénalo o borra la línea`);
  }
  if (TYPES[kind] && it.type && !TYPES[kind].includes(it.type)) err(where, `type: «${it.type}» no vale. Opciones: ${TYPES[kind].join(', ')}`);

  // fechas
  for (const k of ['when', 'until', 'expected']) {
    if (it[k] === undefined || it[k] === null || (k === 'until' && it[k] === 'present')) continue;
    const s = String(it[k]), ok = /^\d{4}(-(0[1-9]|1[0-2])(-(0[1-9]|[12]\d|3[01]))?)?$/.test(s);
    if (!ok) err(where, `${k}: «${s}» no es una fecha. Usa 2026, 2026-03 o 2026-03-14`);
  }
  if (it.until && it.until !== 'present') {
    const n = Math.min(String(it.when).length, String(it.until).length);
    if (String(it.until).slice(0, n) < String(it.when).slice(0, n)) err(where, `until (${it.until}) es anterior a when (${it.when})`);
  }

  if (it.expected && it.until !== 'present') err(where, 'expected es solo para lo que sigue en marcha (until: present); si ya ha terminado, bórralo');
  else if (it.expected && String(it.expected) < new Date().toISOString().slice(0, 10)) warn(where, `la fecha prevista (${it.expected}) ya ha pasado: cámbiala, o pon la fecha real en until`);

  // autores
  for (const k of ['authors', 'coauthors']) {
    if (!it[k]) continue;
    if (String(it[k]).includes('&')) err(where, `${k}: sobra la «&»; separa los autores con punto y coma`);
    for (const a of splitAuthors(it[k])) {
      if (!/^[^,;&]+, \p{Lu}\.([ -]\p{Lu}\.)*$/u.test(a)) err(where, `${k}: «${a}» no tiene la forma «Apellido, I.» (separa los autores con punto y coma)`);
    }
    if (k === 'authors' && profile.cite_as && !splitAuthors(it[k]).includes(profile.cite_as)) warn(where, `no apareces entre los autores como «${profile.cite_as}»`);
  }

  // títulos, lugares, logos y enlaces
  if (typeof it.title === 'string' && /[^.]\.$/.test(it.title)) err(where, 'title: sin punto final (lo pone la web)');
  if (it.place && !places[it.place]) err(where, `place: «${it.place}» no está en data/places.yml`);
  if (it.logo && !isFile(`assets/logos/${it.logo}`)) err(where, `logo: no existe assets/logos/${it.logo}`);
  if (it.hex && !isFile(`assets/img/hex/${it.hex}`)) err(where, `hex: no existe assets/img/hex/${it.hex}`);
  if (it.paper && !pubs.some((p) => p.id === it.paper && p.doi)) err(where, `paper: no hay ninguna publicación con id «${it.paper}»`);
  if (it.tags !== undefined && !Array.isArray(it.tags)) err(where, 'tags: van entre corchetes, como [psychometrics, models]');
  else for (const t of it.tags ?? []) if (!tags[t]) err(where, `tags: «${t}» no está en data/tags.yml`);
  if (it.doi && !/^10\.\d{4,}\/\S+$/.test(it.doi)) err(where, `doi: «${it.doi}» debe empezar por 10. (sin https://doi.org/)`);
  if (it.psyarxiv && !/^[a-z0-9]{5}_v\d+$/.test(it.psyarxiv)) err(where, `psyarxiv: «${it.psyarxiv}» debe ser código y versión, como gv6k7_v3`);
  for (const k of ['url', 'lab_url', 'project_url', 'prize_url', 'certificate', 'docs', 'github']) if (it[k] && !isUrl(it[k])) err(where, `${k}: no es una dirección https://`);
  for (const [k, v] of Object.entries(it.links ?? {})) {
    if (!LINKS.includes(k)) unknown(`${where} → links`, k, LINKS);
    else if (!isUrl(v)) err(where, `links.${k}: no es una dirección https://`);
  }
}

function list(file: string, kind: string, items: Item[]) {
  if (!Array.isArray(items)) { err(file, `«${kind}» debería ser una lista (cada entrada empieza por «- »)`); return; }
  const seen = new Set<string>();
  let prev = '9999';
  items.forEach((it, i) => {
    const where = `${file} · ${it.id ?? it.title ?? `entrada ${i + 1}`}`;
    check(kind, it, where);
    if (it.id && seen.has(it.id)) err(where, 'hay dos entradas con el mismo id');
    if (it.id && !/^[A-Za-z0-9-]+$/.test(it.id)) err(where, 'id: solo letras sin tilde, números y guiones');
    seen.add(it.id);
    if (/^\d{4}(-|$)/.test(String(it.when)) && it.type !== 'book') {
      if (yearOf(it.when) > prev) warn(where, `es de ${yearOf(it.when)} pero va debajo de una de ${prev}; lo más nuevo va arriba`);
      prev = yearOf(it.when);
    }
  });
}

list('publications.yml', 'publications', pubs);
list('software.yml', 'software', software);
list('talks.yml', 'talks', talks);
for (const t of talks) (t.works ?? []).forEach((w: Item, i: number) => check('works', w, `talks.yml · ${t.id} · trabajo ${i + 1}`));
for (const k of Object.keys(cv)) if (k !== 'sections' && !CV_LISTS.includes(k)) err('cv.yml', `no conozco la sección «${k}»`);
for (const k of CV_LISTS) list('cv.yml', k, cv[k] ?? []);
const order = cv.sections as unknown as string[];
if (!Array.isArray(order) || !order.length) err('cv.yml · sections', `falta la lista de secciones, como [${Object.keys(SECTIONS).join(', ')}]`);
else for (const [i, s] of order.entries()) {
  if (!SECTIONS[s]) unknown('cv.yml · sections', String(s), Object.keys(SECTIONS));
  else if (order.indexOf(s) !== i) err('cv.yml · sections', `«${s}» está dos veces`);
}
for (const t of cv.training ?? []) (t.courses ?? []).forEach((c: Item) => check('courses', c, `cv.yml · ${t.title} · ${c.title}`));
for (const [id, p] of Object.entries(places)) check('places', p, `places.yml · ${id}`);
for (const [id, t] of Object.entries(tags)) check('tags', t, `tags.yml · ${id}`);
for (const k of Object.keys(news)) if (!['now', 'news'].includes(k)) unknown('news.yml', k, ['now', 'news']);
check('now', news.now ?? {}, 'news.yml · now');
list('news.yml', 'news', news.news ?? []);
for (const n of [news.now, ...(news.news ?? [])]) for (const k of ['text', 'text_es']) {
  for (const [, label, url] of String(n?.[k] ?? '').matchAll(/\[([^\]]*)\]\(([^)]*)\)/g)) if (!isUrl(url)) err(`news.yml · ${n.when ?? 'now'} · ${k}`, `el enlace de «${label}» no es una dirección https://`);
}
for (const id of Object.keys(abstracts)) if (!pubs.some((p) => p.id === id)) err(`abstracts.yml · ${id}`, 'no hay ninguna publicación con ese id');
const extra = read<Item>('citations-extra', {});
for (const [k, v] of Object.entries(extra)) {
  if (!['add', 'remove'].includes(k)) { unknown('citations-extra.yml', k, ['add', 'remove']); continue; }
  for (const [id, list] of Object.entries(v ?? {})) {
    if (!pubs.some((p) => p.id === id)) err(`citations-extra.yml · ${k} · ${id}`, 'no hay ninguna publicación con ese id');
    const at = `citations-extra.yml · ${k} · ${id}`;
    if (!Array.isArray(list)) { err(at, 'pon los DOI entre corchetes, como [10.1234/abcd]'); continue; }
    for (const d of list as unknown[]) {
      if (typeof d === 'string' ? /10\.\d{4,}\//.test(d) : false) continue;
      if (k === 'remove' || typeof d !== 'object' || !d) { err(at, `«${d}» no parece un DOI`); continue; }
      const x = d as Item, missing = ['title', 'authors', 'year', 'url'].filter((f) => !x[f]);
      for (const f of Object.keys(x)) if (!['title', 'authors', 'year', 'venue', 'url'].includes(f)) unknown(at, f, ['title', 'authors', 'year', 'venue', 'url']);
      if (missing.length) err(`${at} · ${x.title ?? 'sin título'}`, `falta ${missing.join(', ')}`);
      else if (!/^https?:\/\//.test(x.url)) err(`${at} · ${x.title}`, 'url tiene que empezar por https://');
    }
  }
}
if (Object.values(places).filter((p) => p.home).length !== 1) err('places.yml', 'tiene que haber una única ciudad con home: true');

const titles = new Set(talks.flatMap((t) => (t.works ?? []).map((w: Item) => w.title)));
for (const a of cv.awards ?? []) if (a.talk && !titles.has(a.talk)) err(`cv.yml · ${a.title}`, 'talk: no hay ninguna charla con ese título en talks.yml');

// ── resultado ──────────────────────────────────────────────────────────────────
for (const w of warnings) console.log(`  ⚠ ${w}`);
stopIfErrors();
const works = talks.reduce((n, t) => n + t.works.length, 0), books = pubs.filter((p) => p.type === 'book').length;
console.log(`datos: ${pubs.length - books} publicaciones · ${books} libro${books === 1 ? '' : 's'} · ${software.length} paquetes · ${works} presentaciones en ${talks.length} congresos · ` +
  `${cv.training.length} cursos · ${cv.teaching.length} actividades docentes · ${cv.visits.length} estancia${cv.visits.length === 1 ? '' : 's'} · ${cv.positions?.length ?? 0} contratos · ${cv.awards.length} premios y ayudas`);
