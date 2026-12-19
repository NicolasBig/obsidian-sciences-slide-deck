// Slide Deck HTML: what an editable PowerPoint slide holds, read from a parsed slide (no DOM, no Obsidian).
import MarkdownIt from "markdown-it";
import type { Slide } from "./vendor/deck-core/pure/slide-model";

export interface Run { text: string; b?: boolean; i?: boolean; code?: boolean; br?: boolean }
export type Block =
  | { t: "para"; runs: Run[]; style: "body" | "heading" | "quote"; list?: "bullet" | "number"; level: number }
  | { t: "image"; ref: string; caption?: Run[] };
export type PlanKind = "title" | "section" | "one" | "two" | "raster";
export interface SlidePlan {
  kind: PlanKind;
  eyebrow: Run[] | null; title: Run[] | null; subtitle: Run[] | null;
  /** One column (one/title/section) or two (left, right). */
  cols: Block[][];
  /** `> [!ref]` and its aliases: small text at the bottom of the slide. */
  refs: Run[][];
  notes?: string;
}

/** Layouts written natively; every other one (agenda, stat, quote, closings, three columns…) is kept as a picture. */
const NATIVE = new Set(["default", "two-column", "image-right", "image-left", "image-focus", "zones", "section", "title"]);
const EMBED_LINE = /^\s*(!\[\[[^\]]+\]\]\s*)+$/;
const MEDIA_EXT = /\.(png|jpe?g|gif|webp|svg|bmp|avif)$/i;
const REF_TYPES = /^(ref|refs|cite|source)$/i;
const CAPTION_TYPES = /^(caption|legend)$/i;

