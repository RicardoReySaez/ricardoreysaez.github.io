# ricardoreysaez.github.io

Source code of my academic website: [ricardoreysaez.github.io](https://ricardoreysaez.github.io), in English and Spanish.

It is built with [Quarto](https://quarto.org). Publications, talks, the CV (page and PDF) and the globe all come from a few YAML files in `data/`, and GitHub Actions renders and publishes the site on every push to `main`.

- `data/`: publications, conferences, CV, software and places.
- `_templates/`: the templates that turn those files into pages, and the CV in [Typst](https://typst.app).
- `about/`, `publications/`, `software/`, `CV/`, `blog/`: the pages in English. The Spanish ones are in `es/`.
- `scripts/`: data checks, the steps before and after each render, and the weekly update of versions, views, downloads and citations.
- [`LEEME.md`](LEEME.md): how to edit and publish the site (in Spanish).

The previous version of the site is kept under the tag [`v1-final`](https://github.com/RicardoReySaez/ricardoreysaez.github.io/tree/v1-final).

## Credits

- The ρρσ seal was designed by [Alicia Franco-Martínez](https://aliciafrancomartinez.github.io/).
- Fonts and libraries are included in the repository, each with its own licence.

## Reuse

Blog posts are released under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). You are welcome to reuse and adapt the code and structure of this repository, with attribution and under the same licence.
