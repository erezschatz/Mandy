# A dragged piece of a line lands as the text it was

## Context

Asked by Erez on 2026-12-07, from the last item of the open list in
tasks/typed-delimiters-whole-block.md: a paragraph's continuation line that
reads as a reference definition, `p\n[b]: v`, dragged elsewhere lands as a
definition and shows nothing.

Probing found the item is one case of a wider fault. A drag inside the editor
carries the markdown for a range of one block (`modelInlineSourceRange`) and
the drop parses it as blocks, like a paste. A range that is inline text in its
own block can start with something that opens a block when it starts a line:

- `[b]: v` taken from a continuation line lands as a definition, and vanishes;
- `# x` taken from the middle of `a # x b` lands as a heading, and its `#` is
  lost when it joins the paragraph it was dropped into;
- `- x`, `> x`, `2. x` land as a list, a quote, a list;
- `***` taken from `a *** b` lands as a rule.

Each is text on screen before the drag, and something else after it. The drop
can only ever land inline content — a drag across two blocks is refused — so
whatever the fragment is, it should land as one paragraph's inline content,
the same text with the same marks.

A paragraph's own emitter already has the guard for this:
`modelEscapeLineStarts` escapes whatever block marker starts a line until the
parser reads the content as one paragraph. The drag fragment never passes
through it.

### The plan

One stage, in `front/model.js` and the drop in `front/model-input.js`.

- **The drop guards the fragment's line starts before parsing it**, through
  `modelEscapeLineStarts`, so it reads as one paragraph. When even the guarded
  fragment is not one paragraph, the drop parses it as it does now.
- **The guard's backslashes are taken back out of what landed.** The fragment
  always merges into the paragraph it was dropped in, whose emitter guards its
  own line starts, so a backslash put in only for the parse would sit in the
  file mid-line for no reason, `q\# x r`. Each one is taken out of the raw
  spelling of the text it landed in, and the result is checked by writing the
  landed tree again: when that does not give the fragment back exactly, the
  backslashes stay, which reads the same.
- **A definition-shaped line is escaped at its colon, not its bracket.**
  `\[b]: v` turns a defined `[b]` from a link into text; `[b]\: v` stops the
  line being a definition and leaves `[b]` whatever it was, link or text. This
  is `modelEscapeLineStarts`'s rule, so it applies to a paragraph's own lines
  too: typed `[a]: /u` in a new paragraph is written `[a]\: /u` where it was
  `\[a]: /u`. A label the colon rule cannot find keeps the bracket escape.
- **Checks**: `model` suite cases for each shape above, dragged into another
  paragraph and written, reading back as the text it was with no backslash
  left mid-line; a defined `[b]` dragged as `[b]: v` landing as a link; a
  fragment dropped at a paragraph's start keeping its guard; the typed
  definition check moved to the colon. A Playwright case dispatching a drag
  of a continuation line `[b]: v` through the real input layer in the three
  engines, if a synthetic drag reaches `modelInputDrop` there.

- [x] The `model` suite's drag checks pass, and fail with the drop's old parse
- [x] `drag-move.spec.mjs` passes in Chromium, Firefox and WebKit, and fails there with `439455f`'s `model-input.js`
- [x] A continuation line `[b]: v` and a `# x` from a line's middle, dragged by hand in a real browser, land as text and save that way (tests/fixtures/hand-check.md, section 6)

## Decisions

### 2026-12-07 · A dragged fragment is guarded at its line starts, and the guard taken back out

**Decision** — the drop guards the fragment's line starts with `modelEscapeLineStarts` before parsing it, then takes each backslash it added back out of the raw spelling of the text it landed in, keeping them when the landed tree would then write something other than the fragment.
**Rejected** — parsing the fragment as inline markdown with no block parse at all, which would need a paragraph built by hand around inline tokens, against the rule that a new block's tokens come from the parser; keeping the guard's backslashes, as a paste into a table cell does, which writes `q\# x r` into the file for a `#` that no longer starts a line.
**Why** — the paragraph the fragment lands in guards its own line starts when it is written, so the backslash is needed only for the fragment's own parse, and the moved text should be in the file as it was written.

