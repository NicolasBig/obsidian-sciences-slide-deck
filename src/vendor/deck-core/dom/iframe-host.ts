// Owns the isolated deck iframe: the pure document assembler (isolatedDeckHtml) and the
// runtime lifecycle helper (createIsolatedDeckIframe, added in Task 3). No .css/mermaid
// imports at module scope, so the pure part stays vitest-importable.

import type { HostDocument } from "./host-document";

/** Escape a string for use inside a double-quoted HTML attribute value. */
function escapeAttr(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** Assemble the full self-contained HTML for a deck iframe. `extraCss` (preview chrome or
 *  print CSS) is concatenated AFTER `css` so it can override deck tokens. `contentSecurityPolicy`
 *  (for a loose file opened outside the sandboxed iframe) becomes exactly one
 *  `<meta http-equiv="Content-Security-Policy">` directly behind the charset meta; the value is
 *  attribute-escaped. Without it (or empty) the output carries no such meta. */
export function isolatedDeckHtml(opts: { css: string; bodyHtml: string; extraCss?: string; contentSecurityPolicy?: string }): string {
  const { css, bodyHtml, extraCss = "", contentSecurityPolicy } = opts;
  const csp = contentSecurityPolicy
    ? `<meta http-equiv="Content-Security-Policy" content="${escapeAttr(contentSecurityPolicy)}">`
    : "";
  return (
    `<!doctype html><html><head><meta charset="utf-8">${csp}` +
    `<style>${css}${extraCss}</style></head>` +
    `<body>${bodyHtml}</body></html>`
  );
}

export interface IsolatedIframe {
  iframe: HTMLIFrameElement;
  contentDoc: Document;
  reveal: () => void;
  dispose: () => void;
}

/** Create an isolated, same-origin deck iframe inside `mount` (default: ownerDoc.body) and
 *  resolve once it is loaded AND fonts have decoded (KaTeX glyph metrics). The iframe is
 *  parked offscreen (position:fixed; left:-99999px — NOT display:none, which would suppress
 *  the layout that scrollHeight/scrollWidth measurement needs) so it never flashes during
 *  load. It is created in its FINAL parent: never re-parent an iframe after load, because
 *  moving it in the DOM makes the browser reload it and blank its srcdoc. Offscreen
 *  consumers (export/staging) just dispose; the live preview calls reveal() after sizing +
 *  zooming to clear the offscreen positioning and show the iframe in place. */
export async function createIsolatedDeckIframe(
  ownerDoc: HostDocument,
  opts: { css: string; bodyHtml: string; extraCss?: string; mount?: HTMLElement; width?: number; fontsTimeoutMs?: number; sandbox?: string },
): Promise<IsolatedIframe> {
  const iframe = ownerDoc.createElement("iframe");
  // Default keeps scripts disabled (allow-same-origin is required so the parent can read
  // contentDocument for measurement). The PDF path adds "allow-modals" so contentWindow.print()
  // is permitted — harmless here because without allow-scripts the content can't open modals itself.
  iframe.setAttribute("sandbox", opts.sandbox ?? "allow-same-origin");
  // Static staging geometry lives in styles.css (.sd-iso-frame = border reset;
  // .sd-iso-frame-offscreen = fixed off-screen parking). Only the dynamic width
  // (per-deck geometry) is set inline. classList is native DOM → realm-safe.
  iframe.classList.add("sd-iso-frame", "sd-iso-frame-offscreen");
  if (opts.width !== undefined) iframe.style.setProperty("width", `${opts.width}px`);

  const loaded = new Promise<void>((resolve) => {
    const onLoad = () => { iframe.removeEventListener("load", onLoad); resolve(); };
    iframe.addEventListener("load", onLoad);
  });
  // Set srcdoc BEFORE connecting the iframe. Appending an iframe with no srcdoc first loads
  // about:blank and fires `load` for it, so awaiting that load would capture the empty
  // about:blank document (scrollHeight 0, no styles) instead of the srcdoc content — a blank
  // deck. With srcdoc set first, the only load is the srcdoc navigation and contentDocument
  // is the populated, styled document.
  iframe.srcdoc = isolatedDeckHtml(opts);
  (opts.mount ?? ownerDoc.body).appendChild(iframe);
  await loaded;

  const contentDoc = iframe.contentDocument!;
  const win = ownerDoc.defaultView!;
  // Wait for fonts, but never hang on a stuck decode; clear the timer once the race settles
  // so no stray timeout lingers after fonts.ready wins. Use the document's own window so
  // timers are correct when the leaf lives in a popout window (see HostWindow).
  let cancelFonts: (() => void) | undefined;
  const timeout = new Promise<void>((r) => {
    const id = win.setTimeout(r, opts.fontsTimeoutMs ?? 3000);
    cancelFonts = () => win.clearTimeout(id);
  });
  await Promise.race([contentDoc.fonts.ready.then(() => undefined), timeout]);
  cancelFonts?.();

  const reveal = () => { iframe.classList.remove("sd-iso-frame-offscreen"); };
  return { iframe, contentDoc, reveal, dispose: () => { stopMedia(contentDoc); iframe.remove(); } };
}

/** Slide Deck HTML: abort every video load before the frame goes away. Obsidian's request filter for
 *  vault files (app://) reads the requesting frame's origin; a request still in flight from a removed
 *  frame has no frame, and Obsidian throws "Cannot read properties of undefined (reading 'origin')". */
export function stopMedia(doc: Document | null | undefined): void {
  if (!doc) return;
  for (const v of Array.from(doc.querySelectorAll("video"))) {
    try { v.pause(); v.removeAttribute("src"); v.load(); } catch { /* already gone */ }
  }
}
