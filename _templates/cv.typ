// CV en PDF (solo en inglés). Los datos llegan preparados por scripts/lib/cv.ts: los mismos que usa la página (cv.ejs).
// Lo compila scripts/post-render.ts en cada render y lo deja en /CV/CV_RRS.pdf, la dirección de siempre.

#let cv = json("../data/_build/cv.json")
#let me = cv.profile

// ── Aspecto ──────────────────────────────────────────────────────────────────
#let (paper, ink, soft, rule, blue, yellow, gold) = ("#FBF7EE", "#14213D", "#4B5873", "#DDD3C0", "#1E5BB8", "#F4C430", "#D9A21B").map(rgb)
#let face = "Libertinus Serif"       // viene con Typst: sale igual en tu ordenador y en GitHub
#let (small, normal, large) = (8.6pt, 9.4pt, 10pt)

#set document(title: me.name + " – Curriculum Vitae", author: me.name, description: "Curriculum vitae of " + me.name + ": " + me.tagline, keywords: me.tagline.split(" · "))
#set page(
  paper: "a4", fill: paper, margin: (x: 1.7cm, top: 1.4cm, bottom: 1.5cm), footer-descent: 35%,
  footer: context {
    set text(small, fill: soft)
    grid(columns: (1fr, auto, 1fr), datetime.today().display("[month repr:long] [year]"), [#me.name · Curriculum Vitae], align(right, counter(page).display("1 / 1", both: true)))
  },
)
#set text(font: face, size: normal, fill: ink, lang: "en", hyphenate: false)
#set par(leading: .5em, spacing: .5em)
#show link: set text(fill: blue)
#show regex("\\w?\\d+–\\w?\\d+"): box        // 1724–1755 no se parte entre líneas

// Sección: título en azul, raya fina y una marca amarilla al principio.
#show heading.where(level: 1): it => block(above: 13pt, below: 7.5pt, width: 100%, sticky: true, {
  text(13.5pt, weight: 600, fill: blue, it.body)
  v(4.5pt, weak: true)
  pdf.artifact(box(width: 100%, height: 1.6pt, { place(top, line(length: 100%, stroke: .5pt + rule)); place(top, line(length: 22pt, stroke: 1.6pt + yellow)) }))
})

// ── Piezas ───────────────────────────────────────────────────────────────────
#let dot = [ #sym.dot.c ]
#let svg(source, ..args) = pdf.artifact(image(bytes(source), format: "svg", ..args))
#let seal(width) = {
  let s = read("../assets/logo/rrs-seal.svg")
  for (part, color) in (bg: paper, ring: ink, ghost: blue, rho: ink, crown: gold) { s = s.replace(regex("var\(--seal-" + part + ",[^)]*\)"), color.to-hex()) }
  svg(s.replace(regex("mask=\"url\([^)]*\)\""), "opacity=\"0.33\""), width: width)          // la sombra de las letras es un 33 % de opacidad
}
#let globe = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='#000' stroke-width='1.8'><circle cx='12' cy='12' r='10'/><ellipse cx='12' cy='12' rx='4.4' ry='10'/><path d='M2.6 8.5h18.8M2.6 15.5h18.8'/></svg>"
#let contact(icon, url, label) = box(link(url, {
  let s = if icon == "globe" { globe } else { read("../assets/icons/" + icon + ".svg") }
  box(baseline: 1.2pt, svg(s.replace("#000", blue.to-hex()).replace("<path d=", "<path " + if icon in ("mail", "globe") { "" } else { "fill=\"" + blue.to-hex() + "\" " } + "d="), height: 8.4pt))
  h(3.5pt)
  label
}))

// Autores: «&» antes del último, tu nombre destacado y los consorcios abreviados.
#let people(p) = {
  let names = p.authors.map(a => box(if a.me { highlight(fill: yellow.transparentize(45%), top-edge: .26em, bottom-edge: -.14em, extent: .5pt, text(weight: 600, fill: ink, a.name)) } else { a.name }))     // en una caja: los nombres no se parten
  if names.len() == 1 { names.first() } else { names.slice(0, -1).join[, ]; if p.hidden > 0 [, … & ] else [, & ]; names.last() }
  if p.hidden > 0 [ (#p.total authors)]
}
#let entry(date, title, org: none, body) = block(breakable: false, above: 8pt, below: 0pt, width: 100%, {
  let head = { text(large, weight: 600, title); if org != none { dot; text(style: "italic", fill: soft, org) } }
  grid(columns: (1fr, auto), column-gutter: 16pt, head, text(fill: soft, number-width: "tabular", date))
  if body != none { block(above: 5pt, below: 0pt, body) }
})

