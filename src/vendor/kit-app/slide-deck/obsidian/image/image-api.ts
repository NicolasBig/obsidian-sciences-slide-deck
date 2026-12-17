// vendored from obsidian-kit@0.158.0, src/apps/slide-deck/obsidian/image/image-api.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
/** Was slide-deck neben dem Verbraucher-Vertrag des Kits (`image-generation-api`, `readImageGenerationApi`) selbst braucht: die Texte je Fehlgrund und das Ziel des Empty-States. */
import { IMAGE_API_FAILURES } from "../../../../kit/image-generation-api";

/** `failed` trägt zusätzlich eine Meldung des Anbieters; `aborted` und `unsupported` kann es hier nicht geben (kein `signal`, kein `task`). */
export const IMAGE_FAILURES = [...IMAGE_API_FAILURES, "failed"] as const;
export type ImageFailure = (typeof IMAGE_FAILURES)[number];

export function failureKey(reason: ImageFailure): string { return `image.fail.${reason}`; }

/** W3: ehrliches CTA-Ziel des Empty-States — die einzige Stelle, die diesen Verbund bereits
 *  im README nennt (Zeilen 38/157). Kein Store-/Marketplace-Link: local-image-generator liegt
 *  nicht dort. */
export const LOCAL_IMAGE_GENERATOR_URL = "https://git.jkaindl.de/jkaindl/local-image-generator";
