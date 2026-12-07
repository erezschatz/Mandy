# A file holding an HTML entity opens

## Context

Found on 2026-12-07 while writing tasks/typed-flanking-marks.md's checks, and
recorded as open there: a file holding `*e&#32;*` throws as it opens, with
"cannot recover the raw spelling of a text node". Asked to be fixed the same
day. Probing at `8be2b1b` shows it is not only whitespace: every entity and
numeric character reference outside a code span throws — `&nbsp;`, `&#32;`,
`&#160;`, and `&amp;` and `&copy;` too. The `model` suite has asserted the
throw since stage 1 ("an HTML entity is a named, thrown failure"), on the
grounds that no oracle file carried one; `&nbsp;` is common in real markdown,
so opening such a file breaks the editor.

The cause is `modelScanEscaped` in `front/model.js`, which matches a leaf's
decoded text back onto its source bytes: it knows a backslash escape but not
an entity, which markdown-it decodes with no fixed width to match back
through, so it gives up and `modelLeafInline` throws.

### The plan

One stage, in `front/model.js`.

- **The scan decodes an entity.** At an `&` that starts a run shaped like
  markdown-it's own entity rule (a name of up to 32 letters and digits, or a
  decimal or hex number, then `;`), it decodes the run with the parser's own
  `md.utils.unescapeAll`, a numeric reference the parser cannot use reading
  as U+FFFD as the parser's rule makes it, and takes the run if the decoded
  text is what the parser's text holds next. A run the parser leaves literal
  (`&foo;`) falls through to the plain-character branch. So `raw` holds the
  entity as written, and an untouched file is written back byte for byte
  (D1). The scan takes `md` as a new argument; the image alt text and
  `modelFirstConstruct` share it.
- **An edited leaf keeps each entity whose character the edit did not
  touch.** An edit clears a leaf's `raw`, and the leaf is written afresh from
  its text, so `&nbsp;` would come back as a bare U+00A0 and `&#32;` as a
  space — which, at a mark's inner edge, `modelPeelMarkEdge` would then move
  outside the mark. The parse records each entity a text leaf held (where in
  its text, and its spelling) with the text it was read as; on writing an
  edited leaf, the entities inside the unchanged stretch at either end of its
  text, compared with that record, are written as they were, and the rest of
  the leaf afresh, as now. The whole-block pass judges the fresh parts
  against the kept entities like any untouched neighbour. Backslash escapes
  are not kept this way: an edited leaf respells them, as it does now.
- **A mark ending in an entity keeps it inside its delimiters**, since the
  peel decides by the bytes written, and the kept entity is not whitespace.
- **The stage-1 check that asserts the throw is replaced** by checks that
  the same file opens and round-trips.
- **Checks**, in the `model` suite, each run against `8be2b1b`'s `model.js`
  first to see it fail: `&nbsp;`, `&#32;` and `&#160;` mid-line, at a mark's
  edge, at a line's end before a soft and a hard break, and at a block's end,
  each opening and written back byte for byte; a named and a numeric entity
  that are not whitespace; a run the parser leaves literal; an entity in an
  image's alt text; an edit elsewhere in the same leaf keeping the entity's
  spelling; an edit in a sibling leaf of a mark ending in `&nbsp;` keeping it
  inside the delimiters; an edit that deletes the entity's character writing
  no entity.

Not in this stage: an image's alt text edited through the image dialog is
written afresh whole, entities included, as it is now.

- [x] The `model` suite's new checks pass, and fail against `8be2b1b`'s `model.js`

## Decisions

### 2026-12-07 · An edited leaf keeps its entities, and only its entities

**Decision** — A text leaf read with entities records where each was; when the leaf is written after an edit, an entity whose character lies whole in the unchanged stretch at either end of its text is written as it was, and everything else in the leaf afresh, escapes included.
**Rejected** — Writing an edited leaf wholly afresh, as before, which turns `&nbsp;` into a bare U+00A0 and `&#32;` into a space that a mark's edge then moves outside it; keeping the whole unchanged head and tail of the old spelling, escapes too, the way an autolink's text is kept, which would change what an edit does to every leaf holding an escape, well beyond this fix.
**Why** — An entity is usually there for something the bare character cannot do — a space that stays inside a mark, a no-break space the author can see in the file — so losing it on an unrelated edit changes the file's meaning or its readability; an unneeded escape respelt is the loss the model already accepts, and widening that is a decision of its own.

## What was done

