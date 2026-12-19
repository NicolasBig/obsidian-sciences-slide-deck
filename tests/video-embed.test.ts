import { describe, expect, it } from "vitest";
import { renderMarkdown, separateEmbedLines, isVideoPath, isHtmlFigurePath, moleculeFormat, moleculeOptions } from "../src/vendor/deck-core/pure/render/md2html";
import { presentationHtml } from "../src/export";

// Slide Deck HTML: ![[film.mp4]] becomes a <video>, images stay <img>.
const resolve = (ref: string) => (ref === "film.mp4" ? "media/film.mp4#sdv=1920x1080" : ref === "a.png" ? "data:image/png;base64,AA" : null);
const html = (md: string) => renderMarkdown({ markdown: md, resolveEmbed: resolve }).html;

describe("video embeds", () => {
  it("recognises video extensions only", () => {
    expect(isVideoPath("x/Film.MP4")).toBe(true);
    expect(isVideoPath("a.png")).toBe(false);
  });
  it("plain embed: controls, aspect ratio from the probe, no fragment in src", () => {
    const out = html("![[film.mp4]]");
    expect(out).toContain('<video class="sd-embed sd-video" src="media/film.mp4"');
    expect(out).toContain("controls");
    expect(out).toContain('style="aspect-ratio:1920 / 1080"');
    expect(out).not.toContain("data-autoplay");
  });
  it("options: width, autoplay (muted), loop, nocontrols", () => {
    const out = html("![[film.mp4|600 autoplay loop nocontrols]]");
    expect(out).toContain('width="600"');
    expect(out).toContain("sd-embed-sized");
    expect(out).toContain("data-autoplay muted");
    expect(out).toContain("loop");
    expect(out).not.toContain("controls");
  });
  it("images are unchanged", () => {
    expect(html("![[a.png]]")).toContain('<img class="sd-embed"');
  });
  it("the exported page carries the stage, the script and every slide", () => {
    const page = presentationHtml({ css: "", slidesHtml: ['<div class="sd-slide">1</div>', '<div class="sd-slide">2</div>'], width: 1280, height: 720, title: "t" });
    expect(page).toContain('<div class="sdx-stage"><div class="sd-slide">1</div><div class="sd-slide">2</div></div>');
    expect(page).toContain("<script nonce=");
    expect(page).toContain("Content-Security-Policy");
  });
});

describe("molecule embeds", () => {
  const snap = "data:image/png;base64,AA#sdmol=pdb:" + encodeURIComponent("pdb/4TZ4.pdb");
  const mol = (md: string) => renderMarkdown({ markdown: md, resolveEmbed: (r) => (r === "pdb/4TZ4.pdb" ? snap : null) }).html;
  it("recognises structure formats", () => {
    expect(moleculeFormat("a/4TZ4.PDB")).toBe("pdb");
    expect(moleculeFormat("x.cif")).toBe("cif");
    expect(moleculeFormat("x.png")).toBeNull();
  });
  it("a snapshot image carrying the vault path, format and style", () => {
    const out = mol("![[pdb/4TZ4.pdb|4TZ4]]");
    expect(out).toContain('<img class="sd-embed sd-mol" alt="4TZ4" src="data:image/png;base64,AA"');
    expect(out).toContain('data-mol="pdb/4TZ4.pdb" data-mol-format="pdb" data-mol-style="cartoon"');
    expect(out).not.toContain("data-mol-spin");
  });
  it("options: style word, spin, label", () => {
    expect(moleculeOptions("a.pdb|surface spin Ma protéine")).toEqual({ style: "surface", spin: true, width: null, label: "Ma protéine" });
    expect(mol("![[pdb/4TZ4.pdb|stick spin]]")).toContain('data-mol-style="stick" data-mol-spin');
  });
  it("the page inlines the library and structures only when there are molecules", () => {
    const base = { css: "", slidesHtml: ['<div class="sd-slide">1</div>'], width: 1280, height: 720, title: "t" };
    expect(presentationHtml(base)).not.toContain("sdx-mols");
    const page = presentationHtml({ ...base, molecules: [{ key: "k", format: "pdb", text: "ATOM </script>" }], moleculeLib: "var $3Dmol={};" });
    expect(page).toContain('<script type="application/json" id="sdx-mols">');
    expect(page).toContain("ATOM <\\/script>");
  });
});

describe("HTML figure embeds", () => {
  const fig = (md: string, url: string) => renderMarkdown({ markdown: md, resolveEmbed: (r) => (r === "fig.html" ? "data:image/png;base64,BB#sdhtml=" + encodeURIComponent(url) : null) }).html;
  it("recognises .html/.htm", () => {
    expect(isHtmlFigurePath("a/Fig.HTML")).toBe(true);
    expect(isHtmlFigurePath("a.htm")).toBe(true);
    expect(isHtmlFigurePath("a.md")).toBe(false);
  });
  it("a stand-in image carrying the page URL (HTML export) and the label", () => {
    const out = fig("![[fig.html|Ma figure]]", "media/fig.html");
    expect(out).toContain('<img class="sd-embed sd-htmlfig" alt="Ma figure" src="data:image/png;base64,BB" data-html="media/fig.html">');
  });
  it("no page URL outside the HTML export", () => {
    expect(fig("![[fig.html]]", "")).not.toContain("data-html");
  });
  it("the page carries the live runtime only when a figure is there, and allows frames", () => {
    const base = { css: "", width: 1280, height: 720, title: "t" };
    expect(presentationHtml({ ...base, slidesHtml: ['<div class="sd-slide">1</div>'] })).not.toContain("function sdxLive");
    const page = presentationHtml({ ...base, slidesHtml: ['<div class="sd-slide"><img data-html="media/fig.html"></div>'] });
    expect(page).toContain("function sdxLive");
    expect(page).toContain("frame-src file: 'self'");
  });
});

describe("embed line followed directly by a callout (no blank line)", () => {
  const html = (md: string) => renderMarkdown({ markdown: md, resolveEmbed: (r) => (r === "a.png" ? "data:image/png;base64,AA" : null) }).html;
  it("the caption callout is still parsed", () => {
    const out = html("![[a.png]]\n> [!caption]\n> Schematic diagram");
    expect(out).toContain('class="sd-callout sd-callout-caption"');
    expect(out).toContain("Schematic diagram");
  });
  it("text right after an image line is still Markdown", () => {
    expect(html("![[a.png]]\n**bold**")).toContain("<strong>bold</strong>");
  });
  it("an embed inside a sentence is untouched", () => {
    expect(separateEmbedLines("Text <img class=\"sd-embed\" src=\"x\"> more\nnext")).toBe("Text <img class=\"sd-embed\" src=\"x\"> more\nnext");
  });
});

describe("HTML export: scripts written in the note never run", () => {
  it("allows only the page's own scripts, by nonce", () => {
    const page = presentationHtml({ css: "", slidesHtml: ['<div class="sd-slide"><img src=x onerror="alert(1)"><script>alert(2)</script></div>'], width: 1280, height: 720, title: "t" });
    const nonce = /script-src 'nonce-([0-9a-f]{32})'/.exec(page)?.[1];
    expect(nonce).toBeTruthy();
    expect(page).not.toContain("unsafe-inline'; style");
    expect(page).toContain(`<script nonce="${nonce}">`);
    expect(page).toContain("<script>alert(2)</script>");   // still there, but without the nonce it is blocked
  });
});
