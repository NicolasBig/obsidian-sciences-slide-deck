// vendored from obsidian-kit@0.158.0, src/vendor/deck-core/pure/geometry.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// vendored from deck-core@0.16.1, src/pure/geometry.ts — do not hand-edit; re-vendor via tools/sync-deck-core.sh
import type { Aspect } from "./slide-model";
export interface SlideGeometry { width: number; height: number; }
export function geometryFor(aspect: Aspect): SlideGeometry {
  return aspect === "4:3" ? { width: 960, height: 720 } : { width: 1280, height: 720 };
}
