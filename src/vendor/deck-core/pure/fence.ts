// Slide Deck HTML: fenced code blocks as CommonMark reads them, shared by everything that must not split or
// read markers inside code (slide separators, position markers, speaker notes, the slide gallery).
// ponytail: indentation is not limited to 3 spaces, so a fence in a nested list item still counts;
// a ``` line inside a 4-space indented code block is therefore still taken for a fence.

const FENCE_LINE_RE = /^\s*(`{3,}|~{3,})(.*)$/;

/** The fence still open after `line` ("" when outside code), given the one open before it (`open`).
 *  A fence closes only with the same character, at least as long, and nothing else on the line; a backtick
 *  line whose rest holds a backtick (```` ```x``` ````) is inline code, not a fence. */
export function nextFence(line: string, open: string): string {
  const m = FENCE_LINE_RE.exec(line);
  if (!m) return open;
  const [, marker, rest] = m;
  if (open) return marker[0] === open[0] && marker.length >= open.length && rest.trim() === "" ? "" : open;
  return marker[0] === "`" && rest.includes("`") ? "" : marker;
}

/** Is `line` a fence line (opening or closing) given the fence open before it? */
export function isFenceLine(line: string, open: string): boolean {
  return nextFence(line, open) !== open;
}

/** Index of the line closing a frontmatter that opens on line 0 (`---`, or `...` as YAML allows; trailing
 *  spaces ignored), or -1 when there is no frontmatter. */
export function frontmatterEnd(lines: string[]): number {
  if (lines[0]?.trimEnd() !== "---") return -1;
  return lines.findIndex((l, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(l));
}

/** Is an HTML comment still open after `line`, given whether one was open before it? (`<!--` … `-->` may span
 *  lines; a `---` inside a commented-out block is not a slide separator.) */
export function nextComment(line: string, open: boolean): boolean {
  const code = line.replace(/`[^`]*`/g, (m) => " ".repeat(m.length));   // `<!--` written as inline code opens nothing
  let at = 0;
  for (;;) {
    const k = open ? code.indexOf("-->", at) : code.indexOf("<!--", at);
    if (k < 0) return open;
    at = k + (open ? 3 : 4);
    open = !open;
  }
}
