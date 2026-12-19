import { describe, it, expect } from "vitest";
import { parseDeck } from "../src/vendor/deck-core/pure/slide-model";

describe("speaker notes", () => {
  it("cuts the slide at <!-- notes --> and keeps the rest as notes", () => {
    const d = parseDeck("## Titre\nTexte\n<!-- notes -->\nDire ceci.\n\nPuis cela.\n---\n## Deux\n<!-- Notes d'intervenant -->\nB");
    expect(d.slides[0].markdown).not.toContain("Dire");
    expect(d.slides[0].speakerNotes).toBe("Dire ceci.\n\nPuis cela.");
    expect(d.slides[1].speakerNotes).toBe("B");
  });
  it("ignores the marker inside a code fence and leaves slides without notes alone", () => {
    const d = parseDeck("## T\n```\n<!-- notes -->\n```\n---\n## U");
    expect(d.slides[0].speakerNotes).toBeUndefined();
    expect(d.slides[0].markdown).toContain("<!-- notes -->");
    expect(d.slides[1].speakerNotes).toBeUndefined();
  });
});
