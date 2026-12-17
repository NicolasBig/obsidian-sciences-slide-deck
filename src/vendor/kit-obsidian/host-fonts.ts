// vendored from obsidian-kit@0.159.2, src/obsidian/host-fonts.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Obsidians eigene Schriften in ein isoliertes Dokument (Vorschau, Bild-Export, Druckdatei) mitnehmen. Die Schrift, die das Theme beim Namen nennt, lädt Obsidian im
 *  Hauptdokument per `@font-face`; ein `iframe` oder `foreignObject` kennt sie nicht und fällt auf eine breitere Ersatzschrift (gemessen in 1.15.1: `system-ui`
 *  590,8 gegen 666,5 px). `withHostFonts` setzt die Regeln vor das eigene CSS; eine Datei mit `font-src data:` sperrt die `app:`-URL, darum bettet `embedAppFonts`
 *  die Bytes ein. Die Familien sind Parameter.
 *
 *  Herkunft (Welle 48, F22): slide-deck `obsidian/export.ts`. Baut auf code-kit `web/font-faces`. */
import { bytesToBase64 } from "../kit/data-url";
import { readCssUrls } from "../kit/css-rules";
import { collectFontFaces } from "../kit/font-faces";
import type { StyleSheetSource } from "../kit/collect-css";

/** Schriften, die Obsidian selbst per `@font-face` lädt und die Themes beim Namen nennen. */
export const HOST_FONT_FAMILIES: readonly string[] = ["Inter"];

/** `customCss` mit den `@font-face`-Regeln des Dokuments `doc` für `families` davor; ohne Treffer unverändert. */
export function withHostFonts(doc: StyleSheetSource, customCss: string, families: readonly string[] = HOST_FONT_FAMILIES): string {
  const { css } = collectFontFaces(doc, families);
  return css === "" ? customCss : `${css}\n${customCss}`;
}

/** Ersetzt jedes `url("app://….woff2")` im CSS durch eine `data:`-URL mit den Bytes der Datei. Nur Schriftdateien unter `app:`; was sich nicht lesen lässt, bleibt
 *  stehen (dann die Systemschrift). Alles andere im CSS bleibt unangetastet. */
export async function embedAppFonts(css: string, load: (url: string) => Promise<Uint8Array> = loadBytes): Promise<string> {
  const calls = readCssUrls(css).calls.filter((c) => c.closed && /^app:[^?#]*\.woff2(?:[?#].*)?$/i.test(c.value));
  const loaded = new Map<string, string | null>();
  for (const { value } of calls) {
    if (loaded.has(value)) continue;
    try { loaded.set(value, `data:font/woff2;base64,${bytesToBase64(await load(value))}`); } catch { loaded.set(value, null); }
  }
  let out = "";
  let at = 0;
  for (const call of calls) {
    const data = loaded.get(call.value);
    if (!data) continue;
    out += `${css.slice(at, call.start)}url("${data}")`;
    at = call.end;
  }
  return out + css.slice(at);
}

/** Liest eine `app:`-URL aus Obsidians eigenem Paket. `requestUrl` kennt das Schema nicht, deshalb `fetch` des Fensters; es verlaesst den Rechner nicht. */
async function loadBytes(url: string): Promise<Uint8Array> {
  const response = await window.fetch(url);
  if (!response.ok) throw new Error(String(response.status));
  return new Uint8Array(await response.arrayBuffer());
}
