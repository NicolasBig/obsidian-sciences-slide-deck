import { describe, expect, it } from "vitest";
import { slideInsertion, templatesFor, SLIDE_TEMPLATES, layoutCode } from "../src/slide-templates";
import { parseDeck } from "../src/vendor/deck-core/pure/slide-model";

// Slide Deck HTML: the "+" gallery inserts a template as a slide of its own, after the cursor's slide.
const apply = (note: string, cursor: number, md = "# New") => {
  const lines = note.split("\n");
  const r = slideInsertion(lines, cursor, md);
  const before = lines.slice(0, r.line).join("\n") + (r.line > 0 ? "\n" : "") + lines[r.line]?.slice(0, r.ch);
  const rest = (lines[r.line] ?? "").slice(r.ch) + (r.line + 1 < lines.length ? "\n" + lines.slice(r.line + 1).join("\n") : "");
  const out = (r.line < lines.length ? before : lines.join("\n")) + r.text + rest;
  return { out, slideLine: r.slideLine };
};

describe("slide insertion", () => {
  const note = "---\ntheme: ijm\n---\n\n# One\n\ntext\n\n---\n\n# Two\n";
  it("goes after the cursor's slide, before the next separator", () => {
    const { out, slideLine } = apply(note, 6);
    expect(parseDeck(out).slides.map((s) => s.markdown.trim())).toEqual(["# One\n\ntext", "# New", "# Two"]);
    expect(out.split("\n")[slideLine]).toBe("# New");
  });
  it("appends after the last slide", () => {
    const { out, slideLine } = apply(note, 10);
    expect(parseDeck(out).slides.map((s) => s.markdown.trim())).toEqual(["# One\n\ntext", "# Two", "# New"]);
    expect(out.split("\n")[slideLine]).toBe("# New");
  });
  it("puts it first when the cursor is in the frontmatter", () => {
    const { out } = apply(note, 1);
    expect(parseDeck(out).slides.map((s) => s.markdown.trim())).toEqual(["# New", "# One\n\ntext", "# Two"]);
  });
  it("ignores --- inside code fences and fills an empty note", () => {
    const fenced = "# A\n\n```\n---\n```\n\n---\n\n# B";
    expect(parseDeck(apply(fenced, 0).out).slides.map((s) => s.markdown.trim())[1]).toBe("# New");
    expect(parseDeck(apply("---\ntheme: ijm\n---\n", 3).out).slides.map((s) => s.markdown.trim())).toEqual(["# New"]);
  });
});

describe("templates", () => {
  it("each template is one slide in both languages", () => {
    for (const t of SLIDE_TEMPLATES) for (const md of Object.values(t.md)) expect(parseDeck(md).slides).toHaveLength(1);
  });
  it("chapter only for upc", () => {
    expect(templatesFor("upc").some((t) => t.id === "chapter")).toBe(true);
    expect(templatesFor("ijm").some((t) => t.id === "chapter")).toBe(false);
  });
});

describe("layout code under the thumbnails", () => {
  it("is the layout line, the zone markers, or nothing", () => {
    expect(layoutCode("<!-- layout: image-right -->\n# T")).toBe("<!-- layout: image-right -->");
    expect(layoutCode("# T\n\n<!-- colonne -->\nA\n<!-- quadrant -->\nB")).toBe("<!-- colonne --> <!-- quadrant -->");
    expect(layoutCode("# T\n\n- a")).toBeNull();
  });
});
