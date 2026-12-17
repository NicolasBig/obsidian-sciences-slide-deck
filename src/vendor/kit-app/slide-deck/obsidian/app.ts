// vendored from obsidian-kit@0.158.0, src/apps/slide-deck/obsidian/app.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { Notice, normalizePath, type App, type MarkdownPostProcessorContext, type Plugin } from "obsidian";
import { errorMessage } from "../../../kit/error-message";
import { initPluginLanguage } from "../../../kit-obsidian/plugin-language";
import { openNote } from "../../../kit-obsidian/open-note";
import { openSidebarView } from "../../../kit-obsidian/sidebar-view";
import { watchFolder } from "../../../kit-obsidian/watch-folder";
import { watchSharedSetting } from "../../../kit-obsidian/shared-settings";
import { ThemeSourceStore } from "../../../kit-obsidian/theme-source-store";
import { builtinThemeEntries } from "../../../deck-core/pure/deck-css";
import { THEME_ALIASES } from "../../../deck-core/pure/presets";
import { VENDOR_CSS } from "../core/vendor-css";
import { exportPdf, exportImages } from "./export";
import { cliState, slideDeckCliActions } from "./cli";
import { registerCliActions } from "../../../kit-obsidian/cli-actions";
import { SlideDeckHubView, VIEW_TYPE_HUB } from "./hub-view";
import { t } from "../strings";
import { DEFAULT_SETTINGS, SlideDeckSettings, SlideDeckSettingTab, migrateLegacyThemeKeys, loadSettingsWithReport } from "./settings";
import { ThemeStore } from "./theme-registry";
import { createNote } from "../../../kit-obsidian/create-note";
import { installFolderHide, type FolderHideHandle } from "../../../kit-obsidian/folder-hide";
import { runGenerateDeck, type GenState, type GenerateResult, type GenerationHandle } from "../core/generate-deck";
import { deckClient } from "./llm-client";
import { deckConnectionOptions } from "./llm/connection";
import { createLlmConnection, type LlmConnection } from "../../../kit-obsidian/llm-connection";
import { buildDeckPrompt } from "../../../deck-core/pure/llm/deck-prompt";
import { getAuthoringContract } from "../../../deck-core/pure/constraints/contract";
import { registerSlotCard } from "./image/slot-card";
import type { CardState } from "../core/image/slot-card-model";
import { readImageGenerationApi } from "../../../kit-obsidian/capability-apis";
import { ensureImageGenerationReady } from "../../../kit/image-generation-api";
import { parseSlot, filledMarkdown, replaceSlot, findSlotOnce, fenceSlot } from "../core/image/slot-format";
import { buildRequest } from "../core/image/functions";
import { insertImageSlot } from "./image/insert-slot";

export interface DeckGenInput {
  sourceBody: string; slideTarget: number | "auto"; hint: string;
  themeKey: string; model: string; targetPath: string; replace: boolean;
  sourceLink: string; // "[[Note]]" backlink to the origin note
}

/** Der Ablauf des Plugins slide-deck (Welle 42, aus dem Plugin-`main.ts` gehoben). Die Klasse `extends Plugin` bleibt im Plugin; was dort am Objekt stand, reicht `mountSlideDeck` als Naht durch (`../index`). */
export class SlideDeckApp {
  public settings!: SlideDeckSettings;
  public themeStore!: ThemeStore;
  /** Die Theme-Quelle des Kits, nur fuer die Zeilen „Themen-Ordner“ und „Eigenes CSS“ der Einstellungen (und den gemeinsamen Ordner); die Themes des Decks haelt weiter `themeStore` (deck-core). */
  public themeSource!: ThemeSourceStore;
  private folderHide: FolderHideHandle | null = null;
  public activeGeneration: GenerationHandle | null = null;
  /** Die ganze LLM-Anbindung: Endpunkt-Quelle, Modellliste, Anfrage-Parameter, Client, Settings-Abschnitte. */
  public llm!: LlmConnection;
  private settingTab: SlideDeckSettingTab | null = null;

  constructor(public readonly plugin: Plugin) {}

  get app(): App { return this.plugin.app; }

  /** Der Themen-Ordner, der gilt: der gemeinsame Wert des Settings Assistant, sonst die eigene Einstellung (die Vorgabe `Slide-Deck-Themes` bleibt, wer nie gespeichert hat, behaelt seinen Ordner). */
  get themesFolder(): string {
    const info = this.themeSource.folderInfo();
    return info.shared ? info.value : this.settings.themesFolder;
  }

