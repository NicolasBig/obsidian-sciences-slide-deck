import { Notice, Platform, type App, type TFile } from "obsidian";
import { domToCanvas } from "modern-screenshot";
import PptxGenJS from "pptxgenjs";
import { planSlide, type SlidePlan } from "./pptx-plan";
import { fillTemplate, templateHoldsText, type FilledSlide, type Picture } from "./pptx-template";
import { loadDeck } from "./adapter";
import { dataUrlToBytes } from "./vendor/kit/data-url";
import { buildIsolatedDeck } from "./vendor/deck-core/dom/render-dom";
import { createIsolatedDeckIframe, isolatedDeckHtml } from "./vendor/deck-core/dom/iframe-host";
import { PRINT_CSS } from "./vendor/deck-core/dom/chrome-css";
import { isDesktopPrintAvailable, printHtmlToPdf, PrintToPdfError } from "./vendor/kit-obsidian/print-to-pdf";
import { geometryFor } from "./vendor/deck-core/pure/geometry";
import { t } from "./i18n";
import type { DeckDirectives, SlideDeck } from "./vendor/deck-core/pure/slide-model";
import type { ThemeRegistry } from "./vendor/deck-core/pure/presets";
import { ensureDir } from "./vendor/kit/ensure-dir";
import { collectFontFaces } from "./vendor/kit/font-faces";
import type { StyleSheetSource } from "./vendor/kit/collect-css";
import { MOLECULE_STYLE_JS, moleculeLibrary, scriptSafe } from "./molecule";

/** Schriften, die Obsidian im Hauptdokument per `@font-face` laedt und die Themes beim Namen nennen (deck-core-Presets: `"Inter", system-ui, …`). */
export const HOST_FONT_FAMILIES: readonly string[] = ["Inter"];

/** Das eigene CSS des Nutzers mit Obsidians `@font-face`-Regeln fuer `HOST_FONT_FAMILIES` davor, fuer Vorschau, Messung und Export.
 *  Ohne sie faellt der Inter-Stack im isolierten Deck auf `system-ui`, und modern-screenshot setzt `system-ui` im foreignObject-Bild
 *  breiter als die Vorschau (Obsidian 1.15.1: 590,8 gegen 666,5 px); mit ihnen rendern Vorschau, Fit-Messung und PNG dieselbe Inter.
 *  Im PDF (Druckmodul und mobile HTML-Datei) sperrt die Policy (`font-src data:`) die `app:`-URL, dort bleibt es beim Rueckfall auf die
 *  Systemschrift; sie laeuft schmaler als Inter, die Fit-Messung bleibt also auf der sicheren Seite. */
export function withHostFonts(doc: StyleSheetSource, customCss: string): string {
  const { css } = collectFontFaces(doc, HOST_FONT_FAMILIES);
  return css === "" ? customCss : `${css}\n${customCss}`;
}

/** Apply an explicit theme override (the toolbar's ephemeral try-on) onto a loaded deck. */
function withTheme(deck: SlideDeck, themeOverride?: string): SlideDeck {
  return themeOverride ? { ...deck, directives: { ...deck.directives, theme: themeOverride } } : deck;
}

/** Content-Security-Policy der losen Datei des mobilen PDF-Exports. Die Datei liegt im Vault und
 *  wird vom Betriebssystem geoeffnet, ohne den `sandbox`-Rahmen des Desktop-Pfads; Skripte aus der
 *  Notiz (`html: true` im Markdown-Weg, kein Sanitizer) liefen dort. `default-src 'none'` sperrt
 *  Skripte, Rahmen und Verbindungen; Stile, `data:`-Bilder und -Schriften bleiben (Deck-CSS, KaTeX,
 *  Mermaid-SVG). Fernbilder ueber https bleiben erlaubt: ein Bild fuehrt nichts aus, und die Vorschau
 *  laedt sie im eigenen Deck bewusst (Smoke V11). */
export const MOBILE_EXPORT_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data: blob: https:; font-src data:; base-uri 'none'; form-action 'none'";

/** Die lose Datei des mobilen PDF-Exports: der Assembler des Kerns, der die Policy
 *  (`MOBILE_EXPORT_CSP`) selbst hinter das charset-meta setzt. */
export function mobileDeckHtml(opts: { css: string; bodyHtml: string; extraCss?: string }): string {
  return isolatedDeckHtml({ ...opts, contentSecurityPolicy: MOBILE_EXPORT_CSP });
}

/** Mobile PDF path (letterhead pattern): window.print() is a no-op in the Obsidian
 *  mobile WebView, so write the self-contained deck HTML into the vault and hand it
 *  to the OS via openWithDefaultApp — the user prints/shares it to PDF from there. */
