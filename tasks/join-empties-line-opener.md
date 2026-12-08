# A join leaves an outer item with no line when the text opened it too

## Context

Found on 2026-12-08 by the second reader of
[join-leaves-empty-item.md](join-leaves-empty-item.md)'s change, and not
fixed there: that change carries what the item a join empties holds under
the item the text joined, and reaches the item the paragraph opens and one
whose opening quote holds only the paragraph and blank `>` lines, but not
an outer item that the same line opens.

When the paragraph a join takes away is on a line that opens more than one
container — `- - b`, an item opening with an item, or `- > b` whose quote
holds more after `b` — the inner container is left holding the rest, and
the outer item is left with no line of its own. `- a`, `- - b`, `  - c`,
`b` joined onto `a`, is written `- ab`, `  - c`, and the screen draws `c`
under an empty outer item. `- a`, `- > b`, `  > - c`, joined, keeps an item
holding only the quote with `c` in it. `- a`, `- - b`, `    - c`, `  - d`
writes `d` a level from where it is drawn. Before join-leaves-empty-item
none of these carried anything either. Where the text above is in another
quote, join-leaves-empty-item refuses the join of `- - b` rather than leave
the outer item empty, and reaching that item would let it through.

### The plan (2026-12-08)

`modelJoinCarry` today finds one item: the one the joined paragraph opens,
climbing only through quotes that hold nothing else. It is widened to the
whole chain of containers the paragraph's line opens, from the paragraph up
to the outermost item on that line (`- - b`, `- > b`, `- > - b`). At each
level what the container holds besides the line is carried under the item
the text joined, innermost first, which is their order in the file:

- an item in the chain is dissolved: its other children are carried as they
  are, at the item's content column;
- a quote or a list in the chain is kept, with the child the line opens
  taken out of it, and carried whole, a quote's leading blank `>` lines
  dropped — so `- > b`, `  > - c` carries the quote holding `- c`, and
  `- - b`, `  - c` the list holding `c`;
- a level holding nothing but blank `>` lines carries nothing.

Each carried block moves by the difference between the joined item's
content column and the column of the item it stood in, through
`modelShiftUnder`. The outermost item is then removed whole, so no bullet
is left with no line of its own; lists carried in beside a list of the
same kind are joined, as now (`modelJoinCarried`).

Where the text above is behind a different quote chain, the rule of
join-leaves-empty-item applies to the outermost item: what it holds goes
one level out, where it stood, when it opens its list; otherwise the join
is refused. Since the climb now reaches the outermost item, the two
refusals for "a level the item's own line opens" are no longer reachable
and go. A block inside a quote of the chain cannot be carried out of it,
since its quote chain is recorded rather than composed: a join that would
do that is refused. (Changed after the design reading: it goes one level
out inside that quote instead, and the quote carries it.) The tab guard (`modelMoveCodeTabbed`) applies to each
carried block that moves.

Both callers — Backspace's `modelMergeBlocks` and a selection deletion in
`model-input.js` — go through `modelCarryRest`, which removes the outermost
item; their own pruning of the paragraph then finds it already gone.

