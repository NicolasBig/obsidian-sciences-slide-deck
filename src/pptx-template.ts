// Slide Deck HTML: fill a PowerPoint template (.potx/.pptx) with slides, keeping its masters and layouts.
// No DOM, no Obsidian: pictures arrive as PNG bytes with their size.
import JSZip from "jszip";
import type { Block, Run, SlidePlan } from "./pptx-plan";

export interface Picture { png: Uint8Array; w: number; h: number }
export interface FilledSlide { plan: SlidePlan; images: Map<string, Picture>; picture?: Picture }
/** Deck-wide text the template's footer and slide-number placeholders show (frontmatter `footer:`, `paginate:`). */
export interface DeckFooter { footer?: string; paginate?: boolean }

const NS_P = "http://schemas.openxmlformats.org/presentationml/2006/main";
const NS_A = "http://schemas.openxmlformats.org/drawingml/2006/main";
const NS_R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const CT_SLIDE = "application/vnd.openxmlformats-officedocument.presentationml.slide+xml";
const CT_NOTES = "application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml";
const EMU = 914400;

interface Box { x: number; y: number; w: number; h: number }
interface Ph { xml: string; type: string; idx: string; box: Box | null }
interface Layout { path: string; name: string; type: string; phs: Ph[] }

// XML 1.0 forbids most control characters (a vertical tab pasted from Word would make PowerPoint "repair" the file).
const xmlChar = (c: string) => { const n = c.charCodeAt(0); return n === 9 || n === 10 || n === 13 || (n >= 32 && n !== 0xfffe && n !== 0xffff); };
const esc = (s: string) => Array.from(s).filter(xmlChar).join("").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const attr = (tag: string, a: string) => new RegExp(`\\b${a}="([^"]*)"`).exec(tag)?.[1] ?? "";
const rels = (xml: string) => [...xml.matchAll(/<Relationship\b[^>]*>/g)].map((m) => ({ id: attr(m[0], "Id"), type: attr(m[0], "Type"), target: attr(m[0], "Target"), xml: m[0] }));
const relsPath = (part: string) => part.replace(/([^/]+)$/, "_rels/$1.rels");
const resolve = (from: string, target: string) => {
  const parts = from.split("/").slice(0, -1);
  for (const seg of target.split("/")) { if (seg === "..") parts.pop(); else if (seg !== ".") parts.push(seg); }
  return parts.join("/");
};

function placeholders(xml: string): Ph[] {
  return [...xml.matchAll(/<p:(sp|pic)>([\s\S]*?)<\/p:\1>/g)].flatMap((m) => {
    const ph = /<p:ph\b[^>]*\/>|<p:ph\b[^>]*>[\s\S]*?<\/p:ph>/.exec(m[2]);
    if (!ph) return [];
    const off = /<a:off x="(-?\d+)" y="(-?\d+)"\/>\s*<a:ext cx="(\d+)" cy="(\d+)"/.exec(m[2]);
    return [{ xml: ph[0].replace(/\s*hasCustomPrompt="1"/, ""), type: attr(ph[0], "type") || "obj", idx: attr(ph[0], "idx") || "0", box: off ? { x: +off[1], y: +off[2], w: +off[3], h: +off[4] } : null }];
  });
}

/** Content placeholder: no type, `obj`, or a tall `body` (a short one is a subtitle strip). */
const isContent = (p: Ph) => p.type === "obj" || (p.type === "body" && (p.box?.h ?? 0) >= 1.5 * EMU);
const isStrip = (p: Ph) => p.type === "body" && !!p.box && p.box.h < 1.5 * EMU;
const isTitle = (p: Ph) => p.type === "title" || p.type === "ctrTitle";

