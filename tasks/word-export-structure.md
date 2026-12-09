# The Word export flattens the document's structure

## Context

Found 2026-12-09 while the export pass was written up as section 11 of
tests/fixtures/hand-check.md (tasks/3.1-editing-core-rewrite.md). Each export
was made from `tests/fixtures/torture.md` in Chromium, Firefox and WebKit, and
the Word file's XML was read back. Two readings added to what that found.
Every shape is older than that change and was first recorded as one line each
in docs/older-faults.md. Erez asked the same day for a task of its own, to be
done before 1.0 (the decision below).

What `front/docx-export.js` does today, each read from the file it writes:

- **A list item is one paragraph.** `parseInlineContent(li)` runs everything
  in the item into its first line with no space: a second paragraph, a nested
  list, a fence, a quote, a table, a heading.
- **A quote holds only paragraphs.** `pushQuote` writes any child other than
  a nested quote as one paragraph of its text, so a heading inside a quote is
  plain, and a list, table or fence inside one is a single run-on paragraph.
- **A span keeps only its outer format.** `strong`, `em`, `code` and `a`
  each take their `textContent` as one run in one style, so the outer element
  wins: `***x***` is italic only and `**_x_**` bold only, a link holding bold
  or code is a plain link, and a link inside bold loses its link. Anything in
  such a span that is not text is dropped outright: an equation (a picture by
  then, whose `textContent` is empty), a picture, a line break. Struck text
  (`del`/`s`) is plain.
- **Every numbered list is one run.** Every `<ol>` shares one numbering
  reference at level 0, so numbering continues through the document from 1,
  ignoring a list's start number and a `)` delimiter.
- **Pictures are dropped.** Only equation pictures are written; any other
  `<img>` is lost with its alt text.
- **Headings at levels 5 and 6 are level 4.**

To check while the work is done, not yet confirmed by opening a file: table
cells are written with no alignment, so a column written `--:` or `:-:` may
be left-aligned in Word; and a header cell's `bold: true` is set on the
paragraph, where docx usually takes it on the run. And a line the markdown
wraps keeps its newline inside Word's text, which every wrapped paragraph has
had since before this task: Word and LibreOffice may draw it as a space or
not, and section 11's Word step asks the hand run which.

**Not in scope:** the PDF's page breaks through a line, and its uncaught
errors in WebKit (docs/older-faults.md); equations, decided in
tasks/export-equations.md as pictures.

The plan, in stages. Each lands as its own commit with its record.

1. **A machine check that reads the Word file.** A Playwright spec makes the
   Word document from a new fixture, `tests/fixtures/word-export.md`, which
   holds one of each shape above, and reads `word/document.xml` and
   `word/numbering.xml` out of it. `node:zlib` only inflates, so the spec
   carries a small zip reader of its own (the central directory, the local
   headers, stored and deflated entries) over its raw inflate, and nothing is
   added to `tests/browser/package.json`. One case per confirmed shape, each
   written as what the file should hold and marked `test.fail` naming this
   file until its stage lands. The picture that cannot be read, and the two
   items still to check, are not written here: they are added at stage 5,
   once decided or confirmed. Nothing in `front/` changes.
2. **Inline formats accumulate.** One recursive walk carries bold, italic,
   strike, code and a link's target down to the text, so any combination
   comes out whole.
3. **Lists keep their shape.** A nested list is written at its level (bullet
   or number, up to the levels Word offers), an item's later blocks become
   Word blocks of their own indented to the item, and each list gets its own
   numbering instance, keeping its start number and its `.` or `)`.
4. **Quotes hold any block.** A quote's children go through the same block
   converter as the document's, at the quote's indent and border, so a
   heading, list, table or fence inside one is drawn as it is outside.
5. **Headings, pictures, tables.** Levels 5 and 6 become Word's heading 5
   and 6. A picture is embedded when its bytes can be read; what a picture
   that cannot be read becomes (its alt text, a marked placeholder, or
   nothing) is Erez's call, asked at this stage. Table alignment and header
   bold are checked and fixed if they are lost.
