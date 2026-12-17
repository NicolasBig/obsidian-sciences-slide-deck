// vendored from obsidian-kit@0.158.0, src/apps/slide-deck/obsidian/settings.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { App, Notice, PluginSettingTab, Setting, type SettingDefinitionItem, type SettingDefinitionRender } from "obsidian";
import type { SlideDeckApp } from "./app";
import { t, getLang } from "../strings";
import { revealFolder, writeThemeCss } from "./theme-source";
import { THEME_ALIASES } from "../../../deck-core/pure/presets";
import { renderThinkingTestRow } from "./ai-settings-ui";
import { deckResultOf } from "./llm-client";
import { DEFAULT_REQUEST_SETTINGS, type RequestSettings } from "../../../kit/sampling-profiles";
import { loadRequestSettings } from "../core/llm/request-params";
import { reasoningHappened } from "../../../kit/reasoning";
import { folderHideSettingDefinition } from "../../../kit-obsidian/folder-hide";
import { installSettingsOverviewRefresh, settingsOverviewDefinitions, type SettingsArea } from "../../../kit-obsidian/settings-overview";
import { exportThemeSettingStrings } from "../../../kit-obsidian/theme-export";
import { resolveThemeSettingStrings, themeSettingDefinitions } from "../../../kit-obsidian/theme-settings";
import { writeClipboard } from "../../../kit/clipboard";
import { parseNumberControl } from "../../../kit/num";
import { mergeSettings } from "../../../kit/settings";
import { fillMissingRowModels, migrateEndpointList, type EndpointConfig } from "../../../kit/endpoint_config";
import { sanitizeChoice, type EndpointChoice } from "../../../kit/endpoint-source";
import { settingBodyHost, installUpdateOnShow, refreshSettingsTab } from "../../../kit-obsidian/settings_walker";
import { IMAGE_FUNCTIONS, DEFAULT_SUFFIXES, type ImageFunction } from "../core/image/functions";

export interface SlideDeckSettings {
  defaultTheme: string;
  minFontPx: number;
  imageScale: number;
  customCss: string;
  exportFolder: string;
  themesFolder: string;
  hideThemesFolder: boolean;
  /** Ordered fallback chain; the first reachable one wins. Each row carries its own API key
   *  so local and hosted providers can live in ONE list. */
  llmEndpoints: EndpointConfig[];
  /** Wahl gegenueber dem LLM Endpoint Manager (Endpunkt + Modell). Leer = automatisch. Nur
   *  relevant, solange der Manager installiert ist; sonst gilt `llmEndpoints` (das Modell steht je Zeile). */
  choice: EndpointChoice;
  /** Altfeld (globales Modell, bis Welle 17): wird nicht mehr gelesen. `loadSettingsWithReport` zieht den
   *  Wert einmal in die Zeilen ohne Modell und entfernt den Schluessel. */
  llmModel?: string;
  /** Plugin-Budget (`max_tokens`): geht als Budget in den Request-Bau, die Familien-Reserve kann es anheben. */
  llmMaxTokens: number;
  /** Anfrage-Einstellungen (Sampling-Profil, Modus `creative`): Denkstufe und Ueberschreibungen je
   *  Familie. Ersetzt die Altfelder `llmTemperature`/`llmSuppressThinking` (migriert in `llm/request-params.ts`). */
  request: RequestSettings;
  /** Per-Funktion editierter Baustein — ueberschreibt DEFAULT_SUFFIXES aus image/functions.ts.
   *  Leer bis Task 10 eine Bedienoberflaeche dafuer baut. */
  imageSuffixes: Partial<Record<ImageFunction, string>>;
}
export const DEFAULT_SETTINGS: SlideDeckSettings = {
  defaultTheme: "kami", minFontPx: 24, imageScale: 2, customCss: "",
  exportFolder: "Slide-Deck-Export", themesFolder: "Slide-Deck-Themes", hideThemesFolder: true,
  llmEndpoints: [{ url: "http://localhost:1234" }], choice: {}, llmMaxTokens: 8192, request: structuredClone(DEFAULT_REQUEST_SETTINGS),
  imageSuffixes: {},
};

/** Merge persisted data over defaults, then migrate `llmEndpoints`: pre-0.7 data.json files
 *  carry a bare `string[]`, current ones an `EndpointConfig[]` — mergeSettings is a shallow,
 *  type-blind merge, so the migration has to run as a second pass right after it. Single
 *  extracted entry point so main.ts and tests share the exact same load path. */
