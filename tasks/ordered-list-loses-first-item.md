# An ordered list whose first item is joined away reads back starting later

## Context

Found on 2026-12-07 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md), stage 3), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own. The fuzz (`tests/write-fuzz.test.mjs`) lists it as a known divergence
naming this file, and a run that meets it goes on from the file as written.

Backspace at the start of an ordered list's first item joins it into the
paragraph above. The rest of the list keeps its start in the tree, but each
item is written with the number it was read with, so the file says otherwise:

- `p`, a blank line, `1. a`, `2. b`: Backspace before `a` writes `pa`, a
  blank line, `2. b`, which reads back as a list starting at 2;
- inside an item, `- p`, `  1. a`, `  2. b`: the same writes `  2. b` on the
  line straight after `- pa`, and an ordered list not starting at 1 cannot
  interrupt a paragraph, so `2. b` reads back as text continuing `pa`, and
  the list is gone.

### The plan (2026-12-08)

One stage, in `modelRemoveBlock`. The join prunes the first item once its
paragraph has gone, and every other way an item leaves a list goes through
the same function — a selection deleted across it, an outdent moving it out
(`modelMoveItem`). The list keeps the start its open token was read with,
and the screen draws that; the file numbers it off whatever the first
written marker says, which is now the old second item's. So when the item
taken out heads an ordered list that keeps items, the item that heads it
now is written with the list's start, keeping its own delimiter, pad and
indent. Only that item changes: the ones after it keep their numbers, which
CommonMark ignores after the first, by `modelNextMarker`'s rule that
siblings are never renumbered. A marker whose width changes (`10.` to `9.`)
moves its content indent and everything under it, the way
`modelJoinAdjacentList`'s renumbering already does, so that code becomes a
helper both call.

The nested case needs nothing more: with its first number the list's start,
an inner list that opened at 1 is written `1.` after the paragraph and
interrupts it as it did when read. A list that opened at another number
after a paragraph with no blank line was never a list in the file, so there
is nothing to keep.

What it entails: a `model` suite acceptance for both shapes, a list starting
at a number other than 1, a `10.` → `9.` width change, an all-`1.` list
(unchanged bytes), and a first item outdented or deleted by a selection; the
fuzz's two known entries naming this file come off; a Playwright check
presses Backspace there in the three engines with the write check on.

- [x] `p`, a blank line, `1. a`, `2. b`, Backspace at the start of `a` → what is written reads back as the list the screen draws, starting where the tree says
- [x] `- p`, `  1. a`, `  2. b`, Backspace at the start of `a` → what is written reads back with `b` in a list, and the fuzz's known entry naming this file comes off

## Decisions

### 2026-12-08 · The new head of a list takes its start; its siblings keep their numbers

**Decision** — When an ordered list's first item goes, the item that heads
the list now is written with the start the list was read with, and only
that item changes.
**Rejected** — Renumbering every item after it, which writes tidy numbers
but re-emits every sibling of the edit, against `modelNextMarker`'s rule and
D1, for numbers markdown does not read; and dropping the list's start to
match the file, which renumbers what the reader sees on screen to suit the
bytes.
**Why** — The screen numbers the list from its start, and the file numbers
it from its first marker, so making the first marker the start is the one
byte change that makes the two agree. It is also the one that keeps a list
after a paragraph in an item a list, since only a `1.` interrupts a
paragraph and a list that opened there opened at 1.

### 2026-12-08 · A new sublist starts at 1; a list cut from another keeps the start it is drawn with

**Decision** — Every edit that gives an ordered list a new head writes that
head with the list's start, and a new sublist made under an item — by Tab,
or by Shift+Tab carrying an item's followers under it — starts at 1, on its
own copy of the open token. A list cut off the rest of one, by turning off
numbering on an item or by Enter on an empty one, keeps the start the
screen already drew it with, which is the original list's start, since it
is cut from that list's tokens.
**Rejected** — Keeping a new sublist's inherited start, which after the
item's paragraph reads back as that paragraph's text unless it is 1; and
continuing a cut list's numbering from the items before the cut, which
would change what the screen draws today. That is a question about what
the list should show, not about the file agreeing with it, and is left.
**Why** — The design reader found Shift+Tab on `3. a` under a paragraph
writing a number no paragraph can be followed by, and probing found the
cut lists writing their old numbers against a start of 1, Tab's new
sublist written `1.` over a start of 3, and the numbering toggle on a first
item writing `2.` — all one fault, a head whose written number is not its
list's start. One rule, in `modelRenumberHead`, answers all of them; Tab
already started a new sublist's numbers again at one.

