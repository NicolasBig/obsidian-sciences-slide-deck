// src/core/directives.ts
import { nextFence } from "./fence";
export interface DirectiveWarning { kind: string; message: string; }
export interface DirectiveResult { layout: string; layoutExplicit: boolean; modifiers: string[]; regions: string[]; warnings: DirectiveWarning[]; zones?: ZoneKind[]; }

/** Slide Deck HTML: shape of a zone of the `zones` layout. */
export type ZoneKind = "col" | "cell";

const LAYOUT_RE = /^<!--\s*layout\s*:\s*([A-Za-z][A-Za-z0-9 -]*?)\s*-->$/i;
const COLUMN_RE = /^<!--\s*column\s*-->$/i;
/** Slide Deck HTML: zone markers. `colonne` opens a full-height zone, `quadrant` (or `cadran`, `cell`) a
 *  half-height one; two quadrants in a row stack in one column. Any of them on a slide switches it to
 *  the `zones` layout, where `<!-- column -->` is read as `colonne` too, and what comes before the
 *  first marker is the slide header. */
const ZONE_RE = /^<!--\s*(colonne|column|quadrant|cadran|cell)\s*-->$/i;
const ZONE_ONLY_RE = /^<!--\s*(colonne|quadrant|cadran|cell)\s*-->$/i;
/** Slide Deck HTML: position markers. `<!-- droite -->` above a block says where it goes; the slide's
 *  layout follows from the markers present (see `arrangePositions`), with no layout line. */
export type Position = "left" | "right" | "tl" | "tr" | "bl" | "br";
/** Words of a position marker, French or English, in any order, separated by spaces, `-` or `_`,
 *  accents optional: `haut-gauche`, `gauche haut`, `top_left`, `upper left`, `moitié droite`, `half-right`…
 *  `cover` (or `fond`) makes the figure fill its half. */
const POS_WORDS: Record<string, "top" | "bottom" | "left" | "right" | "half" | "cover"> = {
  haut: "top", top: "top", upper: "top", bas: "bottom", bottom: "bottom", lower: "bottom",
  gauche: "left", left: "left", droite: "right", droit: "right", right: "right",
  moitie: "half", half: "half", demi: "half", cote: "half", side: "half", cover: "cover", fond: "cover",
};
/** The position a marker line names, or null when the line is not a position marker. */
export function readPosition(line: string): { pos: Position; cover: boolean } | null {
  // No regex here: /^<!--\s*(…)*?\s*-->$/ backtracks cubically on a long run of spaces (seconds per line).
  const t = line.trim();
  if (t.length < 7 || !t.startsWith("<!--") || !t.endsWith("-->")) return null;
  const inner = t.slice(4, -3);
  if (inner.includes("<") || inner.includes(">")) return null;
  const words = inner.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[\s_-]+/).filter(Boolean);
  if (words.length === 0 || words.some((w) => !(w in POS_WORDS))) return null;
  const kinds = words.map((w) => POS_WORDS[w]);
  const h = kinds.filter((k) => k === "left" || k === "right");
  const v = kinds.filter((k) => k === "top" || k === "bottom");
  if (h.length !== 1 || v.length > 1 || (v.length === 1 && kinds.includes("half"))) return null;
  const pos: Position = v.length === 0 ? h[0] : (`${v[0][0]}${h[0][0]}` as Position); // tl, tr, bl, br
  return { pos, cover: kinds.includes("cover") };
}
const LAYOUT_LIKE = /^<!--\s*layout\b/i;
const COLUMN_LIKE = /^<!--\s*column\b/i;
/** Catches any <!--word:--> comment that looks directive-like but wasn't recognized. */
const DIRECTIVE_LIKE = /^<!--\s*\w[\w-]*\s*:/i;

/** Density modifiers the core itself understands. NOT a whitelist: any further token on a
 *  layout directive becomes a `sd-mod-*` class too, so a theme can define its own variants
 *  (the same open contract layout names and callout types already have). Since 0.9.0 this
 *  set decides ONE thing: which token may precede the layout name. Whether a token warns is
 *  SILENT_MODIFIERS below — the two used to be the same set, which is why `cover` had to
 *  keep warning about itself. */