// ── Secciones ────────────────────────────────────────────────────────────────
#let paper-item(p) = block(breakable: false, above: 6.5pt, below: 0pt, grid(
  columns: (15pt, 1fr), column-gutter: 5pt,
  align(right, text(weight: 600, fill: blue, number-type: "lining", str(p.n) + ".")),
  {
    people(p); [ (#p.year). ]; text(weight: 600, p.title); if p.title.ends-with(regex("[?!]")) [ ] else [. ]
    emph(p.venue); [#p.tail. ]; if p.status != none [#p.status. ]
    link(p.url, p.link)
  },
))
#let kind = (oral: "Oral", poster: "Poster", organizer: "Symposium organizer")
#let sections = (
  education: () => for e in cv.education { entry(e.date, e.degree + " " + e.field, org: [#e.institution#if "ends" in e [#dot#e.ends]], e.at("details", default: none)) },
  positions: () => for p in cv.positions { entry(p.date, p.title, org: [#p.institution#if "details" in p [#dot#p.details]#if "ends" in p [, #p.ends]], none) },
  visits: () => for v in cv.visits {
    entry(v.date, v.title, org: v.institution, if "supervisor" in v [Supervised by #v.supervisor#if "lab" in v [, #link(v.lab_url, v.lab)]])
  },
  awards: () => for a in cv.awards {
    entry(a.date, if "url" in a { link(a.url, a.title) } else { a.title }, org: a.organization, (
      if "talk" in a [Presentation: #emph(a.talk)], if "project" in a [Project: #if "project_url" in a { link(a.project_url, emph(a.project)) } else { emph(a.project) }], a.at("funding", default: none),
      if "prize" in a [Prize: #if "prize_url" in a { link(a.prize_url, a.prize) } else { a.prize }],
    ).filter(x => x != none).join(dot))
  },
  publications: () => for p in cv.publications { paper-item(p) },
  books: () => for b in cv.books { entry(str(b.year), if b.url != none { link(b.url, b.title) } else { b.title }, org: b.venue, people(b)) },
  software: () => for s in cv.software {
    entry(if s.at("cran", default: none) != none [R #sym.dot.c CRAN] else [R #sym.dot.c GitHub], link(s.at("docs", default: s.at("github", default: none)), s.name),
      org: [#s.description#if s.coauthors.len() > 0 [. With #s.coauthors.map(box).join[, ]]], none)
  },
  talks: () => for c in cv.talks {
    let works = c.works.map(w => block(above: 5pt, below: 0pt, breakable: false, {
      w.title; if not w.title.ends-with(regex("[?!]")) [.]; [ ]
      text(small, fill: soft, { text(weight: 600, fill: if w.type == "poster" { soft } else { blue }, kind.at(w.type)); dot; people(w); if w.symposium != none [#dot Symposium: #emph(w.symposium)] })
    }))
    block(above: 8pt, below: 0pt, {
      block(sticky: true, below: 5.5pt, grid(columns: (1fr, auto), column-gutter: 16pt,
        { text(weight: 600, if c.url != none { link(c.url, c.name) } else { c.name }); text(style: "italic", fill: soft, [#dot#c.where]) },
        text(fill: soft, c.date)))
      pad(left: 11pt, works.join())
    })
  },
  teaching: () => for t in cv.teaching { entry(t.date, t.title, org: t.organizer, [#t.role#dot#t.program]) },
  training: () => for t in cv.training {
    entry(t.date, { t.title; if "certificate" in t { text(small, weight: 400, [ (#link(t.certificate)[certificate])]) } }, org: [#t.institution#if "hours" in t [#dot#t.hours~hours]],
      if t.courses.len() > 0 { t.courses.map(c => link(c.certificate, c.short)).join(dot) })
  },
)
#let of-type(t) = cv.publications.filter(p => p.type == t).len()
#let counts = (publications: [#of-type("article") articles#dot#of-type("preprint") preprints], talks: [#cv.counts.talks at #cv.counts.meetings conferences])

// ── Documento ────────────────────────────────────────────────────────────────
#grid(columns: (1fr, 2.8cm), column-gutter: 20pt, align: (left + horizon, right + horizon), {
  show title: set text(25pt, weight: 600, fill: ink)
  show title: set block(above: 0pt, below: 7pt)
  title(me.name)
  block(below: 6pt, text(10.5pt, fill: blue, tracking: .02em, me.tagline))
  block(below: 9pt, [#me.role#dot#me.affiliation#dot#link(me.lab_url, me.lab)])
  set text(small)
  set par(leading: .72em)
  let l = me.links
  (
    ("mail", "mailto:" + me.email, me.email), ("globe", me.website, me.website.replace("https://", "")), ("orcid", l.orcid, l.orcid.split("/").last()), ("googlescholar", l.scholar, "Google Scholar"),
    ("github", l.github, l.github.split("/").last()), ("researchgate", l.researchgate, "ResearchGate"), ("bluesky", l.bluesky, "Bluesky"), ("x", l.x, "X"), ("youtube", l.youtube, "YouTube"),
  ).map(c => contact(..c)).join(h(11pt) + sym.zws)
}, seal(2.8cm))
#block(above: 11pt, below: 0pt, me.about)

// El orden de las secciones se elige en data/cv.yml
#for s in cv.sections {
  heading(level: 1, { s.title; if s.id in counts { h(1fr); text(small, weight: 400, fill: soft, counts.at(s.id)) } })
  (sections.at(s.id))()
}
