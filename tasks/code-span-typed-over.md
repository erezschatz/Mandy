# Text typed over a code span stays code

## Context

Asked by Erez on 2026-12-07, from the open list in
tasks/typed-delimiters-whole-block.md: a code span loses its code when its
whole word is selected and typed over, where a bold word keeps its bold.
Double-click `npm` in ``run `npm` now`` and type `pnpm`: the result is
`run pnpm now`, plain. Probing found a second shape of the same fault:
selecting the start of a span, `np` in `` `npm` ``, and typing writes the
letter outside the code, `` run x`m` now ``.

Bold survives because the input layer reads the selection's marks before the
splice and gives the typed text the same marks after it
(`modelInputMarksOf`, `modelInputMarkTyped`). Code is not a mark but a leaf:
`modelInlineSplice` removes a code-span leaf the selection covers whole, and
lands the typed text in whatever leaf `modelInlineAt` finds at the start,
which is the text to its left.

The fix was built before this plan was written, while probing the second
shape, against CLAUDE.md's rule; the plan below is what was built.

### The plan

One stage, in `modelInlineSplice`.

- **Text typed over a selection inside one code span goes into the span**:
  the selected part of the span's content is replaced by the typed text, in
  place, so the whole word, its start, its end and its middle all stay code.
  The selection may also take in whitespace either side of the span, which
  is deleted as before; anything else in it — other text, another span, a
  mark's text, an atom, a break — and the old path applies, since that
  selection is not "inside a code span".
- **Not a mark-style inheritance in the input layer**: turning the typed text
  into code after the splice would leave it beside the remainder of the span
  when only part was selected, two touching code spans that read back as one
  with backticks in it.
- **Checks**: `model` suite cases for the whole word, each edge, the middle,
  a span at either end of the paragraph, a span inside bold, a selection
  taking in the spaces around a span (stays code), and a selection reaching
  past the span into text or across two spans (plain, as before) — each run
  against `a4938a9`'s `model.js` to see it fail where it should, and each
  reparsed from what is written. A Playwright case in
  `inline-code-links.spec.mjs` double-clicks a code word and types over it.

- [x] The `model` suite's new checks pass, and fail against `a4938a9`'s `model.js` where they should

## Decisions

### 2026-12-07 · Text typed over a code span goes into the span, in the splice

**Decision** — `modelInlineSplice` puts text typed over a selection inside one code span (plus whitespace around it) into the span's content in place, replacing the selected part.
**Rejected** — Restoring code after the edit in the input layer, the way marks are restored, which with part of a span selected leaves two code spans touching that read back as one with backticks in it; making any selection that touches a code span typed over as code, which would turn the text of a selection reaching past the span into code too.
**Why** — A code span is one leaf whose content is the text, so editing that content is the edit the user made; and the splice is the one place every typing path goes through.

## What was done

**Done and tested**, in one stage as planned, built before the plan was
written (see Context). `modelSpliceCodeTarget` finds the one code span a
selection lies in, and `modelInlineSplice` replaces the selected part of its
content with the typed text instead of removing it and typing beside it. The
CHANGELOG entry has the prose. Of the `model` suite's nine new "stays code"
checks, seven fail against `a4938a9`'s `model.js` (the end and the middle
already worked) and all pass now; the three "plain, as before" pass in both.
The Playwright case passes in all three engines and fails against `a4938a9`
in Chromium. `npm test` and the full Playwright run pass.
tasks/typed-delimiters-whole-block.md marks the item closed.

Reviewed by: a read-only subagent that had not seen the work, against the staged diff, briefed with docs/reviewer.md. It ran the `model` suite against the staged and `a4938a9`'s `model.js` and `inline-code-links.spec.mjs` in three engines, probed about thirty splices through the real `model.js` with the input layer's mark inheritance, written and reparsed, read every caller of `modelInlineSplice`, and found the three items in the Review below.

## Review · 2026-12-07

### A code word inside a mark, typed over with the space beside it selected, loses the mark in the file

**Found** — `front/model.js`, `modelSpliceCodeTarget`: the whitespace allowance took in a space outside the mark around the span, deleted it, and kept the typed text code inside the mark, so ``run **`npm`** now`` with `npm ` typed over as `yarn` wrote ``run **`yarn`**now``, whose closer cannot close. At `a4938a9` it wrote `run **yarn**now`, which reads bold.

**Done when**

- [x] ``run **`npm`** now``, 4..8 typed `yarn` → what is written reads back as bold code, or as bold `yarn`, with no literal `**`
- [x] the same with `*…*` and `~~…~~` → reads back with the mark
- [x] the same with the leading space selected (3..7) → reads back with the mark
- [x] ``run `npm` now``, 4..8 and 3..8, no mark → still code, as before
- [x] ``run **`npm`** now``, 4..7 (no whitespace) → ``run **`yarn`** now``, as before

**Not asked** — fixing the general punctuation-against-a-word flanking item tasks/typed-flanking-marks.md keeps open.

### Typing a space over a code word leaves a code span holding only a space

**Found** — `modelInlineSplice`'s code path took any non-empty typed text, so a space typed over ``run `npm` now`` wrote ``run ` ` now``, where a bold word typed over with a space goes plain, since a mark never starts with a space.

**Done when**

- [x] ``run `npm` now``, 4..7 typed `" "` → plain, as a bold word typed over with a space
- [x] ``run `npm` now``, 4..7 typed `pnpm` → ``run `pnpm` now``, as before
- [x] ``run `npm` now``, 4..7 typed `" p "` → code `" p "` that reads back unchanged, as before

**Not asked** — any change to how typed spaces behave at a mark's edge.

### Two comments detached from what they describe

**Found** — `modelSpliceCodeTarget` was inserted between `modelInlineSplice`'s JSDoc and the function, and the new Playwright case below the comment of "Code over a whole paragraph makes it a code block".

**Done when**

- [x] `front/model.js` read at `function modelInlineSplice` → its JSDoc is the line above it, and `modelSpliceCodeTarget`'s comment the line above that function
- [x] `tests/browser/inline-code-links.spec.mjs` read at "Code over a whole paragraph makes it a code block" → the "Until step 5…" comment is the line above it

**Not asked** — any other reformatting.

## What was done

The review answered, **done and tested**. `modelSpliceCodeTarget` now takes
whitespace only from text in the same list as the span, under the same
marks; a selection that takes in the space outside a mark around the span
goes the old way, and the input layer gives the typed text the mark back
(`run **yarn**now`). Whitespace alone typed over a code word goes the plain
way too. The helper sits above `modelInlineSplice`'s JSDoc, and the test
above the comment it was cut off from. Seven more `model` checks: two that
stay code (the space after the span selected, a letter with spaces around it)
and fail before, and five typed over plain as before. A second Playwright
case selects a bold code word and the space after it and types over it: the
word keeps its bold, in three engines.

Found by the review and kept, since they follow from the decision: an IME
composition over a code word, and a spellcheck or autocorrect replacement of
one, now stay code too, being the same splice; and text holding a newline
typed into a code span, which used to make the save throw ("could not escape
to a flat reparse"), is now written with the newline and reads back with a
space in its place, as a code span holds no line break. A paste over a code
word is plain, as over a bold word.

Reviewed by: a fresh read-only subagent (second reading of the restaged diff, by docs/reviewer.md) — ran the `model` suite and `inline-code-links.spec.mjs` in Chromium, Firefox and WebKit, checked every Done-when line of the three review items and about fifteen nested-mark and link cases through the real model.js, writing and reparsing each; found nothing further.