### 2026-12-08 · A renumbered item keeps an author's wider indent only while it still continues the item

**Decision** — `modelRenumberItem` keeps an item's content indent where it
was written wider than the marker, and follows the new width when the
indent was the marker's width or would now be narrower than the marker.
This changes `modelJoinAdjacentList`, whose renumbering always reset the
indent to the marker's width.
**Rejected** — Always resetting it, which rewrites an indent the author
chose; always keeping it, which leaves continuation lines short of a wider
marker and outside the item.
**Why** — It is `modelNextMarker`'s rule for the same question, and the
narrower guard is the one case where keeping the author's bytes would lose
content.

## What was done

2026-12-08 — the one stage, *done and tested*. `modelRenumberHead` in
`front/model.js` writes an ordered list's head with the list's start, read
by `modelOrderedStart` (0 included), and only when the item is the head.
Every edit that gives a list a new head calls it: `modelRemoveBlock` when
the head goes, by a join, a selection or a prune; `modelAdoptItems` when an
outdent carries an item's followers into a new sublist; and the two places
a list is cut in two, `modelUnwrapItems` and `modelLiftItem`. A new
sublist, by Tab or by an outdent, starts at 1 on its own copy of the open
token (`modelRestartList`). `modelRenumberItem`, factored out of
`modelJoinAdjacentList`'s renumbering, moves the content indent and what is
under it when the width changes, keeps an indent the author wrote wider
while it is still wide enough, and rewrites in place the line of an item
whose marker stands alone on it, which the model holds as a `gap` block.
An empty item, a line holding its marker alone with nothing for the
emitter to compose it from, is written again from its quote chain and
marker whenever the list code touches it (`modelTouchItem`, the rule
`modelSwitchList` already had, now also used by `modelRemoveBlock`,
`modelRenumberHead` and `modelJoinAdjacentList`), so one that becomes a
list's head saves, and so does a bullet list holding one that is switched
to numbers beside a numbered list, which threw before;
`modelRemoveBlock`'s touch of such an heir threw before this change, and
the renumber's touch made two more paths throw until the second reader
found it. `p`, a blank line, `1. a`, `2. b` with Backspace at the start of
`a` is written `pa`, a blank line, `1. b`; inside an item, `- pa`, `  1. b`,
which reads back as a list. The write check's own chain reads the start
through `modelOrderedStart` too, so a list drawn from 0 and written from 1
is now a divergence it reports.

The plan was wrong about the outdent: Shift+Tab on a first item does not
remove it through `modelRemoveBlock` and leave the rest, but carries the
rest along into a new sublist under it, and the reviews found the same
fault on four more paths; the decisions above say how each is answered.
Enter on an empty middle item of a numbered list writes the cut-off rest
`1.` now, but the empty paragraph between the two lists cannot be written,
so the two still reopen as one list: that is
[adjacent-lists-merge.md](adjacent-lists-merge.md)'s. And a list whose new
head opens with a blank line — its number alone on its line, or an empty
item — cannot follow a paragraph in an item, at any number, so four shapes still
reopen as text: `- p`, `  1. a`, `  2.`, `     b` joined away and an
outdent carrying an empty item into a new sublist, which wrote text
before this change too, and `- p`, `  1. a`, `  2.`, `  3. c` joined away
or with `a` deleted, which stopped the document saving before it. All four
are [marker-alone-item-emptied.md](marker-alone-item-emptied.md)'s.

The `model` suite checks the first item joined into a paragraph above, into
one in an item, starting at 3 and at 0 (two ways), `9.`/`10.` narrowing,
all-`1.`, `)`, in a quote, a marker alone on its line kept, narrowed and
widened twice, taken out whole, outdented from lists starting at 1 and 3,
and taken out of numbering; an empty item becoming the head, joined away
from lists starting at 1 and 3, already written with the start, in a
quote, and taken out of numbering, an empty item that does not become the
head, and an outdent carrying one, which must save; a bullet list switched
to numbers and joined to the numbered list above, with an empty item and
without; and a middle item taken out of numbering,
Tab into a new sublist from a list starting at 3, and a middle item pruned
with the head untouched. Each is written as given and leaves at most a
tightness difference, which
[list-tightness-after-edit.md](list-tightness-after-edit.md) owns. The
write check is checked to report a list drawn from 0 and written from 1.
The fuzz's two known entries naming this file are gone and the run passes
without them. `tests/browser/lists.spec.mjs` presses Backspace at a first
item, at one inside an item, and Shift+Tab on a nested one, in Chromium,
Firefox and WebKit with the write check on, and reopens what was written;
all three fail on the model before the change. `npm test` passes, and so
does the full Playwright run but for one test in a second run: Chromium's
"a keyboard click after a press on the bar still hides it" in
`inline-code-links.spec.mjs`, a format-bar test this change does not touch,
failed once and passed five times out of five alone.

