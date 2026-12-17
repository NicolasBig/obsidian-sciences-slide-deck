// vendored from obsidian-kit@0.159.2, src/apps/slide-deck/obsidian/generate-deck-view.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { Notice, TFile } from "obsidian";
import type { SlideDeckApp } from "./app";
import type { DeckGenInput } from "./app";
import { fetchEndpointContext } from "../../../kit-obsidian/backend-probe";
import { firstFreeName } from "../../../kit/filename-policy";
import type { EndpointConfig } from "../../../kit/endpoint_config";
import type { ModelContext } from "../../../kit/model-context";
import { frontmatterRange } from "../../../deck-core/pure/llm/deck-sanitize";
import { stripNoteFrontmatter } from "../../../deck-core/pure/llm/deck-prompt";
import { effectiveContext } from "../core/llm/model-info";
import { contextOverflow, estimateTokens } from "../../../kit/model-context";
import { MODE } from "../core/llm/request-params";
import type { GenState, GenerationHandle } from "../core/generate-deck";
import { getLang, t } from "../strings";
import { endpointStatusText } from "../../../kit-obsidian/endpoint-status-text";
import { buildModelBar, type ModelBar } from "../../../kit-obsidian/model-bar";
import { thinkingOffTexts } from "../../../kit-obsidian/thinking-control";
import { onLevelFor, thinkingFor, withThinkingLevel } from "../../../kit/sampling-profiles";
import { buildStatus, paintStatus, type StatusParts } from "../../../kit-obsidian/status-indicator";
import { buildStreamArea, type StreamArea } from "../../../kit-obsidian/stream-area";
import type { HubPanel } from "../../../kit-obsidian/hub";
import type { HubTabId } from "./hub-view";

/** A note "looks like a deck" if it has frontmatter with a theme: line and a body --- separator. */
function looksLikeDeck(md: string): boolean {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const range = frontmatterRange(lines);
  if (!range) return false;
  const hasTheme = lines.slice(1, range.end).some((l) => /^theme:\s/.test(l));
  const hasSep = lines.slice(range.end + 1).some((l) => l.trim() === "---");
  return hasTheme && hasSep;
}

/** Erzeugen-Panel im Hub (UI-STANDARD §8, `buildHubInto`) — generiert ein Deck aus der aktiven
 *  Notiz. Persistent: die Quelle ist die Notiz, die beim Klick auf "Erzeugen" aktiv war. Haengt
 *  am plugin-eigenen Generation-Handle, ueberlebt also einen Tab-Wechsel weg und zurueck.
 *  Rueckbau der ehemaligen `GenerateDeckView` (ItemView) — `onFileOpen` ersetzt den frueheren
 *  eigenen `active-leaf-change`-Listener, der Hub dispatcht ihn zentral an alle Panels. */
export class GeneratePanel implements HubPanel<HubTabId> {
  readonly id: HubTabId = "generate";
  get label(): string { return t("hub.tab.generate"); }
  readonly icon = "wand-2";

  private root!: HTMLElement;
  private endpoint: EndpointConfig | null = null;
  /** Die Kontextgrenze je (Endpunkt, Modell, Anbieter) fuer die Dauer eines Aufloesens: Aufbau, Endpunkt-Aufloesung und Modellzeile fragen sonst
   *  je einmal dasselbe (gemessen 2026-10-26: drei Anfragen je Oeffnen). `resolveEndpoint` leert sie; ein unbekanntes Ergebnis (`null`) bleibt nicht liegen. */
  private contextCache = new Map<string, Promise<ModelContext | null>>();
  private currentSource: TFile | null = null;
  private unsubscribe: (() => void) | null = null;
  private timer: number | null = null;
  private startedAt = 0;
  private starting = false;                     // guards start() across its first await (F1)
  private closed = false;                        // set on destroy so late callbacks bail (F2)
  private mode: "input" | "running" = "input";   // real view mode (F4)

