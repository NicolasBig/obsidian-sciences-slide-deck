// vendored from obsidian-kit@0.158.0, src/apps/slide-deck/obsidian/preview-view.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { MarkdownView, Notice, Platform, setIcon, type TFile } from "obsidian";
import { openNote } from "../../../kit-obsidian/open-note";
import { loadDeck } from "./adapter";
import { createIsolatedDeckIframe, type IsolatedIframe } from "../../../deck-core/dom/iframe-host";
import { PREVIEW_CHROME_CSS } from "../../../deck-core/dom/chrome-css";
import { exportPdf, exportImages, buildThemedDeck } from "./export";
import { setNoteTheme } from "./frontmatter-writer";
import { activeDoc, activeWin } from "./dom-safe";
import { geometryFor } from "../../../deck-core/pure/geometry";
import { t } from "../strings";
import type { SlideDeck } from "../../../deck-core/pure/slide-model";
import type { SlideDeckApp } from "./app";
import type { HubPanel } from "../../../kit-obsidian/hub";
import type { HubTabId } from "./hub-view";

/** Vorschau-Panel im Hub (UI-STANDARD §8, `buildHubInto`). Mount-once: `mount()` baut die
 *  Toolbar + den Deck-Container genau einmal; `refresh()` (aufgerufen bei jedem `onShow` UND
 *  extern von `main.refreshThemes`/`refreshActivePreview`) tauscht nur den iframe-Inhalt aus —
 *  Rueckbau der ehemaligen `SlideDeckView` (ItemView), jetzt ohne eigenes `contentEl`. */
export class PreviewPanel implements HubPanel<HubTabId> {
  readonly id: HubTabId = "preview";
  get label(): string { return t("hub.tab.preview"); }
  readonly icon = "presentation";

  private root!: HTMLElement;
  private warnEl!: HTMLElement;
  private deckEl!: HTMLElement;
  private deckHost!: HTMLElement;
  private messageEl!: HTMLElement;
  private fileLabel!: HTMLElement;
  private themeSelect!: HTMLSelectElement;
  private sourceLabel!: HTMLElement;
  private setBtn!: HTMLButtonElement;
  private previewFrame?: IsolatedIframe;
  private resizeObs?: ResizeObserver;
  private currentFile: TFile | null = null;
  private currentDeck: SlideDeck | null = null;
  private persistedTheme?: string;   // the note's own frontmatter theme (undefined = none)
  private ephemeralTheme?: string;   // live try-on; never written to disk
  private resolveEmbedFn: (r: string) => string | null = () => null;
  private geoWidth = 1280;

  constructor(private plugin: SlideDeckApp) {}

  mount(container: HTMLElement): void {
    this.root = container;
    this.root.addClass("sd-view");
    this.buildToolbar();
    this.warnEl = this.root.createDiv({ cls: "sd-warnings" });
    this.deckEl = this.root.createDiv({ cls: "sd-deck" });
    this.messageEl = this.deckEl.createDiv({ cls: "sd-message" });
    this.deckHost = this.deckEl.createDiv({ cls: "sd-deck-host" });
    this.resizeObs = new ResizeObserver(() => this.fitToWidth());
    this.resizeObs.observe(this.deckEl);
  }

  onShow(): void { void this.refresh(); }

  destroy(): void {
    this.resizeObs?.disconnect();
    this.disposeFrame();
    this.warnEl?.empty();
    this.messageEl?.empty();
  }

  /** Canonical key — resolves any legacy/alias/unknown source (ephemeral try-on, note
   *  frontmatter, or the persisted default) through the theme store so the dropdown always
   *  finds a matching option and commitTheme never re-persists a stale key. */
  private get effectiveTheme(): string {
    const raw = this.ephemeralTheme ?? this.persistedTheme ?? this.plugin.settings.defaultTheme;
    return this.plugin.themeStore.resolve(raw).key;
  }
  private get dirty(): boolean { return this.ephemeralTheme !== undefined && this.ephemeralTheme !== this.persistedTheme; }

