import { describe, expect, it } from "vitest";
import { readSlideHeader } from "../src/vendor/deck-core/pure/directives";
import { parseDeck } from "../src/vendor/deck-core/pure/slide-model";

// Sciences slide deck: `#` eyebrow, `##` title, `###` subtitle, from the highest level down.
const read = (md: string) => readSlideHeader(md.split("\n")).join("\n");

describe("slide header, highest level first", () => {
  it("maps eyebrow, title and subtitle to the renderer's form, order kept", () => {
    expect(read("# Eyebrow\n\n## Title\n\n### Subtitle\n\n- text")).toBe("## Eyebrow\n\n# Title\n\n## Subtitle\n\n- text");
    expect(read("# Eyebrow\n## Title")).toBe("## Eyebrow\n# Title");
    expect(read("## Title\n### Subtitle")).toBe("# Title\n## Subtitle");
  });
  it("a lone # is the title", () => {
    expect(read("# Title\n\n- a")).toBe("# Title\n\n- a");
    expect(read("# Title\n### Subtitle")).toBe("# Title\n## Subtitle");
  });
  it("skips layout and position lines, stops at text or a heading that goes back up", () => {
    expect(read("<!-- layout: section -->\n# Part 2\n\n## Variants\n\n### Any order")).toBe("<!-- layout: section -->\n## Part 2\n\n# Variants\n\n## Any order");
    expect(read("## Title\n\n- a\n\n### Body heading")).toBe("# Title\n\n- a\n\n### Body heading");
    expect(read("## Title\n## Again")).toBe("# Title\n## Again");
    expect(read("- text\n# Not a header")).toBe("- text\n# Not a header");
  });
  it("ends at a marker, and takes several subtitles", () => {
    expect(read("## Title\n\n<!-- colonne -->\n### Before")).toBe("# Title\n\n<!-- colonne -->\n### Before");
    expect(read("## Part\n### Task 1\n### Task 2\n\n#### Body")).toBe("# Part\n## Task 1\n## Task 2\n\n#### Body");
  });
  it("reaches the slides", () => {
    const s = parseDeck("# Eyebrow\n## Title\n### Subtitle\n\n<!-- droite -->\n![[a.png]]").slides[0];
    expect(s.layout).toBe("image-right");
    expect(s.regions[0].startsWith("## Eyebrow\n# Title\n## Subtitle")).toBe(true);
  });
});
