# An item joined into the one above leaves its nested list behind a missing marker

## Context

Found on 2026-12-07 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md), stage 3), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own. The fuzz (`tests/write-fuzz.test.mjs`) lists it as a known divergence
naming this file, and a run that meets it goes on from the file as written.

Backspace at the start of a list item that holds a nested list joins its
paragraph into the item above and leaves the item in the tree with only its
nested list. `- a`, `  - b`, `    - c`: Backspace before `b` gives `ab` and an
item with no paragraph holding `c`'s list, and the save writes `- ab` and
`    - c` with no marker for the emptied item, so `c` reads back one level up.
The same happens at the top level, where the emptied item's nested list moves
into the item above it.

### The plan (2026-12-08)

Erez chose, on 2026-12-08, that the nested items go under the item the text
joined, as in most editors, and no empty bullet is left: `- a`, `- b`,
`  - c`, Backspace at the start of `b`, is `ab` with `c` under it. That is
what the file already writes; the tree and the screen change to match it.

One stage, in `modelMergeBlocks`, which every join of two paragraphs goes
through (Backspace and Delete at a block's edge, a selection deleted across
blocks, and a paste rejoining the halves of a split). When the second
paragraph is its item's first child and the item holds more, what it holds
after the paragraph moves before the paragraph goes, so the item empties and
is pruned as now:

- into the container holding the first paragraph — the item it is in, a
  quote, or the document — after it, when that container does not hold the
  emptied item (`- a`, `- b`, `  - c`: under `a`);
- before the child that holds the emptied item, when it does (`- a`,
  `  - b`, `    - c`: `c` goes into `a`, ahead of the sublist `b` was in,
  and joins that sublist when the two would read as one list, so `- a`,
  `  - b`, `    - c`, `  - d` is `ab` over `c` and `d`);

shifted by the columns between the two content indents, every marker and
leaf under it moved as an indent or an outdent moves them. A quote between
the emptied item and where its blocks go would change their quote chain,
which no move here writes, so that join is refused before anything is cut,
as a join of a paragraph and a fence is. The same rule covers what the item
holds that is not a list: `- a`, `- b`, a blank line, `  more`, joined, is
`ab` with `more` as its second paragraph, which is what that file already
says too.

What it entails: a `model` suite acceptance for the task's shape, the
top-level one, an ordered list, a quote, a second paragraph, the sublist
joining `b`'s siblings, a paragraph above the list (`p`, `- b`, `  - c`:
`c` goes to the top level), the refused quote case, and a deletion across
the two items; the fuzz's known entry naming this file comes off; a
Playwright check presses Backspace there in the three engines with the
write check on.

- [x] `- a`, `  - b`, `    - c`, Backspace at the start of `b` → what is written reads back with `c` at the depth the screen draws it, and the fuzz's known entry naming this file comes off

## Decisions

### 2026-12-08 · A joined item's nested blocks go under the item the text joined

**Decision** — When a join, or a deletion across blocks, takes the
paragraph that opens an item holding more, what the item holds moves under
the item the text joined, and the emptied item goes. Where the two sit in
different quotes — the text above behind a quote the item is not in, or
the item behind one the text is not in — what it holds goes one level out,
where the item stood, if the item opens its list; it is refused before
anything is cut when the item does not, and when that level out is one the
item's own line opens: a quote opening an item, or an item its list
opens.
**Rejected** — Keeping the emptied item and writing its marker, `- ab`,
`- - c`, which keeps every block at its depth but leaves a bullet holding
nothing of its own, drawn as two bullets on one line; for the quote case,
carrying the blocks anyway with their quote chain rewritten, which this
file has no spelling for; and refusing every join across a quote, which
the first version did and which made Backspace do nothing at the start of
a list under a quote, a shape that is not rare.
**Why** — Erez chose it on 2026-12-08, asked in terms of where `c` ends up
after Backspace at the start of `b`: it is what most editors do, it leaves
no empty bullet, and it is what the file already wrote, so only the tree
and the screen change. One level out is where it already goes under a
plain paragraph above the list, so the quote case lands where the same
shape without the quote does.

## What was done

