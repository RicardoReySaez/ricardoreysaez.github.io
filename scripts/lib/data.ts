/**
 * lib/data.ts · lee data/*.yml y da formato a autores, fechas y citas.
 * Lo comparten check-data.ts (comprobación en cada render) y compare-cv.ts (comparación con el CV antiguo).
 */
import { parse } from 'stdlib/yaml';

// deno-lint-ignore no-explicit-any
export type Item = Record<string, any>;

/** Lee un YAML dejando las fechas como texto (2026-09-09), igual que Quarto. */
export function load<T = Item[]>(name: string, dir = 'data'): T {
  const file = `${dir}/${name}.yml`;
  const text = Deno.readTextFileSync(file);
  try {
    return parse(text, { schema: 'core' } as never) as T;
  } catch (e) {
    const msg = (e as Error).message, at = / at line (\d+), column (\d+)/.exec(msg);
    const line = at ? text.split(/\r?\n/)[+at[1] - 1]?.trim() : '';
    throw new Error(`${file}${at ? `, línea ${at[1]}` : ''}: no se puede leer.` + (line ? `\n      ${line}` : '') +
      '\n      Suele ser un texto con «:» sin comillas, unas comillas sin cerrar o una línea mal sangrada (mira también la línea anterior).' +
      `\n      (${msg.split(' at line')[0].split('\n')[0]})`);
  }
}

export const splitAuthors = (s: string) => String(s).split(/\s*;\s*/).filter(Boolean);

/** Autores como en APA 7: «A, B, & C»; con más de 20, los 19 primeros, puntos suspensivos y el último. */
export function apaAuthors(s: string): string {
  const a = splitAuthors(s);
  if (a.length > 20) return `${a.slice(0, 19).join(', ')}, … ${a.at(-1)}`;
  return a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')}, & ${a.at(-1)}`;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const yearOf = (w: unknown) => String(w).slice(0, 4);

/** 2026 → «2026» · 2026-11-18 → «2026, November 18». */
export function apaDate(w: unknown): string {
  const [y, m, d] = String(w).split('-');
  return m ? `${y}, ${MONTHS[+m - 1]}${d ? ` ${+d}` : ''}` : y;
}

const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];
const shortMonth = (m: number, lang: string) => (lang === 'es' ? MESES[m - 1] : MONTHS[m - 1].slice(0, 3));
/** 2026-09-09 → «Sep 2026» («sept 2026» en castellano); si no hay mes, el año. */
export function monthOf(w: unknown, lang = 'en'): string {
  const [y, m] = String(w).split('-');
  return m ? `${shortMonth(+m, lang)} ${y}` : y;
}

/** 2023 + 2024 → «2023–2024» · 2026-03 + 2026-05 → «Mar–May 2026» · con present, «2024–present» o «jun 2025–actualidad». */
export function period(when: unknown, until?: unknown, lang = 'en'): string {
  const a = String(when).split('-');
  if (until === undefined) return a[0];
  if (until === 'present') return `${monthOf(when, lang)}–${lang === 'es' ? 'actualidad' : 'present'}`;
  const b = String(until).split('-');
  const mon = (p: string[]) => shortMonth(+p[1], lang);
  if (a.length === 2 && b.length === 2) return a[0] === b[0] ? `${mon(a)}–${mon(b)} ${a[0]}` : `${mon(a)} ${a[0]}–${mon(b)} ${b[0]}`;
  return a[0] === b[0] ? a[0] : `${a[0]}–${b[0]}`;
}

/** Cierra un título con punto, salvo si ya acaba en signo; el punto va dentro de las comillas. */
export const stop = (t: string) => (/[.?!]$/.test(t) ? t : t.endsWith('”') ? `${t.slice(0, -1)}.”` : `${t}.`);

export const psyarxivUrl = (id: string) => `https://www.psyarxiv.org/preprint/${id.replace('_', '/')}`;
export const doiUrl = (doi: string) => `https://doi.org/${doi}`;

/** Cita en APA 7, sin el enlace final. Con html = true, la revista o el libro van en cursiva. */
export function apaCitation(p: Item, html = false): string {
  const i = (s: string) => (html ? `<i>${s}</i>` : s);
  const head = `${apaAuthors(p.authors)} (${apaDate(p.when)}). `;
  if (p.type === 'book') return `${head}${i(p.title)}. ${p.venue}.`;
  const venue = p.volume ? `${i(`${p.venue}, ${p.volume}`)}${p.issue ? `(${p.issue})` : ''}` : i(p.venue);
  return `${head}${stop(p.title)} ${venue}${p.pages ? `, ${p.pages}` : ''}.${p.status ? ` ${p.status}.` : ''}`;
}

const ascii = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^A-Za-z0-9 ]/g, '');
const DULL = new Set('a an the un una el la los las on of in and for how many do does what when from replica'.split(' '));

/** Entrada de BibTeX. La clave es apellido + año + primera palabra con contenido del título. */
export function bibtex(p: Item): string {
  const authors = splitAuthors(p.authors), year = yearOf(p.when);
  const word = ascii(p.title).toLowerCase().split(/\s+/).find((w) => w && !DULL.has(w)) ?? '';
  const key = ascii(authors[0].split(',')[0]).replace(/ /g, '').toLowerCase() + year + word;
  const f: [string, unknown][] = [['title', p.title], ['author', authors.join(' and ')], ['year', year]];
  if (p.type === 'book') f.push(['publisher', p.venue], ['url', p.links?.web]);
  else if (p.type === 'preprint') f.push(['publisher', p.venue], ['doi', p.doi], ['url', p.doi && doiUrl(p.doi)]);
  else f.push(['journal', p.venue], ['volume', p.volume], ['number', p.issue], ['pages', p.pages && String(p.pages).replace('Article ', '').replace('–', '--')], ['note', p.status], ['doi', p.doi]);
  const rows = f.filter(([, v]) => v !== undefined && v !== '').map(([k, v]) => `  ${k.padEnd(9)} = {${v}}`);
  return `@${p.type === 'preprint' ? 'misc' : p.type}{${key},\n${rows.join(',\n')}\n}`;
}