function pickLayouts(layouts: Layout[]) {
  const score = (l: Layout, n: number) => {
    const c = l.phs.filter(isContent).length;
    if (!l.phs.some((p) => p.type === "title") || c < n || (n === 1 && c > 1)) return null;
    // A subtitle strip first, then exactly n content areas, then the simplest layout.
    return (l.phs.some(isStrip) ? 2 : 0) + (c === n ? 1 : 0) - l.phs.length / 100;
  };
  const best = (n: number) => layouts.map((l) => [score(l, n), l] as const).filter((x): x is readonly [number, Layout] => x[0] !== null).sort((a, b) => b[0] - a[0])[0]?.[1];
  const one = best(1);
  return {
    one,
    two: best(2),
    title: layouts.find((l) => l.phs.some((p) => p.type === "ctrTitle")) ?? layouts.find((l) => l.type === "title"),
    section: layouts.find((l) => l.type === "secHead") ?? layouts.find((l) => /section/i.test(l.name)),
    blank: layouts.find((l) => l.type === "blank") ?? layouts.find((l) => /^(vide|blank)$/i.test(l.name)) ?? one ?? layouts[0],
  };
}

// ─── DrawingML text ─────────────────────────────────────────────────────────────────────────────

function runXml(r: Run, extra = ""): string {
  if (r.br) return "<a:br/>";
  const a = `${r.b ? ' b="1"' : ""}${r.i ? ' i="1"' : ""}`;
  const inner = (r.code ? '<a:latin typeface="Courier New"/>' : "") + extra;
  return `<a:r><a:rPr lang="fr-FR"${a} dirty="0">${inner}</a:rPr><a:t>${esc(r.text)}</a:t></a:r>`;
}
const runsXml = (rs: Run[], sz?: number) => rs.map((r) => (sz ? runXml(r).replace('<a:rPr lang="fr-FR"', `<a:rPr lang="fr-FR" sz="${sz}"`) : runXml(r))).join("");
const NO_BULLET = '<a:pPr marL="0" indent="0"><a:buNone/></a:pPr>';

function paraXml(b: Extract<Block, { t: "para" }>): string {
  let ppr: string;
  if (b.list === "number") ppr = `<a:pPr lvl="${b.level}"><a:buFont typeface="+mj-lt"/><a:buAutoNum type="arabicPeriod"/></a:pPr>`;
  else if (b.list === "bullet") ppr = `<a:pPr lvl="${b.level}"/>`;
  else ppr = NO_BULLET;
  const rs = b.style === "heading" ? b.runs.map((r) => ({ ...r, b: true })) : b.style === "quote" ? b.runs.map((r) => ({ ...r, i: true })) : b.runs;
  return `<a:p>${ppr}${runsXml(rs)}</a:p>`;
}

function txBody(paras: string[], bodyPr = "<a:bodyPr><a:normAutofit/></a:bodyPr>"): string {
  return `<p:txBody>${bodyPr}<a:lstStyle/>${paras.length ? paras.join("") : "<a:p><a:endParaRPr/></a:p>"}</p:txBody>`;
}

// ─── slide parts ────────────────────────────────────────────────────────────────────────────────

class SlideWriter {
  private id = 2;
  readonly shapes: string[] = [];
  readonly media: { rid: string; png: Uint8Array }[] = [];
  private xfrm = (b: Box) => `<a:xfrm><a:off x="${Math.round(b.x)}" y="${Math.round(b.y)}"/><a:ext cx="${Math.round(b.w)}" cy="${Math.round(b.h)}"/></a:xfrm>`;

