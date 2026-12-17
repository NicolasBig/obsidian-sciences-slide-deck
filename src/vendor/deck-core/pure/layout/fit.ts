// vendored from obsidian-kit@0.159.2, src/vendor/deck-core/pure/layout/fit.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// vendored from deck-core@0.16.1, src/pure/layout/fit.ts — do not hand-edit; re-vendor via tools/sync-deck-core.sh
import type { SlideGeometry } from "../geometry";
export interface Measured { contentWidth: number; contentHeight: number; }
export interface FitResult { scale: number; overflow: boolean; }

export function computeFit(measured: Measured, geo: SlideGeometry, minScale: number): FitResult {
  const needed = Math.min(geo.width / measured.contentWidth, geo.height / measured.contentHeight);
  if (needed >= 1) return { scale: 1, overflow: false };
  if (needed >= minScale) return { scale: needed, overflow: false };
  return { scale: minScale, overflow: true };
}
