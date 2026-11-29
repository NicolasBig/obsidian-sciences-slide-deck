// src/core/directives.ts
export interface DirectiveWarning { kind: string; message: string; }
export interface DirectiveResult { layout: string; layoutExplicit: boolean; modifiers: string[]; regions: string[]; warnings: DirectiveWarning[]; zones?: ZoneKind[]; }

/** Slide Deck HTML: shape of a zone of the `zones` layout. */
export type ZoneKind = "col" | "cell";

const FENCE_RE = /^\s*(```|~~~)/;
const LAYOUT_RE = /^<!--\s*layout\s*:\s*([A-Za-z][A-Za-z0-9 -]*?)\s*-->$/i;
const COLUMN_RE = /^<!--\s*column\s*-->$/i;
/** Slide Deck HTML: zone markers. `colonne` opens a full-height zone, `quadrant` (or `cadran`, `cell`) a
 *  half-height one; two quadrants in a row stack in one column. Any of them on a slide switches it to
 *  the `zones` layout, where `<!-- column -->` is read as `colonne` too, and what comes before the
 *  first marker is the slide header. */
const ZONE_RE = /^<!--\s*(colonne|column|quadrant|cadran|cell)\s*-->$/i;
const ZONE_ONLY_RE = /^<!--\s*(colonne|quadrant|cadran|cell)\s*-->$/i;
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
  const lines = slideMarkdown.replace(/\r\n/g, "\n").split("\n");
  const warnings: DirectiveWarning[] = [];
  let layout = "default";
  let layoutSet = false;
  let layoutDirectiveSeen = false;
  const modifiers: string[] = [];
  let inFence = false;
  let fenceMarker = "";
  const regions: string[][] = [[]];
  const push = (line: string) => regions[regions.length - 1].push(line);
  const zoneMode = hasZoneMarker(lines);
  const zones: ZoneKind[] = [];

  for (const line of lines) {
    const fm = FENCE_RE.exec(line);
    if (fm) {
      const marker = fm[1];
      if (!inFence) { inFence = true; fenceMarker = marker; }
      else if (marker === fenceMarker) { inFence = false; fenceMarker = ""; }
      push(line);
      continue;
    }
    if (inFence) { push(line); continue; }

    const trimmed = line.trim();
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
  if (zoneMode && !layoutSet) return { layout: "zones", layoutExplicit: true, modifiers, regions: regionStrings, warnings, zones };
  return { layout, layoutExplicit: layoutSet, modifiers, regions: regionStrings, warnings, ...(zoneMode ? { zones } : {}) };
}

/** Is there a `colonne` / `quadrant` marker outside code fences? */
function hasZoneMarker(lines: string[]): boolean {
  let fence = "";
  for (const line of lines) {
    const fm = FENCE_RE.exec(line);
    if (fm) { if (!fence) fence = fm[1]; else if (fm[1] === fence) fence = ""; continue; }
    if (!fence && ZONE_ONLY_RE.test(line.trim())) return true;
  }
  return false;
}