export function loadSettings(raw: unknown): SlideDeckSettings {
  return loadSettingsWithReport(raw).settings;
}

/** Like `loadSettings`, plus what the caller has to tell the user: request values that were invalid
 *  (`dropped`) and a legacy temperature that became an override (`legacyTemperature`), and whether
 *  legacy fields were present at all (`migrated` → save once so the old fields are gone and the
 *  notice cannot repeat). */
export function loadSettingsWithReport(raw: unknown): { settings: SlideDeckSettings; dropped: string[]; legacyTemperature: number | null; migrated: boolean } {
  const merged = mergeSettings(DEFAULT_SETTINGS, raw);
  // Shallow, type-blind merge: llmEndpoints may still be string[] from an old data.json.
  const rawList = merged.llmEndpoints as unknown as (string | EndpointConfig)[] | undefined;
  const { request, dropped, legacyTemperature } = loadRequestSettings(raw);
  const legacy = merged as unknown as Record<string, unknown>;
  const migrated = "llmSuppressThinking" in legacy || "llmTemperature" in legacy || "llmModel" in legacy;
  delete legacy.llmSuppressThinking;
  delete legacy.llmTemperature;
  // Globales Modell (bis Welle 17): einmal in die Zeilen ohne Modell, danach ist der Schluessel weg und ein
  // zweiter Lauf aendert nichts — eine vom Nutzer geleerte Zeile bleibt leer.
  const legacyModel = legacy.llmModel;
  delete legacy.llmModel;
  const settings = { ...merged, llmEndpoints: fillMissingRowModels(migrateEndpointList(undefined, rawList), legacyModel), choice: sanitizeChoice(merged.choice), request };
  return { settings, dropped, legacyTemperature, migrated };
}

/** Migrate a persisted 0.4.x `defaultTheme` (e.g. "default"/"dark") to its Nordstern successor
 *  via THEME_ALIASES. Pure — call once right after settings are loaded, before anything reads
 *  `settings.defaultTheme`. Unknown/canonical keys pass through untouched. */
export function migrateLegacyThemeKeys(s: SlideDeckSettings): SlideDeckSettings {
  const alias = THEME_ALIASES[s.defaultTheme];
  return alias ? { ...s, defaultTheme: alias } : s;
}

/** Declarative settings tab: the host draws from getSettingDefinitions(), which is the kit overview over the areas of `areas()`. Plain controls bind via key ↔ get/setControlValue; the pieces that need bespoke UI
 *  (the theme-key chip list, the export dropdown+button, the connection, the suffix rows) use render. The themes folder and the custom CSS are the rows of the kit (`themeSettingDefinitions`). */
export class SlideDeckSettingTab extends PluginSettingTab {
  private uninstallRefresh: () => void = () => {};
  private uninstallOverview: () => void = () => {};
  /** Ob der zuletzt gemeldete Endpunkt Claude war: `onSourceResolved` zeichnet nur bei einem Wechsel neu. */
  private lastClaude = false;

  constructor(app: App, private plugin: SlideDeckApp) {
    super(app, plugin.plugin);
    // The list of rows (theme dropdown and chips, the thinking test row) depends on state outside the tab: the theme folder watcher
    // and the endpoint family. Re-read the definitions whenever the tab is shown again.
    this.uninstallRefresh = installUpdateOnShow(this);
    this.uninstallOverview = installSettingsOverviewRefresh(this, () => this.areas());
  }

  private get lang(): "en" | "de" { return getLang() === "de" ? "de" : "en"; }

