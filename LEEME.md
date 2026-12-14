# LEEME · cómo funciona la web

Recetas en castellano para editar, ver y publicar la web. El porqué de cada decisión está en `PLAN.md`, que solo tienes en tu ordenador.

## Ver la web en tu ordenador

```powershell
quarto preview
```

Se abre en el navegador y se recarga sola cada vez que guardas un `.qmd`, un `.scss` o un fichero de `data/`.
`quarto preview` ignora los perfiles: no sale el aviso de «Vista previa» ni Google Analytics.

## Dónde está cada cosa

| Quieres cambiar… | Edita… |
|---|---|
| Publicaciones y libro | `data/publications.yml` |
| Resumen de cada publicación | `data/abstracts.yml` |
| Visitas, descargas y quién te cita | Nada: lo pone `scripts/update-stats.ts` en `data/stats.yml` y `data/citations.yml` |
| Una cita que falta o que sobra | `data/citations-extra.yml` |
| Nombres y orden de los temas del filtro | `data/tags.yml` |
| Congresos y charlas | `data/talks.yml` |
| Formación, contratos, estancias, cursos, docencia y premios | `data/cv.yml` |
| Orden de las secciones del CV, o quitar alguna | `data/cv.yml`, línea `sections` |
| Paquetes de R | `data/software.yml` |
| Tu cargo, resumen, correo y redes del CV | `data/profile.yml` |
| Ciudades del globo | `data/places.yml` |
| Novedades (guardadas; ahora no se enseñan) | `data/news.yml` |
| El nombre, las dos líneas y el pie del tablero, en la portada | `index.qmd` y `es/index.qmd` |
| La presentación de About | `about/index.qmd` y `es/about/index.qmd` |
| Lo que sale en el globo y en su cuaderno | Nada que tocar: sale de `data/talks.yml` y `data/cv.yml` (la ciudad, en `data/places.yml`) |
| Tu foto | `assets/img/ricardo-rey-saez.jpg` (cuadrada, unos 720 px) |
| Menú, pie, redes sociales | `_quarto.yml` (`navbar` y `page-footer`) |
| Una página en inglés | `about/index.qmd`, `publications/index.qmd`, `software/index.qmd`, `CV/index.qmd`, `blog/index.qmd`, `index.qmd` |
| La misma página en castellano | Lo mismo, pero dentro de `es/` |
| Textos de la cabecera en castellano | `data/i18n.yml` (una línea por texto: `About: Sobre mí`) |
| Un texto del pie en castellano | En `_quarto.yml`, envuélvelo así: `<span data-es="Texto ES">Text EN</span>` |
| Un dato en castellano (un título, una institución, un premio…) | Debajo del campo, el mismo con `_es`: `title: …` y `title_es: …`. Si no lo pones, sale el inglés. El PDF usa siempre el inglés |
| Una palabra de Quarto en castellano (menú, copiar…) | `es/_metadata.yml`, en `language:` |
| Colores del tema claro (KH1) | `assets/scss/light.scss` |
| Colores del tema oscuro (KH2) | `assets/scss/dark.scss` |
| Tipografía, cabecera, pie, botones | `assets/scss/base.scss` |
| Aspecto de Publications y Software | `assets/css/lists.css` (estilos) y `_templates/*.ejs` (contenido y textos EN/ES) |
| Aspecto de la página del CV | `assets/css/cv.css` (estilos) y `_templates/cv.ejs` (contenido y textos EN/ES) |
| Aspecto de la portada y de About | `assets/css/home.css` (el dibujo del marco de la foto, en `_templates/_frame.qmd`) |
| El globo y su cuaderno | `assets/js/worlds.html` (el globo), `assets/vendor/` (el mapa), `_templates/worlds.ejs` (el cuaderno y los textos EN/ES) y `assets/css/worlds.css` (colores) |
| Nombre y frase del blog | `blog/index.qmd` y `es/blog/index.qmd` |
| Un post | `blog/el-post/index.qmd` y `es/blog/el-post/index.qmd` |
| Aspecto del blog, y los colores de ecuaciones y figuras | `assets/css/blog.css` (el listado, en `_templates/posts.ejs`) |
| Aspecto de las figuras de R | `scripts/plots.R` |
| La tarjeta que sale al compartir un enlace | `_templates/card.typ` (el texto es el `title` y la `description` de cada página) |
| La página 404 | `404.qmd` |
| El tablero de Galton | `assets/js/galton.html` y `assets/css/plates.css` |
| Aspecto del CV en PDF | `_templates/cv.typ` (colores, letra y tamaños, al principio del fichero) |
| Las horas del tema claro y oscuro | `assets/js/theme.html` (`DAY` y `NIGHT`, arriba del todo) |
| Las tipografías | `assets/fonts/` (los ficheros) y `assets/css/fonts.css` |
| El sello | `assets/logo/rrs-seal.svg` (sus colores salen de `--seal-*` en `light.scss` y `dark.scss`) |
| La animación de la corona | `assets/js/site.html` |

