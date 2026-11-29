import mermaid from "mermaid";
import type { HostDocument } from "./host-document";
import { renderMarkdown, deckHeadingShift, fromBase64Utf8 } from "../pure/render/md2html";
import { computeFit } from "../pure/layout/fit";
import { shouldCenterCompose } from "../pure/layout/compose";
import { collectWarnings, collectDeckWarnings, WARNING_SEVERITY, type Warning, type SlideWarning } from "../pure/constraints/engine";
import { deckCss } from "../pure/deck-css";
import { geometryFor } from "../pure/geometry";
import { resolveTheme, mermaidConfig, type ThemeRegistry } from "../pure/presets";
import { wantsCover, type SlideDeck } from "../pure/slide-model";
import type { ZoneKind } from "../pure/directives";
import { createIsolatedDeckIframe } from "./iframe-host";
import { mermaidVarsFromDocument } from "./theme-tokens";

let mermaidSeq = 0;

/** Replace an element's children from an HTML/SVG string without using innerHTML:
 *  parse the string, then import the resulting nodes into the element's own
 *  document. Native DOM + realm-safe (the iframe content lives in a different
 *  realm than the plugin, so Obsidian's DOM helpers can't be used here). */
function setHtml(el: HTMLElement, html: string): void {
  const ownerDoc = el.ownerDocument;
  const parsed = new DOMParser().parseFromString(html, "text/html");
  el.replaceChildren(...Array.from(parsed.body.childNodes, (n) => ownerDoc.importNode(n, true)));
}

/** Die Nummern der Layouts agenda und threads als echte Spans statt `::before{content:counter()}`.
 *  Grund: der PNG-Export des Abnehmers (modern-screenshot 4.7.0) entfernt in `copyPseudoClass` jedes
 *  `counter(...)` aus `content`, die Nummern fehlten im Bild, während die Vorschau sie zeigte.
 *  Zweistellig und je Liste fortlaufend wie `decimal-leading-zero`; native DOM-API, läuft in jedem Realm.
 *  Exported for the seam (Fake-Doc-Test in tests/dom/item-numbers.test.ts). */
export function addItemNumbers(doc: HostDocument, scope: HTMLElement, layout: string): void {
  if (layout !== "agenda" && layout !== "threads") return;
  for (const ol of Array.from(scope.querySelectorAll("ol"))) {
    let n = 0;
    for (const li of Array.from(ol.children)) {
      if (li.tagName !== "LI") continue;
      n++;
      const num = doc.createElement("span");
      num.className = "sd-item-num";
      num.textContent = String(n).padStart(2, "0");
      li.insertBefore(num, li.firstChild);
    }
  }
}

/** Exported for the seam: the slots are the one part of rendering that is pure
 *  string-to-element, so it can be proven against a four-method fake document. */
export function appendSlots(doc: HostDocument, box: HTMLElement, deck: SlideDeck, slideIndex: number): void {
  const d = deck.directives;
  const make = (cls: string, text: string) => {
    const el = doc.createElement("div");
    el.className = cls;
    el.textContent = text;
    box.appendChild(el);
  };
  if (d.header) make("sd-slide-header", d.header);
  if (d.footer) make("sd-slide-footer", d.footer);
  if (d.sender) make("sd-slide-sender", d.sender);
  if (d.paginate) {
    // Number, separator and total are separate spans so a theme can style them apart
    // (e.g. the current number in the accent colour). textContent stays "N / M".
    const pagination = doc.createElement("div");
    pagination.className = "sd-slide-pagination";
    const part = (cls: string, text: string) => {
      const span = doc.createElement("span");
      span.className = cls;
      span.textContent = text;
      pagination.appendChild(span);
    };
    part("sd-page-current", String(slideIndex + 1));
    part("sd-page-sep", " / ");
    part("sd-page-total", String(deck.slides.length));
    box.appendChild(pagination);
  }
}

/** Diagram source of a `.sd-mermaid` slot (written by `toBase64Utf8` in md2html). */
export function mermaidSourceOf(slot: HTMLElement): string {
  return fromBase64Utf8(slot.dataset.src ?? "");
}

async function renderMermaidSlots(scope: HTMLElement, slideIndex: number, warnings: Warning[]): Promise<void> {
  const slots = Array.from(scope.querySelectorAll<HTMLElement>(".sd-mermaid"));
  for (let i = 0; i < slots.length; i++) {
    const src = mermaidSourceOf(slots[i]);
    try {
      const renderId = `sd-mm-${mermaidSeq++}`;
      const { svg } = await mermaid.render(renderId, src);
      setHtml(slots[i], svg);
      // mermaid injects an inline max-width on the <svg> that caps it small and
      // overrides the stylesheet — drop it so the media-cell CSS (width/height:100%)
      // can scale the diagram to fill its area.
      const svgEl = slots[i].querySelector("svg");
      svgEl?.style.removeProperty("max-width");
      // Centre the diagram in its media cell. This was xMidYMin ("top-align"), which
      // pins the diagram to the top edge: whenever the cell is taller than the diagram's
      // aspect ratio needs — the normal case for a wide diagram on a 16:9 slide — all the
      // slack collects underneath and the slide reads as unbalanced. A theme cannot correct
      // it, because preserveAspectRatio is an SVG attribute and CSS does not reach it.
      svgEl?.setAttribute("preserveAspectRatio", "xMidYMid meet");
    } catch {
      slots[i].textContent = "⚠ Mermaid error";
      warnings.push({ slideIndex, kind: "mermaid-error", severity: WARNING_SEVERITY["mermaid-error"], message: "Mermaid diagram failed to parse" });
    }
  }
}