async function exportDeckHtmlAndOpen(app: App, file: TFile | null, slidesHtml: string[], css: string, geo: { width: number; height: number }, exportFolder: string, pageCss = PRINT_CSS(geo.width, geo.height), suffix = ""): Promise<void> {
  const adapter = app.vault.adapter;
  const base = file?.basename ?? "deck";
  const root = exportFolder.replace(/\/+$/, "") || "Slide-Deck-Export";
  await ensureDir(adapter, root);
  const path = `${root}/${base}${suffix}.html`;
  await adapter.write(path, mobileDeckHtml({ css, bodyHtml: slidesHtml.join(""), extraCss: pageCss }));
  const open = (app as unknown as { openWithDefaultApp?: (p: string) => Promise<void> }).openWithDefaultApp;
  if (typeof open === "function") { try { await open.call(app, path); } catch { /* fall through to the path notice */ } }
  new Notice(t("notice.pdfOpened", path));
}

/** Rueckfall des Desktop-Exports: den isolierten iframe ueber den Druckdialog des Systems drucken.
 *  `allow-modals` braucht `contentWindow.print()` an einem Rahmen mit `sandbox`. */
async function printViaIframe(doc: Document, win: Window, slidesHtml: string[], css: string, geo: { width: number; height: number }, pageCss = PRINT_CSS(geo.width, geo.height)): Promise<void> {
  const host = await createIsolatedDeckIframe(doc, { css, extraCss: pageCss, bodyHtml: slidesHtml.join(""), width: geo.width, sandbox: "allow-same-origin allow-modals" });
  const frameWin = host.iframe.contentWindow;
  let done = false;
  let safetyTimer: ReturnType<typeof win.setTimeout> | undefined;
  const cleanup = () => {
    if (done) return;
    done = true;
    if (safetyTimer !== undefined) win.clearTimeout(safetyTimer);
    frameWin?.removeEventListener("afterprint", cleanup);
    host.dispose();
  };
  // afterprint fires on the printed window — the iframe's own contentWindow, not the parent.
  frameWin?.addEventListener("afterprint", cleanup);
  win.setTimeout(() => { try { frameWin?.print(); } catch { new Notice(t("notice.printFailed")); cleanup(); } }, 200);
  safetyTimer = win.setTimeout(cleanup, 60000);
}

