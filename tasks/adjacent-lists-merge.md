# Two lists parted by a paragraph merge when the paragraph is joined away

## Context

Found on 2026-12-07 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md), stage 3), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own. The fuzz (`tests/write-fuzz.test.mjs`) lists it as a known divergence
naming this file, and a run that meets it goes on from the file as written.

`- a`, a blank line, `p`, a blank line, `- b`: Backspace at the start of `p`
joins it into `a`, and the tree keeps two lists, each of one item. The save
writes `- ap`, a blank line, `- b`, and two lists with the same marker parted
only by a blank line are one list, loose, so `b` reads back as the second item
of the first list and both items gain the space of a loose list.

### The plan (2026-12-08)

The join merges them in the tree, and the screen draws the one list the file
will read back as — the way a list made beside a list of its kind, or beside
an empty paragraph and one, already joins it (`modelJoinAdjacentList`, TODO
1.12's decision of 2026-11-19). The joined list takes the separator its own
items use, so two tight lists join tight; the blank line was the paragraph's.

One stage. A removal an edit makes — the paragraph a join takes away, a block
a selection deletion takes whole, the item a carry empties — goes through one
door that notes the blocks either side of it at every level it climbs, and
after the removal joins any two left side by side that would read as one. A
removal made only to put the block back elsewhere (an item moved, outdented)
does not, since what it lands beside is that edit's own business.

- the `model` suite: the box's shape and its variants — numbered lists,
  lists inside an item and inside a quote, a list of another bullet that must
  not join, a list parted by more than one block, and the same through a
  selection deletion where the model suite can drive one — each written and
  read back as drawn; the fuzz's known entry comes off;
- Playwright: Backspace at the start of `p` in the box's shape, the screen
  showing one list and the file reading back as it.

- [x] `- a`, `p`, `- b` parted by blank lines, Backspace at the start of `p` → what is written reads back as the lists the screen draws, and the fuzz's known entry naming this file comes off

## Decisions

### 2026-12-08 · Two lists a removal leaves side by side are merged into one

**Decision** — A join or a deletion across blocks that takes away the only
block between two lists that would read as one — empty paragraphs and blank
`>` lines aside — merges them in the tree, with the separator the lists' own
items use, loose where either was; the screen draws one list.
**Rejected** — Writing the second list so it reads back as its own (another
bullet character, or an HTML comment between them), which writes bytes nobody
typed into the user's file and keeps two lists the screen shows side by side
with nothing between; and keeping the paragraph's blank line between the two
lists, which makes a joined pair of tight lists loose.
**Why** — It is what TODO 1.12 decided on 2026-11-19 for a list made beside
a list of its kind across an empty paragraph, and what the file says anyway:
markdown parts two such lists only with something that is not a blank line.

### 2026-12-08 · The second list of a join keeps the numbers it was written with

**Decision** — The items the merge moves keep their bytes, numbers included,
and only a second list written as far in as the first list's last item's
content is moved out to that item's column, since it would otherwise read
back nested under it.
**Rejected** — Renumbering the moved items on from the first list, which
`modelJoinAdjacentList` does for a list just made, and which here rewrote
lines the author wrote — `3. a` and `7. b` joined wrote `2. b`.
**Why** — Markdown reads no number after a list's first, so the screen's
numbering holds either way, and no other removal renumbers siblings
(`modelNextMarker`); the author's numbers are theirs (D1).

### 2026-12-08 · Whether the joined list is loose is read off the two lists

**Decision** — The merge judges each list loose by its separators — a blank
line between two items, or two blocks in one — or by a paragraph drawn
spaced, and draws every item spaced when either is.
**Rejected** — Asking the parser, as list commands do through
`modelSettleLists`, which needs the markdown-it instance a join does not
hold and refuses the edit on any shape it reads differently.
**Why** — The separators are what the parser keys tightness on, so the two
agree; a flip the merge does not cause, the holding item's spacing, stays
list-tightness-after-edit.md's.

### 2026-12-08 · Other edits that leave two lists touching are their own task

**Decision** — This task merges what a join, a deletion across blocks and the
item a carry empties leave; a move or an outdent, an emptied paragraph, a
table deleted, a fence unfenced, an item lifted and a quote unwrapped are
tasks/lists-left-touching.md.
**Rejected** — A pass after every edit that joins lists around the edited
block, which the design reader proposed and which reaches every command in
the file at once.
**Why** — Each of those predates this change and has its own place to join
from; the join's own paths are the box, and a pass after every edit wants
its own plan.

## What was done

### 2026-12-08 — done and tested

`modelPruneJoining` in `front/model.js` takes a block out as `modelPruneBlock`
does, noting the blocks either side at every level the removal reaches,
looking past empty paragraphs and blank `>` lines, and then merges two lists
left side by side that would read as one (`modelAppendList`, now also
`modelJoinAdjacentList`'s): what parted them goes, a blank `>` line ending
the first list's deepest last item goes, a second list written further in moves out
to the column of the first's last item when it would nest under it, the
joined list is loose where either was, and no item is renumbered. `modelMergeBlocks`, `modelCarryRest` and `modelInputDelete`
remove through it, which reaches Backspace, a selection deletion, a carry, and
paste, whose merges always leave a pasted or target block beside the removal;
a deletion's emptied last block is kept as a part until its own merge.
`model` checks for the box's shape, two-item lists, numbered lists kept as
written, loose and tight together, a list loose inside its item, fences, in a
quote and in a quote ending in nested lists, in an item, extra blank lines,
second lists further in or out, and two that must stay apart — each written and read back as drawn, the one
in an item but for the holding item's spacing (list-tightness-after-edit.md).
`model-input.test.mjs` stubs the model, so the selection deletions are
Playwright's: Backspace and three selections in Chromium, Firefox and WebKit,
one skipping Firefox, whose range for it the input layer cannot map
(tasks/firefox-range-ends-at-editor.md). The write fuzz's known entry naming
this file is off and the fuzz passes; the first reader's sweep of joins
(five texts above, eight openers, seventeen tails, tight and loose) reads
back in more shapes than before the change and in none fewer.

Reviewed by: two read-only subagents given docs/reviewer.md, 2026-12-08,
the second reading the answers to the first and to the design reader, who
was given the diff and the Context

## Review · 2026-12-08, design reading

### A move does not join where it took the block from

**Found** — `modelMoveItem` removes through `modelPruneBlock`, so `- a`,
`  - y`, `  * x`, `  - z`, outdent `x`, leaves two lists under `a` that the
file reads as one; the doc comment made that a rule.

**Done when**

- [x] the doc comment → no rule about moves; it names tasks/lists-left-touching.md
- [x] outdent `x` in the shape above → a box in tasks/lists-left-touching.md

**Not asked** — Joining after a move here.

### It reimplements `modelJoinAdjacentList` and bends its `keep`

**Found** — The merge wrote a computed separator into the first list and
called `modelJoinAdjacentList` with `keep`, which means the author's
separator.

**Done when**

- [x] `modelAppendList` → the one place items move from one list to the one before, used by both
- [x] `modelPruneJoining` → no call to `modelJoinAdjacentList` and no `keep`

**Not asked** — Changing what `modelJoinAdjacentList` does for wrap and switch.

### The join renumbers the author's second list

**Found** — `1. a`, `2. x`, `p`, `1. b`, `2. y` wrote `3. b`, `4. y`.

**Done when**

- [x] `1. a`, `2. x`, `p`, `1. b`, `2. y`, `p` joined → `1. b`, `2. y` kept; a `model` check
- [x] `1. a`, `p`, `1. b` → `1. ap`, `1. b`, unchanged; a `model` check
- [x] the choice → a decision above

**Not asked** — Renumbering a list no join touched.

### Looseness is hand-rolled where the parser judges

**Found** — Looseness was read off paragraphs only, so a list of fences
parted by blank lines read as tight.

**Done when**

- [x] `- a`, `p`, a list of two fences parted by a blank line, `p` joined → loose, reading back as drawn; a `model` check
- [x] the choice not to settle through the parser → a decision above

**Not asked** — Settling tightness after other edits.

### Other paths still leave nothing but an empty paragraph between two lists

**Found** — Deleting all of `p` inside it, a table deleted, an empty fence
unfenced, an item lifted, a quote unwrapped.

**Done when**

- [x] each → a box in tasks/lists-left-touching.md, and the scope a decision above

**Not asked** — Fixing them here.

### Small tidy-ups

**Found** — A long-hand index test, a climb past the levels the removal
reaches, and an `attached` walk.

**Done when**

- [x] the index test → `i >= 0 && j > i`
- [x] the climb → stops at the first container the removal does not empty
- [x] the `attached` walk → gone, the join running from the lists' own positions

**Not asked** — None.

## Review · 2026-12-08, cold reading

### An extra blank line between the paragraph and a list keeps two lists

**Found** — An empty paragraph, a doubled blank line, was a part: `- a`, `p`,
two blank lines, `- b` wrote two lists that read back as one.

**Done when**

- [x] `- a`, blank, `p`, two blank lines, `- b`, `p` joined → `- ap`, `- b`, reading back; a `model` check
- [x] `- a`, two blank lines, `p`, two blank lines, `- b` → Backspace at `p` joins it into the empty paragraph above, as before, with no lists merged
- [x] the same in a quote → `> - ap`, `> - b`, reading back; a `model` check; in an item → reading back but for the item's spacing
- [x] a selection that empties `p` without removing it → a box in tasks/lists-left-touching.md
- [x] `- a`, `p`, `q`, `- b` → still two lists; a `model` check

**Not asked** — Removing empty paragraphs that part no two lists.

### A selection whose emptied end sits between lists writes the joined list loose

**Found** — Through `modelJoinAdjacentList`, a third list joined across the
emptied last block with a blank line, and the last block was spliced out
before its own merge.

**Done when**

- [x] `- a`, `p`, `- b`, `q`, `- c`, from after `a` to the end of `q` → `- a`, `- c`, tight; Playwright in Chromium and WebKit, Firefox skipped (tasks/firefox-range-ends-at-editor.md)
- [x] the same ending inside `qr` → `- ar`, `- c`; Playwright in all three
- [x] the deletion's last block → kept as a part (`keep`) until its own merge removes it
- [x] the same with numbered lists, or one list loose → the merge's own separator rule, as the `model` checks for it

**Not asked** — `modelJoinAdjacentList` for wrapped lists.

### Joined numbered lists are renumbered from 1

**Found** — `3. a`, `p`, `7. b`, `8. c` wrote `2. b`, `3. c`.

**Done when**

- [x] `3. a`, `p`, `7. b`, `8. c` → `3. ap`, `7. b`, `8. c`; a `model` check, and a decision above
- [x] `1. a`, `2. x`, `p`, `5. b` → `5. b` kept; a `model` check
- [x] all 1 → `1. ap`, `1. b`; a `model` check
- [x] the CHANGELOG → says the numbers are kept

**Not asked** — Renumbering lists no join touched.

### A second list written further in nests after the merge

**Found** — `- a`, `p`, `   - b` wrote `- ap`, `   - b`, `b` nested.

**Done when**

- [x] `- a`, `p`, `   - b` → `- ap`, `- b`; a `model` check, and with a paragraph in `b`'s item
- [x] `- a`, `  - x`, `p`, `  - b`, `p` into `x` → `- a`, `  - xp`, `- b`; a `model` check
- [x] `  - a`, `p`, `- b` → `  - ap`, `- b`, its bytes kept; a `model` check

**Not asked** — Re-indenting items no merge moved.

### Paste is a caller the record does not name

**Found** — `modelInsertBlocks` merges through `modelMergeBlocks`.

**Done when**

- [x] What was done → names paste and why it merges no lists

**Not asked** — A paste-specific join.

### The plan's selection deletions in a suite did not land

**Found** — Only `joinAt` drove the checks.

**Done when**

- [x] the record → says `model-input.test.mjs` stubs the model and the selections are Playwright's, three of them

**Not asked** — None.

## Review · 2026-12-08, second cold reading

Nothing blocked; it checked every box above against the code, and ran twelve
selection deletions under Playwright, all reading back as drawn but for the
holding item's spacing.

### A blank `>` line ending a nested list's last item still parts the lists

**Found** — The blank `>` line was taken only from the first list's own last
item, and inside a quote the parser gives it to the deepest one:
`> - a`, `>   - x`, `>`, `> p`, `>`, `> - b`, `p` into `x`, wrote a loose list.

**Done when**

- [x] `> - a`, `>   - x`, `>`, `> p`, `>`, `> - b`, `p` into `x` → `> - a`, `>   - xp`, `> - b`, reading back; a `model` check
- [x] the same two lists deep → reading back; a `model` check
- [x] `> - a`, `>`, `> p`, `>`, `> - b` → `> - ap`, `> - b`, unchanged; its check passing
- [x] `> - a`, `>`, `>   y`, `>`, `> p`, `>`, `> - b` → `> - a`, `>`, `>   yp`, `>`, `> - b`, unchanged; a `model` check

**Not asked** — Trailing blank `>` lines after other edits.

### The column test compares against the first list's first item

**Found** — `  - a`, `- x`, `p`, `  - b`, `p` into `x`, wrote `  - b` under
`- xp`, reading back nested.

**Done when**

- [x] `  - a`, `- x`, `p`, `  - b`, `p` into `x` → `  - a`, `- xp`, `- b`, reading back; a `model` check
- [x] `- a`, `p`, `   - b`; `- a`, `  - x`, `p`, `  - b`; `  - a`, `p`, `- b` → unchanged, their checks passing
- [x] `- a`, `p`, ` - b`, one column in → kept as written, beside `ap`; a `model` check

**Not asked** — Re-indenting items no merge moved.

### The tabbed-code skip and the counts in the record

**Found** — A second list that would move and holds a tabbed code block in
a quote is not merged, and reads back as one list as before, which nothing
recorded; the record and CHANGELOG quoted counts the suite computes.

**Done when**

- [x] the tabbed-code shape → a box in tasks/lists-left-touching.md, and the comment says it reads back as one list
- [x] the record and the CHANGELOG → no count the suite computes

**Not asked** — Moving tabbed code.