export async function renderDeckToContainer(
  doc: HostDocument, container: HTMLElement, deck: SlideDeck, resolveEmbed: (r: string) => string | null,
  registry: ThemeRegistry,
): Promise<Warning[]> {
  const geo = geometryFor(deck.directives.aspect);
  const entry = resolveTheme(registry, deck.directives.theme);
  const minScale = deck.directives.minFontPx / entry.baseFontPx;
  const warnings: Warning[] = [];
  warnings.push(...collectDeckWarnings(deck, registry));
  container.replaceChildren();
  // Mermaid inlines colours into its SVG — CSS custom properties can't reach it, so the
  // theme has to be handed over as themeVariables. A built-in carries them from its token
  // record; a user .css has no record, so its tokens are resolved out of the emptied
  // container's own cascade. Only a theme that declares none of them keeps the named theme.
  // `mermaidPinned` bricht das ab: nennt die Theme-Datei ein Mermaid-Grundthema selbst, ist
  // das eine Wahl des Autors und schlägt die aus Tokens abgeleiteten Farben. Ohne diese Zeile
  // würde die 0.6.0-Ableitung genau die Angabe überstimmen, die es dafür schon gab.
  // Die Sonde nur fahren, wenn ihr Ergebnis gebraucht wird: sie haengt einen Knoten in den
  // gerade geleerten Container und wieder heraus — billig, aber nicht umsonst.
  const brauchtAbleitung = !entry.mermaidVars && !entry.mermaidPinned;
  const derived = brauchtAbleitung ? mermaidVarsFromDocument(doc, container) : undefined;
  mermaid.initialize({ startOnLoad: false, ...mermaidConfig(entry, derived) });

  // A deck without any `#` reads its highest heading level as the title. Computed ONCE over
  // every region of every slide: per slide, a `##` subtitle in a deck full of `#` titles would
  // turn into a title of its own.
  const headingShift = deckHeadingShift(deck.slides.flatMap((s) => s.regions));

  // Pass 1 — build every slide's DOM (native createElement; runs in any realm).
  const built: { box: HTMLElement; inner: HTMLElement; slide: SlideDeck["slides"][number]; renderWarnings: SlideWarning[] }[] = [];
  for (const slide of deck.slides) {
    const box = doc.createElement("div");
    const modClasses = slide.modifiers.map((m) => `sd-mod-${m}`).join(" ");
    box.className = `sd-slide sd-layout-${slide.layout}${modClasses ? " " + modClasses : ""}`;
    box.style.setProperty("--sd-w", `${geo.width}px`);
    box.style.setProperty("--sd-h", `${geo.height}px`);
    const inner = doc.createElement("div");
    inner.className = "sd-content";
    box.appendChild(inner);
    const renderWarnings: SlideWarning[] = [];
    const zonePlaces = slide.zones ? placeZones(slide.zones) : null;
    slide.regions.forEach((region, i) => {
      const r = renderMarkdown({ markdown: region, resolveEmbed, headingShift });
      const regionEl = doc.createElement("div");
      regionEl.className = "sd-region";
      setHtml(regionEl, r.html); // self-generated controlled core HTML (parsed, not innerHTML)
      renderWarnings.push(...r.warnings);
      if (zonePlaces) {
        // zones: regions[0] is the header (dropped when empty), the others go to their grid cell
        if (i === 0) {
          if (!region.trim()) return;
          regionEl.classList.add("sd-region-title");
        } else {
          const z = zonePlaces.cells[i - 1];
          const row0 = slide.regions[0].trim() ? 2 : 1;
          regionEl.classList.add("sd-zone", z.half === 0 ? "sd-zone-col" : "sd-zone-cell");
          regionEl.style.setProperty("grid-column", String(z.col + 1));
          regionEl.style.setProperty("grid-row", z.half === 0 ? `${row0} / span 2` : String(row0 + z.half - 1));
        }
      }
      inner.appendChild(regionEl);
    });
    if (zonePlaces) inner.style.setProperty("--sd-zone-cols", String(zonePlaces.cols));
    // Slide Deck HTML: references. A `> [!ref]` callout (also `refs`, `cite`, `source`) anywhere on
    // the slide moves to one band at the bottom of the content area, the same place on every slide;
    // pass 2 shrinks the content area by its height, so text, columns and figures make room for it.
    const refCallouts = Array.from(inner.querySelectorAll<HTMLElement>(":is(.sd-callout-ref,.sd-callout-refs,.sd-callout-cite,.sd-callout-source)"));
    if (refCallouts.length > 0) {
      const refs = doc.createElement("div");
      refs.className = "sd-refs";
      for (const c of refCallouts) {
        const body = c.querySelector(".sd-callout-body");
        if (body) while (body.firstChild) refs.appendChild(body.firstChild);
        const region = c.parentElement;
        c.remove();
        if (region?.classList.contains("sd-region") && !region.textContent?.trim() && region.childElementCount === 0) region.remove();
      }
      box.appendChild(refs);
      box.classList.add("sd-has-refs");
    }
    collectCaptions(doc, inner);
    // Multi-column: hoist a leading h1/h2 out of the first column so it spans all columns.
    if (slide.layout === "two-column" || slide.layout === "columns-3") {
      const firstRegion = inner.querySelector(".sd-region");
      const first = firstRegion?.firstElementChild;
      if (first && (first.tagName === "H1" || first.tagName === "H2")) {
        const titleEl = doc.createElement("div");
        titleEl.className = "sd-region sd-region-title";
        titleEl.appendChild(first); // moves the node
        inner.insertBefore(titleEl, firstRegion);
        // If the heading was the region's only content (a title-only first region, e.g.
        // "# Title" then two <!-- column --> splits), drop the now-empty region so it does
        // not occupy a phantom grid cell and stagger the columns diagonally.
        if (firstRegion && !firstRegion.textContent?.trim() && firstRegion.childElementCount === 0) firstRegion.remove();
      }
    }
    // cover: pull the first image out into a full-bleed background layer + scrim. Asked
    // through `wantsCover` so the built-in layout and the `cover` modifier reach it alike.
    const cover = wantsCover(slide);
    if (cover) {
      // Slide Deck HTML: a video can be the cover too (same element type, same attributes).
      const img = inner.querySelector<HTMLElement>(":is(img,video):not(.sd-embed-sized)");
      if (img) {
        const media = doc.createElement(img.tagName.toLowerCase() === "video" ? "video" : "img");
        // keep src, video options (controls, loop, muted…) and data-* (a molecule's data-mol…), so the
        // export can still make it live; the layout classes are replaced by the cover class
        for (const a of Array.from(img.attributes)) if (a.name !== "class" && a.name !== "style" && a.name !== "width" && a.name !== "height") media.setAttribute(a.name, a.value);
        media.className = "sd-cover-media";
        const scrim = doc.createElement("div");
        scrim.className = "sd-cover-scrim";
        img.remove();
        box.insertBefore(scrim, inner);
        box.insertBefore(media, scrim);
      } else {
        box.classList.add("sd-cover-empty"); // center the title instead of bottom-anchoring it
        renderWarnings.push({ kind: "cover-no-image", message: "cover slide has no image — rendering title only." });
      }
    }
    // Media-bearing single-column slides: mark so the media cell fills the
    // remaining vertical space (CSS .sd-has-media) — fill/centering is then
    // independent of raster decode timing. cover-image (above) uses its image
    // as a background layer, not an in-flow media block.
    if (
      !cover &&
      slide.regions.length === 1 &&
      inner.querySelector(".sd-region > p > :is(img,video).sd-embed:not(.sd-embed-sized):only-child, .sd-region > :is(img,video).sd-embed:not(.sd-embed-sized), .sd-region > .sd-mermaid")
    ) {
      inner.classList.add("sd-has-media");
      // Obsidian ![[embeds]] render as a bare <img> directly under .sd-region (no
      // <p>); wrap each in a cell so it shares the same fill structure as the
      // <p>-wrapped markdown ![](…) images.
      for (const img of Array.from(inner.querySelectorAll(".sd-region > :is(img,video).sd-embed:not(.sd-embed-sized)"))) {
        const cell = doc.createElement("div");
        cell.className = "sd-media-cell";
        img.parentNode?.insertBefore(cell, img);
        cell.appendChild(img);
      }
    }
    // Multi-region slides: the marker goes on the bearing REGION instead. Without it a
    // column's media has no bounded height at all — it grew past the slide edge and over
    // the footer. Deliberately a second path rather than a generalisation of the branch
    // above: that one governs every single-region deck already in the wild.
    if (!cover && slide.regions.length > 1) {
      for (const region of Array.from(inner.querySelectorAll<HTMLElement>(".sd-region"))) {
        if (!region.querySelector(":scope > p > :is(img,video).sd-embed:not(.sd-embed-sized):only-child, :scope > :is(img,video).sd-embed:not(.sd-embed-sized), :scope > .sd-mermaid")) continue;
        region.classList.add("sd-has-media");
        for (const img of Array.from(region.querySelectorAll(":scope > :is(img,video).sd-embed:not(.sd-embed-sized)"))) {
          const cell = doc.createElement("div");
          cell.className = "sd-media-cell";
          img.parentNode?.insertBefore(cell, img);
          cell.appendChild(img);
        }
      }
    }
    addItemNumbers(doc, inner, slide.layout);
    appendSlots(doc, box, deck, slide.index);
    await renderMermaidSlots(inner, slide.index, warnings);
    container.appendChild(box);
    built.push({ box, inner, slide, renderWarnings });
  }

  // Fonts must be decoded before measuring (KaTeX glyph metrics shift scrollHeight).
  await doc.fonts.ready;

  // Slide Deck HTML: images (data URLs) are decoded before measuring, otherwise a sized image (|250)
  // still has no height and an overfull slide is not seen as overfull.
  await Promise.all(Array.from(container.querySelectorAll("img")).map((i) => i.decode().catch(() => undefined)));

  // Pass 2 — measure the padded content area and bake one shared scale per slide.
  for (const { box, inner, slide, renderWarnings } of built) {
    roundToPixels(inner);
    // references band: reserve its height (CSS: .sd-has-refs > .sd-content) before measuring
    const refsEl = box.querySelector<HTMLElement>(":scope > .sd-refs");
    if (refsEl) box.style.setProperty("--sd-refs-h", `${Math.ceil(refsEl.getBoundingClientRect().height)}px`);
    if (box.querySelector(".sd-caption-pending")) await reserveCaptions(box, inner);
    const contentHeight = inner.scrollHeight;
    const clientHeight = inner.clientHeight;
    // Natural content span = vertical extent of .sd-content's children. scrollHeight
    // equals clientHeight on a height:100% box, so it cannot tell a sparse slide from
    // a full one; the children's bounding boxes can. Measured before the transform.
    const innerTop = inner.getBoundingClientRect().top;
    let contentBottom = innerTop;
    for (const child of Array.from(inner.children)) {
      contentBottom = Math.max(contentBottom, child.getBoundingClientRect().bottom);
    }
    const naturalHeight = contentBottom - innerTop;
    // Proactive heads-up, well below the hard overflow floor (fit.overflow): a slide
    // already this full is one edit away from tipping over. Console-only — no badge,
    // no auto-fix; the author decides whether to condense.
    if (clientHeight > 0 && naturalHeight / clientHeight > 0.85) {
      const pct = Math.round((naturalHeight / clientHeight) * 100);
      console.warn(`[slide-deck] Folie ${slide.index + 1} läuft voll (${pct}% der Content-Höhe) — compact-Modifier erwägen.`);
    }
    let fit = computeFit(
      { contentWidth: inner.scrollWidth, contentHeight },
      { width: inner.clientWidth, height: clientHeight },
      minScale,
    );
    inner.style.setProperty("transform", `scale(${fit.scale})`); // dynamic per-slide fit; origin is in .sd-content CSS
    if (fit.scale < 1) fit = zoomOutToFill(inner, clientHeight, fit, minScale);
    const composable = slide.layout === "default" || slide.layout === "two-column" || slide.layout === "columns-3";
    if (composable && shouldCenterCompose(naturalHeight, clientHeight, fit)) {
      box.classList.add("sd-compose-center");
    }
    if (fit.scale === 1) snapToPixel(box, inner);
    if (box.querySelector(".sd-caption-pending")) placeCaptions(box, inner, fit.scale);
    const slideWarnings = collectWarnings(slide, renderWarnings, fit);
    // Colour by severity, never by kind: an `info` warning reports a name the core does not
    // know but passed through — the documented way a theme adds its own layouts and
    // modifiers. Flagging that amber marks the supported extension path as a defect.
    if (slideWarnings.some((w) => w.severity === "error")) box.classList.add("sd-slide-warn");
    else if (slideWarnings.some((w) => w.severity === "warn")) box.classList.add("sd-slide-warn-soft");
    warnings.push(...slideWarnings);
  }
  return warnings;
}

