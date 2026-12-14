# plots.R · el aspecto de las figuras del blog.
#
# En un post, al principio:            source("../../scripts/plots.R")
# y después, con cualquier gráfico:    ggplot(...) + scale_rrs() + theme_rrs()
#
# Cada figura se dibuja UNA vez, con los colores del tema claro. Al terminar el render, scripts/post-render.ts la mete
# dentro de la página y cambia estos colores por los del tema que esté puesto, así que el modo oscuro sale solo.
# Para que funcione, usa los colores de aquí (rrs, rrs_ink…) y no otros.

suppressPackageStartupMessages(library(ggplot2))

# Los cinco colores, siempre en este orden (comprobados también para daltonismo)
rrs <- c(blue = "#1E5BB8", orange = "#A85B00", purple = "#7347B8", green = "#12805C", red = "#A8201A")
rrs_ink <- "#14213D"; rrs_soft <- "#4B5873"; rrs_line <- "#DDD3C0"
# Para algo con orden (de menos a más): un solo color, en cinco pasos
rrs_steps <- c("#84A9E4", "#5C8FDC", "#2F6BC8", "#1B4C9A", "#14306B")

# La letra de la web, para que R mida bien los textos
local({
  here <- Filter(Negate(is.null), lapply(sys.frames(), function(f) f$ofile))      # dónde está este fichero
  dir <- file.path(dirname(here[[length(here)]]), "../assets/fonts")
  try(systemfonts::register_font("Source Serif 4", file.path(dir, "source-serif-4-latin.woff2"),
                                 italic = file.path(dir, "source-serif-4-italic-latin.woff2")), silent = TRUE)
})

scale_rrs <- function(..., steps = FALSE) {
  values <- if (steps) rrs_steps else unname(rrs)
  list(scale_colour_manual(values = values, ...), scale_fill_manual(values = values, ...))
}

theme_rrs <- function(base_size = 12) {
  theme_minimal(base_size = base_size, base_family = "Source Serif 4") +
    theme(
      text = element_text(colour = rrs_ink),
      plot.background = element_blank(), panel.background = element_blank(), legend.background = element_blank(),
      axis.text = element_text(colour = rrs_soft), axis.title = element_text(colour = rrs_soft),
      axis.title.x = element_text(margin = margin(t = 8)), axis.title.y = element_text(margin = margin(r = 8)),
      axis.line.x = element_line(colour = rrs_soft, linewidth = .35), axis.ticks.x = element_line(colour = rrs_soft, linewidth = .35),
      panel.grid.major.x = element_blank(), panel.grid.minor = element_blank(), panel.grid.major.y = element_line(colour = rrs_line, linewidth = .35),
      legend.position = "none", legend.key = element_blank(), legend.title = element_text(colour = rrs_soft), legend.text = element_text(colour = rrs_ink),
      plot.margin = margin(6, 6, 4, 4)
    )
}
