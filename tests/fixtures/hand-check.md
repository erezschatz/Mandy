# What only a person can check — hand check

This file is the protocol and the document it runs on, in one, the way
`undo-check.md` and `format-check.md` are. Each check left in it needs
something no Playwright run has, and says what the machine does already: a
paste into an application outside the browser, a document of your own, an
operating system's input method, and the Word file and the PDF looked at.

Everything else that was here is a spec since 2026-12-28
(tasks/6.10-hand-checks-under-machine.md), or was run by hand and is done. The
sections keep their numbers, since other files name them.

**Bold** is what you do; *italics* is what should happen. Each section names
the task file whose open box it closes, so a result can be written there.

## Before you start

**Run the server (`npm run serve`) and open `http://localhost:9130`.**

**Open the browser console and run `modelVerifySetEnabled(true)`.** *It
answers `undefined` and prints nothing else.* Throughout, *the console stays
empty*: a `[model] render diverged from the model` warning is a failure,
whichever section it came in, and so is any red error.

Never save over this file. "Ctrl/Cmd" means Cmd on a Mac and Ctrl elsewhere.

## 1. The format bar in real Firefox

Done by hand on 2026-12-12 (tasks/format-bar-click-away.md).

## 2. A quote pasted outside a quote

Done by hand on 2026-12-14 (tasks/1.15-pasted-quote.md).

## 3. A quote that opens a list item

Done by hand on 2026-12-14 (tasks/1.18-quote-opening-an-item.md).

## 4. A song pasted into another application

Closes stage 4's open box in tasks/1.12-blank-lines-kept.md. The rest of the
section was run by hand on 2026-12-15, and `real-clipboard.spec.mjs` copies
verses with the keyboard and pastes them into another page. What it cannot
reach is the system's clipboard and another application's reading of it.

**In Firefox, File → New document, and type two verses of two lines, pressing
Shift+Enter between a verse's lines and Enter twice between the verses. Press
Ctrl/Cmd+A, then Ctrl/Cmd+C, and paste into a plain-text editor such as
Notepad.** *Each verse's two lines are together, with the gap between the
verses and nothing after the last line.*

**Paste it into a mail draft or a Google Docs document.** *The same, laid out
that application's way: no blank line inside a verse, and a gap between them.*

## 5. A screen reader hears a repeated message

Not run here. Moved on 2026-12-14 to the accessibility phase after 1.0, with
its steps: docs/ROADMAP.md, "Accessibility, taken as a whole".

## 6. A document in daily use

Closes the second open box in tasks/markdown-it-15-app.md, and section 10's in
tasks/write-read-back-check.md. The steps are `daily-document.spec.mjs`'s; the
documents are yours to name. It copies each to a scratch directory, opens only
the copy, and deletes it.

**Run it on one or more documents you use, at least one of them holding a
reference link (`[text][label]`) and bold text in one paragraph**, by
full path, several separated by `:`:

```bash
cd tests/browser && MANDY_DAILY_DOCS=/path/to/your.md npx playwright test daily-document --project=chromium --project=firefox
```

*Every test passes, or is skipped with its reason in the output: the document
holds no autolink to a web address, or, outside its lists, quotes and tables, no
paragraph the test can type in (none with text that does not end in an autolink,
none with two plain words side by side, or none ending in plain text). For one
document the output says the paragraph edited holds bold text and a reference
link.* One failure is the test's own: an autolink whose host is written `xn--…`
(tasks/6.10-hand-checks-under-machine.md). The document opened and saved untouched is the same bytes; a sentence added to a
paragraph changes that paragraph alone; `$5`, a backtick, a star and brackets
typed in prose stay what was typed, with no backslash the file does not need;
ordinary edits, a pasted line among them, raise no "will not reopen as
it looks" message, and reopen as they looked.

## 7. An entity in an image's alt text, and an escaped bracket in a label

A spec: `raw-spellings.spec.mjs`.

## 8. Dictating a new line

Not run here. Moved on 2026-12-14 to the accessibility phase after 1.0, with
its steps: docs/ROADMAP.md, "Accessibility, taken as a whole".

## 9. An input method in a code block

