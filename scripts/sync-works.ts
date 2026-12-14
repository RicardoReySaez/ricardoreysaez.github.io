/**
 * sync-works.ts · compara data/publications.yml con lo que hay publicado.
 *
 *   quarto run scripts/sync-works.ts           pone al día las versiones y escribe el informe
 *   quarto run scripts/sync-works.ts --mirar   solo informa, sin tocar nada
 *
 * Cambia solo la versión de un preprint de PsyArXiv (código, DOI y fecha; y lo sube arriba, porque pasa a ser lo más nuevo).
 * Todo lo que cambia una cita de otra forma, lo propone en data/_build/novedades.md, con el bloque listo para pegar:
 *   · un trabajo tuyo que no está en la web (Crossref y ORCID, por tu ORCID; OpenAlex; y tu usuario de PsyArXiv)
 *   · un preprint que ya ha salido en una revista
 *   · volumen, número y páginas de un artículo que aún no los tenía
 * En GitHub, ese informe llega como un aviso (issue) con .github/issue.sh. Si no hay nada que contar, no se crea.
 */
import { type Item, load, splitAuthors } from './lib/data.ts';
import { cleanDoi, cleanText, crossref, DOWN, get, noVersion, openalex, titleKey } from './lib/net.ts';

const LOOK = Deno.args.includes('--mirar');
const FILE = 'data/publications.yml', REPORT = 'data/_build/novedades.md';
const pubs = load('publications'), profile = load<Item>('profile'), robot = load<Item>('robot');
const ORCID = /[\dX-]{19}/.exec(JSON.stringify(profile))![0], ME = splitAuthors(profile.cite_as)[0];
const ignored = new Set<string>((robot.ignore ?? []).map((d: string) => noVersion(cleanDoi(d))));
const told = new Set<string>();                    // artículos de los que ya se ha avisado
const done: string[] = [], todo: string[] = [], down = new Set<string>();

// ── publications.yml, por bloques: se toca solo la línea que cambia y lo demás queda como estaba ──
const raw = Deno.readTextFileSync(FILE), EOL = raw.includes('\r\n') ? '\r\n' : '\n', text = raw.replaceAll('\r\n', '\n');
const [head, ...rest] = text.split(/^(?=- id: )/m);
let blocks = rest.map((b) => b.trimEnd());
const idOf = (b: string) => /^- id: (\S+)/.exec(b)![1];
const blockOf = (id: string) => blocks.find((b) => idOf(b) === id)!;
const quote = (v: unknown) => (typeof v === 'string' && /[:#"']|^[-?[{]/.test(v) && !/^(10\.|https?:)/.test(v) ? JSON.stringify(v) : String(v));
const ORDER = ['id', 'type', 'title', 'authors', 'when', 'venue', 'volume', 'issue', 'pages', 'status', 'doi', 'psyarxiv', 'tags', 'lang', 'links'];
/** Cambia, añade (en su sitio) o quita (undefined) campos de un bloque. */
function edit(block: string, fields: Item): string {
  let lines = block.split('\n');
  for (const [k, v] of Object.entries(fields)) {
    const at = lines.findIndex((l) => l.startsWith(`  ${k}:`));
    if (v === undefined) { if (at >= 0) lines = lines.filter((_, i) => i !== at); continue; }
    if (at >= 0) { lines[at] = `  ${k}: ${quote(v)}${/\s+#.*$/.exec(lines[at])?.[0] ?? ''}`; continue; }
    const after = lines.findLastIndex((l) => { const f = /^(?:- | {2})(\w+):/.exec(l)?.[1]; return f !== undefined && ORDER.indexOf(f) < ORDER.indexOf(k); });
    lines.splice(after + 1, 0, `  ${k}: ${quote(v)}`);
  }
  return lines.join('\n');
}
/** Sube un bloque por encima de todo lo que sea anterior a esa fecha. */
function lift(id: string, date: string) {
  const i = blocks.findIndex((b) => idOf(b) === id), recent = Date.now() - Date.parse(date) < 60 * 864e5;
  let to = i;
  while (to > 0) {
    const w = /^ {2}when: (\S+)/m.exec(blocks[to - 1])?.[1] ?? '';
    if (w.length > 4 ? w > date : w > date.slice(0, 4) || (w === date.slice(0, 4) && !recent)) break;      // «2026» a secas: solo si la versión es reciente
    to--;
  }
  blocks.splice(to, 0, blocks.splice(i, 1)[0]);
  return to < i;
}

// ── lo que viene de fuera se enseña siempre como código: ni enlaces ni menciones ──
const code = (s: string) => `\`${s.replace(/[`\r\n]/g, ' ')}\``;
const fence = (s: string) => `\`\`\`yaml\n${s.replaceAll('```', "'''")}\n\`\`\``;
const short = (s: string) => (s.length > 90 ? `${s.slice(0, 88).trim()}…` : s);
const tidy = (s: string) => cleanText(s).replace(/[\u0000-\u001f]/g, ' ');