/** Slide Deck HTML: `zones` layout. Columns are filled left to right: a `colonne` takes a whole column
 *  (half 0); a `quadrant` opens a column at the top (half 1) and the next quadrant, if it follows
 *  directly, goes under it (half 2). */
export function placeZones(kinds: readonly ZoneKind[]): { cols: number; cells: { col: number; half: 0 | 1 | 2 }[] } {
  const cells: { col: number; half: 0 | 1 | 2 }[] = [];
  let cols = 0;
  let open = -1; // column whose bottom half is still free
  for (const k of kinds) {
    if (k === "cell" && open >= 0) { cells.push({ col: open, half: 2 }); open = -1; continue; }
    if (k === "cell") { cells.push({ col: cols, half: 1 }); open = cols; }
    else { cells.push({ col: cols, half: 0 }); open = -1; }
    cols++;
  }
  return { cols: Math.max(cols, 1), cells };
}

/** Slide Deck HTML: figure captions. A `> [!caption]` callout (also `legend`) becomes the caption of a
 *  figure of the slide: `> [!caption] 2` the 2nd figure in note order, no number the figure just before
 *  it in the note (else the first one). A sized image (`|250`) gets it in the text flow, right under it;
 *  any other figure gets it laid out in pass 2, right under the painted image, the figure giving up the
 *  caption's height. On a cover image or a panel image whose height the theme pins, the caption is a
 *  band over the bottom of the image instead. With no figure on the slide it stays as a small paragraph. */