6. **Close.** Section 11 of tests/fixtures/hand-check.md drops each Word
   shape from its known list as the stage that fixes it lands, and once all
   have, the hand run of section 11's Word step closes this task's last box.

- [x] Stage 1: the Word-file spec run in Chromium, Firefox and WebKit → one case per confirmed shape above, each failing today as declared
- [x] Stage 2: bold italic in both spellings, a link holding bold or code, bold holding a link, an equation inside bold and inside a link, a line break inside bold, and struck text → each case passes in three engines
- [x] Stage 3: a nested list, an item's second paragraph, a fence, a quote, a table and a heading in an item, and three separate numbered lists → each case passes in three engines, each list numbered from its own start with its own delimiter
- [x] Stage 4: a heading, list, table and fence inside a quote → each case passes in three engines
- [x] Stage 5: headings 5 and 6, a picture that loads, a picture inside bold, a picture that does not, and an aligned table → each case passes in three engines
- [ ] Section 11's Word step of tests/fixtures/hand-check.md run in Word, Pages or LibreOffice → no shape listed here seen, and the app named in the record

## Decisions

### 2026-12-09 · The Word export's older faults get a task of their own

**Decision** — the Word export's shapes found by the export pass are fixed before 1.0, as this task, in the stages above. The stop rule stands: this is one exception, at Erez's asking, and its lines in docs/older-faults.md point here.
**Rejected** — leaving them as lines in docs/older-faults.md with no task, no fix and no further reader, as tasks/fault-hunt-stop-rule.md has it for a fault older than the change that finds it.
**Why** — Erez's answer of 2026-12-09, asked once the export pass had found them: the stop rule keeps a reader from chasing faults its change did not make, and these are a shipped export losing most of a document's structure, which anyone opening a Word file made by Mandy would meet at once.

### 2026-12-09 · The Word-file spec runs with the render verify off

**Decision** — `tests/browser/word-export.spec.mjs` opens its fixture with the render verify off, and its console check watches errors and write divergences only.
**Rejected** — leaving the item holding a fence out of the fixture, which drops a shape the task names; and keeping the verify on with the item's divergence listed as known, which needs a known-list for render divergences that `model-page.mjs` does not have, built for an older fault that has no task.
**Why** — what the spec checks is the file the export writes, which the render verify does not judge, and the fence's divergence is the older fault docs/older-faults.md already records: the screen is right. Every other model spec keeps the verify on.

### 2026-12-09 · A numbered list's delimiter reaches the Word export by pairing the lists in order

**Decision** — `markListDelimiters` reads each numbered list's delimiter off the model's open token, finds the list's element in the editor, and copies the delimiter onto the export clone's `<ol>` at the same position among the clone's lists.
**Rejected** — drawing a `data-delimiter` on every `<ol>` at render time, which puts an attribute on the screen and in the static export for the Word export's sake alone, and needs the render verify and the clone's view list told about it; and looking the clone's lists up by block id before `modelStripView` removes the ids, which means changing `modelExportClone`, shared by every export, for one of them.
**Why** — the clone is a deep copy that drops only fillers, and with raw HTML off no `<ol>` reaches the editor except a list block's, so the two documents' lists pair off one to one; the work stays inside the Word export.

### 2026-12-09 · A list nested past nine levels is drawn at Word's ninth

**Decision** — a list nested deeper than Word's nine levels (0 to 8) is written at level 8, its items' later blocks at that level's indent.
**Rejected** — writing the real depth, which names levels the numbering does not define and leaves how Word, Pages or LibreOffice draw it unknown; and flattening the deeper items into their parent's line, as before.
**Why** — nine is all Word's numbering offers, every app reads level 8, and a tenth level is rare enough that drawing it beside the ninth loses only a step of indent.

### 2026-12-09 · A list written from 0 is kept at 0 by reaching into docx