  /** Themes folder and custom CSS: the rows of the kit, the same in every export plugin. The folder shows the shared value of the Settings Assistant when there is one (the own setting stays untouched); the CSS check
   *  of the kit warns under the field. **The theme row of the kit is left out:** the default theme of a deck is one of the deck-core themes (own dropdown, "Default theme"), not an Obsidian theme, and the kit offers no
   *  option to omit the row (it is always drawn); its function never runs here, so it cannot touch anything. */
  private themeRows(): { folder?: SettingDefinitionRender; css?: SettingDefinitionRender } {
    const s = this.plugin.settings;
    const kit = exportThemeSettingStrings(this.lang);
    const rows = themeSettingDefinitions({
      app: this.app, store: this.plugin.themeSource,
      theme: { value: () => s.defaultTheme, onChange: () => {} }, // the row is dropped below
      folder: {
        value: () => s.themesFolder,
        // Empty falls back to the default folder, as before (the field stays as typed until the tab is drawn again).
        onChange: async (value) => { s.themesFolder = value.trim() || DEFAULT_SETTINGS.themesFolder; await this.plugin.saveSettings(); },
      },
      customCss: { value: () => s.customCss, onChange: async (value) => { s.customCss = value; await this.plugin.saveSettings(); } },
      // The kit re-reads its own store after a change of the folder; the decks' themes are re-scanned with it.
      onThemesChanged: () => { void this.plugin.refreshThemes(); },
      strings: { ...kit, cssDesc: `${kit.cssDesc ?? ""} ${t("settings.customCss.desc")}`.trim() },
    });
    const strings = resolveThemeSettingStrings({ lang: this.lang });
    const [folder, css] = rows.filter((r) => r.name !== strings.themeName);
    return { folder, css };
  }

  /** The areas of the page (kit `settingsOverviewDefinitions`): the deck's own areas first, then Storage, Appearance, Connection. Called fresh on every draw. */
  private areas(): SettingsArea[] {
    // Auf Claude gibt es kein "aus" (das Kit sendet dort den niedrigsten Aufwand), ein Denktext im Ergebnis ist kein Fehler des
    // Servers: die Frage des Tests ("denkt es trotz aus?") hat dort keinen Gegenstand. Vor der ersten Aufloesung ist die Familie
    // neutral (null): die Zeile steht dann da, und `onSourceResolved` nimmt sie nach der Aufloesung zurueck.
    const claude = this.plugin.llm.source().family === "claude";
    const themes = this.plugin.themeStore.getThemes();
    const themeOptions = Object.fromEntries(themes.map((e) => [e.key, e.label ?? e.key]));
    const { folder, css } = this.themeRows();
    return [
      { kind: "fach", name: t("settings.heading"), desc: t("settings.area.deckDesc"), items: [
        { name: t("settings.minFont.name"), desc: t("settings.minFont.desc"),
          control: { type: "number", key: "minFontPx", min: 1, defaultValue: DEFAULT_SETTINGS.minFontPx } },
        { name: t("settings.imageScale.name"), desc: t("settings.imageScale.desc"),
          control: { type: "number", key: "imageScale", min: 1, step: "any", defaultValue: DEFAULT_SETTINGS.imageScale } },
      ] },
      { kind: "fach", name: t("settings.imageFunctions.heading"), desc: t("settings.area.imageFunctionsDesc"),
        items: IMAGE_FUNCTIONS.map((fn) => ({
          name: t(`image.fn.${fn}.name`),
          desc: t(`image.fn.${fn}.desc`),
          render: (setting: Setting) => this.renderSuffixRow(setting, fn),
        })) },
      { kind: "storage", items: [
        { name: t("settings.exportFolder.name"), desc: t("settings.exportFolder.desc"),
          control: { type: "folder", key: "exportFolder", placeholder: DEFAULT_SETTINGS.exportFolder, includeRoot: true } },
        // Vorgabe „ausblenden“ bleibt (Kit-Zeile D6): the folder is managed by the plugin, nobody edits it by hand.
        folderHideSettingDefinition({
          key: "hideThemesFolder", defaultValue: DEFAULT_SETTINGS.hideThemesFolder,
          folder: this.lang === "de" ? "Themen-Ordner" : "themes folder", path: this.plugin.themesFolder, lang: this.lang,
        }),
      ] },
      { kind: "appearance", items: [
        { name: t("settings.theme.name"), desc: t("settings.theme.desc"),
          control: { type: "dropdown", key: "defaultTheme", options: themeOptions } },
        { name: t("settings.availableThemes.name"), desc: t("settings.availableThemes.desc"),
          render: (setting) => this.renderThemeChips(setting) },
        ...(folder ? [folder] : []),
        { name: t("settings.openFolder.name"), desc: t("settings.openFolder.desc"),
          render: (setting) => {
            setting.addButton((b) => b.setButtonText(t("settings.openFolder.button"))
              .onClick(() => revealFolder(this.app, this.plugin.themesFolder)));
          } },
        { name: t("settings.exportTheme.name"), desc: t("settings.exportTheme.desc"),
          render: (setting) => this.renderExportTheme(setting) },
        ...(css ? [css] : []),
      ] },
      { kind: "connection", items: [
        // Quelle, Liste und Anfrage-Abschnitt zeichnet die Kit-Verbindung in einem Zug.
        { name: "", render: (setting) => this.renderConnection(setting) },
        { name: t("deck.settings.maxTokens.name"), desc: t("deck.settings.maxTokens.desc"),
          control: { type: "number", key: "llmMaxTokens", min: 256, defaultValue: DEFAULT_SETTINGS.llmMaxTokens } },
        ...(claude ? [] : [{ name: t("deck.settings.thinkingTest.name"), desc: t("deck.settings.thinkingTest.desc"),
          render: (setting: Setting) => this.renderThinkingTest(setting) }]),
      ] },
    ];
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    return settingsOverviewDefinitions({ help: { repo: "slide-deck" }, areas: this.areas(), lang: this.lang });
  }