const MODIFIERS = new Set(["compact", "code-heavy"]);

/** Which tokens pass without a `modifier-unknown` note. A SECOND set on purpose: MODIFIERS
 *  above also decides which token may precede the layout name, and `cover` must not — it is
 *  a layout alias, so listing it there would make `<!-- layout: cover -->` find no layout at
 *  all. Splitting the two roles is what lets a core-owned modifier stop warning about
 *  itself, and a theme add its own, without either touching layout resolution. */
const SILENT_MODIFIERS = new Set([...MODIFIERS, "cover"]);

/** Forgiving aliases for layout names authors (and LLMs) naturally reach for. */
const LAYOUT_ALIASES: Record<string, string> = {
  cover: "cover-image",
  columns: "two-column",
  "two-col": "two-column",
  "3-column": "columns-3",
  "three-column": "columns-3",
  image: "image-focus",
};

/** Schneidet führende und abschließende `\n` ab. Bewusst keine Regex: `/\n+$/` setzt in einem langen Lauf von Umbrüchen, dem Text folgt, an jedem
 *  Umbruch neu an und scheitert erst am Ende des Laufs, das ist quadratisch (50 000 leere Zeilen: rund eine Sekunde). */
function trimNewlines(s: string): string {
  let a = 0;
  let b = s.length;
  while (a < b && s.charCodeAt(a) === 10) a++;
  while (b > a && s.charCodeAt(b - 1) === 10) b--;
  return s.slice(a, b);
}

/** Parse per-slide directives. Fence-aware: directives inside ```/~~~ blocks are literal.
 *  Indented code blocks are intentionally NOT fence-protected (rare; documented limitation).
 *  CRLF line endings are normalized to LF internally before parsing. */
export function parseDirectives(slideMarkdown: string, knownModifiers?: readonly string[]): DirectiveResult {
  const silent = knownModifiers?.length
    ? new Set([...SILENT_MODIFIERS, ...knownModifiers.map((m) => m.toLowerCase())])
    : SILENT_MODIFIERS;
  const lines = readSlideHeader(slideMarkdown.replace(/\r\n/g, "\n").split("\n"));
  const warnings: DirectiveWarning[] = [];
  let layout = "default";
  let layoutSet = false;
  let layoutDirectiveSeen = false;
  const modifiers: string[] = [];
  let fence = "";
  const regions: string[][] = [[]];
  const push = (line: string) => regions[regions.length - 1].push(line);
  const posMode = hasMarker(lines, (l) => readPosition(l) !== null);
  const zoneMode = !posMode && hasMarker(lines, (l) => ZONE_ONLY_RE.test(l));
  const zones: ZoneKind[] = [];
  const places: { pos: Position; cover: boolean }[] = [];

  for (const line of lines) {
    const wasFence = fence;
    fence = nextFence(line, fence);
    if (wasFence || fence) { push(line); continue; }

    const trimmed = line.trim();
    if (posMode) {
      const pm = readPosition(trimmed);
      if (pm) { regions.push([]); places.push(pm); continue; }
      if (ZONE_RE.test(trimmed)) {
        warnings.push({ kind: "position-mix", message: `Position markers and ${trimmed} on one slide: ${trimmed} is ignored.` });
        continue;
      }
    }
    const zm = zoneMode ? ZONE_RE.exec(trimmed) : null;
    if (zm) { regions.push([]); zones.push(/^(colonne|column)$/i.test(zm[1]) ? "col" : "cell"); continue; }
    if (COLUMN_RE.test(trimmed)) { regions.push([]); continue; }
    const lm = LAYOUT_RE.exec(trimmed);
    if (lm) {
      if (!layoutDirectiveSeen) {
        layoutDirectiveSeen = true;
        const tokens = lm[1].toLowerCase().split(/\s+/).filter(Boolean);
        // The first token that is not a built-in modifier names the layout; every other
        // token is a modifier. Unknown names are passed through rather than discarded —
        // dropping them silently is what kept a theme from carrying two palettes.
        const layoutIdx = tokens.findIndex((t) => !MODIFIERS.has(t));
        const unknown: string[] = [];
        tokens.forEach((t, i) => {
          if (i === layoutIdx || modifiers.includes(t)) return;
          modifiers.push(t);
          if (!silent.has(t)) unknown.push(t);
        });
        if (layoutIdx >= 0) { layout = LAYOUT_ALIASES[tokens[layoutIdx]] ?? tokens[layoutIdx]; layoutSet = true; }
        if (unknown.length > 0) {
          warnings.push({ kind: "modifier-unknown", message: `Unknown modifier(s) passed through as .sd-mod-* classes: ${unknown.join(" ")}` });
        }
      } else {
        warnings.push({ kind: "layout-multiple", message: "Multiple layout directives — using the first." });
      }
      continue;
    }
    if (LAYOUT_LIKE.test(trimmed) || COLUMN_LIKE.test(trimmed) || DIRECTIVE_LIKE.test(trimmed)) {
      warnings.push({ kind: "directive-malformed", message: `Unrecognized directive: ${trimmed}` });
      continue;
    }
    push(line);
  }

  const regionStrings = regions.map((r) => trimNewlines(r.join("\n")));
  if (posMode && !layoutSet) {
    const a = arrangePositions(regionStrings[0], places.map((p, i) => ({ ...p, md: regionStrings[i + 1] })), warnings);
    return { layout: a.layout, layoutExplicit: true, modifiers: [...modifiers, ...a.modifiers], regions: a.regions, warnings, ...(a.zones ? { zones: a.zones } : {}) };
  }
  if (zoneMode && !layoutSet) return { layout: "zones", layoutExplicit: true, modifiers, regions: regionStrings, warnings, zones };
  return { layout, layoutExplicit: layoutSet, modifiers, regions: regionStrings, warnings, ...(zoneMode ? { zones } : {}) };
}