**Done and tested**, in one stage as planned. `modelScanEscaped` decodes an
entity with `modelDecodeEntity` (markdown-it's entity rule's shape, decoded by
`md.utils.unescapeAll`, a refused numeric reference read as U+FFFD) and
reports each one it takes; `modelLeafInline` records them on a text leaf as
`entities`, and `modelKeepEntities` writes an edited leaf as its kept
entities and fresh text between, in `modelInlineSourceInto` and
`modelPeelMarkEdge` alike. The stage-1 check asserting the throw now asserts
the round trip. The `model` suite's new checks pass, and every one that opens
an entity fails against `8be2b1b`'s `model.js` (the literal `&foo;` and the
image alt text already opened); `npm test` passes. No hand check is owed
beyond hand-check.md's document in daily use: opening a file is `modelParse`,
which the suite runs with the app's own parser configuration. The CHANGELOG
entry has the prose.

Reviewed by: a read-only subagent that had not seen the work, against the staged diff, briefed with docs/reviewer.md. It reran the `model` suite against this change and against `8be2b1b`, probed casings, padded and surrogate references, nested entities and entities in a table cell, a reference label, a link title and an autolink, and found the item in the Review below.

## Review · 2026-12-07

### An entity is lost once its leaf has been edited on both sides of it

**Found** — `front/model.js`, `modelKeepEntities`: an edited leaf's text was compared with the text it was read as, not with what it held after its previous edit, and the model is not reparsed between keystrokes. A leaf edited before its entity and later after it found the entity in neither unchanged end: `A&nbsp;B and C`, `x` typed at the start and `y` at the end, wrote `xA B and Cy` with a bare U+00A0.

**Done when**

- [x] A leaf holding `&nbsp;` between two words, edited before the entity and then after it → written with `&nbsp;` as it was
- [x] The same for `&#32;`, `&#160;`, `&amp;` and `&copy;`, and for an entity inside a mark whose leaf is edited on both sides → each written as it was
- [x] An edit that deletes or replaces the entity's own character, at any point in the sequence → no entity written for it
- [x] A leaf edited on one side of its entity only → keeps the entity, as before
- [x] A file opened and not edited → written back byte for byte, as before
- [x] A backslash escape in an edited leaf → spelt afresh, as before

**Not asked** — Keeping the spelling of escapes, keeping entities in an image's alt text edited through its dialog, and reparsing the block after each keystroke.

## What was done

The review item answered, **done and tested**. Each edit that changes a text
leaf's text brings its entity record up to date (`modelRebaseEntities`, from
`modelInlineSplice`'s delete and insert, `modelInlineSplit` for both halves of
a split block, and the edge trim), so the next edit is compared with this
one's result; one edit changes one stretch, so the comparison is exact for
each. The record is replaced, never changed in place, since an undo state
shares it. New `model` checks for the reviewer's cases, edits after and then
before an entity, a deletion mid-sequence, an escape beside one, and a
paragraph split between two entities whose halves are then edited, pass, and
fail against both `8be2b1b` and the first reading's `model.js`; `npm test`
passes.

Reviewed by: the same read-only subagent, a second reading of the restaged diff by docs/reviewer.md. It found every Done-when line holding but the third in one case, probed an undo fork taken between two edits, and found the item in the second Review below.

## Review · 2026-12-07, second reading

### Deleting one of two touching entities that decode to the same character can keep the wrong spelling

**Found** — `front/model.js`, `modelRebaseEntities` and `modelEntitiesLeft`: the rebase found what an edit touched by comparing the texts before and after it from each end, which cannot tell which of two touching entities for one character was deleted. In `a&nbsp;&#160;b`, deleting the first wrote `a&nbsp;b`, keeping the deleted spelling and dropping the untouched one.

**Done when**

- [x] In `a&nbsp;&#160;b`, the first no-break space deleted → written `a&#160;b`
- [x] In the same leaf, the second deleted → written `a&nbsp;b`
- [x] A character typed between, before or after two touching same-character entities → both written as they were
- [x] Touching entities for different characters (`&amp;&copy;`), either one deleted → the other written as it was, as before
- [x] A leaf edited before and then after its entity, in either order → the entity written as it was, as before
- [x] A file opened and not edited → written back byte for byte, as before

**Not asked** — Keeping the spelling of escapes, and reparsing the block after each keystroke.

## What was done

The second reading answered, **done and tested**. Every edit path hands
`modelRebaseEntities` the range it replaced — the splice's delete and insert,
each half of a split, the edge trim — and the record drops the entities that
range touched and moves those after it, so which of two touching entities was
deleted is the range's answer, not the text's. The comparison from each end
stays only as the fallback for a path that does not rebase, where it can lose
a spelling but never write a wrong character. Seven `model` checks, the
reviewer's cases, pass; the one deleting the first of two touching no-break
spaces fails against the first reading's `model.js` and the rest pin what was
already right. `npm test` passes.

Reviewed by: the same read-only subagent, a third reading of the restaged diff by docs/reviewer.md, with no findings. It ran every case of both Reviews against the code, rechecked a two-character entity cut by typing, a deletion mid-sequence and an undo fork's own record, and reran the `model` suite.