  registerMarkdownCodeBlockProcessor(...args: Parameters<Plugin["registerMarkdownCodeBlockProcessor"]>): ReturnType<Plugin["registerMarkdownCodeBlockProcessor"]> {
    return this.plugin.registerMarkdownCodeBlockProcessor(...args);
  }

  async load(): Promise<void> {
    initPluginLanguage();
    const loaded = loadSettingsWithReport(await this.plugin.loadData());
    this.settings = migrateLegacyThemeKeys(loaded.settings);
    if (loaded.dropped.length > 0) {
      new Notice(t("request.dropped", String(loaded.dropped.length)));
      console.warn("slide-deck: request settings dropped", loaded.dropped);
    }
    if (loaded.legacyTemperature !== null) new Notice(t("request.legacyTemperature", String(loaded.legacyTemperature)));
    // Legacy fields were present: save once so they are gone and the notice above cannot repeat.
    if (loaded.migrated) await this.saveSettings();

    this.llm = createLlmConnection(deckConnectionOptions({
      app: this.app, pluginId: this.plugin.manifest.id, settings: () => this.settings, save: () => this.saveSettings(),
      // Die Zeile "Thinking test" im Tab haengt an der Familie des Endpunkts und folgt ihm so, auch im geoeffneten Tab.
      onResolved: () => this.settingTab?.onSourceResolved(),
    }));

    this.themeSource = new ThemeSourceStore({
      app: this.app,
      builtins: builtinThemeEntries(VENDOR_CSS).map((e) => ({ key: e.key, label: e.label ?? e.key })),
      defaultKey: DEFAULT_SETTINGS.defaultTheme, aliases: THEME_ALIASES, labelPrefix: "sd",
      folder: () => this.settings.themesFolder, customCss: () => this.settings.customCss,
    });
    this.themeStore = new ThemeStore(this.app, () => this.themesFolder);
    await this.themeStore.refresh();
    // After layout-ready, not here: the hide targets the file explorer and adopts into
    // `rootSplit.doc`, neither of which is guaranteed to exist this early in onload.
    this.app.workspace.onLayoutReady(() => this.applyFolderHide());

    this.settingTab = new SlideDeckSettingTab(this.app, this);
    this.plugin.addSettingTab(this.settingTab);
    this.plugin.registerView(VIEW_TYPE_HUB, (leaf) => new SlideDeckHubView(leaf, this));
    registerSlotCard(this);
    this.plugin.addRibbonIcon("wand-2", t("cmd.generateDeck"), () => void this.activateGenerateView());

    this.plugin.addCommand({ id: "open-preview", name: t("cmd.openPreview"), callback: () => void this.activatePreview() });
    this.plugin.addCommand({
      id: "export-pdf", name: t("cmd.exportPdf"),
      callback: () => void this.exportPdf(),
    });
    this.plugin.addCommand({
      id: "export-images", name: t("cmd.exportImages"),
      callback: () => void exportImages(this.app, activeDocument, this.app.workspace.getActiveFile(), this.themeStore.getMap(), { theme: this.settings.defaultTheme, minFontPx: this.settings.minFontPx }, this.settings.imageScale, this.settings.customCss, this.settings.exportFolder),
    });
    this.plugin.addCommand({
      id: "insert-image-slot", name: t("cmd.insertImageSlot"),
      editorCallback: (editor) => void insertImageSlot(this.app, editor),
    });
    this.plugin.addCommand({ id: "generate-deck", name: t("cmd.generateDeck"), callback: () => void this.activateGenerateView() });
    this.plugin.addCommand({
      id: "generate-deck-now",
      name: t("cmd.generateDeckNow"),
      checkCallback: (checking) => {
        if (this.app.workspace.getActiveFile()?.extension !== "md") return false;
        if (!checking) void this.generateNow();
        return true;
      },
    });

    // The commands at the Obsidian CLI (`slide-deck:status` and the actions of `cli.ts`); nothing on an app without the API.
    registerCliActions(this.plugin, slideDeckCliActions(this), { state: () => cliState(this) });

    // Refresh the registry when a .css under the themes folder is added/removed/renamed (only direct files count, as `themeStore` lists them).
    watchFolder(this.app, this.plugin, { folder: () => this.themesFolder, extensions: ["css"], recursive: false, events: ["create", "delete", "rename"] },
      () => { void this.refreshThemes(); });
    // The shared themes folder (Settings Assistant) can change while Obsidian runs: scan and hide the new one.
    watchSharedSetting(this.app, this.plugin, "themesFolder", () => { void this.refreshThemes(); this.applyFolderHide(); });
  }

