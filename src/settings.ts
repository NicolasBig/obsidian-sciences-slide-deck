import { AbstractInputSuggest, App, Notice, PluginSettingTab, Setting, type SettingDefinitionItem } from "obsidian";
import type SlideDeckPlugin from "./main";
import { t } from "./i18n";
import { bibliographySource, libraryCount, setBibliographyPath } from "./citations";
import { revealFolder, writeThemeCss } from "./theme-source";
import { THEME_ALIASES } from "./vendor/deck-core/pure/presets";
import { githubHelpUrls, helpSettingDefinition } from "./vendor/kit-obsidian/help-setting";
import { writeClipboard } from "./vendor/kit/clipboard";
import { mergeSettings } from "./vendor/kit/settings";
import { renderSettingDefinitions, refreshSettingsTab, installTabRefreshOnOpen } from "./vendor/kit-obsidian/settings_walker";

export interface SlideDeckSettings {
  defaultTheme: string;
  minFontPx: number;
  imageScale: number;
  customCss: string;
  exportFolder: string;
  themesFolder: string;
  hideThemesFolder: boolean;
  /** Sciences slide deck: CSL-JSON file (Zotero, Better BibTeX export) for `[@key]` citations. */
  bibliography: string;
}
export const DEFAULT_SETTINGS: SlideDeckSettings = {
  defaultTheme: "kami", minFontPx: 24, imageScale: 2, customCss: "",
  exportFolder: "Slide-Deck-Export", themesFolder: "Slide-Deck-Themes", hideThemesFolder: true,
  bibliography: "",
};

/** Keys of the removed AI features (deck generation, image slots): dropped from an old data.json. */
const AI_KEYS = ["llmEndpoints", "choice", "llmModel", "llmMaxTokens", "request", "imageSuffixes", "llmSuppressThinking", "llmTemperature"];

/** Merge persisted data over defaults; `hadAiKeys` tells the caller to save once so they are gone. */
export function loadSettings(raw: unknown): { settings: SlideDeckSettings; hadAiKeys: boolean } {
  const merged = mergeSettings(DEFAULT_SETTINGS, raw) as SlideDeckSettings & Record<string, unknown>;
  const hadAiKeys = AI_KEYS.some((k) => k in merged);
  for (const k of AI_KEYS) delete merged[k];
  return { settings: merged, hadAiKeys };
}

/** Migrate a persisted 0.4.x `defaultTheme` (e.g. "default"/"dark") to its Nordstern successor
 *  via THEME_ALIASES. Pure — call once right after settings are loaded, before anything reads
 *  `settings.defaultTheme`. Unknown/canonical keys pass through untouched. */
export function migrateLegacyThemeKeys(s: SlideDeckSettings): SlideDeckSettings {
  const alias = THEME_ALIASES[s.defaultTheme];
  return alias ? { ...s, defaultTheme: alias } : s;
}

/** Declarative settings tab (Obsidian ≥ 1.13: getSettingDefinitions, not the deprecated
 *  imperative display()). Plain controls bind via key ↔ get/setControlValue; the two pieces
 *  that need bespoke UI (the theme-key chip list, the export dropdown+button) use render. */
export class SlideDeckSettingTab extends PluginSettingTab {
  private uninstallRefresh: () => void = () => {};

  constructor(app: App, private plugin: SlideDeckPlugin) {
    super(app, plugin);
    // The theme list (user themes come and go) must be current when the tab opens. The full rebuild is
    // `renderImperative()`, NOT `refreshUi()`: that goes through the native `update()`, which calls
    // `renderTab()` — the hook itself — and the tab would stay empty on first open.
    this.uninstallRefresh = installTabRefreshOnOpen(this, () => this.renderImperative());
  }

