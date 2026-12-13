// vendored from obsidian-kit@0.151.0, src/apps/slide-deck/obsidian/image/insert-slot.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import type { App, Editor } from "obsidian";
import { pickItem } from "../../../../kit-obsidian/pick-note";
import { t } from "../../strings";
import { IMAGE_FUNCTIONS, type ImageFunction } from "../../core/image/functions";
import { SLOT_LANG } from "../../core/image/slot-format";

export function slotSnippet(fn: ImageFunction): string {
  return "```" + SLOT_LANG + "\n" + `funktion: ${fn}\n` + "\n```\n";
}

/** Um wie viele Zeilen der Cursor nach dem Einfuegen zurueckspringen muss, damit er in der
 *  leeren Prompt-Zeile landet — aus dem Schnipsel ABGELEITET, nicht als Zahl geraten.
 *  Eine feste 2 haengt an der genauen Form von `slotSnippet`; aendert die sich, landet der
 *  Cursor still woanders, und kein Test merkt es. Hier wandert die Ableitung mit. */
export function promptLineOffset(snippet: string): number {
  const zeilen = snippet.split("\n");
  const fenceZu = zeilen.lastIndexOf("```");
  return zeilen.length - 1 - (fenceZu - 1);
}

/** Die Funktionen, deren Kennung oder Name die Eingabe enthaelt (Teilwort, keine unscharfe Suche: sechs Zeilen mit festen Namen). */
function matchingFunctions(query: string): ImageFunction[] {
  const q = query.toLowerCase();
  return IMAGE_FUNCTIONS.filter((fn) => fn.includes(q) || t(`image.fn.${fn}.name`).toLowerCase().includes(q));
}

/** Der einzige Ort, an dem die Taxonomie sich selbst erklärt (zweite Zeile je Vorschlag) — ohne ihn lernt sie niemand. */
export async function insertImageSlot(app: App, editor: Editor): Promise<void> {
  const fn = await pickItem<ImageFunction>(app, {
    items: matchingFunctions,
    itemText: (f) => t(`image.fn.${f}.name`),
    detail: (f) => t(`image.fn.${f}.desc`),
    placeholder: t("cmd.insertImageSlot"),
  });
  if (fn === null) return;
  editor.replaceSelection(slotSnippet(fn));
  // Cursor in die leere Prompt-Zeile: zwei Zeilen über das Fence-Ende.
  const c = editor.getCursor();
  editor.setCursor({ line: c.line - promptLineOffset(slotSnippet(fn)), ch: 0 });
}