const CAPTION_GAP = 6;
function collectCaptions(doc: HostDocument, inner: HTMLElement): void {
  const callouts = Array.from(inner.querySelectorAll<HTMLElement>(":is(.sd-callout-caption,.sd-callout-legend)"));
  if (callouts.length === 0) return;
  const figs = Array.from(inner.querySelectorAll<HTMLElement>(":is(img,video).sd-embed"));
  figs.forEach((f, i) => f.setAttribute("data-fig", String(i + 1)));
  for (const c of callouts) {
    const label = c.querySelector(".sd-callout-label")?.textContent?.trim() ?? "";
    const n = /^\d+$/.test(label) ? Number(label) : 0;
    const before = figs.filter((f) => (f.compareDocumentPosition(c) & 4) !== 0); // 4 = c follows f
    const target = n > 0 ? figs[n - 1] : before[before.length - 1] ?? figs[0];
    const cap = doc.createElement("div");
    cap.className = "sd-caption";
    if (n === 0 && label && !/^(caption|legend)$/i.test(label)) {
      const lead = doc.createElement("strong");
      lead.textContent = `${label} `;
      cap.appendChild(lead);
    }
    const body = c.querySelector(".sd-callout-body");
    if (body) while (body.firstChild) cap.appendChild(body.firstChild);
    if (!target) { cap.classList.add("sd-caption-orphan"); c.replaceWith(cap); continue; }
    const region = c.parentElement;
    c.remove();
    if (region?.classList.contains("sd-region") && !region.textContent?.trim() && region.childElementCount === 0) region.remove();
    cap.setAttribute("data-for", target.getAttribute("data-fig") ?? "");
    if (target.classList.contains("sd-embed-sized")) {
      // in the text flow, inside a paragraph: only phrasing elements survive the slide's HTML round trip
      // (a <div> or <p> there is pushed out of the paragraph when the page is parsed again)
      const wrap = doc.createElement("span");
      wrap.className = "sd-fig-inline";
      const inl = doc.createElement("span");
      inl.className = "sd-caption sd-caption-inline";
      inl.setAttribute("data-for", cap.getAttribute("data-for") ?? "");
      Array.from(cap.childNodes).forEach((n, i) => {
        if (i > 0 && n.nodeType === 1 && (n as HTMLElement).tagName === "P") inl.appendChild(doc.createElement("br"));
        if (n.nodeType === 1 && (n as HTMLElement).tagName === "P") while (n.firstChild) inl.appendChild(n.firstChild);
        else inl.appendChild(n);
      });
      target.replaceWith(wrap);
      wrap.append(target, inl);
    } else {
      cap.classList.add("sd-caption-pending");
      inner.appendChild(cap);
    }
  }
}

