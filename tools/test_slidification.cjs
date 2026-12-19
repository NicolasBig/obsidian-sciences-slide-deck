// Checks the vault's Templates/slidification.js: node tools/test_slidification.cjs <slidification.js> <deck.md>
const assert = require("assert"), fs = require("fs");
const slid = require(require("path").resolve(process.argv[2]));
// 1. a note that is already a deck is left alone
const deck = fs.readFileSync(process.argv[3], "utf8");
assert.strictEqual(slid(deck, "h1").text, deck, "deck changed"); assert.strictEqual(slid(deck, "h2").text, deck);
// 2. a note starting at H5
const note = "---\ntags: x\n---\n##### Partie A\n###### Section 1\ntexte\n###### Section 2\n- point\n```\n##### pas un titre\n---\n```\n##### Partie B\ntexte B";
const a = slid(note, "h1");
assert.strictEqual(a.shift, 3);
assert.strictEqual(a.text, "---\ntags: x\n---\n## Partie A\n### Section 1\ntexte\n### Section 2\n- point\n```\n##### pas un titre\n---\n```\n\n---\n\n## Partie B\ntexte B");
const b = slid(note, "h2");
assert.strictEqual(b.text, "---\ntags: x\n---\n<!-- layout: section -->\n## Partie A\n\n---\n\n## Section 1\ntexte\n\n---\n\n## Section 2\n- point\n```\n##### pas un titre\n---\n```\n\n---\n\n## Partie B\ntexte B");
// 3. a layout comment stays with its slide; a note starting at #: headings go down one level
const c = slid("## A\ntexte\n<!-- layout: stat -->\n\n## B\n### sous-titre", "h1");
assert.strictEqual(c.text, "## A\ntexte\n\n---\n\n<!-- layout: stat -->\n\n## B\n### sous-titre");
const d = slid("# Un\ntexte\n## Deux\n# Trois", "h1");
assert.strictEqual(d.shift, -1);
assert.strictEqual(d.text, "## Un\ntexte\n### Deux\n\n---\n\n## Trois");
// 4. idempotent: the result is a deck
assert.strictEqual(slid(a.text, "h1").text, a.text); assert.strictEqual(slid(b.text, "h2").text, b.text);
console.log("ok");