2026-12-08 — the one stage, *done and tested*. `modelJoinCarry` in
`front/model.js` finds the item a join empties — the paragraph's own item,
or the one opening with a quote that holds only the paragraph and blank `>`
lines — and where what the item holds besides it goes: the end of the
container holding the first paragraph, or ahead of that container's child
holding the emptied item, or, behind a quote the item is not in, one level
out where the item stood if it opens its list and that list's parent is
neither a quote opening an item nor an item the list opens — and the same
where the item is behind a quote the text above is not in; otherwise it
refuses. `modelCarryRest` moves the blocks there,
shifted by the columns between the two content indents through
`modelShiftUnder`, and `modelJoinCarried` joins a carried list to one it
would read as one with. A quote's trailing blank `>` line in the item is
not carried, which an existing `model` check on a quoted list caught while
this was built. `modelMergeBlocks` does all three for its second paragraph,
and `modelInputDelete` in `front/model-input.js` does all three for
every paragraph a deletion prunes between its two ends as well. It runs
the whole deletion on a fork first, as the table path does, since where a
later item's blocks may go depends on what the steps before it left, and a
refusal at any step leaves the document as it was. An item whose every
block the deletion takes has nothing to carry and refuses nothing, as
before the change. An outer item opened by
the same line as the emptied one, `- - b`, or `- > b` with more in the
quote, is not reached, as it was not before; that is
[join-empties-line-opener.md](join-empties-line-opener.md)'s. `- a`, `- b`, `  - c`, Backspace at the
start of `b`, is `ab` with `c` under it on screen, and written `- ab`,
`  - c`.

The plan was wrong twice. A selection deleted across items does not join
every paragraph through `modelMergeBlocks`: the ones between its ends are
pruned, and an item emptied that way kept the fault, which both readers
found. And refusing every join across a quote made Backspace do nothing at
the start of a list under a quote, which the design reader found; it now
goes one level out.

The `model` suite checks eighteen shapes joined — the task's, the
top-level one, numbered, in a quote, joining the sublist `b` was in, a
second paragraph, a paragraph above the list, and with an item after it, a
nested list of another kind, the text above in a nested item, an item
after, the text alone in a quote, and with its blank line too, and a quote
above the list, at the top level and in an item, the item in a quote the
text above is not in, and an item opened by its list's item, under an item
and under a paragraph — each written as given
and reading back as drawn but for tightness, which
[list-tightness-after-edit.md](list-tightness-after-edit.md) owns; and
five refused cases, unchanged: a list carried out of a quote, two
landing one level out in a quote opening an item, and two landing in an
item the list opens. The `write-fuzz` suite deletes
ten selections across items through the input layer — into the next
item's text, into its nested list, into one whose item holds a list of its
own, into a numbered one, over an item to a later one, from a quote over a
whole item to a later one, which only the fork allows, from behind a
quote, refused, and three that take a whole item with a nested list that
could go nowhere — each written as given and reading back as drawn. The
`model-input` suite checks that the deletion runs on the fork and then the
document, and that a join refused on the fork never reaches the document.
The fuzz's
known entry naming this file is gone and the run passes without it.
`tests/browser/lists.spec.mjs` presses Backspace at the start of `b` in
the top-level and nested shapes in Chromium, Firefox and WebKit with the
write check on, checks the screen and reopens what was written; both fail
on the code before the change. `npm test` passes, and so does the full
Playwright run but for Firefox's "a private-use character in the text
survives the copy" in `copy-gap.spec.mjs`, a clipboard test this change
does not touch, which failed once in the first run and passed a hundred
times alone.

Reviewed by: four read-only subagents given docs/reviewer.md, 2026-12-08,
each after the first reading the answers to the readings before it; and a
design reader, given the diff and the Context

## Review · 2026-12-08

### A selection deleted into an item's nested list still leaves an item with no paragraph

**Found** — `modelInputDelete` prunes the paragraphs between a deletion's
two ends rather than joining them, so `- a`, `- b`, `  - c`, `  - d` with a
selection from after `a` to after `c` left `b`'s item holding only its
list, written `- a`, `  - d`, with `d` reading back under `a`.

**Done when**

- [x] `- a`, `- b`, `  - c`, `  - d`, a selection from after `a` to after `c` deleted → written `- a`, `  - d`, which reads back with `d` at the depth the screen draws it, and no bullet holds only a nested list
- [x] the same with `c` holding a nested list of its own (`    - e`) → `e` and `d` read back at the depths the screen draws them
- [x] the same with the nested list numbered → it reads back as drawn
- [x] a selection from inside `a` to inside `b` (`- ax`, `- by`, `  - c`) → still `- ay`, `  - c`
- [x] a selection ending inside a later top-level item (`- a`, `- b`, `  - c`, `- d`, `  - e`, from after `a` to the start of `d`) → still `- ad`, `  - e`
- [x] a selection whose join would cross a quote → still refused, document unchanged