/** Content PowerPoint cannot hold as text: the slide stays a picture. */
export function needsPicture(slide: Slide): boolean {
  if (!NATIVE.has(slide.layout) || slide.modifiers.includes("cover")) return true;
  const md = slide.markdown;
  if (/^\s*(```|~~~)/m.test(md)) return true;                            // code, mermaid, chemistry fences
  if (/\$\$|(^|[^\\$])\$[^$\n]+\$/.test(md)) return true;                // math
  if (/^\s*\|.*\|\s*$/m.test(md)) return true;                           // tables
  if (/!\[[^\]]*\]\([^)]*\)/.test(md)) return true;                      // markdown images (URLs)
  if (/<(?!!--)[a-z]/i.test(md)) return true;                            // raw HTML
  for (const m of md.matchAll(/!\[\[([^\]|#]+)/g)) if (!MEDIA_EXT.test(m[1].trim())) return true; // video, molecule, figure page
  if (slide.layout === "title" && /!\[\[/.test(md)) return true;          // logos on the title slide
  return false;
}

const mdit = new MarkdownIt({ html: false, linkify: false, typographer: false });

/** Obsidian inline syntax markdown-it does not know: wikilinks, highlights. */
function obsidianInline(s: string): string {
  return s.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1").replace(/==(.+?)==/g, "$1");
}

export function inlineRuns(src: string): Run[] {
  const toks = mdit.parseInline(obsidianInline(src), {})[0]?.children ?? [];
  const runs: Run[] = [];
  let b = 0, i = 0;
  for (const t of toks) {
    if (t.type === "strong_open") b++;
    else if (t.type === "strong_close") b--;
    else if (t.type === "em_open") i++;
    else if (t.type === "em_close") i--;
    else if (t.type === "text") runs.push({ text: t.content, ...(b ? { b: true } : {}), ...(i ? { i: true } : {}) });
    else if (t.type === "code_inline") runs.push({ text: t.content, code: true });
    else if (t.type === "softbreak") runs.push({ text: " " });
    else if (t.type === "hardbreak") runs.push({ text: "", br: true });
  }
  return runs.filter((r) => r.br || r.text !== "");
}

/** Paragraphs, headings and lists of a chunk of plain Markdown. */
function textBlocks(src: string, style: "body" | "quote" = "body"): Block[] {
  const out: Block[] = [];
  const lists: ("bullet" | "number")[] = [];
  let heading = false;
  for (const t of mdit.parse(obsidianInline(src), {})) {
    if (t.type === "bullet_list_open") lists.push("bullet");
    else if (t.type === "ordered_list_open") lists.push("number");
    else if (t.type === "bullet_list_close" || t.type === "ordered_list_close") lists.pop();
    else if (t.type === "heading_open") heading = true;
    else if (t.type === "heading_close") heading = false;
    else if (t.type === "inline") {
      const runs = inlineRuns(t.content);
      if (runs.length === 0) continue;
      out.push({ t: "para", runs, style: heading ? "heading" : style, level: Math.max(0, lists.length - 1), ...(lists.length ? { list: lists[lists.length - 1] } : {}) });
    }
  }
  return out;
}

/** The blocks of a region: embeds become images, callouts become captions, references or quotes. */
export function regionBlocks(md: string, refs: Run[][]): Block[] {
  const lines = md.split("\n");
  const out: Block[] = [];
  let text: string[] = [];
  const flush = () => { if (text.join("").trim()) out.push(...textBlocks(text.join("\n"))); text = []; };
  for (let k = 0; k < lines.length; k++) {
    const line = lines[k];
    if (/^\s*<!--.*-->\s*$/.test(line)) continue;
    if (EMBED_LINE.test(line)) {
      flush();
      for (const m of line.matchAll(/!\[\[([^\]|#]+)[^\]]*\]\]/g)) out.push({ t: "image", ref: m[1].trim() });
      continue;
    }
    if (/^\s*>/.test(line)) {
      flush();
      const quote: string[] = [];
      while (k < lines.length && /^\s*>/.test(lines[k])) { quote.push(lines[k].replace(/^\s*>\s?/, "")); k++; }
      k--;
      const head = /^\[!(\w+)\][+-]?\s*(.*)$/.exec(quote[0] ?? "");
      const body = (head ? [head[2], ...quote.slice(1)] : quote).filter((l) => l.trim()).join("\n");
      if (head && REF_TYPES.test(head[1])) { for (const l of body.split("\n")) refs.push(inlineRuns(l)); continue; }
      if (head && CAPTION_TYPES.test(head[1])) {
        const runs = inlineRuns(body.replace(/\n/g, " "));
        const last = out[out.length - 1];
        if (last && last.t === "image" && !last.caption) last.caption = runs;
        else out.push({ t: "para", runs, style: "quote", level: 0 });
        continue;
      }
      out.push(...textBlocks(body, "quote"));
      continue;
    }
    text.push(line);
  }
  flush();
  return out;
}

/** Leading headings of the first region, in the plugin's internal form (`##` eyebrow, `#` title, `##` subtitle). */
function splitHeader(md: string): { eyebrow: Run[] | null; title: Run[] | null; subtitle: Run[] | null; body: string } {
  const lines = md.split("\n");
  let eyebrow: string | null = null, title: string | null = null;
  const sub: string[] = [];
  let k = 0;
  for (; k < lines.length; k++) {
    const l = lines[k].trim();
    if (!l || /^<!--.*-->$/.test(l)) continue;
    const m = /^(#{1,2})\s+(.*)$/.exec(l);
    if (!m) break;
    if (m[1] === "#" && title === null) title = m[2];
    else if (m[1] === "##" && title === null && eyebrow === null) eyebrow = m[2];
    else if (m[1] === "##" && title !== null) sub.push(m[2]);
    else break;
  }
  const runs = (s: string | null) => (s === null ? null : inlineRuns(s));
  // A lone `##` (no `#` title) is the slide's title.
  if (title === null && eyebrow !== null) { title = eyebrow; eyebrow = null; }
  return { eyebrow: runs(eyebrow), title: runs(title), subtitle: sub.length ? inlineRuns(sub.join(" — ")) : null, body: lines.slice(k).join("\n") };
}

/** The editable plan of one slide, or `raster` when it has to stay a picture. */
export function planSlide(slide: Slide): SlidePlan {
  const base = { eyebrow: null, title: null, subtitle: null, cols: [], refs: [], ...(slide.speakerNotes ? { notes: slide.speakerNotes } : {}) };
  if (needsPicture(slide)) return { kind: "raster", ...base };
  const refs: Run[][] = [];
  const [first, ...rest] = slide.regions;
  const head = splitHeader(first ?? "");
  const firstBlocks = regionBlocks(head.body, refs);
  let cols: Block[][];
  let kind: PlanKind;
  if (slide.layout === "title" || slide.layout === "section") { kind = slide.layout; cols = [[...firstBlocks, ...rest.flatMap((r) => regionBlocks(r, refs))]]; }
  else if (slide.layout === "zones" && slide.zones) {
    // regions[1…] are the left side then the right side: one `col`, or two `cell`s (a missing corner is empty).
    const z = slide.zones, cells = rest;
    const leftN = z[0] === "col" ? 1 : 2;
    kind = "two";
    cols = [[...firstBlocks, ...cells.slice(0, leftN).flatMap((r) => regionBlocks(r, refs))], cells.slice(leftN).flatMap((r) => regionBlocks(r, refs))];
  } else if (slide.layout === "two-column") { kind = "two"; cols = [firstBlocks, rest.flatMap((r) => regionBlocks(r, refs))]; }
  else {
    const all = [...firstBlocks, ...rest.flatMap((r) => regionBlocks(r, refs))];
    const text = all.filter((b) => b.t === "para"), media = all.filter((b) => b.t === "image");
    if (text.length && media.length) { kind = "two"; cols = slide.layout === "image-left" ? [media, text] : [text, media]; }
    else { kind = "one"; cols = [all]; }
  }
  return { ...base, kind, eyebrow: head.eyebrow, title: head.title, subtitle: head.subtitle, cols, refs };
}
