// La tarjeta que enseñan WhatsApp, Bluesky, X, LinkedIn… al compartir un enlace de la web (1200 × 630 píxeles).
// La crea scripts/lib/seo.ts para cada página, con su título. Con portada (posts) o sin ella (el resto).
#let arg(k) = sys.inputs.at(k, default: "")
#let (paper, ink, soft, rule, accent) = ("#FBF7EE", "#14213D", "#4B5873", "#DDD3C0", "#1E5BB8").map(rgb)
#let display = "Fraunces 72pt SuperSoft"
#let (title, sub, kicker, cover) = (arg("title"), arg("sub"), arg("kicker"), arg("cover"))
#let seal(size) = image(arg("seal"), width: size)

#set document(title: title)
#set page(width: 1200pt, height: 630pt, margin: 0pt, fill: paper)
#set text(font: "Source Serif 4", style: "italic", size: 31pt, fill: soft, hyphenate: false)
#set par(leading: .55em)

#let name(size) = text(font: display, weight: "bold", size: size, fill: ink, style: "normal")[Ricardo #text(style: "italic", fill: accent)[Rey-Sáez]]

#if arg("home") != "" {
  place(left + horizon, dx: 84pt, seal(330pt))
  place(left + horizon, dx: 470pt, block(width: 670pt, { block(below: 34pt, name(78pt)); block(text(32pt, sub)) }))
} else {
  if cover != "" { place(bottom + right, dx: 0pt, dy: 0pt, image(cover, width: 550pt)) }
  place(top + left, dx: 72pt, dy: 58pt, grid(columns: 2, column-gutter: 20pt, align: horizon, seal(76pt), { name(30pt); if kicker != "" [#h(16pt) #text(25pt)[#kicker]] }))
  let size = if title.len() > 70 { 54pt } else if title.len() > 34 { 62pt } else { 88pt }
  if cover != "" {
    place(top + left, dx: 72pt, dy: 186pt, block(width: 1010pt, par(leading: .42em, text(font: display, weight: "bold", size: size, fill: ink, style: "normal", title))))
  } else {
    place(left + horizon, dx: 72pt, dy: 30pt, block(width: 1040pt, { par(leading: .42em, text(font: display, weight: "bold", size: size, fill: ink, style: "normal", title)); v(22pt); sub }))
  }
}
#place(bottom + left, dx: 0pt, dy: 0pt, rect(width: 100%, height: 10pt, fill: accent))
