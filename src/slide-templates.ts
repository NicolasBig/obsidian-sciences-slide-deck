// Slide Deck HTML: ready-made slides for the "+" gallery of the preview (no obsidian import: pure, tested).

export type TemplateLang = "fr" | "en";

export interface SlideTemplate {
  id: string;
  name: Record<TemplateLang, string>;
  md: Record<TemplateLang, string>;
  /** Only for the themes that define this layout (e.g. `chapter` in upc). */
  themes?: string[];
}

/** Image placeholder used by the templates; the gallery draws it as a grey box. */
export const TEMPLATE_IMAGE = "image.png";

const IMG = `![[${TEMPLATE_IMAGE}]]`;

export const SLIDE_TEMPLATES: SlideTemplate[] = [
  {
    id: "title",
    name: { fr: "Titre", en: "Title" },
    md: {
      fr: `<!-- layout: title -->\n## Séminaire\n\n# Titre de la présentation\n\nÉquipe « Nom »\n\nPrénom NOM, fonction\n\n${IMG}`,
      en: `<!-- layout: title -->\n## Seminar\n\n# Title of the talk\n\nTeam « Name »\n\nFirst name LAST NAME, position\n\n${IMG}`,
    },
  },
  {
    id: "section",
    name: { fr: "Section", en: "Section" },
    md: {
      fr: `<!-- layout: section -->\n## Partie 1\n\n# Titre de la partie\n\n## Ce que la partie montre`,
      en: `<!-- layout: section -->\n## Part 1\n\n# Title of the part\n\n## What this part shows`,
    },
  },
  {
    id: "chapter",
    themes: ["upc"],
    name: { fr: "Chapitre", en: "Chapter" },
    md: {
      fr: `<!-- layout: chapter -->\n## Partie 1\n\n# Titre de la partie\n\n<!-- column -->\n\n### Intertitre\n\n- Premier point\n- Deuxième point`,
      en: `<!-- layout: chapter -->\n## Part 1\n\n# Title of the part\n\n<!-- column -->\n\n### Heading\n\n- First point\n- Second point`,
    },
  },
  {
    id: "default",
    name: { fr: "Titre et contenu", en: "Title and content" },
    md: {
      fr: `## Sur-titre\n\n# Titre de la diapo\n\n## Sous-titre\n\n- Premier point\n- Deuxième point\n  - Sous-point\n- Troisième point`,
      en: `## Eyebrow\n\n# Title of the slide\n\n## Subtitle\n\n- First point\n- Second point\n  - Sub-point\n- Third point`,
    },
  },
  {
    id: "labels",
    themes: ["upc"],
    name: { fr: "Points avec étiquettes", en: "Points with labels" },
    md: {
      fr: `<!-- layout: default labels -->\n# Titre de la diapo\n\n- **Objectif** Votre texte\n- **Modèle** Votre texte\n- **Mesure** Votre texte`,
      en: `<!-- layout: default labels -->\n# Title of the slide\n\n- **Aim** Your text\n- **Model** Your text\n- **Readout** Your text`,
    },
  },
  {
    id: "two-column",
    name: { fr: "Deux colonnes", en: "Two columns" },
    md: {
      fr: `<!-- layout: two-column -->\n# Titre de la diapo\n\n### Gauche\n\n- Votre texte ici\n\n<!-- column -->\n\n### Droite\n\n- Votre texte ici`,
      en: `<!-- layout: two-column -->\n# Title of the slide\n\n### Left\n\n- Your text here\n\n<!-- column -->\n\n### Right\n\n- Your text here`,
    },
  },
  {
    id: "columns-3",
    name: { fr: "Trois colonnes", en: "Three columns" },
    md: {
      fr: `<!-- layout: columns-3 -->\n# Titre de la diapo\n\n### Un\n\n- Votre texte\n\n<!-- column -->\n\n### Deux\n\n- Votre texte\n\n<!-- column -->\n\n### Trois\n\n- Votre texte`,
      en: `<!-- layout: columns-3 -->\n# Title of the slide\n\n### One\n\n- Your text\n\n<!-- column -->\n\n### Two\n\n- Your text\n\n<!-- column -->\n\n### Three\n\n- Your text`,
    },
  },
  {
    id: "zones-col-2q",
    name: { fr: "Colonne + deux cadrans", en: "Column + two quadrants" },
    md: {
      fr: `# Titre de la diapo\n\n<!-- colonne -->\n\n- Votre texte ici, sur toute la hauteur\n\n<!-- quadrant -->\n\n${IMG}\n\n<!-- quadrant -->\n\n${IMG}`,
      en: `# Title of the slide\n\n<!-- column -->\n\n- Your text here, full height\n\n<!-- cell -->\n\n${IMG}\n\n<!-- cell -->\n\n${IMG}`,
    },
  },
  {
    id: "zones-4q",
    name: { fr: "Quatre cadrans", en: "Four quadrants" },
    md: {
      fr: `# Titre de la diapo\n\n<!-- quadrant -->\n\n### Un\nVotre texte\n\n<!-- quadrant -->\n\n### Deux\nVotre texte\n\n<!-- quadrant -->\n\n### Trois\nVotre texte\n\n<!-- quadrant -->\n\n### Quatre\nVotre texte`,
      en: `# Title of the slide\n\n<!-- cell -->\n\n### One\nYour text\n\n<!-- cell -->\n\n### Two\nYour text\n\n<!-- cell -->\n\n### Three\nYour text\n\n<!-- cell -->\n\n### Four\nYour text`,
    },
  },
  {
    id: "quad",
    name: { fr: "Quatre zones (quad)", en: "Four zones (quad)" },
    md: {
      fr: `<!-- layout: quad -->\n# Titre de la diapo\n\n- Votre texte\n\n<!-- column -->\n\n${IMG}\n\n<!-- column -->\n\n${IMG}\n\n<!-- column -->\n\n- Votre texte`,
      en: `<!-- layout: quad -->\n# Title of the slide\n\n- Your text\n\n<!-- column -->\n\n${IMG}\n\n<!-- column -->\n\n${IMG}\n\n<!-- column -->\n\n- Your text`,
    },
  },
  {
    id: "quad-fill",
    name: { fr: "Quatre images bord à bord", en: "Four images edge to edge" },
    md: {
      fr: `<!-- layout: quad fill -->\n${IMG}\n\n<!-- column -->\n\n${IMG}\n\n<!-- column -->\n\n${IMG}\n\n<!-- column -->\n\n${IMG}`,
      en: `<!-- layout: quad fill -->\n${IMG}\n\n<!-- column -->\n\n${IMG}\n\n<!-- column -->\n\n${IMG}\n\n<!-- column -->\n\n${IMG}`,
    },
  },
  {
    id: "image-right",
    name: { fr: "Image à droite", en: "Image on the right" },
    md: {
      fr: `<!-- layout: image-right -->\n# Titre de la diapo\n\n- Votre texte ici\n- Glissez votre image à la place de image.png\n\n${IMG}\n\n> [!caption]\n> Légende de la figure.`,
      en: `<!-- layout: image-right -->\n# Title of the slide\n\n- Your text here\n- Drop your image in place of image.png\n\n${IMG}\n\n> [!caption]\n> Figure caption.`,
    },
  },
  {
    id: "image-left",
    name: { fr: "Image à gauche", en: "Image on the left" },
    md: {
      fr: `<!-- layout: image-left -->\n# Titre de la diapo\n\n- Votre texte ici\n\n${IMG}`,
      en: `<!-- layout: image-left -->\n# Title of the slide\n\n- Your text here\n\n${IMG}`,
    },
  },
  {
    id: "image-right-cover",
    name: { fr: "Grande image à droite", en: "Big image on the right" },
    md: {
      fr: `<!-- layout: image-right cover -->\n# Titre de la diapo\n\n- L'image remplit la moitié droite, bord à bord\n\n${IMG}`,
      en: `<!-- layout: image-right cover -->\n# Title of the slide\n\n- The image fills the right half, edge to edge\n\n${IMG}`,
    },
  },
  {
    id: "image-left-cover",
    name: { fr: "Grande image à gauche", en: "Big image on the left" },
    md: {
      fr: `<!-- layout: image-left cover -->\n# Titre de la diapo\n\n- L'image remplit la moitié gauche, bord à bord\n\n${IMG}`,
      en: `<!-- layout: image-left cover -->\n# Title of the slide\n\n- The image fills the left half, edge to edge\n\n${IMG}`,
    },
  },
  {
    id: "image-focus",
    name: { fr: "Image centrée", en: "Centred image" },
    md: {
      fr: `<!-- layout: image-focus -->\n# Titre de la diapo\n\n${IMG}\n\n> [!caption]\n> Figure 1 — Légende de la figure.`,
      en: `<!-- layout: image-focus -->\n# Title of the slide\n\n${IMG}\n\n> [!caption]\n> Figure 1 — Figure caption.`,
    },
  },
  {
    id: "cover-image",
    name: { fr: "Image plein cadre", en: "Full-bleed image" },
    md: {
      fr: `<!-- layout: cover-image -->\n# Titre sur l'image\n\n## Sous-titre\n\n${IMG}`,
      en: `<!-- layout: cover-image -->\n# Title over the image\n\n## Subtitle\n\n${IMG}`,
    },
  },
  {
    id: "stat",
    name: { fr: "Chiffre clé", en: "Key number" },
    md: {
      fr: `<!-- layout: stat -->\n# 60 %\n\n## Ce que mesure le chiffre`,
      en: `<!-- layout: stat -->\n# 60 %\n\n## What the number measures`,
    },
  },
  {
    id: "quote",
    name: { fr: "Citation", en: "Quote" },
    md: {
      fr: `<!-- layout: quote -->\n> Le hasard et la nécessité gouvernent le vivant.\n\n*— Jacques Monod*`,
      en: `<!-- layout: quote -->\n> Chance and necessity govern living things.\n\n*— Jacques Monod*`,
    },
  },
  {
    id: "agenda",
    name: { fr: "Sommaire", en: "Agenda" },
    md: {
      fr: `<!-- layout: agenda -->\n## Sommaire\n\n# Plan\n\n1. Première partie \`10 min\`\n2. Deuxième partie \`10 min\`\n3. Conclusion \`5 min\``,
      en: `<!-- layout: agenda -->\n## Agenda\n\n# Outline\n\n1. First part \`10 min\`\n2. Second part \`10 min\`\n3. Conclusion \`5 min\``,
    },
  },
  {
    id: "threads",
    name: { fr: "Messages clés", en: "Take-home messages" },
    md: {
      fr: `<!-- layout: threads -->\n## À retenir\n\n# Messages clés\n\n1. **Premier** Une phrase.\n2. **Deuxième** Une phrase.\n3. **Troisième** Une phrase.\n4. **Quatrième** Une phrase.`,
      en: `<!-- layout: threads -->\n## Take-home\n\n# Key messages\n\n1. **First** One sentence.\n2. **Second** One sentence.\n3. **Third** One sentence.\n4. **Fourth** One sentence.`,
    },
  },
  {
    id: "closing",
    name: { fr: "Fin", en: "Closing" },
    md: {
      fr: `<!-- layout: closing -->\n## Questions\n\n# Merci !\n\n- **Email** prenom.nom@exemple.fr\n- **Équipe** Nom de l'équipe\n\n${IMG}`,
      en: `<!-- layout: closing -->\n## Questions\n\n# Thank you!\n\n- **Email** first.last@example.org\n- **Team** Team name\n\n${IMG}`,
    },
  },
  {
    id: "closing-cols",
    name: { fr: "Fin en colonnes", en: "Closing in columns" },
    md: {
      fr: `<!-- layout: closing-cols -->\n# Personnes impliquées\n\n## Merci\n\n<!-- column -->\n\n### Équipe\n\n${IMG}\n\n- Personne 1\n- Personne 2\n\n<!-- column -->\n\n### Partenaires\n\n- Plateforme\n\n### Financements\n\n- Financeur`,
      en: `<!-- layout: closing-cols -->\n# People involved\n\n## Thank you\n\n<!-- column -->\n\n### Team\n\n${IMG}\n\n- Person 1\n- Person 2\n\n<!-- column -->\n\n### Partners\n\n- Facility\n\n### Funding\n\n- Funder`,
    },
  },
  {
    id: "closing-mirror",
    name: { fr: "Fin en miroir", en: "Closing mirror" },
    md: {
      fr: `<!-- layout: closing-mirror -->\n## Personnes impliquées\n\n# Merci !\n\n![[${TEMPLATE_IMAGE}|376]]\n\n+ Personne 1\n+ Personne 2\n\n<!-- column -->\n\n### Équipe 1\n\n- Personne 1\n- Personne 2\n\n<!-- column -->\n\n### Financements\n\n- Financeur`,
      en: `<!-- layout: closing-mirror -->\n## People involved\n\n# Thank you!\n\n![[${TEMPLATE_IMAGE}|376]]\n\n+ Person 1\n+ Person 2\n\n<!-- column -->\n\n### Lab 1\n\n- Person 1\n- Person 2\n\n<!-- column -->\n\n### Funding\n\n- Funder`,
    },
  },
];

