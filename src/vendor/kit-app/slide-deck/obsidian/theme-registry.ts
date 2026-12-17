// vendored from obsidian-kit@0.158.0, src/apps/slide-deck/obsidian/theme-registry.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { type App } from "obsidian";
import { mergeThemes, listThemes, resolveTheme, type ThemeEntry, type ThemeRegistry } from "../../../deck-core/pure/presets";
import { builtinThemeEntries, userThemeEntry } from "../../../deck-core/pure/deck-css";
import { scanThemeFiles } from "../../../kit-obsidian/theme-scan";
import { checkThemeCss, type ThemeCssFinding } from "../../../kit/theme-css-check";
import { themeCssFindingText, THEME_SETTING_STRINGS_DE, THEME_SETTING_STRINGS_EN } from "../../../kit-obsidian/theme-settings";
import { tIn } from "../strings";
import { VENDOR_CSS } from "../core/vendor-css";

/** Befunde der Theme-Dateien, deren CSS fehlt, je Registry und Schluessel: so wandern sie mit der Registry zu jedem Aufrufer von `buildThemedDeck`. */
const leftOut = new WeakMap<ThemeRegistry, ReadonlyMap<string, ThemeCssFinding[]>>();

/** So viele Befunde stehen in einer Meldung. */
const MAX_FINDINGS = 3;

/** Die Meldung, wenn das Theme `key` ohne sein CSS gebaut wird (Datei aus dem Themen-Ordner mit Befund), sonst `null`. */
export function themeFileNotice(registry: ThemeRegistry, key: string, lang: "en" | "de"): string | null {
  const findings = leftOut.get(registry)?.get(key);
  if (!findings) return null;
  const strings = lang === "de" ? THEME_SETTING_STRINGS_DE : THEME_SETTING_STRINGS_EN;
  return tIn(lang, "notice.themeCssLeftOut", key, findings.slice(0, MAX_FINDINGS).map((f) => themeCssFindingText(strings, f)).join("; "));
}

/** Owns the merged theme registry (builtins + user .css). refresh() re-scans the folder. */
export class ThemeStore {
  private map: ThemeRegistry = mergeThemes(builtinThemeEntries(VENDOR_CSS), []).map;
  constructor(private app: App, private getFolder: () => string) {}

  getMap(): ThemeRegistry { return this.map; }
  getThemes(): ThemeEntry[] { return listThemes(this.map); }
  resolve(key: string): ThemeEntry { return resolveTheme(this.map, key); }

  async refresh(): Promise<void> {
    const { themes: files } = await scanThemeFiles(this.app.vault.adapter, this.getFolder());
    // Eine Theme-Datei geht durch dieselbe Wache wie das eigene CSS (`checkThemeCss`): mit Befund fehlt ihr CSS als Ganzes (kein Umschreiben), das Theme bleibt waehlbar.
    const findings = new Map(files.map((f) => [f.key, checkThemeCss(f.css)] as const).filter(([, found]) => found.length > 0));
    const users = files.map((f) => userThemeEntry(f.key, findings.has(f.key) ? "" : f.css, VENDOR_CSS));
    const { map, warnings } = mergeThemes(builtinThemeEntries(VENDOR_CSS), users);
    this.map = map;
    leftOut.set(map, findings);
    for (const w of warnings) console.warn(`[slide-deck] ${w}`);
  }
}