function captionFigure(box: HTMLElement, cap: HTMLElement): HTMLElement | null {
  return box.querySelector<HTMLElement>(`:is(img,video)[data-fig="${cap.getAttribute("data-for") ?? ""}"]`);
}

/** Painted box of an image or video drawn with object-fit: contain (letterboxed inside its element). */
function paintedRect(el: HTMLElement): { left: number; top: number; right: number; bottom: number; width: number; height: number } {
  const r = el.getBoundingClientRect();
  const win = el.ownerDocument.defaultView;
  const fit = win ? win.getComputedStyle(el).objectFit : "";
  let nw = 0;
  let nh = 0;
  if (el.tagName === "IMG") { const im = el as HTMLImageElement; nw = im.naturalWidth; nh = im.naturalHeight; }
  else if (el.tagName === "VIDEO") {
    const v = el as HTMLVideoElement;
    nw = v.videoWidth; nh = v.videoHeight;
    const ar = /^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/.exec(el.style.getPropertyValue("aspect-ratio"));
    if ((!nw || !nh) && ar) { nw = Number(ar[1]); nh = Number(ar[2]); }
  }
  if (!nw || !nh || fit !== "contain") return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  const k = Math.min(r.width / nw, r.height / nh);
  const w = nw * k;
  const h = nh * k;
  const left = r.left + (r.width - w) / 2;
  const top = r.top + (r.height - h) / 2;
  return { left, top, right: left + w, bottom: top + h, width: w, height: h };
}

