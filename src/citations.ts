// Sciences slide deck: citations. `[@key]` (also `[@a; @b]`, pandoc syntax), and the Zotero links of the
// Zite+ plugin, become a superscript number,
// and the slide gets a `> [!ref]` callout listing those references in Nature style, which the renderer
// moves to the references band. Numbers restart on each slide. The library is a CSL-JSON file (Zotero
// with Better BibTeX: "Better CSL JSON" export, kept up to date) named by the note's `bibliography:`
// property or the plugin setting.
import type { App, TFile } from "obsidian";
import type { SlideDeck } from "./vendor/deck-core/pure/slide-model";
import { nextFence } from "./vendor/deck-core/pure/fence";

export interface CslItem {
  id?: string; "citation-key"?: string; type?: string;
  author?: { family?: string; given?: string; literal?: string }[];
  title?: string; "container-title"?: string; "container-title-short"?: string; publisher?: string;
  /** Zotero's own CSL-JSON (Zite+) names the short journal title so, not container-title-short. */
  journalAbbreviation?: string;
  volume?: string | number; page?: string; issued?: { "date-parts"?: (number | string)[][]; literal?: string };
}

const mdEsc = (s: string) => s.replace(/([\\`*_[\]<>#|~])/g, "\\$1");
const initials = (given: string) =>
  given.split(/\s+/).filter(Boolean).map((w) => w.split("-").map((p) => (p[0] ?? "") + ".").join("-")).join(" ");
const person = (a: NonNullable<CslItem["author"]>[number]) =>
  a.literal ?? (a.family ? (a.given ? `${a.family}, ${initials(a.given)}` : a.family) : "");

/** CSL rich text (Zotero titles): <i> and <b> become Markdown, <sup> and <sub> stay, other tags go. */
function richText(s: string): string {
  const keep: string[] = [];
  const tight = s.replace(/<(i|b|sup|sub)>\s+/gi, "<$1>").replace(/\s+<\/(i|b|sup|sub)>/gi, "</$1>");
  const marked = tight.replace(/<(\/?)([a-z]+)\b[^>]*>/gi, (_t, close: string, tag: string) => {
    const k = tag.toLowerCase();
    const out = k === "i" ? "*" : k === "b" ? "**" : k === "sup" || k === "sub" ? `<${close}${k}>` : "";
    keep.push(out);
    return `\uE000${keep.length - 1}\uE000`;
  });
  return mdEsc(marked).replace(/\uE000(\d+)\uE000/g, (_m, i: string) => keep[Number(i)]);
}

/** One reference in Nature style: `Abad, M. et al. Title. *J. Biol. Chem.* **282**, 31060–31067 (2007).`
 *  Up to five authors are listed, the last after `&`; more than five give the first one and `et al.` */
export function natureRef(it: CslItem): string {
  const names = (it.author ?? []).map(person).filter(Boolean).map(mdEsc);
  const authors = names.length === 0 ? "" : names.length > 5 ? `${names[0]} et al.`
    : names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}`;
  const title = it.title ? richText(it.title.trim().replace(/\.$/, "")) + "." : "";
  const journal = it["container-title-short"] || it.journalAbbreviation || it["container-title"] || it.publisher || "";
  const year = it.issued?.["date-parts"]?.[0]?.[0] ?? it.issued?.literal ?? "";
  let where = journal ? `*${mdEsc(journal)}*` : "";
  if (it.volume) where += ` **${mdEsc(String(it.volume))}**`;
  // page ranges with an en dash; Zotero sometimes stores them as "820 821"
  if (it.page) where += `${where ? "," : ""} ${it.page.trim().replace(/\s*[-–]+\s*/g, "–").replace(/^(\S+)\s+(\S+)$/, "$1–$2")}`;
  const tail = `${where.trim()}${year ? ` (${year})` : ""}`.trim();
  const out = [authors && (authors.endsWith(".") ? authors : authors + "."), title, tail].filter(Boolean).join(" ");
  return out.endsWith(".") ? out : out + ".";
}

const CITE_RE = /[ \t]*\[(\s*-?@[^[\]]*)\]/g; // the space before a citation goes: the number sits on the word
// Zite+ citations: Markdown links to a Zotero item; links separated only by spaces form one citation.
// The key is the item's URI, without the highlight the link may point to.
const ZITE_LINK = String.raw`\[(?:\\[^\n]|[^[\]\\\n])*\]\((zotero:\/\/select\/(?:library|groups\/\d+)\/items\/[A-Z0-9]{8})(?:\?annotation=[A-Z0-9]{8})?\)`;
const ZITE_ONE = new RegExp(ZITE_LINK, "g");
const ZITE_RE = new RegExp(`[ \\t]*${ZITE_LINK}(?:[ \\t]*${ZITE_LINK})*`, "g");
const ziteKeys = (group: string) => [...group.matchAll(ZITE_ONE)].map((m) => m[1]);
/** Keys of `[@a; @b, p. 3]`, or null when the brackets are not a citation. */
function citeKeys(inner: string): string[] | null {
  const keys: string[] = [];
  for (const part of inner.split(";")) {
    const m = /^\s*-?@([^\s,;]+)/.exec(part);
    if (!m) return null;
    keys.push(m[1]);
  }
  return keys;
}

/** Does the deck cite anything? (Cheap check before reading the library.) */
export function hasCitations(deck: SlideDeck): boolean {
  return deck.slides.some((s) => { CITE_RE.lastIndex = 0; ZITE_RE.lastIndex = 0; return CITE_RE.test(s.markdown) || ZITE_RE.test(s.markdown); });
}

/** The Zotero URIs the deck cites with Zite+ links. */
export function ziteUris(deck: SlideDeck): string[] {
  const out = new Set<string>();
  for (const s of deck.slides) for (const text of [s.markdown, ...s.regions]) for (const m of text.matchAll(ZITE_ONE)) out.add(m[1]);
  return [...out];
}

/** Replace the citations of every slide (outside code) and add their references callout. Unknown keys
 *  stay as written and give a `missing-embed` warning on their slide. */
export function citeDeck(deck: SlideDeck, lookup: (key: string) => CslItem | undefined, noLibrary = false): void {
  for (const s of deck.slides) {
    const order: string[] = [];
    const unknown = new Set<string>();
    const sub = (text: string): string => {
      let fence = "";
      return text.split("\n").map((line) => {
        const was = fence;
        fence = nextFence(line, fence);
        if (was || fence) return line;
        // inline code spans keep their text
        const cite = (all: string, keys: string[] | null): string => {
          if (!keys) return all;
          const missing = keys.filter((k) => !lookup(k));
          if (missing.length) { missing.forEach((k) => unknown.add(k)); return all; }
          for (const k of keys) if (!order.includes(k)) order.push(k);
          return `<sup>${keys.map((k) => order.indexOf(k) + 1).join(",")}</sup>`;
        };
        return line.split(/(`+[^`]*`+)/).map((seg, i) => i % 2 ? seg : seg
          .replace(ZITE_RE, (all) => cite(all, ziteKeys(all)))
          .replace(CITE_RE, (all, inner: string) => cite(all, citeKeys(inner)))).join("");
      }).join("\n");
    };
    s.markdown = sub(s.markdown);
    s.regions = s.regions.map(sub);
    const zotero = [...unknown].filter((k) => k.startsWith("zotero:"));
    const keyed = [...unknown].filter((k) => !k.startsWith("zotero:"));
    for (const k of zotero) s.directiveWarnings.push({ kind: "missing-embed", message: `Citation not found in Zotero (Zite+ off, or Zotero unreachable): ${k}` });
    if (noLibrary && keyed.length) s.directiveWarnings.push({ kind: "missing-embed", message: "Citations without a bibliography: set a CSL-JSON file in the settings or with a `bibliography:` property." });
    else for (const k of keyed) s.directiveWarnings.push({ kind: "missing-embed", message: `Citation not found in the bibliography: @${k}` });
    if (order.length === 0) continue;
    const callout = "\n\n> [!ref]\n" + order.map((k, i) => `> ${i + 1}\\. ${natureRef(lookup(k)!)}`).join("\n");
    s.markdown += callout;
    if (s.regions.length > 0) s.regions[0] += callout;
  }
}

let settingPath = "";
/** Set by the plugin at load and when the setting changes. */
export function setBibliographyPath(path: string): void { settingPath = path.trim(); }

/** Plugins whose CSL-JSON library is used when the setting is empty (same file, nothing to set twice). */
const PANDOC_PLUGINS = ["better-pandoc-reference-list", "obsidian-pandoc-reference-list"];
export interface BibSource { path: string; from: "setting" | "pandoc"; outside?: boolean }
/** The library used when the note names none: the setting, else the file of (Better) Pandoc Reference List.
 *  Null when there is neither. `outside` marks a file outside the vault, which the plugin cannot read. */
export function bibliographySource(app: App): BibSource | null {
  if (settingPath) return { path: settingPath, from: "setting" };
  const plugins = (app as unknown as { plugins?: { plugins?: Record<string, { settings?: { pathToBibliography?: unknown } }> } }).plugins?.plugins;
  for (const id of PANDOC_PLUGINS) {
    const p = plugins?.[id]?.settings?.pathToBibliography;
    if (typeof p !== "string" || !p.trim()) continue;
    const rel = vaultRelative(app, p.trim());
    return rel ? { path: rel, from: "pandoc" } : { path: p.trim(), from: "pandoc", outside: true };
  }
  return null;
}
/** A path inside the vault, made vault-relative; null for an absolute path outside it. */
function vaultRelative(app: App, p: string): string | null {
  if (!p.startsWith("/") && !/^[A-Za-z]:[\\/]/.test(p)) return p;
  const base = (app.vault.adapter as { getBasePath?: () => string }).getBasePath?.()?.replace(/[\\/]+$/, "");
  if (!base || !(p.startsWith(base + "/") || p.startsWith(base + "\\"))) return null;
  return p.slice(base.length + 1).replace(/\\/g, "/");
}
/** Number of references in a library file, or null if it cannot be read (for the settings). */
export async function libraryCount(app: App, path: string): Promise<number | null> {
  return (await library(app, path))?.size ?? null;
}

const libraries = new Map<string, { mtime: number; items: Map<string, CslItem> }>();
/** Read (and cache by modification time) a CSL-JSON file of the vault; null if missing or unreadable. */
async function library(app: App, path: string): Promise<Map<string, CslItem> | null> {
  const stat = await app.vault.adapter.stat(path).catch(() => null);
  if (!stat) return null;
  const hit = libraries.get(path);
  if (hit && hit.mtime === stat.mtime) return hit.items;
  try {
    const raw = JSON.parse(await app.vault.adapter.read(path)) as unknown;
    if (!Array.isArray(raw)) return null; // not CSL-JSON (a BibTeX or Better BibTeX JSON export, say)
    const list = raw as CslItem[];
    const items = new Map<string, CslItem>();
    for (const it of list) { const k = it["citation-key"] ?? it.id; if (k) items.set(k, it); }
    libraries.set(path, { mtime: stat.mtime, items });
    return items;
  } catch { return null; }
}

/** Resolve the citations of a loaded deck: the note's `bibliography:` property first, then `bibliographySource`.
 *  A path is vault-relative; a note's property may also be relative to the note (`./refs.json`). */
export async function applyCitations(app: App, file: TFile, deck: SlideDeck): Promise<void> {
  if (!hasCitations(deck)) return;
  const fm = app.metadataCache.getFileCache(file)?.frontmatter?.bibliography as unknown;
  let path = (typeof fm === "string" ? fm : Array.isArray(fm) && typeof fm[0] === "string" ? fm[0] : "").trim() || (bibliographySource(app)?.outside ? "" : bibliographySource(app)?.path ?? "");
  if (path.startsWith("./") || path.startsWith("../")) {
    const parts = (file.parent?.path && file.parent.path !== "/" ? file.parent.path.split("/") : []);
    for (const p of path.split("/")) { if (p === "..") parts.pop(); else if (p !== ".") parts.push(p); }
    path = parts.join("/");
  }
  const items = path ? await library(app, path) : null;
  // Zite+ links: their references come from Zotero, through the plugin.
  const uris = ziteUris(deck);
  const zite = (app as unknown as { plugins?: { plugins?: Record<string, { api?: { csl?: (u: string[]) => Promise<Map<string, unknown>> } }> } })
    .plugins?.plugins?.["zite-plus"]?.api;
  const fromZotero = uris.length && zite?.csl ? await zite.csl(uris).catch(() => new Map<string, unknown>()) : new Map<string, unknown>();
  citeDeck(deck, (k) => (fromZotero.get(k) as CslItem | undefined) ?? items?.get(k), !items);
}
