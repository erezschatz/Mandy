# A mark keeps its delimiters readable when text is typed at its edge

## Context

Asked by Erez on 2026-12-07, from the open list in
tasks/typed-delimiters-whole-block.md. Typing at the edge of a mark can leave
its delimiter unable to open or close, and the mark is lost when the file is
next opened:

- a space typed just inside a mark's end writes `*e *`, `**b **` or
  `~~s ~~`, and a closer after a space is not a closer;
- a letter typed straight before or after an `_` mark writes `a x_e_` or
  `_e_x`, and `_` cannot open or close inside a word.

The tree is right and the screen is right; it is only the written file that
reads back without the mark. The whole-block pass cannot help, since the
delimiters are not typed text and no backslash makes a delimiter flank.

### The plan

One stage, in the emitter (`modelInlineSourceInto` and `modelInlineSource`),
and so for every path that writes a block, including table cells and the
paste and drag readbacks.

- **Whitespace at a mark's inner edge is written outside its delimiters**:
  spaces, tabs and line breaks, through nested marks, so a bold-italic word
  ending in a space writes `***e*** `. A mark holding only whitespace writes
  its content bare. The tree is not changed, so the caret stays inside the
  mark and the next letter typed is still in it. The space reads back
  outside the mark, which no one can see (D3), and which is the rule
  `modelSetMark` already applies when a mark is made.
- **An `_` mark that touches a letter or digit on both sides of one of its
  edges is written with `*`**, which can open and close inside a word. That
  is `modelMarkSpelling`'s rule, which `modelSetMark` already applies, now
  applied to the written block, once every neighbour is known, so a letter
  typed outside the mark is seen too.
- **Not in this stage, recorded as open**: punctuation typed at a mark's
  inner edge against a letter outside, `*e.*b`, which no delimiter can
  spell, short of moving the punctuation out of the mark.
- **Checks**: `model` suite cases with the fuzz's oracle (the written bytes
  reparsed and compared with the tree) for each shape above, including
  nesting, a mark of only whitespace, a break at an edge and a table cell,
  each run against `573585b`'s `model.js` first to see it fail; and
  unchanged ones — a mark that already reads right writes the bytes it was
  read from. A Playwright case types a space at the end of a bold word, then
  a letter, and checks the bold covers both words. The fuzz is rerun against
  `573585b` and must never be worse.

- [x] The `model` suite's new checks pass, and fail against `573585b`'s `model.js`
- [x] The fuzz over three seeds finds no case right at `573585b` and wrong after

## Decisions

### 2026-12-07 · Edge whitespace moves outside a mark when it is written, not when it is typed

**Decision** — The emitter writes whitespace at a mark's inner edge outside its delimiters, and leaves the tree as it is, so the space stays inside the mark until the file is next opened.
**Rejected** — Moving the space out of the mark in the tree as it is typed, the way `modelSetMark` does when a mark is made; and escaping or entity-encoding the space so it can stay inside.
**Why** — Moved as it is typed, the caret would land outside the mark and the next word typed after the space would not be bold, which is the common case: a word typed at the end of a bold phrase. A space spelt `&#32;` keeps the mark exact, but writes bytes nobody typed for a difference nobody can see (D3), and a file holding one does not open today.

### 2026-12-07 · Punctuation at a mark's edge against a word is left open

**Decision** — A delimiter with a letter or digit on its outer side and punctuation on its inner side still loses its mark, and is recorded as open: punctuation typed at a mark's inner edge (`w*e.*w`), or a letter typed against a mark whose contents start or end with another mark's delimiter (`z~~*b*~~`).
**Rejected** — Writing the punctuation outside the mark, as whitespace is; swapping the nesting of the two marks; writing the mark as HTML.
**Why** — No delimiter can open or close there, whichever mark is outside, so the only fixes change what the reader sees (a full stop that is no longer italic) or put HTML in the file, and either is a choice for Erez rather than a fix.

## What was done

**Done and tested**, in one stage as planned. `modelInlineSourceInto` writes a
mark through `modelPeelMarkEdge`, which splits the whitespace and line breaks
off both edges of its contents, through nested marks and by the bytes that
will be written, and writes them outside the delimiters, or bare where
nothing else is left; and records where each mark's delimiters landed, so
`modelRespellMarks` can write an `_` mark with `*` once the whole block is
written and a letter beside it is known. The CHANGELOG entry for this commit
has the prose. The `model` suite's new checks pass and fifteen of them fail
against `573585b`'s `model.js`; the two new Playwright cases pass in all three
engines and fail against it in Chromium; `npm test` and the full Playwright
run pass. A fuzz typing letters, spaces and punctuation at marks' edges
(`flank2.mjs` in the session's scratchpad: twenty kinds of paragraph, with
single marks, nested marks, marks inside a link, a quote and a list item, a
line break inside a mark, and two marks side by side; the written bytes
reparsed and compared character by character with whitespace placement
ignored) is never worse than `573585b` over seeds 1, 3 and 11, and fixes
423–539 cases per twenty thousand; every case it still finds wrong is the
punctuation case below. It types and never deletes, and its table base wrote
nothing, so deletions and table cells rest on the `model` suite's checks.

Open, found by this work and not fixed by it:

- punctuation typed at a mark's inner edge against a letter outside,
  `w*e.*w`, and a letter against a mark that opens or closes with another
  mark's delimiter, `z~~*b*~~`, decided above as left open;
- a file holding an entity for a space — `&nbsp;`, `&#32;`, `&#160;` —
  throws as it opens ("cannot recover the raw spelling of a text node"), at
  `573585b` as now.