  placeholder(ph: Ph, paras: string[], box?: Box): void {
    this.shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${this.id}" name="Placeholder ${this.id++}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr>${ph.xml}</p:nvPr></p:nvSpPr><p:spPr>${box ? this.xfrm(box) : ""}</p:spPr>${txBody(paras)}</p:sp>`);
  }
  textBox(box: Box, paras: string[]): void {
    this.shapes.push(`<p:sp><p:nvSpPr><p:cNvPr id="${this.id}" name="Text ${this.id++}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr><p:spPr>${this.xfrm(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>${txBody(paras, '<a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0"><a:normAutofit/></a:bodyPr>')}</p:sp>`);
  }
  picture(pic: Picture, box: Box): void {
    const rid = `rId${10 + this.media.length}`;
    this.media.push({ rid, png: pic.png });
    // Fit inside the box, keeping the picture's proportions, centred.
    const k = Math.min(box.w / pic.w, box.h / pic.h);
    const w = pic.w * k, h = pic.h * k;
    const fit = { x: box.x + (box.w - w) / 2, y: box.y + (box.h - h) / 2, w, h };
    this.shapes.push(`<p:pic><p:nvPicPr><p:cNvPr id="${this.id}" name="Picture ${this.id++}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${this.xfrm(fit)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`);
  }
  xml(): string {
    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:sld xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${this.shapes.join("")}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>`;
  }
}

const CAPTION_H = 0.45 * EMU;

/** Text on top, pictures under it (in a row), each with its caption; the area is split by need. */
function fillArea(w: SlideWriter, ph: Ph | undefined, area: Box, blocks: Block[], images: Map<string, Picture>): void {
  const paras = blocks.filter((b): b is Extract<Block, { t: "para" }> => b.t === "para").map(paraXml);
  const pics = blocks.filter((b): b is Extract<Block, { t: "image" }> => b.t === "image").map((b) => ({ b, p: images.get(b.ref) })).filter((x) => x.p);
  if (pics.length === 0) { if (!paras.length) return; if (ph) w.placeholder(ph, paras, area); else w.textBox(area, paras); return; }
  let top = area.y;
  if (paras.length) {
    const h = Math.min(area.h * 0.45, (paras.length * 0.42 + 0.1) * EMU);
    if (ph) w.placeholder(ph, paras, { ...area, h }); else w.textBox({ ...area, h }, paras);
    top += h + 0.1 * EMU;
  }
  const gap = 0.2 * EMU;
  const cw = (area.w - gap * (pics.length - 1)) / pics.length;
  const hasCaption = pics.some((x) => x.b.caption);
  const ph2 = area.y + area.h - top - (hasCaption ? CAPTION_H : 0);
  pics.forEach(({ b, p }, n) => {
    const box = { x: area.x + n * (cw + gap), y: top, w: cw, h: ph2 };
    w.picture(p!, box);
    if (b.caption) w.textBox({ x: box.x, y: top + ph2 + 0.05 * EMU, w: cw, h: CAPTION_H - 0.05 * EMU }, [`<a:p><a:pPr algn="ctr"/>${runsXml(b.caption, 1200)}</a:p>`]);
  });
}

function buildSlide(s: FilledSlide, L: ReturnType<typeof pickLayouts>, size: { cx: number; cy: number }, foot: DeckFooter): { layout: Layout; w: SlideWriter } {
  const r = buildBody(s, L, size);
  if (s.plan.kind !== "raster") {
    const ftr = r.layout.phs.find((q) => q.type === "ftr"), num = r.layout.phs.find((q) => q.type === "sldNum");
    if (ftr && foot.footer) r.w.placeholder(ftr, [`<a:p>${runsXml([{ text: foot.footer }])}</a:p>`]);
    if (num && foot.paginate) r.w.placeholder(num, ['<a:p><a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr lang="fr-FR"/><a:t>‹N°›</a:t></a:fld></a:p>']);
  }
  return r;
}

function buildBody(s: FilledSlide, L: ReturnType<typeof pickLayouts>, size: { cx: number; cy: number }): { layout: Layout; w: SlideWriter } {
  const w = new SlideWriter();
  const p = s.plan;
  if (p.kind === "raster" || !L.one) {
    const layout = L.blank;
    if (s.picture) w.picture(s.picture, { x: 0, y: 0, w: size.cx, h: size.cy });
    return { layout, w };
  }
  const layout = (p.kind === "title" ? L.title : p.kind === "section" ? L.section : p.kind === "two" ? L.two : L.one) ?? L.one;
  const phs = layout.phs;
  const titlePh = phs.find(isTitle);
  const stripPh = phs.find(isStrip) ?? (p.kind === "title" ? phs.find((q) => q.type === "subTitle") : undefined);
  const contents = phs.filter(isContent).sort((a, b) => (a.box?.x ?? 0) - (b.box?.x ?? 0));
  const title: string[] = [];
  if (p.eyebrow) title.push(`<a:p>${NO_BULLET}${runsXml(p.eyebrow.map((r) => ({ ...r, b: false })), 1400)}</a:p>`);
  if (p.title) title.push(`<a:p>${runsXml(p.title)}</a:p>`);
  if (titlePh && title.length) w.placeholder(titlePh, title);
  const sub = p.subtitle ? [`<a:p>${NO_BULLET}${runsXml(p.subtitle)}</a:p>`] : [];
  // Title and section slides: the subtitle and the text go in the one text placeholder they have.
  if (p.kind === "title" || p.kind === "section") {
    const target = phs.find((q) => q.type === "subTitle") ?? phs.find((q) => q.type === "body" || q.type === "obj");
    const body = p.cols.flat().filter((b): b is Extract<Block, { t: "para" }> => b.t === "para").map(paraXml);
    if (target && (sub.length || body.length)) w.placeholder(target, [...sub, ...body]);
  } else {
    if (stripPh && sub.length) w.placeholder(stripPh, sub);
    else if (sub.length) p.cols[0].unshift({ t: "para", runs: p.subtitle!, style: "quote", level: 0 });
    const area0 = contents[0]?.box ?? { x: 0.06 * size.cx, y: 0.27 * size.cy, w: 0.88 * size.cx, h: 0.62 * size.cy };
    if (p.cols.length === 2) {
      // Two content placeholders when the layout has them; otherwise the one area cut in half.
      const halves: Box[] = contents.length >= 2 && contents[0].box && contents[1].box
        ? [contents[0].box, contents[1].box]
        : [{ ...area0, w: area0.w / 2 - 0.1 * EMU }, { ...area0, x: area0.x + area0.w / 2 + 0.1 * EMU, w: area0.w / 2 - 0.1 * EMU }];
      p.cols.forEach((col, n) => fillArea(w, contents.length >= 2 ? contents[n] : n === 0 ? contents[0] : undefined, halves[n], col, s.images));
    } else fillArea(w, contents[0], area0, p.cols[0] ?? [], s.images);
  }
  if (p.refs.length) {
    const h = (0.22 * p.refs.length + 0.05) * EMU;
    w.textBox({ x: 0.06 * size.cx, y: size.cy - h - 0.45 * EMU, w: 0.88 * size.cx, h }, p.refs.map((r) => `<a:p>${runsXml(r, 1000)}</a:p>`));
  }
  return { layout, w };
}

function notesXml(text: string): string {
  const paras = text.split("\n").map((l) => `<a:p><a:r><a:rPr lang="fr-FR" dirty="0"/><a:t>${esc(l)}</a:t></a:r></a:p>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:notes xmlns:a="${NS_A}" xmlns:r="${NS_R}" xmlns:p="${NS_P}"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${paras}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`;
}

/** Copy a notes master (and its theme) from `kit` — any .pptx that has one — when the template lacks it. */
async function ensureNotesMaster(zip: JSZip, kit: JSZip | null): Promise<string | null> {
  const presRelsPath = "ppt/_rels/presentation.xml.rels";
  let presRels = await zip.file(presRelsPath)!.async("string");
  const have = rels(presRels).find((r) => r.type.endsWith("/notesMaster"));
  if (have) return resolve("ppt/presentation.xml", have.target);
  if (!kit) return null;
  const kitPres = await kit.file(presRelsPath)?.async("string");
  const nmRel = kitPres ? rels(kitPres).find((r) => r.type.endsWith("/notesMaster")) : undefined;
  if (!nmRel) return null;
  const nmPath = resolve("ppt/presentation.xml", nmRel.target);
  const nmXml = await kit.file(nmPath)!.async("string");
  const nmRels = await kit.file(relsPath(nmPath))!.async("string");
  const themeRel = rels(nmRels).find((r) => r.type.endsWith("/theme"))!;
  const themeXml = await kit.file(resolve(nmPath, themeRel.target))!.async("string");
  let n = 1;
  while (zip.file(`ppt/theme/theme${n}.xml`)) n++;
  zip.file(`ppt/theme/theme${n}.xml`, themeXml);
  zip.file("ppt/notesMasters/notesMaster1.xml", nmXml);
  zip.file("ppt/notesMasters/_rels/notesMaster1.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/theme" Target="../theme/theme${n}.xml"/></Relationships>`);
  const rid = "rIdNm1";
  presRels = presRels.replace("</Relationships>", `<Relationship Id="${rid}" Type="${REL}/notesMaster" Target="notesMasters/notesMaster1.xml"/></Relationships>`);
  zip.file(presRelsPath, presRels);
  let pres = await zip.file("ppt/presentation.xml")!.async("string");
  pres = pres.replace(/(<\/p:sldMasterIdLst>)/, `$1<p:notesMasterIdLst><p:notesMasterId r:id="${rid}"/></p:notesMasterIdLst>`);
  zip.file("ppt/presentation.xml", pres);
  let ct = await zip.file("[Content_Types].xml")!.async("string");
  ct = ct.replace("</Types>", `<Override PartName="/ppt/theme/theme${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/><Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/></Types>`);
  zip.file("[Content_Types].xml", ct);
  return "ppt/notesMasters/notesMaster1.xml";
}