**Decision** — `keepZeroStarts` replaces the numbering instance docx 7.1.0 makes for a top-level list written from 0 with one whose level-0 start override is 0, reaching into the library's numbering internals, with a note to re-check them on any upgrade, as `equationRun` already does.
**Rejected** — leaving such a list numbered from 1, which the file does not say; upgrading docx, which is a dependency change outside this task and unchecked against the equation position's reach; and rewriting `numbering.xml` in the finished zip, which means unzipping and rezipping in the browser.
**Why** — docx gives every instance a level-0 start override from the config's level-0 start when that is truthy and 1 otherwise, and no option reaches it; the replacement is a dozen lines against a pinned version.

### 2026-12-09 · A quote's bar steps in beside a list in it

**Decision** — a list in a quote is written with each line at its own indent and the quote's border on each line, so Word draws the bar at each line's indent: it steps in beside the list and out after it. Section 11 of the hand check says so.
**Rejected** — moving the bar back to the quote's edge with the border's `space`, which Word caps at 31 points, less than a list level's 36, and whose drawing beside a hanging indent no engine here can check; and drawing a quote as a one-cell table with a left border, which changes how every quote is written to straighten the one case.
**Why** — the bar marks what is quoted, and a stepped bar still marks every line of the list; a straight one is a larger change for a look nothing here can confirm.

### 2026-12-09 · A picture Word cannot be given is a marked placeholder

**Decision** — a picture whose bytes the export cannot read or decode is written as an italic `[Picture: its alt text]` where it stood (`[Picture]` when it has none).
**Rejected** — its alt text alone, which reads as the document's own prose and hides that a picture was meant to be there; and nothing, which is what the export did and loses the picture without a trace.
**Why** — Erez's answer of 2026-12-09, asked at stage 5: a reader of the Word file should see that something is missing, and what.

### 2026-12-09 · A picture from a site that refuses to share it is a placeholder in Word

**Decision** — the Word export reads a picture's bytes with the browser's `fetch`, so a picture on another site that does not allow other pages to read it (no CORS header) becomes the marked placeholder, though the editor shows it.
**Rejected** — fetching such pictures through the local server, which would add a server route that reaches anywhere on the network at a page's asking, to a server whose file API is already kept to `127.0.0.1` for what it can reach; and drawing the editor's own loaded `<img>` onto a canvas, which the browser forbids reading back for the same pictures.
**Why** — the placeholder names what is missing, which is Erez's call for a picture the export cannot read; a picture in a `data:` address, on the app's own origin, or on a site that shares its pictures is embedded, and widening the server is a decision of its own, not this task's. A picture written as a path to a file on disk is a placeholder too, since the editor resolves it against the app's server rather than the document's folder, which is older (docs/older-faults.md).

## What was done

2026-12-09, the task arrived and its plan is written. **Not started**: no
stage is built. Section 11 of tests/fixtures/hand-check.md points here from
its list of the Word file's known shapes. No code changes.

Reviewed by: a read-only reader subagent that had not seen the work, carrying out docs/reviewer.md against the staged diff and this file; its findings are in the Review below, with what answers each, and the answers have not been read again.

## Review · 2026-12-09 · the task written

### The span shape was narrower than the code

**Found** — the outer element wins, so `**_x_**` is bold only, a link inside bold is lost, and an equation, picture or line break inside a span is dropped.

**Done when**

- [x] The Context's span bullet → names the outer-element rule, a link inside bold, and what is dropped inside a span
- [x] The stage 2 box → lists bold holding a link and an equation inside bold or a link, beside bold italic in both spellings, a link holding bold or code, and struck text
- [x] The other Context bullets and the "Not in scope" line → unchanged

**Not asked** — any change to front/, or a new stage.

### Stage 1 could not write two of its cases

**Found** — the unreadable picture waits on Erez's call and the table items are unconfirmed, so stage 1 could not assert them.

**Done when**

- [x] Stage 1's text and box → say those are added at stage 5, once decided or confirmed
- [x] The stage 5 box → still names a picture that does not load and an aligned table

**Not asked** — deciding the unreadable picture now.

### The zip reader the spec carries was not named

**Found** — `node:zlib` inflates but does not read a zip.

**Done when**

- [x] Stage 1's text → says the spec carries its own small zip reader over raw inflate, with no dependency added

