// vendored from obsidian-kit@0.159.2, src/vendor/deck-core/pure/presets/index.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// vendored from deck-core@0.16.1, src/pure/presets/index.ts — do not hand-edit; re-vendor via tools/sync-deck-core.sh
import { kamiPreset } from "./kami";
import { koganePreset } from "./kogane";
import { sumiPreset } from "./sumi";
import { kairoPreset } from "./kairo";
import { kurenaiPreset } from "./kurenai";
import { crimsonDark, crimsonDarkLc, crimsonLight, crimsonLightLc } from "./crimson";

export type MermaidTheme = "default" | "dark" | "neutral" | "forest";

export interface Preset {
  id: string;
  label: string;
  baseFontPx: number;
  tokens: Record<string, string>;
  /** Optional character/atmosphere CSS appended after the token block.
   *  MUST NOT set font-size/font-family/letter-spacing/margins — the scale is token-only. */
  extraCss?: string;
  hljs: string;
  mermaid: MermaidTheme;
}

export const PRESETS: Record<string, Preset> = {
  kami: kamiPreset, kogane: koganePreset, sumi: sumiPreset, kairo: kairoPreset, kurenai: kurenaiPreset,
  // Crimson (Marp-Import, Ebene A: Farben/Fonts/Atmosphäre — Skala/Rhythmus bleibt global).
  "crimson-dark": crimsonDark, "crimson-dark-lc": crimsonDarkLc,
  "crimson-light": crimsonLight, "crimson-light-lc": crimsonLightLc,
};

/** Legacy 0.4.x keys resolve silently to their nordstern successor. */
export const THEME_ALIASES: Record<string, string> = {
  default: "kami", dark: "kogane", serif: "kami", "high-contrast": "sumi",
};

/** TOTAL — legacy keys alias, unknown ids fall back to kami. Never throws. */
export function presetFor(id: string): Preset {
  return PRESETS[id] ?? PRESETS[THEME_ALIASES[id] ?? ""] ?? PRESETS.kami;
}

/** Emit the preset's tokens as a .sd-slide rule. --sd-base is derived from baseFontPx
 *  here and NOWHERE else (single source for the legibility floor). */
export function presetTokensCss(preset: Preset): string {
  const decls = Object.entries(preset.tokens).map(([k, v]) => `${k}:${v};`).join(" ");
  return `.sd-slide{ ${decls} --sd-base:${preset.baseFontPx}px; }`;
}

export function assembleDeckCss(parts: string[]): string { return parts.join("\n"); }

export interface ThemeEntry {
  key: string;
  label?: string; // human-readable display name; UIs fall back to key when absent
  source: "builtin" | "user";
  themeCss: string;
  hljs: string;
  /** Raw KaTeX CSS, handed in by the host — deck-core does not import CSS files. */
  katex: string;
  mermaid: MermaidTheme;
  /** Mermaid themeVariables derived from the preset tokens (mermaid inlines
   *  colors into its SVG, so CSS vars can't reach it). Absent for user themes
   *  → render falls back to the named `mermaid` theme. */
  mermaidVars?: Record<string, string>;
  /** True when the theme file itself named `mermaid` (`/* sd-mermaid: … *\/`), as opposed to
   *  the fallback that was put there for it. An explicit choice outranks colours derived
   *  from tokens; at the entry the two are otherwise indistinguishable. */
  mermaidPinned?: boolean;
  /** Single mermaid themeVariables the theme file declares itself
   *  (`/* sd-mermaid-var: name value *\/`, repeatable). Kept apart from `mermaidVars`
   *  because the two are produced at different times: the derived set is resolved out of
   *  the document's cascade in the DOM layer, these stand at registry time. They are merged
   *  last, so an author's declaration outranks the derivation — and they are the only way to
   *  reach a themeVariable that no `--sd-*` token implies (`pieOpacity` is a number, not a
   *  colour). A theme that cannot declare it has to fight mermaid's SVG-internal <style>
   *  with `opacity: 1 !important`, and that rule is dropped by the PNG export. */
  mermaidVarOverrides?: Record<string, string>;
  /** Modifier names the theme file declares for itself (`/* sd-modifiers: a b c *\/`).
   *  They exist so a theme with its own variants stops reporting them as unknown — the
   *  parser takes them as `ParseOptions.knownModifiers`. Absent for built-ins, which
   *  declare none. It sits HERE rather than beside the parser because the registry is the
   *  one place that already holds what a theme said about itself: a consumer that had to
   *  re-parse the CSS for this would keep a second map next to the registry and hold it in
   *  step by hand (measured from markdown-presentation, 2026-09-05). */
  modifiers?: string[];
  baseFontPx: number;
  overridesBuiltin?: boolean;
}
export type ThemeRegistry = Map<string, ThemeEntry>;

