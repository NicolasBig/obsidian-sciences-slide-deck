import { parseDirectives, type DirectiveWarning, type ZoneKind } from "./directives";
import { inferLayout } from "./infer-layout";
import { frontmatterEnd, isFenceLine, nextComment, nextFence } from "./fence";

export type Aspect = "16:9" | "4:3";
export interface DeckDirectives { theme: string; aspect: Aspect; minFontPx: number; header?: string; footer?: string; paginate?: boolean; modifiers?: string[]; sender?: string; }
export interface Slide {
  index: number; markdown: string; speakerNotes?: string; startLine: number;
  layout: string; modifiers: string[]; regions: string[]; directiveWarnings: DirectiveWarning[];
  /** Slide Deck HTML: `zones` layout — shape of regions[1…] (regions[0] is the header). */
  zones?: ZoneKind[];
}
export interface SlideDeck { directives: DeckDirectives; slides: Slide[]; }

/** Does this slide pull its first image into a full-bleed background layer?
 *
 *  Two ways to say so: the built-in `cover-image` layout, or the `cover` modifier on any
 *  layout name. The modifier exists because the built-in way is a name comparison, and a
 *  theme's own layouts do not inherit from a name — so a theme with its own picture slides
 *  had to run them as `cover-image` plus modifiers instead of under their own names, which
 *  reads worse in the markdown than it needs to.
 *
 *  One function rather than the comparison repeated at each site: the renderer asks three
 *  times (extract the image; do NOT mark an in-flow media cell; same for multi-region), and
 *  the three have to agree. Two of them ask it negated, which is exactly where a fourth site
 *  would eventually disagree. */
export function wantsCover(slide: Pick<Slide, "layout" | "modifiers">): boolean {
  return slide.layout === "cover-image" || slide.modifiers.includes("cover");
}

const DEFAULTS: DeckDirectives = { theme: "default", aspect: "16:9", minFontPx: 24 };

function parseFrontmatter(lines: string[], base: DeckDirectives): { directives: DeckDirectives; bodyStart: number; hasFrontmatter: boolean } {
  const end = frontmatterEnd(lines);
  if (end === -1) return { directives: { ...base }, bodyStart: 0, hasFrontmatter: false };
  const d: DeckDirectives = { ...base };
  for (let i = 1; i < end; i++) {
    const m = /^(\w+):\s*(.+?)\s*$/.exec(lines[i]);
    if (!m) continue;
    const [, key, val] = m;
    if (key === "theme") d.theme = val;
    else if (key === "aspect" && (val === "16:9" || val === "4:3")) d.aspect = val;
    else if (key === "minFontPx") { const n = Number(val); if (Number.isFinite(n) && n > 0) d.minFontPx = n; }
    else if (key === "header") d.header = val.replace(/^["']|["']$/g, "");
    else if (key === "footer") d.footer = val.replace(/^["']|["']$/g, "");
    else if (key === "sender") d.sender = val.replace(/^["']|["']$/g, "");
    else if (key === "paginate") d.paginate = /^(true|yes|on)$/i.test(val);
    else if (key === "modifiers") d.modifiers = val.split(/[\s,]+/).map((m) => m.toLowerCase()).filter(Boolean);
  }
  return { directives: d, bodyStart: end + 1, hasFrontmatter: true };
}

/** `<!-- notes -->`, `<!-- note -->`, `<!-- notes intervenant -->`, `<!-- speaker notes -->`. */
const NOTES_RE = /^\s*<!--\s*(?:speaker\s+)?notes?(?:\s+(?:d['’]\s*)?intervenants?)?\s*-->\s*$/i;

/** Parser options. Deliberately not part of DeckDirectives: `knownModifiers` is what the
 *  THEME declared, not what the deck asked for — folding it into the directives would
 *  hang theme knowledge off every parsed deck. */
export interface ParseOptions { knownModifiers?: readonly string[]; }

export function parseDeck(source: string, defaults?: Partial<DeckDirectives>, opts?: ParseOptions): SlideDeck {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const base: DeckDirectives = { ...DEFAULTS, ...defaults };
  const { directives, bodyStart } = parseFrontmatter(lines, base);
  const slides: Slide[] = [];
  let buf: string[] = [];
  let slideStart: number | null = null;
  let fence = "";
  let comment = false;
  const flush = () => {
    // Slide Deck HTML: a `<!-- notes -->` line (outside a fence) starts the speaker notes; they run to the end of the slide.
    let cut = -1, fence = "";
    for (let k = 0; k < buf.length && cut < 0; k++) {
      if (!fence && NOTES_RE.test(buf[k])) cut = k;
      fence = nextFence(buf[k], fence);
    }
    const notes = cut < 0 ? "" : buf.slice(cut + 1).join("\n").trim();
    const md = (cut < 0 ? buf : buf.slice(0, cut)).join("\n");
    if (md.trim().length > 0 && slideStart !== null) {
      const d = parseDirectives(md, opts?.knownModifiers);
      const layout = d.layoutExplicit ? d.layout : inferLayout(d.regions);
      // Deck-wide modifiers lead, per-slide ones follow; a name declared in both appears
      // once. The order carries no cascade meaning — class order in the attribute does not
      // decide anything in CSS — it only keeps the shared prefix stable across slides.
      const deckMods = (directives.modifiers ?? []).filter((m) => !d.modifiers.includes(m));
      slides.push({
        index: slides.length, markdown: d.regions.join("\n"), startLine: slideStart,
        layout, modifiers: [...deckMods, ...d.modifiers], regions: d.regions, directiveWarnings: d.warnings,
        ...(d.zones && d.layout === "zones" ? { zones: d.zones } : {}),
        ...(notes ? { speakerNotes: notes } : {}),
      });
    }
  };
  for (let i = bodyStart; i < lines.length; i++) {
    const line = lines[i];
    const wasFence = fence, wasComment = comment;
    fence = nextFence(line, fence);
    if (!wasFence && !fence) comment = nextComment(line, comment);
    if (!wasFence && !wasComment && !isFenceLine(line, wasFence) && line.trim() === "---") { flush(); buf = []; slideStart = null; }
    else {
      if (slideStart === null && line.trim() !== "") slideStart = i;
      buf.push(line);
    }
  }
  flush();
  return { directives, slides };
}
