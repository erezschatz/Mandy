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
- [ ] Stage 3: a nested list, an item's second paragraph, a fence, a quote, a table and a heading in an item, and three separate numbered lists → each case passes in three engines, each list numbered from its own start with its own delimiter
- [ ] Stage 4: a heading, list, table and fence inside a quote → each case passes in three engines
- [ ] Stage 5: headings 5 and 6, a picture that loads, a picture inside bold, a picture that does not, and an aligned table → each case passes in three engines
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
