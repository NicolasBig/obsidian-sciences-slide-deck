import { describe, expect, it } from "vitest";
import { bibliographySource, citeDeck, natureRef, setBibliographyPath, type CslItem } from "../src/citations";
import type { App } from "obsidian";
import { parseDeck } from "../src/vendor/deck-core/pure/slide-model";

const lib: Record<string, CslItem> = {
  abad2007: { author: [{ family: "Abad", given: "María" }, { family: "Menéndez", given: "Camino" }, { family: "Füchtbauer", given: "Annette" }, { family: "Serrano", given: "Manuel" }, { family: "Füchtbauer", given: "Ernst-Martin" }, { family: "Palmero", given: "Ignacio" }],
    title: "Ing1 mediates p53 accumulation", "container-title": "Journal of Biological Chemistry", "container-title-short": "J. Biol. Chem.", volume: "282", page: "31060-31067", issued: { "date-parts": [[2007, 10]] } },
  two: { author: [{ family: "Watson", given: "James D." }, { family: "Crick", given: "Francis" }], title: "Molecular structure of nucleic acids.", "container-title": "Nature", volume: 171, page: "737-738", issued: { "date-parts": [[1953]] } },
};
const look = (k: string) => lib[k];

describe("citations", () => {
  it("formats references in Nature style", () => {
    expect(natureRef(lib.abad2007)).toBe("Abad, M. et al. Ing1 mediates p53 accumulation. *J. Biol. Chem.* **282**, 31060–31067 (2007).");
    expect(natureRef(lib.two)).toBe("Watson, J. D. & Crick, F. Molecular structure of nucleic acids. *Nature* **171**, 737–738 (1953).");
    expect(natureRef({ title: "T", "container-title": "EMBO Journal", journalAbbreviation: "EMBO J." })).toBe("T. *EMBO J.*.");
    expect(natureRef({ author: [{ family: "Füchtbauer", given: "Ernst-Martin" }], title: "T" })).toBe("Füchtbauer, E.-M. T.");
  });

  it("numbers Zite+ Zotero links like keys, one citation per run of links", () => {
    const u1 = "zotero://select/library/items/AAAA1111", u2 = "zotero://select/groups/42/items/BBBB2222";
    const zl: Record<string, CslItem> = { [u1]: lib.two, [u2]: lib.abad2007 };
    const deck = parseDeck(`## A\nText [Watson, 1953](${u1}) [Abad, 2007](${u2}?annotation=CCCC3333) and [W](${u1}) with [@two].\n[Gone](zotero://select/library/items/DDDD4444)`);
    citeDeck(deck, (k) => zl[k] ?? look(k));
    const a = deck.slides[0];
    expect(a.regions[0]).toContain("Text<sup>1,2</sup> and<sup>1</sup> with<sup>3</sup>.");
    expect(a.regions[0]).toContain("> 2\\. Abad, M. et al.");
    expect(a.regions[0]).toContain("[Gone](zotero://select/library/items/DDDD4444)");
    expect(a.directiveWarnings.some((w) => w.message.includes("DDDD4444"))).toBe(true);
  });

  it("numbers citations per slide, outside code, and adds the references callout", () => {
    const deck = parseDeck("## A\nText [@two; @abad2007] and again [@two].\n`[@two]`\n```\n[@two]\n```\nmail [me](a@b.c)\n\n---\n\n## B\nSee [@abad2007, p. 3].\n<!-- notes -->\nsay [@two]");
    citeDeck(deck, look);
    const [a, b] = deck.slides;
    expect(a.regions[0]).toContain("Text<sup>1,2</sup> and again<sup>1</sup>.");
    expect(a.regions[0]).toContain("`[@two]`\n```\n[@two]\n```");
    expect(a.regions[0]).toContain("> [!ref]\n> 1\\. Watson, J. D. & Crick, F.");
    expect(a.regions[0]).toContain("> 2\\. Abad, M. et al.");
    expect(b.regions[0]).toContain("See<sup>1</sup>.");
    expect(b.regions[0]).not.toContain("Watson");
    expect(b.speakerNotes).toContain("[@two]");
  });

  it("keeps an unknown key and warns", () => {
    const deck = parseDeck("## A\nx [@nope]");
    citeDeck(deck, look);
    expect(deck.slides[0].regions[0]).toContain("[@nope]");
    expect(deck.slides[0].directiveWarnings[0].message).toContain("@nope");
  });

  it("takes the library from the setting, else from Better Pandoc Reference List", () => {
    const app = (p: string) => ({ vault: { adapter: { getBasePath: () => "/V/Lab" } },
      plugins: { plugins: { "better-pandoc-reference-list": { settings: { pathToBibliography: p } } } } }) as unknown as App;
    setBibliographyPath("");
    expect(bibliographySource(app("/V/Lab/Writing/Zotero/lib.json"))).toEqual({ path: "Writing/Zotero/lib.json", from: "pandoc" });
    expect(bibliographySource(app("/Users/x/lib.json"))).toEqual({ path: "/Users/x/lib.json", from: "pandoc", outside: true });
    setBibliographyPath("refs.json");
    expect(bibliographySource(app("/V/Lab/a.json"))).toEqual({ path: "refs.json", from: "setting" });
    setBibliographyPath("");
  });
});