**Not asked** — Changing how the items between the two ends are pruned when none of them is left holding blocks with no paragraph; a new spelling for an item with no paragraph.

### The planned check for a deletion across the two items is not there

**Found** — the plan named a deletion across the two items among the
acceptances, and no suite deleted a selection from one item into the next.

**Done when**

- [x] a suite deletes a selection from inside one item to inside the next, where the next holds a nested list → `write-fuzz` checks what is written and that it reads back as drawn
- [x] the same suite, with the selection ending inside the nested list → it checks the same
- [x] the task's `## What was done` read → names those checks

**Not asked** — A new fuzz edit kind for cross-block selections.

## Review · 2026-12-08, design reading

### The emptied item is found only from the second paragraph's parent

**Found** — a paragraph alone in a quote that opens an item empties the
item when the quote goes, and the paragraphs a deletion prunes between its
ends empty items too; neither was carried.

**Done when**

- [x] `- a`, `- > b`, `  - c`, `b` joined onto `a` → written `- ab`, `  - c`, reading back as drawn
- [x] the selections in the first review → read back as drawn

**Not asked** — Anything else about how pruning climbs.

### Refusing every join across a quote makes Backspace a dead key

**Found** — `> q`, a blank line, `- b`, `  - c`, Backspace at the start of
`b` did nothing.

**Done when**

- [x] that Backspace → written `> qb`, a blank line, `- c`, reading back as drawn
- [x] `- > a`, `- b`, `  - c`, the join of `b` onto `a` → still refused, since `b` does not open its list and has no place one level out

**Not asked** — Rewriting a quote chain.

### The carried list's last separator came from the block before its landing place

**Found** — the reader expected `p`, a blank line, `- b`, `  - c`, `- d` to
reopen loose. It did not, because the list join re-separates the items it
joins; but the separator was the wrong one to take.

**Done when**

- [x] that join → written `pb`, a blank line, `- c`, `- d`, tight, and `modelCarryRest` gives the carried blocks' last the separator from inside the emptied item

**Not asked** — The list's tightness otherwise.

The design reader's other points, answered without a change. When the
document is the container, every top-level block's parent is `null` and the
lookup compares `(node.parent || null)`, checked by `p`, `- b`, `  - c`,
`- d`, a blank line, `last`, which keeps `last` last. A quote's trailing
blank `>` line carried with a list lands where the probes `> - a`,
`>   - b`, `>     - c`, `>   - d`, `>`, `> after` and its top-level twin
show it reading back as drawn, the blank line still ending the list. The
paste's two calls to `modelMergeBlocks` rejoin a split tail and a pasted
paragraph, neither of which opens an item holding more, so neither meets a
carry or a refusal. "After it" is the end of the container holding the
first paragraph, which is after it since it is the last leaf there; the
records say so. A join from a table cell is refused by the input layer
before this is reached.

## Review · 2026-12-08, second round

### The quote fallback lands in a quote that itself opens the emptied outer item

**Found** — one level out from `- > - b`, `  >   - c` is the quote that opens
the outer item, which would be left as that item's first child with no
line of its own: `- a`, `- > - b`, `  >   - c` joined was written `- ab`,
`  > - c`.

**Done when**

- [x] `- a`, `- > - b`, `  >   - c`, `b` joined onto `a` → refused with the document unchanged
- [x] `> q`, blank, `- > - b`, `  >   - c`, `b` joined onto `q` → refused unchanged
- [x] `> q`, blank, `- b`, `  - c`; and `- x`, blank, `  > q`, blank, `  - b`, `    - c` → `> qb`, blank, `- c` and `- x`, blank, `  > qb`, blank, `  - c`

**Not asked** — Rewriting a quote chain.

### Other items emptied by `b`'s line are still left with no first line

**Found** — the climb stopped at a quote holding a blank `>` line besides
the paragraph, and never reached an outer item the same line opens.

**Done when**