Stages: one. The `model` suite gains a join for each box below, each
written, read back as drawn but for tightness, and the same through a
selection deletion; the shapes join-leaves-empty-item checks keep passing.
(As built, the `model` suite cannot drive a selection deletion, which is
`model-input.js`'s; one Playwright check deletes a selection into the
chain, and a sweep of the reader's covers the rest — see What was done.)

- [x] `- a`, `- - b`, `  - c`, `b` joined onto `a`, written and read back → every leaf where the screen draws it, and no bullet holding nothing of its own
- [x] `- a`, `- > b`, `  > - c`, joined → read back as drawn
- [x] `- a`, `- > b`, `  >`, `  > more`, joined → read back as drawn
- [x] `- a`, `- - b`, `    - c`, `  - d`, joined → `d` reads back at the depth the screen draws it
- [x] `> q`, blank, `- - b`, `    - c` and `- a`, blank, `> - - b`, `>     - c`, joined → no longer refused, and read back as drawn

## Decisions

### 2026-12-08 · A join takes every container its line opens, and the outermost item goes

**Decision** — When the paragraph a join takes away is on a line that opens
more than one container, each gives up what it holds besides that line,
carried under the item the text joined in file order — an item dissolved,
a quote or a list carried whole without the line — and the outermost item
the line opens is removed. Where the quote chains differ, the outermost
item's level decides as join-leaves-empty-item's rule does, and its two
refusals for a level the item's own line opens go, being unreachable. A
block inside a quote the line opens is not carried out of it: what an item
inside such a quote holds goes one level out inside the quote, where the
item stood, as join-leaves-empty-item sends it one level out across
differing quotes, and the quote carries it.
**Rejected** — Leaving the outer item holding the rest, which cannot be
written: its line went with the paragraph. Refusing every join from such a
line, which keeps the file safe and makes Backspace do nothing on a shape
people type; and, on the same ground, refusing the join of an item inside a
quote the line opens (`- > - b`), which the first build did. Moving what an item inside a chain quote holds out of the
quote by rewriting its chain, which the model does not do anywhere: a
chain is recorded, not composed.
**Why** — It is join-leaves-empty-item's decision, which the user made on
2026-12-08, carried up the line: what the emptied item held goes under the
item above, as in most editors, and nothing is left with no line of its
own.

## What was done

### 2026-12-08 — done and tested

`modelJoinCarry` climbs from the paragraph to the outermost item its line
opens and gathers what each level holds besides the line; `modelCarryRest`
moves exactly those blocks, by identity, under the joined item — or, for
an item inside a quote the line opens, one level out inside that quote,
which is then carried — shifted from the column of the item it stood in,
and removes the outermost item; the callers no longer prune a paragraph
already removed with it. `modelItemColumn` measures an item opened on its
parent item's line from the parent's column, so what such an item held
lands at the joined item's column; `modelQuoteBlankGap` is the one blank
`>` line test, which `modelPruneBlock` asks too. After the cold reading,
`modelItemColumn` reads an item opened on a container's line off the line
itself, since parse records it with the line's first item's marker; a list
carried without the line's item is written from its start; and what lands
under a block it did not stand under before takes a blank line where it
would read as part of it. After the second cold reading, a list or quote
standing straight in a quote the line opens keeps its column, a quote's
blank `>` line after a quote the line opens in it stays, and a paragraph
further down an item opened on its parent's line keeps its own indent past
that item's real column (`modelCarryExtra`). Thirty-seven `model` checks — the five boxes, a
line opening three items, a paragraph or an item after, inside a quote,
four inside a quote the line opens, three with a paragraph after a carried
list or quote, four with the line under a nested item, two numbered lists,
and two one level out with no blank line above, six with the rest of a
list in a quote the line opens, two with a blank `>` line after a nested
quote, and two with a paragraph further down the inner item — each written and read
back as drawn but for tightness; two checks join-leaves-empty-item pinned
at two columns past now land at the joined item's column, and its four
refusals of a line opening more than one container now join. The cold
reader's sweep of 1300 joins — five texts above, eight openers, seventeen
tails, tight and loose — now reads back as drawn in 1130 (596 before), loses
nothing, refuses nothing, and diverges in none that read back before; what
still diverges is older, filed as
[removal-leaves-neighbours-touching.md](removal-leaves-neighbours-touching.md)
and adjacent-lists-merge.md. The selection-deletion path is checked by two
Playwright cases, not per box. Two Playwright checks, Backspace and a selection
deletion, pass under Chromium, Firefox and WebKit and fail on the code
before. The CHANGELOG entry has the prose.

Reviewed by: two read-only subagents given docs/reviewer.md, 2026-12-08,
the second reading the first's answers, and a design reader, given the
diff and the Context

## Review · 2026-12-08, design reading

### The item column is a model fact, and other code misreads it

**Found** — The join's `column()` adds a parent item's column for an item
opened on its parent's line; that is how such an item is recorded, and the
Tab shift, outdent's lift, paste landing and list making read the indent
as the column without it.

**Done when**

- [x] the join's column → `modelItemColumn`, beside `modelIndentColumn`, its frame stated, and the recording said in docs/architecture/model.md's item bullet
- [x] the other readers → recorded in [item-column-opened-on-line.md](item-column-opened-on-line.md) with a box each

**Not asked** — Fixing the other readers here.

### Refusing a block inside a quote the line opens makes Backspace do nothing on a shape people type

**Found** — `- a`, `- > - b`, `  >   - c` was refused, the shape the
decision rejects refusing; join-leaves-empty-item's one-level-out rule
places it inside the quote with no chain rewritten.

**Done when**

- [x] `- a`, `- > - b`, `  >   - c`, joined → `- ab`, `  > - c`, reading back as drawn; a `model` check
- [x] `> q`, blank, `- > - b`, `  >   - c`, joined → `> qb`, blank, `> - c`, reading back; a `model` check
- [x] a quote in a quote the line opens, and the inner item's list beside the rest of its own list in the quote → reading back as drawn, the two lists joined; a `model` check each

**Not asked** — Rewriting a quote chain.

### The blank `>` line test is written three times, and two functions decide what moves

**Found** — `modelJoinCarry`, `modelCarryRest` and `modelPruneBlock` each
spelled the test, and `modelCarryRest` stripped a quote's leading blank
lines again on its own.

**Done when**

- [x] the test → one `modelQuoteBlankGap`, asked by all three
- [x] what moves → named by `modelJoinCarry` per level, the exact blocks, and `modelCarryRest` moves those by identity; the tab guard reads the same list

**Not asked** — Nothing.

### An item whose first line is blank

**Found** — The climb reads "opens on the same line" as first child, and
an item whose marker stands alone might be climbed and removed.

**Done when**

- [x] `- a`, `-`, `  - b`, `  - c`, `b` joined → `- ab`, `-`, `  - c`, the climb stopping below the item, whose marker line is its first child, reading back as drawn

**Not asked** — Nothing.

### Who removes the paragraph is implicit

**Found** — `modelCarryRest` pruned the outermost item, and both callers
then pruned the paragraph already gone with it, relying on a removal of a
detached block returning false.

**Done when**

- [x] `modelMergeBlocks` and `modelInputDelete` → prune the paragraph only when no item was carried, said in the code

**Not asked** — Nothing.

### The column sentence sits in the join's bullet

**Found** — docs/architecture/model.md said how an item opened on its
parent's line records its column inside the join's bullet, where it is a
fact about every item.

**Done when**

- [x] docs/architecture/model.md → the recording said in the item bullet, the join's bullet naming `modelItemColumn`

**Not asked** — Nothing.

## Review · 2026-12-08, cold reading

The reader read the first build; the design reading's answer landed while
it read, and its first finding was already answered by that.

### A join drops what the outer item holds after a carried list or quote

**Found** — Each level took the first remaining child as the line's, and
an inner level had already taken its own container out of the outer item:
`- a`, `- - b`, `  - c`, blank, `  para`, joined, lost `para`; sixty
shapes in the reader's sweep lost text.

**Done when**

- [x] `- a`, `- - b`, `  - c`, blank, `  para`, joined → `para` written under `ab`, reading back as drawn; a `model` check
- [x] `- a`, `- > b`, `  >`, `  > c`, blank, `  para`, joined → `c` and `para` written, reading back; a `model` check; the same with `- > - b` and `- - - b` opening the line, in the sweep
- [x] `- a`, blank, `> - - b`, `>   - c`, `>`, `>   more`, joined → `more` written in the quote, reading back; a `model` check
- [x] each shape deleted as a selection → the sweep's joins lose nothing; one Playwright selection check
- [x] the shapes the suite joined before → unchanged, their checks passing

**Not asked** — Which joins are refused.

### `column()` gets the column wrong when the parent item is itself nested

**Found** — Parse records an item opened on a container's line with the
marker and indent of the line's first item, so adding the parent's column
was right only for `- - b`: `- a`, `  - x`, `  - - b`, `      - c`, `b` onto
`x`, wrote `c` beside `xb`.

**Done when**

- [x] `- a`, `  - x`, `  - - b`, `      - c`, `b` onto `x` → `c` under `xb`, reading back; a `model` check
- [x] `- a`, `  - - x`, `  - - b`, `    - c` → `c` at `xb`'s content column, 6; a `model` check
- [x] `- a`, `  - - - x`, `  - - - b`, `    - c` → reading back; a `model` check; `- a`, `  - x`, `  - - - b`, `      - c`, `    - d` → in the sweep's terms, reading back
- [x] the same inside `> ` → reading back; a `model` check
- [x] `- - x`, `1. - x`, `> - - a` shapes → unchanged, read off the line as `modelItemColumn` prints them

**Not asked** — How parse records such an item (item-column-opened-on-line.md, item-opening-item-split.md).

### A numbered list carried without its first item keeps a number the screen does not draw

**Found** — The line's item was taken out of its list without the
removal's renumbering: `- a`, `- 1. b`, `   2. c` wrote `2. c` under `ab`,
read as its text.

**Done when**

- [x] `- a`, `- 1. b`, `   2. c`, joined → `1. c` under `ab`, reading back; a `model` check
- [x] `- a`, `- 3. b`, blank, `  4. c`, joined → `3. c`, screen and file agreeing; a `model` check
- [x] `- a`, `- - b`, `  - c`, and a numbered list after the outer item → unchanged
- [x] a numbered list not starting at 1 landing under a paragraph → a blank line before it

**Not asked** — renumber-faults-before-quote-fix.md.

### What goes one level out runs into the block above it

**Found** — `p`, `- - b`, blank, `  para` wrote `pb`, `para`, a lazy
continuation; `> - a`, `- > - b`, `  >`, `  > c` wrote the quote into the
one above. The first predates; this change reached it from more shapes,
and the second read back before.

**Done when**

- [x] `p`, `- b`, blank, `  para`, and `p`, `- - b`, blank, `  para`, joined → `para` its own paragraph; a `model` check for the second
- [x] `> - a`, `- > - b`, `  >`, `  > c`, joined → two quotes, reading back as drawn; a `model` check; `> - a`, `- b`, `  > c` → the same
- [x] `p`, blank, `- - b`, `  - c` and `> q`, blank, `- - b`, `    - c` → unchanged
- [x] a list or quote under a paragraph, where no blank line is needed → none added, the checks pinning them passing

**Not asked** — Where a blank line already separates them.

### The doc comment and the record say less, or other, than the diff

**Found** — The comment described join-leaves-empty-item's single item and
its return shape; the plan promised per-box selection checks the record
did not account for; the record named a paragraph after with no check.

**Done when**

- [x] `modelJoinCarry`'s comment → the climb, the groups, the refusals and the shape handed back
- [x] the plan's per-box selection checks → the record says the `model` suite cannot drive them, and what covers them instead
- [x] a paragraph after a carried list or quote → `model` checks

**Not asked** — None.

### Some lines are refused where carrying the quote whole would work

**Found** — `- a`, `- > - b`, `  > - c` was refused.

**Done when**

- [x] `- a`, `- > - b`, `  > - c` → joins, reading back as drawn, answered by the design reading

**Not asked** — None.

## Review · 2026-12-08, second cold reading

A second reader read the change with the first reading's answers. It found
nothing lost and nothing that read back before and diverges now, and the
three faults below in shapes this change joins.

### The rest of a list inside a quote the line opens moves two columns left

**Found** — The column a list or quote in a quote of the chain counted
from was the outermost item's, outside the quote, so it moved by −2 inside
the quote: `- a`, `- > - b`, `  > - x`, `  >   - y` wrote `y` beside `x`, and a
code block or paragraph under `x` left it.

**Done when**

- [x] `- a`, `- > - b`, `  > - x`, `  >   - y`, joined → `- ab`, `  > - x`, `  >   - y`, reading back as drawn; a `model` check
- [x] the same with `  >   - c` before `x`, with `- - > - b`, and with `- > > - b` → `y` under `x`, reading back; `model` checks
- [x] `- a`, `- > - b`, `  > - x`, `  >`, `  >       code`, and the same with `  >   para` → both stay in `x`, reading back; `model` checks
- [x] the suite's checks for a quote the line opens → unchanged, passing
- [x] `- a`, `- - b`, `  - c`, `    - y` → unchanged, `y` under `c`

**Not asked** — Rewriting quote chains.

### A quote the line opens in a quote loses the blank `>` line after it

**Found** — A quote's leading blank `>` lines were dropped even when what
the line opens in that quote is carried too, where they part the two:
`- a`, `- > > b`, `  > >`, `  > > c`, `  >`, `  > d` wrote `c` and `d` as one
paragraph.

**Done when**

- [x] `- a`, `- > > b`, `  > >`, `  > > c`, `  >`, `  > d`, and the same with `- > > - b`, `  > >   - c`, joined → the `  >` line kept, `d` its own paragraph, reading back; `model` checks
- [x] `- a`, `- > b`, `  >`, `  > more` and `- a`, `- > - b`, `  >   - c`, `  >`, `  > d` → unchanged, their checks passing

**Not asked** — None.

### A paragraph further down an item opened on its parent's line keeps the wrong indent

**Found** — A carried leaf's own indent was measured from the recorded
`contentIndent`, which for `- - b` is the line's first item's, so a
paragraph kept two columns too many and at four or more read as code:
`- a`, `- - b`, blank, `      para` wrote `      para` under `ab`. It predates
the change, on the join's own path.

**Done when**

- [x] `- a`, `- - b`, blank, `      para`, joined → `    para`, a paragraph under `ab`, reading back; a `model` check
- [x] the same with `- 1. b`, blank, `       para` → the same; a `model` check
- [x] the same through a selection deletion → the same; a Playwright check
- [x] `- a`, `- - b`, blank, `    para` and the suite's code and list shapes → no code block, their checks passing

**Not asked** — `modelBlockExtra` for edits other than the join (item-column-opened-on-line.md).