/** Layouts of the first master, with placeholder boxes (a layout placeholder without one takes the master's). */
async function readLayouts(zip: JSZip, presRels: string): Promise<Layout[]> {
  const masterRel = rels(presRels).find((r) => r.type.endsWith("/slideMaster"))!;
  const masterPath = resolve("ppt/presentation.xml", masterRel.target);
  const masterPhs = placeholders(await zip.file(masterPath)!.async("string"));
  const layouts: Layout[] = [];
  for (const r of rels(await zip.file(relsPath(masterPath))!.async("string")).filter((x) => x.type.endsWith("/slideLayout"))) {
    const path = resolve(masterPath, r.target);
    const xml = await zip.file(path)!.async("string");
    const phs = placeholders(xml).map((p) => ({ ...p, box: p.box ?? masterPhs.find((m) => m.type === p.type || (p.type === "ctrTitle" && m.type === "title"))?.box ?? null }));
    layouts.push({ path, name: /<p:cSld name="([^"]*)"/.exec(xml)?.[1] ?? "", type: attr(/<p:sldLayout\b[^>]*>/.exec(xml)?.[0] ?? "", "type"), phs });
  }
  return layouts;
}

/** Can the template take slides as text? It needs a layout with a title and a content area; without one
 *  every slide has to be exported as a picture (fillTemplate would otherwise leave text slides empty). */
