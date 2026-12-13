// vendored from obsidian-kit@0.151.0, src/apps/slide-deck/obsidian/cli.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// The plugin's actions at the Obsidian CLI (`slide-deck:<name>`), under the contract of the kit (`cli-actions`).
// Each action translates parameters into the call the surface makes and the result into an answer; the work itself is in
// `export.ts`, `frontmatter-writer.ts` and `theme-registry.ts`. The answers are English and do not go through the plugin's i18n.
import { getFrontMatterInfo, type App, type TFile } from "obsidian";
import { cliMarkdownFile, cliTargetNote, type CliAction, type CliCall } from "../../../kit-obsidian/cli-actions";
import { CliActionError, cliStateText, type CliOutcome } from "../../../kit/cli-contract";
import { THEME_ALIASES, type ThemeEntry } from "../../../deck-core/pure/presets";
import { buildThemedDeck, guardCustomCss, loadThemedDeck } from "./export";
import { setNoteTheme } from "./frontmatter-writer";
import type { GenerationHandle } from "../core/generate-deck";
import { readImageApi } from "./image/image-api";
import type { SlideDeckSettings } from "./settings";
import type { ThemeStore } from "./theme-registry";

/** What the actions read from the plugin; read on every call, so a changed setting or a new theme file counts at once. */
export interface CliHost {
  app: App;
  settings: SlideDeckSettings;
  /** Der Themen-Ordner, der gilt: der gemeinsame Wert des Settings Assistant, sonst die eigene Einstellung. */
  themesFolder: string;
  themeStore: ThemeStore;
  activeGeneration: GenerationHandle | null;
}

/** What `slide-deck:status` shows: settings and switches by name. No endpoint address, no key, no note title. */
export function cliState(host: CliHost): Record<string, unknown> {
  const s = host.settings;
  const themes = host.themeStore.getThemes();
  const run = host.activeGeneration;
  return {
    default_theme: cliStateText(s.defaultTheme),
    min_font_px: s.minFontPx,
    image_scale: s.imageScale,
    export_folder: cliStateText(s.exportFolder),
    themes_folder: cliStateText(host.themesFolder),
    hide_themes_folder: s.hideThemesFolder,
    custom_css_set: s.customCss.trim() !== "",
    custom_css_left_out: guardCustomCss(s.customCss, "en").notice !== null,
    themes: themes.length,
    user_themes: themes.filter((e) => e.source === "user").length,
    llm_endpoints: s.llmEndpoints.length,
    generation_running: run !== null,
    generation_phase: run ? run.snapshot().phase : "none",
    generation_seconds: run ? Math.max(0, Math.round((Date.now() - run.startedAt) / 1000)) : 0,
    image_generator_available: readImageApi(host.app) !== null,
  };
}

