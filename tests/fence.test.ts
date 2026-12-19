import { describe, expect, it } from "vitest";
import { parseDeck } from "../src/vendor/deck-core/pure/slide-model";
import { slideInsertion } from "../src/slide-templates";
import { readPosition } from "../src/vendor/deck-core/pure/directives";
import { MOLECULE_STYLE_JS } from "../src/molecule";

const count = (md: string) => parseDeck(md).slides.length;

describe("frontmatter and code fences", () => {
  it("closes the frontmatter on `--- ` and on `...`", () => {
    expect(count("---\ntheme: kami\n--- \n# A\n---\n# B")).toBe(2);
    expect(count("---\ntheme: kami\n...\n# A\n---\n# B")).toBe(2);
    expect(parseDeck("---\ntheme: kami\n--- \n# A").directives.theme).toBe("kami");
  });
  it("reads a line starting with inline ```code``` as text, not a fence", () => {
    expect(count("# A\n```x``` est la syntaxe\n---\n# B")).toBe(2);
  });
  it("closes a ```` fence only with ```` or longer, without info string", () => {
    expect(count("# A\n````markdown\n```yaml\n---\ntitle: x\n---\n```\n````\n---\n# B")).toBe(2);
  });
  it("keeps <!-- notes --> inside a code block as code", () => {
    const s = parseDeck("# A\n```\n~~~\n<!-- notes -->\ncode\n```\n<!-- notes -->\nsaid").slides[0];
    expect(s.speakerNotes).toBe("said");
    expect(s.markdown).toContain("code");
  });
  it("inserts a gallery slide after a frontmatter closed by `...`", () => {
    expect(slideInsertion(["---", "theme: x", "...", "# A"], 1, "# N").line).toBe(3);
  });
});

describe("minor parser fixes", () => {
  it("does not split a slide on a `---` inside a multi-line HTML comment", () => {
    expect(count("# A\n<!--\n---\n-->\nB\n---\n# C")).toBe(2);
    expect(count("# A\nwrite `<!--` to open a comment\n---\n# B")).toBe(2);
  });
  it("reads a position marker without slow backtracking on long blanks", () => {
    expect(readPosition("<!-- droite -->")?.pos).toBe("right");
    const t = Date.now();
    expect(readPosition("<!--" + " ".repeat(20000))).toBeNull();
    expect(Date.now() - t).toBeLessThan(200);
  });
  it("hands back the surface promise so the snapshot waits for it", () => {
    const surface = Promise.resolve("done");
    const v = { setStyle() {}, addSurface: () => surface, zoomTo() {}, zoom() {}, render() {} };
    const style = new Function("$3Dmol", `${MOLECULE_STYLE_JS}; return sdxMolStyle;`)({ SurfaceType: { VDW: 1 } }) as (v: unknown, s: string) => unknown;
    expect(style(v, "surface")).toBe(surface);
    expect(style(v, "stick")).toBeUndefined();
  });
});