/** Legt `<Exportordner>/<Notizname>.<ext>` an (Ordner bei Bedarf) und liefert den Pfad. */
async function writeExportFile(app: App, file: TFile | null, exportFolder: string, ext: "pdf", bytes: Uint8Array, suffix = ""): Promise<string> {
  const adapter = app.vault.adapter;
  const root = exportFolder.replace(/\/+$/, "") || "Slide-Deck-Export";
  await ensureDir(adapter, root);
  const path = `${root}/${file?.basename ?? "deck"}${suffix}.${ext}`;
  await adapter.writeBinary(path, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  return path;
}

/** `mobile` waehlt zwischen den Zweigen (lose HTML-Datei oder Desktop-Druck: Kit-Druckmodul, sonst Druck des iframe); `printer` ersetzt das Kit-Modul in Tests und im GUI-Smoke; der
 *  Vorgabewert ist die Plattform, nur der GUI-Smoke (PD1) gibt ihn vor, weil `emulateMobile` `Platform.isDesktopApp` nicht aendert. */
export async function exportPdf(app: App, doc: Document, win: Window, file: TFile | null, registry: ThemeRegistry, defaults?: Partial<DeckDirectives>, customCss = "", themeOverride?: string, exportFolder = "Slide-Deck-Export", mobile = !Platform.isDesktopApp, printer: typeof printHtmlToPdf = printHtmlToPdf, handout = false): Promise<void> {
 try {
  const loaded = await loadDeck(app, file, defaults, { registry, themeKey: themeOverride });
  if (!loaded || loaded.deck.slides.length === 0) { new Notice(t("notice.noActiveNote")); return; }
  const deck = withTheme(loaded.deck, themeOverride);
  const geo = geometryFor(deck.directives.aspect);
  new Notice(t("notice.exporting"));
  const built = await buildIsolatedDeck(doc, deck, loaded.resolveEmbed, registry, withHostFonts(doc, customCss));
  const { css } = built;
  // Handout: one A4 page per slide, the slide on top and its speaker notes under it.
  const slidesHtml = handout ? handoutPages(built.slidesHtml, deck.slides.map((s) => s.speakerNotes ?? "")) : built.slidesHtml;
  const pageCss = handout ? handoutCss(geo.width, geo.height) : PRINT_CSS(geo.width, geo.height);
  const suffix = handout ? " (notes)" : "";
  if (mobile) { await exportDeckHtmlAndOpen(app, file, slidesHtml, css, geo, exportFolder, pageCss, suffix); return; }
  // Desktop: das Kit-Druckmodul schreibt das PDF ohne Dialog in den Exportordner. `@page { size: <Canvas>px }` aus PRINT_CSS bestimmt die
  // Seite (das Modul druckt mit `preferCSSPageSize`), die Policy-Datei ist dieselbe wie im mobilen Weg. Scheitert der Druck, bleibt der alte Weg.
  if (isDesktopPrintAvailable()) {
    try {
      const html = mobileDeckHtml({ css, bodyHtml: slidesHtml.join(""), extraCss: pageCss });
      const bytes = await printer(doc, html, { pageSize: "A4", printBackground: true });
      const path = await writeExportFile(app, file, exportFolder, "pdf", bytes, suffix);
      new Notice(t("notice.pdfSaved", path));
      return;
    } catch (e) {
      if (!(e instanceof PrintToPdfError)) throw e;
      new Notice(t("notice.printModuleFailed", e.kind));
    }
  }
  await printViaIframe(doc, win, slidesHtml, css, geo, pageCss);
 } catch (e) { new Notice(t("notice.exportFailed", String(e))); }
}

/** Handout page width in CSS px: A4 (210 mm) less two 15 mm margins, at 96 px per inch. */
const HANDOUT_W = Math.floor((180 / 25.4) * 96);
/** A4 portrait pages; the slide keeps its own layout and is only scaled down (transform, not zoom, so its text
 *  wraps exactly as on screen). */
export function handoutCss(w: number, h: number): string {
  const k = HANDOUT_W / w;
  return (
    `@page { size: A4 portrait; margin: 15mm; }\n` +
    `html, body { margin: 0; padding: 0; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }\n` +
    `.sdx-h { break-after: page; } .sdx-h:last-child { break-after: auto; }\n` +
    `.sdx-h-slide { width: ${HANDOUT_W}px; height: ${Math.ceil(h * k)}px; overflow: hidden; outline: 1px solid #ccc; }\n` +
    `.sdx-h-slide > .sd-slide { transform: scale(${k}); transform-origin: 0 0; }\n` +
    `.sdx-h-n { font: 10pt/1.2 system-ui, sans-serif; color: #888; margin: 8px 0 4px; }\n` +
    `.sdx-h-notes { font: 12pt/1.45 system-ui, sans-serif; color: #111; white-space: pre-wrap; }`
  );
}
export function handoutPages(slidesHtml: string[], notes: string[]): string[] {
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return slidesHtml.map((html, i) =>
    `<section class="sdx-h"><div class="sdx-h-slide">${html}</div><div class="sdx-h-n">${i + 1} / ${slidesHtml.length}</div>` +
    `<div class="sdx-h-notes">${esc(notes[i] ?? "")}</div></section>`);
}

/** Render every slide of the note to PNG bytes (shared by the image and PPTX exports). */
async function slidePngs(app: App, doc: Document, file: TFile | null, registry: ThemeRegistry, defaults: Partial<DeckDirectives> | undefined, scale: number, customCss: string, themeOverride?: string, pick?: (deck: SlideDeck) => Promise<(i: number) => boolean>): Promise<{ deck: SlideDeck; geo: { width: number; height: number }; pngs: (Uint8Array | undefined)[]; resolveEmbed: (ref: string) => string | null } | null> {
  const loaded = await loadDeck(app, file, defaults, { registry, themeKey: themeOverride });
  if (!loaded || loaded.deck.slides.length === 0) { new Notice(t("notice.noActiveNote")); return null; }
  const deck = withTheme(loaded.deck, themeOverride);
  const geo = geometryFor(deck.directives.aspect);
  new Notice(t("notice.exporting"));
  const { slidesHtml, css } = await buildIsolatedDeck(doc, deck, loaded.resolveEmbed, registry, withHostFonts(doc, customCss));
  const host = await createIsolatedDeckIframe(doc, { css, bodyHtml: slidesHtml.join(""), width: geo.width });
  try {
    const slides = Array.from(host.contentDoc.querySelectorAll<HTMLElement>(".sd-slide"));
    const view = host.contentDoc.defaultView;
    const pngs: (Uint8Array | undefined)[] = [];
    const wanted = pick ? await pick(deck) : () => true;
    for (const [i, slide] of slides.entries()) {
      if (!wanted(i)) { pngs.push(undefined); continue; }
      // modern-screenshot's backgroundColor option fills the canvas AND forces
      // `background-color !important` on the cloned root. Passing the slide's own
      // computed --sd-bg keeps the theme background (a hardcoded "#fff" would paint
      // every theme white); fall back to white only if the slide is transparent.
      const slideBg = view ? view.getComputedStyle(slide).backgroundColor : "";
      const backgroundColor = slideBg && slideBg !== "rgba(0, 0, 0, 0)" && slideBg !== "transparent" ? slideBg : "#fff";
      const canvas = await domToCanvas(slide, { width: geo.width, height: geo.height, scale, backgroundColor });
      pngs.push(dataUrlToBytes(canvas.toDataURL("image/png")));
    }
    return { deck, geo, pngs, resolveEmbed: loaded.resolveEmbed };
  } finally { host.dispose(); }
}

export async function exportImages(app: App, doc: Document, win: Window, file: TFile | null, registry: ThemeRegistry, defaults?: Partial<DeckDirectives>, scale = 2, customCss = "", exportFolder = "Slide-Deck-Export", themeOverride?: string): Promise<void> {
  void win;
 try {
  const r = await slidePngs(app, doc, file, registry, defaults, scale, customCss, themeOverride);
  if (!r) return;
  const adapter = app.vault.adapter;
  const base = file?.basename ?? "deck";
  const root = exportFolder.replace(/\/+$/, "") || "Slide-Deck-Export";
  const folder = `${root}/${base}`;
  await ensureDir(adapter, folder);   // legt die Wurzel mit an
  // A deck that lost slides since the last export must not leave its old last images behind.
  const suffix = `-${base}.png`;
  for (const f of (await adapter.list(folder)).files) {
    const name = f.slice(f.lastIndexOf("/") + 1);
    if (name.endsWith(suffix) && /^\d+$/.test(name.slice(0, -suffix.length))) await adapter.remove(f);
  }
  for (let i = 0; i < r.pngs.length; i++) {
    const path = `${folder}/${String(i + 1).padStart(2, "0")}-${base}.png`;
    await adapter.writeBinary(path, r.pngs[i]!.buffer as ArrayBuffer);
  }
  new Notice(t("export.done", r.pngs.length));
 } catch (e) { new Notice(t("notice.exportFailed", String(e))); }
}

/** Slide Deck HTML: PowerPoint file. With a PowerPoint version of the theme next to its CSS (`<theme>.potx` or
 *  `<theme>.pptx` in the themes folder), the slides are written as editable text in that template's layouts;
 *  a slide PowerPoint cannot hold as text (code, math, tables, video, molecules, special layouts) stays a picture.
 *  Without one, every slide is a full-slide picture. Speaker notes go to the notes pane either way. */
export async function exportPptx(app: App, doc: Document, file: TFile | null, registry: ThemeRegistry, defaults?: Partial<DeckDirectives>, scale = 2, customCss = "", exportFolder = "Slide-Deck-Export", themeOverride?: string, themesFolder = ""): Promise<void> {
 try {
  let template: Uint8Array | null = null;
  let plans: SlidePlan[] = [];
  const r = await slidePngs(app, doc, file, registry, defaults, scale, customCss, themeOverride, async (deck) => {
    // ponytail: one template per theme key; a frontmatter `pptx:` if one theme ever needs several.
    const dir = themesFolder.replace(/\/+$/, "");
    for (const ext of ["potx", "pptx"]) {
      const path = `${dir ? `${dir}/` : ""}${deck.directives.theme}.${ext}`;
      if (await app.vault.adapter.exists(path)) { template = new Uint8Array(await app.vault.adapter.readBinary(path)); break; }
    }
    // A template with no title + content layout cannot hold text: every slide goes in as a picture.
    if (template && !(await templateHoldsText(template))) template = null;
    plans = deck.slides.map(planSlide);
    return (i) => template === null || plans[i].kind === "raster";
  });
  if (!r) return;
  const geoW = r.geo.width, geoH = r.geo.height;
  const full = (png: Uint8Array): Picture => ({ png, w: geoW * scale, h: geoH * scale });
  let bytes: Uint8Array;
  if (template) {
    const slides: FilledSlide[] = [];
    for (const [i, plan] of plans.entries()) {
      const images = new Map<string, Picture>();
      for (const b of plan.cols.flat()) {
        if (b.t !== "image" || images.has(b.ref)) continue;
        const url = r.resolveEmbed(b.ref);
        const pic = url && url.startsWith("data:image/") && !url.includes("#sd") ? await toPng(doc, url) : null;
        if (pic) images.set(b.ref, pic);
      }
      const png = r.pngs[i];
      slides.push({ plan, images, ...(png ? { picture: full(png) } : {}) });
    }
    bytes = await fillTemplate(template, slides, await notesKit(), { footer: r.deck.directives.footer, paginate: r.deck.directives.paginate });
  } else {
    const pptx = new PptxGenJS();
    const w = 10, h = (10 * geoH) / geoW;   // inches
    pptx.defineLayout({ name: "SDX", width: w, height: h });
    pptx.layout = "SDX";
    pptx.title = file?.basename ?? "deck";
    r.pngs.forEach((png, i) => {
      const s = pptx.addSlide();
      if (png) s.addImage({ data: `data:image/png;base64,${bytesToBase64(png)}`, x: 0, y: 0, w, h });
      const notes = r.deck.slides[i]?.speakerNotes;
      if (notes) s.addNotes(notes);
    });
    bytes = await pptx.write({ outputType: "uint8array" }) as Uint8Array;
  }
  const base = file?.basename ?? "deck";
  const root = exportFolder.replace(/\/+$/, "") || "Slide-Deck-Export";
  await ensureDir(app.vault.adapter, root);
  const path = `${root}/${base}.pptx`;
  await app.vault.adapter.writeBinary(path, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  new Notice(t("notice.pptxSaved", path));
 } catch (e) { new Notice(t("notice.exportFailed", String(e))); }
}

/** Any notes master will do for a template without one: take it from an empty file pptxgenjs writes. */
async function notesKit(): Promise<Uint8Array> {
  const kit = new PptxGenJS();
  kit.addSlide().addNotes(" ");
  return await kit.write({ outputType: "uint8array" }) as Uint8Array;
}

/** An embedded image (PNG, JPEG, GIF, WebP, SVG…) as PNG bytes with its size, through a canvas. */
async function toPng(doc: Document, url: string): Promise<Picture | null> {
  const img = doc.createElement("img");
  img.src = url;
  try { await img.decode(); } catch { return null; }
  const w = img.naturalWidth || 800, h = img.naturalHeight || 600;
  const c = doc.createElement("canvas");
  c.width = w; c.height = h;
  c.getContext("2d")?.drawImage(img, 0, 0, w, h);
  return { png: dataUrlToBytes(c.toDataURL("image/png")), w, h };
}

function bytesToBase64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

// ─── Slide Deck HTML: export as a standalone HTML presentation ──────────────────────────────

/** Policy of the exported page. Unlike the PDF file it must run the small navigation script below
 *  and load the copied videos (`media/…`, relative to the page, also when opened from disk). Only the page's
 *  own scripts carry the nonce: a `<script>`, `onerror=` or `javascript:` link written in the note never runs. */
export const htmlExportCsp = (nonce: string) => `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; img-src data: blob: https: file: 'self'; media-src file: data: blob: https: 'self'; frame-src file: 'self'; worker-src blob:; font-src data: 'self'; base-uri 'none'; form-action 'none'`;

/** One slide on screen, scaled to the window; the slides themselves keep their exported layout. */
export function presentationCss(w: number, h: number): string {
  return (
    // The stage is scaled with \`zoom\` (text and edges redrawn at the screen's resolution) and centred by
    // the layout, not by a transform: a transform with a half-pixel offset blurs the whole slide.
    `html,body{margin:0;padding:0;width:100%;height:100%;overflow:hidden;background:#111;}\n` +
    `body{display:grid;place-items:center;}\n` +
    `.sdx-stage{position:relative;width:${w}px;height:${h}px;flex:none;}\n` +
    `.sdx-stage > .sd-slide{position:absolute !important;top:0;left:0;margin:0;}\n` +
    `.sdx-stage > .sd-slide:not(.sdx-on){display:none !important;}\n` +
    `:is(.sdx-mol-cover,.sd-slide:has(video.sd-cover-media)) :is(.sd-content,.sd-region){pointer-events:none;}:is(.sdx-mol-cover,.sd-slide:has(video.sd-cover-media)) .sd-region > *{pointer-events:auto;}\n` +
    // Presenter view (\`S\`): current slide, next slide, clock and speaker notes, in a second window.
    `body.sdx-pres{display:grid;grid-template-columns:3fr 2fr;grid-template-rows:3fr 2fr;gap:14px;padding:14px;box-sizing:border-box;place-items:stretch;color:#ddd;font:22px/1.4 system-ui,sans-serif;}\n` +
    `.sdx-cur,.sdx-next{overflow:hidden;min-width:0;min-height:0;display:grid;place-items:center;}\n` +
    `.sdx-side{display:grid;grid-template-rows:1fr auto;gap:10px;min-width:0;min-height:0;}\n` +
    `.sdx-timer{font-size:44px;font-variant-numeric:tabular-nums;text-align:center;cursor:pointer;user-select:none;}\n` +
    `.sdx-timer small{display:block;font-size:18px;opacity:.6;}\n` +
    `.sdx-notes{grid-column:1/3;overflow:auto;white-space:pre-wrap;background:#1d1d1d;padding:12px 18px;border-radius:6px;}\n` +
    `@media print{html,body{overflow:visible;height:auto;background:#fff;display:block;}.sdx-stage{position:static;zoom:1 !important;width:auto;height:auto;}` +
    `.sdx-stage > .sd-slide{position:relative !important;display:block !important;break-after:page;}}`
  );
}

/** Keyboard navigation: → ↓ Space PageDown N next · ← ↑ PageUp P previous · Home/End · F full screen · S presenter view
 *  (a second window with the next slide, a timer and the speaker notes, kept in step both ways by postMessage).
 *  The slide number is kept in the address (#3), so a reload stays on the same slide. Videos of the
 *  slide that is left are paused; videos marked `autoplay` start when their slide is shown. */
export function presentationScript(w: number, h: number): string {
  return `(function(){
var st=document.querySelector('.sdx-stage'),S=Array.prototype.slice.call(st.children),i=0;
var nb=document.getElementById('sdx-notes'),N=nb?JSON.parse(nb.textContent):[];
var pres=/^#presenter/.test(location.hash),peer=null,ns=null,nt=null,tm=null,t0=Date.now();
function zoomTo(el,c){el.style.zoom=Math.min(c.clientWidth/${w},c.clientHeight/${h});}
function fit(){if(pres){zoomTo(st,st.parentNode);zoomTo(ns,ns.parentNode);}else st.style.zoom=Math.min(innerWidth/${w},innerHeight/${h});}
if(pres){
 document.body.classList.add('sdx-pres');
 document.querySelectorAll('video').forEach(function(v){v.muted=true;});
 var mk=function(c){var d=document.createElement('div');d.className=c;return d;};
 var cur=mk('sdx-cur'),side=mk('sdx-side'),nx=mk('sdx-next');ns=mk('sdx-stage');tm=mk('sdx-timer');nt=mk('sdx-notes');
 st.parentNode.insertBefore(cur,st);cur.appendChild(st);nx.appendChild(ns);side.appendChild(nx);side.appendChild(tm);
 document.body.insertBefore(side,cur.nextSibling);document.body.insertBefore(nt,side.nextSibling);
 var two=function(n){return(n<10?'0':'')+n;};
 var tick=function(){var s=Math.floor((Date.now()-t0)/1000),d=new Date();tm.innerHTML='';tm.appendChild(document.createTextNode(two(Math.floor(s/60))+':'+two(s%60)));
  var sm=document.createElement('small');sm.textContent=two(d.getHours())+':'+two(d.getMinutes())+' \\u00b7 '+(i+1)+' / '+S.length;tm.appendChild(sm);};
 tm.title='Click to restart the timer';tm.addEventListener('click',function(){t0=Date.now();tick();});setInterval(tick,1000);
}
function show(n,remote){n=Math.max(0,Math.min(S.length-1,n));
 S[i].querySelectorAll('video').forEach(function(v){v.pause();});
 S[i].classList.remove('sdx-on');i=n;S[i].classList.add('sdx-on');
 if(pres){ns.innerHTML='';if(S[i+1]){var c=S[i+1].cloneNode(true);c.classList.add('sdx-on');ns.appendChild(c);}nt.textContent=N[i]||'';fit();tick();}
 else{if(typeof sdxLive==='function')sdxLive(S[i]);
 S[i].querySelectorAll('video[data-autoplay]').forEach(function(v){v.muted=true;v.currentTime=0;var p=v.play();if(p&&p.catch)p.catch(function(){});});}
 if(!remote){var to=pres?window.opener:peer;if(to&&!to.closed)try{to.postMessage({sdx:i},'*');}catch(e){}}
 try{history.replaceState(null,'','#'+(pres?'presenter-':'')+(i+1));}catch(e){}}
addEventListener('message',function(e){var d=e.data;if(d&&typeof d.sdx==='number'){if(!pres)peer=e.source;show(d.sdx,true);}});
document.addEventListener('keydown',function(e){
 if(e.target&&e.target.tagName==='VIDEO'&&(e.key===' '||e.key==='ArrowLeft'||e.key==='ArrowRight'))return;
 var k=e.key;
 if(k==='ArrowRight'||k==='ArrowDown'||k===' '||k==='PageDown'||k==='n'||k==='N'){show(i+1);e.preventDefault();}
 else if(k==='ArrowLeft'||k==='ArrowUp'||k==='PageUp'||k==='p'||k==='P'){show(i-1);e.preventDefault();}
 else if(k==='Home'){show(0);e.preventDefault();}
 else if(k==='End'){show(S.length-1);e.preventDefault();}
 else if(k==='f'||k==='F'){if(document.fullscreenElement)document.exitFullscreen();else document.documentElement.requestFullscreen();}
 else if((k==='s'||k==='S')&&!pres){peer=window.open(location.href.split('#')[0]+'#presenter-'+(i+1),'sdx-presenter','width=1200,height=760');}
});
addEventListener('resize',fit);fit();
var start=parseInt((location.hash||'').replace(/^#(presenter-)?/,''),10);i=0;S[0].classList.add('sdx-on');show(isNaN(start)?0:start-1);
})();`;
}

/** Live figures: when a slide is shown, every stand-in <img> on it gets its live version laid exactly
 *  over it (same box), built once — a 3Dmol.js viewer for `data-mol` (structures from the #sdx-mols
 *  block) and a sandboxed frame for `data-html` (the copied figure page). The picture stays underneath,
 *  so a browser that cannot run the live version still shows it. */
export function liveRuntime(): string {
  return `${MOLECULE_STYLE_JS}
var sdxMols=null;
function sdxReady(img,fn){img.setAttribute('data-live','1');if(img.complete&&img.naturalWidth)fn();else{img.addEventListener('load',fn,{once:true});img.addEventListener('error',fn,{once:true});}}
function sdxOverlay(img,slide){img.setAttribute('data-live','1');var host=img.offsetParent||img.parentNode,d=document.createElement('div');
 var CL=img.offsetLeft,CT=img.offsetTop,CW=img.offsetWidth,CH=img.offsetHeight;if(img.naturalWidth&&img.naturalHeight&&!img.classList.contains('sd-cover-media')){var CS=Math.min(CW/img.naturalWidth,CH/img.naturalHeight),Cw=img.naturalWidth*CS,Ch=img.naturalHeight*CS;CL+=(CW-Cw)/2;CT+=(CH-Ch)/2;CW=Cw;CH=Ch;}d.className='sdx-live';d.style.cssText='position:absolute;z-index:2;left:'+CL+'px;top:'+CT+'px;width:'+CW+'px;height:'+CH+'px;';
 host.appendChild(d);
 if(img.classList.contains('sd-cover-media'))slide.classList.add('sdx-mol-cover');
 return d;}
function sdxLive(slide){
 slide.querySelectorAll('img[data-html]:not([data-live])').forEach(function(img){sdxReady(img,function(){var d=sdxOverlay(img,slide),f=document.createElement('iframe');
  f.setAttribute('sandbox','allow-scripts allow-downloads');f.setAttribute('title',img.getAttribute('alt')||'');
  f.style.cssText='width:100%;height:100%;border:0;background:#fff;display:block;';f.src=img.getAttribute('data-html');d.appendChild(f);img.style.visibility='hidden';});});
 if(!window.$3Dmol)return;
 if(!sdxMols){var b=document.getElementById('sdx-mols');sdxMols=b?JSON.parse(b.textContent):{};}
 slide.querySelectorAll('img[data-mol]:not([data-live])').forEach(function(img){var m=sdxMols[img.getAttribute('data-mol')];if(!m)return;sdxReady(img,function(){
  var d=sdxOverlay(img,slide);
  try{var v=$3Dmol.createViewer(d,{backgroundColor:'white',backgroundAlpha:0,antialias:true});v.addModel(m.text,m.format);sdxMolStyle(v,img.getAttribute('data-mol-style')||'cartoon');
   if(img.hasAttribute('data-mol-spin'))v.spin('y',.6);img.style.visibility='hidden';}catch(e){d.remove();}});});}`;
}

/** The standalone page: deck CSS + presentation CSS, all slides in one stage, the navigation script.
 *  With molecules, the 3Dmol.js library and the structures are inlined too (the page stays one folder, offline). */
export function presentationHtml(opts: { css: string; slidesHtml: string[]; width: number; height: number; title: string; molecules?: { key: string; format: string; text: string }[]; moleculeLib?: string | null; notes?: string[] }): string {
  const mols = opts.molecules ?? [];
  const live = mols.length > 0 && !!opts.moleculeLib;
  const anyLive = live || opts.slidesHtml.some((h) => h.includes("data-html="));
  const molData: Record<string, { format: string; text: string }> = {};
  for (const m of mols) molData[m.key] = { format: m.format, text: m.text };
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  const nonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");
  const js = `<script nonce="${nonce}">`;
  return (
    `<!doctype html><html><head><meta charset="utf-8">` +
    `<meta http-equiv="Content-Security-Policy" content="${esc(htmlExportCsp(nonce))}">` +
    `<meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(opts.title)}</title>` +
    `<style>${opts.css}\n${presentationCss(opts.width, opts.height)}</style></head>` +
    `<body><div class="sdx-stage">${opts.slidesHtml.join("")}</div>` +
    (opts.notes?.some(Boolean) ? `<script type="application/json" id="sdx-notes">${JSON.stringify(opts.notes).replace(/</g, "\\u003c")}</script>` : "") +
    (live ? `<script type="application/json" id="sdx-mols">${scriptSafe(JSON.stringify(molData))}</script>${js}${scriptSafe(opts.moleculeLib ?? "")}</script>` : "") +
    (anyLive ? `${js}${liveRuntime()}</script>` : "") +
    `${js}${presentationScript(opts.width, opts.height)}</script></body></html>`
  );
}

/** Recursive copy of a vault folder (replacing what is there). */
async function copyFolder(adapter: App["vault"]["adapter"], from: string, to: string): Promise<void> {
  await ensureDir(adapter, to);
  const { files, folders } = await adapter.list(from);
  for (const f of files) { const d = `${to}/${f.slice(from.length + 1)}`; if (await adapter.exists(d)) await adapter.remove(d); await adapter.copy(f, d); }
  for (const sub of folders) await copyFolder(adapter, sub, `${to}/${sub.slice(from.length + 1)}`);
}

/** `<Export folder>/<note>-html/index.html` + `media/` with a copy of every embedded video and HTML figure, then opens
 *  the page in the system browser. Images and GIFs stay inside the page as data URLs. */
export async function exportHtml(app: App, doc: Document, file: TFile | null, registry: ThemeRegistry, defaults?: Partial<DeckDirectives>, customCss = "", themeOverride?: string, exportFolder = "Slide-Deck-Export"): Promise<void> {
 try {
  // Unique path per video or figure inside media/ (two `film.mp4` from different folders must not collide). A
  // name already taken goes into a numbered subfolder under its own name, so an R widget still finds its
  // `<name>_files/` libraries, which it references relative to itself.
  const names = new Map<string, string>();
  const used = new Set<string>();
  const mediaName = (f: TFile): string => {
    let n = names.get(f.path);
    if (n) return n;
    n = f.name;
    for (let k = 2; used.has(n.toLowerCase()); k++) n = `${k}/${f.name}`;
    used.add(n.toLowerCase()); names.set(f.path, n);
    return n;
  };
  const mediaUrl = (f: TFile) => `media/${mediaName(f).split("/").map(encodeURIComponent).join("/")}`;
  const loaded = await loadDeck(app, file, defaults, { registry, themeKey: themeOverride, videoUrl: mediaUrl, htmlUrl: mediaUrl });
  if (!loaded || loaded.deck.slides.length === 0) { new Notice(t("notice.noActiveNote")); return; }
  const deck = withTheme(loaded.deck, themeOverride);
  const geo = geometryFor(deck.directives.aspect);
  new Notice(t("notice.exporting"));
  // Host fonts as everywhere (project rule): outside Obsidian their app:// URLs do not load and the
  // page falls back to the system font, which runs narrower than Inter, so the fit stays safe.
  const { slidesHtml, css } = await buildIsolatedDeck(doc, deck, loaded.resolveEmbed, registry, withHostFonts(doc, customCss));
  const adapter = app.vault.adapter;
  const base = file?.basename ?? "deck";
  const root = exportFolder.replace(/\/+$/, "") || "Slide-Deck-Export";
  const folder = `${root}/${base}-html`;
  await ensureDir(adapter, folder);
  const copies = [...loaded.videos, ...loaded.htmlFigures];
  if (copies.length > 0) {
    await ensureDir(adapter, `${folder}/media`);
    for (const v of copies) {
      const dest = `${folder}/media/${mediaName(v)}`;
      // The embed may point at the copy a previous export left here: removing it first would lose the source.
      if (v.path === dest) continue;
      await ensureDir(adapter, dest.slice(0, dest.lastIndexOf("/")));
      if (await adapter.exists(dest)) await adapter.remove(dest);
      await adapter.copy(v.path, dest);
      // An R widget saved with selfcontained = FALSE keeps its libraries in `<name>_files/` next to it.
      const libs = v.path.replace(/\.[^./]+$/, "_files");
      if (v.extension.startsWith("htm") && await adapter.exists(libs)) await copyFolder(adapter, libs, dest.replace(/\.[^./]+$/, "_files"));
    }
  }
  const path = `${folder}/index.html`;
  await adapter.write(path, presentationHtml({ css, slidesHtml, width: geo.width, height: geo.height, title: base, molecules: loaded.molecules, moleculeLib: moleculeLibrary(), notes: deck.slides.map((s) => s.speakerNotes ?? "") }));
  const open = (app as unknown as { openWithDefaultApp?: (p: string) => Promise<void> }).openWithDefaultApp;
  if (typeof open === "function") { try { await open.call(app, path); } catch { /* the notice still names the file */ } }
  new Notice(t("notice.htmlSaved", path));
 } catch (e) { new Notice(t("notice.exportFailed", String(e))); }
}