Closes the hand half of tasks/composition-in-code-block.md: Playwright drives
a composition through Chromium's DevTools protocol, not a real input method.
Needs a Japanese input method (System Settings → Keyboard → Input Sources),
or any other that composes. Run it in Chrome and Firefox; Safari's run waits
for tests/fixtures/safari-check.md.

```
code here
```

**File → Open… this file (`tests/fixtures/hand-check.md`), click at the end of
`code here` in the block above, switch to the Japanese input method, type
`kana`, press Space to convert, and press Enter to commit.** *The block shows a
converted word after `code here`, and the console stays empty.*

**Switch back, File → Save As… to a scratch file outside the repository, such as
`~/hand-check-scratch.md`, and run the `diff`:**

```bash
diff tests/fixtures/hand-check.md ~/hand-check-scratch.md
```

*The only changed line is `code here`, now followed by that word, inside the
fence.*

## 10. The save warning on a document in daily use

A spec, but for the document: `save-warning.spec.mjs` runs the sequence from
the join to a clean save, and section 6's command shows the warning quiet on
yours.

## 11. The Word file in Word, and the PDF in a viewer

Closes the last step of the export pass in tasks/3.1-editing-core-rewrite.md,
and the open box in tasks/word-export-structure.md. The other exports are
`exports-opened.spec.mjs`'s: Copy markdown pasted back byte for byte, the HTML
page and the editable copy opened from disk, no page of the PDF blank.
`word-export.spec.mjs` reads the Word file's text and structure. What is left
is how it looks.

Known before you start, and not to report:

- The file's three pictures point at made-up `example.org` addresses, so the
  export lacks them, and the console prints lines, some of them red, saying
  they did not load.
- The Word file ends every code block in an empty code line
  (docs/older-faults.md).

**In the console, run `modelVerifySetEnabled(false)`, then File → Open…
`tests/fixtures/torture.md`.** The verify misreads this file's fence inside a
list item as a difference (docs/older-faults.md). Do not save it.

**Export → PDF…, and page through the downloaded `.pdf` in your PDF viewer.** *The
whole document is there, from the title to its last line, with the maths drawn.*
A page break can run through a line of text (docs/older-faults.md).

**Export → Word document…, and open the downloaded `.docx` in Word, Pages or
LibreOffice.** *Headings are the app's headings and the tables are tables,
inside quotes as outside them, each quote's blocks beside its blue bar, a
table in a quote with the bar down its left edge, and a nested quote a step
further in with only its own bar. Beside a list in a quote the bar steps in
with the list's lines and back out after them, since Word draws a
paragraph's bar at its own indent; code is in Courier New; bold, italic, struck text and links are kept, alone
or together, so a word both bold and italic is both and a link holding bold
is a bold link; the equations are pictures, the display one centred. Lists
nest as the file nests them, each item's later paragraphs, fences, quotes,
tables and headings drawn under the item's text rather than run into its
line, and each numbered list counts from its own first number with its own
`.` or `)`: the list of observations from 4 to 9, its `1.` lines going on from the `6.` above them as markdown reads them, and the parenthesis list
`1)` and `2)`. The headings "The fifth level" and "The sixth level, which
only the Format menu reaches" are Word's headings 5 and 6, the tables'
columns are aligned as in the HTML page, and their header rows are bold. The
three pictures, which the export cannot read from `example.org`, are each a
placeholder in italics where it stood: "[Picture: An image]", "[Picture:
with a title]" and "[Picture: by reference]".*

**In the Word file, look at the document's first paragraph ("A deliberately
messy document…") where its first line ends after "and it", and at the
paragraph starting "A line that ends in two spaces".** The file wraps both
lines, and the export keeps each wrap's newline in Word's text. *Note in your
report which of these you see: "it exists" reads with one space, or with none
or two; and the lines after "breaks here" and after "the same thing" start
flush, or with a space.* Either is a finding to report, not a failure of the
step: it settles the question tasks/word-export-structure.md leaves open.

**In the app's console, run `modelVerifySetEnabled(true)`** if another
section follows.

## What to send back

For each section: the browser and its version, and whether every italic line
held. For a failure, which line did not hold, what happened instead, and any
`diff` output or console line — only the part that shows the failure.