  getSettingDefinitions(): SettingDefinitionItem[] {
    const themes = this.plugin.themeStore.getThemes();
    const themeOptions = Object.fromEntries(themes.map((e) => [e.key, e.label ?? e.key]));
    // Hilfe-Zeile (UI-STANDARD §8): ERSTES Element, keine Gruppe. Unter 1.13 ruft der Host display()
    // nie; der Walker-Fallback zeichnet sie darunter von selbst.
    const help = helpSettingDefinition({
      ...githubHelpUrls("slide-deck"),
      texts: {
        name: t("settings.help.name"),
        desc: t("settings.help.desc"),
        openDocs: t("settings.help.openDocs"),
        reportIssue: t("settings.help.reportIssue"),
      },
    });
    return [
      help,
      {
        type: "group",
        heading: t("settings.heading"),
        items: [
          { name: t("settings.theme.name"), desc: t("settings.theme.desc"),
            control: { type: "dropdown", key: "defaultTheme", options: themeOptions } },
          { name: t("settings.availableThemes.name"), desc: t("settings.availableThemes.desc"),
            render: (setting) => this.renderThemeChips(setting) },
          { name: t("settings.minFont.name"), desc: t("settings.minFont.desc"),
            control: { type: "number", key: "minFontPx", min: 1 } },
          { name: t("settings.imageScale.name"), desc: t("settings.imageScale.desc"),
            control: { type: "number", key: "imageScale", min: 1, step: "any" } },
          { name: t("settings.exportFolder.name"), desc: t("settings.exportFolder.desc"),
            control: { type: "folder", key: "exportFolder", placeholder: DEFAULT_SETTINGS.exportFolder, includeRoot: true } },
          { name: t("settings.themesFolder.name"), desc: t("settings.themesFolder.desc"),
            control: { type: "folder", key: "themesFolder", placeholder: DEFAULT_SETTINGS.themesFolder, includeRoot: true } },
          { name: t("settings.openFolder.name"), desc: t("settings.openFolder.desc"),
            render: (setting) => {
              setting.addButton((b) => b.setButtonText(t("settings.openFolder.button"))
                .onClick(() => revealFolder(this.app, this.plugin.settings.themesFolder)));
            } },
          { name: t("settings.exportTheme.name"), desc: t("settings.exportTheme.desc"),
            render: (setting) => this.renderExportTheme(setting) },
          { name: t("settings.hideFolder.name"), desc: t("settings.hideFolder.desc"),
            control: { type: "toggle", key: "hideThemesFolder" } },
          { name: t("settings.bibliography.name"), desc: t("settings.bibliography.desc"),
            render: (setting) => this.renderBibliography(setting) },
          { name: t("settings.customCss.name"), desc: t("settings.customCss.desc"),
            control: { type: "textarea", key: "customCss" } },
        ],
      },
    ];
  }

  /** Imperative fallback for Obsidian < 1.13 (which does not call getSettingDefinitions).
   *  On ≥ 1.13 the framework renders declaratively and this is never called; it just
   *  delegates to the walker so there is a single source of truth. */
  display(): void { this.renderImperative(); }

  /** Haengt den Oeffnen-Haken aus (Plugin `onunload`). */
  dispose(): void { this.uninstallRefresh(); }

  private cleanupPrevious: () => void = () => {};

