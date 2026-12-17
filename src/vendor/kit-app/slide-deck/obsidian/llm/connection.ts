// vendored from obsidian-kit@0.159.2, src/apps/slide-deck/obsidian/llm/connection.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Verdrahtung der Kit-Verbindung (`createLlmConnection`) mit den Settings DIESES Plugins. Eigene Datei,
// damit ein Test die echte Zuordnung der Felder trifft (llmEndpoints/choice/request) statt einer Kopie.
import type { App } from "obsidian";
import { getLang } from "../../strings";
import type { SlideDeckSettings } from "../settings";
import type { LlmConnectionOptions } from "../../../../kit-obsidian/llm-connection";
import { MODE } from "../../core/llm/request-params";

export const ENDPOINT_CALLER = "slide-deck";

export function deckConnectionOptions(o: {
  app: App;
  pluginId: string;
  settings: () => SlideDeckSettings;
  save: () => Promise<void>;
  /** Nur Tests: eigene Transporte statt XHR-Stream. */
  transports?: LlmConnectionOptions["transports"];
  /** Nach jeder abgeschlossenen Aufloesung (Kit): plugin-eigene Zeilen im Einstellungs-Tab folgen so dem Endpunkt. */
  onResolved?: LlmConnectionOptions["onResolved"];
}): LlmConnectionOptions {
  return {
    app: o.app,
    pluginId: o.pluginId,
    caller: ENDPOINT_CALLER,
    capability: "chat",
    // Folien entstehen aus einer Notiz und duerfen formulieren: Modus "creative".
    mode: MODE,
    // Plugin-Budget (`max_tokens`); die Familien-Reserve kann es anheben.
    maxTokens: () => o.settings().llmMaxTokens,
    lang: () => getLang(),
    // `anthropic: true`: Claude als Endpunkt des Managers. Ohne den Opt-in sieht die Verbindung ihn nie (sie fragt dann nur nach `http`).
    transports: { ...(o.transports ?? {}), anthropic: true },
    ...(o.onResolved ? { onResolved: o.onResolved } : {}),
    getSettings: () => {
      const s = o.settings();
      return { endpoints: s.llmEndpoints, choice: s.choice, request: s.request };
    },
    // Erst in die Settings schreiben, dann speichern: die Endpunkt-Liste liest ihre Zeilen danach zurueck.
    persist: (patch) => {
      const s = o.settings();
      if (patch.endpoints !== undefined) s.llmEndpoints = patch.endpoints;
      if (patch.choice !== undefined) s.choice = patch.choice;
      if (patch.request !== undefined) s.request = patch.request;
      return o.save();
    },
  };
}
