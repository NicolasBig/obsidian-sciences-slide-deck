import { describe, expect, it } from "vitest";
import { renderMarkdown, isVideoPath } from "../src/vendor/deck-core/pure/render/md2html";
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
    expect(page).toContain("<script>");
    expect(page).toContain("Content-Security-Policy");
  });
});
