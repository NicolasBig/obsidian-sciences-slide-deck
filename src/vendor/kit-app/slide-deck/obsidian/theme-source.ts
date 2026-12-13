// vendored from obsidian-kit@0.151.0, src/apps/slide-deck/obsidian/theme-source.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { App, FileSystemAdapter, Notice } from "obsidian";
import { normalizeFolder } from "../../../kit/folder-hide";
import { ensureDir } from "../../../kit/ensure-dir";
import { reservePath } from "../../../kit-obsidian/path-reservation";

/** Write a theme's CSS into the folder as <key>.css (or <key>-copy.css… to avoid clobbering).
 *  Returns the path written. Creates the folder on demand. Each candidate is reserved (obsidian-kit `path-reservation`) before the check, so two
 *  copies started together (a double click) do not write the same name: the adapter overwrites silently. */
export async function writeThemeCss(app: App, folder: string, key: string, css: string): Promise<string> {
  const adapter = app.vault.adapter;
  const dir = normalizeFolder(folder);
  if (dir) await ensureDir(adapter, dir);
  const pathFor = (name: string) => (dir ? `${dir}/${name}` : name);
  const header = `/* slide-deck theme: ${key} — edit the --sd-* tokens below.\n   The frontmatter "theme:" value is this file's name without ".css". */\n`;
  for (let n = 0; ; n++) {
    const path = pathFor(n === 0 ? `${key}.css` : `${key}-copy${n > 1 ? n : ""}.css`);
    const release = reservePath(app, path);
    if (release === null) continue; // another call is writing this name right now
    try {
      if (await adapter.exists(path)) continue;
      await adapter.write(path, header + css);
      return path;
    } finally {
      release();
    }
  }
}

/** Open the themes folder in the system file manager (desktop only). Falls back to a Notice. */
export function revealFolder(app: App, folder: string): void {
  const adapter = app.vault.adapter;
  const dir = normalizeFolder(folder);
  if (!(adapter instanceof FileSystemAdapter)) { new Notice(dir); return; }
  const full = `${adapter.getBasePath()}/${dir}`;
  try {
    // Desktop-only plugin; electron is marked external by esbuild. Dynamic require keeps it lazy.
    // window.require is the CJS loader Obsidian/Electron exposes in the renderer process.
    const { shell } = (window as unknown as { require: (m: string) => { shell: { openPath: (p: string) => Promise<string> } } }).require("electron");
    void shell.openPath(full);
  } catch {
    new Notice(full);
  }
}
