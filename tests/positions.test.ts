import { describe, expect, it } from "vitest";
import { parseDirectives } from "../src/vendor/deck-core/pure/directives";
import { parseDeck } from "../src/vendor/deck-core/pure/slide-model";

// Slide Deck HTML: position markers (<!-- droite -->, <!-- haut-gauche -->…) pick the layout.
describe("position markers", () => {
  it("an image marked right gives image-right, the rest on the left", () => {
    const d = parseDirectives("# Titre\n\n- A\n- B\n\n<!-- droite -->\n![[fig.png]]\n> [!caption]\n> Légende");
    expect(d.layout).toBe("image-right");
    expect(d.layoutExplicit).toBe(true);
    expect(d.regions).toEqual(["# Titre\n\n- A\n- B\n\n![[fig.png]]\n> [!caption]\n> Légende"]);
  });

  it("an image marked left with cover gives image-left cover; English and half- names work", () => {
    const d = parseDirectives("# T\n\ntext\n\n<!-- half-left cover -->\n![[a.png]]");
    expect(d.layout).toBe("image-left");
    expect(d.modifiers).toEqual(["cover"]);
    expect(parseDirectives("# T\n<!-- moitié-droite -->\n![[a.png]]\n<!-- left -->\ntext").layout).toBe("image-right");
  });

  it("two text sides give two-column, left first whatever the order", () => {
    const d = parseDirectives("# T\n<!-- droite -->\nR\n<!-- gauche -->\nL");
    expect(d.layout).toBe("two-column");
    expect(d.regions).toEqual(["# T\n\nL", "R"]);
  });

  it("the four corners give zones, each corner in its place, header across the slide", () => {
    const d = parseDirectives("# Eyebrow\n## T\n<!-- bas-droite -->\nD\n<!-- haut-gauche -->\nA\n<!-- bas-gauche -->\nC\n<!-- haut-droite -->\nB");
    expect(d.layout).toBe("zones");
    expect(d.regions).toEqual(["## Eyebrow\n# T", "A", "C", "B", "D"]);
    expect(d.zones).toEqual(["cell", "cell", "cell", "cell"]);
  });

  it("a half and two corners give zones: a column and two quadrants", () => {
    const d = parseDirectives("# T\n<!-- haut-droite -->\nB\n<!-- gauche -->\nL\n<!-- bas-droite -->\nD");
    expect(d.layout).toBe("zones");
    expect(d.regions).toEqual(["# T", "L", "B", "D"]);
    expect(d.zones).toEqual(["col", "cell", "cell"]);
    // corners on the left, half on the right; a missing corner stays empty
    const e = parseDirectives("<!-- haut-gauche -->\nA\n<!-- droite -->\nR");
    expect(e.regions).toEqual(["", "A", "", "R"]);
    expect(e.zones).toEqual(["cell", "cell", "col"]);
  });

  it("warn on a mix or a clash, and leave fenced and explicit-layout slides alone", () => {
    const d = parseDirectives("<!-- gauche -->\nA\n<!-- quadrant -->\nB\n<!-- gauche -->\nC\n<!-- droite -->\nR");
    expect(d.warnings.map((w) => w.kind)).toEqual(["position-mix", "position-conflict"]);
    expect(d.regions).toEqual(["A\nB\n\nC", "R"]);
    expect(parseDirectives("```\n<!-- droite -->\n```").layout).toBe("default");
    expect(parseDirectives("<!-- layout: section -->\n# T\n<!-- droite -->\nR").layout).toBe("section");
  });

  it("reach the slide model, zones included", () => {
    const deck = parseDeck("# T\n<!-- gauche -->\nL\n<!-- haut-droite -->\nB\n<!-- bas-droite -->\nD");
    expect(deck.slides[0].layout).toBe("zones");
    expect(deck.slides[0].zones).toEqual(["col", "cell", "cell"]);
  });
});

describe("gallery templates written with position markers", () => {
  it("give the layout they are named after", async () => {
    const { SLIDE_TEMPLATES } = await import("../src/slide-templates");
    const want: Record<string, [string, string[]]> = {
      "two-column": ["two-column", []], "zones-col-2q": ["zones", []], quad: ["zones", []],
      "image-right": ["image-right", []], "image-left": ["image-left", []],
      "image-right-cover": ["image-right", ["cover"]], "image-left-cover": ["image-left", ["cover"]],
    };
    for (const t of SLIDE_TEMPLATES.filter((x) => x.id in want)) {
      for (const md of Object.values(t.md)) {
        const s = parseDeck(md).slides[0];
        expect([t.id, s.layout, s.modifiers]).toEqual([t.id, ...want[t.id]]);
      }
    }
  });
});

describe("position words, French or English", () => {
  it("read in any order, any separator, accents optional", async () => {
    const { readPosition } = await import("../src/vendor/deck-core/pure/directives");
    const cases: [string, string | null, boolean?][] = [
      ["<!-- haut-gauche -->", "tl"], ["<!-- gauche haut -->", "tl"], ["<!-- top_left -->", "tl"], ["<!-- Upper Left -->", "tl"],
      ["<!-- left-top -->", "tl"], ["<!-- bas droite -->", "br"], ["<!-- lower-right -->", "br"], ["<!-- bottom-left -->", "bl"],
      ["<!-- moitié droite -->", "right"], ["<!-- moitie-droite -->", "right"], ["<!-- côté droit -->", "right"], ["<!-- half_left -->", "left"],
      ["<!-- RIGHT -->", "right"], ["<!-- droite cover -->", "right", true], ["<!-- gauche fond -->", "left", true], ["<!-- cover left -->", "left", true],
      ["<!-- droite gauche -->", null], ["<!-- haut -->", null], ["<!-- cover -->", null], ["<!-- column -->", null],
      ["<!-- layout: image-right -->", null], ["<!-- moitié haut gauche -->", null], ["- <!-- droite -->", null],
    ];
    for (const [line, pos, cover] of cases) {
      const r = readPosition(line);
      expect([line, r?.pos ?? null, r ? r.cover : undefined]).toEqual([line, pos, pos ? !!cover : undefined]);
    }
  });
  it("give the same slide whichever language is used", () => {
    const fr = parseDirectives("# T\n<!-- gauche -->\nL\n<!-- haut droite -->\n![[a.png]]\n<!-- bas-droite -->\nD");
    const en = parseDirectives("# T\n<!-- left -->\nL\n<!-- top right -->\n![[a.png]]\n<!-- lower_right -->\nD");
    expect(en).toEqual(fr);
  });
});