  private renderImperative(): void {
    this.cleanupPrevious();
    const { containerEl } = this;
    containerEl.empty();
    this.cleanupPrevious = renderSettingDefinitions(
      containerEl,
      this.getSettingDefinitions(),
      this,
      this.app,
    );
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
      case "themesFolder": return s.themesFolder;
      case "hideThemesFolder": return s.hideThemesFolder;
      case "customCss": return s.customCss;
      default: return undefined;
    }
  }

  /** Persist a changed control value (+ run the key's side effects), then save. */
  async setControlValue(key: string, value: unknown): Promise<void> {
    const s = this.plugin.settings;
    switch (key) {
      case "defaultTheme": s.defaultTheme = String(value); break;
      case "minFontPx": { const n = Number(value); if (Number.isFinite(n) && n > 0) s.minFontPx = n; break; }
      case "imageScale": { const n = Number(value); if (Number.isFinite(n) && n > 0) s.imageScale = n; break; }
      case "exportFolder": s.exportFolder = String(value).trim() || DEFAULT_SETTINGS.exportFolder; break;
      case "customCss": s.customCss = String(value); break;
      case "themesFolder":
        s.themesFolder = String(value).trim() || DEFAULT_SETTINGS.themesFolder;
        await this.plugin.saveSettings();
        await this.plugin.refreshThemes();
        this.plugin.applyFolderHide();
        return;
      case "hideThemesFolder":
        s.hideThemesFolder = Boolean(value);
        await this.plugin.saveSettings();
        this.plugin.applyFolderHide();
        return;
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
  /** Sciences slide deck: the CSL-JSON library, picked among the vault's .json files, with a line telling
   *  which file is used and how many references it holds (or why none). */
  private renderBibliography(setting: Setting): void {
    const status = setting.descEl.createDiv({ cls: "sd-bib-status" });
    const show = async () => {
      const src = bibliographySource(this.app);
      if (!src) { status.setText(t("settings.bibliography.none")); return; }
      if (src.outside) { status.setText(t("settings.bibliography.outside", src.path)); return; }
      const n = await libraryCount(this.app, src.path);
      if (n === null) status.setText(t("settings.bibliography.unreadable", src.path));
      else status.setText(t(src.from === "pandoc" ? "settings.bibliography.fromPandoc" : "settings.bibliography.using", src.path, n));
    };
    setting.addText((text) => {
      text.setPlaceholder(t("settings.bibliography.placeholder")).setValue(this.plugin.settings.bibliography)
        .onChange(async (v) => {
          this.plugin.settings.bibliography = v.trim();
          setBibliographyPath(this.plugin.settings.bibliography);
          await this.plugin.saveSettings();
          await show();
        });
      new JsonFileSuggest(this.app, text.inputEl);
    });
    void show();
  }

  private renderExportTheme(setting: Setting): void {
    const themes = this.plugin.themeStore.getThemes();
    let exportPick = themes[0]?.key ?? "default";
    setting.addDropdown((c) => { for (const e of themes) c.addOption(e.key, e.label ?? e.key); c.setValue(exportPick).onChange((v) => { exportPick = v; }); });
    setting.addButton((b) => b.setButtonText(t("settings.exportTheme.button")).onClick(async () => {
      const entry = this.plugin.themeStore.resolve(exportPick);
      const path = await writeThemeCss(this.app.vault.adapter, this.plugin.settings.themesFolder, entry.key, entry.themeCss);
      new Notice(t("notice.themeExported", path));
      await this.plugin.refreshThemes();
      this.refreshUi(); // a new theme file may have appeared → re-render definitions (dropdown + chips)
    }));
  }

  /** Re-render the tab. On ≥ 1.13 the declarative framework exposes update(); on the < 1.13
   *  fallback that method does not exist, so re-run our imperative display() instead. */
  private refreshUi(): void {
    refreshSettingsTab(this, () => this.renderImperative());
  }
}

/** Suggests the vault's .json files (the CSL-JSON library of the citations). */
class JsonFileSuggest extends AbstractInputSuggest<string> {
  constructor(app: App, private inputEl2: HTMLInputElement) { super(app, inputEl2); }
  getSuggestions(query: string): string[] {
    const q = query.toLowerCase();
    return this.app.vault.getFiles().filter((f) => f.extension === "json" && f.path.toLowerCase().includes(q)).map((f) => f.path).slice(0, 30);
  }
  renderSuggestion(path: string, el: HTMLElement): void { el.setText(path); }
  selectSuggestion(path: string): void {
    this.setValue(path);
    this.inputEl2.dispatchEvent(new Event("input"));
    this.close();
  }
}