### 2026-12-07 · A line reading as a reference definition is guarded at its colon

**Decision** — `modelEscapeLineStarts` escapes a definition-shaped line's colon, `[b]\: v`, leaving its label whole; a label it cannot find keeps the bracket escape.
**Rejected** — the bracket escape, `\[b]: v`, which it did until now.
**Why** — escaping the bracket turns a `[b]` the document defines from a link into text, and a dragged `[b]: v` whose `[b]` was a link landed as text; the colon escape stops the line being a definition and leaves `[b]` whatever it was. A typed `[a]: /u` in a new paragraph is now written `[a]\: /u`, which reads the same.

### 2026-12-07 · A dragged fragment keeps its edge spaces

**Decision** — the spaces at a dragged fragment's edges land with it where they land mid-line, written into the parse as character references and put back as spaces in what landed: ` x` dragged after `q` in `q r` is `q x r`. At a line's start or end, which the input layer tells the drop, they are left out, and so are spaces beside a break at the fragment's edge.
**Rejected** — letting the paragraph parse fold them everywhere, as the drop did, which loses a space a mouse selection often takes in and joins words; keeping them everywhere, which shows a space at a block's start or end that the file cannot hold.
**Why** — the drop should land the text that was dragged, and the source loses those spaces with the move, so folding them deletes them; but a space the file cannot hold would make the screen and the file disagree.

### 2026-12-07 · A break at the very end of an edited block is not written

**Decision** — `modelEmitLeaf` writes a block's inline content without the soft and hard breaks it ends with.
**Rejected** — taking the break out of the model where it is left, in the drop, which leaves every other way of leaving one — a Shift+Enter at the end, a deletion after a break — writing it.
**Why** — markdown cannot end a paragraph with a break: a backslash there is a literal backslash on reading back, and spaces or a newline are stripped, so writing it only ever put a visible `\` or an empty line into the file.

### 2026-12-07 · A break at either end of a dragged fragment is not carried

**Decision** — `modelDropBlocks` drops a break the fragment starts or ends with, and the spaces beside it, before parsing.
**Rejected** — carrying it, which has no spelling: a backslash break at the end of the landed paragraph's parse is a literal backslash, a two-space one is stripped, and the references for the edge spaces beside it were left in the file as `&#32;`.
**Why** — a break with nothing on one side of it is no line break in what lands, and markdown cannot end a paragraph with one; the emitter already writes none at a block's end.

### 2026-12-07 · A reference link pasted into a table cell is written inline unless the document defines it the same way

**Decision** — `modelCellBlocks` writes a pasted reference link inline, to the address it was pasted with, when the document does not define its label or defines it as another address or title.
**Rejected** — writing it in its own `[t][zz]` form, as before, which read back as text where the document has no `zz` and as a link to the document's address where it has another; carrying its definition into the document.
**Why** — the definition arrives as a block, and a cell holds one line of inline content with nowhere for one; writing the link inline keeps it a link to where it pointed.

## What was done