**Not asked** — a zip library.

### The decision did not say whether it supersedes the stop rule

**Found** — the entry departed from a listed decision without saying so, and the Word lines in docs/older-faults.md still read as faults with no task.

**Done when**

- [x] The decision → says the rule stands and this is one exception at Erez's asking
- [x] docs/older-faults.md's Word lines → point to this task
- [x] The stop rule's own entry → unchanged

**Not asked** — a change to the stop rule.

## What was done

2026-12-09, stage 1 **done and tested**: `tests/browser/word-export.spec.mjs`
over `tests/fixtures/word-export.md`, run in Chromium, Firefox and WebKit,
every case failing as declared and the control passing; run once with the
declarations off, each case failed on the shape its title names (a run bold
but not italic, an item's text run into the next, one numbering instance for
three lists, Heading4 for levels 5 and 6, no drawing for the picture). The
fixture's top-level table and display equation are there for the control
alone. The spec opens the fixture with the render verify off (the decision
above). After the first reading the control checks bold, italic, the code
font, a link's target, a paragraph's indent and a numbering level's text and
indent, and each of those broken in the reader on purpose failed it; strike
has no control, since the converter never writes it. Stages 2 to 5 **not
started**. The CHANGELOG entry carries the prose.

Reviewed by: a read-only reader subagent that had not seen the work, carrying out docs/reviewer.md against the staged diff and this file; its findings are in the Review below, with what answers each, and the answers have not been read again.

## Review · 2026-12-09 · stage 1, the Word-file spec

### The control did not show the reader finds formats, links or indents

**Found** — the control checked one plain run, which holds even if the toggles, the code font, the link targets and the indents are never read, so every stage 2 case and the indent half of two stage 3 cases could fail because of the reader.

**Done when**

- [x] The reader's `on()` cannot match `<w:b/>` → the control fails
- [x] The reader's `on()` cannot match `<w:i/>` → the control fails
- [x] The reader cannot see the code font → the control fails
- [x] The reader cannot resolve a hyperlink's `r:id` to its target → the control fails
- [x] The reader cannot read a paragraph's `w:ind` left, or a numbering level's → the control fails
- [x] The reader cannot read a numbering level's `lvlText` → the control fails
- [x] The reader works as it does today → the control passes, and every declared case still fails as declared in three engines
- [x] Strike, which the converter never writes → no control claimed for it, and the record says so

**Not asked** — any change to `front/docx-export.js`; a second reader or a zip library.

### Shapes in the Context with no case

**Found** — a picture and a line break inside a span, and a quote, a table and a heading after a list item's first line, were confirmed shapes with no case.

**Done when**

- [x] A picture inside bold in the fixture → a declared case that fails today because the picture is lost, under stage 5 rather than 2, since a picture is lost anywhere until stage 5 embeds one
- [x] A line break inside bold → a declared case under stage 2 that fails today, because the break is lost
- [x] A quote, a table and a heading after a list item's first line → declared cases under stage 3 that fail today, because each is run into the item's line
- [x] Shapes the spec already cases → unchanged, still failing as declared
- [x] The stage boxes → name the new cases

**Not asked** — fixing any of these shapes now; cases for table alignment and header bold, which wait for stage 5.

### The record left out that the spec turns off the render verify

**Found** — the spec calls `modelVerifySetEnabled(false)`, so its console check watches less than the other model specs', and neither the record nor a decision said so.

**Done when**

- [x] The task's stage 1 record → says the render verify is off for this spec, and why
- [x] The choice → an entry under `## Decisions` naming the rejected alternatives
- [x] The spec's behaviour → unchanged

**Not asked** — fixing the render verify's fence fault, an older fault with its own line.

## What was done

