// vendored from obsidian-kit@0.159.2, src/apps/slide-deck/core/generate-deck.ts — do not hand-edit; re-vendor via tools/sync-kit.sh
import { extractDeckMarkdown, setDeckTheme, setDeckSource, setDeckModel, hoistDeckSlots } from "../../../deck-core/pure/llm/deck-sanitize";
import { neutralizeRemoteResources } from "../../../kit/safe-markdown";
import { secondPassDeck } from "./deck-second-pass";
import { validateDeckOutput } from "../../../deck-core/pure/llm/deck-validate";
import type { ChatMessage } from "../../../deck-core/pure/llm/deck-prompt";
import { buildRetryMessages } from "../../../kit/answer-retry";
import type { DeckClient } from "../obsidian/llm-client";
import { isTruncated } from "../../../kit/sampling-profiles";

export type GenPhase = "running" | "retrying" | "done" | "error" | "aborted";
export interface GenState { phase: GenPhase; attempt: number; content: string; reasoning: string; error?: string }

export interface GenerateDeps {
  client: DeckClient;
  messages: ChatMessage[];
  themeKey: string;
  sourceLink?: string; // optional "[[Note]]" backlink written into the deck frontmatter
  model?: string; // optional model id recorded as a `model:` frontmatter line
  signal: AbortSignal;
  /** Dokument ohne Browsing-Kontext fuer die zweite Schicht (`new DOMParser().parseFromString(html, "text/html")`). */
  parseHtml: (html: string) => Document;
  /** Nur fuer Tests: ersetzt die Folien-Entschaerfung der zweiten Schicht. */
  neutralizeSlide?: (markdown: string) => string;
  onState: (s: GenState) => void;
}
export interface GenerateResult { status: "ok" | "fatal" | "aborted"; markdown?: string; incomplete?: boolean; error?: string; usedFallback?: boolean; kind?: "server" | "format" | "remote";
  /** Folien (1-basiert), die die zweite Schicht als Text gespeichert hat, weil die erste eine Fernquelle uebersah. */
  sanitizedSlides?: number[] }

const MAX_RUNS = 2;
/** Was das Modell bei der Rueckfrage zuletzt liest (nach dem Grund, den `buildRetryMessages` nennt). */
const RETRY_INSTRUCTION = "Output ONLY the deck markdown, starting with the frontmatter block.";
/** Das Echo der schlechten Antwort ist auf den Anfang gekuerzt. Grund (abgeleitet, nicht gemessen): `validateDeckOutput` meldet nur "empty output"
 *  und "0 slides after sanitizing", also eine Antwort ohne verwertbare Folie; was dem Modell fehlt, steht im Kopf (Frontmatter, erste Zeilen), und
 *  eine ausufernde Fehlantwort wuerde sonst den Kontext der Rueckfrage fuellen. */
const RETRY_MAX_ECHO = 2000;

/** stream → sanitize → setDeckTheme → validate, with at most one retry on a format-fatal result.
 *  An envelope/server error returns fatal immediately (no retry — deterministic server state).
 *  Hard cap: MAX_RUNS total generation calls. Returns the deck markdown; the caller writes the note. */
export async function runGenerateDeck(deps: GenerateDeps): Promise<GenerateResult> {
  let messages = deps.messages;
  let lastReason = "invalid output";
  for (let attempt = 1; attempt <= MAX_RUNS; attempt++) {
    const phase: GenPhase = attempt === 1 ? "running" : "retrying";
    const acc = { content: "", reasoning: "" };
    deps.onState({ phase, attempt, content: "", reasoning: "" });
    let finishReason: string | undefined;
    let usedFallback = false;
    try {
      const r = await deps.client.generate(
        messages,
        (c) => { acc.content += c; deps.onState({ phase, attempt, content: acc.content, reasoning: acc.reasoning }); },
        (rs) => { acc.reasoning += rs; deps.onState({ phase, attempt, content: acc.content, reasoning: acc.reasoning }); },
        deps.signal,
        // Gemma 4 ohne Oeffner: der bisher gezeigte Text war Denken (es steht im Ergebnis unter `reasoning`).
        () => { acc.content = ""; deps.onState({ phase, attempt, content: "", reasoning: acc.reasoning }); },
      );
      finishReason = r.finishReason;
      usedFallback = r.usedFallback;
      acc.content = r.content; acc.reasoning = r.reasoning;
    } catch (e) {
      if ((e as { name?: string }).name === "AbortError") return { status: "aborted" };
      return { status: "fatal", error: (e as Error).message, kind: "server" };
    }

    // Die Antwort traegt wiederhergestellte Originale (umkehrbare Schwaerzung): ein Platzhalter in einer
    // Bild-URL, einem `<img>` oder einem `url()` liesse das Geheimnis beim Rendern hinausgehen. Nur Fernquellen
    // und Prozessor-Fences werden entschaerft; Fences, Direktiven und lokale Embeds bleiben (text-basiert, keine Garantie).
    let themed = hoistDeckSlots(setDeckTheme(neutralizeRemoteResources(extractDeckMarkdown(acc.content)), deps.themeKey));
    if (deps.sourceLink) themed = setDeckSource(themed, deps.sourceLink);
    if (deps.model) themed = setDeckModel(themed, deps.model);
    // Zweite Schicht: die Regex-Schicht oben ist nie ganz dicht. Jede Folie wird inert gerendert und per DOM
    // geprueft; ein Fund ersetzt NUR diese Folie durch Text. Bleibt einer, wird nicht geschrieben (kein Retry:
    // ein zweiter Lauf wuerde dieselbe Quelle nur neu wuerfeln).
    const second = secondPassDeck(themed, { parseHtml: deps.parseHtml, neutralizeSlide: deps.neutralizeSlide });
    if (second.remaining.length > 0) {
      const where = second.remaining.map((f) => `${f.slide}: <${f.tag} ${f.attr}>`).join(", ");
      deps.onState({ phase: "error", attempt, content: "", reasoning: "", error: where });
      return { status: "fatal", error: where, kind: "remote" };
    }
    themed = second.markdown;
    const validation = validateDeckOutput(themed);
    if (!validation.fatal) {
      deps.onState({ phase: "done", attempt, content: acc.content, reasoning: acc.reasoning });
      return { status: "ok", markdown: themed, incomplete: isTruncated(finishReason), usedFallback, sanitizedSlides: second.replaced };
    }
    lastReason = validation.fatal;
    if (attempt < MAX_RUNS) messages = buildRetryMessages(deps.messages, acc.content, validation.fatal, RETRY_INSTRUCTION, { maxEcho: RETRY_MAX_ECHO });
  }
  deps.onState({ phase: "error", attempt: MAX_RUNS, content: "", reasoning: "", error: lastReason });
  return { status: "fatal", error: lastReason, kind: "format" };
}

/** A live generation the modal can attach to. Survives modal close (Close ≠ Abort). */
export interface GenerationHandle {
  snapshot(): GenState;
  subscribe(fn: (s: GenState) => void): () => void;
  abort(): void;
  readonly done: Promise<GenerateResult>;
  readonly targetLabel: string;
  readonly startedAt: number; // ms epoch of generation start (for a reattach-stable elapsed clock)
}