export async function templateHoldsText(template: Uint8Array): Promise<boolean> {
  const zip = await JSZip.loadAsync(template);
  const presRels = await zip.file("ppt/_rels/presentation.xml.rels")?.async("string");
  return !!presRels && !!pickLayouts(await readLayouts(zip, presRels)).one;
}

/** The template with its own slides removed and `slides` added, as a .pptx. */
export async function fillTemplate(template: Uint8Array, slides: FilledSlide[], notesKit?: Uint8Array, foot: DeckFooter = {}): Promise<Uint8Array> {
  const zip = await JSZip.loadAsync(template);
  let ct = await zip.file("[Content_Types].xml")!.async("string");
  ct = ct.replace("presentationml.template.main+xml", "presentationml.presentation.main+xml");
  let pres = await zip.file("ppt/presentation.xml")!.async("string");
  let presRels = await zip.file("ppt/_rels/presentation.xml.rels")!.async("string");
  const sz = /<p:sldSz cx="(\d+)" cy="(\d+)"/.exec(pres);
  const size = { cx: sz ? +sz[1] : 12192000, cy: sz ? +sz[2] : 6858000 };

  // The template's own slides go (with their notes).
  for (const r of rels(presRels).filter((x) => x.type.endsWith("/slide"))) {
    const part = resolve("ppt/presentation.xml", r.target);
    const sr = await zip.file(relsPath(part))?.async("string");
    for (const n of sr ? rels(sr).filter((x) => x.type.endsWith("/notesSlide")) : []) {
      const np = resolve(part, n.target);
      zip.remove(np); zip.remove(relsPath(np));
      ct = ct.replace(new RegExp(`<Override PartName="/${np}"[^>]*/>`), "");
    }
    zip.remove(part); zip.remove(relsPath(part));
    ct = ct.replace(new RegExp(`<Override PartName="/${part}"[^>]*/>`), "");
    presRels = presRels.replace(r.xml, "");
  }
  pres = pres.replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>|<p:sldIdLst\/>/, "");
  // Sections and custom shows list the template's slides by id: with those slides gone they would point at nothing.
  pres = pres.replace(/<p:custShowLst>[\s\S]*?<\/p:custShowLst>/, "").replace(/<p:ext uri="\{521415D9-36F7-43E2-AB2F-B90AF26B5E84\}">[\s\S]*?<\/p:ext>/, "");

  const L = pickLayouts(await readLayouts(zip, presRels));
  zip.file("[Content_Types].xml", ct);
  zip.file("ppt/presentation.xml", pres);
  zip.file("ppt/_rels/presentation.xml.rels", presRels);
  const notesMaster = slides.some((s) => s.plan.notes) ? await ensureNotesMaster(zip, notesKit ? await JSZip.loadAsync(notesKit) : null) : null;
  pres = await zip.file("ppt/presentation.xml")!.async("string");
  presRels = await zip.file("ppt/_rels/presentation.xml.rels")!.async("string");
  ct = await zip.file("[Content_Types].xml")!.async("string");
  if (!/Default Extension="png"/i.test(ct)) ct = ct.replace("<Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\">", '$&<Default Extension="png" ContentType="image/png"/>');

  const ids: string[] = [];
  let media = 1;
  while (zip.file(`ppt/media/sdx${media}.png`)) media++;
  slides.forEach((s, i) => {
    const n = i + 1;
    const { layout, w } = buildSlide(s, L, size, foot);
    const part = `ppt/slides/slide${n}.xml`;
    const r: string[] = [`<Relationship Id="rId1" Type="${REL}/slideLayout" Target="../slideLayouts/${layout.path.split("/").pop()}"/>`];
    for (const m of w.media) {
      zip.file(`ppt/media/sdx${media}.png`, m.png);
      r.push(`<Relationship Id="${m.rid}" Type="${REL}/image" Target="../media/sdx${media++}.png"/>`);
    }
    if (s.plan.notes && notesMaster) {
      const np = `ppt/notesSlides/notesSlide${n}.xml`;
      zip.file(np, notesXml(s.plan.notes));
      zip.file(relsPath(np), `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/notesMaster" Target="../notesMasters/${notesMaster.split("/").pop()}"/><Relationship Id="rId2" Type="${REL}/slide" Target="../slides/slide${n}.xml"/></Relationships>`);
      r.push(`<Relationship Id="rId2" Type="${REL}/notesSlide" Target="../notesSlides/notesSlide${n}.xml"/>`);
      ct = ct.replace("</Types>", `<Override PartName="/${np}" ContentType="${CT_NOTES}"/></Types>`);
    }
    zip.file(part, w.xml());
    zip.file(relsPath(part), `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${r.join("")}</Relationships>`);
    ct = ct.replace("</Types>", `<Override PartName="/${part}" ContentType="${CT_SLIDE}"/></Types>`);
    const rid = `rIdS${n}`;
    presRels = presRels.replace("</Relationships>", `<Relationship Id="${rid}" Type="${REL}/slide" Target="slides/slide${n}.xml"/></Relationships>`);
    ids.push(`<p:sldId id="${255 + n}" r:id="${rid}"/>`);
  });
  // sldIdLst sits right after the master lists (and the notes master list), before sldSz.
  pres = pres.replace(/(<p:sldSz\b)/, `<p:sldIdLst>${ids.join("")}</p:sldIdLst>$1`);
  zip.file("ppt/presentation.xml", pres);
  zip.file("ppt/_rels/presentation.xml.rels", presRels);
  zip.file("[Content_Types].xml", ct);
  return zip.generateAsync({ type: "uint8array", compression: "DEFLATE" });
}
