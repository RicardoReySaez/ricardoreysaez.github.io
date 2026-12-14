/**
 * lib/worlds.ts · El globo y el cuaderno de bitácora de About (_templates/worlds.ejs y assets/js/worlds.html).
 * Todo sale de lo que ya hay en data/: los congresos (talks.yml) y las estancias, la docencia y los cursos (cv.yml).
 * Los textos en dos idiomas van por parejas: campo y campo_es.
 */
import { shortAuthors } from './cv.ts';
import { type Item, load, period } from './data.ts';

/** De mayor a menor: en una ciudad con varias cosas, la estrella lleva el color de la primera que haya. */
const KINDS = ['visit', 'talk', 'teaching', 'training'];

/** 2026-09-09 + 2026-09-11 → «9–11 Sep 2026» («9–11 sept 2026» en castellano). Sin día, como en el CV. */
function dates(when: unknown, until: unknown, lang: string): string {
  const a = String(when).split('-'), b = String(until ?? when).split('-');
  if (a.length < 3) return period(when, until, lang);
  const month = (p: string[]) => period(`${p[0]}-${p[1]}`, `${p[0]}-${p[1]}`, lang).split('–')[0];
  if (a[1] !== b[1]) return `${+a[2]} ${month(a)} – ${+b[2]} ${month(b)} ${b[0]}`;
  return `${a[2] === b[2] ? +a[2] : `${+a[2]}–${+b[2]}`} ${month(a)} ${a[0]}`;
}

// deno-lint-ignore no-explicit-any
export function buildWorlds(): any {
  const cv = load<Record<string, Item[]>>('cv'), talks = load('talks'), places = load<Record<string, Item>>('places'), me = load<Item>('profile').cite_as;
  const prized = new Set((cv.awards ?? []).map((a) => a.talk).filter(Boolean));
  const pair = (o: Item, k: string, as = k) => ({ [as]: o[k], [`${as}_es`]: o[`${k}_es`] ?? o[k] });
  const list = (kind: string, items: Item[], full: (it: Item) => Item, works: (it: Item) => Item[]) => items.map((it) => ({
    kind, place: it.place, online: !!it.online, when: String(it.when), year: String(it.when).slice(0, 4), logo: it.logo ?? null, url: it.url ?? it.lab_url ?? null,
    ...pair(it, 'short', 'name'), ...full(it), date: dates(it.when, it.until, 'en'), date_es: dates(it.when, it.until, 'es'), works: works(it),
  }));

  const events = [
    ...list('talk', talks, (c) => pair(c, 'name', 'full'), (c) => c.works.map((w: Item) =>
      ({ type: w.type, title: w.title, symposium: w.symposium ?? null, award: prized.has(w.title), ...shortAuthors(w.authors, me) }))),
    ...list('visit', cv.visits ?? [], (v) => pair(v, 'institution', 'full'), (v) => [{ type: 'visit', ...pair(v, 'title'), lab: v.lab ?? null, supervisor: v.supervisor ?? null }]),
    ...list('teaching', cv.teaching ?? [], (c) => pair(c, 'organizer', 'full'), (c) => [{ type: 'teaching', ...pair(c, 'title'), ...pair(c, 'program') }]),
    ...list('training', cv.training ?? [], (c) => pair(c, 'institution', 'full'), (c) =>
      [{ type: 'training', ...pair(c, 'title'), hours: c.hours ?? null, courses: c.courses?.length ?? 0 }]),
  ];
  // lo más nuevo, arriba; lo que solo tiene año va al final de su año
  const key = (e: Item) => (e.when.length > 4 ? e.when : `${e.when}-00`);
  events.sort((a, b) => key(b).localeCompare(key(a)));

  const homeId = Object.keys(places).find((id) => places[id].home);
  const cities = [...new Set(events.map((e) => e.place))].map((id) => {
    const p = places[id], here = events.filter((e) => e.place === id);
    return {
      id, ...pair(p, 'name'), ...pair(p, 'country'), lon: p.lon, lat: p.lat, home: id === homeId, events: here.length,
      works: here.reduce((n, e) => n + e.works.length, 0), online: here.every((e) => e.online),
      kind: KINDS.find((k) => here.some((e) => e.kind === k && (!e.online || here.every((x) => x.online)))),
    };
  });
  const away = cities.filter((c) => !c.home && !c.online);
  return {
    events, cities,
    stats: { cities: away.length, countries: new Set(away.map((c) => c.country)).size },
  };
}