## Añadir una publicación

1. Abre `data/publications.yml` y copia la plantilla que hay al principio del fichero, o la entrada que más se parezca.
2. Pégala **arriba del todo**: el número se calcula solo.
3. Rellena lo que tengas y borra las líneas que no uses.

```yaml
- id: nombre-corto
  type: preprint
  title: "El título: entre comillas y sin punto final"
  authors: Rey-Sáez, R.; Franco-Martínez, A.; Vadillo, M. A.
  when: 2026-11-18
  venue: PsyArXiv
  doi: 10.31234/osf.io/7jrqm_v1
  psyarxiv: 7jrqm_v1
  tags: [psychometrics, bayesian]
```

4. Para que salga el botón «Abstract», pega el resumen en `data/abstracts.yml` con el mismo `id`.

El número, la cita APA, el BibTeX y los botones salen solos, en las dos páginas (inglés y castellano).

**Temas** (`tags`): los que hay están en `data/tags.yml`. Para crear uno, añade allí una línea; para cambiarle el nombre,
edítalo allí y cambia en todas partes. Un filtro se puede enlazar: `publications/?type=preprint&topic=bayesian`.
Una publicación también: `publications/#nombre-corto`.

**Cuando un preprint se publica**, no crees otra entrada: cambia `type` a `article`, pon la revista, el volumen y el DOI
nuevos, y deja la línea `psyarxiv` para que siga saliendo su botón.

**Iconos** (`links`): `data`, `code`, `materials` y `prereg` sacan cada uno su icono; el artículo y PsyArXiv salen solos. Su
nombre aparece al pasar el ratón, y en el móvil va escrito al lado.

## La animación de la portada

Sale en cada visita: aparece el sello y se encienden las iniciales. Los tiempos están en `assets/css/home.css`.
Los colores del tablero, uno por tema, están al principio de «El tablero de Galton» en `assets/css/plates.css`.

## Añadir un congreso

En `data/talks.yml` cada congreso va una sola vez, con tus trabajos dentro, en `works`. Si el congreso ya está, añade solo
el trabajo. Si la ciudad es nueva, añade también una línea en `data/places.yml`; si el logo es nuevo, guárdalo en
`assets/logos/`. De ahí salen el CV y el globo.

## Escribir un post

1. Copia `_templates/post.qmd` en `blog/nombre-del-post/index.qmd` y escribe. El nombre de la carpeta será la dirección.
2. La versión en castellano va en `es/blog/nombre-del-post/index.qmd`. Cambia `../../scripts/plots.R` por `../../../scripts/plots.R`.
3. Mira cómo queda con `quarto preview`.

Lo demás sale solo: el listado, el tiempo de lectura, el índice, el RSS, la cita y la tarjeta para compartir.

- **Figuras:** dibuja cada una **una sola vez**, con `scale_rrs()` y `theme_rrs()`. La web cambia los colores con el tema, así que no hace falta
  una versión clara y otra oscura. Usa solo los colores de `scripts/plots.R`; otro color no cambiaría con el tema. Para algo con orden
  (de menos a más), `scale_rrs(steps = TRUE)`.
- **Ecuaciones:** en LaTeX, como siempre. Estos cinco colores cambian con el tema, en las fórmulas y en el texto: `seagreen` (datos),
  `#7E57C2` (distribución), `#9a2515` (parámetros), `#0197FD` (lo que se estima) y `darkorange` (covariables). Si una fórmula está mal escrita,
  el render te dice cuál.
- **Portada:** un `cover.svg` pequeño, en la carpeta del post. La del primero la dibuja `blog/model_definition/cover.R`.

## Actualizar el CV

Añade la entrada en `data/cv.yml` (arriba, lo más nuevo) y ya está: la página, el cronograma, las cifras y el PDF salen de ahí.
Las publicaciones, los congresos y los paquetes entran solos desde sus ficheros.

