// src/core/presets/structure.css.ts
/** Shared, theme-independent structural CSS. References only var(--sd-*) tokens.
 *  Holds the fit-critical invariants (fixed box, .sd-content fills the padded area).
 *  Declares NO --sd-base (single source is presetTokensCss). Code text colors are
 *  owned by the per-theme hljs stylesheet — only the wrapper background is tokenized.
 *  Type roles, spacing scale, and vertical rhythm (owl selector) live here as tokens;
 *  themes override token VALUES only — never re-declare margins or heading rules. */
/** Tinte des cover-image-Titels, solange kein Theme etwas anderes sagt. Bewusst themefrei:
 *  über dem Scrim steht der Titel auf abgedunkeltem Bild, nicht auf dem Theme-Hintergrund —
 *  an `--sd-fg` gebunden war er auf jedem hellen Theme dunkel auf dunkel. Ein Theme
 *  überschreibt `--sd-cover-fg` auf `.sd-slide` und gewinnt damit (Theme-CSS kommt nach der
 *  Struktur); den Kontrast seiner Wahl rechnet `tests/pure/cover-contrast` nach. */
export const COVER_FG_DEFAULT = "#f6f2ea";

export const STRUCTURE_CSS = `
.sd-slide{ width:var(--sd-w,1280px); height:var(--sd-h,720px); box-sizing:border-box;
  padding:var(--sd-pad,64px); overflow:hidden; position:relative; background:var(--sd-bg); color:var(--sd-fg);
  font-size:var(--sd-base); line-height:var(--sd-lh-body,1.45); font-family:var(--sd-font); }

/* ── Type roles — modular scale, ratio 1.25 (the guide travelled with the consumer:
   markdown-presentation/docs/themes/THEMING-GUIDE.md — there is no docs/themes/ here).
   Themes override token VALUES only; the display treatment (italic serif etc.)
   comes from --sd-display-* treatment tokens, never from theme h1/h2 rules. ── */
.sd-slide h1{ font-family:var(--sd-heading-font); font-size:var(--sd-size-h1,1.95em);
  line-height:var(--sd-lh-display,1.08); font-style:var(--sd-display-style,normal);
  font-weight:var(--sd-display-weight,700); letter-spacing:var(--sd-display-tracking,normal); }
.sd-slide h2{ font-family:var(--sd-heading-font); font-size:var(--sd-size-h2,1.25em);
  line-height:var(--sd-lh-heading,1.2); font-weight:600; }
.sd-slide a{ color:var(--sd-accent); text-decoration:underline; text-underline-offset:2px; }

/* ── Vertical rhythm: blocks own NO margins; space comes from adjacency (owl).
   More air before a new section, tight binding after a heading. The reset below sits at
   specificity ZERO (:where): at (0,1,1) it beat the .sd-region > * + * gaps (0,1,0) for
   p, ul, ol, pre, blockquote and table, and beat a theme's own p{ margin-bottom }. ── */
:where(.sd-slide) :where(h1,h2,p,ul,ol,pre,blockquote,table){ margin:0; }
.sd-region > * + *{ margin-top:var(--sd-space-s,.75em); }
/* Panels (code, callouts, tables, lists) are visually heavy boxes — they
   breathe on both sides, clearly more than the tight rhythm within them
   (li+li, row+row). :where() keeps specificity flat so heading rules below
   still win. */
.sd-region > * + :where(pre,.sd-callout,table,ul,ol),
.sd-region > :where(pre,.sd-callout,table,ul,ol) + *{ margin-top:var(--sd-space-m,1em); }
.sd-region > * + h2{ margin-top:var(--sd-space-xl,2.25em); }
/* Headings get ~0.7× their own size as separation below, or they read as
   line 1 of their content. The h1+h2 subtitle pair binds tighter. */
.sd-region > h2 + *{ margin-top:var(--sd-space-m,1em); }
.sd-region > h1 + *{ margin-top:var(--sd-space-l,1.5em); }
.sd-region > h1 + h2{ margin-top:var(--sd-space-s,.75em); }
.sd-slide ul,.sd-slide ol{ padding-left:1.2em; }
/* Export-safe accent bullets: ::marker styling is dropped by the PNG export's
   foreignObject clone (preview gold, export cream) — so bullets are real
   ::before glyphs hanging into the list padding. Ordered lists keep ::marker. */
.sd-slide ul{ list-style:none; }
.sd-slide ul > li{ position:relative; }
.sd-slide ul > li::before{ content:"•"; position:absolute; left:-1em; color:var(--sd-accent);
  transform:scale(1.4); transform-origin:center; }
.sd-slide li li::before{ content:"◦"; }
.sd-slide ol > li::marker{ color:var(--sd-accent); }
/* List items read as units: compact within (tighter line-height than body
   prose), clear air between — otherwise a wrapped item merges with its
   neighbour and the list looks like undifferentiated lines. */
.sd-slide li{ margin:0; line-height:var(--sd-lh-list,1.35); }
.sd-slide li + li{ margin-top:var(--sd-space-xs,.5em); }
/* Nested lists: bound to their parent item and tighter than top-level items,
   so list levels read as hierarchy instead of one undifferentiated column. */
.sd-slide li > ul,.sd-slide li > ol{ margin-top:var(--sd-space-2xs,.25em); }
.sd-slide li li + li{ margin-top:var(--sd-space-2xs,.25em); }

/* Content fills the slide's padded area so overflow is measurable (scrollHeight > clientHeight).
   transform-origin pins the per-slide fit-scale (set inline in render-dom) to the top-left corner. */
.sd-content{ width:100%; height:100%; transform-origin:top left; }

/* ── Code ── */
.sd-slide pre.hljs{ font-size:.8em; padding:var(--sd-space-xs,.5em) var(--sd-space-s,.75em); border-radius:8px;
  background:var(--sd-code-bg); overflow:hidden;
  font-family:var(--sd-mono,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace); }
.sd-slide :not(pre) > code{ font-family:var(--sd-mono,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);
  font-size:.88em; background:var(--sd-code-bg); padding:.08em .2em; border-radius:4px;
  white-space:nowrap; }

/* ── Tables — container-type:inline-size on the table itself, so the column
   gutter (cqw) scales to the table's OWN available width, not the slide's:
   a table dropped into a two/three-column region gets a proportionally
   smaller gutter than one spanning the full slide. ── */
.sd-slide table{ width:100%; border-collapse:separate; border-spacing:0; container-type:inline-size; }
.sd-slide th,.sd-slide td{ text-align:left; vertical-align:top; padding-block:.6em;
  padding-inline:calc(3cqw / 2); }
.sd-slide th:first-child,.sd-slide td:first-child{ padding-inline-start:0; }
.sd-slide th:last-child,.sd-slide td:last-child{ padding-inline-end:0; }
/* Header reads as a label row: bold, left-aligned with the body, a stronger
   rule below it than the hairline between ordinary rows. */
.sd-slide thead th{ font-weight:600; border-bottom:2px solid var(--sd-accent); }
/* Row rhythm: a hairline between rows, not a zebra tint (pick one — both
   reads as noise). No line above the first body row; the header rule already
   closes that edge. */
.sd-slide tbody td{ border-top:1px solid color-mix(in srgb,var(--sd-fg) 12%,transparent); }
.sd-slide tbody tr:first-child td{ border-top:none; }
/* First column carries row labels — often the longest single word in the
   table (compound nouns). width gives auto table-layout a sizing target;
   without it, overflow-wrap:anywhere (needed for that long word) also lets
   the algorithm read short labels as needing near-zero space and crush the
   column well under 30% — a plain "Bedingung" ends up wrapping mid-word for
   no reason. max-width keeps 30% as the hard ceiling. */
.sd-slide th:first-child,.sd-slide td:first-child{ width:20%; max-width:30%; hyphens:auto; overflow-wrap:anywhere; }

/* ── Character defaults, tokenized — a 7-token user theme looks finished out of the box. ── */
.sd-slide blockquote{ padding:var(--sd-space-2xs,.25em) 0 var(--sd-space-2xs,.25em) var(--sd-space-m,1em);
  border-left:3px solid var(--sd-accent); font-family:var(--sd-heading-font); font-style:italic;
  color:var(--sd-muted,inherit); }
.sd-slide hr{ border:none; height:2px; width:40%; margin-inline:auto;
  /* Symmetric, eased both ways: matching 28%/72% gold-tinted shoulders around the
     centre so neither end reads as a harder edge than the other. */
  background:linear-gradient(90deg,transparent 0%,
    color-mix(in srgb,var(--sd-accent) 45%,transparent) 28%,
    var(--sd-accent) 50%,
    color-mix(in srgb,var(--sd-accent) 45%,transparent) 72%,
    transparent 100%); }

/* Block media: centered + contain. On a media-bearing single-region slide,
   render-dom marks .sd-content with .sd-has-media → the media cell fills the
   remaining vertical space via flex, so media sizing is independent of raster
   image decode timing and never relies on (unresolved) percentage heights. */
.sd-embed{ display:block; margin-inline:auto; max-width:100%; max-height:100%; object-fit:contain; }
/* ![[bild|48]] — an embed with an explicit size keeps it and sits in the text line, like in
   Obsidian. It is no "media": the fill rules below and render-dom's media detection skip it. */
.sd-embed-sized{ display:inline-block; vertical-align:middle; max-width:100%; }
.sd-mermaid{ text-align:center; }
.sd-mermaid svg{ display:block; margin-inline:auto; max-width:100%; max-height:100%; }
.sd-content.sd-has-media{ display:flex; flex-direction:column; }
.sd-content.sd-has-media > .sd-region{ flex:1 1 auto; min-height:0; display:flex; flex-direction:column; }
.sd-content.sd-has-media .sd-region > p:has(> :is(img,video).sd-embed:not(.sd-embed-sized):only-child),
.sd-content.sd-has-media .sd-region > .sd-media-cell,
.sd-content.sd-has-media .sd-region > .sd-mermaid{ flex:1 1 0; min-height:0; margin:var(--sd-space-xs,.5em) 0; }
.sd-content.sd-has-media .sd-region > p > :is(img,video).sd-embed:not(.sd-embed-sized):only-child,
.sd-content.sd-has-media .sd-region > .sd-media-cell > :is(img,video).sd-embed:not(.sd-embed-sized),
.sd-content.sd-has-media .sd-region > .sd-mermaid > svg{ width:100%; height:100%; object-fit:contain; }

/* Media in a COLUMN. The rules above bind the fill to .sd-content, which only works when
   the slide has a single region — on two/three-column layouts .sd-content is the grid and
   the media sits one level down, so nothing bounded it: max-height:100% on the image had
   no resolved basis and the image sized the grid row instead, pushing the footer off the
   slide. render-dom marks the bearing REGION here, and the row it lives in is given the
   leftover height so that basis exists. Two paths on purpose — the single-region chain
   above stays untouched, because it is the one every existing deck renders through. */
.sd-content:has(> .sd-region-title):has(> .sd-region.sd-has-media){ grid-template-rows:min-content 1fr; }
.sd-content:not(:has(> .sd-region-title)):has(> .sd-region.sd-has-media){ grid-template-rows:1fr; }
.sd-region.sd-has-media{ min-height:0; display:flex; flex-direction:column; }
.sd-region.sd-has-media > p:has(> :is(img,video).sd-embed:not(.sd-embed-sized):only-child),
.sd-region.sd-has-media > .sd-media-cell,
.sd-region.sd-has-media > .sd-mermaid{ flex:1 1 0; min-height:0; margin:var(--sd-space-xs,.5em) 0; }
.sd-region.sd-has-media > p > :is(img,video).sd-embed:not(.sd-embed-sized):only-child,
.sd-region.sd-has-media > .sd-media-cell > :is(img,video).sd-embed:not(.sd-embed-sized),
.sd-region.sd-has-media > .sd-mermaid > svg{ width:100%; height:100%; object-fit:contain; }
/* Slide Deck HTML: references band (> [!ref]). Always at the bottom of the content area, above the
   footer; the content area gives up its height (render-dom sets --sd-refs-h), so nothing overlaps it.
   Themes restyle it or narrow it to the text side (cover and panel layouts). */
.sd-refs{ position:absolute; z-index:4; left:var(--sd-pad,64px); right:var(--sd-pad,64px); bottom:var(--sd-pad,64px);
  font-size:var(--sd-refs-size,.5em); line-height:1.3; color:var(--sd-muted,inherit); text-align:left;
  border-top:1px solid color-mix(in srgb,currentColor 30%,transparent); padding-top:.35em; box-sizing:border-box; }
.sd-refs > *{ margin:0; white-space:pre-line; }
.sd-refs > * + *{ margin-top:.15em; }
.sd-has-refs > .sd-content{ height:calc(100% - var(--sd-refs-h,0px) - var(--sd-refs-gap,.5em) - var(--sd-cap-h,0px)); }
.sd-has-cover-cap:not(.sd-has-refs) > .sd-content{ height:calc(100% - var(--sd-cap-h,0px) - .5em); }
/* Slide Deck HTML: figure captions (> [!caption]), placed by render-dom right under the painted figure. */
.sd-caption{ position:absolute; z-index:3; font-size:var(--sd-caption-size,.55em); line-height:1.3; color:var(--sd-muted,inherit);
  text-align:var(--sd-caption-align,left); box-sizing:border-box; }
.sd-caption > *{ margin:0; }
.sd-caption > * + *{ margin-top:.15em; }
.sd-caption-overlay{ z-index:5; color:#FFFFFF; background:rgba(0,0,0,.55); padding:.3em .6em; text-align:left; }
.sd-caption-pending{ visibility:hidden; top:0; left:0; }
.sd-fig-inline{ display:inline-flex; flex-direction:column; align-items:center; vertical-align:top; max-width:100%; }
.sd-caption-inline{ display:block; position:static; width:0; min-width:100%; margin-top:.3em; }
.sd-caption-orphan{ position:static; text-align:left; }
/* Slide Deck HTML: an overfull slide laid out in a widened box (render-dom zoomOutToFill). */
.sd-zoomed{ transform:scale(1) !important; }
.sd-fit-zoom{ box-sizing:border-box; }
.sd-missing-embed{ color:#8a4b00; border:2px dashed #8a4b00; padding:0 .3em; border-radius:4px; }

/* Callouts: Bedeutung redundant — Rahmenfarbe + Form (::before) + Label-Wort.
   Surface/Text sind tokenisiert; dunkle Themes setzen --sd-surface/--sd-callout-fg. */
.sd-callout{ border-left:3px solid var(--sd-callout-base,#5b6470); background:var(--sd-surface,#f4f6f8);
  padding:var(--sd-space-xs,.5em) var(--sd-space-s,.75em); border-radius:8px; color:var(--sd-callout-fg,#16181d); }
.sd-callout-title{ display:flex; align-items:center; gap:var(--sd-space-xs,.5em); font-weight:600; }
.sd-callout-icon::before{ font-size:1em; }
.sd-callout-note{ border-left-color:var(--sd-callout-note,#3b6db5); } .sd-callout-note .sd-callout-icon::before{ content:"ℹ"; }
.sd-callout-warning{ border-left-color:var(--sd-callout-warning,#b58a1e); } .sd-callout-warning .sd-callout-icon::before{ content:"▲"; }
.sd-callout-danger{ border-left-color:var(--sd-callout-danger,#b5443b); } .sd-callout-danger .sd-callout-icon::before{ content:"✕"; }
.sd-callout-tip{ border-left-color:var(--sd-callout-tip,#2e8b6f); } .sd-callout-tip .sd-callout-icon::before{ content:"★"; }
.sd-callout-info{ border-left-color:var(--sd-callout-info,#3b6db5); } .sd-callout-info .sd-callout-icon::before{ content:"ℹ"; }

/* Floating slots — live in the padding margin, outside the scaled .sd-content.
   They speak the deck's metadata voice (the eyebrow register): small, mono,
   tracked — framing the slide instead of competing with body text. */
.sd-slide-header,.sd-slide-footer,.sd-slide-pagination{ position:absolute; z-index:4;
  font-size:var(--sd-slot-size,var(--sd-size-eyebrow,.68em)); color:var(--sd-slot-fg,var(--sd-muted,#6b7280));
  font-family:var(--sd-slot-font,var(--sd-mono,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace));
  letter-spacing:.08em; }
.sd-slide-header{ top:24px; right:32px; text-transform:uppercase; }
.sd-slide-footer{ bottom:24px; left:32px; }
/* nowrap: the pagination is shrink-to-fit. The image export writes its measured width inline
   (64.9453px against 64.9792px live, measured 2026-11-19), a hair too narrow for the three
   spans, and "1 / 3" then broke after the slash. */
.sd-slide-pagination{ bottom:24px; right:32px; white-space:nowrap; }
/* The sender is a brand element, not a metadata eyebrow — it shares the slots' layer and
   margin, deliberately not their mono/tracked voice. Sits above the pagination because
   bottom-right is taken; the theme overrides position and size anyway. */
.sd-slide-sender{ position:absolute; z-index:4; right:32px; bottom:56px;
  font-size:var(--sd-slot-size,var(--sd-size-eyebrow,.68em));
  font-family:var(--sd-heading-font,var(--sd-font,inherit));
  color:var(--sd-slot-fg,var(--sd-fg,#111827)); }

/* cover-image: full-bleed background + readability scrim behind the content. */
.sd-layout-cover-image{ --sd-cover-fg:${COVER_FG_DEFAULT}; }
.sd-cover-media{ position:absolute; inset:0; width:100%; height:100%; object-fit:cover; z-index:0; }
/* Scrim: bottom-only, eased. The top band was dropped — a dark-over-photo
   gradient bands visibly at its upper edge; the header/footer get a local
   text-shadow instead (below), which can never band. The remaining bottom
   scrim (behind the title block) uses ~6% stops on a quadratic opacity ramp
   so the ramp itself stays banding-free. */
.sd-cover-scrim{ position:absolute; inset:0; z-index:1;
  background:var(--sd-scrim,linear-gradient(180deg,
    transparent 0%,transparent 48%,
    rgba(0,0,0,.05) 54%,rgba(0,0,0,.11) 60%,rgba(0,0,0,.19) 66%,
    rgba(0,0,0,.29) 72%,rgba(0,0,0,.40) 78%,rgba(0,0,0,.52) 84%,
    rgba(0,0,0,.64) 90%,rgba(0,0,0,.75) 96%,rgba(0,0,0,.82) 100%)); }
/* Slots over a full-bleed image carry their own shadow (the top scrim is gone).
   One soft shadow, not two — a tight second shadow doubled the glyph edge into a
   faint "ghost" ring over bright sky. */
.sd-layout-cover-image :is(.sd-slide-header,.sd-slide-footer,.sd-slide-pagination,.sd-slide-sender){
  text-shadow:0 2px 16px rgba(0,0,0,.8); }
.sd-layout-cover-image .sd-content{ position:relative; z-index:3; }

/* Bildplatz — ein DEKLARIERTER Mangel, nicht ein Fehler: gestrichelter Rahmen, der Rohtext
   klein und ruhig. Bewusst ohne Beschriftung: der Kern kennt keine i18n, und ein englisches
   Wort auf einer deutschen Folie waere schlimmer als gar keins. */
.sd-slide .sd-image-slot{ display:flex; align-items:center; justify-content:center;
  border:2px dashed currentColor; border-radius:8px; opacity:.55;
  padding:var(--sd-space-s,.75em); min-height:3em; }
.sd-slide .sd-image-slot pre{ font-family:var(--sd-mono,ui-monospace,SFMono-Regular,Menlo,monospace);
  font-size:.7em; white-space:pre-wrap; margin:0; background:none; padding:0; }
/* ── bars code block — static bar chart (md2html → bars.ts). The fill width is var(--sd-bar), a percentage
   of the largest value written on .sd-bar-fill; a width, not a scaleX, so the PNG export carries it.
   One grid for the whole block (rows are display:contents), so labels, tracks and values line up.
   A plain default: themes restyle these classes and the variant class sd-bar-<name> on the row. ── */
.sd-slide .sd-bars{ display:grid; grid-template-columns:minmax(0,max-content) minmax(0,1fr) max-content;
  column-gap:var(--sd-space-s,.75em); row-gap:var(--sd-space-xs,.5em); align-items:center; }
.sd-slide .sd-bar-row{ display:contents; }
.sd-slide .sd-bar-track{ display:block; height:.9em; border-radius:4px; overflow:hidden;
  background:color-mix(in srgb,var(--sd-fg) 10%,transparent); }
.sd-slide .sd-bar-fill{ display:block; height:100%; width:var(--sd-bar,0%); background:var(--sd-accent); border-radius:inherit; }
.sd-slide .sd-bar-value{ font-variant-numeric:tabular-nums; text-align:right; }
`;
