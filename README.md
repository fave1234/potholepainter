# potholepainter

**Johnson Oladesu — Studio & Archive**: a one-page monograph, catalogue and
academic archive. Built with [Astro](https://astro.build) as a static site, with
a small amount of plain JavaScript and no client framework.

> Read [CONTENT_NOTES.md](CONTENT_NOTES.md) before publishing. The images are
> stand-ins and some facts still need confirming.

## Run it

Needs Node 22.23.4 or newer (`.nvmrc` selects Node 24).

```sh
npm install
npm run dev      # local development
npm run build    # writes the CV PDF, then the site into dist/
npm run preview  # serve the built site
```

To deploy, use `npm run build` as the build command and publish `dist/` on any
static host. Under a sub-path (for example a GitHub Pages project site), add
`base: '/potholepainter'` to `astro.config.mjs`.

## Where things are

| Path | What it holds |
| --- | --- |
| `src/data/site.js` | All wording, works, exhibitions, publications and contacts |
| `src/components/` | One file per page section, plus the dialogs |
| `src/styles/global.css` | Design tokens at the top, then each section |
| `src/scripts/main.js` | Menu, filters, swipe galleries, inquiry drawer, reading panel, zoom viewer |
| `scripts/make-cv.mjs` | Builds the CV PDF from `site.js` |
| `scripts/make-plates.mjs` | Draws the stand-in images; delete once photographs are in |