  /** The connection draws source, endpoint list and the "Request" section. It empties its container on
   *  every redraw, so it gets a container of its own — never the host shared with other rows. */
  private renderConnection(setting: Setting): void {
    const host = settingBodyHost(setting);
    this.plugin.llm.renderSettings(host.createDiv({ cls: "sd-connection" }), { lang: getLang() });
  }

  private renderThinkingTest(setting: Setting): void {
    renderThinkingTestRow(settingBodyHost(setting), {
      getModel: async () => (await this.plugin.llm.resolve()).model,
      testSuppress: (model) => this.runSuppressTest(model),
    });
  }

  /** One real, minimal call with thinking off: did the model think anyway? This is the only place
   *  that replaces a name guess with evidence. Built through `buildDeckParams` like every other request. */
  private async runSuppressTest(model: string): Promise<{ thought: boolean }> {
    const r = deckResultOf(await this.plugin.llm.complete(
      { messages: [{ role: "user", content: "Reply with the single word: ok" }] },
      { model, thinking: "off", overrides: { temperature: 0, max_tokens: 32 } },
    ));
    return { thought: reasoningHappened(r.content, r.reasoning) };
  }

  /** Obsidian calls this when the tab closes. Clearing the model cache is a REQUIREMENT, not
   *  housekeeping: it holds promises and deliberately survives tab rebuilds, so without this a
   *  server that was down when first probed stays "not reachable" for the rest of the session —
   *  starting LM Studio and reopening the settings would change nothing. */
  hide(): void {
    this.plugin.llm.hideSettings();
    // NICHT `uninstallRefresh()` hier: wer den Haken in `hide()` abbaut, bekommt nur beim ersten Oeffnen einen neuen Aufbau.
    // Der Abbau steht in `dispose()` (Plugin `onunload`).
    super.hide();
  }

  /** Haengt den Oeffnen-Haken aus (Plugin `onunload`). */
  dispose(): void { this.uninstallOverview(); this.uninstallRefresh(); }

  /** Die Verbindung hat aufgeloest (Endpunkt oder Modell geaendert): die Zeile "Thinking test" haengt an der Familie und folgt ihr.
   *  Das Kit zeichnet im offenen Tab nur seinen eigenen Behaelter neu; ohne diesen Haken bliebe die Zeile bis zum naechsten Oeffnen stehen.
   *  Nur bei einem Wechsel neu zeichnen: jede Aufloesung ruft diesen Haken, und das Neuzeichnen loest selbst auf (Kreis). */
  onSourceResolved(): void {
    const claude = this.plugin.llm.source().family === "claude";
    if (claude === this.lastClaude) return;
    this.lastClaude = claude;
    refreshSettingsTab(this);
  }

  /** Read the current value for a bound control key. Called on every render. */
  getControlValue(key: string): unknown {
    const s = this.plugin.settings;
    switch (key) {
      // Coerce an unknown persisted default to "kami" so the dropdown shows a valid option.
      case "defaultTheme": {
        const map = this.plugin.themeStore.getMap();
        if (map.has(s.defaultTheme)) return s.defaultTheme;
        const alias = THEME_ALIASES[s.defaultTheme];
        return alias && map.has(alias) ? alias : "kami";
      }
      case "minFontPx": return s.minFontPx;
      case "imageScale": return s.imageScale;
      case "exportFolder": return s.exportFolder;
      case "hideThemesFolder": return s.hideThemesFolder;
      case "llmMaxTokens": return s.llmMaxTokens;
      default: return undefined;
    }
  }