/** The templates offered for a theme. */
export function templatesFor(theme: string): SlideTemplate[] {
  return SLIDE_TEMPLATES.filter((t) => !t.themes || t.themes.includes(theme));
}

const FENCE_RE = /^\s*(```|~~~)/;

/** Where and what to insert so that `md` becomes a slide of its own right after the slide holding
 *  the cursor (never inside it). `lines` is the note, `cursorLine` the 0-based cursor line.
 *  Returns the editor position to insert at, the text, and the line where the new slide starts. */
export function slideInsertion(lines: string[], cursorLine: number, md: string): { line: number; ch: number; text: string; slideLine: number } {
  const at = (line: number, ch: number, text: string) => ({ line, ch, text, slideLine: line + text.slice(0, text.indexOf(md)).split("\n").length - 1 });
  const lastLine = Math.max(0, lines.length - 1);
  const atEnd = (text: string) => at(lastLine, (lines[lastLine] ?? "").length, text);
  // frontmatter: a first line `---` up to the next `---`
  let body = 0;
  if (lines[0]?.trim() === "---") {
    const end = lines.findIndex((l, i) => i > 0 && l.trim() === "---");
    if (end > 0) body = end + 1;
  }
  const hasContent = lines.slice(body).some((l) => l.trim() !== "");
  // nothing but (maybe) a frontmatter: the new slide is the only one
  if (!hasContent) return atEnd(`${lines.join("").trim() ? "\n\n" : ""}${md}\n`);
  // cursor in the frontmatter: the new slide goes first
  if (cursorLine < body) return at(body, 0, `\n${md}\n\n---\n`);
  // slide separators: `---` lines of the body, outside code fences
  let fence = "";
  for (let i = body; i < lines.length; i++) {
    const fm = FENCE_RE.exec(lines[i]);
    if (fm) { if (!fence) fence = fm[1]; else if (fm[1] === fence) fence = ""; continue; }
    if (!fence && i > cursorLine && lines[i].trim() === "---") return at(i, 0, `---\n\n${md}\n\n`);
  }
  // the cursor is on the last slide: append at the end
  return atEnd(`${(lines[lastLine] ?? "").trim() ? "\n\n" : "\n"}---\n\n${md}\n`);
}

/** What a newcomer has to write to get this layout: the `<!-- layout: … -->` line, the zone markers in
 *  order, or nothing (`null`: a slide without a layout line). Shown under the gallery thumbnails. */
export function layoutCode(md: string): string | null {
  const lines = md.split("\n").map((l) => l.trim());
  const layout = lines.find((l) => /^<!--\s*layout\s*:/i.test(l));
  if (layout) return layout;
  const zones = lines.filter((l) => /^<!--\s*(colonne|column|quadrant|cadran|cell)\s*-->$/i.test(l));
  return zones.length > 0 ? zones.join(" ") : null;
}