const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? "" : "s"}`;

/** The theme a caller named, by its key or by a legacy alias. The renderer would silently fall back to kami; the CLI does not. */
function knownTheme(store: ThemeStore, key: string): ThemeEntry {
  const map = store.getMap();
  if (!map.has(key) && !map.has(THEME_ALIASES[key] ?? "")) {
    throw new CliActionError("usage", `no theme "${key}"`, "slide-deck:themes lists the keys.");
  }
  return store.resolve(key);
}

function listThemes(host: CliHost): CliOutcome {
  const themes = host.themeStore.getThemes().map((e) => ({ theme: e.key, label: e.label ?? e.key, source: e.source }));
  const fallback = host.themeStore.resolve(host.settings.defaultTheme).key;
  return {
    summary: `${plural(themes.length, "theme")}, default ${fallback}.`,
    details: themes.map((e) => `${e.theme} (${e.source})`),
    effect: "none",
    data: { default_theme: fallback, themes },
  };
}

/** The note the preview would show: the one named, or the active one. */
function checkTarget(host: CliHost, call: CliCall): { file: TFile; active: boolean } {
  if (call.target?.kind === "file") return { file: cliMarkdownFile(call.target.file), active: false };
  const file = host.app.workspace.getActiveFile();
  if (!file || file.extension !== "md") throw new CliActionError("refused", "no note is active", "Name one with path= or file=.");
  return { file, active: true };
}

async function check(host: CliHost, call: CliCall): Promise<CliOutcome> {
  const { file, active } = checkTarget(host, call);
  const requested = call.values.theme;
  const override = requested === undefined ? undefined : knownTheme(host.themeStore, requested).key;
  const registry = host.themeStore.getMap();
  const defaults = { theme: host.settings.defaultTheme, minFontPx: host.settings.minFontPx };
  const loaded = await loadThemedDeck(host.app, file, defaults, registry, override);
  if (!loaded) throw new CliActionError("failed", `${file.path} cannot be read as a deck`);
  const { deck } = loaded;
  const theme = host.themeStore.resolve(deck.directives.theme).key;
  const themeSource = override !== undefined ? "parameter" : loaded.frontmatterTheme !== undefined ? "note" : "default";
  // The same build the preview and both exports use, with the same fit measurement; nothing is written.
  const built = deck.slides.length === 0 ? null : await buildThemedDeck(activeDocument, loaded, registry, host.settings.customCss, "en");
  // The custom CSS goes through the guard of the kit like in every export: with a finding it is left out as a whole, and the check says so.
  const customCssNotice = built !== null ? built.customCssNotice : guardCustomCss(host.settings.customCss, "en").notice;
  const themeCssNotice = built?.themeCssNotice ?? null;
  const warnings = (built?.warnings ?? []).map((w) => ({
    slide: w.slideIndex + 1,
    severity: w.severity,
    kind: w.kind,
    message: w.message,
    ...(w.sourceLine === undefined ? {} : { line: w.sourceLine + 1 }),
  }));
  const counts = { error: 0, warn: 0, info: 0 };
  for (const w of warnings) counts[w.severity]++;
  return {
    summary: `${active ? "The active note " : ""}${file.path}: ${plural(deck.slides.length, "slide")}, theme ${theme} (${themeSource}), ${plural(warnings.length, "warning")}.`,
    details: [...[customCssNotice, themeCssNotice].flatMap((n) => (n === null ? [] : [cliStateText(n)])), ...warnings.map((w) => `slide ${w.slide} [${w.severity}] ${w.kind}: ${w.message}`)],
    effect: "none",
    data: {
      note: file.path, active_note: active, slide_count: deck.slides.length, theme, theme_source: themeSource,
      aspect: deck.directives.aspect, warning_counts: counts, warnings,
      theme_css_problem: themeCssNotice === null ? null : cliStateText(themeCssNotice),
      custom_css_left_out: customCssNotice !== null, custom_css_problem: customCssNotice === null ? null : cliStateText(customCssNotice),
    },
  };
}

interface ThemeChange { file: TFile; key: string; previous: string | null; changes: boolean }

/** What setting the theme would do to the note: reads only. The dry run and the real run share it. */
async function planThemeChange(host: CliHost, call: CliCall): Promise<ThemeChange> {
  const file = cliTargetNote(call);
  const key = knownTheme(host.themeStore, call.values.theme ?? "").key;
  const frontmatter = host.app.metadataCache.getFileCache(file)?.frontmatter;
  if (!frontmatter) {
    const block = getFrontMatterInfo(await host.app.vault.read(file));
    if (block.exists && block.frontmatter.trim() !== "") {
      throw new CliActionError("refused", `the frontmatter of ${file.path} cannot be read (or Obsidian has not read it yet); nothing was written`, "Repair the block in the note, or run it again.");
    }
  }
  const raw: unknown = frontmatter?.theme;
  const previous = typeof raw === "string" ? raw : null;
  return { file, key, previous, changes: previous !== key };
}

function themeOutcome(plan: ThemeChange, preview: boolean): CliOutcome {
  const data = { note: plan.file.path, theme: plan.key, previous_theme: plan.previous };
  if (!plan.changes) return { summary: `${plan.file.path} already has theme ${plan.key}.`, effect: "unchanged", data };
  return {
    summary: `${preview ? "Would set" : "Set"} theme ${plan.key} in the frontmatter of ${plan.file.path}.`,
    effect: "changed",
    paths: [plan.file.path],
    data,
  };
}

export function slideDeckCliActions(host: CliHost): CliAction[] {
  return [
    {
      name: "themes",
      description: "List the themes that theme= accepts, built-in and from the themes folder.",
      writes: false,
      run: () => listThemes(host),
    },
    {
      name: "check",
      description: "Build the deck of a note as the preview does and list its slide count and readability warnings; without a target, of the active note. Writes nothing.",
      writes: false,
      scope: ["path", "file"],
      params: [{ name: "theme", description: "Try this theme instead of the one of the note or the default.", value: "<key>" }],
      run: (call) => check(host, call),
    },
    {
      name: "set-theme",
      description: "Write theme: into the frontmatter of a note, as the Set button of the preview does; Obsidian rewrites the frontmatter block. A legacy alias is written as the theme it stands for.",
      writes: true,
      dryRun: true,
      scope: ["path", "file"],
      params: [{ name: "theme", description: "The theme to set.", value: "<key>", required: true }],
      preview: async (call) => themeOutcome(await planThemeChange(host, call), true),
      run: async (call) => {
        const plan = await planThemeChange(host, call);
        if (plan.changes) await setNoteTheme(host.app, plan.file, plan.key);
        return themeOutcome(plan, false);
      },
    },
  ];
}