  /** Speichert und zieht das Ausblenden des Themen-Ordners nach (Ordner oder Schalter koennen sich geaendert haben); vor `onLayoutReady` gibt es noch keinen Griff, dort richtet `applyFolderHide` ihn ein. */
  async saveSettings(): Promise<void> {
    await this.plugin.saveData(this.settings);
    this.folderHide?.update(this.themesFolder, this.settings.hideThemesFolder);
  }

  /** PDF-Export der aktiven Notiz; `mobile` nur fuer den GUI-Smoke (siehe `exportPdf`). */
  exportPdf(opts: { mobile?: boolean } = {}): Promise<void> {
    return exportPdf(this.app, activeDocument, activeWindow, this.app.workspace.getActiveFile(), this.themeStore.getMap(), { theme: this.settings.defaultTheme, minFontPx: this.settings.minFontPx }, this.settings.customCss, undefined, this.settings.exportFolder, opts.mobile);
  }

  async runSlot(source: string, ctx: MarkdownPostProcessorContext, onState: (s: CardState) => void): Promise<void> {
    const api = readImageGenerationApi(this.app);
    if (!api) { onState({ kind: "unavailable" }); return; }
    // Der Vertrag von local-image-generator sagt zu, dass seine Aufrufe nicht werfen — aber
    // ein FREMDES Plugin kann trotzdem werfen, und ohne dieses try bliebe die Karte fuer den
    // Rest der Sitzung im Lade-Zustand haengen. Jede Ausnahme endet deshalb im sichtbaren
    // error-Zustand, nie in einem haengenden.
    try {
      // W2: der Block muss VOR dem minutenlangen Lauf eindeutig auffindbar sein — die Spec
      // verlangt "geschrieben -> geprueft -> gerechnet", nicht umgekehrt. Drei der Faelle, in
      // denen das Rueckschreiben sonst scheitert (andere Fence-Form, Mehrfachvorkommen,
      // Einrueckung), sind schon jetzt sichtbar; nur "waehrend des Laufs geaendert" ist es
      // nicht — dafuer bleibt die Pruefung nach dem Lauf weiter unten stehen.
      const voll = fenceSlot(source);
      const vorDatei = this.app.vault.getFileByPath(ctx.sourcePath);
      if (!vorDatei) {
        onState({ kind: "error", message: t("image.slot.notFound") });
        return;
      }
      const vorInhalt = await this.app.vault.read(vorDatei);
      if (!findSlotOnce(vorInhalt, voll)) {
        onState({ kind: "error", message: t("image.slot.notFound") });
        return;
      }

      const status = await ensureImageGenerationReady(api);
      if (!status.ready) {
        // `reason` ist UNABHAENGIG von `ready` typisiert — `ready:false, reason:null` ist eine
        // gueltige Kombination und darf NICHT durchfallen: das Backend hat sich gerade selbst
        // als nicht bereit gemeldet. Kein erfundener Fehlgrund, sondern eine ehrliche Meldung.
        if (status.reason) onState({ kind: "blocked", reason: status.reason });
        else onState({ kind: "error", message: t("image.fail.not-ready") });
        return;
      }

      const block = parseSlot(source);
      const req = buildRequest(block, status.capabilities, this.settings.imageSuffixes);
      onState({ kind: "running", phase: "loading-model", pct: null });

      const res = await api.generate({ ...req,
        onProgress: (pct, phase) => onState({ kind: "running", phase, pct }) });
      if (!res.ok) {
        if (res.reason === "failed") onState({ kind: "error", message: t("image.fail.failed", res.message) });
        else if (res.reason === "aborted" || res.reason === "unsupported") onState({ kind: "error", message: t("image.fail.failed", res.reason) });
        else onState({ kind: "blocked", reason: res.reason });
        return;
      }

      // `createNote` bewusst WEGGELASSEN: dann gilt die Einstellung des Nutzers in LIG.
      const saved = await api.save(res.image);
      if (!saved.ok) { onState({ kind: "error", message: t("image.fail.write-failed", saved.message) }); return; }

      const datei = this.app.vault.getFileByPath(ctx.sourcePath);
      // Erzeugen UND Speichern sind an dieser Stelle bereits geglueckt — das Bild existiert,
      // wir koennen es nur nicht mehr einsetzen. Fuer den Nutzer ist das derselbe Fall wie
      // "Block nicht mehr auffindbar": er braucht den Pfad SEINES BILDES, nicht den der Notiz.
      if (!datei) { onState({ kind: "error", message: t("image.slot.lost", saved.imagePath) }); return; }

      // Der Block wird ueber TEXTIDENTITAET wiedergefunden, nicht ueber die Zeilen aus
      // getSectionInfo: zwischen Start und Ende liegen Minuten, in denen die Notiz sich
      // geaendert haben kann. Nicht gefunden oder mehrdeutig -> NICHT schreiben.
      const ersatz = filledMarkdown(block.funktion, block.prompt, saved.imagePath);
      let getroffen = false;
      await this.app.vault.process(datei, (inhalt) => {
        const neu = replaceSlot(inhalt, voll, ersatz);
        if (neu === null) return inhalt;
        getroffen = true;
        return neu;
      });
      if (getroffen) onState({ kind: "done", path: saved.imagePath });
      else onState({ kind: "error", message: t("image.slot.lost", saved.imagePath) });
    } catch (err) {
      onState({ kind: "error", message: t("image.fail.failed", errorMessage(err)) });
    }
  }