const initials = (given: string) => given.trim().split(/\s+/).map((w) => w.split('-').map((x) => `${x[0]?.toUpperCase() ?? ''}.`).join('-')).join(' ');
const person = (a: Item) => (a.family ? `${tidy(a.family)}${a.given ? `, ${initials(tidy(a.given))}` : ''}` : tidy(a.name ?? ''));
const positive = (v?: string) => (v && /^[1-9]\d*/.test(v) ? (/^\d+$/.test(v) ? Number(v) : tidy(v)) : undefined);       // Crossref pone «-1» cuando aún no hay volumen
const pages = (v?: string) => (v ? tidy(v).replace(/\s*-\s*/g, '–') : undefined);
const dateOf = (m: Item, full: boolean) => { const p: number[] = m.issued?.['date-parts']?.[0] ?? []; return full ? p.map((n, i) => String(n).padStart(i ? 2 : 4, '0')).join('-') : p[0]; };
/** Los campos de un artículo, tal como los registra Crossref. */
const fromCrossref = (m: Item): Item => {
  const volume = positive(m.volume);
  return { when: dateOf(m, false), venue: tidy(m['container-title']?.[0] ?? ''), volume, issue: positive(m.issue), pages: pages(m.page ?? m['article-number']), status: volume ? undefined : 'Advance online publication', doi: String(m.DOI).toLowerCase() };
};

// ── 1. preprints: versión nueva, o ya publicados ───────────────────────────────
console.log('preprints de PsyArXiv…');
for (const p of pubs.filter((x) => x.psyarxiv)) {
  const [base, mine] = p.psyarxiv.split('_v');
  const r = await get(`https://api.osf.io/v2/preprints/${base}/`);
  if (r === DOWN) { down.add('PsyArXiv'); continue; }
  const d = r?.data, a = d?.attributes;
  if (!a || a.date_withdrawn) { todo.push(`### Un preprint ya no está en PsyArXiv\n\n${code(short(p.title))} (${code(p.psyarxiv)}) aparece como retirado o borrado. Compruébalo.`); continue; }
  const now = /^([a-z0-9]{5,})_v(\d+)$/.exec(d.id ?? ''), date = String(a.date_published).slice(0, 10);
  if (now && now[1] === base && +now[2] > +(mine ?? 1) && a.public !== false && /^\d{4}-\d\d-\d\d$/.test(date)) {
    const doi = `10.31234/osf.io/${d.id}`, isPreprint = p.type === 'preprint' && cleanDoi(p.doi).startsWith('10.31234/');
    const ready = isPreprint ? await get(`https://doi.org/api/handles/${doi}`) : true;                        // el DOI tarda un día en activarse
    if (ready && ready !== DOWN) {
      const i = blocks.findIndex((b) => idOf(b) === p.id);
      blocks[i] = edit(blocks[i], isPreprint ? { when: date, doi, psyarxiv: d.id } : { psyarxiv: d.id });
      const up = isPreprint && lift(p.id, date);
      done.push(`${code(short(p.title))} pasa a la **versión ${now[2]}** de PsyArXiv${isPreprint ? `, del ${date}` : ''}${up ? ', y sube en la lista' : ''}.`);
      if (isPreprint && titleKey(tidy(a.title)) !== titleKey(p.title)) todo.push(`### La versión ${now[2]} tiene otro título\n\nEn ${code('data/publications.yml')}, entrada ${code(p.id)}:\n\n${fence(`  title: ${JSON.stringify(tidy(a.title))}`)}`);
      let old = ''; try { old = load<Item>('abstracts')[p.id] ?? ''; } catch { /* sin resumen */ }
      if (isPreprint && a.description && titleKey(a.description) !== titleKey(old)) todo.push(`### El resumen puede haber cambiado en la versión ${now[2]}\n\nSi es así, en ${code('data/abstracts.yml')}:\n\n${fence(`${p.id}: >-\n  ${String(a.description).replace(/\s+/g, ' ').trim()}`)}`);
    }
  }
  if (p.type === 'preprint' && a.doi && !cleanDoi(a.doi).startsWith('10.31234/')) await published(p, cleanDoi(a.doi));
}
async function published(p: Item, doi: string) {
  if (told.has(doi)) return; told.add(doi);
  const m = await crossref(doi);
  if (m === DOWN) { down.add('Crossref'); return; }
  if (!m) return;                                                                                           // aún sin registrar: la semana que viene
  todo.push(`### ${code(short(p.title))} ya está publicado\n\nEnhorabuena. En ${code('data/publications.yml')}, cambia su bloque por este y ponlo arriba:\n\n` +
    fence(edit(blockOf(p.id), { type: 'article', title: tidy(m.title?.[0] ?? p.title), ...fromCrossref(m) })));
}