/** Pass 2, before the fit is measured: each figure gives up its caption's height. */
async function reserveCaptions(box: HTMLElement, inner: HTMLElement): Promise<void> {
  await Promise.all(Array.from(box.querySelectorAll("img")).map((i) => i.decode().catch(() => undefined)));
  // a video's painted size needs its metadata (or the aspect ratio the loader probed)
  await Promise.all(Array.from(box.querySelectorAll("video")).filter((v) => v.readyState < 1 && !v.style.getPropertyValue("aspect-ratio")).map((v) =>
    new Promise<void>((res) => { const win = box.ownerDocument.defaultView; const t = win ? win.setTimeout(res, 3000) : undefined; v.addEventListener("loadedmetadata", () => { if (win && t !== undefined) win.clearTimeout(t); res(); }, { once: true }); })));
  for (const cap of Array.from(box.querySelectorAll<HTMLElement>(".sd-caption-pending"))) {
    const fig = captionFigure(box, cap);
    if (!fig) { cap.classList.remove("sd-caption-pending"); cap.classList.add("sd-caption-orphan"); continue; }
    if (!inner.contains(fig)) { // cover image: band over its bottom
      cap.classList.add("sd-caption-overlay");
      box.appendChild(cap);
      const fw = fig.getBoundingClientRect().width;
      if (fw > box.getBoundingClientRect().width * 0.9) { // full-slide cover: the text sits on it too, so it makes room
        cap.style.setProperty("width", `${fw}px`);
        box.style.setProperty("--sd-cap-h", `${Math.ceil(cap.getBoundingClientRect().height) + 2 * CAPTION_GAP}px`); // band + gaps
        box.classList.add("sd-has-cover-cap");
      }
      continue;
    }
    const r = fig.getBoundingClientRect();
    cap.style.setProperty("width", `${r.width}px`);
    const room = Math.ceil(cap.getBoundingClientRect().height) + CAPTION_GAP;
    fig.style.setProperty("height", `calc(100% - ${room}px)`);
    // a theme that pins the figure's height (panel image) keeps it: caption over the image's bottom
    if (Math.abs(fig.getBoundingClientRect().height - r.height) < 1 && room > 2) {
      fig.style.removeProperty("height");
      cap.classList.add("sd-caption-overlay");
      box.appendChild(cap);
    }
  }
}

/** Pass 2, after the fit: put each caption right under its painted figure (in the content's own,
 *  unscaled coordinates, so it scales with the content), or as a band over the bottom of a cover image. */
function placeCaptions(box: HTMLElement, inner: HTMLElement, k: number): void {
  const win = box.ownerDocument.defaultView;
  const st = win?.getComputedStyle(inner);
  const innerIsBlock = !!st && (st.transform !== "none" || st.position !== "static");
  const bb = box.getBoundingClientRect();
  for (const cap of Array.from(box.querySelectorAll<HTMLElement>(".sd-caption-pending"))) {
    cap.classList.remove("sd-caption-pending");
    const fig = captionFigure(box, cap);
    if (!fig) continue;
    const p = paintedRect(fig);
    if (cap.classList.contains("sd-caption-overlay")) {
      // never lower than the content area's bottom (footer and page number live below it), and above
      // a references band that shares its width
      const padB = win ? parseFloat(win.getComputedStyle(box).paddingBottom) || 0 : 0;
      let bottom = Math.max(bb.bottom - p.bottom, padB);
      const refs = box.querySelector<HTMLElement>(":scope > .sd-refs");
      if (refs) { const rr = refs.getBoundingClientRect(); if (rr.right > p.left && rr.left < p.right) bottom = Math.max(bottom, bb.bottom - rr.top + CAPTION_GAP); }
      cap.style.setProperty("left", `${p.left - bb.left}px`);
      cap.style.setProperty("width", `${p.width}px`);
      cap.style.setProperty("bottom", `${bottom}px`);
      continue;
    }
    const fr = fig.getBoundingClientRect();
    if (innerIsBlock) {
      const ib = inner.getBoundingClientRect();
      cap.style.setProperty("left", `${(fr.left - ib.left) / k}px`);
      cap.style.setProperty("width", `${fr.width / k}px`);
      cap.style.setProperty("top", `${(p.bottom - ib.top) / k + CAPTION_GAP}px`);
    } else {
      box.appendChild(cap);
      cap.style.setProperty("left", `${fr.left - bb.left}px`);
      cap.style.setProperty("width", `${fr.width}px`);
      cap.style.setProperty("top", `${p.bottom - bb.top + CAPTION_GAP}px`);
    }
  }
}

/** Slide Deck HTML: line heights, margins and paddings given in em (or as a ratio) resolve to fractions
 *  of a pixel, so the blocks under them (text, coloured areas) start between two pixels: soft edges,
 *  and a 1 px jump between two slides of the same kind. Each such value is rounded to the nearest
 *  pixel and written inline, before the slide is measured. Whole-pixel values are left alone (theme
 *  rules that depend on --sd-fit stay live). Line height is only written on elements that hold text
 *  themselves: a container keeps its ratio, which its children inherit. */
