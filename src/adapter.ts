import { type App, TFile } from "obsidian";
import { parseDeck, type DeckDirectives, type SlideDeck } from "./vendor/deck-core/pure/slide-model";
import { resolveTheme, type ThemeRegistry } from "./vendor/deck-core/pure/presets";
import { binaryToDataUrl, mimeForExtension } from "./vendor/kit/data-url";
import { isHtmlFigurePath, isVideoPath, moleculeFormat, moleculeOptions } from "./vendor/deck-core/pure/render/md2html";
import { moleculePlaceholder, moleculeSnapshot } from "./molecule";
import { applyCitations } from "./citations";

/** The modifier names a theme declares for itself (`/* sd-modifiers: … *\/`), for handing to
 *  `parseDeck` as `knownModifiers`. Without them a theme with its own variants reports one
 *  `modifier-unknown` per slide for a state that is exactly as intended.
 *
 *  Pulled out of `loadDeck` on purpose: in there a test would need an App mock, here a
 *  registry suffices. `resolveTheme` is total and falls back to kami, so an unknown key
 *  yields the fallback's declarations — not the last theme's. */
export function knownModifiersFor(registry: ThemeRegistry, themeKey: string | undefined): readonly string[] | undefined {
  if (!themeKey) return undefined;
  return resolveTheme(registry, themeKey).modifiers;
}

/** The path part of an embed reference: cut at the first `|` (size or alt text follow), a `\`
 *  right before it belongs to the table syntax and goes too. Same reading as deck-core's
 *  `splitEmbedRef`, which hands exactly this to `resolveEmbed`. */
function embedPath(ref: string): string {
  const bar = ref.indexOf("|");
  return (bar < 0 ? ref : ref.slice(0, bar).replace(/\\$/, "")).trim();
}

export interface LoadedDeck {
  deck: SlideDeck;
  resolveEmbed: (ref: string) => string | null;
  frontmatterTheme?: string; // the note's OWN theme: key (undefined if it has none) — drives the preview source label
  videos: TFile[]; // video files the deck embeds (Slide Deck HTML: the HTML export copies them next to the page)
  molecules: { key: string; format: string; text: string }[]; // structures the deck embeds (the HTML export inlines them)
  htmlFigures: TFile[]; // interactive HTML figures the deck embeds (the HTML export copies them next to the page)
}

/** Intrinsic size of a video, read from its metadata in Obsidian's own window. Null if it cannot
 *  be read within `timeoutMs` (unsupported codec, missing file): the video then lays out at the
 *  browser's default ratio until it loads. */
function probeVideoSize(url: string, timeoutMs = 4000): Promise<{ w: number; h: number } | null> {
  return new Promise((resolve) => {
    const v = activeDocument.createElement("video");
    const done = (r: { w: number; h: number } | null) => { window.clearTimeout(timer); v.removeAttribute("src"); v.load(); resolve(r); };
    const timer = window.setTimeout(() => done(null), timeoutMs);
    v.preload = "metadata";
    v.muted = true;
    v.addEventListener("loadedmetadata", () => done(v.videoWidth > 0 ? { w: v.videoWidth, h: v.videoHeight } : null), { once: true });
    v.addEventListener("error", () => done(null), { once: true });
    v.src = url;
  });
}