- [x] `- a`, `- > b`, `  >`, `  - c`, `b` joined onto `a` → written `- ab`, `  - c`, reading back as drawn
- [x] `- a`, `- > b`, `  > - c` and `- a`, `- > b`, `  >`, `  > more`, joined → recorded as left, in [join-empties-line-opener.md](join-empties-line-opener.md)
- [x] `- a`, `- - b`, `  - c`, joined → recorded as left, in the same task
- [x] `- a`, `- > b`, `  - c` and `- a`, `- - b`, `    - c` → `- ab`, `  - c` and `- ab`, `    - c`
- [x] docs/architecture/model.md and the CHANGELOG read → name the shapes not reached and the task holding them

**Not asked** — A new spelling for an item with no paragraph.

### A selection's refusal is judged on the tree before the between-carries

**Found** — `> q`, blank, `- b`, `  - c`, `- d`, `  - e`, deleted from the end
of `q` to the start of `d`, was refused, because `d` does not open its list
until `b` has gone.

**Done when**

- [x] that deletion → written `> qd`, `- e`, reading back as drawn (`c` was inside the selection)
- [x] `- > a`, `- b`, `  - c`, `- d`, from `a` to `b` → still refused, unchanged

**Not asked** — Any change to what a single Backspace refuses.

### A comment in `modelCarryRest` contradicts the code

**Found** — it said the carried blocks keep their own last separator.

**Done when**

- [x] the comment read → says the carried blocks' last takes the separator from inside the emptied item

**Not asked** — Any change to the code.

## Review · 2026-12-08, third round

### The step one level out lands in an item its list opens

**Found** — The fallback refused a level out landing in a quote that opens
an item, but not in an item the list opens: `> q`, blank, `- - b`,
`    - c`, `b` joined onto `q`, put `c` in the outer item as its first child,
an item with no line of its own, the fault this task removes.

**Done when**

- [x] `> q`, blank, `- - b`, `    - c`, `b` joined onto `q` → refused with the document unchanged
- [x] `- a`, blank, `> - - b`, `>     - c`, `b` joined onto `a` → refused unchanged
- [x] `p`, blank, `- - b`, `    - c` and `- a`, `- - b`, `    - c`, joined → `pb`, blank, `  - c` and `- ab`, `    - c`, reading back as drawn
- [x] `- a`, `- - b`, `    - c`, `  - d`, joined → recorded as left, in [join-empties-line-opener.md](join-empties-line-opener.md), where it was wrong before this change too

**Not asked** — Reaching the outer item the line opens, which is
join-empties-line-opener.md's.

### The records give the quote rule from one side and miss a refusal

**Found** — The decision, the record, the CHANGELOG and
docs/architecture/model.md said the blocks go one level out when the text
above is behind a quote, but the code does so on either side; they named
one refusal of two; and the record said `modelInputDelete` does two of the
three steps, where it does all three.

**Done when**

- [x] `- a`, blank, `> - b`, `>   - c`, `b` joined onto `a` → written `- ab`, blank, `> - c`, reading back as drawn, and a `model` check says so
- [x] the decision, the record, the CHANGELOG and docs/architecture/model.md read → each says a quote on either side sends the blocks one level out, and names both refusals
- [x] the record read → says `modelInputDelete` does all three steps

**Not asked** — Any change to the code.

## Review · 2026-12-08, fourth round

### A selection that removes whole items is refused when one of them holds a nested list that could not be carried

**Found** — `modelInputDelete` asked `modelJoinCarry` about every paragraph
between a selection's ends, and refused the whole deletion on a refusal,
even where everything the item held was inside the selection and about to
be pruned. Selections that deleted on the code before the change did
nothing.

**Done when**

- [x] `- > a`, `- b`, `  - c`, `- d`, from after `a` to the start of `d`, deleted → written `- > ad`, reading back as drawn
- [x] `- a`, `- > - d`, `  >   - e`, `- f`, from after `a` to the start of `f` → written `- af`, reading back as drawn
- [x] `> q`, blank, `- - b`, `    - c`, `- f`, from after `q` to the start of `f` → written `> qf`, reading back as drawn
- [x] `- > a`, `- b`, `  - c`, `- d`, from after `a` to the start of `b`, where `c` survives → still refused, document unchanged
- [x] the earlier selections in `write-fuzz` and the eighteen joins and five refusals in `model` → unchanged, but for `> q`, blank, `- b`, `  - c`, `- d`, `  - e`, from `q` to `d`, now written with the file's own blank line before `- e`, reading back as drawn

**Not asked** — Any change to what a single Backspace or Delete refuses;
rewriting a quote chain; reaching the outer item the line opens, which is
[join-empties-line-opener.md](join-empties-line-opener.md)'s.