2026-12-09, stage 2 **done and tested**: `parseInlineContent` in
`front/docx-export.js` is one walk that carries bold, italic, strike, the code
font and a link down to the text, so the formats nest in any order, a link
wraps the runs of whatever it holds, and an equation or a line break inside a
span is kept. A picture other than an equation is still dropped, for stage 5.
The spec's inline cases have their declaration off and pass in Chromium,
Firefox and WebKit, and `exports.spec.mjs` still passes; the break case finds
its run by what it holds, since the run after a break starts with the
source's newline (added to the Context's "to check"). Section 11 of the hand
check drops the span and struck-text shapes from its known list and says what
Word should show; docs/older-faults.md's two lines say what is fixed. Opened
in Word, Pages or LibreOffice: **not yet**, that is section 11's hand run,
which now also asks how a wrapped line and the line after a hard break are
drawn. Also bumps `VERSION` in `front/sw.js`, since the shell changed. A link
holding nothing Word can write, such as an empty anchor, now writes no
hyperlink rather than an empty one, which nothing shows. Stages 3 to 5 **not
started**.

Reviewed by: a read-only reader subagent that had not seen the work, carrying out docs/reviewer.md against the staged diff and this file; its findings are in the Review below, with what answers each, and the answers have not been read again.

## Review · 2026-12-09 · stage 2, inline formats

### The Context sent the newline question to a hand step that never asked it

**Found** — the "to check" line said section 11's hand run would say how a wrapped line's newline is drawn, and section 11 asked nothing about it.

**Done when**

- [x] Section 11's Word step → names a wrapped paragraph and the line after a hard break in `torture.md`, and says what to look at (an extra space at the join, or a line starting with a space)
- [x] The Context's "to check" line → points at that step
- [x] Section 11's other expected outcomes → unchanged

**Not asked** — removing the newline from the export, which is older than this task; any change to `front/`.

### The spec's control comment still said the converter never writes strike

**Found** — the comment above the control said strike could not be shown found because the converter never writes it, which stage 2 made false.

**Done when**

- [x] The control's comment → no longer says the converter never writes strike
- [x] The control's assertions → unchanged

**Not asked** — adding a strike assertion to the control.

## What was done

2026-12-09, stage 3 **done and tested**: `pushList` in `front/docx-export.js`
writes each item's first line at the list's level and each of its later
blocks through the block converter at the item's text indent (720 twips a
level, what Word's bullets and the new numbering both give it); a nested
list is the same one level in. Every numbered list gets a numbering of its
own, built while the document converts, with its start and its delimiter.
The delimiter is the model's: the screen does not draw it and the clone has
no other trace of it, so `markListDelimiters` copies it from each list's open
token onto the clone's `<ol>`, pairing the editor's and the clone's lists in
order. The block converter takes a context carrying the indent, which stage 4
will extend for quotes; a table in an item is indented with the table's own
indent, and its cells are not. The spec's list cases have their declaration
off and pass in Chromium, Firefox and WebKit, and `exports.spec.mjs` still
passes. `torture.md` exported in three engines with no error, its lists read
back nested and numbered as the file writes them; that run found every code
block ending in an empty code line, which is older and one line in
docs/older-faults.md. Section 11 of the hand check drops the list shapes from
its known list, adds that one, and says what the lists should look like in
Word. `VERSION` in `front/sw.js` is bumped. After the reading, a list written
from 0 starts at 0, past docx's own override (a decision above), and a list
nested deeper than nine levels is drawn at the ninth (another); the fixture
gained both and the spec checks them. A quote in an item sits at the item's
indent plus a quote's, through a base indent `pushQuote` now takes, and the
inline walk takes a node list as well as an element. Opened in Word, Pages or
LibreOffice: **not yet**, section 11's hand run. Stages 4 and 5 **not
started**.

Reviewed by: a read-only reader subagent that had not seen the work, carrying out docs/reviewer.md against the staged diff and this file; its findings are in the Review below, with what answers each, and the answers have not been read again.

## Review · 2026-12-09 · stage 3, lists

### A numbered list starting at 0 was numbered from 1

**Found** — `Number(start) || 1` made a `start="0"` list start at 1; and once that was fixed, docx 7.1.0's own level-0 start override still made it 1.

**Done when**

