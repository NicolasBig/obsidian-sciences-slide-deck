// vendored from obsidian-kit@0.158.0, src/apps/slide-deck/obsidian/frontmatter-writer.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { type App, type TFile } from "obsidian";

/** Surgically set the note's "theme:" frontmatter key (creates the YAML block if absent). */
export async function setNoteTheme(app: App, file: TFile, key: string): Promise<void> {
  await app.fileManager.processFrontMatter(file, (fm) => { (fm as Record<string, unknown>).theme = key; });
}