/** The tokens `mermaidVarsFor` reads. A built-in hands over its `tokens` record and this
 *  list is redundant; a user .css has no such record — its values exist only in the cascade,
 *  and something has to tell the DOM probe which names to resolve. Kept in step with the
 *  function by a test, not by memory. */
export const MERMAID_TOKENS = [
  "--sd-font", "--sd-fg", "--sd-muted", "--sd-surface", "--sd-code-bg", "--sd-bg",
] as const;

/** Map preset tokens onto mermaid themeVariables so diagrams speak the theme
 *  (font, panel surfaces, muted lines, ink) instead of mermaid's default look. */
export function mermaidVarsFor(tokens: Record<string, string>): Record<string, string> {
  const fg = tokens["--sd-fg"] ?? "#16181d";
  const muted = tokens["--sd-muted"] ?? fg;
  const surface = tokens["--sd-surface"] ?? tokens["--sd-code-bg"] ?? "#f4f6f8";
  const bg = tokens["--sd-bg"] ?? surface;
  return {
    fontFamily: tokens["--sd-font"] ?? "sans-serif",
    primaryColor: surface, primaryTextColor: fg, primaryBorderColor: muted,
    lineColor: muted, textColor: fg,
    secondaryColor: surface, tertiaryColor: bg,
    clusterBkg: surface, edgeLabelBackground: bg,
  };
}

/** What to hand `mermaid.initialize` for a theme — TOTAL over the four cases.
 *
 *  `derived` is the DOM layer's contribution: the themeVariables resolved out of a user
 *  theme's cascade (`mermaidVarsFromDocument`), or undefined when nothing resolved. The
 *  decision itself is pure, so it can be tested with no DOM in reach.
 *
 *  Two rules meet here. A theme that names its own base (`sd-mermaid`) outranks colours
 *  derived from tokens — otherwise the derivation would overrule the very directive that
 *  existed for it. And a declared variable (`sd-mermaid-var`) outranks both, because it is
 *  the most specific thing the author said. The two combine rather than compete: a pinned
 *  base keeps its name and carries the declarations as themeVariables, so `dark` plus one
 *  adjusted value stays dark. */
export function mermaidConfig(
  entry: Pick<ThemeEntry, "mermaid" | "mermaidVars" | "mermaidPinned" | "mermaidVarOverrides">,
  derived: Record<string, string> | undefined,
): { theme: MermaidTheme | "base"; themeVariables?: Record<string, string> } {
  const base = entry.mermaidVars ?? (entry.mermaidPinned ? undefined : derived);
  const overrides = entry.mermaidVarOverrides;
  if (base) {
    return { theme: "base", themeVariables: overrides ? { ...base, ...overrides } : base };
  }
  // No base set: either the theme pinned its own, or nothing resolved. The named theme
  // stays, and declarations ride on top of it.
  return overrides
    ? { theme: entry.mermaid, themeVariables: overrides }
    : { theme: entry.mermaid };
}

/** TOTAL — exact key first (a user theme may shadow a legacy name), then alias, then kami. */
export function resolveTheme(reg: ThemeRegistry, key: string): ThemeEntry {
  return reg.get(key) ?? reg.get(THEME_ALIASES[key] ?? "") ?? reg.get("kami")!;
}

/** Built-ins first (in PRESETS order), then user themes alphabetically. */
export function listThemes(reg: ThemeRegistry): ThemeEntry[] {
  const all = [...reg.values()];
  const order = Object.keys(PRESETS);
  const builtins = all.filter((e) => e.source === "builtin").sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key));
  const users = all.filter((e) => e.source === "user").sort((a, b) => a.key.localeCompare(b.key));
  return [...builtins, ...users];
}

/** Merge built-in entries with user entries. A user key matching a builtin overrides it
 *  (overridesBuiltin); two user entries with the same key → first wins + a warning. */
export function mergeThemes(builtins: ThemeEntry[], users: ThemeEntry[]): { map: ThemeRegistry; warnings: string[] } {
  const map: ThemeRegistry = new Map();
  const warnings: string[] = [];
  for (const b of builtins) map.set(b.key, b);
  for (const u of users) {
    const existing = map.get(u.key);
    if (existing && existing.source === "user") { warnings.push(`Duplicate theme "${u.key}" ignored.`); continue; }
    map.set(u.key, { ...u, overridesBuiltin: existing?.source === "builtin" });
  }
  return { map, warnings };
}