- [x] A list written `0.` → its numbering starts at 0 in numbering.xml
- [x] A list written `0)` → starts at 0, with `%1)`, by the same path as `0.` and the delimiter case
- [x] A list with no start attribute (starts at 1) → starts at 1
- [x] A list starting at 3, or with `)` → unchanged
- [x] A nested numbered list starting at 0 → 0 at its own level, which docx's override (level 0 only) does not reach

**Not asked** — a new fixture shape beyond a `0.` list; any change to how the model records start.

### A list nested deeper than nine levels named levels Word does not have

**Found** — `pushList` passed the depth down with no limit, writing `w:ilvl` 9 and 10 against numbering that defines 0 to 8.

**Done when**

- [x] A bullet item at depth 10 or more → written at level 8, recorded as a decision
- [x] A numbered item at depth 10 or more → the same, under its own list's numbering
- [x] Items at depths 1 to 9 → unchanged, each at its own level
- [x] `torture.md`'s deepest list → unchanged

**Not asked** — changing the indent per level, or the bullet glyphs.

### How the delimiter reaches the clone had no decision entry

**Found** — pairing the editor's and the clone's lists by position is a choice with rejected alternatives, recorded only in prose.

**Done when**

- [x] The task file's `## Decisions` → a dated entry naming the routes not taken and why
- [x] The code → unchanged

**Not asked** — moving the delimiter into the render.

## What was done

2026-12-09, stage 4 **done and tested**: `pushQuote` in
`front/docx-export.js` sends each of a quote's blocks through
`htmlElementToDocx` with a context one quote's indent further in and carrying
the quote's border, which `docxParagraph` puts beside any border of the
block's own; a nested quote is the same one step further. A list in a quote
gives its item lines the indent and border explicitly, since a paragraph's
indent replaces its numbering's, and an item's later blocks sit at the item's
text indent inside the quote, as stage 3 left a list in an item. A table in a
quote takes the indent and, after the reading, the quote's bar as its own
left border. The
spec's quote cases have their declaration off and pass in Chromium, Firefox
and WebKit with `exports.spec.mjs`; `torture.md` exported with no error in
three engines and its quotes read back nested at 720, 1440 and 2160 twips,
with the heading, list, table and fence inside one drawn as outside. Section
11 of the hand check drops the quote shape from its known list and says what
a quote should look like in Word; `VERSION` in `front/sw.js` is bumped.
Beside a list in a quote the bar steps in with the lines (a decision above).
Two older faults the reading found are one line each in docs/older-faults.md.
Opened in Word, Pages or LibreOffice: **not yet**, section 11's hand run.
Stage 5 **not started**.

Reviewed by: a read-only reader subagent that had not seen the work, carrying out docs/reviewer.md against the staged diff and this file; its findings are in the Review below, with what answers each, and the answers have not been read again.

## Review · 2026-12-09 · stage 4, quotes

### A quote's bar was missing beside a table, and steps sideways at a list

**Found** — a table in a quote had the indent and no bar while the spacer after it had one; Word draws a paragraph's bar at its own indent, so the bar steps beside a list; the record said a table had no place for a border, which docx's table borders give it; and the spec did not check a quoted table's or list's placing.

**Done when**

- [x] A paragraph, heading, fence or rule in a quote → a bar at the quote's edge beside it, as before
- [x] A list line in a quote → a decision entry saying why the bar steps, and section 11 saying what the tester will see
- [x] An item's later paragraph or fence in a list in a quote → as the list line, under the same decision
- [x] A table in a quote → the bar down its left edge, and the record no longer says a table has no place for one
- [x] The empty paragraph after a table in a quote → its bar now follows the table's
- [x] A nested quote's blocks → the same, one step further in
- [x] A list, a table and a paragraph outside any quote → no bar, unchanged, the table's checked by the spec
- [x] The Word-file spec's table, list and fence cases in a quote → check the indent, and the table's bar, so a block at the margin fails

**Not asked** — a bar for each level of a nested quote, an older fault now in docs/older-faults.md with the table's width.

## What was done

