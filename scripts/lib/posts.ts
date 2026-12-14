/**
 * lib/posts.ts · lo que post-render.ts hace con los posts del blog:
 *
 *  · Fórmulas: las pinta KaTeX aquí, al construir la web. El navegador solo recibe el resultado (y MathML para los lectores de pantalla).
 *  · Figuras: mete dentro de la página los SVG que dibuja R, para que usen la letra de la web y cambien de color con el tema.
 *  · Colores: los que se escriben en las fórmulas, en el texto y en R pasan a ser los del tema (variables de assets/css/blog.css).
 *  · Tiempo de lectura.
 */
import katex from '../vendor/katex.mjs';

// Color que se escribe en el post (o en scripts/plots.R) → variable del tema. Los cinco primeros son los papeles de las ecuaciones.
const COLORS: Record<string, string> = {
  '#0197fd': '--p1', 'darkorange': '--p2', '#7e57c2': '--p3', 'seagreen': '--p4', '#9a2515': '--p5',
  '#1e5bb8': '--p1', '#a85b00': '--p2', '#7347b8': '--p3', '#12805c': '--p4', '#a8201a': '--p5',
  '#84a9e4': '--r1', '#5c8fdc': '--r2', '#2f6bc8': '--r3', '#1b4c9a': '--r4', '#14306b': '--r5',
  '#14213d': '--ink', '#4b5873': '--ink-soft', '#ddd3c0': '--line', '#d9a21b': '--seal-crown',
};
const themed = (css: string) => css.replace(/\b(color|fill|stroke)\s*:\s*(#[0-9a-f]{6}|[a-z]+)\b/gi, (m, k, c) => (COLORS[c.toLowerCase()] ? `${k}:var(${COLORS[c.toLowerCase()]})` : m));
const unescape = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Pinta las fórmulas de la página y cambia el KaTeX que pide Quarto por nuestra hoja de estilos. */
export function renderMath(html: string, root: string, page: string): string {
  html = html.replace(/<script\b[^>]*src="[^"]*katex[^"]*"[^>]*><\/script>\s*/g, '')
    .replace(/<script>document\.addEventListener\("DOMContentLoaded", function \(\) \{\s*var mathElements[\s\S]*?<\/script>\s*/g, '')
    .replace(/<link\b[^>]*href="[^"]*katex[^"]*"[^>]*>\s*/g, '');
  let n = 0;
  html = html.replace(/<span class="math (inline|display)">([\s\S]*?)<\/span>/g, (_, mode, body) => {
    const tex = unescape(body).replace(/^\\[([]|\\[)\]]$/g, '').trim();
    n++;
    try {
      return `<span class="math ${mode}">${themed(katex.renderToString(tex, { displayMode: mode === 'display', throwOnError: true, strict: false }))}</span>`;
    } catch (e) {
      console.warn(`post-render: ATENCIÓN, hay una fórmula mal escrita en ${page}:\n             ${tex.replace(/\s+/g, ' ')}\n             ${(e as Error).message}`);
      return `<code>${escape(tex)}</code>`;
    }
  });
  return n ? html.replace('</head>', `<link rel="stylesheet" href="${root}assets/vendor/katex/katex.min.css">\n</head>`) : html;
}

/** <img src="….svg"> dibujado por R → el SVG dentro de la página. `read` devuelve el fichero a partir del src. */
export function inlineFigures(html: string, read: (src: string) => string | undefined): string {
  let n = 0;
  return html.replace(/<img\b[^>]*\bsrc="([^"]+\.svg)"[^>]*>/g, (tag, src) => {
    const svg = read(src);
    if (!svg?.includes("class='svglite'")) return tag;
    const id = `fig${++n}-`, alt = /\balt="([^"]*)"/.exec(tag)?.[1] ?? '';
    const box = /viewBox='([^']+)'/.exec(svg)?.[1] ?? '';
    const body = svg.slice(svg.indexOf('>', svg.indexOf('<svg')) + 1, svg.lastIndexOf('</svg>'))
      .replace(/<defs>\s*<style[\s\S]*?<\/style>\s*<\/defs>/, '')                                        // sus estilos están en blog.css
      .replace(/<rect width='100%' height='100%'[^>]*\/>/, '')
      .replace(/\bid='([^']+)'/g, `id='${id}$1'`).replace(/url\(#([^)]+)\)/g, `url(#${id}$1)`)
      .replace(/font-family:\s*[^;']+;?/g, '').replace(/font-size:\s*([\d.]+)px/g, 'font-size:calc($1px*var(--zoom,1))')      // letra más grande en el móvil
      .replace(/<[^>]+>/g, (t) => t.replace(/(\d+\.\d)\d+/g, '$1')).replace(/>\s+</g, '><').trim();
    return `<svg class="figure-r" viewBox="${box}" ${alt ? `role="img" aria-label="${alt}"` : 'aria-hidden="true"'}>${themed(body)}</svg>`;
  });
}

/** Colores escritos en el texto: [variable]{style="color:seagreen;"} */
export const themeText = (html: string) => html.replace(/<span style="([^"]*)">/g, (_, css) => `<span style="${themed(css)}">`);

/** «¿Pregunta? Lo demás» → dos partes que no se mezclan al partirse en líneas */
export const splitTitle = (t: string) => t.replace(/^([^<]+?\?) ([^<]+)$/, '<span class="part">$1</span> <span class="part">$2</span>');

/** Minutos de lectura: solo el texto, sin código ni fórmulas. */
export function minutes(html: string): number {
  const main = /<main\b[\s\S]*<\/main>/.exec(html)?.[0] ?? '';
  const text = main.replace(/<header\b[\s\S]*?<\/header>/g, ' ').replace(/<div id="quarto-appendix"[\s\S]*/, ' ')
    .replace(/<pre\b[\s\S]*?<\/pre>/g, ' ').replace(/<span class="math[\s\S]*?<\/span>/g, ' x ').replace(/<[^>]+>/g, ' ');
  return Math.max(1, Math.round((text.match(/[\p{L}\p{N}]+(?:[’'-][\p{L}\p{N}]+)*/gu) ?? []).length / 230));
}
