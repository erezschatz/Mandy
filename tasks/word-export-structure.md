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
paragraph, where docx usually takes it on the run.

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

- [ ] Stage 1: the Word-file spec run in Chromium, Firefox and WebKit → one case per confirmed shape above, each failing today as declared
- [ ] Stage 2: bold italic in both spellings, a link holding bold or code, bold holding a link, an equation inside bold and inside a link, and struck text → each case passes in three engines
- [ ] Stage 3: a nested list, an item's second paragraph and blocks, and three separate numbered lists → each case passes in three engines, each list numbered from its own start with its own delimiter
- [ ] Stage 4: a heading, list, table and fence inside a quote → each case passes in three engines
- [ ] Stage 5: headings 5 and 6, a picture that loads, a picture that does not, and an aligned table → each case passes in three engines
- [ ] Section 11's Word step of tests/fixtures/hand-check.md run in Word, Pages or LibreOffice → no shape listed here seen, and the app named in the record

## Decisions

### 2026-12-09 · The Word export's older faults get a task of their own

**Decision** — the Word export's shapes found by the export pass are fixed before 1.0, as this task, in the stages above. The stop rule stands: this is one exception, at Erez's asking, and its lines in docs/older-faults.md point here.
**Rejected** — leaving them as lines in docs/older-faults.md with no task, no fix and no further reader, as tasks/fault-hunt-stop-rule.md has it for a fault older than the change that finds it.
**Why** — Erez's answer of 2026-12-09, asked once the export pass had found them: the stop rule keeps a reader from chasing faults its change did not make, and these are a shipped export losing most of a document's structure, which anyone opening a Word file made by Mandy would meet at once.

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