2026-12-09, stage 5 **done and tested**. In `front/docx-export.js`: headings 5
and 6 are Word's heading 5 and 6. Every picture that is not an equation is
fetched before the conversion (`loadDocxPictures`), decoded for its size,
and kept as its own bytes when it is PNG, JPEG, GIF or BMP or redrawn as a
PNG on a canvas when not (an SVG through an image element, which Chromium's
`createImageBitmap` refuses); `pictureRun` embeds it at its own size, narrowed
to the page's text width, inside whatever formats or link hold it. A picture
that cannot be fetched or decoded, each fetch given ten seconds, is an italic
`[Picture: alt]` (the decisions above). The two items the Context left to
check were confirmed from the file before the fix: table cells carried no
alignment, and a header cell's bold was set on the paragraph, where docx
drops it, so the header was not bold. Each cell now takes its column's
`text-align` as Word's alignment, and a header's bold goes on its runs. The
fixture gained an aligned table and a picture that will not decode, and the
spec three cases for them; every case in the spec has its declaration off and
passes in Chromium, Firefox and WebKit with `exports.spec.mjs`.
`torture.md` exported in three engines with no error, its three
`example.org` pictures placeholders; the refused fetches print console lines,
which section 11 now names, engine by engine, among what is known. After the
reading: an SVG is drawn at the size it writes, or its viewBox's when it
writes none, since the size an engine gives an unsized SVG differs by engine
(the fixture's SVG is served by the spec's route from
`tests/fixtures/word-export-drawing.svg`, markdown-it taking no `data:`
address for one); a picture redrawn as a PNG is drawn at twice the page's
width at most; and a picture written as a path on disk is a placeholder,
since the editor resolves it against the app's server, an older fault. Section 11 drops the last
Word shapes from its known list and says what the headings, tables and
pictures should look like in Word. `VERSION` in `front/sw.js` is bumped.
Opened in Word, Pages or LibreOffice: **not yet**; that is the task's last
open box, section 11's hand run.

Reviewed by: a read-only reader subagent that had not seen the work, carrying out docs/reviewer.md against the staged diff and this file; its findings are in the Review below, with what answers each, and the answers have not been read again.

## Review · 2026-12-09 · stage 5, headings, pictures and tables

### The decision said pictures on the user's disk are embedded, and none are

**Found** — the picture is fetched against the app's server, which serves only `front/`, so a path beside the document or an absolute one is a 404 and a placeholder.

**Done when**

- [x] The decision's Why → names only what is embedded: `data:` addresses, the app's own origin, and sites that allow other pages to read them
- [x] A picture written as a path beside the document or as an absolute path → the record says it is a placeholder in Word
- [x] The decision's Decision and Rejected lines → unchanged

**Not asked** — a server route or path resolution to make disk pictures load.

### Section 11 miscounted the console lines the Word export adds

**Found** — each refused picture prints two lines in Chromium, three in WebKit with an uncaught "due to access control checks", and one in Firefox, where section 11 said one each and three Firefox warnings.

**Done when**

- [x] The Word export's lines in Chromium → section 11 states their count and wording
- [x] The Word export's lines in Safari/WebKit → section 11 names the "due to access control checks" uncaught error among them
- [x] The Word export's lines in Firefox → section 11 states the error and no warnings of the export's own
- [x] The opening and other exports' lines → unchanged

**Not asked** — silencing the lines in code.

### An SVG with only a viewBox was drawn at a size each engine invents

**Found** — an unsized SVG took the engine's default size, 150 or 300 pixels, so the Word file differed by engine.

**Done when**

- [x] An SVG with only a viewBox → its viewBox's size in Chromium, Firefox and WebKit, checked by the spec
- [x] An SVG with width and height, a PNG, JPEG, GIF, BMP or WebP → unchanged

**Not asked** — rasterizing every picture at a higher resolution.

### The spec kept a comment for a constant it removed

**Found** — the stage constants' comment stood over nothing, and the last section rule ran past the others' width.

**Done when**

- [x] The spec's constants block → no comment without the thing it describes, and the section rules one width
- [x] The spec's cases → unchanged

**Not asked** — rewriting the header comment's account of `test.fail`, which still describes the mechanism.