Reviewed by: a read-only subagent that had not seen the work, against the staged diff, briefed with docs/reviewer.md. It reran the `model` suite with the new and the old `model.js`, `format-marks.spec.mjs` in three engines and the fuzz on seeds 3 and 5, extended the fuzz with neighbouring-mark bases, and found the two items in the Review below.

## Review · 2026-12-07

### An `_` mark respelt with `*` merges with a `*` mark right beside it

**Found** — `front/model.js`, `modelRespellMarks`: the respell judged only the letters either side of the `_` mark, not whether the `*` it writes touches another `*` run. `a __s__**t** b` with a letter typed before `s` wrote `a a**s****t** b`, reading back as bold `s****t`; the same collision happened at `573585b` with no respell, deleting the space in `*a* *b* c`.

**Done when**

- [x] `a __s__**t** b`, letter typed before `s` → reopens with `s` and `t` bold and no `*` or `_` visible
- [x] `x _e_*c* y`, letter typed before `e` → reopens with `e` and `c` italic and no `*` visible
- [x] `*a*_b_ c`, letter typed after `b` → reopens with `a` and `b` italic and no `*` visible
- [x] `*a* _b_ c` with both spaces deleted → reopens with `a` and `b` italic and no `*` visible
- [x] `*a* *b* c` with the space between deleted → reopens with `a` and `b` italic and no `*` visible
- [x] `a _e_ b` with a letter typed before `e`, no neighbouring `*` run → still writes `a x*e* b`
- [x] `x _e_ **c**` with letters typed against both → reads back with `e` italic and `c` bold (`x*e***c**`)

**Not asked** — HTML in the file. A change to the tree's marks while typing. Respelling marks no letter reaches.

### The record's fuzz claim is wider than the fuzz

**Found** — this file's What was done and the CHANGELOG entry said every case the fuzz still found wrong was punctuation, but the fuzz's table base wrote nothing, and no base put two marks side by side.

**Done when**

- [x] The What-was-done fuzz sentence → names the bases the fuzz exercises, and what it does not reach
- [x] The Open list → names the neighbouring-mark collision unless it is fixed here (it is fixed here)
- [x] The CHANGELOG entry's fuzz sentence → says the same as this file

**Not asked** — A new automated fuzz suite in `tests/`.

## What was done

Both review items answered, **done and tested**. Two marks of one kind
whose delimiters come to touch, a closer straight before an opener in the
same character, are written as one mark (`modelRespellMarks`), since `*ab*`
reads back as the two did and `*a**b*` does not; that covers a respelt `_`
meeting a `*` mark and the space between two marks deleted, which `573585b`
got wrong too. Seven `model` checks, the reviewer's cases, pass and fail
against `573585b`. The fuzz above gained the neighbouring-mark bases and lost
the table base that wrote nothing, and the first section's fuzz sentence says
what it reaches. `npm test` and `format-marks.spec.mjs` pass.

Reviewed by: the same read-only subagent, rereading the restaged diff against the Review above by docs/reviewer.md. It found every Done-when line holding, probed nested and chained joints against `573585b`, and found the item in the second Review below.

## Review · 2026-12-07, second reading

### Joining two outer marks makes their inner marks collide

**Found** — `front/model.js`, `modelRespellMarks`'s joint pass: it removed the closer and opener between two outer marks as text, which put the inner marks' delimiters together without joining them. `***a*** ***b*** c` with the space deleted, right at `573585b` as `***a******b*** c`, wrote `***a****b*** c` and lost its marks; so did `~~*a*~~ ~~*b*~~ c`, `**x *a*** ***b* y** c` and `*a **b*** ***c** d* e`.

**Done when**

- [x] `***a*** ***b*** c`, space between deleted → reopens with `a` and `b` both bold and italic and no `*` visible
- [x] `~~*a*~~ ~~*b*~~ c`, space between deleted → reopens with `a` and `b` both struck through and italic and no `*` or `~` visible
- [x] `**x *a*** ***b* y** c`, space between `a` and `b` deleted → reopens with `x a b y` bold, `a` and `b` italic, and no `*` visible
- [x] `*a **b*** ***c** d* e`, space between `b` and `c` deleted → reopens with `a b c d` italic, `b` and `c` bold, and no `*` visible
- [x] `***a*** **b** c` and `**a** ***b*** c`, space deleted → still read back as before (both right)
- [x] The cases from the first review, and `~~a~~ ~~b~~ c` → still write one joined mark

**Not asked** — HTML in the file. Merging marks in the tree. Any change to a block whose marks do not touch.

## What was done

The second reading answered, **done and tested**. The join is made on the
tree rather than the text: `modelRespellMarks` hands back the pairs of marks
whose delimiters touch, `modelJoinMarks` makes each pair one mark in a copy
of the tree (the model's own tree is not changed), and `modelInlineSource`
writes the copy again, until nothing touches; so the marks inside two joined
marks, brought together, are joined on the next pass. Seven more `model`
checks, the reviewer's cases and a strikethrough pair, read back right at
`573585b` as well and pin that they still do. The fuzz now deletes as well
as types, and gained the reviewer's nested-neighbour paragraphs and one with
every kind of mark side by side, twenty-six kinds in all, still no table:
never worse than `573585b` over seeds 1, 3 and 11, fixing 697–781 cases per
twenty thousand, and every case it still finds wrong is a delimiter with a
letter on its outer side and punctuation on its inner side, the open item
above, widened to say so. `npm test` and the full Playwright run pass.

Reviewed by: the same read-only subagent, a third reading of the restaged diff by docs/reviewer.md, with no findings. It checked each second-reading case by splice, emit and reparse, with chains of four, joins inside a link and three marks deep; confirmed the emit loop ends and `modelJoinMarks` changes only copies; and reran the delete-and-type fuzz on four more seeds with a snapshot of the tree, finding nothing right at `573585b` and wrong after and the tree never changed.