  private buildToolbar(): void {
    const bar = this.root.createDiv({ cls: "sd-toolbar" });
    const mkBtn = (parent: HTMLElement, icon: string, label: string, onClick: () => void): void => {
      const b = parent.createEl("button", { cls: "sd-toolbar-btn" });
      setIcon(b.createSpan({ cls: "sd-toolbar-icon" }), icon);
      b.createSpan({ text: label });
      b.addEventListener("click", onClick);
    };

    // --- Theme section: label + select (primary) + icon-only refresh ---
    const themeRow = bar.createDiv({ cls: "sd-tb-row sd-tb-theme-row" });
    themeRow.createSpan({ cls: "sd-tb-label", text: t("toolbar.theme") });
    this.themeSelect = themeRow.createEl("select", { cls: "sd-toolbar-theme" });
    this.themeSelect.addEventListener("change", () => { this.ephemeralTheme = this.themeSelect.value; void this.rerenderTheme(); });
    const refreshBtn = themeRow.createEl("button", { cls: "sd-toolbar-btn sd-tb-iconbtn" });
    setIcon(refreshBtn.createSpan({ cls: "sd-toolbar-icon" }), "refresh-cw");
    refreshBtn.setAttribute("aria-label", t("toolbar.refresh"));
    refreshBtn.setAttribute("title", t("toolbar.refresh"));
    refreshBtn.addEventListener("click", () => void this.refresh());

    // --- Source state + commit (Set appears only when dirty) ---
    const srcRow = bar.createDiv({ cls: "sd-tb-row sd-tb-source-row" });
    this.sourceLabel = srcRow.createSpan({ cls: "sd-toolbar-source" });
    this.setBtn = srcRow.createEl("button", { cls: "sd-toolbar-btn sd-toolbar-set" });
    setIcon(this.setBtn.createSpan({ cls: "sd-toolbar-icon" }), "check");
    this.setBtn.createSpan({ text: t("toolbar.setTheme") });
    this.setBtn.addEventListener("click", () => void this.commitTheme());

    bar.createEl("hr", { cls: "sd-tb-divider" });

    // --- Export section: label + PDF + images ---
    const expRow = bar.createDiv({ cls: "sd-tb-row sd-tb-export-row" });
    expRow.createSpan({ cls: "sd-tb-label", text: t("toolbar.export") });
    const defaults = () => ({ theme: this.effectiveTheme, minFontPx: this.plugin.settings.minFontPx });
    mkBtn(expRow, "file-text", t("toolbar.exportPdf"), () => void exportPdf(this.plugin.app, activeDoc(), activeWin(), this.currentFile, this.plugin.themeStore.getMap(), defaults(), this.plugin.settings.customCss, this.effectiveTheme, this.plugin.settings.exportFolder));
    mkBtn(expRow, "image", t("toolbar.exportImages"), () => void exportImages(this.plugin.app, activeDoc(), this.currentFile, this.plugin.themeStore.getMap(), defaults(), this.plugin.settings.imageScale, this.plugin.settings.customCss, this.plugin.settings.exportFolder, this.effectiveTheme));

    this.fileLabel = bar.createSpan({ cls: "sd-toolbar-file" });
  }

  /** Rebuild the theme dropdown options from the registry and select the effective theme. */
  private syncThemeControls(): void {
    this.themeSelect.empty();
    for (const e of this.plugin.themeStore.getThemes()) this.themeSelect.createEl("option", { value: e.key, text: e.label ?? e.key });
    this.themeSelect.value = this.effectiveTheme;
    this.sourceLabel.setText(this.dirty ? `● ${t("source.unsaved")}` : `ⓘ ${this.persistedTheme ? t("source.frontmatter") : t("source.default")}`);
    this.sourceLabel.toggleClass("sd-source-dirty", this.dirty);
    this.setBtn.toggle(this.dirty && !!this.currentFile);
  }

  async refresh(): Promise<void> {
    try {
      const active = this.plugin.app.workspace.getActiveFile();
      this.currentFile = active && active.extension === "md" ? active : null;
      this.fileLabel.setText(this.currentFile ? this.currentFile.basename : "");
      this.ephemeralTheme = undefined; // a fresh load drops any try-on
      // Ohne themeKey: `ephemeralTheme` ist eine Zeile darueber zurueckgesetzt, es gilt also
      // Frontmatter bzw. Default. Ein spaeterer Dropdown-Wechsel rendert nur neu (`rerenderTheme`)
      // und parst nicht erneut — die Modifier-Meldungen bleiben die des geladenen Themes.
      const loaded = await loadDeck(this.plugin.app, this.currentFile, { theme: this.plugin.settings.defaultTheme, minFontPx: this.plugin.settings.minFontPx }, { registry: this.plugin.themeStore.getMap(), plaintext: true });
      this.warnEl.empty();
      this.messageEl.empty();
      this.messageEl.removeClass("sd-error");
      this.disposeFrame();
      if (!loaded) { this.currentDeck = null; this.persistedTheme = undefined; this.syncThemeControls(); this.messageEl.setText(t("preview.hint")); return; }
      if (loaded.deck.slides.length === 0) { this.currentDeck = null; this.persistedTheme = loaded.frontmatterTheme; this.syncThemeControls(); this.messageEl.setText(t("preview.empty")); return; }
      this.currentDeck = loaded.deck;
      this.persistedTheme = loaded.frontmatterTheme;
      this.resolveEmbedFn = loaded.resolveEmbed;
      this.geoWidth = geometryFor(loaded.deck.directives.aspect).width;
      await this.renderCurrent();
    } catch (e) {
      this.currentDeck = null;
      this.resolveEmbedFn = () => null;
      this.syncThemeControls();
      this.disposeFrame();
      this.messageEl.empty();
      this.messageEl.addClass("sd-error");
      this.messageEl.setText(t("preview.error", String(e)));
    }
  }

  /** Re-render only because the theme try-on changed — reuse the loaded deck. */
  private async rerenderTheme(): Promise<void> {
    if (!this.currentDeck) { this.syncThemeControls(); return; }
    await this.renderCurrent();
  }

