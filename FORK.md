# Slide Deck HTML — fork personnel de Slide Deck

Fork de [johannes-kaindl/slide-deck](https://github.com/johannes-kaindl/slide-deck) (AGPL-3.0), partant de la version 0.25.0 (commit `1e2a877`), sur la branche `html-export`.

## Ce que le fork ajoute

- **Commande « Export presentation to HTML (with videos) »**, avec un bouton « HTML » dans la barre de l'aperçu. Elle crée `<dossier d'export>/<note>-html/index.html`, ainsi qu'un dossier `media/` qui contient une copie de chaque vidéo, puis ouvre la page dans le navigateur.
  - Touches : → ↓ Espace PageSuivante N pour avancer · ← ↑ PagePrécédente P pour reculer · Début / Fin · F pour le plein écran. Le numéro de la diapo reste dans l'adresse (`#3`).
  - Les vidéos se mettent en pause quand on quitte leur diapo. Celles marquées `autoplay` démarrent à l'arrivée sur la diapo.
  - Les images et les GIF restent intégrés dans la page en data URL.
- **Vidéos** : `![[film.mp4]]` (mp4, webm, mov, m4v, ogv). Options après `|`, combinables : une largeur (`600`), `autoplay` (coupe aussi le son), `loop`, `muted`, `nocontrols`.
  Exemple : `![[film.mp4|autoplay loop]]`.
  Les dimensions de la vidéo sont lues dans Obsidian au chargement, pour que la mise en page soit juste avant que la vidéo ne se charge.
- **Structures moléculaires** : `![[4TZ4.pdb]]` (pdb, ent, cif, mmcif, mol2, sdf, mol, xyz). Options après `|` : un style (`cartoon` par défaut, `stick`, `sphere`, `line`, `surface`), `spin` pour une rotation lente, une largeur ; les autres mots forment l'étiquette (`![[4TZ4.pdb|4TZ4]]`).
  - Dans Obsidian (aperçu, PDF, PNG), la molécule est une **image** rendue par 3Dmol.js dans un cadre isolé (`src/molecule.ts`), avec le style choisi et l'orientation de départ. Cette image est mise en cache par version du fichier.
  - Dans l'export HTML, 3Dmol.js et les structures sont intégrés dans la page. À l'affichage de la diapo, un visualiseur interactif (rotation, zoom) se superpose exactement à l'image.
  - 3Dmol.js (BSD-3-Clause, devDependency `3dmol`) est livré à côté de `main.js` sous le nom `3Dmol-min.js`. Sans ce fichier, la molécule s'affiche dans un encadré avec son nom.
- **Figures HTML interactives** : `![[figure.html]]` (`.html`, `.htm`), générées par R (htmlwidgets, plotly…) ou Python (plotly, bokeh…). Options après `|` : une largeur ; les autres mots forment l'étiquette.
  - Dans Obsidian (aperçu, PDF, PNG), on affiche **l'image du même nom** placée à côté (`figure.png`, `.jpg`, `.jpeg`, `.webp` ou `.svg`), sinon un encadré avec le nom.
  - Dans l'export HTML, la page est copiée dans `media/`, ainsi que son dossier `<nom>_files/` s'il existe (R, `selfcontained = FALSE`). Elle s'ouvre dans un cadre isolé (`sandbox="allow-scripts allow-downloads"`), posé exactement sur l'image à l'affichage de la diapo.
  - Pour une présentation sans connexion, enregistrer la figure en mode autonome : R `htmlwidgets::saveWidget(fig, "figure.html", selfcontained = TRUE)`, Python `fig.write_html("figure.html", include_plotlyjs=True)`.
  - L'état réglé dans la note (position d'un curseur…) n'est pas repris : l'export part de l'état initial de la figure.
