// Preview-only and print-only CSS, injected into the ISOLATED deck iframes (never the
// themed parent). Hardcoded colors mirror styles.css's var(..., fallback) values, because
// inside the iframe there are no Obsidian theme variables to resolve.

/** Stacking + card + overflow-stripe chrome for the live PREVIEW iframe only.
 *  Wraps slides as <div class="sd-deck-inner">…</div>. Warn classes ride inert in the
 *  serialized slidesHtml; without these rules (i.e. in export) they render nothing. */
export const PREVIEW_CHROME_CSS = `
body { margin: 0; }
/* Slide Deck HTML: the slides are tiles that wrap into as many columns as the pane holds. The pane
   sets the iframe width, the gap and the label size (in slide pixels) for its current zoom. */
.sd-deck-inner {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  gap: var(--sdx-gap, 48px);
  width: 100%;
}
.sdx-tile { position: relative; flex: none; cursor: pointer; }
/* Speaker notes under the slide (preview only), sized like the number label. */
.sdx-notes {
  width: 0; min-width: 100%; box-sizing: border-box; margin-top: calc(var(--sdx-label, 40px) * .5); padding: .4em .7em;
  font: var(--sdx-label, 40px)/1.4 system-ui, sans-serif; white-space: pre-wrap; color: #333;
  background: #fffbe6; border-left: calc(var(--sdx-label, 40px) * .3) solid #e0b400; border-radius: .3em;
}
.sdx-tile::before {
  content: attr(data-n); position: absolute; z-index: 10; left: 0; top: 0;
  font: 600 var(--sdx-label, 40px)/1.4 system-ui, sans-serif; padding: 0 .5em;
  color: #fff; background: rgba(0, 0, 0, .55); border-radius: 0 0 .4em 0; pointer-events: none;
}
/* Severity icon on the tile: ⛔ error (no-entry), ⚠ warning (triangle). Shape carries the meaning,
   not only the colour (WCAG 1.4.1). Sized like the number label. */
.sdx-tile[data-sev]::after {
  content: ""; position: absolute; z-index: 10; top: calc(var(--sdx-label, 40px) * .25); right: calc(var(--sdx-label, 40px) * .25);
  width: calc(var(--sdx-label, 40px) * 2.2); height: calc(var(--sdx-label, 40px) * 2.2);
  background: center / contain no-repeat; filter: drop-shadow(0 0 calc(var(--sdx-label, 40px) * .15) rgba(0,0,0,.35)); pointer-events: none;
}
.sdx-tile[data-sev="error"]::after { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Ccircle cx='12' cy='12' r='11' fill='%23d93025' stroke='%23fff' stroke-width='1.5'/%3E%3Crect x='5.5' y='10' width='13' height='4' rx='1' fill='%23fff'/%3E%3C/svg%3E"); }
.sdx-tile[data-sev="warn"]::after { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath d='M12 1.8 23 21.5H1Z' fill='%23f2b705' stroke='%23fff' stroke-width='1.5' stroke-linejoin='round'/%3E%3Crect x='10.8' y='8' width='2.4' height='7.5' rx='1' fill='%23222'/%3E%3Ccircle cx='12' cy='18.2' r='1.4' fill='%23222'/%3E%3C/svg%3E"); }
.sd-deck-inner .sd-slide {
  box-shadow: 0 6px 32px rgba(0, 0, 0, 0.22);
  outline: var(--sdx-hair, 4px) solid #d6d6d6;
  flex: none;
}
.sd-deck-inner .sd-slide-warn {
  box-shadow: inset 24px 0 0 0 #e5534b, 0 6px 32px rgba(0, 0, 0, 0.22);
}
.sd-deck-inner .sd-slide-warn-soft {
  box-shadow: inset 24px 0 0 0 #c98a00, 0 6px 32px rgba(0, 0, 0, 0.22);
}
`;

/** Print CSS for the PDF iframe. The iframe document contains ONLY slides, so no
 *  "hide everything else" hack is needed (unlike the old top-document printRootCss). */
export function PRINT_CSS(w: number, h: number): string {
  // print-color-adjust:exact forces the browser to render background colours and
  // images when printing. Without it, the slide's themed background (.sd-slide
  // { background:var(--sd-bg) }) is dropped unless the user ticks "Background
  // graphics" in the print dialog (off by default) — so a dark theme prints on a
  // white page and its light text washes out. exact makes every theme print true.
  return (
    `@page { size: ${w}px ${h}px; margin: 0; }\n` +
    `html, body { margin: 0; padding: 0; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }\n` +
    `.sd-slide { break-after: page; -webkit-print-color-adjust: exact; print-color-adjust: exact; }\n` +
    `.sd-slide:last-child { break-after: auto; }`
  );
}