// ── 2. artículos a los que les faltaba el volumen ──────────────────────────────
console.log('artículos sin volumen…');
for (const p of pubs.filter((x) => x.type === 'article' && x.doi && x.status)) {
  const m = await crossref(p.doi);
  if (m === DOWN) { down.add('Crossref'); continue; }
  if (!m || !positive(m.volume)) continue;
  const { when, volume, issue, pages } = fromCrossref(m);
  todo.push(`### ${code(short(p.title))} ya tiene volumen\n\nEn ${code('data/publications.yml')}, cambia su bloque por este:\n\n${fence(edit(blockOf(p.id), { when, volume, issue, pages: pages ?? p.pages, status: undefined }))}`);
}

// ── 3. trabajos que no están en la web ─────────────────────────────────────────
console.log('trabajos nuevos…');
type Found = { title: string; doi: string; paper: boolean; from: Set<string> };
const found = new Map<string, Found>();
const WORKS = /^(journal-article|article|review|editorial|letter|erratum|posted-content|preprint|book|monograph|edited-book|book-chapter|proceedings-article|conference-paper|dissertation|dissertation-thesis)$/;
function add(title: string, doi: string, type: string, from: string) {
  const d = noVersion(cleanDoi(doi)), kind = type.toLowerCase().replaceAll('_', '-');
  if (!title || !WORKS.test(kind) || /zenodo|cran\.package|\.supp$/.test(d)) return;
  const k = titleKey(tidy(title)), paper = !/posted-content|preprint/.test(kind);
  const same = [...found.values()].find((f) => (d && f.doi === d)) ?? found.get(k);
  if (same) { same.from.add(from); if (paper && !same.paper) { same.paper = true; same.doi = d || same.doi; } return; }
  found.set(k, { title: tidy(title), doi: d, paper, from: new Set([from]) });
}
const c = await get(`https://api.crossref.org/works?filter=orcid:${ORCID}&rows=200&select=DOI,title,type`);
if (!c || c === DOWN) down.add('Crossref'); else for (const w of c.message.items) add(w.title?.[0], w.DOI, w.type, 'Crossref');
const o = await openalex(`works?filter=author.orcid:${ORCID}&select=doi,title,type&per-page=200`);
if (!o || o === DOWN) down.add('OpenAlex'); else for (const w of o.results) add(w.title, w.doi, w.type, 'OpenAlex');
const i = await get(`https://pub.orcid.org/v3.0/${ORCID}/works`);
if (!i || i === DOWN) down.add('ORCID');
else for (const g of i.group) { const s = g['work-summary'][0]; add(s.title?.title?.value, (s['external-ids']?.['external-id'] ?? []).find((e: Item) => e['external-id-type'] === 'doi')?.['external-id-value'], s.type, 'ORCID'); }
const u = await get(`https://api.osf.io/v2/users/${robot.osf}/preprints/?page%5Bsize%5D=100`);
if (!u || u === DOWN) down.add('PsyArXiv'); else for (const w of u.data) add(w.attributes.title, `10.31234/osf.io/${w.id}`, 'preprint', 'PsyArXiv');

