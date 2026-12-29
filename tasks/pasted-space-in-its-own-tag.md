# A space the clipboard wraps in a tag of its own is lost in a paste

## Context

Found on 2026-12-29 by running `daily-document.spec.mjs` in Playwright's WebKit
on a Mac, where stage 3 of
[6.10-hand-checks-under-machine.md](6.10-hand-checks-under-machine.md) had never
been run; Erez asked for the fix the same day. "A line from **elsewhere**",
copied from a page in WebKit and pasted into Mandy, lands and is saved as
`A line from**elsewhere**`.

WebKit writes the space beside a bold word, an italic one or a link as
`<span class="Apple-converted-space">&nbsp;</span>`. `sanitisePastedHtml` in
`front/app.js` takes an inline wrapper with no visible text for junk and removes
it, and the space in it goes too. Nothing says so.

It is not WebKit's alone. Highlighted code on many web pages holds its spaces
and newlines as `<span class="w"> </span>`, and in Chromium
`def f():` over an indented `pass`, given to the paste as such HTML, comes in as
`deff():pass` on one line. `<b> </b>` between two bold words is lost the same
way, and so is the tab Word writes as a span of spaces.

### The plan (2026-12-29)

One stage. The sanitiser goes on removing the wrapper, and leaves its whitespace
where it stood, as it was: a newline and an indent in code are kept. What counts
as an empty wrapper, `isGhostElement`, does not change, and neither does what
happens to a blank `<p>` or `<div>`. A spec copies from another page and pastes
with the engine's own clipboard, and gives the paste the shapes above as HTML.
Safari as shipped gets a section in tests/fixtures/safari-check.md.

### Acceptance

- [x] A sentence with a bold word, an italic one and a link, copied from another page and pasted with the keyboard → every space kept, in Chromium, Firefox and WebKit
- [x] Highlighted code whose spaces, newline and indent are each in a span → pasted as the code it was
- [x] A space in a tag of its own between two bold words, nested in two tags, or in inline code → kept as one space
- [x] An empty wrapper, one holding only U+FEFF, and a blank `<p>` or `<div>` with or without a wrapped space in it → gone, as before
- [x] A paste of nothing but wrapped spaces → the plain text lands, as before
- [x] A wrapped space between two paragraphs, at a paragraph's edge, or alone in a list item, a heading or a table cell → what is written as before

## Decisions

### 2026-12-29 · An empty wrapper goes and its whitespace stays as written

**Decision** — `sanitisePastedHtml` puts an inline wrapper's own whitespace in
its place, unchanged but for U+FEFF, which goes.
**Rejected** — not counting a wrapper with a space in it as empty, which leaves
in place the tag, and any U+FEFF beside the space; putting one plain space there, which
flattens the newlines and indents of highlighted code; keeping U+FEFF, which
editors write in a span to hold a caret and which would reach the file unseen.
**Why** — the tag is what nobody asked for. The space was on the page.

## What was done

2026-12-29: **done and tested**. `sanitisePastedHtml` in `front/app.js` replaces
an inline ghost with its whitespace where it removed it. `isGhostElement` is as
it was. `tests/browser/pasted-spaces.spec.mjs` copies a sentence with the
engine's own clipboard and gives the paste the other shapes as HTML; it passes
in Playwright's Chromium, Firefox and WebKit, on a Mac, and so does `npm test`.
Before the fix the shapes that hold a space between words, or code, came out
without it.

`daily-document.spec.mjs`, whose pasted line found this, now passes in WebKit.
Of the other paste and clipboard specs, `code-block-paste` and
`empty-item-paste` fail on this Mac with or without the change, for reasons of
their own: `End` does not go to the end of a line there and a drag needs the
button held a moment first. A scratch copy with both put right passes in the
three engines. `raw-spellings.spec.mjs` fails in WebKit, which refuses the
menu's clipboard read. Neither is touched here.

Highlighted code was given to the paste as HTML, not copied from a real page.
Safari as shipped has not been tried: tests/fixtures/safari-check.md, section 4,
has the steps. `sw.js` is `v1.150`. CHANGELOG.md has the prose.

Status: done

Reviewed by: a read-only subagent (unities:validator) that had not seen the work, carrying out docs/reviewer.md against the staged diff and this file, with no findings; its two older faults are in docs/older-faults.md. And a design reader, given the diff and the Context, with none.