/** Load a specific Markdown file as a deck. Returns null for a missing or non-Markdown file. */
export async function loadDeck(
  app: App, file: TFile | null, defaults?: Partial<DeckDirectives>,
  opts?: { registry?: ThemeRegistry; themeKey?: string; videoUrl?: (file: TFile) => string; htmlUrl?: (file: TFile) => string },
): Promise<LoadedDeck | null> {
  if (!file || file.extension !== "md") return null; // only Markdown notes become decks (skip PDFs etc.)
  const source = await app.vault.read(file);
  // Which theme's modifiers count has to be known BEFORE parsing — and it is: Obsidian has
  // already parsed the frontmatter, so `theme:` is readable without touching the deck. An
  // explicit `themeKey` (preview dropdown, export override) outranks it, because that is the
  // theme the slides will actually be rendered with.
  const fmThemeEarly = app.metadataCache.getFileCache(file)?.frontmatter?.theme as unknown;
  const themeKey = opts?.themeKey
    ?? (typeof fmThemeEarly === "string" ? fmThemeEarly : undefined)
    ?? defaults?.theme;
  const knownModifiers = opts?.registry ? knownModifiersFor(opts.registry, themeKey) : undefined;
  const deck = parseDeck(source, defaults, knownModifiers ? { knownModifiers } : undefined);
  await applyCitations(app, file, deck); // Sciences slide deck: [@key] from the Zotero CSL-JSON export
  // Embeds vorab zu Data-URLs (synchroner resolveEmbed-Vertrag fürs Core)
  const cache = new Map<string, string>();
  const refs = new Set<string>();
  // deck-core ruft `resolveEmbed` nur mit dem Pfad (`![[a.svg|48]]` -> "a.svg"); Cache und
  // Suche arbeiten deshalb am Pfad. Ein `\` direkt vor dem `|` gehört zur Tabellensyntax.
  const fullRef = new Map<string, string>(); // first full reference per path (molecule options live after the pipe)
  for (const s of deck.slides) for (const m of s.markdown.matchAll(/!\[\[([^\]]+?)\]\]/g)) { const p = embedPath(m[1]); refs.add(p); if (!fullRef.has(p)) fullRef.set(p, m[1]); }
  const videos: TFile[] = [];
  const molecules: LoadedDeck["molecules"] = [];
  const htmlFigures: TFile[] = [];
  for (const ref of refs) {
    let dest = app.metadataCache.getFirstLinkpathDest(ref, file.path);
    // chemrender-scenes: a 3D scene (glb, dae, wrl, obj, stl, ply, 3mf) exports through the self-contained
    // HTML figure written next to it.
    if (dest instanceof TFile && /^(glb|gltf|dae|wrl|vrml|obj|stl|ply|3mf)$/i.test(dest.extension)) {
      const page = app.vault.getAbstractFileByPath(dest.path.slice(0, dest.path.length - dest.extension.length) + "html");
      if (page instanceof TFile) dest = page;
    }
    // Videos are never inlined as data URLs (a microscopy film can be hundreds of MB): the preview
    // and PDF point at the vault file, the HTML export at its copy in media/.
    if (dest instanceof TFile && isVideoPath(dest.path)) {
      const local = app.vault.getResourcePath(dest);
      const size = await probeVideoSize(local);
      const url = opts?.videoUrl ? opts.videoUrl(dest) : local;
      cache.set(ref, size ? `${url}#sdv=${size.w}x${size.h}` : url);
      if (!videos.includes(dest)) videos.push(dest);
      continue;
    }
    // Molecules: an image of the structure (snapshot rendered with 3Dmol.js) carrying the vault path, so the
    // preview, PDF and PNG show the molecule and the HTML export can swap in the live viewer.
    const molFormat = dest instanceof TFile ? moleculeFormat(dest.path) : null;
    if (dest instanceof TFile && molFormat) {
      try {
        const text = await app.vault.read(dest);
        const { style, label } = moleculeOptions(fullRef.get(ref) ?? ref);
        const snap = await moleculeSnapshot(activeDocument, `${dest.path}@${dest.stat.mtime}`, text, molFormat, style);
        cache.set(ref, `${snap ?? moleculePlaceholder(label ?? dest.basename)}#sdmol=${molFormat}:${encodeURIComponent(dest.path)}`);
        if (!molecules.some((m) => m.key === dest.path)) molecules.push({ key: dest.path, format: molFormat, text });
      } catch { /* unreadable -> missing-embed warning later */ }
      continue;
    }
    // Interactive HTML figures: the picture is a same-named image next to the figure (figure.png for
    // figure.html), else a labelled frame; the HTML export lays the live page over it.
    if (dest instanceof TFile && isHtmlFigurePath(dest.path)) {
      const { label } = moleculeOptions(fullRef.get(ref) ?? ref);
      let picture: string | null = null;
      const stem = dest.path.slice(0, dest.path.length - dest.extension.length - 1);
      for (const ext of ["png", "jpg", "jpeg", "webp", "svg"]) {
        const twin = app.vault.getAbstractFileByPath(`${stem}.${ext}`);
        if (twin instanceof TFile) { try { picture = binaryToDataUrl(await app.vault.readBinary(twin), ext); } catch { /* keep looking */ } if (picture) break; }
      }
      const url = opts?.htmlUrl ? opts.htmlUrl(dest) : "";
      cache.set(ref, `${picture ?? moleculePlaceholder(label ?? dest.basename, "figure interactive (export HTML)")}#sdhtml=${encodeURIComponent(url)}`);
      if (!htmlFigures.includes(dest)) htmlFigures.push(dest);
      continue;
    }
    if (dest instanceof TFile && mimeForExtension(dest.extension) !== null) {
      try { cache.set(ref, binaryToDataUrl(await app.vault.readBinary(dest), dest.extension)); } catch { /* missing -> warning later */ }
    }
  }
  const fmTheme = app.metadataCache.getFileCache(file)?.frontmatter?.theme as unknown;
  const frontmatterTheme = typeof fmTheme === "string" ? fmTheme : undefined;
  return { deck, resolveEmbed: (ref) => cache.get(ref) ?? null, frontmatterTheme, videos, molecules, htmlFigures };
}

/** Convenience: load the currently active note as a deck. */
export function loadActiveDeck(app: App, defaults?: Partial<DeckDirectives>): Promise<LoadedDeck | null> {
  return loadDeck(app, app.workspace.getActiveFile(), defaults);
}
