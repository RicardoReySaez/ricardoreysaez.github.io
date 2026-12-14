# Dibuja la portada de este post (cover.svg). Se lanza a mano, desde la carpeta del post: source("cover.R")
source("../../scripts/plots.R")
x <- seq(0, 6, .03)
curves <- rbind(
  data.frame(x, y = dnorm(x, 1.5, .6),          model = "a"),
  data.frame(x, y = dbeta(x / 5, 2.5, 3) / 5,   model = "b"),
  data.frame(x, y = dchisq(x, 3),               model = "c"),
  data.frame(x, y = dgamma(x, 2.2, 1.2),        model = "d"),
  data.frame(x, y = dlnorm(x, .7, .35),         model = "e"),
  data.frame(x, y = dweibull(x, 3, 3.5),        model = "f"))
curves <- curves[is.finite(curves$y), ]
cover <- ggplot(curves, aes(x, y, colour = model, fill = model)) +
  geom_area(stat = "identity", position = "identity", alpha = .22, colour = NA) +
  geom_line(linewidth = .8, lineend = "round") +
  scale_colour_manual(values = c(unname(rrs[c("blue", "purple", "green")]), "#D9A21B", unname(rrs[c("red", "orange")])), aesthetics = c("colour", "fill")) +
  coord_cartesian(xlim = c(0, 6), ylim = c(0, .7), expand = FALSE) +
  theme_void() + theme(legend.position = "none")
ggsave("cover.svg", cover, device = svglite::svglite, width = 7, height = 4, bg = "transparent")
