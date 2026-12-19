// Slide Deck HTML: the "+" gallery. Thumbnails of ready-made slides, drawn live in the note's theme;
// a click inserts the chosen slide in the note, right after the slide holding the cursor.
import { MarkdownView, Modal, Notice, getLanguage, type App, type TFile } from "obsidian";
import { buildIsolatedDeck } from "./vendor/deck-core/dom/render-dom";
import { createIsolatedDeckIframe, type IsolatedIframe } from "./vendor/deck-core/dom/iframe-host";
import { PREVIEW_CHROME_CSS } from "./vendor/deck-core/dom/chrome-css";
import { withHostFonts } from "./export";
import { parseDeck } from "./vendor/deck-core/pure/slide-model";
import type { ThemeRegistry } from "./vendor/deck-core/pure/presets";
import { layoutCode, slideInsertion, templatesFor, TEMPLATE_IMAGE, type SlideTemplate, type TemplateLang } from "./slide-templates";

/** French when Obsidian is in French, English otherwise (the rest of the plugin speaks en/de). */
export function galleryLang(): TemplateLang {
  return getLanguage().toLowerCase().startsWith("fr") ? "fr" : "en";
}

const TEXT: Record<TemplateLang, Record<string, string>> = {
  fr: {
    button: "Ajouter une diapo",
    command: "Insérer une diapositive…",
    title: "Ajouter une diapositive",
    hint: "Cliquez sur un modèle : il est inséré dans la note, juste après la diapo où se trouve votre curseur.",
    noNote: "Ouvrez la note en mode édition pour insérer une diapositive.",
    inserted: "Diapositive « {0} » insérée.",
    image: "Image",
    noLayout: "pas de ligne layout : titre et texte",
  },
  en: {
    button: "Add a slide",
    command: "Insert a slide…",
    title: "Add a slide",
    hint: "Click a template: it is inserted in the note, right after the slide holding your cursor.",
    noNote: "Open the note in edit mode to insert a slide.",
    inserted: "Slide « {0} » inserted.",
    image: "Image",
    noLayout: "no layout line: title and text",
  },
};

export function galleryText(key: string, ...args: string[]): string {
  return TEXT[galleryLang()][key].replace(/\{(\d+)\}/g, (_m, i: string) => args[Number(i)] ?? "");
}