function roundToPixels(inner: HTMLElement): void {
  const win = inner.ownerDocument.defaultView;
  if (!win) return;
  const props = ["margin-top", "margin-bottom", "padding-top", "padding-bottom", "row-gap", "column-gap"];
  // an element lays out lines itself when it holds text or inline elements directly
  const holdsText = (e: Element): boolean => Array.from(e.childNodes).some((n) =>
    n.nodeType === 3 ? (n.textContent ?? "").trim() !== "" : n instanceof win.HTMLElement && win.getComputedStyle(n).display.startsWith("inline"));
  const writes: [HTMLElement, string, number][] = [];
  for (const e of [inner, ...Array.from(inner.querySelectorAll<HTMLElement>("*"))]) {
    if (e.closest("svg, .sd-mermaid, .katex")) continue;
    const cs = win.getComputedStyle(e);
    // a word in another font (italic, bold, code) has other ascent/descent and stretches its line by a
    // fraction of a pixel: in running text, an inline element takes no part in the line height
    if (cs.display === "inline" && !e.closest(".katex, svg, .sd-mermaid") && !/^(IMG|VIDEO|SVG|BR)$/.test(e.tagName)) {
      const pd = e.parentElement ? win.getComputedStyle(e.parentElement).display : "";
      if (/^(block|list-item|table-cell|inline)$/.test(pd)) writes.push([e, "line-height", 0]);
      continue;
    }
    if (cs.display === "none" || cs.display.startsWith("inline") && cs.display !== "inline-block") continue;
    for (const p of holdsText(e) ? ["line-height", ...props] : props) {
      const v = cs.getPropertyValue(p);
      const n = parseFloat(v);
      // even a tiny fraction adds up over the lines of a list
      if (v.endsWith("px") && Math.abs(n - Math.round(n)) > 0.0005) writes.push([e, p, Math.round(n)]);
    }
  }
  // all values are read before any is written: a ratio line height read after its parent changed would differ
  for (const [e, p, n] of writes) e.style.setProperty(p, `${n}px`, "important");
  // an image given a width (|250) takes a fractional height from its ratio: round it (< 0.5 px of distortion)
  for (const img of Array.from(inner.querySelectorAll<HTMLElement>(":is(img,video).sd-embed-sized"))) {
    const h = img.getBoundingClientRect().height;
    if (h > 0 && Math.abs(h - Math.round(h)) > 0.0005) img.style.setProperty("height", `${Math.round(h)}px`, "important");
  }
  // display math takes the height of its glyphs: give it a whole number of pixels
  for (const m of Array.from(inner.querySelectorAll<HTMLElement>(".katex-block, .katex-display"))) {
    const h = m.getBoundingClientRect().height;
    if (Math.abs(h - Math.round(h)) > 0.0005) m.style.setProperty("min-height", `${parseFloat(win.getComputedStyle(m).height) + Math.ceil(h) - h}px`, "important");
  }
  // a coloured area sized by its text (a label pill) ends between two pixels: widen it to the next one
  for (const e of Array.from(inner.querySelectorAll<HTMLElement>("*"))) {
    if (e.closest("svg, .sd-mermaid, .katex, .sd-bars")) continue;
    const cs = win.getComputedStyle(e);
    if (cs.backgroundColor === "rgba(0, 0, 0, 0)" || cs.display.startsWith("inline") && cs.display !== "inline-block") continue;
    const w = e.getBoundingClientRect().width, pw = e.parentElement?.getBoundingClientRect().width ?? 0;
    // min-width counts the same box as the computed width (content or border box)
    if (Math.abs(w - Math.round(w)) > 0.0005 && pw - w > 1) e.style.setProperty("min-width", `${parseFloat(cs.width) + Math.ceil(w) - w}px`, "important");
  }
}

/** Slide Deck HTML: a vertically centred block (title, section, closing slides) lands on half pixels when
 *  the free space is odd, which blurs the edges of its flat colour areas. Taking twice
 *  the fraction (as a shorter box) lifts the centred block onto a whole pixel; if that does not move it
 *  (block not centred), the height is given back. Unscaled slides only: a scaled slide has fractional positions anyway. */
function snapToPixel(box: HTMLElement, inner: HTMLElement): void {
  const win = box.ownerDocument.defaultView;
  // the first block of the first region: a region can itself centre its content
  const first = inner.querySelector<HTMLElement>(":scope > .sd-region > *") ?? inner.querySelector<HTMLElement>(":scope > .sd-region");
  if (!first || !win) return;
  const top = (): number => first.getBoundingClientRect().top - box.getBoundingClientRect().top;
  const f = top() - Math.floor(top());
  if (f < 0.01 || f > 0.99) return;
  const h = parseFloat(win.getComputedStyle(inner).height) || 0;
  if (h <= 0) return;
  // a centred block moves up by half of what its box loses in height, a bottom-aligned one by all of it
  for (const d of [2 * f, f]) {
    inner.style.setProperty("height", `${h - d}px`);
    if (Math.abs(top() - Math.round(top())) <= 0.01) return;
  }
  inner.style.removeProperty("height");
}