  /** Re-scan the themes folder, then refresh any open preview so the dropdown reflects it. */
  async refreshThemes(): Promise<void> {
    await this.themeStore.refresh();
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_HUB)) {
      if (leaf.view instanceof SlideDeckHubView) void leaf.view.refreshPreview();
    }
  }

  /** The main window's document — where the file explorer lives. Deliberately NOT
   *  `activeDocument`: at load time that can point at a restored popout window, and adopting
   *  a constructed sheet into a document from another realm throws NotAllowedError ("Sharing
   *  constructed stylesheets in multiple documents") — that killed onload (0.4.0, Windows +
   *  popout), and the 0.5.0 activeDocument-realm fix still parked the CSS in the popout, away
   *  from the explorer. `rootSplit.doc` is the bundle's own realm, so constructor-document ==
   *  adopt target always. */
  private get mainDoc(): Document {
    return this.app.workspace.rootSplit.doc;
  }

  /** Apply (or clear) the explorer-hide stylesheet for the themes folder (kit `folder-hide`).
   *  The kit handle owns the sheet and swallows errors into `onError` — the hide is cosmetic
   *  and must never break plugin load. */
  applyFolderHide(): void {
    const themesFolder = this.themesFolder;
    const { hideThemesFolder } = this.settings;
    if (this.folderHide) {
      this.folderHide.update(themesFolder, hideThemesFolder);
      return;
    }
    this.folderHide = installFolderHide(this.mainDoc, themesFolder, hideThemesFolder, (err) => {
      console.error("slide-deck: applyFolderHide failed — themes folder stays visible (cosmetic)", err);
    });
  }

  unload(): void {
    this.settingTab?.dispose();
    this.settingTab = null;
    this.folderHide?.remove();
    this.folderHide = null;
  }

  /** Open (or reveal) the hub and switch it to the given tab. Both commands and the ribbon
   *  icon share one leaf/view now (UI-STANDARD §8 hub) instead of two separate leaves. */
  private async activateHub(tab: "preview" | "generate"): Promise<void> {
    const leaf = await openSidebarView(this.app.workspace, VIEW_TYPE_HUB);
    if (leaf?.view instanceof SlideDeckHubView) leaf.view.setTab(tab);
  }

  async activatePreview(): Promise<void> { await this.activateHub("preview"); }

  /** Open (or reveal) the hub on the generation tab. */
  async activateGenerateView(): Promise<void> { await this.activateHub("generate"); }

  /** Befehl `generate-deck-now`: Hub auf „Erzeugen“ öffnen und den Lauf mit der aktiven Notiz starten. */
  async generateNow(): Promise<void> {
    await this.activateHub("generate");
    const view = this.app.workspace.getLeavesOfType(VIEW_TYPE_HUB)[0]?.view;
    if (view instanceof SlideDeckHubView) await view.generateNow();
  }

  /** Refresh the preview panel in every open hub leaf, regardless of which tab is active —
   *  the same guarantee the former standalone SlideDeckView gave (no active-leaf listener). */
  async refreshActivePreview(): Promise<void> {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_HUB)) {
      if (leaf.view instanceof SlideDeckHubView) await leaf.view.refreshPreview();
    }
  }

  /** Open a generated deck note, then activate + refresh the preview (order matters). */
  async openDeckNote(path: string): Promise<void> {
    const file = this.app.vault.getFileByPath(normalizePath(path));
    if (!file) return;
    const opened = await openNote(this.app, file);
    if (!opened.ok) { console.warn("slide-deck: deck note not opened", opened); return; }
    await this.activatePreview();
    await this.refreshActivePreview();
  }

  /** Write the deck note, returning the path actually written. Replace overwrites in place; a copy
   *  (or an occupied create target) goes through the kit's `createNote`: folder created on demand, name
   *  through the filename policy, a fresh " N" suffix when taken. */
  private async writeDeckNote(path: string, markdown: string, replace: boolean): Promise<string> {
    const p = normalizePath(path);
    const existing = this.app.vault.getFileByPath(p);
    if (existing && replace) { await this.app.vault.modify(existing, markdown); return p; }
    const cut = p.lastIndexOf("/");
    const res = await createNote(this.app, { folder: cut < 0 ? "" : p.slice(0, cut), name: p.slice(cut + 1).replace(/\.md$/i, ""), content: markdown, caller: this.plugin.manifest.id });
    if (!res.ok) throw new Error(res.message);
    return res.path;
  }

  /** The messages a generation sends: system prompt (contract and rules) and the source note. The sidebar view measures the context against exactly these. */
  deckMessages(sourceBody: string, slideTarget: number | "auto", hint: string): ReturnType<typeof buildDeckPrompt> {
    const contract = getAuthoringContract({ theme: this.settings.defaultTheme, aspect: "16:9", minFontPx: this.settings.minFontPx });
    return buildDeckPrompt(sourceBody, { slideTarget, hint }, contract);
  }

  /** Start a generation. Returns a handle the modal attaches to; the run survives modal close. */
  startDeckGeneration(input: DeckGenInput): GenerationHandle {
    const controller = new AbortController();
    let state: GenState = { phase: "running", attempt: 1, content: "", reasoning: "" };
    const subs = new Set<(s: GenState) => void>();
    const notify = (s: GenState): void => { state = s; for (const fn of subs) fn(s); };

    const messages = this.deckMessages(input.sourceBody, input.slideTarget, input.hint);
    const client = deckClient(this.llm, input.model);

    const done: Promise<GenerateResult> = (async () => {
      const result = await runGenerateDeck({ client, messages, themeKey: input.themeKey, sourceLink: input.sourceLink, model: input.model, signal: controller.signal, onState: notify, parseHtml: (html) => new DOMParser().parseFromString(html, "text/html") });
      if (result.status === "ok" && result.markdown != null) {
        try {
          const writtenPath = await this.writeDeckNote(input.targetPath, result.markdown, input.replace);
          await this.openDeckNote(writtenPath);
          if (result.usedFallback) new Notice(t("deck.error.cors"));
          if (result.sanitizedSlides?.length) new Notice(t("deck.notice.sanitized", result.sanitizedSlides.join(", ")));
          new Notice(result.incomplete ? t("deck.notice.incomplete") : t("deck.notice.done", writtenPath));
        } catch (e) {
          // A write/open failure (create race, folder collision, refresh error) must not reject `done`
          // — surface it as an error state so the modal clears its timer and shows the reason.
          const msg = (e as Error).message;
          notify({ phase: "error", attempt: state.attempt, content: state.content, reasoning: state.reasoning, error: msg });
          new Notice(t("deck.error.write", msg));
          return { status: "fatal", error: msg, kind: "format" };
        }
      } else if (result.status === "fatal") {
        notify({ phase: "error", attempt: state.attempt, content: state.content, reasoning: state.reasoning, error: result.error });
        new Notice(result.kind === "server" ? t("deck.error.envelope", result.error ?? "") : result.kind === "remote" ? t("deck.error.remote", result.error ?? "") : t("deck.error.invalid", result.error ?? ""));
      }
      return result;
    })();
    void done.finally(() => { if (this.activeGeneration === handle) this.activeGeneration = null; });

    const handle: GenerationHandle = {
      snapshot: () => state,
      subscribe: (fn) => { subs.add(fn); return () => { subs.delete(fn); }; },
      abort: () => controller.abort(),
      done,
      targetLabel: input.targetPath,
      startedAt: Date.now(),
    };
    this.activeGeneration = handle;
    return handle;
  }
}