const known = new Set(pubs.flatMap((p) => [p.doi && noVersion(cleanDoi(p.doi)), p.psyarxiv && `10.31234/osf.io/${p.psyarxiv.split('_v')[0]}`]).filter(Boolean));
const byTitle = new Map(pubs.map((p) => [titleKey(p.title), p]));
const topics = Object.keys(load<Item>('tags')).join(', ');
const talks = new Set(load('talks').flatMap((t) => (t.works ?? []).map((w: Item) => titleKey(w.title))));
const DULL = new Set('a an the of in and for on to with how many do does is are from la el los las de un una en y del'.split(' '));
for (const w of found.values()) {
  if ((w.doi && (known.has(w.doi) || ignored.has(w.doi))) || told.has(w.doi)) continue;
  const same = byTitle.get(titleKey(w.title));
  if (same) { if (same.type === 'preprint' && w.paper && w.doi) await published(same, w.doi); continue; }
  const m = w.doi ? await crossref(w.doi) : null;
  const pre = /^10\.31234\/osf\.io\/(\w+)$/.exec(w.doi)?.[1], latest = pre ? await get(`https://api.osf.io/v2/preprints/${pre}/`) : null;
  const v = latest && latest !== DOWN ? latest.data : null, meta: Item = m && m !== DOWN ? m : {};
  // el DOI sin versión a veces no está en Crossref: los autores salen entonces de la versión
  const full = meta.author ? meta : v ? await crossref(`10.31234/osf.io/${v.id}`) : meta;
  const authors = (full && full !== DOWN ? (full as Item).author ?? [] : []).map(person).map((n: string) => (titleKey(n).startsWith(titleKey(ME.split(',')[0])) ? ME : n)).join('; ');
  const id = w.title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 2 && !DULL.has(x)).slice(0, 3).join('-');
  const fields: Item = { id, type: v ? 'preprint' : 'article', title: tidy(v?.attributes.title ?? w.title), authors: authors || `${ME}; …`,
    ...(v ? { when: String(v.attributes.date_published).slice(0, 10), venue: 'PsyArXiv', doi: `10.31234/osf.io/${v.id}`, psyarxiv: v.id }
      : meta.DOI ? fromCrossref(meta) : { when: '…', venue: '…', doi: w.doi || undefined }) };
  const yaml = ORDER.filter((k) => fields[k] !== undefined && fields[k] !== '').map((k, n) => `${n ? '  ' : '- '}${k}: ${k === 'title' ? JSON.stringify(fields[k]) : quote(fields[k])}`).join('\n') + `\n  tags: []      # elige: ${topics}`;
  const abstract = String(v?.attributes.description ?? cleanText(meta.abstract) ?? '').replace(/\s+/g, ' ').trim().replace(/^abstract:?\s*/i, '');
  todo.push(`### Trabajo nuevo: ${code(short(w.title))}\n\nLo he visto en ${[...w.from].join(', ')}.${talks.has(titleKey(w.title)) ? ' Se titula igual que una de tus charlas: puede ser el resumen del congreso.' : ''}` +
    ` Si va en la web, revisa los datos y pega esto arriba en ${code('data/publications.yml')}:\n\n${fence(yaml)}` +
    (abstract ? `\n\nY el resumen, en ${code('data/abstracts.yml')}:\n\n${fence(`${id}: >-\n  ${abstract}`)}` : '') +
    (w.doi ? `\n\nSi no va, añade su DOI a ${code('data/robot.yml')}, en ${code('ignore')}, y no volveré a avisarte: ${code(w.doi)}` : ''));
}

// ── resultado ──────────────────────────────────────────────────────────────────
const report = [
  todo.length ? `${todo.length === 1 ? 'Hay **una cosa** que necesita' : `Hay **${todo.length} cosas** que necesitan`} tu visto bueno.\n\n${todo.join('\n\n')}` : '',
  done.length ? `### Ya está hecho\n\n${done.map((d) => `- ${d}`).join('\n')}` : '',
].filter(Boolean).join('\n\n');
if (!LOOK) {
  Deno.mkdirSync('data/_build', { recursive: true });
  if (done.length) Deno.writeTextFileSync(FILE, (head + blocks.join('\n\n') + '\n').replaceAll('\n', EOL));
  // informe vacío = todo al día (el aviso abierto se cierra); sin informe = no se ha podido mirar todo (se queda como estaba)
  if (report || !down.size) Deno.writeTextFileSync(REPORT, report ? `${report}\n` : '');
  else try { Deno.removeSync(REPORT); } catch { /* no había */ }
}
console.log(report ? `\n${report}\n` : '\ntodo al día: no hay trabajos, versiones ni volúmenes nuevos');
if (down.size) console.log(`  ⚠ sin respuesta de ${[...down].join(', ')}: se volverá a mirar la próxima vez`);