/** Slide Deck HTML: shrink an overfull slide by zooming out, not by shrinking into the top-left
 *  corner. The content is laid out in a box 1/k larger and scaled by k, so it still fills the whole
 *  content area: zones anchored to an edge (the figure half of image-right/left, a title band) keep
 *  their place and size, and only the text gets smaller. The text rewraps on the wider box, so k is
 *  searched (largest k whose widened layout fits) between the plugin's own scale and 1.
 *  A theme that pins `transform:none` on a layout (title/closing slides) keeps the plain layout. */
function zoomOutToFill(inner: HTMLElement, height: number, fit: { scale: number; overflow: boolean }, minScale: number): { scale: number; overflow: boolean } {
  const width = inner.clientWidth;
  if (width <= 0 || height <= 0) return fit;
  const win = inner.ownerDocument.defaultView;
  if (win && win.getComputedStyle(inner).transform === "none") return fit;
  inner.classList.add("sd-fit-zoom"); // box-sizing:border-box — clientWidth/Height include a theme's padding
  // `--sd-fit` tells the theme the scale, so it can keep the slide header (eyebrow, title band,
  // subtitle) at its unscaled size: same pixels on every slide, only the body shrinks.
  const fits = (k: number): boolean => {
    inner.style.setProperty("--sd-fit", String(k));
    inner.style.setProperty("width", `${width / k}px`);
    inner.style.setProperty("height", `${height / k}px`);
    return inner.scrollHeight <= Math.ceil(height / k) + 1 && inner.scrollWidth <= Math.ceil(width / k) + 1;
  };
  // The plugin's own scale was measured without the widening and the header compensation: step
  // down from it until the widened layout fits (or the floor is reached).
  let lo = fit.scale;
  while (!fits(lo) && lo > minScale) lo = Math.max(minScale, lo - 0.02);
  if (!fits(lo)) {
    // Widening does not help (content that grows with the width, such as an image in the text
    // column): keep the plugin's own fit. A slide overflowing anyway keeps the widened layout at the
    // floor: its figure half and header at least stay in place.
    if (fit.overflow || lo <= minScale) { applyZoom(inner, lo); return { scale: lo, overflow: true }; }
    for (const p of ["width", "height", "--sd-fit"]) inner.style.removeProperty(p);
    inner.classList.remove("sd-fit-zoom");
    return fit;
  }
  let hi = 1;
  // ponytail: 7 halvings ≈ 0.5 % precision; each is one synchronous reflow of this slide only
  for (let i = 0; i < 7; i++) {
    const mid = (lo + hi) / 2;
    if (fits(mid)) lo = mid; else hi = mid;
  }
  // ponytail: the scale goes down in 5 % steps, so slides of similar density share the exact same text
  // size instead of 93.3 % here and 97.4 % there (a smaller scale always fits)
  const step = Math.floor(lo * 20) / 20;
  if (step >= minScale) lo = step;
  fits(lo);
  applyZoom(inner, lo);
  return { scale: lo, overflow: false };
}

/** Slide Deck HTML: the widened layout is brought back to the slide's size with CSS `zoom`, not a
 *  transform. A transform resamples the rendering: the header's bullet, text and band edges land a
 *  fraction of a pixel differently on every slide (k depends on the amount of text). With `zoom` the
 *  slide is laid out again at the final scale, so the header compensated by --sd-fit comes out on the
 *  same whole pixels everywhere. The neutral transform keeps .sd-content the containing block of
 *  absolutely placed children (captions). */
function applyZoom(inner: HTMLElement, k: number): void {
  inner.style.removeProperty("transform");
  inner.classList.add("sd-zoomed"); // CSS: transform:scale(1)
  inner.style.setProperty("zoom", String(k));
}

export async function buildIsolatedDeck(
  ownerDoc: HostDocument, deck: SlideDeck, resolveEmbed: (r: string) => string | null,
  registry: ThemeRegistry, customCss = "",
): Promise<{ slidesHtml: string[]; css: string; warnings: Warning[] }> {
  const css = deckCss(resolveTheme(registry, deck.directives.theme), customCss);
  const host = await createIsolatedDeckIframe(ownerDoc, { css, bodyHtml: "" });
  try {
    const warnings = await renderDeckToContainer(host.contentDoc, host.contentDoc.body, deck, resolveEmbed, registry);
    const slidesHtml = Array.from(host.contentDoc.querySelectorAll<HTMLElement>(".sd-slide")).map((el) => el.outerHTML);
    return { slidesHtml, css, warnings };
  } finally {
    host.dispose();
  }
}
