import { Plugin, getLanguage, TFile, TAbstractFile, MarkdownView } from "obsidian";
import { galleryText, openSlideGallery } from "./slide-gallery";
import { exportPdf, exportImages, exportHtml, exportPptx } from "./export";
import { setMoleculeLibrary } from "./molecule";
import { setBibliographyPath } from "./citations";
import { SlideDeckHubView, VIEW_TYPE_HUB } from "./hub-view";
import { t, pickLang, setLang } from "./i18n";
import { SlideDeckSettings, SlideDeckSettingTab, migrateLegacyThemeKeys, loadSettings } from "./settings";
import { ThemeStore } from "./theme-registry";
import { isInFolder } from "./vendor/kit/folder-scope";
import { installFolderHide, type FolderHideHandle } from "./vendor/kit-obsidian/folder-hide";

export default class SlideDeckPlugin extends Plugin {
  declare public settings: SlideDeckSettings;
  public themeStore!: ThemeStore;
  private folderHide: FolderHideHandle | null = null;
  private settingTab: SlideDeckSettingTab | null = null;

  async onload(): Promise<void> {
    setLang(pickLang(getLanguage()));
    // Slide Deck HTML: 3Dmol.js ships next to main.js; without it molecules fall back to a labelled frame.
    try { setMoleculeLibrary(await this.app.vault.adapter.read(`${this.manifest.dir ?? ""}/3Dmol-min.js`)); } catch { setMoleculeLibrary(null); }
    const loaded = loadSettings(await this.loadData());
    this.settings = migrateLegacyThemeKeys(loaded.settings);
    setBibliographyPath(this.settings.bibliography);
    // An old data.json still carried the settings of the removed AI features: save once so they are gone.
    if (loaded.hadAiKeys) await this.saveSettings();

    this.themeStore = new ThemeStore(this.app, () => this.settings.themesFolder);
    await this.themeStore.refresh();
    // After layout-ready, not here: the hide targets the file explorer and adopts into
    // `rootSplit.doc`, neither of which is guaranteed to exist this early in onload.
    this.app.workspace.onLayoutReady(() => this.applyFolderHide());

    this.settingTab = new SlideDeckSettingTab(this.app, this);
    this.addSettingTab(this.settingTab);
    this.registerView(VIEW_TYPE_HUB, (leaf) => new SlideDeckHubView(leaf, this));
    this.addRibbonIcon("presentation", t("cmd.openPreview"), () => void this.activatePreview());

    this.addCommand({ id: "open-preview", name: t("cmd.openPreview"), callback: () => void this.activatePreview() });
    this.addCommand({
      id: "export-pdf", name: t("cmd.exportPdf"),
      callback: () => void this.exportPdf(),
    });
    this.addCommand({
      id: "export-handout", name: t("cmd.exportHandout"),
      callback: () => void exportPdf(this.app, activeDocument, activeWindow, this.app.workspace.getActiveFile(), this.themeStore.getMap(), { theme: this.settings.defaultTheme, minFontPx: this.settings.minFontPx }, this.settings.customCss, undefined, this.settings.exportFolder, undefined, undefined, true),
    });
    this.addCommand({
      id: "export-images", name: t("cmd.exportImages"),
      callback: () => void exportImages(this.app, activeDocument, activeWindow, this.app.workspace.getActiveFile(), this.themeStore.getMap(), { theme: this.settings.defaultTheme, minFontPx: this.settings.minFontPx }, this.settings.imageScale, this.settings.customCss, this.settings.exportFolder),
    });
    this.addCommand({
      id: "export-html", name: t("cmd.exportHtml"),
      callback: () => void exportHtml(this.app, activeDocument, this.app.workspace.getActiveFile(), this.themeStore.getMap(), { theme: this.settings.defaultTheme, minFontPx: this.settings.minFontPx }, this.settings.customCss, undefined, this.settings.exportFolder),
    });
    this.addCommand({
      id: "export-pptx", name: t("cmd.exportPptx"),
      callback: () => void exportPptx(this.app, activeDocument, this.app.workspace.getActiveFile(), this.themeStore.getMap(), { theme: this.settings.defaultTheme, minFontPx: this.settings.minFontPx }, this.settings.imageScale, this.settings.customCss, this.settings.exportFolder, undefined, this.settings.themesFolder),
    });
    // Slide Deck HTML: gallery of ready-made slides (also the "+" button of the preview)
    this.addCommand({
      id: "insert-slide", name: galleryText("command"),
      editorCallback: (_editor, ctx) => {
        const view = ctx instanceof MarkdownView ? ctx : null;
        const raw: unknown = view?.file ? this.app.metadataCache.getFileCache(view.file)?.frontmatter?.theme : undefined;
        const theme = this.themeStore.resolve(typeof raw === "string" ? raw : this.settings.defaultTheme).key;
        openSlideGallery(this.app, view, { theme, registry: this.themeStore.getMap(), customCss: this.settings.customCss, after: () => void this.refreshActivePreview() });
      },
    });

    // Refresh the registry when a .css under the themes folder is added/removed/renamed.
    // Leerer Themes-Ordner heißt „kein Ordner“ (Standard von isInFolder), wie vorher mit startsWith.
    const underThemes = (path: string) => isInFolder(path, this.settings.themesFolder) && path.toLowerCase().endsWith(".css");
    const onVault = (f: TAbstractFile) => { if (underThemes(f.path)) void this.refreshThemes(); };
    // After the layout is ready: while the vault loads, Obsidian fires `create` for every existing file.
    this.app.workspace.onLayoutReady(() => {
      this.registerEvent(this.app.vault.on("create", (f) => { if (f instanceof TFile) onVault(f); }));
      this.registerEvent(this.app.vault.on("delete", (f) => { if (f instanceof TFile) onVault(f); }));
      this.registerEvent(this.app.vault.on("rename", (f, oldPath) => { if (f instanceof TFile && (underThemes(f.path) || underThemes(oldPath))) void this.refreshThemes(); }));
    });
  }

