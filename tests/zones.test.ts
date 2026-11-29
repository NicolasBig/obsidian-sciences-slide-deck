import { describe, expect, it } from "vitest";
import { parseDirectives } from "../src/vendor/deck-core/pure/directives";
import { placeZones } from "../src/vendor/deck-core/dom/render-dom";

// Slide Deck HTML: <!-- colonne --> / <!-- quadrant --> zones.
describe("zone markers", () => {
  it("switch the slide to the zones layout, header first", () => {
    const d = parseDirectives("# Titre\n\n<!-- colonne -->\nA\n<!-- quadrant -->\nB\n<!-- cadran -->\nC");
    expect(d.layout).toBe("zones");
    expect(d.regions).toEqual(["# Titre", "A", "B", "C"]);
    expect(d.zones).toEqual(["col", "cell", "cell"]);
  });

  it("read <!-- column --> as a column once a quadrant is present, and accept the English names", () => {
    const d = parseDirectives("<!-- column -->\nA\n<!-- cell -->\nB");
    expect(d.layout).toBe("zones");
    expect(d.regions).toEqual(["", "A", "B"]);
    expect(d.zones).toEqual(["col", "cell"]);
  });

  it("leave plain <!-- column --> slides and fenced markers alone", () => {
    expect(parseDirectives("A\n<!-- column -->\nB").zones).toBeUndefined();
    const d = parseDirectives("```\n<!-- quadrant -->\n```");
    expect(d.zones).toBeUndefined();
    expect(d.regions).toHaveLength(1);
  });

  it("keep an explicit layout but still report the zones", () => {
    const d = parseDirectives("<!-- layout: compact quad -->\n<!-- quadrant -->\nA");
    expect(d.layout).toBe("quad");
    expect(d.zones).toEqual(["cell"]);
  });
});

describe("zone placement", () => {
  it("columns side by side", () => {
    expect(placeZones(["col", "col", "col"])).toEqual({ cols: 3, cells: [{ col: 0, half: 0 }, { col: 1, half: 0 }, { col: 2, half: 0 }] });
  });
  it("two quadrants stack, a column breaks the stack", () => {
    expect(placeZones(["col", "cell", "cell"]).cells).toEqual([{ col: 0, half: 0 }, { col: 1, half: 1 }, { col: 1, half: 2 }]);
    expect(placeZones(["cell", "cell", "cell", "cell"])).toEqual({ cols: 2, cells: [{ col: 0, half: 1 }, { col: 0, half: 2 }, { col: 1, half: 1 }, { col: 1, half: 2 }] });
    expect(placeZones(["cell", "col", "cell"]).cells).toEqual([{ col: 0, half: 1 }, { col: 1, half: 0 }, { col: 2, half: 1 }]);
  });
});