Reviewed by: three read-only subagents given docs/reviewer.md, 2026-12-08,
one per round, each after the first reading the answers to the rounds
before; and a design reader, given the diff and the Context

## Review · 2026-12-08

### A list starting at 0 that loses its first item reads back starting at 1

**Found** — `modelRenumberHead` read the start as `attrGet("start") || 1`,
so a list starting at 0 was written from 1; the write check's chain had the
same `|| 1` and did not see it.

**Done when**

- [x] `p`, a blank line, `0. a`, `0. b`, Backspace at the start of `a` → written `pa`, a blank line, `0. b`, which reopens as a list starting at 0
- [x] `p`, a blank line, `0. a`, `1. b`, the same edit → written with `0.` heading the list, which reopens starting at 0
- [x] a list starting at 0 whose first item is taken out whole, or outdented with followers → the new head is written `0.` — taken out whole goes through the same `modelRemoveBlock` path the join does; an outdent starts a new sublist at 1 by the first decision
- [x] a list starting at 1, at 3, or at 10 → written as now
- [x] the write check, given a list drawn from 0 and a file that reads from 1 → reports a divergence

**Not asked** — Any change to how a list starting at 0 is drawn on screen.

### An item whose marker stands alone on its line, widened by the renumber, loses its content

**Found** — the marker line, a `gap` block, was shifted with the content
before its marker was rewritten, so `10. a`, `2.`, `   b` joined away wrote
` 10.`, `    b`, and `b` left the item.

**Done when**

- [x] `p`, a blank line, `10. a`, `2.`, `   b`, Backspace at the start of `a` → written `pa`, a blank line, `10.`, `    b`, which reopens with `b` in the item and the list starting at 10
- [x] the same with `2.` under `100. a` → the marker is written at its old column, with `b` under its content, and it reads back as drawn
- [x] the same with a sublist under `b` → it stays in the item
- [x] a marker alone on its line that keeps its width or narrows (`2.` to `1.`) → written as now

**Not asked** — Moving a marker-alone item's content onto the marker's line.

### The join's renumbering now keeps an indent wider than the marker, unrecorded

**Found** — `modelJoinAdjacentList` used to reset the content indent every
time, and through `modelRenumberItem` keeps one written wider than the
marker, with no decision saying so.

**Done when**

- [x] `## Decisions` read for the join's indent → an entry says a list joined after another ordered list now keeps an item's content indent that was wider than its marker, where it was narrowed before
- [x] an item joined after an ordered list whose new marker is wider than that kept indent → its content stays inside the item — `modelRenumberItem` follows the marker once the kept indent is narrower than it

**Not asked** — A change to how the join numbers its items.

## Review · 2026-12-08, design reading

### A new sublist straight after a paragraph keeps a start no paragraph can be followed by

**Found** — Shift+Tab on `3. a` in `- x`, a blank line, `  3. a`, `  4. b`
carried `b` into a new sublist under `a`, written `3. b` on the line after
`a`, which reads back as `a`'s text.

**Done when**

- [x] that Shift+Tab → written `- x`, `- a`, `  1. b`, which reads back with `b` in a list
- [x] Tab into a new sublist from a list starting at 3 → its head written `1.` and its start 1, so the two agree

**Not asked** — Continuing a cut-off list's numbering.

### The renumber relies on `heir` being the new head

**Found** — `modelRenumberHead` did not check that the item heads its list.

**Done when**

- [x] `modelRenumberHead` → returns unless the item is its list's first child, and a middle item pruned leaves the head's bytes alone

**Not asked** — Changing how `modelRemoveBlock` chooses its heir.

### An author's wider indent can be left narrower than a wider marker

**Found** — keeping a wider indent with no width check could leave it short
of a marker that grew past it.

**Done when**

- [x] `modelRenumberItem` → follows the marker's width once the kept indent is narrower than the new marker

**Not asked** — Anything else about indents.

