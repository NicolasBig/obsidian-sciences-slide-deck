import { describe, it, expect, vi } from "vitest";
import { PluginSettingTab } from "obsidian";
import { SlideDeckSettingTab, DEFAULT_SETTINGS, loadSettings, migrateLegacyThemeKeys, type SlideDeckSettings } from "../src/settings";

// A control definition's `key` is a plain string, so the compiler cannot prove it matches a
// case in get/setControlValue. These tests exercise the round-trip to catch a typo'd or
// unhandled key — the one bug class the type-checker can't see in the declarative migration.

function makeFakePlugin(settings: SlideDeckSettings) {
  const themes = [
    { key: "kami", source: "builtin" as const },
    { key: "kogane", source: "builtin" as const },
    { key: "mytheme", source: "user" as const },
  ];
  const calls = { saveSettings: 0, refreshThemes: 0, applyFolderHide: 0 };
  const plugin = {
    settings,
    themeStore: {
      getThemes: () => themes,
      getMap: () => new Map(themes.map((e) => [e.key, {}])),
      resolve: (k: string) => ({ key: k, themeCss: "" }),
    },
    saveSettings: vi.fn(() => { calls.saveSettings++; return Promise.resolve(); }),
    refreshThemes: vi.fn(() => { calls.refreshThemes++; return Promise.resolve(); }),
    applyFolderHide: vi.fn(() => { calls.applyFolderHide++; }),
  };
  return { plugin, calls };
}

function controlItems(tab: SlideDeckSettingTab) {
  const defs = tab.getSettingDefinitions() as Array<{ type: string; items: any[] }>;
  const items = defs.slice(1).flatMap((g) => { expect(g.type).toBe("group"); return g.items; });
  return items.filter((i) => i && typeof i === "object" && "control" in i && i.control) as Array<{ control: { key: string; type: string } }>;
}

describe("SlideDeckSettingTab (declarative)", () => {
  it("every control key is a real settings key and round-trips", async () => {
    const settings: SlideDeckSettings = { ...DEFAULT_SETTINGS };
    const { plugin, calls } = makeFakePlugin(settings);
    const tab = new SlideDeckSettingTab({} as any, plugin as any);

    const controls = controlItems(tab);
    const keys = controls.map((c) => c.control.key);
    expect(new Set(keys)).toEqual(new Set([
      "defaultTheme", "minFontPx", "imageScale", "exportFolder", "themesFolder", "hideThemesFolder", "customCss", "bibliography",
    ]));
    for (const key of keys) expect(key in DEFAULT_SETTINGS).toBe(true);

    for (const key of keys) {
      expect(tab.getControlValue(key)).toBe(settings[key as keyof SlideDeckSettings]);
    }

    const newValues: Record<string, unknown> = {
      defaultTheme: "kogane", minFontPx: 30, imageScale: 3, exportFolder: "Out", themesFolder: "Themes",
      hideThemesFolder: false, customCss: "body{}", bibliography: "refs.json",
    };
    for (const key of keys) {
      await tab.setControlValue(key, newValues[key]);
      expect(settings[key as keyof SlideDeckSettings]).toBe(newValues[key]);
      expect(tab.getControlValue(key)).toBe(newValues[key]);
    }
    expect(calls.saveSettings).toBeGreaterThanOrEqual(keys.length);
  });

  it("runs the themesFolder + hideThemesFolder side effects", async () => {
    const settings: SlideDeckSettings = { ...DEFAULT_SETTINGS };
    const { plugin, calls } = makeFakePlugin(settings);
    const tab = new SlideDeckSettingTab({} as any, plugin as any);

    await tab.setControlValue("themesFolder", "NewThemes");
    expect(settings.themesFolder).toBe("NewThemes");
    expect(calls.refreshThemes).toBe(1);
    expect(calls.applyFolderHide).toBe(1);

    await tab.setControlValue("hideThemesFolder", false);
    expect(settings.hideThemesFolder).toBe(false);
    expect(calls.applyFolderHide).toBe(2);
  });

  it("falls back to defaults on empty folder values and coerces an unknown default theme", async () => {
    const settings: SlideDeckSettings = { ...DEFAULT_SETTINGS, defaultTheme: "ghost" };
    const { plugin } = makeFakePlugin(settings);
    const tab = new SlideDeckSettingTab({} as any, plugin as any);

    // unknown persisted theme → dropdown reads back "kami" (a valid option)
    expect(tab.getControlValue("defaultTheme")).toBe("kami");

    await tab.setControlValue("exportFolder", "   ");
    expect(settings.exportFolder).toBe(DEFAULT_SETTINGS.exportFolder);
    await tab.setControlValue("themesFolder", "");
    expect(settings.themesFolder).toBe(DEFAULT_SETTINGS.themesFolder);
  });

  it("defaults to kami and coerces legacy keys through the alias map", async () => {
    expect(DEFAULT_SETTINGS.defaultTheme).toBe("kami");
    const settings: SlideDeckSettings = { ...DEFAULT_SETTINGS, defaultTheme: "dark" };
    const { plugin } = makeFakePlugin(settings);
    const tab = new SlideDeckSettingTab({} as any, plugin as any);
    expect(tab.getControlValue("defaultTheme")).toBe("kogane"); // Alias dark→kogane
  });
});

