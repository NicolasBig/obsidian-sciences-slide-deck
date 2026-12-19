import { describe, it, expect, beforeEach } from "vitest";
import { pickLang, setLang, t, STRINGS_EN, STRINGS_DE } from "../src/i18n";
import type { WarningSeverity } from "../src/vendor/deck-core/pure/constraints/engine";

describe("i18n", () => {
  beforeEach(() => setLang("en"));
  it("pickLang maps locale prefix", () => { expect(pickLang("de-DE")).toBe("de"); expect(pickLang("fr")).toBe("en"); });
  it("interpolates positional args", () => { expect(t("export.done", 3)).toContain("3"); });
  it("falls back en -> key", () => { expect(t("does.not.exist")).toBe("does.not.exist"); });
});

describe("theme-handling strings", () => {
  it("has EN + DE for the new keys", () => {
    const keys = ["toolbar.theme", "toolbar.setTheme", "source.frontmatter", "source.default", "source.unsaved",
      "settings.themesFolder.name", "settings.openFolder.button", "settings.exportTheme.button",
      "settings.availableThemes.name", "settings.hideFolder.name"];
    setLang("en");
    for (const k of keys) expect(t(k), `EN ${k}`).not.toBe(k);
    setLang("de");
    for (const k of keys) expect(t(k), `DE ${k}`).not.toBe(k);
    setLang("en");
  });
});

describe("export notices", () => {
  it("has EN + DE for notice.pdfOpened", () => {
    setLang("en"); expect(t("notice.pdfOpened", "x.html")).not.toBe("notice.pdfOpened");
    setLang("de"); expect(t("notice.pdfOpened", "x.html")).not.toBe("notice.pdfOpened");
    setLang("en");
  });
});

describe("EN/DE parity", () => {
  it("every EN key has a DE translation and vice versa", () => {
    expect(Object.keys(STRINGS_DE).sort()).toEqual(Object.keys(STRINGS_EN).sort());
  });
});

describe("warning severity strings", () => {
  // Vollstaendigkeits-Waechter (CORE-TEST-04): dieser Record ist TOTAL ueber
  // WarningSeverity — bringt ein kuenftiges deck-core eine weitere Schwere mit,
  // bricht der typecheck hier, statt dass die Oberflaeche stumm einen Schluessel
  // anzeigt (t() faellt auf den Schluessel zurueck, nicht auf EN).
  const ALL: Record<WarningSeverity, true> = { error: true, warn: true, info: true };

  it("has EN + DE for every severity the core can emit", () => {
    for (const sev of Object.keys(ALL) as WarningSeverity[]) {
      const k = `warn.severity.${sev}`;
      setLang("en");
      expect(t(k), `EN ${k}`).not.toBe(k);
      setLang("de");
      expect(t(k), `DE ${k}`).not.toBe(k);
    }
    setLang("en");
  });
});

describe("Sprachmix im Settings-Tab (Welle 14)", () => {
  it("die deutsche Oberfläche führt die Überschrift einsprachig", () => {
    expect(STRINGS_DE["settings.heading"]).toBe("Foliensatz");
  });
  it("die englische Oberfläche bleibt unverändert", () => {
    expect(STRINGS_EN["settings.heading"]).toBe("Slide deck");
  });
});