- **Cronograma:** usa `short` y `short_es` como nombre. Lo que tiene `until` sale como barra y lo demás, como punto. Si solo
  pones años, la barra va de mitad de año a mitad de año; si pones meses (`2026-03`), es exacta. Dos contratos con el mismo
  puesto en `short` («Research assistant · UCM», «Research assistant · UAM») comparten fila.
- **Lo que sigue en marcha** (la tesis, un contrato): `until: present` y, si sabes cuándo acabará, la fecha en `expected`; ese tramo
  sale rayado en el cronograma. Cuando termine, borra `expected` y pon la fecha real en `until`. Si la fecha pasa y no la has
  cambiado, el render te avisa.
- **PDF:** se crea en cada `quarto render` y queda en `_site/CV/CV_RRS.pdf`, en inglés. No hay que instalar nada: lo hace el
  Typst que trae Quarto. Si lo tienes abierto en otro programa, ciérralo antes.

## Los robots

Trabajan solos en GitHub. No necesitan contraseñas ni tu ordenador.

| Cuándo | Qué hace solo | De qué te avisa |
|---|---|---|
| Cada lunes (`sync.yml`) | Visitas, descargas y citas; descargas de CRAN; la versión nueva de un preprint (enlace, DOI y fecha, y lo sube en la lista) | Un trabajo tuyo que no está en la web, un preprint que ya ha salido en una revista, o un artículo que ya tiene volumen y páginas |
| El día 1 de cada mes (`links.yml`) | Nada | Los enlaces de la web que ya no funcionan |

El aviso es una *issue* en tu repo, y GitHub te escribe un correo. Trae el bloque listo para pegar en `data/publications.yml`: revísalo, elige los
temas y sube el cambio. Si el lunes siguiente ya está resuelto, el aviso se cierra solo. Si no lo está, no insiste.

**Si te avisa de algo que no va en la web**, añade su DOI a `data/robot.yml`, en `ignore`.

Desde tu ordenador, cuando quieras:

```powershell
quarto run scripts/sync-works.ts --mirar
```

Con `--mirar` solo informa; sin él, también pone al día las versiones. Para los enlaces, después de un `quarto render`:

```powershell
quarto run scripts/check-links.ts
```

Busca tus trabajos en Crossref, ORCID y OpenAlex (por tu ORCID) y en tu usuario de PsyArXiv.

## Actualizar visitas, descargas y citas

```powershell
quarto run scripts/update-stats.ts
```

Tarda entre uno y dos minutos. Suma las visitas y descargas de todas las versiones en PsyArXiv, y busca quién te cita en OpenAlex,
Semantic Scholar y OpenCitations, sin repetir. Si un servicio no responde, se queda lo que había. También
suma las descargas de tus paquetes en CRAN. El robot de los lunes lo hace solo.

**Google Scholar** no tiene API y bloquea el acceso automático. Suele contar más, porque incluye tesis, PDF sueltos y otros
documentos sin DOI. Si ves allí una cita que falta, copia el DOI de ese trabajo en `data/citations-extra.yml` y vuelve a lanzar la
orden: título, autores y revista se completan solos. Si no tiene DOI (una tesis, por ejemplo), escribe su ficha:

```yaml
add:
  rotation-algorithm:
    - 10.1234/abcd
    - title: "Título de la tesis"
      authors: Nombre Apellido
      year: 2026
      venue: Universidad
      url: https://…
```

Un libro no suele tener DOI: las citas del manual se buscan por su título entero en el texto de los trabajos de OpenAlex.

Antes de copiar una cita, ábrela: Scholar a veces cuenta el mismo artículo dos veces o trabajos que no te citan. Lo descartado en el cruce
del 13/12/2026 está apuntado al principio de ese archivo.

Para enterarte sin mirar: en tu perfil de Scholar, **Seguir → Nuevas citas a mis artículos** te avisa por correo.

## Añadir un paquete de R

En `data/software.yml`, copia una entrada. El hexsticker va en `assets/img/hex/`, en PNG, recortado al borde del hexágono
y con fondo transparente (unos 450 × 520 píxeles). `paper` es el `id` del artículo en `publications.yml`.

## Si algo no cuadra en los datos

Cada vez que se renderiza la web se comprueban los ficheros de `data/`. Si hay un error, la web no se toca y te dice dónde está:

```
✖ talks.yml · vss-2023: logo: no existe assets/logos/vs.png
✖ publications.yml · rotation-algorithm: no conozco el campo «venu». ¿Querías poner «venue»?
```

Para comprobarlos sin renderizar:

```powershell
quarto run scripts/check-data.ts
```

