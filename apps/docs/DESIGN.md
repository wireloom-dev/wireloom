# The look of the site

The site is a **weaving workshop at night**: the library is called Wireloom, an edge is a thread.

- **Dyes.** Amber, coral, sea, rose and iris on a dark aubergine, in `src/styles/base.css`. The site is dark until the reader asks for light; both are built from the same `light-dark()` pairs.
- **Light.** Each part of the page has faint lamps (`--light`), and each sheet (`--panel`) catches light at its upper edge in the dye of its part, `--lit`. A gradient is always light on something: a sheet, a fold, a bobbin. Text stays in one color.
- **No glow.** Nothing throws a colored halo: no blurred colored `box-shadow`, no `drop-shadow` on edges, handles or icons. Selection and hover are a solid ring in the dye; depth is a dark shadow (`--shade`).
- **Shot silk.** Cloth is woven from two dyes, so it shifts. `--folds` hangs it in folds. `app-swatch` weaves another piece for each sample.
- **Type.** Barlow Condensed for headings, Source Sans for text, Source Code for code. All three are in `public/fonts`.
- **Prove it.** A claim on the first page stands next to something that does it. Speed is only ever stated as measured on the visitor's own computer.
- **Examples** are things people build: `apps/examples/src/app/examples/showcase`. A page that tests a feature of the library is no example, and does not go on the site. What the other examples wear here is in `src/styles/examples.css`, on the public variables, as an application would do it.
- **Reading pages** are quiet: the lamps are at the top only, and a line has at most 70 characters.
- **Motion** says something: a light runs along a thread to the cloth. With reduced motion it is gone.

`node apps/docs/tools/pages.mjs [/repository/]` makes the static site in `dist/pages/browser` and checks every link in it. On GitHub, `.github/workflows/pages.yml` does this for each push to `main` and hands the result to GitHub Pages. Before that, `apps/docs/tools/versions.mjs` puts the site of each older version below it, at `/v1.0/`: built from the tag of its release, and with a line on top that leads to the newest.
