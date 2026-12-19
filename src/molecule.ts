// Slide Deck HTML: molecular structures (![[4TZ4.pdb]]) — snapshot for the preview, PDF and PNG,
// live 3Dmol.js viewer in the HTML export. The 3Dmol.js build ships next to main.js as
// `3Dmol-min.js` (read once at load: it is 0.6 MB and only needed when a deck embeds a molecule).

let library: string | null = null;

/** Set once by the plugin at load, from `<plugin dir>/3Dmol-min.js`; null if the file is missing. */
export function setMoleculeLibrary(text: string | null): void { library = text; }
export function moleculeLibrary(): string | null { return library; }

/** Shared by the snapshot frame and the exported page, so both draw the same picture.
 *  `v` is a 3Dmol viewer with one model loaded. */
export const MOLECULE_STYLE_JS = `function sdxMolStyle(v,s){var p;
 if(s==='stick')v.setStyle({},{stick:{radius:.15,colorscheme:'Jmol'}});
 else if(s==='sphere')v.setStyle({},{sphere:{colorscheme:'Jmol'}});
 else if(s==='line')v.setStyle({},{line:{colorscheme:'Jmol'}});
 else if(s==='surface'){v.setStyle({},{cartoon:{color:'spectrum',opacity:.9}});var p=v.addSurface($3Dmol.SurfaceType.VDW,{opacity:.85,color:'white'});}
 else{v.setStyle({},{cartoon:{color:'spectrum'}});v.setStyle({hetflag:true},{stick:{colorscheme:'greenCarbon'}});}
 v.zoomTo();v.zoom(1.3);v.render();return p;}`;

/** Escape text placed inside a <script> element. */
export function scriptSafe(text: string): string { return text.replace(/<\/(script)/gi, "<\\/$1"); }

const cache = new Map<string, Promise<string | null>>();

/** PNG data URL of the molecule as the export will first show it (same style, same start
 *  orientation, transparent background), rendered in a hidden sandboxed frame (scripts only, no
 *  access to Obsidian). Cached per file version and style: the preview re-renders on every edit. */
export function moleculeSnapshot(doc: Document, key: string, text: string, format: string, style: string, width = 1200, height = 900, timeoutMs = 15000): Promise<string | null> {
  const lib = library;
  if (!lib) return Promise.resolve(null);
  const cacheKey = `${key}|${style}|${width}x${height}`;
  const hit = cache.get(cacheKey);
  if (hit) return hit;
  const job = new Promise<string | null>((resolve) => {
    const win = doc.defaultView;
    if (!win) { resolve(null); return; }
    const frame = doc.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.setAttribute("aria-hidden", "true");
    frame.classList.add("sd-iso-frame", "sd-iso-frame-offscreen");
    frame.style.setProperty("width", `${width}px`);
    frame.style.setProperty("height", `${height}px`);
    const token = Math.random().toString(36).slice(2);
    const finish = (png: string | null) => { win.clearTimeout(timer); win.removeEventListener("message", onMsg); frame.remove(); resolve(png); };
    const onMsg = (e: MessageEvent) => {
      const d = e.data as { sdxMol?: string; png?: string | null; ready?: boolean } | null;
      if (!d || d.sdxMol !== token || e.source !== frame.contentWindow) return;
      if (d.ready) { frame.contentWindow?.postMessage({ sdxMol: token, text, format, style }, "*"); return; }
      finish(typeof d.png === "string" && d.png.startsWith("data:image/png") ? d.png : null);
    };
    const timer = win.setTimeout(() => finish(null), timeoutMs);
    win.addEventListener("message", onMsg);
    frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0}#v{position:relative;width:${width}px;height:${height}px}</style></head><body><div id="v"></div>` +
      `<script>${scriptSafe(lib)}</script><script>${MOLECULE_STYLE_JS}
addEventListener('message',function(e){var d=e.data;if(!d||d.sdxMol!==${JSON.stringify(token)})return;
var sent=false,v=null;function snap(){if(sent)return;sent=true;var png=null;try{if(v){v.render();png=v.pngURI();}}catch(err){}parent.postMessage({sdxMol:${JSON.stringify(token)},png:png},'*');}
try{v=$3Dmol.createViewer(document.getElementById('v'),{backgroundColor:'white',backgroundAlpha:0,antialias:true,preserveDrawingBuffer:true});
v.addModel(d.text,d.format);
// A surface is computed asynchronously: wait for it (bounded), or the picture shows the bare cartoon.
Promise.resolve(sdxMolStyle(v,d.style)).then(snap,snap);setTimeout(snap,${Math.max(1000, timeoutMs - 1500)});}catch(err){snap();}});
parent.postMessage({sdxMol:${JSON.stringify(token)},ready:true},'*');</script></body></html>`;
    doc.body.appendChild(frame);
  });
  cache.set(cacheKey, job);
  void job.then((png) => { if (png === null) cache.delete(cacheKey); });
  return job;
}

/** Stand-in when no snapshot could be made (library missing, unreadable file): a framed label. */
export function moleculePlaceholder(label: string, subtitle = "structure 3D (export HTML)"): string {
  const esc = label.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect x="4" y="4" width="792" height="592" rx="24" fill="#F4F3F2" stroke="#9A9593" stroke-width="4" stroke-dasharray="16 12"/><text x="400" y="310" font-family="Helvetica, Arial, sans-serif" font-size="44" text-anchor="middle" fill="#4E4B49">${esc}</text><text x="400" y="370" font-family="Helvetica, Arial, sans-serif" font-size="26" text-anchor="middle" fill="#7A7573">${subtitle}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