  // input-state elements refreshed when the active note changes
  private sourceLabel?: HTMLElement;
  private existsBox?: HTMLElement;
  private deckHintEl?: HTMLElement;
  private warnEl?: HTMLElement;
  private genBtn?: HTMLButtonElement;
  private replace = true;
  private countSel?: HTMLSelectElement;
  private hintInput?: HTMLInputElement;
  private themeSel?: HTMLSelectElement;
  // Statuszeile und Modellzeile, damit `resolveEndpoint()` sie bei jedem Tab-Wechsel neu malen kann.
  private pingStatus?: StatusParts;
  private bar: ModelBar | null = null;
  private resolving = false;

  constructor(private plugin: SlideDeckApp) {}

  mount(container: HTMLElement): void {
    this.root = container;
    this.root.addClass("sd-gen-view");
    this.closed = false;
    if (this.plugin.activeGeneration) { this.renderRunning(this.plugin.activeGeneration); return; }
    void this.renderInput();
  }

  /** Der Hub dispatcht Datei-Wechsel zentral (ein `active-leaf-change`-Listener im Host-View
   *  statt je einem pro Panel) — nur im Eingabemodus relevant, eine laufende Generierung
   *  haengt nicht an der aktiven Notiz. */
  /** Tab „generate“ wird sichtbar: den Endpunkt neu aufloesen, damit ein inzwischen eingerichteter
   *  Endpunkt ohne Schliessen des Hub-Blatts greift. Der erste Aufbau loest selbst auf (`resolving`). */
  onShow(): void { if (this.mode === "input" && this.sourceLabel) void this.resolveEndpoint(); }

  onFileOpen(): void { if (this.mode === "input") this.refreshSourceBits(); }

  /** Befehl `generate-deck-now` (UI-STANDARD §11 Nr. 3): derselbe Lauf wie der Knopf „Erzeugen“, mit der aktiven Notiz und den Werten des Panels.
   *  Wartet den ersten Aufbau und die Auflösung des Endpunkts ab (höchstens 10 s). Liegt schon ein Deck vor, startet der Befehl nicht: die Wahl
   *  „Ersetzen“ oder „Kopie“ trifft der Nutzer im Panel, ein Befehl ersetzt nichts ungefragt. Ohne Endpunkt, Modell oder Quelle nennt eine Notice den Grund. */
  async runNow(): Promise<void> {
    for (let i = 0; i < 100 && this.mode === "input" && (this.resolving || !this.genBtn); i++) await new Promise((r) => window.setTimeout(r, 100));
    if (this.mode !== "input" || this.plugin.activeGeneration) return;
    this.refreshSourceBits();
    if (this.currentSource && this.existsAt(`${this.targetBase(this.currentSource)}.md`)) { new Notice(t("deck.now.exists")); return; }
    if (this.genBtn && !this.genBtn.disabled) { await this.start(); return; }
    new Notice(this.warnEl?.getText() || t("deck.now.notReady"));
  }

  destroy(): void {
    this.closed = true;
    this.destroyBar();
    this.unsubscribe?.(); this.unsubscribe = null;
    if (this.timer != null) { window.clearInterval(this.timer); this.timer = null; }
    this.root?.empty();
  }

  private targetBase(file: TFile): string {
    const parentPath = file.parent?.path ?? "";
    const dir = parentPath && parentPath !== "/" ? `${parentPath}/` : "";
    return `${dir}${file.basename} — Deck`;
  }
  private existsAt(p: string): boolean { return this.plugin.app.vault.getFileByPath(p) !== null; }
  /** Das Modell, das ein Lauf jetzt mitschickt: Wahl der Modellzeile, sonst das der Quelle (Kit-Vertrag `modelInUse`). */
  private model(): string { return this.plugin.llm.modelInUse(); }
  /** Die Zeile gibt sich nicht selbst frei: vor jedem Neuaufbau des Inhalts abmelden. */
  private destroyBar(): void { this.bar?.destroy(); this.bar = null; }
  private updateEnabled(): void { if (this.genBtn) this.genBtn.disabled = !this.endpoint || !this.model() || !this.currentSource; }

