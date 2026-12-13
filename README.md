# Slide Deck

> 🇬🇧 English · [🇩🇪 Deutsch](https://github.com/johannes-kaindl/slide-deck/blob/main/README.de.md)

Turn a Markdown note into a slide deck and export it to PDF or a PNG image series, with live readability checks.

[![License: AGPL-3.0](https://img.shields.io/badge/License-AGPL--3.0-blue.svg)](https://github.com/johannes-kaindl/slide-deck/blob/main/LICENSE) [![Release](https://img.shields.io/github/v/release/johannes-kaindl/slide-deck?label=release)](https://github.com/johannes-kaindl/slide-deck/releases) [![Docs: CC BY-SA 4.0](https://img.shields.io/badge/docs-CC%20BY--SA%204.0-lightgrey.svg)](https://github.com/johannes-kaindl/slide-deck/blob/main/LICENSE-DOCS) [![Platform: Desktop + Mobile](https://img.shields.io/badge/Platform-Desktop%20%2B%20Mobile-blue.svg)](https://github.com/johannes-kaindl/slide-deck/blob/main/manifest.json)

<img width="820" alt="A two-column slide in the kami theme: a bullet list with inline code and KaTeX math on the left, a bar chart filling the right column" src="https://raw.githubusercontent.com/johannes-kaindl/slide-deck/main/docs/images/hero.png">


## Features

- **Theme isolation** — slides render inside a sandboxed iframe, so the active Obsidian theme never leaks into the preview or the exports. A deck looks identical regardless of the vault theme.
- **Nine built-in themes** — the Nordstern set: `kami` 紙 (light, default), `kogane` 黄金 (dark), `sumi` 墨 (true-black, high-contrast), `kairo` 回路 (dark, cyan), `kurenai` 紅 (dark, red); plus the `crimson` 紅 family in four modes (`crimson-dark`, `crimson-dark-lc`, `crimson-light`, `crimson-light-lc`), which adds a serif display face over a mono body and a faint scanline the low-contrast modes dim. Selected per deck via the `theme:` frontmatter key; each carries a matching code-highlight and Mermaid theme. Legacy 0.4.x keys (`default`, `dark`, `serif`, `high-contrast`) still work — they resolve silently to their Nordstern successor.
- **Live theme switcher** — the preview toolbar has a theme dropdown for ephemeral try-on, a source label (`from frontmatter` / `from default` / `● unsaved`) that shows where the active theme comes from, and a **Set** button that writes `theme:` directly into the note's frontmatter. Frontmatter is the source of truth; the Settings default applies only to notes without a `theme:` key.
- **User themes** — drop `.css` files into a configurable themes folder (default `Slide-Deck-Themes/`); the frontmatter `theme:` value is the filename without the `.css` extension. Each file is a `--sd-*` token block with optional extra CSS on top of the plugin's design system (type scale, spacing, rhythm) — a 7-token theme already looks finished; user themes inherit the `kami` theme's code-highlight and Mermaid styles unless overridden. See the [theming guide](https://github.com/johannes-kaindl/slide-deck/blob/main/docs/themes/THEMING-GUIDE.md). The Settings tab shows all valid theme keys live.
- **Theme import/export** — an **Open in Finder** button reveals the themes folder so you can drop files in; **Export theme as .css** writes any theme as an editable `.css` starting point; a toggle hides the themes folder in Obsidian's file explorer.
- **Twelve per-slide templates** — `default`, `title`, `section`, `quote`, `image-focus`, `two-column`, `columns-3`, `stat`, `cover-image`, `agenda`, `threads`, `closing` — set per slide with a layout directive (an HTML comment); columns are separated by a column directive, and in multi-column templates the leading heading spans all columns. See the [layout guide](https://github.com/johannes-kaindl/slide-deck/blob/main/docs/layouts.md).
- **Combinable density modifiers** — add `compact` (tighter type) or `code-heavy` (smaller code) to any template in the same layout directive.
- **Smart layout inference** — with no explicit directive, the layout is inferred from content shape: a lone heading becomes `section`, a lone block quote becomes `quote`, a lone image or diagram becomes `image-focus`, and column splits pick `two-column` / `columns-3`. An explicit layout directive always wins.
- **Deck slots** — `header:`, `footer:`, and `paginate:` frontmatter keys render as floating corner slots on every slide (pagination shows `n / N`).
- **Media that fills and centers** — block images and Mermaid diagrams occupy the available space, horizontally and vertically centered and scaled to fit (`object-fit: contain`), for both Obsidian embeds (`![[…]]`) and standard Markdown images.
- **Sparse slides compose vertically** — slides with little content are vertically centered instead of clinging to the top.
- **Markdown notes → slides** — separate slides with a line containing only `---`; YAML frontmatter controls theme, aspect ratio, and font floor per note.
- **Live preview pane** — renders the current note as a slide deck in a side panel, scaled to pane width, with a click-to-source link on overflow warnings.
- **Fit-or-warn readability** — each slide auto-scales content down to a configurable legibility floor (`minFontPx`); slides that would need smaller text are flagged as overflowing instead of becoming unreadable.
- **Custom CSS** — an optional CSS snippet in Settings is appended to the deck styles in both preview and exports, for branding or tweaks.
- **PDF export** — renders all slides at their native resolution; on desktop, writes the PDF file straight into the export folder, no print dialog; on mobile (iOS/iPadOS), hands a self-contained HTML file to the share sheet so you can print or share to PDF from there.
- **PNG image-series export** — captures each slide via `modern-screenshot` and writes numbered PNGs into a configurable export folder (Settings, default `Slide-Deck-Export/`); typographically accurate inter-word spacing.
- **Mobile support** — runs on iOS/iPadOS (Obsidian Mobile); all desktop-only APIs are platform-guarded.
- **KaTeX math** — inline and display math (`$…$` / `$$…$$`) rendered by KaTeX.
- **Code highlighting** — fenced code blocks highlighted by highlight.js, per-theme.
- **Accessible callouts** — Obsidian-style `> [!note]`, `[!warning]`, `[!danger]`, `[!tip]`, `[!info]` blocks rendered with redundant coding: border color + geometric shape + visible label word (not color-only; satisfies WCAG 1.4.1).
- **Mermaid diagrams** — fenced ` ```mermaid ``` ` blocks rendered as SVG, per-theme.
- **Bar charts** — a ` ```bars ``` ` block with one `Label | Value` line per bar (optionally `| variant`) draws horizontal bars scaled to the largest value; the value shows as written. Numbers are read the German way (`1.234,5`); an ambiguous `1.234` is read as 1234 and flagged as a slide warning, as is a value that is not a number. Static for now, no animation.
- **EN/DE interface** — all UI strings follow Obsidian's language setting (English canonical, German supported).
- **Image slots** (desktop, requires [local-image-generator](https://github.com/johannes-kaindl/local-image-generator)) — a `slide-image` code block renders as a card with a generate button; on click it calls the neighbor plugin to produce and save an image, then replaces itself with a normal embed plus a prompt comment for re-rolling later.

## Screenshots

**The note and its projection.** The deck renders in a side panel and carries the toolbar: theme picker, where the active theme comes from, and the two export paths.

<img width="820" alt="Obsidian with the note on the left and the Slide Deck preview on the right, showing the theme picker, the from-frontmatter source label, PDF and image export buttons, and slides with a running header and page indicator" src="https://raw.githubusercontent.com/johannes-kaindl/slide-deck/main/docs/images/preview-pane.png">

**Nine built-in themes.** The same slide in each — only colour, type and accent change; the structure is theme-independent.

<img width="820" alt="A three-by-three grid showing the same slide rendered in all nine built-in themes: kami, kogane, sumi, kairo, kurenai, crimson-dark, crimson-dark-lc, crimson-light and crimson-light-lc" src="https://raw.githubusercontent.com/johannes-kaindl/slide-deck/main/docs/images/themes.png">

**Twelve per-slide templates.** Set one with a layout directive, or let the layout be inferred from the slide's shape. The grid shows the nine general ones; `agenda`, `threads` and `closing` follow below and are described in the layout guide.

<img width="820" alt="A three-by-three grid of the nine slide templates: title, section, quote, image-focus, two-column, columns-3, stat, cover-image and default" src="https://raw.githubusercontent.com/johannes-kaindl/slide-deck/main/docs/images/layouts.png">

<img width="820" alt="The three Traces layouts side by side: agenda with numbered items and durations, threads with four cards, closing with a headline and two links" src="https://raw.githubusercontent.com/johannes-kaindl/slide-deck/main/docs/images/layouts-traces.png">

**Fit-or-warn.** A slide that would need text below the legibility floor is flagged in the preview instead of being silently clipped.

<img width="820" alt="The preview pane showing the warning: slide 1 content overflows at the legibility floor, condense this slide, above the slide marked with a red bar" src="https://raw.githubusercontent.com/johannes-kaindl/slide-deck/main/docs/images/overflow-warning.png">

**Accessible callouts.** Meaning is carried three ways at once — border colour, geometric shape, and a visible label word.

<img width="820" alt="A slide showing all five callout types (note, tip, info, warning, danger), each with a coloured border, a distinct symbol and a label word" src="https://raw.githubusercontent.com/johannes-kaindl/slide-deck/main/docs/images/callouts.png">

**Settings.** The tab lists every valid `theme:` value live, including themes you drop into the themes folder yourself.

<a href="https://raw.githubusercontent.com/johannes-kaindl/slide-deck/main/docs/images/settings.png"><img width="380" alt="The Slide Deck settings tab, showing the default theme picker, the list of all nine valid theme keys, the legibility floor, export and themes folders, and the local AI endpoint section" src="https://raw.githubusercontent.com/johannes-kaindl/slide-deck/main/docs/images/thumbs/settings.png"></a>

<sub>Click the preview for the full-resolution image.</sub>

## Requirements

- **Obsidian ≥ 1.15.1** (`minAppVersion`). API keys live in Obsidian's secret storage.
- **Desktop + Mobile** (`isDesktopOnly: false`) — runs on desktop (Windows, macOS, Linux) and on mobile (iOS/iPadOS); desktop-only APIs are platform-guarded.
- **Desktop PDF export** writes `<export-folder>/<note-name>.pdf` directly, one page per slide at the slide size, without the system print dialog. If saving fails, the system print dialog opens instead (choose "Save as PDF").
- **Mobile PDF export** hands a self-contained HTML file (`<note-name>.html`) to the share sheet, or opens it with the OS default app where no share sheet is available; from there you can print or share to PDF. The file is kept in the hidden folder `.slide-deck-export/`, not in your export folder.
- PNG export writes files into a **configurable export folder** (Settings → Slide Deck → Export folder, default `Slide-Deck-Export/`). PDF export on desktop writes into the same folder (`<note-name>.pdf`).

## Install

### Catalog (recommended)

**Via [AnySource Sideloader](https://github.com/johannes-kaindl/anysource-sideloader)**, which installs and updates plugins from any git forge. Subscribe to the plugin catalog once under **Settings → AnySource Sideloader → Catalogs → Add**:

```
https://git.jkaindl.de/jkaindl/obsidian-catalog/raw/branch/main/catalog.json
```

Slide Deck then appears in the sideloader's plugin list and updates like any other plugin. Version checks go live to this repository's releases — the catalog only lists what exists, it never serves the files itself. To install just this one plugin without the catalog, add its repository URL as a source instead: `https://github.com/johannes-kaindl/slide-deck`.

### Manual

1. Download `main.js`, `manifest.json`, and `styles.css` from the [latest release](https://github.com/johannes-kaindl/slide-deck/releases/latest).
2. Create the folder `.obsidian/plugins/slide-deck/` inside your vault.
3. Copy the three files into that folder.
4. In Obsidian: **Settings → Community plugins → Installed plugins** — enable **Slide Deck**.

### Build from source

```bash
git clone https://git.jkaindl.de/jkaindl/slide-deck.git
cd slide-deck
npm install
npm run build          # produces main.js
cp main.js manifest.json styles.css /path/to/vault/.obsidian/plugins/slide-deck/
```

## Usage

1. Open a Markdown note and separate slides with a line containing only `---`.
2. Run **Open presentation preview** (command palette) — the deck renders in a side panel and updates as you edit. Slides that overflow are flagged there rather than silently clipped.
3. Set theme, aspect ratio and font floor per note in the YAML frontmatter:

```yaml
---
theme: kami
aspect: 16:9
minFontPx: 24
header: My talk
paginate: true
---

# First slide

---

# Second slide
```

4. Export with **Export presentation to PDF** or **Export presentation to image series**. On desktop the PDF is saved into your export folder (no dialog); on mobile a self-contained HTML file is handed to the share sheet, where you print or share it as PDF.

Per-slide layout is chosen with a layout directive — an HTML comment on its own line:

```markdown
<!-- layout: two-column compact -->

# Heading spanning both columns

Left column content.

<!-- column -->

Right column content.
```

Omit the directive and the layout is inferred from the slide's shape. The full template and modifier reference is in the [layout guide](https://github.com/johannes-kaindl/slide-deck/blob/main/docs/layouts.md).

## Image slots

Requires the [local-image-generator](https://github.com/johannes-kaindl/local-image-generator) plugin (desktop only). Run **Insert image slot** (command palette), pick one of six image functions (documentary, analytical, metaphorical, emotional, navigational, decorative) — each steers the prompt with its own style suffix — and write a prompt:

````markdown
```slide-image
funktion: metaphorical

A single lantern in fog, one clear light source
```
````

The block renders as a card with a **Generate** button. Clicking it asks the neighbor plugin for an image, saves it per that plugin's own settings, and replaces the block with a plain embed plus a prompt comment (so a later re-roll has something to start from):

```markdown
<!-- image: metaphorical | A single lantern in fog, one clear light source -->
![[lantern-fog.png]]
```

Without `local-image-generator` installed and enabled, the card shows an empty state instead of a button.

## Command line

The plugin adds commands to Obsidian's command line interface (it has to be switched on in Obsidian's general settings; the interface exists since Obsidian 1.12.2, and this plugin needs 1.15.1 anyway). They run as `obsidian <command>`, work against the running desktop app and answer in English. Put `vault=<name>` **in front of** the command to pick a vault: a plugin command for a vault that is not the default one is only reached that way, without it the command line answers `Error: Command … not found`. The exit code of the command line is 0 even for errors, so add `format=json` for scripts and read `ok` in that answer (`obsidian-shell run` turns a failed answer into exit code 20).

| Command | Parameters | What it does |
|---|---|---|
| `slide-deck:status` | | Lists the commands and a few settings and switches (no endpoint address, no key) |
| `slide-deck:themes` | | Reads: the themes `theme=` accepts, built-in and from the themes folder |
| `slide-deck:check` | `path=` or `file=`; none means the active note; `theme=` | Reads: slide count, theme and readability warnings, built and measured as in the preview |
| `slide-deck:set-theme` | exactly one of `path=`, `file=`; `theme=` (required); `dry-run` | Writes `theme:` into the frontmatter of one note, as the **Set** button of the preview does |

`path=` is an exact path from the vault root, `file=` is resolved like a wikilink (a name that fits several files is refused for `set-theme`). `dry-run` writes nothing and names the note the real call would change.

```text
$ obsidian slide-deck:check path=decks/Garden.md
decks/Garden.md: 2 slides, theme kami (default), 0 warnings.
```

```text
$ obsidian slide-deck:check path=decks/Gaps.md format=json
{"ok":true,"effect":"none","data":{"note":"decks/Gaps.md","slide_count":2,"theme":"kami","theme_source":"default","warning_counts":{"error":0,"warn":1,"info":0},"warnings":[{"slide":2,"severity":"warn","kind":"missing-embed","message":"Embed not found: nowhere.png","line":7}]}, …}

$ obsidian slide-deck:set-theme path=decks/Garden.md theme=sumi dry-run format=json
{"ok":true,"effect":"none","dry_run":true,"planned":{"effect":"changed","paths":["decks/Garden.md"]}, …}

$ obsidian slide-deck:set-theme path=decks/Garden.md theme=sumi format=json
{"ok":true,"effect":"changed","paths":["decks/Garden.md"],"data":{"note":"decks/Garden.md","theme":"sumi","previous_theme":null}, …}
```

- A theme name that does not exist is an error here, not a silent fall back to `kami`. A legacy name such as `dark` stands for its successor (`kogane`), which is what gets written.
- A second `set-theme` with the same theme answers `unchanged`. Obsidian rewrites the whole frontmatter block when it sets the key, as with the button.
- `set-theme` refuses a note whose frontmatter block Obsidian cannot read; nothing is written.
- Export and deck generation are not offered at the command line.

## Configuration

### Plugin settings

| Setting | Key | Default | Description |
|---|---|---|---|
| Default theme | `defaultTheme` | `kami` | Preset used when a note has no `theme` frontmatter directive |
| Minimum body font size (px) | `minFontPx` | `24` | Legibility floor — slides that would need smaller text are flagged as overflowing |
| Image export scale | `imageScale` | `2` | Pixel multiplier for PNG export (`2` = 2×, crisp on HiDPI screens) |
| Custom CSS | `customCss` | *(empty)* | CSS appended to the deck styles in preview and exports, for branding or tweaks |
| Export folder | `exportFolder` | `Slide-Deck-Export` | Vault folder for PDF and image exports; images go into a subfolder named after the note |
| Themes folder | `themesFolder` | `Slide-Deck-Themes` | Vault folder scanned for user `.css` themes |
| Hide themes folder in file explorer | `hideThemesFolder` | `true` | Hide the themes folder in Obsidian's file explorer |
| Image functions | `imageSuffixes` | *(built-in defaults)* | One editable prompt suffix per image function (blank restores the default) |

### Per-note frontmatter

Add a YAML frontmatter block at the top of your note to control presentation-level settings:

```yaml
---
theme: kogane
aspect: 16:9
minFontPx: 24
header: My talk
footer: ACME Corp
paginate: true
---
```

| Key | Values | Description |
|---|---|---|
| `theme` | `kami` · `kogane` · `sumi` · `kairo` · `kurenai` · `crimson-dark` · `crimson-dark-lc` · `crimson-light` · `crimson-light-lc` · *user-theme-key* (legacy `default`/`dark`/`serif`/`high-contrast` still resolve) | Visual preset name; user theme key = the `.css` filename without the extension |
| `aspect` | `16:9` (default), `4:3` | Canvas size: 1280×720 (16:9) or 960×720 (4:3) |
| `minFontPx` | any positive number | Per-note legibility floor; overrides the plugin setting |
| `header` | any text | Floating header slot shown on every slide |
| `footer` | any text | Floating footer slot shown on every slide |
| `paginate` | `true` · `yes` · `on` | Show a page indicator (`n / N`) on every slide |
| `sender` | any text | Brand line near the bottom right of every slide |
| `modifiers` | names, space or comma separated | Modifiers applied to every slide, e.g. `compact` |

Write `theme`, `aspect`, `minFontPx`, `paginate` and `modifiers` **without quotes**: the deck parser reads `aspect: "4:3"` as an unknown value and keeps 16:9. Quotes are fine around `header`, `footer` and `sender`.

### Slide layout & syntax

Twelve per-slide templates (`default`, `title`, `section`, `quote`, `image-focus`, `two-column`, `columns-3`, `stat`, `cover-image`, `agenda`, `threads`, `closing`), combinable density modifiers (`compact`, `code-heavy`), the layout and column directives, and smart layout inference are documented in the **[Slide layouts & syntax guide](https://github.com/johannes-kaindl/slide-deck/blob/main/docs/layouts.md)**.

### Slide separator

Use a line containing **only `---`** to split slides:

```markdown
---
theme: kami
aspect: 16:9
---

# Slide 1

Content here.

---

# Slide 2

More content.
```

Note: the `---` in the YAML frontmatter block is the standard YAML delimiter and is not a slide separator.

## How it works

1. **Parsing** — the active note's Markdown is split on `---` lines into individual slide bodies. A YAML frontmatter block (if present) sets deck-level directives.
2. **Fixed canvas** — each slide is rendered onto a fixed canvas: 1280×720 px (16:9) or 960×720 px (4:3). The canvas size does not change with window size.
3. **Theme isolation** — slides render inside a sandboxed iframe with the chosen theme's styles injected directly. The active Obsidian theme does not reach inside the iframe, so the deck looks identical in preview, PDF, and PNG regardless of vault theme.
4. **Fit-or-warn** — each slide's content is measured in the DOM. If it exceeds the canvas, the content is scaled down uniformly. Scaling stops at `minFontPx` (the legibility floor). If the content would still overflow at that scale, the slide is flagged with a warning in the preview pane rather than scaled further.
5. **Export** — the same theme-isolated iframe artifact feeds all export paths: the print pipeline (PDF) and per-slide `modern-screenshot` (`domToCanvas`) capture (PNG). On desktop, PDF is rendered by the kit's print module (a hidden `<webview>`, `@page` sized to the slide) and saved as a file, with the system print dialog as fallback; on mobile, a self-contained HTML file is written to a hidden vault folder and handed to the share sheet, with `openWithDefaultApp` as fallback.

## Network use (local AI)

Generating a presentation (the **Generate** button in the panel **Open presentation generator**, or the command **Generate presentation from current note**) sends note content to an **OpenAI-compatible LLM endpoint that you configure** (default `http://localhost:1234`, i.e. a local LM Studio). No cloud service is involved unless you point the endpoint at one (or the LLM Endpoint Manager hands you a **Claude** endpoint: then the note's content goes to Anthropic) — the settings tab holds an **ordered list of endpoints**, tried in order, and each row can carry its own optional API key, so a local server and a hosted provider (e.g. OpenRouter) can sit side by side in the same list. The model is chosen per row as well; there is no separate global model setting. The **Generate** tab carries a **model row** (the model list of the active endpoint, *Automatic*, a refresh button and the thinking toggle): a model picked there is the same choice as in the settings, and while a deck is being generated the row is not offered. API keys are **not** stored in the plugin's `data.json`: they go into Obsidian's secret storage (*Settings → Keychain*), and a plain-text key from an older version is moved there on first start.

If the **LLM Endpoint Manager** plugin is installed, the endpoints (and their keys) come from it instead: the settings tab then offers an endpoint and model choice, and your local list stays as a fallback for when the manager is off. The manager can also provide **Claude** (native Messages API) as an endpoint; it takes no temperature, so the plugin sends none, and "thinking off" means the lowest effort. With a Claude endpoint the content of the note you generate from is sent to Anthropic.

- **Reachability pings, model lists and the model's context length** are requested when you open the generation dialog (or press refresh in its model row) or the settings tab (the settings tab shows the context length under each endpoint row that has a model). These are automatic requests to the configured endpoint(s).
- **Note contents are sent only when you press "Generate".** Secrets in the text (private keys, bearer tokens, API keys) are replaced by placeholders on the way out; the generated deck gets the originals back.
- No telemetry, no analytics, no third-party services.

### Server CORS

Streaming runs over `XMLHttpRequest` under the Obsidian origin, so the endpoint must allow cross-origin requests. LM Studio's CORS toggle must be on; Ollama needs `OLLAMA_ORIGINS=app://obsidian.md` (or `*`). If the endpoint answers the reachability ping but refuses the stream, the plugin **automatically falls back to a non-streaming request** (you lose the live token view, but the deck still generates).

## Documentation

- [Documentation index](https://github.com/johannes-kaindl/slide-deck/blob/main/docs/README.md) — all guides in one place.
- [Getting started](https://github.com/johannes-kaindl/slide-deck/blob/main/docs/getting-started.md) — from the install to your first exported deck.
- [Troubleshooting](https://github.com/johannes-kaindl/slide-deck/blob/main/docs/troubleshooting.md) — the exact message, its cause and the fix.

## License

Code: [AGPL-3.0-or-later](https://github.com/johannes-kaindl/slide-deck/blob/main/LICENSE) — a commercial license is available on request, see [`LICENSING.md`](https://github.com/johannes-kaindl/slide-deck/blob/main/LICENSING.md).

Documentation: [CC BY-SA 4.0](https://github.com/johannes-kaindl/slide-deck/blob/main/LICENSE-DOCS).

Author: Johannes Kaindl — <https://jkaindl.de>
