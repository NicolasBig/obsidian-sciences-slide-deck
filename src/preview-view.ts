import { MarkdownView, Notice, Platform, setIcon, type TFile } from "obsidian";
import { loadDeck } from "./adapter";
import { buildIsolatedDeck } from "./vendor/deck-core/dom/render-dom";
import { createIsolatedDeckIframe, type IsolatedIframe } from "./vendor/deck-core/dom/iframe-host";
import { PREVIEW_CHROME_CSS } from "./vendor/deck-core/dom/chrome-css";
import { exportPdf, exportImages, exportHtml, exportPptx, withHostFonts } from "./export";
import { setNoteTheme } from "./frontmatter-writer";
import { activeDoc, activeWin } from "./dom-safe";
import { geometryFor } from "./vendor/deck-core/pure/geometry";
import { t } from "./i18n";
import { editorViewFor, galleryText, openSlideGallery } from "./slide-gallery";
import type { SlideDeck } from "./vendor/deck-core/pure/slide-model";
import type SlideDeckPlugin from "./main";
import type { HubPanel } from "./vendor/kit-obsidian/hub";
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

  constructor(private plugin: SlideDeckPlugin) {}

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

    // --- Slide Deck HTML: "+" gallery of ready-made slides, inserted after the cursor's slide ---
    const addRow = bar.createDiv({ cls: "sd-tb-row sd-tb-add-row" });
    mkBtn(addRow, "plus", galleryText("button"), () => openSlideGallery(this.plugin.app, editorViewFor(this.plugin.app, this.currentFile), {
      theme: this.effectiveTheme, registry: this.plugin.themeStore.getMap(), customCss: this.plugin.settings.customCss,
      after: () => void this.refresh(),
    }));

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
    mkBtn(expRow, "image", t("toolbar.exportImages"), () => void exportImages(this.plugin.app, activeDoc(), activeWin(), this.currentFile, this.plugin.themeStore.getMap(), defaults(), this.plugin.settings.imageScale, this.plugin.settings.customCss, this.plugin.settings.exportFolder, this.effectiveTheme));

    mkBtn(expRow, "presentation", t("toolbar.exportHtml"), () => void exportHtml(this.plugin.app, activeDoc(), this.currentFile, this.plugin.themeStore.getMap(), defaults(), this.plugin.settings.customCss, this.effectiveTheme, this.plugin.settings.exportFolder));
    mkBtn(expRow, "file-box", t("toolbar.exportPptx"), () => void exportPptx(this.plugin.app, activeDoc(), this.currentFile, this.plugin.themeStore.getMap(), defaults(), this.plugin.settings.imageScale, this.plugin.settings.customCss, this.plugin.settings.exportFolder, this.effectiveTheme, this.plugin.settings.themesFolder));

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
    // Two refreshes (or a refresh and a theme change) can overlap: only the latest one may show its result.
    const gen = ++this.renderGen;
    try {
      const active = this.plugin.app.workspace.getActiveFile();
      // Same note again (the refresh button, an edit): come back where the reader was, not to the top.
      const top = active && active === this.currentFile ? this.deckEl.scrollTop : 0;
      this.currentFile = active && active.extension === "md" ? active : null;
      this.fileLabel.setText(this.currentFile ? this.currentFile.basename : "");
      this.ephemeralTheme = undefined; // a fresh load drops any try-on
      // Ohne themeKey: `ephemeralTheme` ist eine Zeile darueber zurueckgesetzt, es gilt also
      // Frontmatter bzw. Default. Ein spaeterer Dropdown-Wechsel rendert nur neu (`rerenderTheme`)
      // und parst nicht erneut — die Modifier-Meldungen bleiben die des geladenen Themes.
      const loaded = await loadDeck(this.plugin.app, this.currentFile, { theme: this.plugin.settings.defaultTheme, minFontPx: this.plugin.settings.minFontPx }, { registry: this.plugin.themeStore.getMap() });
      if (gen !== this.renderGen) return;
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
      await this.renderCurrent(top, gen);
    } catch (e) {
      if (gen !== this.renderGen) return;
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
    await this.renderCurrent(this.deckEl.scrollTop);
  }

  /** Render currentDeck with the effective theme into a fresh iframe + sync toolbar state. */
  private async renderCurrent(scrollTop = 0, gen = ++this.renderGen): Promise<void> {
    if (!this.currentDeck) return;
    const deck: SlideDeck = { ...this.currentDeck, directives: { ...this.currentDeck.directives, theme: this.effectiveTheme } };
    this.warnEl.empty();
    this.disposeFrame();
    const { slidesHtml, css, warnings } = await buildIsolatedDeck(activeDoc(), deck, this.resolveEmbedFn, this.plugin.themeStore.getMap(), withHostFonts(activeDoc(), this.plugin.settings.customCss));
    if (gen !== this.renderGen) return;
    // Each slide in a numbered tile, so a warning's #N is easy to find in the grid. A tile whose slide
    // has an error (⛔, e.g. text that overflows even at the smallest size) or a warning (⚠, e.g. a
    // missing image) carries the icon, and its messages as a hover tooltip. Notes (info) get no icon.
    const rank = { error: 2, warn: 1, info: 0 } as const;
    const worst = new Map<number, "error" | "warn">();
    const notes = new Map<number, string[]>();
    for (const w of warnings) {
      if (w.severity === "info") continue;
      const cur = worst.get(w.slideIndex);
      if (!cur || rank[w.severity] > rank[cur]) worst.set(w.slideIndex, w.severity);
      notes.set(w.slideIndex, [...(notes.get(w.slideIndex) ?? []), `${w.severity === "error" ? "⛔" : "⚠"} ${w.message}`]);
    }
    const attr = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    const tile = (h: string, i: number) => {
      const sev = worst.get(i);
      const said = deck.slides[i]?.speakerNotes;
      return `<div class="sdx-tile" data-n="${i + 1}"${sev ? ` data-sev="${sev}" title="${attr((notes.get(i) ?? []).join("\n"))}"` : ""}>${h}${said ? `<div class="sdx-notes">${attr(said)}</div>` : ""}</div>`;
    };
    const bodyHtml = `<div class="sd-deck-inner">${slidesHtml.map(tile).join("")}</div>`;
    const frame = await createIsolatedDeckIframe(this.deckHost.ownerDocument, { css, extraCss: PREVIEW_CHROME_CSS, bodyHtml, width: this.geoWidth, mount: this.deckHost });
    // A newer render started meanwhile: this iframe is already in the host but nobody owns it — remove it.
    if (gen !== this.renderGen) { frame.dispose(); return; }
    this.disposeFrame();
    this.previewFrame = frame;
    this.previewFrame.iframe.addClass("sd-deck-iframe");
    // A click on a slide puts the cursor on that slide in the note.
    this.previewFrame.contentDoc.addEventListener("click", (e) => {
      const n = Number((e.target as Element | null)?.closest?.(".sdx-tile")?.getAttribute("data-n"));
      const slide = n ? deck.slides[n - 1] : undefined;
      if (slide) this.jumpTo(slide.startLine);
    });
    this.fitToWidth();
    this.previewFrame.reveal();
    this.deckEl.scrollTop = scrollTop;
    // Warnings fold into one line (counts per severity) so they never push the slides out of view;
    // opened, the list scrolls inside a capped height.
    const box = warnings.length > 0 ? this.warnEl.createEl("details", { cls: "sd-warn-box" }) : null;
    const order = { error: 0, warn: 1, info: 2 } as const;
    if (box) {
      // Counts per severity, each with the same icon as the tiles and the rows (styles.css).
      const summary = box.createEl("summary");
      for (const sev of ["error", "warn", "info"] as const) {
        const n = warnings.filter((w) => w.severity === sev).length;
        if (n > 0) summary.createSpan({ cls: `sd-warn-count sd-warn-sev-${sev}`, text: String(n) });
      }
      summary.createSpan({ text: `— ${t("warn.summary", warnings.length)}` });
      if (warnings.some((w) => w.severity === "error")) box.addClass("sd-warn-box-error");
      else if (warnings.some((w) => w.severity === "warn")) box.addClass("sd-warn-box-warn");
    }
    // Errors first, then warnings, then notes; by slide within each.
    const sorted = [...warnings].sort((a, b) => order[a.severity] - order[b.severity] || a.slideIndex - b.slideIndex);
    for (const w of sorted) {
      // Severity carries a colour, so it needs a second, non-colour channel: the icons are three
      // distinct SHAPES (no-entry disc / triangle / letter i, styles.css), and the title spells the
      // word. Colour alone would fail WCAG 1.4.1 — the same promise the callouts keep.
      const row = (box ?? this.warnEl).createDiv({
        cls: `sd-warn sd-warn-${w.kind} sd-warn-sev-${w.severity}`,
        text: `#${w.slideIndex + 1} — ${w.message}`,
      });
      row.setAttribute("title", t(`warn.severity.${w.severity}`));
      if (w.sourceLine !== undefined) row.addEventListener("click", () => this.jumpTo(w.sourceLine!));
    }
    this.syncThemeControls();
  }

  /** Write the effective theme into the note's frontmatter (explicit commit). */
  private async commitTheme(): Promise<void> {
    if (!this.currentFile) return;
    const key = this.effectiveTheme, file = this.currentFile;
    try { await setNoteTheme(this.plugin.app, file, key); }
    catch (e) { new Notice(t("notice.themeSetFailed", String(e))); return; }
    if (file !== this.currentFile) return;   // another note was loaded meanwhile: its state is not ours to set
    this.persistedTheme = key;       // optimistic — metadataCache updates async
    this.ephemeralTheme = undefined;
    new Notice(t("notice.themeSet", key));
    this.syncThemeControls();
  }

  /** Bumped by every refresh and render; a render that finds it changed after an await is stale. */
  private renderGen = 0;
  private disposeFrame(): void { this.previewFrame?.dispose(); this.previewFrame = undefined; }

  /** Smallest tile width (screen px) before a column is dropped, and the gap between tiles.
   *  ponytail: fixed values; a setting if someone wants bigger or smaller tiles. */
  private static readonly TILE_MIN = 240;
  private static readonly TILE_GAP = 12;

  /** Lay the slides out as a grid of tiles: as many columns as the pane holds at TILE_MIN or more,
   *  each tile as wide as the columns allow. Widening the pane grows the tiles until one more fits. */
  private fitToWidth(): void {
    const frame = this.previewFrame?.iframe;
    const doc = this.previewFrame?.contentDoc;
    if (!frame || !doc) return;
    const cs = this.deckEl.ownerDocument.defaultView?.getComputedStyle(this.deckEl);
    const pad = cs ? parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) : 32;
    const avail = this.deckEl.clientWidth - pad;
    if (avail <= 0) return;
    const g = PreviewPanel.TILE_GAP;
    const cols = Math.max(1, Math.floor((avail + g) / (PreviewPanel.TILE_MIN + g)));
    const factor = Math.min(1, (avail - (cols - 1) * g) / cols / this.geoWidth);
    const gapSlide = g / factor;
    const innerW = Math.ceil(cols * this.geoWidth + (cols - 1) * gapSlide);
    const root = doc.documentElement;
    root.style.setProperty("--sdx-gap", `${gapSlide}px`);
    root.style.setProperty("--sdx-label", `${11 / factor}px`);
    root.style.setProperty("--sdx-hair", `${1 / factor}px`);
    frame.style.setProperty("width", `${innerW}px`);
    const h = root.scrollHeight;
    frame.style.setProperty("height", `${h}px`);
    if (Platform.isDesktopApp) {
      // Chromium honours `zoom` and reflows, so the scrollbar stays correct.
      frame.style.setProperty("zoom", String(factor));
      return;
    }
    // iOS/iPadOS WebView ignores `zoom` on the iframe element → the deck overflows the pane.
    // Use transform:scale and size the host to the scaled box so the parent lays out + scrolls.
    frame.style.setProperty("transform", `scale(${factor})`);
    this.deckHost.style.setProperty("width", `${innerW * factor}px`);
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
      void this.plugin.app.workspace.openLinkText(path, "", false);
    }
  }
}