  /** Persist a changed control value (+ run the key's side effects), then save. */
  async setControlValue(key: string, value: unknown): Promise<void> {
    const s = this.plugin.settings;
    switch (key) {
      case "defaultTheme": s.defaultTheme = String(value); break;
      case "minFontPx": { const n = parseNumberControl(String(value), { min: 1 }); if (n !== null) s.minFontPx = n; break; }
      case "imageScale": { const n = parseNumberControl(String(value), { min: 1 }); if (n !== null) s.imageScale = n; break; }
      case "exportFolder": s.exportFolder = String(value).trim() || DEFAULT_SETTINGS.exportFolder; break;
      case "llmMaxTokens": { const n = parseNumberControl(String(value), { min: 256, integer: true }); if (n !== null) s.llmMaxTokens = n; break; }
      // `saveSettings` zieht das Ausblenden des Ordners nach.
      case "hideThemesFolder": s.hideThemesFolder = Boolean(value); break;
      default: return;
    }
    await this.plugin.saveSettings();
  }

  /** Available-themes reference — the live list of valid frontmatter `theme:` values. */
  private renderThemeChips(setting: Setting): void {
    const chips = setting.controlEl.createDiv({ cls: "sd-theme-chips" });
    for (const e of this.plugin.themeStore.getThemes()) {
      const tag = e.source === "user" ? t("settings.userTag") : t("settings.builtinTag");
      const label = /\s/.test(e.key) ? `"${e.key}"` : e.key;
      const chip = chips.createSpan({ cls: "sd-theme-chip", text: `${label} (${tag})` });
      chip.addEventListener("click", () => void writeClipboard(e.key));
    }
  }

  /** Export any theme as an editable `.css` starting point (dropdown picks which). */
  private renderExportTheme(setting: Setting): void {
    const themes = this.plugin.themeStore.getThemes();
    let exportPick = themes[0]?.key ?? "default";
    setting.addDropdown((c) => { for (const e of themes) c.addOption(e.key, e.label ?? e.key); c.setValue(exportPick).onChange((v) => { exportPick = v; }); });
    setting.addButton((b) => b.setButtonText(t("settings.exportTheme.button")).onClick(async () => {
      const entry = this.plugin.themeStore.resolve(exportPick);
      const path = await writeThemeCss(this.app, this.plugin.themesFolder, entry.key, entry.themeCss);
      new Notice(t("notice.themeExported", path));
      await this.plugin.refreshThemes();
      refreshSettingsTab(this); // a new theme file may have appeared → re-render definitions (dropdown + chips)
    }));
  }

  /** Eine Zeile pro Bildfunktion. Mutation bei `blur`, NICHT bei `onChange` — sonst
   *  persistiert jeder Tastendruck. Der Reset erscheint nur, wenn etwas zu resetten ist —
   *  und das muss sich live aktualisieren, wenn der Nutzer beim `blur` erst einen eigenen
   *  Wert einträgt. Neu gezeichnet wird aber NUR, wenn sich die Sichtbarkeit des Knopfes
   *  tatsächlich ändert (Eintrag entsteht/verschwindet) — ein Tab, der bei jedem `blur`
   *  neu aufbaut, springt und kann den Fokus wegnehmen, auch wenn sich nichts geändert hat. */
  private renderSuffixRow(setting: Setting, fn: ImageFunction): void {
    const aktuell = this.plugin.settings.imageSuffixes[fn] ?? "";
    setting.addText((text) => {
      text.setPlaceholder(DEFAULT_SUFFIXES[fn]).setValue(aktuell);
      text.inputEl.addEventListener("blur", () => {
        const hatteEintrag = fn in this.plugin.settings.imageSuffixes;
        const wert = text.getValue().trim();
        if (wert === "" || wert === DEFAULT_SUFFIXES[fn]) delete this.plugin.settings.imageSuffixes[fn];
        else this.plugin.settings.imageSuffixes[fn] = wert;
        void this.plugin.saveSettings();
        const hatEintrag = fn in this.plugin.settings.imageSuffixes;
        if (hatteEintrag !== hatEintrag) refreshSettingsTab(this);
      });
    });
    if (aktuell !== "") {
      setting.addExtraButton((b) => b.setIcon("rotate-ccw").setTooltip(t("settings.imageFunctions.reset"))
        .onClick(() => {
          delete this.plugin.settings.imageSuffixes[fn];
          void this.plugin.saveSettings();
          refreshSettingsTab(this);
        }));
    }
  }

}