**Hasta el lanzamiento**, si añades algo al CV de la web antigua, esto te dice qué falta aquí (solo lee, no cambia nada):

```powershell
quarto run scripts/compare-cv.ts
```

## Añadir una página nueva

1. Crea `nueva/index.qmd` con su `title:` y, si quieres versión en castellano, `es/nueva/index.qmd`.
2. Si va en el menú, añádela en `_quarto.yml` → `navbar` → `right`, y su traducción en `data/i18n.yml`.
3. El botón **EN/ES** la enlaza solo: si la versión en castellano aún no existe, lleva a la portada en castellano.

## Publicar

La web se publica sola cada vez que subes cambios a la rama `main` (tarda unos 2 minutos):

```powershell
git pull
git add -A
git commit -m "Lo que has cambiado"
git push
```

El `git pull` del principio trae lo que haya cambiado el robot de los lunes. Si prefieres probar antes sin publicar, sube los cambios a la rama
`v2`: GitHub construye la web entera y te dice si falla, pero no la publica.

Puedes seguirlo en la pestaña **Actions** del repo en GitHub. Si sale una cruz roja, la web publicada no cambia;
abre el paso que falla y mira el mensaje.

El workflow (`.github/workflows/publish.yml`) usa el perfil `_quarto-production.yml`, con Google Analytics. En cualquier otro repo usa
`_quarto-staging.yml`: con aviso de «Vista previa» y oculta a los buscadores.

### La web anterior

Está entera en la etiqueta `v1-final`. Sus direcciones siguen funcionando: lo que ya no existe en la web nueva está en `antiguas/`, que se copia
tal cual en cada render (los diagramas de modelos), y `/CV/index.pdf` es una copia del PDF del CV.

### Si un post tiene código de R

GitHub no tiene R: usa los resultados que se guardan en la carpeta `_freeze/` al renderizar en tu ordenador. Antes de subir un post,
renderiza la web (`quarto render`) y sube también `_freeze/`.

## Probar el perfil de pruebas en local

```powershell
$env:QUARTO_PROFILE = "staging"; quarto render; Remove-Item Env:QUARTO_PROFILE
```

El resultado queda en `_site/` (no se sube a git: lo genera GitHub). También puedes abrir `_site/index.html` con doble clic: funciona todo menos
el buscador, que necesita `quarto preview` o la web en línea.

## Qué no se publica

Solo se convierten las páginas `.qmd`: `LEEME.md` y `README.md` se ven en GitHub, pero no en la web. `PLAN.md`, `PLAN.html` y la carpeta
`propuestas/` ni siquiera se suben: están en `.gitignore`, solo en tu ordenador.

## Piezas por dentro

- **`scripts/check-data.ts`** corre antes de cada render y comprueba `data/*.yml`: campos que faltan o mal escritos, fechas,
  autores, ciudades, logos y enlaces. **`scripts/lib/data.ts`** tiene las funciones comunes (leer YAML, citas APA y BibTeX).
- **`scripts/build-data.ts`** corre después y deja en `data/_build/` los datos listos para las plantillas (números, citas,
  resúmenes y temas). Esa carpeta se genera sola: no se edita ni se sube a git.
- **`assets/js/lists.html`** hace funcionar los filtros, los desplegables y los botones de copiar.
- **`scripts/lib/cv.ts`** junta todo lo del CV (textos en los dos idiomas, cifras y cronograma) para la página y para el PDF.
- **`scripts/post-render.ts`** corre al final de cada render. Mete el sello en línea (para que cambie de color con
  el tema), añade el botón EN/ES y las etiquetas `hreflang`, traduce la cabecera de las páginas de `es/`
  y crea el PDF del CV.
  Usa el Deno que trae Quarto: no hay que instalar nada.
- **Iconos de redes:** `assets/icons/*.svg` (Simple Icons, licencia CC0), pintados con el color del texto.
- **`scripts/lib/posts.ts`** pinta las fórmulas (con KaTeX, en `scripts/vendor/`) y mete las figuras dentro de la página. **`scripts/lib/seo.ts`** prepara lo
  que ven Google, las redes y los asistentes de IA: tarjetas, datos en JSON-LD, `sitemap.xml`, RSS y `llms.txt`.
- **Fuentes:** Fraunces, Source Serif 4 y JetBrains Mono, en `assets/fonts/`. En el PDF, Libertinus Serif, que viene con Typst.
- **Sello ρρσ:** diseño original de Alicia Franco-Martínez, separado en capas recoloreables.
