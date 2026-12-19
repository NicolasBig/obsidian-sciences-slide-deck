import { describe, it, expect } from "vitest";
import JSZip from "jszip";
import PptxGenJS from "pptxgenjs";
import { parseDeck } from "../src/vendor/deck-core/pure/slide-model";
import { planSlide } from "../src/pptx-plan";
import { fillTemplate, templateHoldsText } from "../src/pptx-template";

const plan = (md: string) => planSlide(parseDeck(md).slides[0]);
const text = (rs: { text: string }[] | null) => rs?.map((r) => r.text).join("") ?? null;

describe("planSlide", () => {
  it("reads eyebrow, title, subtitle, lists and references", () => {
    const p = plan("# Sur\n## Titre\n### Sous\n- a **b**\n  - c\n\n> [!ref]\n> Doe 2020");
    expect([text(p.eyebrow), text(p.title), text(p.subtitle)]).toEqual(["Sur", "Titre", "Sous"]);
    expect(p.kind).toBe("one");
    expect(p.cols[0].map((b) => b.t === "para" && [b.list, b.level])).toEqual([["bullet", 0], ["bullet", 1]]);
    expect(p.refs.map(text)).toEqual(["Doe 2020"]);
  });
  it("puts text and figure side by side, with the caption on the figure", () => {
    const p = plan("## T\n- x\n\n![[fig.png]]\n> [!caption] Fig. 1");
    expect(p.kind).toBe("two");
    expect(p.cols[1]).toEqual([{ t: "image", ref: "fig.png", caption: [{ text: "Fig. 1" }] }]);
  });
  it("splits position markers into two columns", () => {
    const p = plan("## T\n<!-- gauche -->\nA\n<!-- droite -->\nB");
    expect(p.kind).toBe("two");
    expect(p.cols.map((c) => c.map((b) => b.t === "para" && text(b.runs)))).toEqual([["A"], ["B"]]);
  });
  it("keeps code, math, tables and special layouts as pictures", () => {
    for (const md of ["## T\n```\nx\n```", "## T\n$x^2$", "## T\n| a | b |\n|---|---|", "<!-- layout: stat -->\n## 42", "## T\n![[movie.mp4]]"])
      expect(plan(md).kind, md).toBe("raster");
  });
});

describe("fillTemplate", () => {
  it("writes the slides in the template's layouts, with speaker notes", async () => {
    const tpl = new PptxGenJS();
    tpl.defineSlideMaster({ title: "Contenu", objects: [
      { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.2, w: 9, h: 0.8 }, text: "" } },
      { placeholder: { options: { name: "body", type: "body", x: 0.5, y: 1.2, w: 9, h: 4 }, text: "" } },
    ] });
    tpl.addSlide({ masterName: "Contenu" });
    const template = await tpl.write({ outputType: "uint8array" }) as Uint8Array;
    const kit = new PptxGenJS(); kit.addSlide().addNotes(" ");
    const notesKit = await kit.write({ outputType: "uint8array" }) as Uint8Array;
    const deck = parseDeck("## Bonjour\n- point\n<!-- notes -->\nDire ceci.\n---\n## Deux\nTexte");
    const out = await fillTemplate(template, deck.slides.map((s) => ({ plan: planSlide(s), images: new Map() })), notesKit);
    const zip = await JSZip.loadAsync(out);
    const pres = await zip.file("ppt/presentation.xml")!.async("string");
    expect(pres.match(/<p:sldId /g)).toHaveLength(2);
    const s1 = await zip.file("ppt/slides/slide1.xml")!.async("string");
    expect(s1).toContain("<a:t>Bonjour</a:t>");
    expect(s1).toContain("<a:t>point</a:t>");
    expect(await zip.file("ppt/notesSlides/notesSlide1.xml")!.async("string")).toContain("Dire ceci.");
    expect(zip.file("ppt/notesSlides/notesSlide2.xml")).toBeNull();
  });
});

describe("templateHoldsText", () => {
  it("is false for a template without a title + content layout, so the export falls back to pictures", async () => {
    const bare = new PptxGenJS();
    bare.defineSlideMaster({ title: "Logo seul", objects: [{ text: { text: "logo", options: { x: 0.5, y: 0.5, w: 2, h: 1 } } }] });
    bare.addSlide({ masterName: "Logo seul" });
    expect(await templateHoldsText(await bare.write({ outputType: "uint8array" }) as Uint8Array)).toBe(false);
    const ok = new PptxGenJS();
    ok.defineSlideMaster({ title: "Contenu", objects: [
      { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.2, w: 9, h: 0.8 }, text: "" } },
      { placeholder: { options: { name: "body", type: "body", x: 0.5, y: 1.2, w: 9, h: 4 }, text: "" } },
    ] });
    ok.addSlide({ masterName: "Contenu" });
    expect(await templateHoldsText(await ok.write({ outputType: "uint8array" }) as Uint8Array)).toBe(true);
  });
});

describe("fillTemplate: valid XML", () => {
  it("drops control characters XML forbids and the template's sections", async () => {
    const tpl = new PptxGenJS();
    tpl.defineSlideMaster({ title: "Contenu", objects: [
      { placeholder: { options: { name: "title", type: "title", x: 0.5, y: 0.2, w: 9, h: 0.8 }, text: "" } },
      { placeholder: { options: { name: "body", type: "body", x: 0.5, y: 1.2, w: 9, h: 4 }, text: "" } },
    ] });
    tpl.addSlide({ masterName: "Contenu" });
    const zip = await JSZip.loadAsync(await tpl.write({ outputType: "uint8array" }) as Uint8Array);
    const pres = await zip.file("ppt/presentation.xml")!.async("string");
    zip.file("ppt/presentation.xml", pres.replace("</p:presentation>", '<p:extLst><p:ext uri="{521415D9-36F7-43E2-AB2F-B90AF26B5E84}"><p14:sectionLst xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main"><p14:section name="A" id="{1}"><p14:sldIdLst><p14:sldId id="256"/></p14:sldIdLst></p14:section></p14:sectionLst></p:ext></p:extLst></p:presentation>'));
    const template = await zip.generateAsync({ type: "uint8array" });
    const deck = parseDeck("## Titre\u000B avec tab verticale\n- point\u000C");
    const out = await JSZip.loadAsync(await fillTemplate(template, deck.slides.map((s) => ({ plan: planSlide(s), images: new Map() }))));
    const slide = await out.file("ppt/slides/slide1.xml")!.async("string");
    expect(slide).toContain("Titre avec tab verticale");
    expect(/[\u000B\u000C]/.test(slide)).toBe(false);
    expect(await out.file("ppt/presentation.xml")!.async("string")).not.toContain("sectionLst");
  });
});

