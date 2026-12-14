/**
 * lib/cv.ts · junta en un solo objeto todo lo que necesita el CV: la página (_templates/cv.ejs) y el PDF (_templates/cv.typ).
 * Los textos en dos idiomas van por parejas: campo y campo_es.
 */
import { type Item, load, monthOf, period, splitAuthors, yearOf } from './data.ts';

/** Secciones del CV. El orden, y cuáles salen, se elige en data/cv.yml (sections). */
export const SECTIONS: Record<string, { title: string; title_es: string; nav?: string; nav_es?: string }> = {
  education: { title: 'Education', title_es: 'Formación' },
  positions: { title: 'Research positions', title_es: 'Contratos de investigación', nav_es: 'Contratos' },
  visits: { title: 'International research visits', title_es: 'Estancias internacionales', nav: 'Research visits', nav_es: 'Estancias' },
  awards: { title: 'Awards and grants', title_es: 'Premios y ayudas' },
  publications: { title: 'Publications', title_es: 'Publicaciones' },
  books: { title: 'Textbook', title_es: 'Manual' },
  software: { title: 'Software', title_es: 'Software' },
  talks: { title: 'Conference presentations', title_es: 'Congresos', nav: 'Conferences' },
  teaching: { title: 'Teaching', title_es: 'Docencia' },
  training: { title: 'Additional training', title_es: 'Cursos recibidos', nav: 'Training', nav_es: 'Cursos' },
};

/** Las listas que hay en data/cv.yml; las demás secciones salen de otros ficheros. */
export const CV_LISTS = ['education', 'positions', 'visits', 'awards', 'teaching', 'training'];

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const pct = (x: number) => Math.round(x * 100) / 100;

/** Con más de 12 autores: los tres primeros (o hasta llegar a ti) y el último. */
export function shortAuthors(all: string, me: string) {
  const list = splitAuthors(all), mark = (name: string) => ({ name, me: name === me });
  if (list.length <= 12) return { authors: list.map(mark), hidden: 0, total: list.length };
  const first = list.slice(0, Math.max(3, list.indexOf(me) + 1));
  return { authors: [...first, list.at(-1)!].map(mark), hidden: list.length - first.length - 1, total: list.length };
}

/**
 * Cronograma. Cada fecha se dibuja con la precisión que tiene: el día si se sabe; si solo hay año, una barra empieza
 * o acaba a mitad de ese año y los hitos se reparten por su columna. Las posiciones son porcentajes del ancho.
 */
function timeline(cv: Record<string, Item[]>, talks: Item[], sections: string[], now: Date) {
  const today = now.getFullYear() + (now.getMonth() + now.getDate() / 31) / 12;
  const at = (w: unknown, end = false) => {
    const [y, m, d] = String(w).split('-').map(Number);
    return m ? y + (m - 1 + (d ? d / 31 : end ? 1 : 0)) / 12 : y + .5;
  };
  const starts = [...cv.education, ...cv.positions, ...cv.visits, ...cv.teaching, ...cv.awards, ...talks].map((x) => +yearOf(x.when));
  const from = Math.min(...starts), ends = cv.education.concat(cv.positions).map((x) => +yearOf(x.expected ?? 0));
  const to = Math.max(Math.floor(today) + 2, Math.max(...ends) + 1);            // hasta el año que viene o el de la última fecha prevista
  const x = (v: number) => pct((v - from) / (to - from) * 100);

  const when = (it: Item) => ({ when: [it.date, it.ends].filter(Boolean).join(' · '), when_es: [it.date_es, it.ends_es].filter(Boolean).join(' · ') });
  const bar = (it: Item) => {
    const open = it.until === 'present', a = at(it.when), b = open ? today : at(it.until, true);
    const plan = open && it.expected ? { x: x(today), w: pct(x(at(it.expected)) - x(today)) } : null;      // lo que queda hasta la fecha prevista
    return { href: it.id, x: x(a), w: pct(x(b) - x(a)), open, plan, label: it.short ?? it.title, label_es: it.short_es ?? it.short ?? it.title_es ?? it.title, ...when(it) };
  };
  /** Los hitos de una fila. Los que solo tienen año se reparten por la columna; los que coinciden se separan un poco. */
  const dots = (items: Item[], label: (it: Item) => Record<string, string>) => {
    const list = [...items].reverse(), out: Item[] = [];
    for (const it of list) {
      const year = yearOf(it.when), same = list.filter((o) => yearOf(o.when) === year);
      const v = String(it.when).length > 4 ? at(it.when) : +year + (same.indexOf(it) + 1) / (same.length + 1);
      out.push({ href: it.id, x: Math.max(x(v), out.length ? pct(out.at(-1)!.x + .9) : 0), ...label(it), ...when(it) });
    }
    return out;
  };
  const lasting = (it: Item) => it.until !== undefined;
  const named = (it: Item) => ({ label: it.short ?? it.title, label_es: it.short_es ?? it.short ?? it.title_es ?? it.title });
  const talk = (it: Item) => ({
    label: `${it.short} · ${plural(it.works.length, 'presentation', 'presentations')}`,
    label_es: `${it.short_es ?? it.short} · ${plural(it.works.length, 'presentación', 'presentaciones')}`,
  });
  /** Los contratos con el mismo puesto comparten fila: «Research assistant · UCM/UAM». Cada barra conserva su nombre. */
  const jobs = (list: Item[]) => {
    const split = (s: string) => s.split(' · '), groups = new Map<string, Item[]>();
    for (const it of list) { const [job] = split(it.short); groups.set(job, [...(groups.get(job) ?? []), it]); }
    const title = (all: string[]) => `${split(all[0])[0]} · ${[...new Set(all.map((s) => split(s).slice(1).join(' · ')))].join('/')}`;
    return [...groups.values()].map((g) => ({
      kind: 'positions', bars: g.map(bar), dots: [],
      ...(g.length > 1 && { label: title(g.map((i) => i.short)), label_es: title(g.map((i) => i.short_es ?? i.short)) }),
    }));
  };
  const rows: Item[] = [
    ...[...cv.education].reverse().map((it) => ({ kind: 'education', bars: [bar(it)], dots: [] })),
    ...jobs([...cv.positions].reverse()),
    ...cv.visits.map((it) => ({ kind: 'visits', bars: [bar(it)], dots: [] })),
    ...cv.teaching.filter(lasting).map((it) => ({ kind: 'teaching', bars: [bar(it)], dots: [] })),
    { kind: 'teaching', label: 'Courses and seminars taught', label_es: 'Cursos y seminarios impartidos', bars: [], dots: dots(cv.teaching.filter((i) => !lasting(i)), named) },
    { kind: 'talks', label: 'Conferences', label_es: 'Congresos', bars: [], dots: dots(talks, talk) },
    { kind: 'awards', label: 'Awards and grants', label_es: 'Premios y ayudas', bars: [], dots: dots(cv.awards, named) },
  ];
  return {
    years: Array.from({ length: to - from }, (_, i) => from + i), today: x(today),
    rows: rows.filter((r) => sections.includes(r.kind) && r.bars.length + r.dots.length)
      .map((r) => ({ ...r, label: r.label ?? r.bars[0].label, label_es: r.label_es ?? r.bars[0].label_es })),
  };
}

