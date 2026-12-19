# Sciences slide deck

An Obsidian plugin that turns a Markdown note into a slide deck for scientific talks, and exports it to PDF, PNG images, a standalone HTML presentation or PowerPoint.

Sciences slide deck is a fork of [Slide Deck](https://github.com/johannes-kaindl/slide-deck) by Johannes Kaindl. It keeps its themes, layouts, live preview and fit-or-warn readability checks, and adds what a science talk needs: videos, 3D molecules, interactive figures, references, figure captions and PowerPoint export. The AI features of Slide Deck (deck generation, image slots, LLM connection) are not part of this fork.

The documentation of the original plugin is kept in [docs/upstream](docs/upstream/README.md). The full list of changes, in French, is in [FORK.md](FORK.md).

## What the fork adds

- **Slide headings** — at the top of a slide, `#` is the eyebrow, `##` the title and `###` the subtitle. Without a `##`, the `#` is the title.
- **Layout from position markers** — write `<!-- left -->`, `<!-- right -->` or a corner (`<!-- top-left -->`…) above a block, in English or French (`gauche`, `droite`, `haut-gauche`…), and the plugin picks the layout: two columns, image beside text, a column and two quadrants, or four quadrants. `<!-- right cover -->` makes an image fill its half.
- **Gallery of ready-made slides** — the **+** button of the preview inserts a slide after the one holding the cursor.
- **Preview** — the slides are numbered tiles in a grid; clicking a tile moves the cursor to that slide in the note, and the refresh button keeps the scroll position.
- **Speaker notes** — everything after a `<!-- notes -->` line, up to the end of the slide, is a speaker note. It shows under the tile in the preview and goes to the notes pane in PowerPoint.
- **References and captions** — a `> [!ref]` callout becomes a references band at the bottom of the slide; a `> [!caption]` callout becomes the caption of a figure.
- **Citations from Zotero** — `[@citekey]` or `[@a; @b]` becomes a superscript number, and the reference, in Nature style, goes to the references band of that slide. Numbers restart on each slide. The library is a CSL-JSON file of the vault, exported from Zotero by the [Better BibTeX](https://retorque.re/zotero-better-bibtex/) add-on (format "Better CSL JSON", "Keep updated" ticked). Pick it in the plugin settings, which show the file in use and its number of references. Left empty, the file already set in [Better Pandoc Reference List](https://github.com/JuanTejedor/better-pandoc-reference-list) (or Pandoc Reference List) is used. A `bibliography:` property in the note overrides both.
- **Videos** — `![[film.mp4|autoplay loop]]` (mp4, webm, mov, m4v, ogv), also as a full-half background.
- **3D molecules** — `![[4TZ4.pdb|stick spin]]` (pdb, cif, mol2, sdf, xyz…), drawn by 3Dmol.js: a picture in Obsidian, PDF and PNG, an interactive viewer in the HTML export.
- **Interactive figures** — `![[figure.html]]` from R htmlwidgets or Python plotly: the image of the same name in Obsidian, the live figure in the HTML export.
- **HTML export** — one page with every slide, the videos copied next to it, keyboard navigation and full screen. **S** opens the presenter view in a second window: the current and next slides, a timer, the clock and the speaker notes; both windows follow each other. The speaker notes are inside the exported page. Only the page's own scripts run: a script written in the note is blocked.
- **Handout** — the command **Export handout with speaker notes to PDF** writes one A4 page per slide, the slide on top and its notes under it.
- **PowerPoint export** — with a PowerPoint version of the theme in the themes folder (`<theme>.potx` or `<theme>.pptx`), slides are written as editable text in the template's layouts; slides PowerPoint cannot hold as text (code, math, tables, special layouts) stay pictures. Without a template, every slide is a picture. `tools/make-upc-pptx.cjs` builds such templates for two Université Paris Cité themes from their CSS.
- **Sharper slides** — text and boxes land on whole pixels, overfull slides shrink in 5 % steps, and the HTML export scales without blurring.

## Install

With [BRAT](https://github.com/TfTHacker/obsidian42-brat): add the beta plugin `NicolasBig/obsidian-sciences-slide-deck`.

By hand: download `main.js`, `manifest.json`, `styles.css` and `3Dmol-min.js` from the [latest release](https://github.com/NicolasBig/obsidian-sciences-slide-deck/releases/latest) into `<vault>/.obsidian/plugins/slide-deck-html/`, then enable **Sciences slide deck** in Obsidian's community plugins. Without `3Dmol-min.js`, molecules show as a framed label.

The plugin id is `slide-deck-html`, so it does not replace Slide Deck; the two should not be enabled at the same time.

## Build

```bash
npm ci
npm test && npm run lint && npm run build
```

## Acknowledgements

- **Johannes Kaindl**, author of [Slide Deck](https://github.com/johannes-kaindl/slide-deck) and of the [deck-core](https://git.jkaindl.de/jkaindl/deck-core) slide engine. Everything this fork does rests on his work: the parser, the renderer, the themes, the layouts, the readability checks and the exports.
- The libraries the plugin ships: [markdown-it](https://github.com/markdown-it/markdown-it), [KaTeX](https://katex.org), [highlight.js](https://highlightjs.org), [Mermaid](https://mermaid.js.org), [modern-screenshot](https://github.com/qq15725/modern-screenshot), [3Dmol.js](https://3dmol.org) (Rego, N. & Koes, D. *Bioinformatics* **31**, 1322–1324 (2015), https://doi.org/10.1093/bioinformatics/btu829), [PptxGenJS](https://gitbrent.github.io/PptxGenJS/) and [JSZip](https://stuk.github.io/jszip/).
- The code review of December 2026 used [gstack](https://github.com/garrytan/gstack) by Garry Tan and the [skills](https://github.com/mattpocock/skills) of Matt Pocock.

## License

[AGPL-3.0](LICENSE), like Slide Deck. The documentation is under [CC BY-SA 4.0](LICENSE-DOCS). 3Dmol.js is under the BSD-3-Clause license.