/** Grey box drawn in place of the templates' image.png. */
function imagePlaceholder(label: string): string {
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='1600' height='1000' viewBox='0 0 1600 1000'><rect width='1600' height='1000' fill='#D9D9D9'/><text x='800' y='540' font-family='sans-serif' font-size='120' text-anchor='middle' fill='#7A7A7A'>${label}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

const GALLERY_CSS = `
.sdx-tile { cursor: pointer; }
.sdx-tile::before { content: attr(data-name); }
.sdx-tile:hover .sd-slide { outline-color: #7a5af8; outline-width: calc(var(--sdx-hair, 4px) * 4); }
/* the line to write for this layout, under the thumbnail */
.sdx-code { width: var(--sd-w, 1280px); box-sizing: border-box; margin-top: calc(var(--sdx-label, 40px) * .5);
  padding: calc(var(--sdx-label, 40px) * .3) calc(var(--sdx-label, 40px) * .5); border-radius: calc(var(--sdx-label, 40px) * .3);
  font: 500 var(--sdx-label, 40px)/1.35 "SF Mono", Menlo, Consolas, monospace; color: #3a3a3a; background: #eeeeee; white-space: pre-wrap; }
.sdx-code-none { font-family: system-ui, sans-serif; font-style: italic; color: #6b6b6b; }
`;

class SlideGalleryModal extends Modal {
  private frame?: IsolatedIframe;
  private closed = false;

  constructor(app: App, private opts: { theme: string; registry: ThemeRegistry; customCss: string; onPick: (t: SlideTemplate) => void }) {
    super(app);
  }

  async onOpen(): Promise<void> {
    this.modalEl.addClass("sd-gallery-modal");
    this.titleEl.setText(galleryText("title"));
    this.contentEl.createEl("p", { cls: "sd-gallery-hint", text: galleryText("hint") });
    const host = this.contentEl.createDiv({ cls: "sd-gallery-host" });
    const lang = galleryLang();
    const themeName = this.opts.theme.split(/[/:]/).pop() ?? this.opts.theme;
    const templates = templatesFor(themeName);
    const md = templates.map((t) => t.md[lang]).join("\n\n---\n\n");
    const deck = parseDeck(md, { theme: this.opts.theme });
    const img = imagePlaceholder(galleryText("image"));
    const doc = this.contentEl.ownerDocument;
    const { slidesHtml, css } = await buildIsolatedDeck(doc, deck, (ref) => (ref === TEMPLATE_IMAGE ? img : null), this.opts.registry, withHostFonts(doc, this.opts.customCss));
    const attr = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    const code = (i: number) => {
      const c = templates[i] ? layoutCode(templates[i].md[lang]) : null;
      return c ? `<div class="sdx-code">${attr(c)}</div>` : `<div class="sdx-code sdx-code-none">${attr(galleryText("noLayout"))}</div>`;
    };
    const tiles = slidesHtml.map((h, i) => `<div class="sdx-tile" data-i="${i}" data-name="${attr(templates[i]?.name[lang] ?? "")}">${h}${code(i)}</div>`).join("");
    // ponytail: 3 columns of fixed width; a resize observer if the modal ever becomes resizable
    const cols = 3, slideW = 1280, gap = 12;
    const avail = Math.max(300, host.clientWidth || 840);
    const factor = (avail - (cols - 1) * gap) / cols / slideW;
    if (this.closed) return;   // closed while the slides were being built
    const frame = await createIsolatedDeckIframe(doc, { css, extraCss: PREVIEW_CHROME_CSS + GALLERY_CSS, bodyHtml: `<div class="sd-deck-inner">${tiles}</div>`, width: Math.ceil(cols * slideW + (cols - 1) * gap / factor), mount: host });
    if (this.closed) { frame.dispose(); return; }
    this.frame = frame;
    const root = this.frame.contentDoc.documentElement;
    root.style.setProperty("--sdx-gap", `${gap / factor}px`);
    root.style.setProperty("--sdx-label", `${12 / factor}px`);
    root.style.setProperty("--sdx-hair", `${1 / factor}px`);
    this.frame.iframe.addClass("sd-gallery-iframe");
    this.frame.iframe.style.setProperty("height", `${root.scrollHeight}px`);
    this.frame.iframe.style.setProperty("zoom", String(factor));
    this.frame.reveal();
    this.frame.contentDoc.addEventListener("click", (e) => {
      const tile = (e.target as Element | null)?.closest?.(".sdx-tile");
      const i = Number(tile?.getAttribute("data-i"));
      if (!tile || !templates[i]) return;
      this.close();
      this.opts.onPick(templates[i]);
    });
  }

  onClose(): void {
    this.closed = true;
    this.frame?.dispose();
    this.contentEl.empty();
  }
}

/** The editor showing `file`, if one is open. */
export function editorViewFor(app: App, file: TFile | null): MarkdownView | null {
  if (!file) return null;
  const leaf = app.workspace.getLeavesOfType("markdown").find((l) => l.view instanceof MarkdownView && l.view.file?.path === file.path);
  return leaf && leaf.view instanceof MarkdownView ? leaf.view : null;
}

/** Open the gallery; the chosen slide goes into `view`'s note after the cursor's slide. */
export function openSlideGallery(app: App, view: MarkdownView | null, opts: { theme: string; registry: ThemeRegistry; customCss: string; after?: () => void }): void {
  if (!view) { new Notice(galleryText("noNote")); return; }
  new SlideGalleryModal(app, {
    ...opts,
    onPick: (tpl) => {
      const ed = view.editor;
      const r = slideInsertion(ed.getValue().split("\n"), ed.getCursor().line, tpl.md[galleryLang()]);
      ed.replaceRange(r.text, { line: r.line, ch: r.ch });
      ed.setCursor({ line: r.slideLine, ch: 0 });
      ed.scrollIntoView({ from: { line: r.slideLine, ch: 0 }, to: { line: r.slideLine, ch: 0 } }, true);
      void app.workspace.revealLeaf(view.leaf);
      new Notice(galleryText("inserted", tpl.name[galleryLang()]));
      void view.save().then(() => opts.after?.());
    },
  }).open();
}
