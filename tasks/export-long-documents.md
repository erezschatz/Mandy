# A long document's PDF is blank, and Word's inner links go nowhere

## Context

Reported by Erez on 2026-12-28 from a manuscript of about 160 KB: the PDF is 72
blank pages; in the Word file the contents' links are broken and the quote's bar
touches its text.

- **The PDF.** The document is drawn on one canvas and cut into pages. The
  manuscript's is 1438 by 147,102 pixels, past a canvas's limit (65,535 pixels
  high in Chromium and Firefox as tried here). There Chromium draws nothing and
  raises no error, so every page is white and the app says "PDF saved."; Firefox
  raises one, and makes no file.
- **The links.** `[The Army](#1-the-army)` is written as a link to the web
  address `#1-the-army`, and no heading has a bookmark to land on.
- **The quote.** Its left border is written with no distance from the text.

The plan, one stage:

1. The PDF is drawn a few pages at a time, each piece a whole number of pages
   cut from the same layout, so a short document's file does not change.
2. A link to a heading becomes Word's own inner link, and each heading linked to
   a bookmark, found by the app's own rule for `#` links (`headingAnchors`).
   One that names no heading is written as its text.
3. The quote's bar stands off its text.

### Acceptance

- [x] The manuscript exported to PDF in Chromium and Firefox → every page has the document's text on it, and the pages follow on
- [x] `tests/fixtures/torture.md` exported to PDF before and after → the same number of pages, each drawn the same
- [x] A document with `[a](#a-heading)` exported to Word → an inner link to a bookmark that is on that heading
- [x] Two headings of one name, linked as `#notes` and `#notes-1` → each link to its own
- [x] `[a](#nothing)` → its text, and no link
- [x] A quote exported to Word → a border with space between it and the text

## Decisions

### 2026-12-28 · A PDF is drawn twelve pages at a time

**Decision** — the document is laid out as before and drawn in windows of twelve
whole pages, each added to the one file.
**Rejected** — four at a time, which took 45 seconds on the manuscript where
twelve take about 16, since each window lays the document out again; and a
smaller scale, which blurs every page and only moves the limit.
**Why** — twelve pages are some 25,000 pixels high, well inside the 65,535
Chromium and Firefox drew here, with room for an engine whose limit is lower.
Safari was not tried.

### 2026-12-28 · An inner link that names no heading is its text in Word

**Decision** — `[Ian Hault](#16-ian-hault)`, with no such heading, is written as
plain words.
**Rejected** — a link to a bookmark that is not there, which Word reports as an
error when it is clicked.
**Why** — it goes nowhere on screen either.

## What was done

2026-12-28: **done and tested**, all but the look of it in Word. `savePagedPDF`
draws the PDF in pieces; `findDocxInnerLinks` pairs each `#` link with its
heading by the rule a click follows, now `linkedHeading` in app.js, and
`headingRuns` puts the bookmark there; the quote's bar stands nine points off,
and a table in a quote is moved left as far, so its edge carries the bar on.

The manuscript, on a copy, is 71 pages in Chromium and Firefox with none blank,
and has 14 inner links in Word, each to a bookmark there is; two more name
chapters 15 and 16, which it does not have. `torture.md` is ten pages, each the
same picture as before but for the shade of some thin rules, which varies from
one run of the old code to the next. In Firefox a PDF holding pictures was cut
short before, and is whole now. `exports-opened.spec.mjs` makes a long PDF and counts
what is drawn on each page, and `word-export.spec.mjs` reads the links, the
bookmarks and the bar out of the file; both pass in both engines, with
`exports.spec.mjs`. Nothing here opens a Word file, so how the links and the bar
come out in Word or Google Docs is Erez's to see. WebKit does not launch here.

The first reading and the design reading found that the export left an unseen
sheet over the page that took every click, and that the long document in the spec
was not long enough to fail before; both are in the Review below.

Seen and left, in docs/older-faults.md: in the PDF, a list's numbers from 10 up
are cut at the left edge, a link to a heading opens the app's own address, one
after large pictures lies too high in Firefox, and pictures still loading cost
the document its end.
docs/ROADMAP.md said a PDF has no live links at all, and now says this.

Status: done

Reviewed by: unities:validator, three readings, and unities:design-reader, three

## Review · 2026-12-28

The first reader's items and the design reader's, joined where they met.

### After a PDF export the page takes no clicks

**Found** — html2pdf puts a sheet over the page for each container it lays out and takes away only the last, so the measuring one stayed, unseen; and html2canvas left a frame with a copy of the document for each piece.

**Done when**

- [x] A short document, one of several pieces and a blank one exported to PDF, then the text and the menu clicked → each takes the click, in Chromium and Firefox
- [x] Two exports in a row → no `.html2pdf__overlay`, no `.html2canvas-container` and no second `#editor` in the page
- [x] `tests/fixtures/torture.md` exported → the same pages as before, but for the shade of some rules

**Not asked** — a change to how the pieces are cut.

### The long document in the spec is not long enough

**Found** — Chromium and Firefox draw a canvas up to 65,535 pixels high, not 32,767, and the spec's 700 lines came to less.

**Done when**

- [x] The spec with the committed `front/pdf-export.js` → fails in Chromium and in Firefox; with this one → passes
- [x] The comment, the Context, the decision and the spec → give the limit as tried

**Not asked** — a different piece size, or finding the limit as it runs.

### The record leaves out a repair and is inexact twice

**Found** — a Firefox PDF with pictures no longer cut short; `torture.md`'s rules; and what places a bookmark.

**Done when**

- [x] The record, the CHANGELOG and docs/architecture/documents.md → true on each

**Not asked** — a fix for the shade of the rules.

## Review · 2026-12-28, the fixes

The second readings: every box above held.

### A table in a quote stands off the quote's bar

**Found** — the paragraphs' bar moved nine points out and the table's edge, which Word gives no space, did not, so the bar would step sideways beside it.

**Done when**

- [x] A quote holding a line, a table and a line exported → the table's left edge is where the paragraphs' bar is, by the numbers in the file
- [x] A table in a quote in a list item → the same; a table outside a quote → as before

**Not asked** — the bar beside a list in a quote, or a nested quote's outer bar.

### Past the limit Firefox does raise an error

**Found** — five places said a browser says nothing there, and that is Chromium.

**Done when**

- [x] The Context, the CHANGELOG, the comments in `front/pdf-export.js` and the spec, and docs/architecture/documents.md → say what each engine did

**Not asked** — a change to the code.

## What was done

2026-12-28: Erez, asked to export the manuscript again, click a few of the
contents' links in Word and look at a quote, reports that Word lands. Google Docs
is not reported. The open box in
[word-export-structure.md](word-export-structure.md) asks for
`tests/fixtures/torture.md` in Word and stays open. No code changed.

Status: done

Reviewed by: unities:validator, twice. The first reading found four things to
correct in the wording of this commit: a date, a check claimed wider than it was,
tests/fixtures/hand-check.md's section 4, and docs/REWRITE.md's list of what is
open.