  private async renderInput(): Promise<void> {
    const contentEl = this.root;
    this.mode = "input";
    this.destroyBar();
    contentEl.empty();

    const ping = this.pingStatus = buildStatus(contentEl, "sd-gen-status");
    paintStatus(ping, "checking", t("deck.settings.endpoint.probing"));

    this.sourceLabel = contentEl.createDiv({ cls: "sd-gen-source-label" });

    const countRow = contentEl.createDiv({ cls: "sd-gen-row" });
    countRow.createEl("label", { text: t("deck.modal.slideCount") });
    this.countSel = countRow.createEl("select");
    this.countSel.createEl("option", { value: "auto", text: t("deck.modal.auto") });
    for (const n of [3, 5, 6, 8, 10, 12]) this.countSel.createEl("option", { value: String(n), text: String(n) });

    this.bar = this.buildModelRow(contentEl.createDiv({ cls: "sd-gen-row sd-gen-model" }));

    const hintRow = contentEl.createDiv({ cls: "sd-gen-row" });
    hintRow.createEl("label", { text: t("deck.modal.hint") });
    this.hintInput = hintRow.createEl("input", { type: "text" });
    this.hintInput.placeholder = t("deck.modal.hintPlaceholder");
    this.hintInput.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); void this.start(); } });

    const themeRow = contentEl.createDiv({ cls: "sd-gen-row" });
    themeRow.createEl("label", { text: t("deck.modal.theme") });
    this.themeSel = themeRow.createEl("select");
    for (const e of this.plugin.themeStore.getThemes()) this.themeSel.createEl("option", { value: e.key, text: e.label ?? e.key });
    // Resolve through the theme store — a legacy/alias/unknown persisted default (or a stale
    // 0.4.x key that slipped past the settings migration) must still land on a real <option>.
    this.themeSel.value = this.plugin.themeStore.resolve(this.plugin.settings.defaultTheme).key;

    this.existsBox = contentEl.createDiv();
    this.deckHintEl = contentEl.createDiv({ cls: "sd-gen-hint" });
    this.warnEl = contentEl.createDiv({ cls: "sd-gen-hint" });

    const cta = contentEl.createDiv({ cls: "sd-gen-cta" });
    this.genBtn = cta.createEl("button", { cls: "mod-cta", text: t("deck.modal.generate") });
    this.genBtn.addEventListener("click", () => void this.start());

    this.refreshSourceBits();

    await this.resolveEndpoint();
  }

  /** Resolve endpoint + ping + models. Laeuft beim Aufbau und bei jedem Sichtbarwerden des Tabs
   *  (ein im Hintergrund eingerichteter Endpunkt soll ohne Neuoeffnen greifen). */
  private async resolveEndpoint(): Promise<void> {
    const ping = this.pingStatus;
    if (this.resolving || !ping) return;
    this.resolving = true;
    this.contextCache.clear();
    try {
      const source = await this.plugin.llm.resolve();
      this.endpoint = source.config;
      if (this.closed) return;
      // Das Kit weiss nicht, wann sich der Endpunkt aendert: die Modellzeile zeichnet sich hier neu (Liste, Familie, Sperre).
      void this.bar?.refresh();
      if (!this.endpoint) {
        // No resolved endpoint → nothing left to probe() for a kind; "unknown" carries the
        // shared error visual (circle-x/is-error) while the label stays the specific,
        // actionable message instead of the generic "not reachable" klartext.
        paintStatus(ping, "error", t("deck.modal.noEndpoint"));
        this.warnEl?.setText(t("deck.modal.noEndpoint"));
      } else {
        if (this.warnEl?.textContent === t("deck.modal.noEndpoint")) this.warnEl.setText("");
        // One request answers both questions: the model list of the resolved endpoint, and — by its
        // answer — whether it is reachable. The finer diagnosis (key refused, wrong path, ...) lives in
        // the settings, next to the endpoint row.
        const { reachable } = await this.plugin.llm.models();
        if (this.closed) return;
        const kind = reachable ? "ok" : "unknown";
        const label = endpointStatusText(kind, { lang: getLang() });
        paintStatus(ping, kind === "ok" ? "ok" : "error", `${this.endpoint.url} — ${label}`);
      }
      this.updateEnabled();
      // Endpoint is only known now → re-run the source check so the context-overflow warning
      // can actually fire on first open (F3: the earlier refreshSourceBits ran with endpoint null).
      if (this.currentSource) void this.checkSourceAsync(this.currentSource);
    } finally { this.resolving = false; }
  }

  /** Die Modellzeile des Kits (`buildModelBar`, UI-STANDARD §8): Modelle des aktiven Endpunkts, Automatisch, Neu laden, Denk-Steuerung.
   *  Die Wahl gilt wie im Einstellungs-Tab (`llm.setModel`); ein Wechsel rechnet die Kontext-Warnung neu, denn die Grenze haengt am Modell. */
  private buildModelRow(host: HTMLElement): ModelBar {
    const llm = this.plugin.llm;
    return buildModelBar({
      app: this.plugin.app,
      containerEl: host,
      llm,
      label: t("deck.modal.model"),
      strings: { lang: getLang() },
      // Zwei Fenster, ein Lauf: laeuft schon eine Erzeugung, bleibt die Zeile gesperrt (im Lauf-Modus gibt es sie ohnehin nicht).
      disabled: () => this.plugin.activeGeneration !== null,
      onChange: () => {
        this.updateEnabled();
        if (this.currentSource) void this.checkSourceAsync(this.currentSource);
      },
      thinking: {
        family: () => llm.source().family,
        backend: () => llm.source().backend,
        current: () => thinkingFor(this.plugin.settings.request, MODE),
        onLevel: () => onLevelFor(this.plugin.settings.request, MODE),
        setLevel: async (level) => {
          this.plugin.settings.request = withThinkingLevel(this.plugin.settings.request, MODE, level);
          await this.plugin.saveSettings();
        },
        levelPicker: () => false,
        strings: {
          button: (level) => (level === "off" ? t("deck.thinking.off") : t("deck.thinking.on")),
          // „Aus“ nicht moeglich (Claude, gpt-oss, gemma 4 auf LM Studio): Beschriftung und Hinweis aus dem Kit.
          offNotPossible: thinkingOffTexts(getLang()),
          level: (level) => t(`deck.thinking.level.${level}`),
          pickerLabel: t("deck.thinking.picker"),
        },
      },
    });
  }

  /** Update the source-note-dependent widgets (label, replace choice, deck hint, context warn). */
  private refreshSourceBits(): void {
    const active = this.plugin.app.workspace.getActiveFile();
    this.currentSource = active && active.extension === "md" ? active : null;
    if (!this.sourceLabel || !this.existsBox || !this.deckHintEl) return;
    this.existsBox.empty();
    this.deckHintEl.setText("");
    // Clear a stale context-overflow warning; keep a "no endpoint" message (only set when endpoint is null).
    if (this.endpoint) this.warnEl?.setText("");
    this.replace = true;

    if (!this.currentSource) { this.sourceLabel.setText(t("preview.hint")); this.updateEnabled(); return; }
    this.sourceLabel.setText(`${this.currentSource.basename}`);

    if (this.existsAt(`${this.targetBase(this.currentSource)}.md`)) {
      const box = this.existsBox.createDiv({ cls: "sd-gen-exists" });
      box.createEl("p", { text: t("deck.modal.existsLabel") });
      const rep = box.createEl("label", { cls: "sd-collide-opt" }); const repRadio = rep.createEl("input", { type: "radio" }); repRadio.name = "sd-collide"; repRadio.checked = true; rep.createSpan({ text: t("deck.modal.existsReplace") });
      const cop = box.createEl("label", { cls: "sd-collide-opt" }); const copRadio = cop.createEl("input", { type: "radio" }); copRadio.name = "sd-collide"; cop.createSpan({ text: t("deck.modal.existsCopy") });
      repRadio.addEventListener("change", () => { this.replace = true; });
      copRadio.addEventListener("change", () => { this.replace = false; });
    }
    void this.checkSourceAsync(this.currentSource);
    this.updateEnabled();
  }

  private contextOf(endpoint: EndpointConfig, model: string, provider: "anthropic" | undefined): Promise<ModelContext | null> {
    const key = `${endpoint.url}\n${model}\n${provider ?? ""}`;
    const hit = this.contextCache.get(key);
    if (hit) return hit;
    const fresh = fetchEndpointContext(endpoint.url, model, endpoint.apiKey, { provider, allowInsecureHttp: endpoint.allowInsecureHttp });
    this.contextCache.set(key, fresh);
    void fresh.then((ctx) => { if (ctx === null && this.contextCache.get(key) === fresh) this.contextCache.delete(key); });
    return fresh;
  }

  /** Deck-lookalike hint + context-length warning (needs a vault read + optional model probe). */
  private async checkSourceAsync(file: TFile): Promise<void> {
    const raw = await this.plugin.app.vault.read(file);
    if (this.currentSource !== file) return; // switched away while reading
    if (this.deckHintEl && looksLikeDeck(raw)) this.deckHintEl.setText(t("deck.modal.sourceIsDeck"));
    if (!this.endpoint || !this.warnEl) return;
    const body = stripNoteFrontmatter(raw);
    // Claude beantwortet die Grenze ueber die Models-API (`max_input_tokens`, `x-api-key`): der Aufrufer kennt den Transport des aufgeloesten Eintrags
    // (`source().transport`, seit Kit 0.73.0), die Kit-Huelle raet ihn nicht. Das `backend` ist nur ein Hinweis des Managers und kann bei einem
    // Eintrag abweichen.
    const provider = this.plugin.llm.source().transport === "anthropic" ? ("anthropic" as const) : undefined;
    const ctx = await this.contextOf(this.endpoint, this.model(), provider);
    if (this.currentSource !== file) return;
    const limit = effectiveContext(ctx) ?? undefined;
    // Gemessen wird, was wirklich gesendet wird (Kit-Standard `model-context`): die Zeichen aller Nachrichten, einmal geschätzt, ohne pauschalen Zuschlag;
    // `max_tokens` zählt als Reserve, weil die ganze Antwort auch noch passen muss. Bei unbekannter Grenze gibt es keine Warnung.
    const slideTarget: number | "auto" = !this.countSel || this.countSel.value === "auto" ? "auto" : Number(this.countSel.value);
    const sentChars = this.plugin.deckMessages(body, slideTarget, this.hintInput?.value ?? "").reduce((n, m) => n + m.content.length, 0);
    const inputTokens = estimateTokens(sentChars, "cautious");
    if (contextOverflow(inputTokens, limit, this.plugin.settings.llmMaxTokens) !== null) {
      this.warnEl.setText(t("deck.modal.contextWarn", inputTokens, limit != null ? String(limit) : "?"));
    } else {
      this.warnEl.setText("");
    }
  }

  private async start(): Promise<void> {
    // Non-reentrant across the await: `starting` closes the TOCTOU window before startDeckGeneration
    // sets activeGeneration (F1 — key-repeat Enter / Enter+click could otherwise spawn two runs).
    if (this.plugin.activeGeneration || this.starting) return;
    if (!this.endpoint || !this.model() || !this.currentSource) return;
    if (!this.countSel || !this.hintInput || !this.themeSel) return;
    this.starting = true;
    try {
      const source = this.currentSource;
      const raw = await this.plugin.app.vault.read(source);
      const body = stripNoteFrontmatter(raw);
      const slideTarget: number | "auto" = this.countSel.value === "auto" ? "auto" : Number(this.countSel.value);
      let targetPath = `${this.targetBase(source)}.md`;
      if (!this.replace) targetPath = firstFreeName(targetPath, "file", (p) => this.existsAt(p));
      const input: DeckGenInput = {
        sourceBody: body, slideTarget, hint: this.hintInput.value, themeKey: this.themeSel.value,
        model: this.model(), targetPath, replace: this.replace,
        sourceLink: `[[${source.basename}]]`,
      };
      const handle = this.plugin.startDeckGeneration(input);
      this.renderRunning(handle);
    } finally { this.starting = false; }
  }

  private renderRunning(handle: GenerationHandle): void {
    const contentEl = this.root;
    this.mode = "running";
    // Restore the "at most one live timer/subscription" invariant before wiring new ones.
    this.unsubscribe?.(); this.unsubscribe = null;
    if (this.timer != null) { window.clearInterval(this.timer); this.timer = null; }
    this.destroyBar();
    contentEl.empty();
    this.startedAt = handle.startedAt; // reattach-stable (F6): real start, not now

    const head = contentEl.createDiv({ cls: "sd-gen-running" });
    const phaseEl = head.createSpan({ cls: "sd-gen-phase", text: t("deck.modal.generating") });
    const elapsedEl = head.createSpan({ cls: "sd-gen-elapsed" });

    // Streaming-Antwortbereich aus dem Kit (UI-STANDARD §8, buildStreamArea). Bauart 3
    // (Pull per subscribe(snapshot)): der Snapshot bleibt die Wahrheit, area.setReasoning/
    // setTail werden je Snapshot einfach neu gesetzt — kein Token-Callback, kein StableWriter
    // (der ist nur fuer die Push-Bauart mit Markdown-Anspruch gedacht).
    // Verhaltenswechsel gegenueber dem Eigenbau: der Gedankenblock steht waehrend des Streams
    // offen (reasoningOpen: true), und der Scroll folgt nur, wenn der Leser ohnehin unten steht
    // (area.followTail() statt bedingungslosem Ans-Ende-Setzen).
    const area: StreamArea = buildStreamArea(contentEl, {
      strings: { reasoning: t("deck.modal.reasoning") },
      cls: "sd-gen-stream",
      reasoningOpen: true,
    });

    const cta = contentEl.createDiv({ cls: "sd-gen-cta" });
    cta.createEl("button", { cls: "mod-warning", text: t("deck.modal.stop") }).addEventListener("click", () => handle.abort());

    const stopTimer = (): void => { if (this.timer != null) { window.clearInterval(this.timer); this.timer = null; } };
    const render = (s: GenState): void => {
      phaseEl.setText(s.phase === "retrying" ? t("deck.modal.attempt", s.attempt) : s.phase === "error" ? (s.error ?? "") : t("deck.modal.generating"));
      if (s.reasoning !== "") area.setReasoning(s.reasoning.slice(-4000));
      area.setTail(s.content.slice(-1200));
      area.followTail();
      if (s.phase === "error") stopTimer();
    };
    render(handle.snapshot());
    this.unsubscribe = handle.subscribe(render);
    this.timer = window.setInterval(() => { elapsedEl.setText(t("deck.modal.elapsed", Math.round((Date.now() - this.startedAt) / 1000))); }, 500);

    void handle.done.then(
      (r) => {
        stopTimer();
        if (this.closed) return; // panel was destroyed mid-run; do not touch DOM or re-ping (F2)
        if (r.status === "ok" || r.status === "aborted") { void this.renderInput(); return; }
        // fatal: keep the error text visible; offer a fresh start.
        cta.empty();
        cta.createEl("button", { cls: "mod-cta", text: t("deck.modal.generate") }).addEventListener("click", () => void this.renderInput());
      },
      () => stopTimer(),
    );
  }
}