- **Aperçu en grille** : les diapos sont des vignettes numérotées qui se rangent sur autant de colonnes que le panneau en contient (au moins 240 px chacune, `TILE_MIN` dans `preview-view.ts`). Elles grandissent quand on élargit le panneau, jusqu'à ce qu'une colonne de plus tienne. Chaque vignette porte une icône de gravité : ⛔ pour une erreur (texte qui déborde même au plus petit), ⚠ pour un avertissement (image introuvable…), rien pour une simple note ; ses messages s’affichent en infobulle au survol. La liste des messages reprend les mêmes icônes (ⓘ pour une note), triée erreurs puis avertissements puis notes ; elle est repliée sur une ligne qui les compte par gravité ; dépliés, ils défilent dans 30 % de la hauteur au plus.
- **Mise à l'échelle des diapos trop pleines** (`render-dom.ts`, `zoomOutToFill`) : au lieu de rétrécir le contenu dans le coin en haut à gauche, il est mis en page dans une zone plus grande puis ramené à la taille de la diapo. Le texte rétrécit, mais les zones calées sur un bord (la moitié figure d'`image-right`/`image-left`, le bandeau du titre) gardent leur place et leur taille. Si l'élargissement n'aide pas (image dans la colonne de texte), le comportement d'origine est conservé.
- **Vidéo en fond (`cover`)** : avec `image-right cover`, `image-left cover`, `cover-image` ou le modificateur `cover`, une vidéo passe en fond comme une image (`render-dom.ts`), avec ses options (`autoplay`, `loop`…) ; dans l'export HTML, ses commandes restent cliquables à travers le calque de texte.
- **Références** : un callout `> [!ref]` (aussi `refs`, `cite`, `source`), placé n'importe où dans la diapo, une référence par ligne, est sorti du contenu et placé en bandeau en bas de la zone de contenu, au-dessus du pied de page, toujours au même endroit (`render-dom.ts`, classe `.sd-refs`). La zone de contenu perd sa hauteur (`--sd-refs-h`), si bien que texte, colonnes et figures s'adaptent sans jamais passer dessus. Les thèmes le placent côté texte quand une image ou un panneau occupe une moitié.
- **Légendes de figures** : un callout `> [!caption]` (ou `legend`) devient la légende d'une figure de la diapo : `> [!caption] 2` → 2e figure dans l'ordre de la note ; sans numéro → la figure qui le précède (sinon la première). Placée juste sous la figure dessinée, la figure cédant la hauteur de la légende ; sous une petite image dimensionnée (`|250`), dans le flux ; sur une image en fond (`cover`, panneau de titre), en bandeau en bas de l'image, au-dessus du pied de page et des références (`render-dom.ts` : `collectCaptions`, `reserveCaptions`, `placeCaptions`). Les images sont décodées avant la mesure de la diapo, ce qui corrige aussi la détection du débordement pour les rangées d'images dimensionnées.
- **Diapos au pixel près** (`render-dom.ts`) : avant la mesure, `roundToPixels` arrondit au pixel entier les interlignes, marges, retraits et écarts calculés en fractions de pixel (valeurs en `em`), la hauteur des images dimensionnées et des formules, et élargit au pixel suivant un aplat dont la largeur suit son texte. Après l'ajustement, `snapToPixel` remonte un bloc centré verticalement sur un pixel entier. Le facteur de réduction descend par paliers de 5 % (1, 0,95, 0,90…) : deux diapos de densité voisine ont exactement la même taille de texte. Une diapo trop pleine est réduite par `zoom` (remise en page à l'échelle finale) et non plus par `transform: scale()`, qui rééchantillonnait le rendu : la puce et le bandeau du titre bougeaient d'une fraction de pixel d'une diapo à l'autre. Dans le texte, un mot en italique, gras ou code n'agrandit plus sa ligne (son interligne est neutralisé). Les légendes sont alignées à gauche (`--sd-caption-align` pour changer). Sur une diapo réduite (`zoomOutToFill`), le plugin pose `--sd-fit` (le facteur de réduction) : un thème divise par `var(--sd-fit,1)` les tailles de l'en-tête pour qu'il garde exactement sa taille et sa place. Bords nets et diapos de même type identiques au pixel.
- **Export HTML net** : la scène est mise à l'échelle de la fenêtre par `zoom` (la page est remise en page à la taille de l'écran) au lieu de `transform: translate(-50%,-50%) scale()`, qui agrandissait une image de la diapo et la floutait légèrement.
- **Zones (`colonne` / `quadrant`)** : dans une diapo, `<!-- colonne -->` ouvre une zone sur toute la hauteur, `<!-- quadrant -->` (ou `cadran`) une zone d'une demi-hauteur ; deux quadrants qui se suivent s'empilent dans la même colonne, et les zones se rangent de gauche à droite. Ce qui précède le premier marqueur (sur-titre, `#`, `##`) est l'en-tête, sur toute la largeur. Pas de ligne `layout:` à écrire : la diapo passe au gabarit `zones` (`directives.ts` : marqueurs ; `render-dom.ts` : `placeZones`, place de chaque zone dans la grille ; `layouts.css.ts` : la grille). Noms anglais acceptés : `column` (dès qu'un quadrant est présent sur la diapo, sinon il garde son sens de séparateur) et `cell`. Une image seule dans une zone la remplit.
- **Galerie « + Ajouter une diapo »** (`slide-gallery.ts`, `slide-templates.ts`) : un bouton dans la barre de l'aperçu (et la commande *Insérer une diapositive…*) ouvre une galerie de modèles de diapos dessinés en direct dans le thème de la note (titre, section, colonnes, zones, `quad` et `quad fill`, images dont `cover` à gauche et à droite, chiffre clé, citation, sommaire, messages clés, fin simple, `closing-cols` et `closing-mirror` ; `chapter` et `labels` en UPC). Un clic insère le modèle dans la note, juste après la diapo où se trouve le curseur (jamais au milieu d'une diapo ; en premier si le curseur est dans l'en-tête YAML ; les `---` des blocs de code sont ignorés). Textes en français si Obsidian est en français, en anglais sinon. L'image des modèles est `image.png`, à remplacer par la vôtre. Sous chaque vignette, la ligne à écrire pour obtenir ce gabarit (`<!-- layout: … -->`, les marqueurs de zones, ou « pas de ligne layout »), pour apprendre la syntaxe.
- **Identifiant du plugin** : `slide-deck-html`, pour qu'une mise à jour de Slide Deck ne l'écrase pas. Il ne peut pas être actif en même temps que Slide Deck, car les deux déclarent les mêmes vues.