// deno-lint-ignore no-explicit-any
export function buildCv(publications: Item[], packages: Item[], now = new Date()): any {
  const raw = load<Record<string, Item[]>>('cv'), talks = load('talks'), places = load<Record<string, Item>>('places'), profile = load<Item>('profile');
  const me = profile.cite_as, sections = raw.sections as unknown as string[];
  const ends: Record<string, [string, string]> = { education: ['Expected defense: ', 'Defensa prevista: '], positions: ['until ', 'hasta '] };
  const dated = (k: string, it: Item) => ({
    ...it, date: period(it.when, it.until), date_es: period(it.when, it.until, 'es'),
    ...(it.expected && { ends: ends[k][0] + monthOf(it.expected), ends_es: ends[k][1] + monthOf(it.expected, 'es') }),
  });
  // el id numera desde lo más antiguo, para que no cambie al añadir cosas nuevas arriba
  const cv = Object.fromEntries(CV_LISTS.map((k) =>
    [k, (raw[k] ?? []).map((it, i, all) => dated(k, { ...it, id: `${k}-${all.length - i}` }))]));
  cv.training = cv.training.map((it) => ({ ...it, courses: (it.courses ?? []).map((c: Item) => ({ ...c, short: c.title.replace(/^[^:]+: /, '') })) }));

  const paper = (p: Item) => ({
    id: p.id, n: p.n, type: p.type, lang: p.lang ?? null, title: p.title, year: p.year, url: p.url, link: p.url?.replace(/^https?:\/\/(www\.)?/, ''), status: p.status ?? null,
    // «Psychological Methods, 31» en cursiva y «(6), 1724–1755» en redonda, como en APA
    venue: p.volume && String(p.volume) !== String(p.year) ? `${p.venue}, ${p.volume}` : p.venue,
    tail: `${p.volume && p.issue ? (String(p.volume) === String(p.year) ? `, ${p.volume}(${p.issue})` : `(${p.issue})`) : ''}${p.pages ? `, ${p.pages}` : ''}`,
    ...shortAuthors(p.authors.map((a: Item) => a.name).join('; '), me),
  });
  const meetings = talks.map((c) => {
    const p = places[c.place], where = (es: boolean) => (c.online ? 'Online' : `${(es && p.name_es) || p.name}, ${(es && p.country_es) || p.country}`);
    return {
      id: c.id, name: c.name, name_es: c.name_es ?? c.name, url: c.url ?? null, where: where(false), where_es: where(true),
      date: monthOf(c.when), date_es: monthOf(c.when, 'es'), works: c.works.map((w: Item) => ({ type: w.type, title: w.title, symposium: w.symposium ?? null, ...shortAuthors(w.authors, me) })),
    };
  });
  const papers = publications.filter((p) => p.type !== 'book').map(paper), works = meetings.reduce((n, c) => n + c.works.length, 0);
  return {
    profile, ...cv, publications: papers, books: publications.filter((p) => p.type === 'book').map(paper), software: packages, talks: meetings,
    sections: sections.map((id) => ({ id, nav: SECTIONS[id].title, nav_es: SECTIONS[id].title_es, ...SECTIONS[id] })),
    counts: { publications: papers.length, talks: works, meetings: meetings.length, software: packages.length, awards: cv.awards.length },
    timeline: timeline(cv, talks, sections, now),
  };
}