/** Sciences slide deck: the heading block at the top of a slide is written from the highest level down,
 *  `#` eyebrow, `##` title, `###` subtitle, and is turned here into the form the renderer and the themes
 *  know (`##` eyebrow, `#` title, `##` subtitle), the order kept. Without a `##` the `#` is the title.
 *  The block is the run of `#`–`###` headings at the top of the slide (blank lines and `<!-- layout: … -->`
 *  lines allowed), with levels going down, several `###` allowed; it ends at any other line, a position or
 *  column marker included. Headings further down the slide are left as written. */
export function readSlideHeader(lines: string[]): string[] {
  const run: number[] = [];
  let last = 0;
  for (let i = 0; i < lines.length; i++) {
    const tr = lines[i].trim();
    if (!tr || /^<!--\s*layout\s*:.*-->$/i.test(tr)) continue;
    const m = /^(#{1,3})\s+\S/.exec(tr);
    // levels go down; several `###` subtitles may follow the title; any other line (a marker too) ends the block
    if (!m || (m[1].length <= last && !(last === 3 && m[1].length === 3))) break;
    last = m[1].length;
    run.push(i);
  }
  if (run.length === 0) return lines;
  const hasTitle = run.some((i) => /^\s*##\s/.test(lines[i]));
  const out = [...lines];
  for (const i of run) {
    const lvl = /^\s*(#+)/.exec(lines[i])![1].length;
    const to = lvl === 1 ? (hasTitle ? 2 : 1) : lvl === 2 ? 1 : 2;
    out[i] = lines[i].replace(/^(\s*)#+/, `$1${"#".repeat(to)}`);
  }
  return out;
}

/** Is there a marker line (as `is` tells) outside code fences? */
function hasMarker(lines: string[], is: (line: string) => boolean): boolean {
  let fence = "";
  for (const line of lines) {
    const wasFence = fence;
    fence = nextFence(line, fence);
    if (!wasFence && !fence && is(line.trim())) return true;
  }
  return false;
}

const MEDIA_LINE_RE = /^(!\[\[[^\]]+\]\]|!\[[^\]]*\]\([^)]+\))(\s*(!\[\[[^\]]+\]\]|!\[[^\]]*\]\([^)]+\)))*$/;