  async saveSettings(): Promise<void> { await this.saveData(this.settings); }

  /** PDF-Export der aktiven Notiz; `mobile` nur fuer den GUI-Smoke (siehe `exportPdf`). */
  exportPdf(opts: { mobile?: boolean } = {}): Promise<void> {
    return exportPdf(this.app, activeDocument, activeWindow, this.app.workspace.getActiveFile(), this.themeStore.getMap(), { theme: this.settings.defaultTheme, minFontPx: this.settings.minFontPx }, this.settings.customCss, undefined, this.settings.exportFolder, opts.mobile);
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
    const { themesFolder, hideThemesFolder } = this.settings;
    if (this.folderHide) {
      this.folderHide.update(themesFolder, hideThemesFolder);
      return;
    }
    this.folderHide = installFolderHide(this.mainDoc, themesFolder, hideThemesFolder, (err) => {
      console.error("slide-deck: applyFolderHide failed — themes folder stays visible (cosmetic)", err);
    });
  }

  onunload(): void {
    this.settingTab?.dispose();
    this.settingTab = null;
    this.folderHide?.remove();
    this.folderHide = null;
  }

  /** Open (or reveal) the hub and switch it to the given tab. Both commands and the ribbon
   *  icon share one leaf/view now (UI-STANDARD §8 hub) instead of two separate leaves. */
  private async activateHub(tab: "preview"): Promise<void> {
    const { workspace } = this.app;
    const existing = workspace.getLeavesOfType(VIEW_TYPE_HUB)[0];
    const leaf = existing ?? workspace.getRightLeaf(false);
    if (!leaf) return;
    await leaf.setViewState({ type: VIEW_TYPE_HUB, active: true });
    void workspace.revealLeaf(leaf);
    if (leaf.view instanceof SlideDeckHubView) leaf.view.setTab(tab);
  }

  async activatePreview(): Promise<void> { await this.activateHub("preview"); }

  /** Refresh the preview panel in every open hub leaf, regardless of which tab is active —
   *  the same guarantee the former standalone SlideDeckView gave (no active-leaf listener). */
  async refreshActivePreview(): Promise<void> {
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_HUB)) {
      if (leaf.view instanceof SlideDeckHubView) await leaf.view.refreshPreview();
    }
  }
}