describe("migrateLegacyThemeKeys", () => {
  it("maps legacy 0.4.x keys through THEME_ALIASES", () => {
    expect(migrateLegacyThemeKeys({ ...DEFAULT_SETTINGS, defaultTheme: "default" }).defaultTheme).toBe("kami");
    expect(migrateLegacyThemeKeys({ ...DEFAULT_SETTINGS, defaultTheme: "dark" }).defaultTheme).toBe("kogane");
    expect(migrateLegacyThemeKeys({ ...DEFAULT_SETTINGS, defaultTheme: "serif" }).defaultTheme).toBe("kami");
    expect(migrateLegacyThemeKeys({ ...DEFAULT_SETTINGS, defaultTheme: "high-contrast" }).defaultTheme).toBe("sumi");
  });

  it("leaves canonical or unknown keys untouched", () => {
    expect(migrateLegacyThemeKeys({ ...DEFAULT_SETTINGS, defaultTheme: "kami" }).defaultTheme).toBe("kami");
    expect(migrateLegacyThemeKeys({ ...DEFAULT_SETTINGS, defaultTheme: "kurenai" }).defaultTheme).toBe("kurenai");
    expect(migrateLegacyThemeKeys({ ...DEFAULT_SETTINGS, defaultTheme: "ghost" }).defaultTheme).toBe("ghost");
  });

  it("does not mutate the input settings object", () => {
    const s: SlideDeckSettings = { ...DEFAULT_SETTINGS, defaultTheme: "dark" };
    const out = migrateLegacyThemeKeys(s);
    expect(s.defaultTheme).toBe("dark");
    expect(out).not.toBe(s);
  });
});

// UI-STANDARD §8 „Hilfe-Zeile (Settings)": erstes Element, „Open documentation" auf den Doku-Index
// und ein bug-Knopf auf die Issues. Unter Obsidian >= 1.13 zaehlt nur diese Liste — display()
// wird nie gerufen —, deshalb ist die Reihenfolge hier zu pruefen, nicht im Fallback.
describe("SlideDeckSettingTab — Hilfe-Zeile", () => {
  const DOCS = "https://github.com/johannes-kaindl/slide-deck/blob/main/docs/README.md";
  const ISSUES = "https://github.com/johannes-kaindl/slide-deck/issues";
  const makeTab = () => new SlideDeckSettingTab({} as any, makeFakePlugin({ ...DEFAULT_SETTINGS }).plugin as any);

  it("steht als ERSTES Element, vor jeder Gruppe", () => {
    const first = makeTab().getSettingDefinitions()[0] as any;
    expect(first.type).toBeUndefined();
    expect(first.items).toBeUndefined();
    expect(first.name).toBe("Help");
    expect(typeof first.render).toBe("function");
  });

  it("oeffnet mit dem Text-Knopf den Doku-Index und mit dem bug-Knopf die Issues", () => {
    const opened: string[] = [];
    vi.stubGlobal("window", { open: (url: string) => { opened.push(url); } });
    try {
      const first = makeTab().getSettingDefinitions()[0] as any;
      const rec: { text?: string; icon?: string; tip?: string; docsClick?: () => void; bugClick?: () => void } = {};
      const setting: any = {
        setName() { return setting; },
        setDesc() { return setting; },
        addButton(cb: (b: any) => void) {
          const b = { setButtonText(t: string) { rec.text = t; return b; }, onClick(f: () => void) { rec.docsClick = f; return b; } };
          cb(b); return setting;
        },
        addExtraButton(cb: (b: any) => void) {
          const b = {
            setIcon(i: string) { rec.icon = i; return b; },
            setTooltip(t: string) { rec.tip = t; return b; },
            onClick(f: () => void) { rec.bugClick = f; return b; },
          };
          cb(b); return setting;
        },
      };
      first.render(setting);
      expect(rec.text).toBe("Open documentation");
      expect(rec.icon).toBe("bug");
      expect(rec.tip).toBe("Report an issue");
      rec.docsClick?.();
      rec.bugClick?.();
      expect(opened).toEqual([DOCS, ISSUES]);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

// Welle 27 (A1b): die Zeile "Thinking test" haengt an der Familie des Endpunkts. Das Fake-DOM sieht keine Kaskade, aber diese Entscheidung
// steht in den Definitionen (sie lassen die Zeile weg): hier belegt, im Treiber (DT1) am echten Tab samt Wechsel im offenen Tab.
// Welle 27 (Kit 0.70.0, installTabRefreshOnOpen): der Haken traegt nur, solange sein Abbau NICHT in hide() laeuft (das Oeffnen ruft renderTab(),
// nicht display(); nach einem Abbau in hide() baut der Tab nur beim ersten Oeffnen neu). Der Abbau gehoert in onunload.
describe("SlideDeckSettingTab — Haken beim Oeffnen", () => {
  it("hide() laesst den Haken stehen, dispose() baut ihn ab", () => {
    const original = function renderTab(): void { /* native Funktion */ };
    const proto = PluginSettingTab.prototype as unknown as { renderTab?: () => void };
    proto.renderTab = original;
    try {
      const { plugin } = makeFakePlugin({ ...DEFAULT_SETTINGS });
      const tab = new SlideDeckSettingTab({} as any, plugin as any);
      const self = tab as unknown as { renderTab?: () => void };
      expect(self.renderTab).not.toBe(original); // der Konstruktor hat den Haken eingehaengt
      tab.hide();
      tab.hide(); // zweimal Oeffnen und Schliessen
      expect(self.renderTab).not.toBe(original);
      tab.dispose();
      expect(self.renderTab).toBe(original);
    } finally {
      delete proto.renderTab;
    }
  });
});

describe("loadSettings", () => {
  it("drops the settings of the removed AI features and says so", () => {
    const r = loadSettings({ minFontPx: 30, llmEndpoints: [{ url: "x" }], request: {}, imageSuffixes: {} });
    expect(r.hadAiKeys).toBe(true);
    expect(r.settings.minFontPx).toBe(30);
    expect("llmEndpoints" in r.settings || "request" in r.settings || "imageSuffixes" in r.settings).toBe(false);
    expect(loadSettings({}).hadAiKeys).toBe(false);
  });
});
