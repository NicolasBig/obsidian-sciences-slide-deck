// vendored from obsidian-kit@0.158.0, src/apps/slide-deck/styles.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
// Der Stil der App (Welle 42, aus slide-deck `styles.css`; nur die Backticks in den Kommentaren sind entfallen, `tests/kit-css-literal.test.ts`): eigene Regeln (Präfix sd-) und die Kopien der Kit-Konstanten. Das Kit injiziert kein CSS:
// `styles.css` im Plugin ist die Kopie dieser Konstante. Reines Literal; nicht über den Index exportiert (sonst läge es doppelt in main.js).
export const SLIDE_DECK_CSS = `/* Preview chrome — minimal host styles for the Obsidian leaf view.
   Slide/callout/katex/hljs styles are injected per-render via deckCss(). */

/* Hub-Tab-Leiste (obsidian-kit: buildHubInto). Die vier nummerierten Zutaten gehören
   zusammen — jede einzeln ist wirkungslos, s. Modulkopf von src/obsidian/hub.ts. */
.okit-hub-root { display: flex; flex-direction: column; height: 100%; overflow: hidden; }
.okit-hub-tabs {
  display: flex;
  flex-wrap: wrap;                 /* (1) erlaubt die zweite Zeile */
  gap: var(--size-2-1);
  flex: 0 0 auto;
  border-bottom: 1px solid var(--background-modifier-border);
}
/* box-shadow: none nimmt dem nativen <button> nur seinen Ruhe-Schatten. Obsidians
   Fokusring bleibt: button:focus-visible { box-shadow: 0 0 0 3px … } hat mit (0,1,1) die
   höhere Spezifität als .okit-hub-tab (0,1,0) — geprüft in Obsidians app.css. */
.okit-hub-tab {
  display: flex;
  flex: 1 1 auto;                  /* (2) Basis = Inhaltsbreite, sonst bricht nichts um */
  min-width: 0;                    /* (3) hebt min-width:auto auf, sonst sprengt ein langes Label die Zeile */
  align-items: center;
  justify-content: center;
  gap: var(--size-4-1);
  padding: var(--size-2-3) var(--size-4-2);
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  box-shadow: none;
  color: var(--text-muted);
  cursor: pointer;
}
.okit-hub-tab-label {              /* (4) ohne eigenes Label-Element kann nichts ellipsieren */
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.okit-hub-tab-icon { display: inline-flex; flex: 0 0 auto; }
/* Option iconOnlyBelow (seit Welle 40): unter der Breite zeigt jeder Tab nur das Icon; das Label-Element ist weg, der Name steht im aria-label am Tab. */
.okit-hub-tabs.is-icon-only .okit-hub-tab-label { display: none; }
.okit-hub-tabs.is-icon-only .okit-hub-tab { min-width: calc(var(--size-4-10) + var(--size-4-1)); padding-inline: var(--size-4-2); }   /* 44 px Tippfläche */
.okit-hub-tab:hover { color: var(--text-normal); background: var(--background-modifier-hover); }
.okit-hub-tab.is-active { color: var(--text-normal); border-bottom-color: var(--interactive-accent); }
/* Menü-Modus (Option overflow "menu", seit 0.107.0): die Leiste bleibt einzeilig, was nicht passt, liegt hinter dem Knopf.
   Die Tabs behalten Flex-Basis auto und dürfen nur schrumpfen, wenn ein einzelner Tab breiter ist als die Zeile (dann kürzt das Label-Span). is-measuring
   zwingt die natürliche Breite, mit der das Skript misst; is-overflow nimmt einen Tab aus der Zeile, er bleibt über das Menü erreichbar. */
.okit-hub-bar {
  display: flex;
  align-items: stretch;
  flex: 0 0 auto;
  border-bottom: 1px solid var(--background-modifier-border);
}
.okit-hub-bar > .okit-hub-tabs {
  flex: 1 1 auto;
  min-width: 0;
  flex-wrap: nowrap;
  gap: 0;
  border-bottom: none;
}
.okit-hub-bar > .okit-hub-tabs.is-measuring .okit-hub-tab { flex: 0 0 auto; }
.okit-hub-tab.is-overflow { display: none; }
button.okit-hub-more {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  justify-content: center;
  min-width: calc(var(--size-4-10) + var(--size-4-1));
  padding: var(--size-2-3) var(--size-4-2);
  background: transparent;
  border: none;
  border-bottom: 2px solid transparent;
  border-radius: 0;
  box-shadow: none;
  color: var(--text-muted);
  cursor: pointer;
}
button.okit-hub-more:hover { color: var(--text-normal); background: var(--background-modifier-hover); }
button.okit-hub-more.is-hidden { display: none; }
.okit-hub-content { flex: 1 1 auto; min-height: 0; position: relative; overflow: hidden; }
.okit-hub-panel { height: 100%; overflow: auto; }
.okit-hub-panel.is-hidden { display: none; }

.sd-view {
  display: flex;
  flex-direction: column;
  height: 100%;
  padding: 0;
}

.sd-toolbar {
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex: none;
  padding: 8px;
  border-bottom: 1px solid var(--background-modifier-border);
}

/* sectioned toolbar rows: theme / source / export */
.sd-tb-row { display: flex; align-items: center; gap: 6px; }
.sd-tb-theme-row .sd-toolbar-theme { flex: 1; min-width: 0; }
.sd-tb-source-row { justify-content: space-between; min-height: 24px; }
.sd-tb-export-row { gap: 8px; }
.sd-tb-label { font-size: 12px; color: var(--text-muted); flex: none; }
.sd-tb-iconbtn { padding: 4px 8px; flex: none; }
.sd-tb-divider { border: none; border-top: 1px solid var(--background-modifier-border); margin: 2px 0; width: 100%; }

.sd-toolbar-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  font-size: 0.85em;
  cursor: pointer;
}

.sd-toolbar-icon {
  display: inline-flex;
}

.sd-toolbar-icon .svg-icon {
  width: 16px;
  height: 16px;
}

.sd-toolbar-file {
  max-width: 100%;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  color: var(--text-muted);
  font-size: 0.8em;
}

.sd-warnings {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: none;
  padding: 8px 8px 0;
}

.sd-warn {
  font-size: 0.85em;
  padding: 6px 10px;
  border-radius: 4px;
  background: var(--background-secondary);
  border-left: 4px solid var(--text-muted);
  color: var(--text-normal);
  cursor: pointer;
}

/* Colour follows the core's severity, never the warning kind — an info reports a name
   the core passed through (a theme's own layout or modifier), which is the documented
   extension path and must not read as a defect. The glyph in the row text carries the
   same distinction without colour (WCAG 1.4.1). */
.sd-warn.sd-warn-sev-error { border-left-color: var(--text-error, #e5534b); }
.sd-warn.sd-warn-sev-warn { border-left-color: var(--text-warning, #c98a00); }
.sd-warn.sd-warn-sev-info { border-left-color: var(--text-faint); color: var(--text-muted); }

.sd-message {
  padding: 24px 16px;
  font-size: var(--font-text-size, 16px);
  line-height: 1.5;
  white-space: pre-wrap;
  color: var(--text-muted);
}

.sd-message.sd-error {
  color: var(--text-error, #e5534b);
}

/* Scroll container grows to fill the leaf; the inner is scaled to pane width via zoom. */
.sd-deck {
  flex: 1;
  overflow: auto;
  padding: 16px;
  box-sizing: border-box;
}

/* The deck renders inside an isolated iframe so the Obsidian theme can't leak in. */
.sd-deck-host {
  width: max-content;
}
/* On iOS/iPadOS the deck is transform:scaled, so the host must clip the scaled box. */
.sd-deck-host-scaled {
  overflow: hidden;
}
.sd-deck-iframe {
  display: block;
  border: 0;
  transform-origin: top left;
}

/* Isolated deck iframe staging geometry (iframe-host.ts). The iframe is parked
   off-screen during layout measurement, then revealed by removing the modifier
   (preview); export consumers just dispose it while still off-screen. */
.sd-iso-frame {
  border: 0;
}
.sd-iso-frame-offscreen {
  position: fixed;
  left: -99999px;
  top: 0;
}

/* Theme switcher in the preview toolbar */
.sd-toolbar-source { font-size: 12px; color: var(--text-muted); }
.sd-toolbar-source.sd-source-dirty { color: var(--text-warning, #c98a00); font-weight: 600; }
.sd-toolbar-set { display: none; }
.sd-toolbar-set:not([style*="display: none"]) { display: inline-flex; }

/* Available-themes reference chips in settings */
.sd-theme-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.sd-theme-chip {
  font-family: var(--font-monospace); font-size: 12px;
  padding: 2px 8px; border-radius: 6px;
  background: var(--background-modifier-border); cursor: pointer;
}
.sd-theme-chip:hover { background: var(--background-modifier-hover); }

/* Generate-presentation modal */
.sd-gen-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 6px 0; }
.sd-gen-row label { min-width: 120px; }
/* Eingaben und Auswahlfelder behalten ihre natuerliche Breite, schrumpfen aber bis zur Breite des Panels und rutschen in einer schmalen Seitenleiste unter das Label, statt rechts herauszulaufen.
   Kind-Selektor: die Modellzeile (.sd-gen-model) traegt ihr Auswahlfeld im Kit-Baustein, das hier nicht ueberschrieben werden darf. */
.sd-gen-row > input, .sd-gen-row > select { flex: 0 1 auto; min-width: 0; max-width: 100%; }
/* Modellzeile des Kits in einer Zeile des Fensters: die Beschriftung fluchtet mit den Labels darueber, die Zeile nimmt den Rest. */
.sd-gen-model .okit-model-bar { flex: 1 1 auto; }
.sd-gen-model .okit-model-bar-label { min-width: 120px; font-size: inherit; color: inherit; }
/* Status-Indikator des Kits (§8, STATUS_INDICATOR_CSS, wortgleich kopiert) — die Statuszeile des Erzeugen-Fensters; die eigene Zeile hier legt nur den Abstand fest. */
.okit-status { display: flex; gap: var(--size-2-2); align-items: center; font-size: var(--font-ui-small); color: var(--text-muted); }
.okit-status-icon { display: inline-flex; align-items: center; }
.okit-status-icon svg { width: 14px; height: 14px; }
.okit-status.is-ok .okit-status-icon { color: var(--text-success); }
.okit-status.is-error .okit-status-icon { color: var(--text-error); }
.okit-status.is-warning .okit-status-icon { color: var(--text-warning); }
.okit-status.is-checking .okit-status-icon svg { animation: okit-status-spin 1.2s linear infinite; }
@keyframes okit-status-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .okit-status.is-checking .okit-status-icon svg { animation: none; } }
.sd-gen-status { margin-bottom: 10px; opacity: 0.9; }
.sd-gen-hint { margin: 8px 0; font-size: 0.9em; opacity: 0.8; }
.sd-gen-exists { margin: 8px 0; display: flex; flex-direction: column; gap: var(--size-4-2); }
.sd-collide-opt { display: flex; align-items: center; gap: var(--size-4-1); }
.sd-gen-cta { display: flex; gap: 8px; justify-content: flex-end; margin-top: 12px; }
.sd-gen-view { padding: 10px; }
.sd-gen-stream { max-height: 320px; }
.sd-gen-source-label { font-weight: 600; margin: 6px 0 10px; }

/* --- AI settings: endpoint row editor (UI-STANDARD §8) ---
   Verbatim from obsidian-kit@0.100.0 ENDPOINT_LIST_CSS. The kit ships its rules as an
   exported string rather than a .css file (a CSS import is an assumption about the bundler) and
   leaves it to each consumer to paste them here — same pattern as COLLAPSIBLE_CSS. Re-copy on
   every re-vendor of endpoint-list.ts; the class prefix is the kit's okit-, not our sd-. */
/* Pro-Zeile-Status der Endpunkt-Fallback-Liste: Form trägt die Bedeutung, Farbe sekundär (WCAG 1.4.1). */
.okit-ep-status { display: inline-flex; align-items: center; margin-right: 8px; vertical-align: middle; color: var(--text-muted); }
.okit-ep-status svg { width: 14px; height: 14px; }
.okit-ep-status.is-ok { color: var(--text-success); }
.okit-ep-status.is-error { color: var(--text-error); }
/* Die Zeile „weiteren Endpunkt anlegen“ hat kein Status-Symbol: der leere Platz samt Abstand rückte ihr Feld um 16 px gegen die Zeilen darüber ein (gemessen 1.15.1). */
.okit-ep-row > .setting-item-control > .okit-ep-status:empty { display: none; }
.okit-ep-warn { display: inline-flex; align-items: center; margin-right: 8px; vertical-align: middle; color: var(--text-warning); }
.okit-ep-warn svg { width: 14px; height: 14px; }
/* Drittanbieter-Hinweis (Schlüssel gesetzt): sachlicher Hinweis, keine Fehler-Warnung — bewusst
   gedämpfter als .okit-ep-warn, Bedeutung trägt das Dreieck + der Tooltip, nicht die Farbe. */
.okit-ep-thirdparty { display: inline-flex; align-items: center; margin-right: 8px; vertical-align: middle; color: var(--text-muted); }
.okit-ep-thirdparty svg { width: 14px; height: 14px; }
.okit-ep-secret { color: var(--text-muted); font-size: var(--font-ui-small); margin-right: 8px; }
/* Vorlagen und Verbindungstest stehen in einer Reihe: im schmalen Fenster bricht sie um, statt rechts aus der Karte zu ragen (560 px, 1.15.1). */
.okit-ep-presets > .setting-item-control { flex-wrap: wrap; }
/* Der Zusatzcontainer sitzt im Control der Zeile und erbte dessen text-align: end; die Namen der Zusatzzeilen standen im schmalen Fenster rechtsbündig, versetzt zum Schalter (gemessen in llm-endpoint-manager f0d4a69, Fenster 610 px). */
.okit-ep-extra { flex: 0 0 100%; order: 2; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 4px; text-align: start; }
/* Rolle der Zeile als Text unter den Feldern: „aktiv" / „erreichbar, aber Platz N" / … .
   Erreichbarkeit trägt das Icon (Form), die Rolle dieser Text — keins von beiden über Farbe
   allein (WCAG 1.4.1). Die frühere Auszeichnung saß auf dem Icon-Container und war wirkungslos:
   font-weight greift auf einem SVG nicht.
   flex-basis: 100% erzwingt den Umbruch im ohnehin umbrechenden .setting-item-control.
   stateEl wird VOR warnIcon/thirdPartyIcon angelegt (Erst-Render-Reihenfolge in
   buildEndpointList) — ohne order würden die beiden Icons hinter die volle-Breite-Zeile
   rutschen statt in der Feldreihe zu bleiben. order:1 hält die Rolle visuell zuletzt,
   unabhängig davon, was später noch an controlEl angehängt wird. */
.okit-ep-row > .setting-item-control .okit-ep-state {
  flex: 0 0 100%;
  order: 1;
  font-size: var(--font-ui-smaller);
  color: var(--text-muted);
  margin-top: 2px;
}
/* Kontextlänge des Zeilen-Modells: eigene Zeile unter der Rolle, nur wenn der Server die Zahl nennt. */
.okit-ep-row > .setting-item-control .okit-ep-context {
  flex: 0 0 100%;
  order: 2;
  font-size: var(--font-ui-smaller);
  color: var(--text-muted);
}
.okit-ep-row > .setting-item-control .okit-ep-state.is-active {
  color: var(--text-normal);
  font-weight: var(--font-bold);
}
/* Speicher-/Lösch-Fenster: die gerenderten Zeilen-Indizes sind stale, bis der Re-Render kommt —
   Eingaben und Icon-Buttons (divs, kein disabled) sind solange gesperrt. */
.okit-ep-busy { pointer-events: none; opacity: 0.6; }
/* Endpunkt-Zeile: drei Felder (Adresse · Schlüssel · Modell) brauchen die volle Breite.
   Die Beschriftung steht als eigene Zeile darüber, deshalb ist der Info-Block hier leer und
   darf keinen Platz beanspruchen — sonst quetscht er die Felder (gemeldet 2026-08-04).
   Kindselektor (>), kein Nachkomme: der extraRow-Host sitzt in controlEl, und ein Setting
   darin verlor sonst seine Beschriftung (gemessen 2026-09-25, llm-endpoint-manager). */
.okit-ep-row > .setting-item-info {
  display: none;
}
.okit-ep-row > .setting-item-control {
  flex-wrap: wrap;
  justify-content: flex-start;
  gap: var(--size-4-2);
  width: 100%;
}
.okit-ep-row > .setting-item-control input[type="text"],
.okit-ep-row > .setting-item-control input[type="password"] {
  flex: 1 1 12em;
  min-width: 8em;
}
.okit-ep-row > .setting-item-control input[type="password"] {
  flex-basis: 13em;
  min-width: 13em;
}
/* Modell-Platz, Aktionsknöpfe (nach oben, Papierkorb) und Hinweis-Icons sitzen in einem Block
   (okit-ep-tail, darin okit-ep-actions): die Felder dürfen umbrechen, der Block bleibt zusammen
   und steht beim Umbruch rechtsbündig in Zeile zwei, auch wenn nur der Papierkorb da ist.
   Adresse und Modell-ID sind die Hauptinformation der Zeile: eine abgeschnittene Adresse oder ID
   liest sich wie ein anderer Port oder ein anderes Modell. Deshalb behält die Adresse 12em und
   der Modell-Platz mindestens 12em (Basis 14em, reicht für eine typische ID wie
   qwen/qwen3.8-27b); das Schlüsselfeld bekommt mindestens 13em (rund 170 px bei 13 px Schrift): der
   deutsche Platzhalter „API-Schlüssel (optional)" passt in 10em nicht, der englische lief bei 5em bis
   6em abgeschnitten aus dem Feld; wird die Zeile zu schmal, bricht eher das Feld um, als dass es zuschneidet. Eine längere ID endet mit einer Ellipse, die Auswahlliste zeigt sie voll. */
.okit-ep-row > .setting-item-control > .okit-ep-tail {
  display: flex;
  align-items: center;
  gap: var(--size-4-2);
  flex: 1 1 auto;
  min-width: 0;
  justify-content: flex-end;
}
.okit-ep-row > .setting-item-control > .okit-ep-tail > .okit-ep-actions {
  display: flex;
  align-items: center;
  gap: var(--size-4-1);
  flex: 0 0 auto;
}
.okit-ep-row > .setting-item-control > .okit-ep-tail > .okit-ep-actions > .clickable-icon,
.okit-ep-row > .setting-item-control > .okit-ep-tail > .okit-ep-actions > .okit-ep-warn,
.okit-ep-row > .setting-item-control > .okit-ep-tail > .okit-ep-actions > .okit-ep-thirdparty {
  flex: 0 0 auto;
  margin-right: 0;
}
/* Reservierter Platz für das Modell-Dropdown (Auffüllen der Zeile erst nach dem geladenen
   Promise, siehe buildEndpointList). Selbst ein Flex-Container, damit Dropdown/Freitext + der
   „Modelle abrufen"-Knopf innerhalb genauso mitwachsen wie URL/Schlüssel daneben. */
.okit-ep-row > .setting-item-control .okit-model-slot {
  display: flex;
  align-items: center;
  gap: var(--size-4-1);
  flex: 1 1 14em;
  min-width: 12em;
}
.okit-ep-row > .setting-item-control .okit-model-slot select,
.okit-ep-row > .setting-item-control .okit-model-slot input[type="text"] {
  flex: 1 1 auto;
  min-width: 0;
  text-overflow: ellipsis;
}

/* --- AI settings: model field + thinking row --- */
.setting-item.is-disabled .setting-item-name { color: var(--text-muted); }

/* Bildplatz-Karte — Info-/Ergebnis-Karten-Blaupause (UI-STANDARD §8) */
.sd-slot-card { background: var(--background-secondary); border: 1px solid var(--background-modifier-border);
  border-radius: var(--radius-m); padding: var(--size-4-3); display: flex; flex-direction: column; gap: var(--size-4-2); }
.sd-slot-head { display: flex; align-items: center; gap: var(--size-4-2); }
/* Groesse ausdruecklich setzen: ui_adoption_check sieht Typografie NICHT, und ein <h3> ohne
   Regel wird in der Sidebar viel zu gross (anysource-sideloader, 2026-09-02). */
.sd-slot-title { font-size: var(--font-ui-small); margin: 0; font-weight: var(--font-semibold); }
.sd-slot-function, .sd-slot-prompt, .sd-slot-hint, .sd-slot-state { font-size: var(--font-ui-smaller); color: var(--text-muted); }
.sd-slot-prompt { font-family: var(--font-monospace); white-space: pre-wrap; }
.sd-slot-bar { height: 4px; background: var(--background-modifier-border); border-radius: 2px; overflow: hidden; }
.sd-slot-bar-fill { height: 100%; background: var(--interactive-accent); }
/* §8-Empty-State: Text + genau ein mod-cta, mit Abstand dazwischen statt Zusammenkleben. */
.sd-slot-empty { font-size: var(--font-ui-smaller); color: var(--text-muted);
  display: flex; flex-direction: column; align-items: flex-start; gap: var(--size-4-2); }
/* G2: die Klasse existierte bisher ohne Regel und haengte inert im Baum — Abstand zur
   Metazeile darueber, statt Struktur vorzutaeuschen, die niemand stylt. */
.sd-slot-actions { margin-top: var(--size-4-1); }
.sd-slot-status { display: inline-flex; }
.sd-slot-status.is-ok { color: var(--text-success); }
.sd-slot-status.is-error { color: var(--text-error); }

/* §8: is-checking MUSS sich bewegen — ein stehendes loader-Symbol ist von einem haengenden
   Vorgang nicht zu unterscheiden, und genau das ist der einzige Zweck dieses Zustands.
   (Die Statuszeile des Erzeugen-Fensters kommt aus dem Kit und bringt ihre Drehung selbst mit.) */
@keyframes sd-spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
.sd-slot-status.is-checking { color: var(--text-faint); }
.sd-slot-status.is-checking svg { animation: sd-spin 1s linear infinite; }
/* Bei reduzierter Bewegung wird die Drehung VERLANGSAMT, nicht abgeschaltet — und das ist
   eine bewusste Abwaegung, keine Nachlaessigkeit: die Bewegung ist hier nicht Zierde, sondern
   die Bedeutung des Zustands. Ein stehendes Ladesymbol ist von einem haengenden Vorgang nicht
   zu unterscheiden, und ein Bildlauf steht minutenlang in "Modell wird geladen". Abschalten
   naehme dem Zustand also genau das, wofuer es ihn gibt. 3 s statt 1 s ist das Gegenteil von
   auffaellig und bleibt trotzdem ein Lebenszeichen. */
@media (prefers-reduced-motion: reduce) {
  .sd-slot-status.is-checking svg { animation-duration: 3s; }
}

/* STREAM_AREA_CSS (obsidian-kit stream-area.ts) — verbatim aus dem Kit, nicht von Hand aendern; nach einem Re-Vendoring neu uebernehmen. */
.okit-stream { display: flex; flex-direction: column; min-height: 0; gap: var(--size-4-2); }
.okit-stream-body {
  flex: 1 1 auto; min-height: 0; overflow-y: auto;
  font-size: var(--font-ui-small); line-height: var(--line-height-normal);
}
/* Rollt der Wirt selbst, ist der Body KEIN eigener Scroll-Container — sonst entstuende
   ein zweiter Rollbereich im ersten. Wird per Wurzelklasse geschaltet, nicht vom Consumer. */
.okit-stream--host-scroll .okit-stream-body { flex: 0 0 auto; min-height: auto; overflow-y: visible; }
.okit-stream-block > :first-child { margin-top: 0; }
.okit-stream-block > :last-child { margin-bottom: 0; }
/* Abstand zwischen zwei Absatzblöcken (Aufgabe aus kuro-gamification, Welle 26: ohne ihn klebten die Absätze einer Antwort aneinander, weil jedem Block der erste und letzte Rand genommen wird). */
.okit-stream-block + .okit-stream-block { margin-top: var(--size-4-3); }
/* Ein gekappter Link (der Wächter hat das href entfernt, Klasse und Pfeil-Icon blieben) sieht nicht mehr nach Link aus: Textfarbe, kein Unterstrich, kein Zeiger, kein Icon. Beide Selektoren
   tragen :not([href]), ein Link mit href ändert sich nicht (gemessen in Welle 28, Pilot link-schutz P13: berechnete Werte mit und ohne die Regel, ohne !important). */
.okit-stream-body a:not([href]) { color: inherit; text-decoration: none; cursor: inherit; }
.okit-stream-body a.external-link:not([href]) { background-image: none; padding-right: 0; }
/* overflow-wrap: eine lange Zeile ohne Leerzeichen (JSON im Antwort-Tail) lief rechts aus dem Panel (3d-codeblocks, Welle 23). */
.okit-stream-tail { white-space: pre-wrap; overflow-wrap: anywhere; color: var(--text-muted); }
.okit-stream-status {
  flex: 0 0 auto;
  display: flex; align-items: center; gap: var(--size-4-1);
  font-size: var(--font-ui-smaller); color: var(--text-muted);
}
.okit-stream-reasoning {
  flex: 0 0 auto;
  font-size: var(--font-ui-smaller); color: var(--text-muted);
}
.okit-stream-reasoning > summary { cursor: var(--cursor); color: var(--text-faint); }
/* Der Kopier-Knopf sitzt IN der Zusammenfassung, bleibt inline und nimmt der Zeile keine Höhe. Sein Aussehen steht in COPY_BUTTON_CSS (Baustein createCopyButton), die der Konsument einmal selbst kopiert. */
.okit-stream-reasoning-copy { display: inline-flex; vertical-align: middle; margin-inline-start: var(--size-4-2); }
.okit-stream-reasoning > pre {
  max-height: 12em; overflow-y: auto; white-space: pre-wrap;
  background: var(--background-secondary); padding: var(--size-4-2);
}
/* Ein leerer Slot bleibt Flex-Item und kostet einen gap — spürbar bei einem Wirt, der die
   Statuszeile nicht nutzt (Befund aus der ersten Adoption, 2026-09-11). */
.okit-stream-status:empty, .okit-stream-reasoning-slot:empty { display: none; }

/* COPY_BUTTON_CSS (obsidian-kit copy-button.ts) — verbatim aus dem Kit, nicht von Hand aendern; nach einem Re-Vendoring neu uebernehmen. */
.okit-copy-button { color: var(--text-faint); height: auto; padding: var(--size-2-1) var(--size-2-2); }
.okit-copy-button.is-copied { color: var(--text-success); }
.okit-copy-button .svg-icon { width: var(--icon-xs); height: var(--icon-xs); }
.is-mobile .okit-copy-button { position: relative; }
.is-mobile .okit-copy-button::after { content: ""; position: absolute; top: 50%; left: 50%; width: calc(var(--size-4-10) + var(--size-4-1)); height: calc(var(--size-4-10) + var(--size-4-1)); transform: translate(-50%, -50%); }

/* Globale Modell-Zeile: mit LLM Endpoint Manager waehlt der Endpunkt-Baustein das Modell. */

/* Abschnitt „Anfrage“ in den Settings — verbatim aus obsidian-kit uebernommen (Sampling-Plan Rezept 6):
   collapsibleSection() traegt ihn (.okit-collapsible-*), buildRequestSection() den Inhalt
   (.okit-request-*). Das Kit injiziert bewusst kein CSS selbst; der Consumer uebernimmt es. */
.okit-collapsible-header {
  display: flex; align-items: center; gap: var(--size-4-2);
  cursor: pointer; padding: var(--size-4-2) 0;
  font-weight: var(--font-semibold); color: var(--text-normal);
  border-bottom: 1px solid var(--background-modifier-border);
}
.okit-collapsible-header:hover { color: var(--text-accent); }
.okit-collapsible-header:focus-visible {
  outline: 2px solid var(--interactive-accent);
  outline-offset: 2px;
  border-radius: var(--radius-s);
}
.okit-collapsible-chevron { display: inline-flex; color: var(--text-muted); }
.okit-collapsible-body { padding-top: var(--size-4-2); }
.okit-collapsible-body.is-collapsed { display: none; }

.okit-request-warning { color: var(--text-warning); margin: var(--size-4-2) 0; }
.okit-request-note { color: var(--text-muted); font-size: var(--font-ui-small); }
.okit-request-own { border-color: var(--interactive-accent); }
.okit-request-last { font-size: var(--font-ui-smaller); background: var(--background-secondary); padding: var(--size-4-2); border-radius: var(--radius-s); white-space: pre-wrap; }
.okit-request-status { display: flex; gap: var(--size-4-2); align-items: center; margin-top: var(--size-4-2); }
.okit-request-status.is-ok { color: var(--text-success); }
.okit-request-status.is-warning { color: var(--text-warning); }
.okit-request-status.is-error { color: var(--text-error); }
.okit-request-deviation-action { margin-inline-start: var(--size-4-2); }
.okit-request-deviation { color: var(--text-muted); font-size: var(--font-ui-small); padding-left: var(--size-4-6); }

/* Modellzeile (buildModelBar) und Denk-Steuerung (buildThinkingControl) — wortgleich aus obsidian-kit 0.89.0 (THINKING_CONTROL_CSS)
   und 0.115.0 (MODEL_BAR_CSS); tests/kit-css.test.ts hält die Kopie fest. */
.okit-thinking-control { display: inline-flex; align-items: center; }
.okit-thinking-toggle {
  display: inline-flex; align-items: center; gap: var(--size-2-1);
  height: auto; font-size: var(--font-ui-small); white-space: nowrap;
}
.okit-thinking-toggle.is-off { color: var(--text-muted); }
.okit-thinking-toggle:disabled { opacity: 0.4; cursor: not-allowed; }
/* Gesperrt „immer an“ (Option locked): lesbarer als ein gewöhnlich deaktivierter Knopf, denn die Beschriftung trägt die Aussage, aber erkennbar nicht bedienbar (kein Zeiger, kein Hover). */
.okit-thinking-toggle.is-locked:disabled { opacity: 0.85; cursor: default; }
.okit-thinking-toggle svg { width: var(--icon-xs); height: var(--icon-xs); }
.okit-thinking-control select { font-size: var(--font-ui-small); }
/* Das Symbol vor dem Dropdown in der Modellzeile (Option inModelBar): es zeigt den Zustand ein zweites Mal, der Name steht am Dropdown (das Symbol ist aria-hidden). */
.okit-thinking-icon { display: inline-flex; align-items: center; margin-inline-end: var(--size-2-1); color: var(--icon-color); }
.okit-thinking-icon svg { width: var(--icon-xs); height: var(--icon-xs); }

.okit-model-bar { position: relative; width: 100%; min-width: 0; container-type: inline-size; container-name: okit-model-bar; }
.okit-model-bar-row { display: flex; flex-wrap: nowrap; align-items: center; gap: var(--size-2-2) var(--size-4-1); min-width: 0; }
.okit-model-bar-label { flex: 0 0 auto; color: var(--text-muted); font-size: var(--font-ui-small); white-space: nowrap; }
.okit-model-bar-select { flex: 1 1 auto; min-width: 6em; max-width: 100%; font-size: var(--font-ui-small); text-overflow: ellipsis; }
.okit-model-bar select:disabled { opacity: 0.6; cursor: not-allowed; }
.okit-model-bar-warn { flex: 0 0 auto; display: inline-flex; color: var(--text-warning); }
.okit-model-bar-warn.is-hidden { display: none; }
.okit-model-bar-warn svg { width: var(--icon-xs); height: var(--icon-xs); }
.okit-model-bar .okit-model-bar-hint { display: flex; align-items: flex-start; gap: var(--size-2-2); margin-top: var(--size-2-2); font-size: var(--font-ui-small); line-height: 1.4; color: var(--text-muted); }
.okit-model-bar .okit-model-bar-hint.is-hidden { display: none; }
.okit-model-bar .okit-model-bar-hint .okit-status-icon { flex: 0 0 auto; display: inline-flex; align-items: center; height: 1.4em; color: var(--text-warning); }
.okit-model-bar .okit-model-bar-hint .okit-status-icon svg { width: var(--icon-xs); height: var(--icon-xs); }
.okit-model-bar .okit-model-bar-hint .okit-status-label { min-width: 0; overflow-wrap: anywhere; }
.okit-model-bar-refresh { flex: 0 0 auto; }
/* Tippfläche auf Mobil (44 px, das Symbol bleibt klein): gemessen 30 × 26 ohne diese Regel. */
.is-mobile button.clickable-icon.okit-model-bar-refresh { min-width: calc(var(--size-4-10) + var(--size-4-1)); min-height: calc(var(--size-4-10) + var(--size-4-1)); display: inline-flex; align-items: center; justify-content: center; }
.okit-model-bar-refresh:disabled { opacity: 0.4; cursor: not-allowed; }
.okit-model-bar-refresh svg { width: var(--icon-xs); height: var(--icon-xs); }
.okit-model-bar-refresh.is-loading svg { animation: okit-model-bar-spin 1s linear infinite; }
@keyframes okit-model-bar-spin { to { transform: rotate(360deg); } }
@media (prefers-reduced-motion: reduce) { .okit-model-bar-refresh.is-loading svg { animation: none; } .okit-model-bar-refresh.is-loading { opacity: 0.5; } }
.okit-model-bar .okit-thinking-control { flex: 0 0 auto; }
@container okit-model-bar (width < 340px) { .okit-model-bar .okit-thinking-control select { width: calc(var(--size-2-3) + var(--size-4-6) + 1.2em); min-width: 0; padding-inline: var(--size-2-3) var(--size-4-6); text-overflow: clip; } }
@container okit-model-bar (width < 200px) { .okit-model-bar-row { flex-wrap: wrap; } }
.okit-model-bar-status { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0; overflow: hidden; white-space: nowrap; }

.okit-print-host { position: fixed; left: -10000px; top: 0; width: 794px; height: 1123px; }

/* Kit: setting-body-host (obsidian-kit 0.117.0, SETTING_BODY_HOST_CSS) */
/* Der Wirt steht in der Kartengruppe wie eine Zeile: seitlicher Abstand und Trennlinie wie bei den Nachbarn. flow-root hält die Abstände der Kinder im Wirt. */
.setting-group .okit-setting-body:not(.setting-item) { display: flow-root; position: relative; padding-inline: var(--setting-items-padding-x); }
.setting-group .okit-setting-body:not(.setting-item):not(:first-child)::before {
  content: ""; position: absolute; top: calc(-1 * var(--border-width)); inset-inline: var(--setting-items-padding-x);
  border-top: var(--setting-items-divider-width) solid var(--setting-items-divider-color);
}
/* Eigene Zeilen im Block stehen schon eingerückt: ihr seitlicher Abstand entfällt, auch in einer Hülle. */
.setting-group .okit-setting-body:not(.setting-item) > * { --setting-items-padding-x: 0px; }
/* Eine Überschrift (setHeading) rückt Obsidian mit eigenem seitlichem Innenabstand ein, nicht über die Variable oben: ohne diese Regel stünde sie doppelt eingerückt (gemessen 318 statt 302 px, llm-endpoint-manager). */
.setting-group .okit-setting-body:not(.setting-item) .setting-item.setting-item-heading { padding-inline: 0; }
/* Anderer Inhalt bekommt oben und unten den Zeilenabstand; steht vorn oder hinten eine eigene Zeile, bringt sie ihn mit. */
.setting-group .okit-setting-body:not(.setting-item) > :first-child:not(.setting-item) { margin-top: var(--setting-items-padding-y); }
.setting-group .okit-setting-body:not(.setting-item) > :last-child:not(.setting-item) { margin-bottom: var(--setting-items-padding-y); }
.setting-group .okit-setting-body:not(.setting-item) > :first-child:not(.setting-item) > .setting-item:first-child { padding-top: 0; }
.setting-group .okit-setting-body:not(.setting-item) > :first-child:not(.setting-item) > .setting-item:first-child::before { content: none; }
.setting-group .okit-setting-body:not(.setting-item) > :last-child:not(.setting-item) > .setting-item:last-child { padding-bottom: 0; }
/* Eine geschlossene Klapp-Sektion (collapsibleSection) am Ende des Wirts: unter ihrer Überschrift steht nichts, die Linie trennte nur Leerraum ab. */
.setting-group .okit-setting-body:not(.setting-item) > .okit-collapsible.is-collapsed:last-child > .okit-collapsible-header { border-bottom: 0; }

/* Kit: settings-overview (SETTINGS_OVERVIEW_CSS, obsidian-kit 0.133.0) — die Warnzeile unter der Schwelle der Einstellungsseite. */
.okit-overview-warning .okit-status { font-size: var(--font-ui-medium); color: var(--text-normal); }
.okit-overview-jump { cursor: var(--cursor-link); }
.okit-overview-jump:focus-visible { box-shadow: 0 0 0 2px var(--background-modifier-border-focus); border-radius: var(--radius-s); }
.okit-overview-jump .setting-item-control { flex: 0 0 auto; gap: var(--size-4-2); }
.okit-overview-value { color: var(--text-muted); font-size: var(--font-ui-small); max-width: 9em; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.okit-overview-chevron { display: flex; color: var(--text-muted); }
.okit-overview-jump .okit-status-label { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0; overflow: hidden; white-space: nowrap; }
.setting-item.okit-overview-jump { align-items: center; }
.is-phone .modal .setting-item.okit-overview-jump { flex-direction: row; align-items: center; }
.is-phone .modal .setting-item.okit-overview-jump .setting-item-info { flex: 1 1 0; min-width: 0; }
.is-phone .modal .setting-item.okit-overview-jump .setting-item-control { width: auto; justify-content: flex-end; }
/* Kit: theme-settings (THEME_SETTINGS_CSS, obsidian-kit 0.133.0) — die Zeilen „Themen-Ordner“ und „Eigenes CSS“ mit ihren Warnzeilen; der Status-Indikator steht oben. */
.okit-theme-setting, .okit-theme-css-setting { flex-wrap: wrap; }
.okit-theme-setting > .setting-item-info { flex: 1 1 0; }
.okit-theme-setting > .setting-item-control { flex: 0 1 auto; }
.okit-theme-css-setting > .setting-item-control { flex: 1 1 100%; justify-content: flex-start; }
.okit-theme-css-textarea { width: 100%; min-height: 8em; font-family: var(--font-monospace); }
.okit-theme-warnings { flex: 1 1 100%; display: flex; flex-direction: column; gap: var(--size-4-1); margin-top: var(--size-4-1); }
.okit-theme-warnings:empty { display: none; }
.okit-theme-warning .okit-status-label { overflow-wrap: anywhere; }


/* Vorschau des Dateinamen-Schemas in den Einstellungen (Kit: SETTING_STATUS_CSS, src/obsidian/setting-status.ts) */
.okit-setting-status-host { flex-wrap: wrap; }
.okit-setting-status-host > .setting-item-info { flex: 1 1 0; }
.okit-setting-status { flex: 1 1 100%; display: flex; flex-direction: column; gap: var(--size-4-1); margin-top: var(--size-4-1); }
.okit-setting-status:empty { display: none; }
.okit-setting-status .okit-status-label { overflow-wrap: anywhere; }

/* Kit: print-frame (PRINT_FRAME_CSS) — der Rahmen des Druckdialogs; slide-deck baut seinen Rahmen mit deck-core, die Regel gehört zur Importmenge. */
.okit-print-frame {
  position: fixed;
  left: -9999px;
  top: 0;
  width: 1px;
  height: 1px;
  border: 0;
}
`;