  /** Render currentDeck with the effective theme into a fresh iframe + sync toolbar state. */
  private async renderCurrent(): Promise<void> {
    if (!this.currentDeck) return;
    const deck: SlideDeck = { ...this.currentDeck, directives: { ...this.currentDeck.directives, theme: this.effectiveTheme } };
    this.warnEl.empty();
    this.disposeFrame();
    const { slidesHtml, css, warnings, customCssNotice, themeCssNotice } = await buildThemedDeck(activeDoc(), { deck, resolveEmbed: this.resolveEmbedFn }, this.plugin.themeStore.getMap(), this.plugin.settings.customCss);
    const bodyHtml = `<div class="sd-deck-inner">${slidesHtml.join("")}</div>`;
    this.previewFrame = await createIsolatedDeckIframe(this.deckHost.ownerDocument, { css, extraCss: PREVIEW_CHROME_CSS, bodyHtml, width: this.geoWidth, mount: this.deckHost });
    this.previewFrame.iframe.addClass("sd-deck-iframe");
    const ch = this.previewFrame.contentDoc.documentElement.scrollHeight;
    this.previewFrame.iframe.style.setProperty("height", `${ch}px`);
    this.fitToWidth();
    this.previewFrame.reveal();
    // Das eigene CSS fehlt in der Vorschau wie im Export (Wache des Kits): eine Zeile mit Zeile und Ziel, solange es fehlt, nicht ein Hinweis je Neuzeichnen.
    if (customCssNotice !== null) {
      const row = this.warnEl.createDiv({ cls: "sd-warn sd-warn-custom-css sd-warn-sev-warn", text: `● ${customCssNotice}` });
      row.setAttribute("title", t("warn.severity.warn"));
    }
    if (themeCssNotice !== null) {
      const row = this.warnEl.createDiv({ cls: "sd-warn sd-warn-theme-css sd-warn-sev-warn", text: `● ${themeCssNotice}` });
      row.setAttribute("title", t("warn.severity.warn"));
    }
    for (const w of warnings) {
      // Severity carries a colour, so it needs a second, non-colour channel: the glyphs
      // are three distinct SHAPES (triangle/disc/letter), and the title spells the word.
      // Colour alone would fail WCAG 1.4.1 — the same promise the callouts keep.
      const mark = w.severity === "error" ? "▲" : w.severity === "warn" ? "●" : "ℹ";
      const row = this.warnEl.createDiv({
        cls: `sd-warn sd-warn-${w.kind} sd-warn-sev-${w.severity}`,
        text: `${mark} #${w.slideIndex + 1} — ${w.message}`,
      });
      row.setAttribute("title", t(`warn.severity.${w.severity}`));
      if (w.sourceLine !== undefined) row.addEventListener("click", () => this.jumpTo(w.sourceLine!));
    }
    this.syncThemeControls();
  }

  /** Write the effective theme into the note's frontmatter (explicit commit). */
  private async commitTheme(): Promise<void> {
    if (!this.currentFile) return;
    const key = this.effectiveTheme;
    await setNoteTheme(this.plugin.app, this.currentFile, key);
    this.persistedTheme = key;       // optimistic — metadataCache updates async
    this.ephemeralTheme = undefined;
    new Notice(t("notice.themeSet", key));
    this.syncThemeControls();
  }

  private disposeFrame(): void { this.previewFrame?.dispose(); this.previewFrame = undefined; }

  private fitToWidth(): void {
    const frame = this.previewFrame?.iframe;
    if (!frame) return;
    const avail = this.deckEl.clientWidth - 16;
    if (avail <= 0) return;
    const factor = Math.min(1, avail / this.geoWidth);
    if (Platform.isDesktopApp) {
      // Chromium honours `zoom` and reflows, so the scrollbar stays correct.
      frame.style.setProperty("zoom", String(factor));
      return;
    }
    // iOS/iPadOS WebView ignores `zoom` on the iframe element → the 1280px deck
    // overflows the pane. Use transform:scale and size the host to the scaled box
    // so the parent lays out + scrolls correctly.
    const h = frame.contentDocument?.documentElement.scrollHeight ?? 0;
    // transform-origin is static (.sd-deck-iframe in styles.css); overflow:hidden is the
    // .sd-deck-host-scaled modifier. Only the per-render scale + box size are inline.
    frame.style.setProperty("transform", `scale(${factor})`);
    this.deckHost.style.setProperty("width", `${this.geoWidth * factor}px`);
    this.deckHost.style.setProperty("height", `${h * factor}px`);
    this.deckHost.classList.add("sd-deck-host-scaled");
  }

  private jumpTo(line: number): void {
    if (!this.currentFile) return;
    const path = this.currentFile.path;
    const leaf = this.plugin.app.workspace.getLeavesOfType("markdown").find((l) => l.view instanceof MarkdownView && l.view.file?.path === path);
    if (leaf && leaf.view instanceof MarkdownView) {
      void this.plugin.app.workspace.revealLeaf(leaf);
      leaf.view.editor.setCursor({ line, ch: 0 });
      leaf.view.editor.scrollIntoView({ from: { line, ch: 0 }, to: { line, ch: 0 } }, true);
    } else {
      void openNote(this.plugin.app, path);
    }
  }
}
