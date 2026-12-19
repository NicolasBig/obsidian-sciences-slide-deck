// Builds the PowerPoint versions of the two Université Paris Cité themes (upc, upc-bandeau), used by the PPTX
// export to write editable slides. Logos come from the theme CSS (base64 PNG data URIs, told apart by size).
// Usage: node tools/make-upc-pptx.cjs <themes folder>   → writes upc.pptx and upc-bandeau.pptx next to the CSS.
const fs = require("node:fs");
const path = require("node:path");
const PptxGenJS = require("pptxgenjs");
const JSZip = require("jszip");

const dir = process.argv[2];
if (!dir) { console.error("usage: node tools/make-upc-pptx.cjs <themes folder>"); process.exit(1); }

const BDX = "921831", INK = "1A1A1A", GREY = "595959", PINK = "F0D4DB", LINE = "E8E8E8";
const EMU = 914400, W = 13.333, H = 7.5;
const e = (inch) => Math.round(inch * EMU);
const NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

/** The PNG logos of a theme CSS: { size "WxH" → [{ png, selector }] }. */
function logos(cssPath) {
  const css = fs.readFileSync(cssPath, "utf8");
  const out = [];
  for (const m of css.matchAll(/([^{}]*)\{[^{}]*?url\(["']?data:image\/png;base64,([A-Za-z0-9+/=]+)/g)) {
    const png = Buffer.from(m[2], "base64");
    out.push({ png, w: png.readUInt32BE(16), h: png.readUInt32BE(20), sel: m[1] });
  }
  return out;
}

const xfrm = (x, y, w, h) => `<a:xfrm><a:off x="${e(x)}" y="${e(y)}"/><a:ext cx="${e(w)}" cy="${e(h)}"/></a:xfrm>`;
const fill = (c) => `<a:solidFill><a:srgbClr val="${c}"/></a:solidFill>`;
let shapeId = 10;
const rect = (x, y, w, h, color) => `<p:sp><p:nvSpPr><p:cNvPr id="${shapeId++}" name="Décor ${shapeId}"/><p:cNvSpPr/><p:nvPr userDrawn="1"/></p:nvSpPr><p:spPr>${xfrm(x, y, w, h)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom>${fill(color)}<a:ln><a:noFill/></a:ln></p:spPr></p:sp>`;
const pic = (rid, x, y, w, h) => `<p:pic><p:nvPicPr><p:cNvPr id="${shapeId++}" name="Logo ${shapeId}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr userDrawn="1"/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${xfrm(x, y, w, h)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`;

/** A placeholder: `ph` the <p:ph> element, `prompt` its sample text, `st` the level-1 text style. */
function ph(name, phXml, box, prompt, st = {}) {
  const r = `<a:defRPr${st.sz ? ` sz="${st.sz}"` : ""}${st.b !== undefined ? ` b="${st.b ? 1 : 0}"` : ""}${st.i ? ' i="1"' : ""}${st.caps ? ' cap="all" spc="120"' : ""}>${st.color ? fill(st.color) : ""}</a:defRPr>`;
  const ppr = `<a:lvl1pPr${st.noBullet ? ' marL="0" indent="0"' : ""}${st.algn ? ` algn="${st.algn}"` : ""}>${st.noBullet ? "<a:buNone/>" : ""}${r}</a:lvl1pPr>`;
  const ins = st.inset !== undefined ? ` lIns="${e(st.inset)}" rIns="${e(st.inset)}"` : "";
  const text = prompt.startsWith("<a:fld") ? `<a:p>${prompt}</a:p>` : `<a:p><a:r><a:rPr lang="fr-FR"/><a:t>${prompt}</a:t></a:r></a:p>`;
  return `<p:sp><p:nvSpPr><p:cNvPr id="${shapeId++}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr>${phXml}</p:nvPr></p:nvSpPr><p:spPr>${xfrm(...box)}${st.fill ? fill(st.fill) : ""}</p:spPr><p:txBody><a:bodyPr${ins}${st.anchor ? ` anchor="${st.anchor}"` : ""}><a:normAutofit/></a:bodyPr><a:lstStyle>${ppr}</a:lstStyle>${text}</p:txBody></p:sp>`;
}
const SLDNUM = '<a:fld id="{B6F15528-21DE-4FAA-801E-634DDDAF4B2B}" type="slidenum"><a:rPr lang="fr-FR"/><a:t>‹N°›</a:t></a:fld>';
/** Footer text and slide number; `room` leaves space on the right for the bandeau's monogram. */
const footer = (white, room = 0) => [
  ph("Pied de page", '<p:ph type="ftr" sz="quarter" idx="11"/>', [0.6, 6.98, 7, 0.32], "Pied de page", { sz: 900, color: white ? PINK : GREY }),
  ph("Numéro", '<p:ph type="sldNum" sz="quarter" idx="12"/>', [11.2 - room, 6.98, 1.5, 0.32], SLDNUM, { sz: 900, color: white ? PINK : GREY, algn: "r" }),
];
const GRP = '<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';
const bg = (c) => `<p:bg><p:bgPr>${fill(c)}<a:effectLst/></p:bgPr></p:bg>`;
const layoutXml = (name, type, background, shapes) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:sldLayout ${NS} type="${type}" preserve="1"><p:cSld name="${name}">${background ? bg(background) : ""}<p:spTree>${GRP}${shapes.join("")}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`;

function masterXml(bandeau, layoutCount) {
  const tri = (c, sz) => `<a:buClr><a:srgbClr val="${c}"/></a:buClr><a:buSzPct val="${sz}"/><a:buFont typeface="Arial"/><a:buChar char="▸"/>`;
  const lvl = (n, marL, sz, bu) => `<a:lvl${n}pPr marL="${e(marL)}" indent="${-e(0.25)}"><a:spcBef><a:spcPts val="600"/></a:spcBef>${bu}<a:defRPr sz="${sz}">${fill(n === 1 ? INK : GREY)}<a:latin typeface="Arial"/><a:cs typeface="Arial"/></a:defRPr></a:lvl${n}pPr>`;
  const body = lvl(1, 0.3, 2000, tri(bandeau ? BDX : INK, 90)) + lvl(2, 0.65, 1700, tri(GREY, 80)) + lvl(3, 1.0, 1500, tri(GREY, 80));
  const ids = Array.from({ length: layoutCount }, (_, i) => `<p:sldLayoutId id="${2147483649 + i}" r:id="rId${i + 1}"/>`).join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:sldMaster ${NS}><p:cSld>${bg("FFFFFF")}<p:spTree>${GRP}` +
    ph("Titre", '<p:ph type="title"/>', [0.6, 0.95, 12.1, 0.8], "Titre", {}) +
    ph("Texte", '<p:ph type="body" idx="1"/>', [0.6, 2.3, 12.1, 4.5], "Texte", {}) +
    footer(false).join("") +
    `</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst>${ids}</p:sldLayoutIdLst>` +
    `<p:txStyles><p:titleStyle><a:lvl1pPr algn="l"><a:lnSpc><a:spcPct val="95000"/></a:lnSpc><a:buNone/><a:defRPr sz="2800" b="1">${fill(bandeau ? "FFFFFF" : INK)}<a:latin typeface="Arial"/><a:cs typeface="Arial"/></a:defRPr></a:lvl1pPr></p:titleStyle>` +
    `<p:bodyStyle>${body}</p:bodyStyle><p:otherStyle><a:lvl1pPr><a:defRPr sz="1800"><a:latin typeface="Arial"/></a:defRPr></a:lvl1pPr></p:otherStyle></p:txStyles></p:sldMaster>`;
}

async function build(theme) {
  const bandeau = theme === "upc-bandeau";
  const L = logos(path.join(dir, `${theme}.css`));
  const find = (w, h, pred = () => true) => L.find((l) => l.w === w && l.h === h && pred(l.sel));
  const logoWhite = find(440, 129), watermark = find(480, 469);
  const monoBlack = find(120, 117, (s) => !/h1/.test(s)), monoWhite = find(120, 117, (s) => /h1/.test(s)) ?? monoBlack;
  if (!logoWhite || !watermark || !monoBlack) throw new Error(`${theme}: logos not found in the CSS`);
  const media = [logoWhite, watermark, monoBlack, monoWhite];

  // Each layout: [name, type, background, shapes(rid of media i = rId{10+i})]
  const img = (i) => `rId${10 + i}`;
  const content = (two) => {
    const deco = bandeau
      ? [rect(0, 0.5, 12.75, 0.8, BDX), pic(img(3), 0.62, 0.66, 0.5, 0.49), pic(img(2), 12.55, 6.96, 0.36, 0.35)]
      : [pic(img(2), 12.3, 0.28, 0.42, 0.41), rect(0.6, 0.8, 12.13, 0.012, LINE)];
    const title = bandeau
      ? ph("Titre", '<p:ph type="title"/>', [1.25, 0.5, 11.4, 0.8], "Titre de la diapositive", { anchor: "ctr", sz: 2600 })
      : ph("Titre", '<p:ph type="title"/>', [0.6, 0.95, 12.1, 0.75], "Titre de la diapositive", { anchor: "t" });
    const strip = ph("Sous-titre", '<p:ph type="body" sz="quarter" idx="13"/>', [0.6, bandeau ? 1.42 : 1.7, 12.1, 0.45], "Sous-titre", { sz: 1500, color: GREY, i: bandeau, noBullet: true, b: false });
    const top = bandeau ? 2.0 : 2.25, hh = 6.85 - top;
    const boxes = two ? [[0.6, top, 5.9, hh], [6.83, top, 5.9, hh]] : [[0.6, top, 12.13, hh]];
    const bodies = boxes.map((b, n) => ph(`Contenu ${n + 1}`, `<p:ph idx="${two ? 14 + n : 1}"/>`, b, "Texte"));
    return [...deco, title, strip, ...bodies, ...footer(false, bandeau ? 0.4 : 0)];
  };
  const titleSlide = bandeau
    ? ["Diapositive de titre", "title", "FFFFFF", [rect(8.2, 0, W - 8.2, H, BDX), pic(img(0), 10.85, 0.4, 2.0, 0.59),
        ph("Titre", '<p:ph type="ctrTitle"/>', [0.6, 1.2, 7.2, 2.2], "Titre de la présentation", { anchor: "b", sz: 3400, color: INK }),
        ph("Sous-titre", '<p:ph type="subTitle" idx="1"/>', [0, 3.6, 7.4, 1.3], "Équipe — orateur", { sz: 1500, color: "FFFFFF", i: true, b: true, noBullet: true, fill: BDX, inset: 0.6, anchor: "ctr" }),
        ...footer(false)]]
    : ["Diapositive de titre", "title", BDX, [pic(img(0), 0.6, 0.55, 2.0, 0.59),
        ph("Titre", '<p:ph type="ctrTitle"/>', [0.6, 1.6, 9.5, 2.0], "Titre de la présentation", { anchor: "b", sz: 3400, color: "FFFFFF" }),
        ph("Sous-titre", '<p:ph type="subTitle" idx="1"/>', [0.6, 3.7, 9.5, 1.6], "Équipe — orateur", { sz: 1500, color: PINK, noBullet: true, b: false }),
        ...footer(true)]];
  const section = ["Titre de section", "secHead", BDX, [pic(img(1), 7.6, 0.9, 5.6, 5.47), pic(img(0), 0.6, 0.55, 2.0, 0.59),
    ph("Titre", '<p:ph type="title"/>', [0.6, 1.9, 8.5, 2.2], "Titre de partie", { anchor: "b", sz: 4000, color: "FFFFFF" }),
    ph("Texte", '<p:ph type="body" idx="1"/>', [0.6, 4.2, 8.5, 1.2], "Présentation de la partie", { sz: 1600, color: "FFFFFF", noBullet: true }),
    ...footer(true)]];
  const layouts = [
    titleSlide,
    ["Titre et contenu", "obj", null, content(false)],
    ["Deux contenus", "twoObj", null, content(true)],
    section,
    ["Vide", "blank", null, footer(false)],
  ];

  // A valid package to start from (theme, presProps, one slide), then our own master and layouts.
  const pres = new PptxGenJS();
  pres.layout = "LAYOUT_WIDE";
  pres.title = theme;
  pres.addSlide().addText("Modèle PowerPoint du thème « " + theme + " » pour l'export de Sciences slide deck.", { x: 0.6, y: 3, w: 12, h: 1 });
  const zip = await JSZip.loadAsync(await pres.write({ outputType: "nodebuffer" }));
  for (const f of Object.keys(zip.files)) if (/^ppt\/slideLayouts\/.+\.(xml|rels)$/.test(f)) zip.remove(f);
  let ct = await zip.file("[Content_Types].xml").async("string");
  ct = ct.replace(/<Override PartName="\/ppt\/slideLayouts\/[^>]*\/>/g, "");
  if (!/Extension="png"/.test(ct)) ct = ct.replace(/(<Types[^>]*>)/, '$1<Default Extension="png" ContentType="image/png"/>');
  media.forEach((m, i) => zip.file(`ppt/media/upc${i + 1}.png`, m.png));
  const mediaRels = media.map((_, i) => `<Relationship Id="${img(i)}" Type="${REL}/image" Target="../media/upc${i + 1}.png"/>`).join("");
  layouts.forEach(([name, type, background, shapes], i) => {
    const p = `ppt/slideLayouts/slideLayout${i + 1}.xml`;
    zip.file(p, layoutXml(name, type, background, shapes));
    zip.file(`ppt/slideLayouts/_rels/slideLayout${i + 1}.xml.rels`, `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdM" Type="${REL}/slideMaster" Target="../slideMasters/slideMaster1.xml"/>${mediaRels}</Relationships>`);
    ct = ct.replace("</Types>", `<Override PartName="/${p}" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/></Types>`);
  });
  zip.file("[Content_Types].xml", ct);
  zip.file("ppt/slideMasters/slideMaster1.xml", masterXml(bandeau, layouts.length));
  const themeRel = (await zip.file("ppt/slideMasters/_rels/slideMaster1.xml.rels").async("string")).match(/Target="(\.\.\/theme\/[^"]+)"/)[1];
  zip.file("ppt/slideMasters/_rels/slideMaster1.xml.rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${layouts.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/slideLayout" Target="../slideLayouts/slideLayout${i + 1}.xml"/>`).join("")}<Relationship Id="rIdT" Type="${REL}/theme" Target="${themeRel}"/></Relationships>`);
  // The sample slide uses the content layout; the theme gets the UPC colours and Arial.
  for (const f of Object.keys(zip.files).filter((f) => /^ppt\/slides\/_rels\/.+\.rels$/.test(f))) {
    zip.file(f, (await zip.file(f).async("string")).replace(/slideLayout\d+\.xml/, "slideLayout2.xml"));
  }
  const tp = "ppt/theme/" + themeRel.split("/").pop();
  let th = await zip.file(tp).async("string");
  th = th.replace(/(<a:accent1>)[\s\S]*?(<\/a:accent1>)/, `$1<a:srgbClr val="${BDX}"/>$2`)
    .replace(/(<a:accent2>)[\s\S]*?(<\/a:accent2>)/, `$1<a:srgbClr val="${PINK}"/>$2`)
    .replace(/(<a:dk2>)[\s\S]*?(<\/a:dk2>)/, `$1<a:srgbClr val="${BDX}"/>$2`)
    .replace(/<a:latin typeface="[^"]*"/g, '<a:latin typeface="Arial"');
  zip.file(tp, th);
  const out = path.join(dir, `${theme}.pptx`);
  fs.writeFileSync(out, await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
  console.log("written", out);
}

(async () => { for (const t of ["upc", "upc-bandeau"]) await build(t); })().catch((err) => { console.error(err); process.exit(1); });
