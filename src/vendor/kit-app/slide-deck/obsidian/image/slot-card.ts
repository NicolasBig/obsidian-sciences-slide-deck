// vendored from obsidian-kit@0.159.2, src/apps/slide-deck/obsidian/image/slot-card.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { setIcon } from "obsidian";
import type { SlideDeckApp } from "../app";
import { t } from "../../strings";
import { parseSlot, SLOT_LANG } from "../../core/image/slot-format";
import { readImageGenerationApi } from "../../../../kit-obsidian/capability-apis";
import { LOCAL_IMAGE_GENERATOR_URL } from "./image-api";
import { cardVm, type CardState, type CardVm } from "../../core/image/slot-card-model";

/** Der eigene Maler derselben §8-Vokabel. Bewusst NICHT `paintStatus` des Kit-Status-Indikators
 *  (`vendor/kit-obsidian/status-indicator.ts`): der baut mit `buildStatus` eine eigene Zeile aus Symbol UND
 *  sichtbarer Beschriftung und kennt keinen Zustand ohne Status. Die Karte trägt den Text bereits an anderer
 *  Stelle (`sd-slot-state`, im Empty-State die Empty-Zeile), das Symbol sitzt allein in der Kopfzeile neben dem
 *  Titel; der Kit-Baustein würde den Text doppeln. Entschieden 2026-11-12 (Welle 33): der Maler bleibt, solange
 *  die Kopfzeile keinen Beschriftungstext trägt. Geteilt wird die Sprache (Symbol, Klasse, `aria-label`), nicht
 *  die Funktion. Zieht die Karte die Beschriftung in die Kopfzeile, wechselt sie auf `buildStatus`. */
function paintSlotStatus(el: HTMLElement, vm: CardVm): void {
  el.empty();
  el.removeClasses(["is-checking", "is-ok", "is-error"]);
  // G6: ein leeres aria-label ist etwas anderes als KEINES — ein Screenreader liest das
  // Element sonst als "leer beschriftet" statt als unbeschriftet vor.
  if (!vm.status || !vm.statusIcon) { el.removeAttribute("aria-label"); return; }
  el.addClass(vm.status);
  setIcon(el, vm.statusIcon);
  el.setAttribute("aria-label", vm.statusLabel);
}

export function renderCard(host: HTMLElement, vm: CardVm, onClick: () => void): void {
  host.empty();
  host.addClass("sd-slot-card");
  const kopf = host.createDiv({ cls: "sd-slot-head" });
  kopf.createEl("h3", { text: vm.title, cls: "sd-slot-title" });
  paintSlotStatus(kopf.createSpan({ cls: "sd-slot-status" }), vm);
  if (vm.empty) {
    // §8-Empty-State-Kanon: Kopfzeile + Empty-Zeile + genau EIN mod-cta, sonst nichts — kein
    // Vorbau aus Funktion/Prompt/Statuszeile, die hier nur denselben Satz doppelt zeigen wuerden.
    const leer = host.createDiv({ cls: "sd-slot-empty" });
    leer.createDiv({ text: vm.statusLabel });
    // W3: der Knopf war bisher tot — hier fuehrt er wortwoertlich zu der Beschriftung, die
    // er traegt: dem Repo von local-image-generator, dem einzigen ehrlichen Ziel.
    leer.createEl("button", { text: t("image.unavailable.cta"), cls: "mod-cta" })
      .addEventListener("click", () => window.open(LOCAL_IMAGE_GENERATOR_URL, "_blank"));
    return;
  }
  host.createDiv({ cls: "sd-slot-function", text: vm.functionName });
  host.createDiv({ cls: "sd-slot-prompt", text: vm.prompt });
  if (vm.hint) host.createDiv({ cls: "sd-slot-hint", text: vm.hint });
  if (vm.statusLabel) host.createDiv({ cls: "sd-slot-state", text: vm.statusLabel });
  if (vm.progress !== null) {
    const bar = host.createDiv({ cls: "sd-slot-bar" });
    bar.createDiv({ cls: "sd-slot-bar-fill" }).style.width = `${vm.progress}%`;
  }
  const aktionen = host.createDiv({ cls: "sd-slot-actions" });
  const knopf = aktionen.createEl("button", { text: vm.buttonLabel, cls: "mod-cta" });
  knopf.disabled = !vm.buttonEnabled;
  knopf.addEventListener("click", onClick);
}

export function registerSlotCard(plugin: SlideDeckApp): void {
  plugin.registerMarkdownCodeBlockProcessor(SLOT_LANG, (source, el, ctx) => {
    const block = parseSlot(source);
    // W4: die API ist ein synchroner, netzfreier Zugriff (kein Zwischenspeichern noetig) — sie
    // beim Rendern zu lesen ist billig und zeigt Mobile/ohne-LIG sofort den Empty-State statt
    // eines einladenden Knopfs, der erst nach dem Klick in eine Sackgasse fuehrt. Beim Klick
    // wird trotzdem erneut gelesen (in plugin.runSlot) — der Ablauf aendert sich nicht.
    let state: CardState = readImageGenerationApi(plugin.app) ? { kind: "idle" } : { kind: "unavailable" };
    const zeichne = (): void => renderCard(el, cardVm(block, state), () => {
      // G4: den Knopf SOFORT sperren, nicht erst nach dem ersten await in runSlot — sonst
      // startet ein Doppelklick zwei Laeufe.
      state = { kind: "running", phase: "loading-model", pct: null };
      zeichne();
      void plugin.runSlot(source, ctx, (s) => { state = s; zeichne(); });
    });
    zeichne();
  });
}