2026-12-07. **Done and tested** in the model and in three engines; the
CHANGELOG entry has the prose. `modelDropBlocks` in `front/model.js` reads a
drag's fragment back as one paragraph, and `modelInputDrop` uses it;
`modelEscapeLineStarts` guards a definition at its colon. Nine `model` checks
(each failing with the drop's old parse), the typed definition check moved to
the colon, a stub in the `model-input` suite, and `drag-move.spec.mjs`, whose
two cases fail with the old drop in all three engines. Where a continuation
line is dragged out of a paragraph, the paragraph writes an extra empty line
after what is left of it, `p` then two empty lines, at `439455f` as now; it
shows nothing and was left. Not reached by any suite: a drag made by a hand,
since the spec dispatches the drag's events, so the last box stays open for
tests/fixtures/hand-check.md's section 6, which gains the step.

Reviewed by: a read-only subagent that had not seen the work, against the staged diff, briefed with docs/reviewer.md. It ran `npm test`, `drag-move.spec.mjs` in three engines and again with `439455f`'s `model-input.js`, the `model` suite with the old drop parse, about seventy hand-made drags, typed definitions and cell pastes against the staged tree and HEAD, and a three-seed drop fuzz of about 14,500 fragments; it found the four items in the Review below.

## Review · 2026-12-07

### The colon guard lets a table cell's `[b]` turn into a link in the file

**Found** — `modelCellBlocks` wrote with `() => true` and parsed with no definitions, so its guard saw none: plain text `[b]: v` pasted into a cell, `[b]` defined, showed as text and was written `[b]\: v`, a link on reading back, where the bracket escape had kept it text. A mid-line `x [b] y` already diverged at `439455f`.

**Done when**

- [x] plain-text paste of `[b]: v` into a cell, `[b]` defined → the cell shows `[b]: v` as text, and the saved file reads back as text
- [x] the same paste with `[b]` undefined → text on screen and in the file, as now
- [x] `[b]: v` dragged into a cell, `[b]` defined → the screen and the file agree, link or text
- [x] `x [b] y` pasted or dropped into a cell, `[b]` defined → the screen and the file agree
- [x] `[b]: v` typed into a paragraph, `[b]` defined or not → still written `\[b]: v` or `[b]\: v`, and reads back as shown

**Not asked** — a change to the paragraph emitter or to `modelDropBlocks`.

### A backslash is still left mid-line, against the record's "no backslash"

**Found** — a fragment starting with whitespace, ` # x`, lost the space to the guard, the comparison gave up and the file held `q\# x r`; and the backslash was taken out of the first text on its line holding one of its kind, so `[a\:b]: v` cut the label's own `\:`, failed the check and kept `q[a\:b]\: v r`.

**Done when**

- [x] ` # x` dragged after `q` in `q r` → no backslash before the `#` in the file
- [x] ` - x`, `  # x` → the same, with no backslash
- [x] `[a\:b]: v` off a continuation line → the label's own `\:` is kept, and no backslash before the second colon
- [x] `# x`, `[b]: v` and the rest of the nine cases → unchanged
- [x] `# x` dropped at a paragraph's start → still `\# xq r`

**Not asked** — re-guarding the merged paragraph's mid-line text.

### A dragged fragment loses its edge whitespace (already at HEAD)

**Found** — the fragment was parsed as a paragraph, which strips its edge whitespace: ` x` or `x ` dragged after `q` in `q r` landed as `qx r`.

**Done when**

- [x] ` x` dragged after `q` in `q r` → `q x r` on screen and in the file
- [x] `x ` dragged after `q` → `qx  r`, or a decision recorded that the edge spaces fold
- [x] ` # x` → `q # x r`, with no backslash
- [x] a fragment with no edge whitespace → unchanged

**Not asked** — a change to `modelInlineSourceRange`'s range.

### The hand-check step builds a shape whose leftover writes a visible backslash (already at HEAD)

**Found** — the step's two-line paragraph is made with Shift+Enter, a hard break; dragging the second line away leaves the break at the end of `p`, written `p\` where the document spells breaks `\`, which reads back with a literal backslash. The record said the leftover shows nothing, and the step's expected outcome did not name `p`.

**Done when**

- [x] `p`, Shift+Enter, `[b]: v`, with `[b]: v` then dragged away, in a document using `\` breaks → the file's `p` line reads back as `p`, with no backslash
- [x] the same with two-space breaks → `p`
- [x] the softbreak case `p\n[b]: v` → `p`
- [x] tests/fixtures/hand-check.md's drag step read for what it expects → its italic line names the `p` line as `p` alone, with nothing after it

**Not asked** — a change to the drop itself.

## What was done

2026-12-07, the review answered. **Done and tested.** `modelCellBlocks`
writes and parses with the document's definitions; `modelDropBlocks` carries
a fragment's edge spaces through the parse as character references and puts
them back, and takes each guard backslash out of the text holding it, counted
along its line; `modelEmitLeaf` writes no break a block ends with, which also
takes away the extra empty line the first record left standing; the
`modelEscapeLineStarts` doc comment names the colon rule; the hand step names
Shift+Enter and what the `p` line holds. Fifteen more `model` checks — seven
edge-space and one escaped-label drag, three left-behind breaks, four cell
pastes and drags — of which fourteen fail with the reviewed `model.js` and
the undefined-label cell paste passes there too, as it should. The hand box
stays open.

Reviewed by: the same read-only subagent, second reading of the restaged diff by docs/reviewer.md. It ran `npm test`, `drag-move.spec.mjs` in three engines, the new `model` checks against the reviewed `model.js` (fourteen failing, as recorded), and about 120 drags, break edits and cell pastes against the staged tree and `439455f`; it found the four items in the second Review below.

## Review · 2026-12-07 · second reading

### A dragged fragment's edge spaces show on screen but are lost from the file at a block's edge

**Found** — `modelDropBlocks` put the edge spaces back wherever the fragment landed, and at a block's start or end, where the file cannot hold them, the screen showed ` xq r` and the file held `xq r`; the same at a quote's paragraph's, an item's and a heading's start, and a heading's end.

**Done when**

- [x] ` x` dropped at the start of a paragraph, a quote's paragraph, an item or a heading → the screen and the file agree
- [x] `x ` dropped at the end of any of those → the screen and the file agree
- [x] ` # x` dropped at a paragraph's start → the screen and the file agree, and the file has `\#`
- [x] ` x` and `x ` dropped mid-line → `q x r` and `qx  r`, as now
- [x] ` x` dropped into a table cell → `xq r`, as now

**Not asked** — trimming edge spaces on a mid-line drop.

### An edge space next to a line break changes meaning, or leaves `&#32;` in the file

**Found** — whitespace at the fragment's ends was taken as edge spaces even beside a newline: a trailing space after a break moved to the next line's start, leading spaces before a break were respelt as a hard break, and a fragment ending in a break failed its check and kept `&#32;` in the file. A fragment ending in a `\` break landed with a literal backslash at `439455f` already.

**Done when**

- [x] ` x  \n ` dragged after `q` in `q r` → the screen and the file agree, and the file has no `&#32;`
- [x] `  \ny` dragged after `q` → the screen and the file agree on a hard break or a softbreak
- [x] ` x  \n` and ` x\\\n` dragged after `q` → no `&#32;` and no literal backslash, on screen or in the file
- [x] `x  \ny` and `\\\ny` dragged mid-line → `qx  \ny r` and `q\\\ny r`, as now
- [x] ` x`, `x `, ` **x** ` and ` &amp;` → as now

**Not asked** — carrying a break at a fragment's end across the drop, unless a decision says so.

### A break at a block's end inside a mark is still written

**Found** — `modelEmitLeaf`'s trim looked only at the block's top-level last inline, so a line dragged off `**p\nx**` wrote `**p**` and an empty line, and one off `*p\\\nx*` wrote `*p*\`, a literal backslash on reading back. The same at `439455f`.

**Done when**

- [x] a line dragged off `*p\\\nx*` → the file holds `*p*` alone, with no backslash
- [x] a line dragged off `**p\nx**` → `**p**`, with no extra empty line
- [x] a line dragged off `[p\nx](u)` → the screen and the file agree
- [x] a top-level trailing break in a paragraph, item, quote or heading, in either break spelling → not written, as now
- [x] a break followed by typed text → written, as now

**Not asked** — a change to the drop.

### A reference link pasted into a cell whose label the document doesn't define lands as text

**Found** — `modelCellBlocks` kept a pasted reference link's `[t][zz]` form while its definition was flattened away, so with `zz` undefined in the document the cell showed text, and with `zz` defined as another address the link pointed there. The same at `439455f`.

**Done when**

- [x] `[t][zz]` with its definition pasted into a cell, `zz` undefined in the document → a link to `/u`, on screen and in the file
- [x] the same, with `zz` defined in the document as `/other` → a link to `/u`
- [x] a `[t][b]` link dragged into a cell, with `b` defined → a link, as now
- [x] text `[b]: v` and `x [b] y` pasted with `b` defined → text, as now

**Not asked** — a definition carried into the document by a cell paste.

## What was done

2026-12-07, the second reading answered. **Done and tested.** The drop tells
`modelDropBlocks` whether each edge lands mid-line, and edge spaces land only
there; a break at either end of the fragment, with the spaces beside it, is
left out before the parse; a try that does not write back exactly falls back
to the guard alone, never to a reference left in the file
(`modelDropLanding`). `modelDropTrailingBreaks` takes the trailing break out
at any depth of the last node, copying the path rather than touching the
model. `modelCellBlocks` writes a pasted reference link inline unless the
document defines its label the same way. Seventeen more `model` checks —
eight drags at a block's edge and beside breaks, four into containers' edges,
three breaks inside marks, two reference links into cells — of which
fifteen fail with the second-reading `model.js` and the two mid-line breaks,
there as "as now", pass there too. At `439455f` thirty of the forty-one new
checks fail and eleven hold, which the CHANGELOG names. `npm test` and
Playwright in three engines pass, but for "a keyboard click after a press on
the bar still hides it" in Chromium, which fails one run in twenty both with
this change and at `439455f` — the flake tasks/digit-after-equation.md
recorded, not this change's.

Reviewed by: the same read-only subagent, third reading of the restaged diff by docs/reviewer.md. It ran `npm test`, `drag-move.spec.mjs` in three engines, the staged `model` suite against `439455f` with the old drop parse shimmed in (31 of 1308 failing, as recorded), and about ninety drags, trailing-break edits and cell pastes; it found the three items in the third Review below.

## Review · 2026-12-07 · third reading

### A fragment that is only breaks is deleted from its paragraph and never lands

**Found** — `modelInputDrop` let a fragment through when `moved.trim()` was not empty, which a lone backslash break passes; the splice took it out of the source, `modelDropBlocks` landed nothing, and no render or `input` followed, so the model lost the break while the screen showed it, with no undo entry, autosave or dirty flag. At `439455f` the same drag landed a literal `\`.

**Done when**

- [x] a selection of only a `\` break dragged into `q r` → nothing changes in the model or on screen
- [x] two `\` breaks in a row dragged → the same
- [x] a two-space break alone dragged → nothing changes, as now
- [x] `\` plus a newline then `y` dragged → `qy r`, as now

**Not asked** — carrying a lone break into the target.

### A fragment ending in two breaks lands a literal backslash

**Found** — `modelDropBlocks` stripped one break from the fragment's end, so `x` and two `\` breaks after it landed as `qx\ r`.

**Done when**

- [x] `x` and the two `\` breaks after it dragged after `q` → `qx r`
- [x] `x` and one `\` break → `qx r`, as now
- [x] `x` plus an escaped `\\` then a softbreak → `qx\ r`, keeping the literal backslash, as now

**Not asked** — anything at a fragment's start.

### A reference image pasted into a cell is lost, or points at the document's image

**Found** — the cell's `foreign` check read `data-ref-label`, which the parser stamps on links only, so a pasted `![alt][im]` with its definition kept its reference form: text where the document has no `[im]`, the document's image where it has another.

**Done when**

- [x] `![alt][im]` with its definition pasted into a cell, `im` undefined in the document → an image of the pasted address, on screen and in the file
- [x] the same, with the document defining `im` as another address → an image of the pasted address
- [x] the same, with the document defining `im` as the pasted address → `![alt][im]` kept
- [x] a reference link in the same cases → as now

**Not asked** — stamping images anywhere other than what this needs.

## What was done

2026-12-07, the third reading answered. **Done and tested.** The drop reads
its edges and parses the fragment before taking the source out — the
characters either side of a drop are the same before and after, since a
drop inside the range is refused — and does nothing when the fragment lands
no text. `modelDropBlocks` strips every break at either end of the fragment.
`modelReferenceLabelOf` reads an image's label off the tail it was written
with, `(…)` being inline, so the cell's check covers images without a parser
change. `modelDropTrailingBreaks` and its comment now sit above
`modelEmitLeaf`'s. Nine more `model` checks — three drags with breaks at the
end, two lone-break fragments, a reference link kept where the document
defines it the same way, and three reference images — and one `model-input`
check for the lone break; against the third-reading tree the two-break drag,
the two foreign images and the `model-input` check fail, and the rest hold
there, as the "as now" lines say they should.

Reviewed by: the same read-only subagent, fourth reading of the restaged diff by docs/reviewer.md. It ran `npm test` and `drag-move.spec.mjs` in three engines, and probed every same-block drop offset over eight ranges, ninety reference-image cell pastes and eighteen mixed break spellings, against `439455f` where relevant; it found the item in the fourth Review below, and one more noted in the record after it.

## Review · 2026-12-07 · fourth reading

### A space or tab before a `\` break at the fragment's start keeps the break

**Found** — `modelDropBlocks`' leading pattern matched spaces then a newline, or a bare `\` then a newline, but not spaces then `\` and a newline, so ` \` newline `x` dragged after `q` landed with its break, and at a paragraph's start opened it with an empty line.

**Done when**

- [x] ` \` newline `x` dragged after `q` in `q r` → `qx r`, with no break
- [x] the same dropped at a paragraph's start → `xq r`, with no break and no empty first line
- [x] a tab before the `\` → the same
- [x] `\` newline `x`, two spaces newline `x`, `x \` newline → as now

**Not asked** — any change to a break in the middle of a fragment.

## What was done

2026-12-07, the fourth reading answered. **Done and tested.** The leading
pattern takes any run of spaces, an optional backslash and a newline. Three
more `model` checks — a space and a tab before a leading `\` break, and the
same dropped at a paragraph's start — which fail against the fourth-reading
`model.js` and pass now.

Seen by the fourth reading and left, both at `439455f` as now: after a drag
the source paragraph keeps a space at its edge on screen that the file does
not hold, `a` dragged out of `a b` leaving ` b` — the model's standing rule
that a deletion leaves the whitespace it did not cover, which the emitter
writes trimmed and `modelEmitLeaf`'s comment records, applied to the drag's
half that is a deletion; and `modelParse`
throws "cannot recover the raw spelling" on an entity in an image's alt,
`![a &amp; b](u)`, and on an escaped bracket in a full reference label,
`[z][a\]b] x`, so a file holding either does not open. Neither is this
change's; the throw is proposed as a task of its own.

Reviewed by: the same read-only subagent, fifth reading of the restaged diff by docs/reviewer.md — ran `npm test` and `drag-move.spec.mjs` in three engines, probed `modelDropBlocks` on eighteen fragments with escaped-backslash and mixed-break starts and ends, checked the seen-and-left reasoning against `front/model.js`'s recorded rule; found nothing further, and the wording of the edge-space note was corrected from its reading.

## What was done

2026-12-28: **the drag is made with the mouse, and the task is done.**
`drag-move.spec.mjs` built its own `dragstart`, `dragover` and `drop` from
2026-12-07; it now presses inside a selection, moves and releases, and the
engine raises all three. Its two cases, and a third where the line is parted
from the one above by Shift+Enter as the hand check typed it, pass in
Playwright's Chromium and Firefox. The box that asked for a hand drag is ticked
on that, by the decision in
[6.10-hand-checks-under-machine.md](6.10-hand-checks-under-machine.md). WebKit
does not launch here and has not run the spec as it now is. No code changed.

Status: done

Reviewed by: the read-only subagents (unities:validator) that read stage 3 of [6.10-hand-checks-under-machine.md](6.10-hand-checks-under-machine.md), carrying out docs/reviewer.md against the staged diff and this file; none had a finding on this task, and the fourth ran its spec in Chromium and Firefox.