## Fichiers modifiés

- `manifest.json` : id, nom et description.
- `src/vendor/deck-core/pure/render/md2html.ts` : `isVideoPath` et `videoTag`, avec l'aiguillage dans `renderMarkdown`.
- `src/vendor/deck-core/dom/render-dom.ts` et `src/vendor/deck-core/pure/presets/structure.css.ts` : `img.sd-embed` devient `:is(img,video).sd-embed`, pour que les vidéos occupent la zone média comme les images.
- `src/adapter.ts` : les vidéos ne sont jamais converties en data URL. On lit leurs dimensions, l'option `videoUrl` sert à l'export, et la liste `videos` est renvoyée.
- `src/export.ts` : `exportHtml`, `presentationHtml`, `presentationCss`, `presentationScript`, `HTML_EXPORT_CSP`.
- `src/main.ts`, `src/preview-view.ts`, `src/i18n.ts` : commande, bouton, textes en anglais et en allemand ; `preview-view.ts` calcule aussi la grille de vignettes (`fitToWidth`) et replie les avertissements. `src/vendor/deck-core/dom/chrome-css.ts` (`PREVIEW_CHROME_CSS`) : vignettes, numéros. `styles.css` : avertissements repliés, `scrollbar-gutter`.
- `src/molecule.ts` (nouveau) : bibliothèque, image de la molécule, encadré de secours. `md2html.ts` : `moleculeFormat`, `moleculeOptions`, `moleculeTag`. `adapter.ts` : lecture des structures et des images. `export.ts` : `liveRuntime` (molécules et figures HTML), structures intégrées, copie des figures et de leurs dossiers `_files`. `main.ts` : chargement de `3Dmol-min.js`.
- `tests/video-embed.test.ts` (nouveau) ; `tests/host-fonts.test.ts` attend un quatrième appel à `buildIsolatedDeck`.

## Compiler et installer

```bash
npm ci --maxsockets=4 --fetch-retries=6
npm test && npm run lint && npm run build
cp main.js manifest.json styles.css "$VAULT/.obsidian/plugins/slide-deck-html/"
cp node_modules/3dmol/build/3Dmol-min.js "$VAULT/.obsidian/plugins/slide-deck-html/"
```

Recharger ensuite Obsidian.

## Reporter une nouvelle version de Slide Deck

```bash
git fetch origin && git rebase origin/main
```

Résoudre les conflits éventuels dans les fichiers listés plus haut, puis compiler et installer.

## Limites connues

- Dans le PDF et les PNG, une vidéo n'apparaît pas en lecture : la politique de sécurité du PDF bloque son chargement.
- Les règles des thèmes qui visent seulement `img` ne s'appliquent pas aux vidéos (par exemple le recadrage `fill`, ou l'image bord à bord de `image-right cover`). La vidéo se place alors en mode « contenu entier ».
- `cover-image` avec une vidéo en fond n'est pas pris en charge.