/** A block made only of embeds (image, video, molecule, html figure), optionally with callouts (caption, ref). */
function isMedia(md: string): boolean {
  const lines = md.split("\n").map((l) => l.trim()).filter(Boolean);
  return lines.some((l) => MEDIA_LINE_RE.test(l)) && lines.every((l) => MEDIA_LINE_RE.test(l) || l.startsWith(">"));
}

/** Split the header into its leading headings (eyebrow, title, subtitle) and the text after them. */
function splitHeader(md: string): { title: string; body: string } {
  const lines = md.split("\n");
  let i = 0;
  while (i < lines.length && (!lines[i].trim() || /^#{1,6}\s/.test(lines[i].trim()))) i++;
  return { title: trimNewlines(lines.slice(0, i).join("\n")), body: trimNewlines(lines.slice(i).join("\n")) };
}

const join = (...parts: string[]) => parts.filter((p) => p.trim()).join("\n\n");

/** Slide Deck HTML: turn position markers into a layout. The header is what comes before the first
 *  marker; its text (below the headings) fills a side nobody marked.
 *  - one side, or both, and one of them only media → `image-right` / `image-left` (+ `cover`)
 *  - left and right → `two-column`
 *  - any corner → `zones`: the header spans the slide, a side is a full-height column, corners are
 *    quadrants (the theme's `quad` is not used: its header takes a grid cell when it has an eyebrow) */
export function arrangePositions(
  header: string, blocks: { pos: Position; cover: boolean; md: string }[], warnings: DirectiveWarning[],
): { layout: string; modifiers: string[]; regions: string[]; zones?: ZoneKind[] } {
  const at: Partial<Record<Position, string>> = {};
  const cover: Partial<Record<Position, boolean>> = {};
  for (const b of blocks) {
    if (at[b.pos] !== undefined) warnings.push({ kind: "position-conflict", message: `Two blocks marked ${b.pos}: they are put together.` });
    at[b.pos] = join(at[b.pos] ?? "", b.md);
    if (b.cover) cover[b.pos] = true;
  }
  for (const [side, a, b] of [["left", "tl", "bl"], ["right", "tr", "br"]] as const) {
    if (at[side] !== undefined && (at[a] !== undefined || at[b] !== undefined)) {
      warnings.push({ kind: "position-conflict", message: `A ${side} half and a corner on the same side: the corner goes into the half.` });
      at[side] = join(at[side] ?? "", at[a] ?? "", at[b] ?? "");
      delete at[a]; delete at[b];
    }
  }
  const { title, body } = splitHeader(header);
  const hasLeft = at.left !== undefined || at.tl !== undefined || at.bl !== undefined;
  const hasRight = at.right !== undefined || at.tr !== undefined || at.br !== undefined;
  // the header text fills the side nobody marked; otherwise it stays under the title
  if (!hasLeft) at.left = body;
  else if (!hasRight) at.right = body;
  const top = hasLeft && hasRight ? join(title, body) : title;
  const corners = (["tl", "tr", "bl", "br"] as const).filter((p) => at[p] !== undefined);

  if (corners.length === 0) {
    const l = at.left ?? "", r = at.right ?? "";
    for (const [media, text, side] of [[r, l, "right"], [l, r, "left"]] as const) {
      if (isMedia(media) && !isMedia(text)) {
        return { layout: `image-${side}`, modifiers: cover[side] ? ["cover"] : [], regions: [join(top, text, media)] };
      }
    }
    return { layout: "two-column", modifiers: [], regions: [join(top, l), r] };
  }
  const regions = [top];
  const zones: ZoneKind[] = [];
  for (const [side, a, b] of [["left", "tl", "bl"], ["right", "tr", "br"]] as const) {
    if (at[a] !== undefined || at[b] !== undefined) { regions.push(at[a] ?? "", at[b] ?? ""); zones.push("cell", "cell"); }
    else { regions.push(at[side] ?? ""); zones.push("col"); }
  }
  return { layout: "zones", modifiers: [], regions, zones };
}
