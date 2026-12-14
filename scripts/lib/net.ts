/**
 * lib/net.ts · consultas a servicios públicos (PsyArXiv, Crossref, OpenAlex, ORCID, CRAN…).
 * Lo comparten update-stats.ts, sync-works.ts y check-links.ts. Ninguno necesita contraseña.
 */
// deno-lint-ignore-file no-explicit-any
import type { Item } from './data.ts';

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
export const DOWN = Symbol('sin respuesta');
const strikes = new Map<string, number>();

/** Devuelve el JSON, null si no existe (404) o DOWN si el servicio no responde tras varios intentos. */
export async function get(url: string): Promise<any> {
  const host = new URL(url).host;
  if ((strikes.get(host) ?? 0) >= 2) return DOWN;                                // ya ha fallado dos veces: no se espera más
  for (let i = 0; i < 5; i++) {
    try {
      const r = await fetch(url, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(30000) });
      if (r.ok) { const json = await r.json(); strikes.delete(host); return json; }
      await r.body?.cancel();
      if (r.status === 404) return null;
      if (r.status !== 429 && r.status < 500) break;
    } catch { /* sin conexión o tarda demasiado */ }
    await wait(3000 * (i + 1));
  }
  strikes.set(host, (strikes.get(host) ?? 0) + 1);
  return DOWN;
}
export const openalex = (path: string) => {
  const key = Deno.env.get('OPENALEX_KEY');             // opcional: clave gratuita, para GitHub Actions
  return get(`https://api.openalex.org/${path}${key ? `&api_key=${key}` : ''}`);
};
export const crossref = async (doi: string): Promise<Item | null | typeof DOWN> => {
  const r = await get(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
  return r === DOWN ? DOWN : r?.message ?? null;
};

export const cleanDoi = (d?: string | null) => (d ? d.toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, '').trim() : '');
export const noVersion = (d: string) => d.replace(/(osf\.io\/\w+?)_v\d+$/, '$1');
export const cleanText = (s?: string | null) => (s ?? '').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#0?39;/g, '’').replace(/\s+/g, ' ').trim().replace(/\.$/, '');
export const titleKey = (s: string) => s.normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '').toLowerCase();
