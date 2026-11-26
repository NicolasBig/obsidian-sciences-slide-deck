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
- **Identifiant du plugin** : `slide-deck-html`, pour qu'une mise à jour de Slide Deck ne l'écrase pas. Il ne peut pas être actif en même temps que Slide Deck, car les deux déclarent les mêmes vues.

## Fichiers modifiés

- `manifest.json` : id, nom et description.
- `src/vendor/deck-core/pure/render/md2html.ts` : `isVideoPath` et `videoTag`, avec l'aiguillage dans `renderMarkdown`.
- `src/vendor/deck-core/dom/render-dom.ts` et `src/vendor/deck-core/pure/presets/structure.css.ts` : `img.sd-embed` devient `:is(img,video).sd-embed`, pour que les vidéos occupent la zone média comme les images.
- `src/adapter.ts` : les vidéos ne sont jamais converties en data URL. On lit leurs dimensions, l'option `videoUrl` sert à l'export, et la liste `videos` est renvoyée.
- `src/export.ts` : `exportHtml`, `presentationHtml`, `presentationCss`, `presentationScript`, `HTML_EXPORT_CSP`.
- `src/main.ts`, `src/preview-view.ts`, `src/i18n.ts` : commande, bouton, textes en anglais et en allemand.
- `tests/video-embed.test.ts` (nouveau) ; `tests/host-fonts.test.ts` attend un quatrième appel à `buildIsolatedDeck`.

## Compiler et installer

```bash
npm ci --maxsockets=4 --fetch-retries=6
npm test && npm run lint && npm run build
cp main.js manifest.json styles.css "$VAULT/.obsidian/plugins/slide-deck-html/"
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
