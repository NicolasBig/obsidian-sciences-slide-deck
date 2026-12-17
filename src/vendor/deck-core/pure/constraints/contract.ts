// vendored from obsidian-kit@0.159.2, src/vendor/deck-core/pure/constraints/contract.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// vendored from deck-core@0.16.1, src/pure/constraints/contract.ts — do not hand-edit; re-vendor via tools/sync-deck-core.sh
import type { DeckDirectives } from "../slide-model";
import { geometryFor, type SlideGeometry } from "../geometry";
import { PRESETS } from "../presets";
import { LAYOUTS } from "../presets/layouts.css";

export interface AuthoringContract {
  geometry: SlideGeometry;
  minFontPx: number;
  aspect: string;
  slideSeparator: "---";
  features: string[];
  unsupported: string[];
  layouts: string[];
  themes: string[];
}

export function getAuthoringContract(d: DeckDirectives): AuthoringContract {
  return {
    geometry: geometryFor(d.aspect),
    minFontPx: d.minFontPx,
    aspect: d.aspect,
    slideSeparator: "---",
    features: ["headings", "lists", "images (![[name]])", "inline & block math ($…$)", "fenced code", "callouts (> [!type])", "mermaid"],
    unsupported: ["dataview", "runtime queries", "transclusion of other notes"],
    layouts: Object.keys(LAYOUTS),
    themes: Object.keys(PRESETS),
  };
}

export function contractToPrompt(c: AuthoringContract, opts?: { includeTheme?: boolean }): string {
  const includeTheme = opts?.includeTheme ?? true;
  const lines = [
    `Build a slide deck as Markdown. Separate slides with a line containing only "${c.slideSeparator}".`,
    `Each slide must fit a fixed ${c.geometry.width}x${c.geometry.height}px canvas with body text no smaller than ${c.minFontPx}px.`,
    `Keep slides sparse: few bullets, short lines. Every element must have a clear function.`,
    `Per-slide layout via "<!-- layout: NAME [modifier] -->" (split columns with "<!-- column -->"). Available: ${c.layouts.join(", ")}. Modifiers: compact, code-heavy.`,
    `Optional deck slots via frontmatter: header:, footer:, paginate: true.`,
    ...(includeTheme ? [`Deck theme via frontmatter "theme:". Available: ${c.themes.join(", ")}.`] : []),
    `Supported: ${c.features.join(", ")}.`,
    `Not supported (do not use): ${c.unsupported.join(", ")}.`,
  ];
  return lines.join("\n");
}