The design reader's last two points. An undo fork shares a block's tokens
and inline tree, which `modelUnshare` copies before a write; renumbering
writes only an item's `marker` and `contentIndent`, a leaf's
`leadingAffix` and a gap's `source`, which are each block's own, and
`modelRestartList` gives a list a new token array holding a copied open
token rather than writing into the shared one. And the start was read in
two places, now one, `modelOrderedStart`.

## Review · 2026-12-08, second round

### An empty item that becomes a list's head stops the document saving

**Found** — `modelRenumberHead` touched an item with no children, as `2.`
alone on its line is held, and the emitter cannot compose one, so turning
off numbering on `a` in `1. a`, `2.`, `3. c`, and Shift+Tab on `a` in
`- x`, `  1. a`, `  2.`, `  3. c`, threw where they had written a wrong
number; the join and prune paths threw already, through
`modelRemoveBlock`'s touch of its heir.

**Done when**

- [x] `p`, blank, `1. a`, `2.`, `3. c`, Backspace at the start of `a` → the document saves, and what is written reopens as the list the screen draws
- [x] `1. a`, `2.`, `3. c`, numbering turned off on `a` → saves, with the rest of the list starting where the screen draws it
- [x] `- x`, `  1. a`, `  2.`, `  3. c`, Shift+Tab on `a` → saves — what it writes reopens as text, which the next item's decision leaves to marker-alone-item-emptied.md
- [x] the join with the list starting at 3, and with the empty item already written as the start → saves, and the empty item already written as the start is written with the same bytes
- [x] an empty item that is not the new head → its bytes are unchanged

**Not asked** — Filling empty items with a paragraph on load, or changing how an empty item is drawn.

### Inside an item, a new head with its number alone on its line still reads back as text

**Found** — `- p`, `  1. a`, `  2.`, `     b` joined away writes `- pa`,
`  1.`, `     b`, which reopens as text: an item opening with a blank line
cannot interrupt a paragraph at any number. So before the change too.

**Done when**

- [x] [marker-alone-item-emptied.md](marker-alone-item-emptied.md) read → holds the shape, and the outdent carrying an empty item, as open boxes
- [x] the same at the top level, with a blank line after `p` → written `pa`, blank, `1.`, `   b`
- [x] `- p`, `  1. a`, `  2. b` → written `- pa`, `  1. b`

**Not asked** — Moving a marker-alone item's content onto its marker's line.

### The record says a cut list is drawn from 1

**Found** — the decision and the CHANGELOG said a list cut from another
starts at 1; it keeps the original list's start, being cut from its tokens.

**Done when**

- [x] the decision and the CHANGELOG entry read → say that a list cut from another keeps the original list's start

**Not asked** — Changing what start a cut list is drawn with.

The second reader's last note, Shift+Tab on `1. a` in `- x`, `  1. a`,
`     - s`, `  2. b` writing `2. b` after `a`'s bullet sublist, is so before
this change and is a different fault, a numbered item put into a bullet
sublist; it is
[outdent-into-other-kind-sublist.md](outdent-into-other-kind-sublist.md)'s.

## Review · 2026-12-08, third round

### An empty item that comes to head a list inside an item now saves as text, a case no task names

**Found** — `- p`, `  1. a`, `  2.`, `  3. c` with Backspace at the start
of `a`, and the same with `a` deleted, threw before this change and now
write a list opening with an empty item straight after a paragraph, which
reads back as its text. The deferral named neither, and the record said
all the shapes left wrote text before.

**Done when**

- [x] marker-alone-item-emptied.md read → it holds both as open boxes, saying that before ordered-list-loses-first-item these threw on save
- [x] the CHANGELOG entry and `## What was done` read → they count no fixed number of shapes left to that task, and say which wrote text before the change and which threw
- [x] `p`, blank, `1. a`, `2.`, `3. c` at the top level → written `pa`, blank, `1.`, `3. c`, as now

**Not asked** — Fixing the shape in this change.

### The record says an empty item is rewritten whenever it is touched; the join of adjacent lists does not do that

**Found** — `modelJoinAdjacentList` touched the items it moves with plain
`modelTouch`, clearing the line `modelSwitchList` had just written, so a
bullet list holding an empty item switched to numbers beside a numbered
list threw on save, before this change too.

**Done when**

- [x] `1. x`, blank, `- a`, `-`, numbering turned on for the bullet list → the document saves, written `1. x`, blank, `2. a`, `3.`, which reopens as the list the screen draws but for its tightness
- [x] `1. x`, blank, `- a`, `- b`, the same edit → written `1. x`, blank, `2. a`, `3. b`, as before

**Not asked** — Changing how the join numbers its items.
