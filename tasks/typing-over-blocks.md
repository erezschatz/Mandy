# Typing over a selection that spans blocks replaces it

## Context

Found on 2026-12-28 while reading [paste-into-empty-item.md](paste-into-empty-item.md)
and kept in docs/older-faults.md; Erez asked for the fix on 2026-12-30, first of
what is left before 1.0. With a selection from one paragraph into the next, a
typed letter does nothing and says nothing, in Chromium, Firefox and WebKit.
`modelInputWrite` refuses text across two blocks, by a stage-2 comment that calls
it "a paste in everything but name, and paste is slice 5's". Slice 5 came and the
refusal stayed.

Probed in the three engines on 2026-12-30, the same selection goes wrong by every
way of replacing it, and in more places than the report said:

- **A triple-clicked paragraph, then a letter: nothing**, in Chromium and WebKit.
  They end a triple-click at the start of the block after, or, before a table or a
  rule, in the editor itself, which no block owns. In Firefox it works.
- **A composition** (an accent from a dead key, an input method): the engine joins
  the blocks on screen and the model hears of the first alone, so
  `one two` / `three four` shows `oneé four` and the file keeps `three four` under
  it. Nothing says so.
- **Paste without formatting, one line, and Shift+Enter**: the file is right and
  the screen goes on showing the second block. Across two table cells the paste
  does the same.
- **A paste over a triple-clicked paragraph** pulls the paragraph after it up into
  what was pasted, in Chromium and WebKit.

### The plan (2026-12-30)

One stage, in `front/model-input.js`. One way to replace a selection across blocks:
`modelInputDelete` takes it out, as Backspace does, the text goes in where it
closed, and the whole document is drawn, since blocks have gone.

- **Typed text** takes that road, with the marks the whole selection had, as typing
  over a selection inside one block does, and as one undo step.
- **A selection of whole blocks that ends at the start of the next** leaves the
  next one alone, for typed text and a paste. One that starts partway through a
  block joins, as Backspace does.
- **An end the engine puts in the editor itself** is read as the edge of the block
  beside it.
- **A composition** that starts over such a selection has the document drawn again
  as the model holds it when it ends, then its text typed over the selection.
- **Paste without formatting and Shift+Enter** draw the whole document after a
  deletion that took blocks.

What `modelInputDelete` refuses stays refused, screen and file agreeing: a
selection with one end in a code block or a table and the other outside it. Text
over a selection across cells stays refused too, as settled on 2026-10-31.

A Playwright spec makes each selection in the three engines, `model-input` checks
the routes, and the write fuzz types over spans of blocks. An input method in
Safari is a section in tests/fixtures/safari-check.md.

### Acceptance

- [x] A letter over a selection from one paragraph into the next, across three, and across two list items → it replaces the selection, on screen and in the file, and one undo brings it back
- [x] More letters typed after it → they follow it
- [x] A selection all bold, and one bold in part, typed over → bold, and plain
- [x] A triple-clicked paragraph typed over, before a paragraph, a list, a code block, a table and a rule → the text is the paragraph and the next block is as it was
- [x] A triple-clicked paragraph pasted over, with a paragraph after it → the next paragraph is as it was
- [x] A composition over a selection across two paragraphs → the same as typing it, on screen and in the file
- [x] The same with one end in a code block or a table, or across cells, by letter and by composition → nothing changes, on screen or in the file
- [x] Text with a line ending in it over two paragraphs → replaces them as its lines
- [x] Paste without formatting and Shift+Enter over two paragraphs → the screen shows what the file holds
- [x] Backspace and Enter over a selection across blocks → as before, except where an end was in the editor itself and nothing happened
- [x] The write fuzz, typing over spans of blocks → no new divergence

## Decisions

### 2026-12-30 · Whole blocks replaced leave the next block alone

**Decision** — for text and a paste, a selection that begins at a block's start and
ends at the very start of a later block takes the blocks before that one whole,
whatever their kind, and leaves that one alone. One that begins partway through a block joins, as Backspace over it does,
unless the two cannot join, as before a table.
**Rejected** — joining always, as Backspace does, which pulls the next paragraph up
into what was typed over a triple-clicked one; stopping short always, which leaves
a selected paragraph break standing where the person selected just that; changing
Backspace and Enter to match, which work today and were not asked about.
**Why** — a triple-click means the paragraph, and Chromium and WebKit report it as
reaching the next. Firefox does not, and this is what typing over one does there.

### 2026-12-30 · A composition over blocks is redone on the model when it ends

**Decision** — the selection is kept when the composition starts; when it ends the
document is drawn as the model holds it and the composed text is typed over the
kept selection. One taken back deletes the selection, as one inside a block does.
**Rejected** — deleting the selection on the model when the composition starts,
which draws the document under an input method that owns the text; comparing the
page with the model afterwards, as inside one block, since the engine has joined
the blocks' elements in its own way.
**Why** — nothing may be drawn while an input method holds the text, and the text
it commits is the one thing about the page that is known for certain.

### 2026-12-30 · Text across table cells is still refused

**Decision** — typing or composing over a selection across cells changes nothing,
and a composition's text is taken off the screen again.
**Rejected** — emptying the cells and typing into the first, as a paste does.
**Why** — it was settled on 2026-10-31 (docs/REWRITE.md, stage 3), and settled
because a selection across blocks was refused too. That reason is gone, so it is
Erez's to look at again, not this change's to turn over.

### 2026-12-30 · A table a deletion runs across goes whole

**Decision** — `modelInputDelete` takes a table that lies wholly between the two
ends out as one block, for Backspace, Enter, a cut, a paste and typed text alike.
**Rejected** — leaving it as an older fault, which a letter would now reach where
before it did nothing; refusing the selection, which would take Backspace over it
away.
**Why** — its cells taken one by one emptied the table on screen and left `||` in
the file, which reads back as text.

### 2026-12-30 · An empty last item stays under Select all in Chromium and WebKit

**Decision** — where a selection ends at the start of an empty item, the item is
left, though Select all may have meant it.
**Rejected** — taking the item, which would also take it when the item before it is
triple-clicked.
**Why** — both browsers give the same end for the two, and leaving a bullet loses
nothing. Firefox gives different ends, and there the item goes.

### 2026-12-31 · A line after a hard break or an equation is a line's start

**Decision** — a selection that starts straight after a hard break or an equation and
ends at the start of a later block leaves that block alone, as one from a block's
start does. At the end of a block's text it joins, since no line is selected.
**Rejected** — joining, which pulled the next paragraph onto a triple-clicked last
line of a verse; leaving the equation out, which cannot be told from a drag begun
there but is the same gesture in both engines; counting clicks.
**Why** — Chromium and WebKit start a triple-click there, and a paragraph pulled up
unasked is worse than one a drag leaves standing.

### 2026-12-31 · The line after a display equation still joins

**Decision** — Erez ruled that a triple-clicked line after a display equation and a
space or a newline is left joining the next block, as a known fault in
docs/older-faults.md.
**Rejected** — taking a start past that white space for a line's start too, which asks
for a sixth reading.
**Why** — it takes text straight after a display equation in one paragraph,
triple-clicked and typed over, which is rarer than anything found before it, and it
shows at once.

## Review · 2026-12-30

Two readers, the validator and the design reader, of the change as first written.

### Whole blocks whose last one is code, a rule, a table or an empty item still pull the next paragraph up

**Found** — `modelInputReplaced` left the span uncut where the block before the one
it only reaches holds no inline text, so that block was joined onto the text. Both
readers found it.

**Done when**

- [x] A paragraph and the code block after it, selected from the paragraph's start to the start of the next paragraph, typed over → the text is a paragraph and the next paragraph is as it was
- [x] The same with a rule, and with a table, as the last block selected → the same, and the file reads back as drawn
- [x] Items `ab` and an empty one, selected up to the start of `cd`, typed over → one item holding the text, and `cd` still its own item
- [x] The same selections with a list item, not a paragraph, as the next block → that item is as it was
- [x] Each of these by a paste and by a composition → the same as typing
- [x] A selection that starts partway through a paragraph and crosses a code block to the start of the next paragraph → joins, as now
- [x] A selection of whole blocks whose last one is a paragraph, a heading or a filled item → as now
- [x] Backspace and Enter over the same selections → as before, but for a table wholly inside, which goes whole

**Not asked** — replacing a selection that starts in a code block or a table and
ends outside it; a change to what Backspace joins.

### A selection that ends just after a rule or an empty item replaces everything but that block

**Found** — an end in the editor just after a rule was read as the rule at offset 0,
which also means "only reaches this block".

**Done when**

- [x] A paragraph and the rule after it, both selected with the end after the rule, typed or pasted over → the text replaces both
- [x] A list whose last item is empty, selected whole with the ends in the editor, typed or pasted over → no empty item is left
- [x] A paragraph triple-clicked before a rule or a table, where the end is before the rule or table → the paragraph alone is replaced, as now
- [x] A selection that ends at the start of an empty item it only reaches → that item stays, as now

**Not asked** — a new way to select a rule, or a change to Backspace over one.

### The record leaves out what else the new reading of an end changed

**Found** — `modelInputSpan` also serves Enter, Shift+Enter, Cut and dragging, and
the record named Backspace alone and called Enter unchanged.

**Done when**

- [x] The record is read beside `modelInputSpan`'s callers → it names Enter, Shift+Enter, Cut and dragging with Backspace, for a paragraph whose selection ends in the editor itself
- [x] The sentence on what is unchanged → is true of Enter

**Not asked** — any code change.

### In Firefox, a composition over Select all in a one-paragraph document empties the screen and leaves the file

**Found** — the ends are the editor's own there, so the composition had no block and
its end was passed over. The code before the change did the same.

**Done when**

- [x] Firefox, document `one`, select all, compose `é` → `é` on screen and in the file
- [x] A composition at a bare caret, or inside one block → as now

**Not asked** — teaching `modelReadSelection` positions in the editor itself for its
other callers.

### A deletion across a whole table leaves its pipes in the file

**Found** — `modelInputDelete` emptied and removed the cells one by one. Older than
the change, which adds a letter and a composition as ways to reach it.

**Done when**

- [x] A selection from a paragraph before a table to one after it, by Backspace or by a letter → the table is gone, and never `||`
- [x] A selection across cells of one table → still empties the cells and keeps the grid

**Not asked** — merging cells, or deleting part of a table.

## Review · 2026-12-30, second reading

Two new readers, of the answers to the first.

### In Firefox, typing over a whole list whose last item is empty still leaves the empty item

**Found** — for a typed letter Firefox ends Select all inside the empty item, after
its line break, which was read as only reaching it. A paste and a composition read
the live selection and were right.

**Done when**

- [x] Firefox, `- one\n- two\n-\n`, Select all, a letter → `- X\n`, the same as a paste and a composition
- [x] Firefox, `p\n\n- one\n-\n`, Select all, a letter → `X\n`
- [x] A selection that ends at the start of an empty item it only reaches → that item stays, as now
- [x] Chromium and WebKit, Select all over the first list → the empty item stays, and a decision says so

**Not asked** — a change to Backspace or Enter over an empty item.

### Whole blocks ending in a table, up to the start of another table, are refused

**Found** — `modelInputReplaced` took the cell before a cell for the same table's.
The same line kept WebKit from typing over a triple-clicked cell, whose selection
ends at the start of the next, which the code before the change refused too.

**Done when**

- [x] A paragraph and the table after it, selected up to the start of a second table, by letter, paste and composition → the text is a paragraph and the second table is as it was
- [x] WebKit, a cell triple-clicked, with another cell or another table after it, a letter → the letter replaces that cell's text and the rest stands
- [x] A selection that covers two cells, or runs from a paragraph to a later cell of a table → refused, as now

**Not asked** — typing over a selection across cells of one table.

### A composition taken back over a triple-clicked paragraph pulls the next block into it

**Found** — `modelInputCompositionEnd` handed an empty text the span uncut, so the
deletion joined the next block. The code before the change emptied the paragraph.

**Done when**

- [x] `# one` triple-clicked before a paragraph, composition begun and cancelled → the heading is empty and the paragraph is still a paragraph
- [x] `one` triple-clicked before a list, cancelled → every list item is still an item
- [x] `one` triple-clicked before a code block, cancelled → screen and file agree, and the code is as it was
- [x] A selection from partway through one paragraph into the next, cancelled → joins, as now

**Not asked** — a change to what Backspace, Enter, Shift+Enter or cut do over the
same selection.

### The record is wrong about Backspace in Chromium, and leaves out Select all in Firefox

**Found** — Chromium ends Backspace's range inside the table, so it still does
nothing before one; and Firefox's Select all has its ends in the editor itself, so
Backspace, Enter and Cut over it changed too.

**Done when**

- [x] The record → says both, and its sentence on what is unchanged is true of both
- [x] The line in docs/older-faults.md → names the table beside the code block

**Not asked** — any change to what Backspace does.

## Review · 2026-12-30, third reading

Two new readers. The validator found every open box to hold and two sentences of
the record wrong; the design reader found one fault.

### A composition backed out of over table cells deletes what a committed one leaves alone

**Found** — `modelInputCompositionEnd` handed an empty text over cells to the
deletion, which empties them, where the same composition with text is refused.

**Done when**

- [x] A composition begun over a selection across two cells and cancelled → nothing changes, on screen or in the file, as when it is committed
- [x] A cancelled composition across two paragraphs, or over a triple-clicked paragraph → still the deletion it makes now
- [x] Backspace across cells → still empties what it covers

**Not asked** — text typed across cells, or any change to `modelInputDelete`'s cell
rule.

### The record miscounts the older faults, and says too much of Select all in Firefox

**Found** — it counted three older faults where the change lists more, and said of
every Select all in Firefox what is true of paragraphs.

**Done when**

- [x] The record's count of older faults → matches the lines the diff adds, or gives no count
- [x] The record's sentence on Select all in Firefox → is true of a document that is one list, and of one that ends in a code block or an empty item
- [x] What it says of paragraphs in Firefox, and of a paragraph triple-clicked before a table or a rule in Chromium and WebKit → unchanged

**Not asked** — any code change.

## Review · 2026-12-30, fourth reading

Two new readers, and the last the rule gives a change. Erez ruled that the first is
fixed, which asks for one reading more; the second is wording.

### A triple-clicked last line, after a hard break or an equation, takes the next paragraph with it

**Found** — Chromium and WebKit start such a triple-click after the hard break or the
equation, not at the block's start, and `modelInputReplaced` takes any start past 0
for one partway through a block, which joins. The code before the change refused the
letter; a paste joined there too.

**Done when**

- [x] The last line of a paragraph with a hard break, triple-clicked before a paragraph and typed over, in Chromium and WebKit → the line is the text and the next paragraph is as it was
- [x] The same in a list item before another item → the next item is as it was
- [x] The text after an equation, triple-clicked before a paragraph and typed over → the next paragraph is as it was, or a decision says it joins
- [x] A composition, and a paste, over the same selections → the same as typing
- [x] A selection from mid-line up to the start of the next block → still joins

**Not asked** — any change to Backspace, Enter or Shift+Enter.

### The record leaves Shift+Enter out of what still does nothing in Firefox before a code block

**Found** — `## What was done` names Backspace, Enter and Cut there, and Shift+Enter
does nothing too, as before the change.

**Done when**

- [x] The record, on Firefox's Select all in a document that ends in a code block → says Backspace, Enter, Shift+Enter and Cut all still do nothing

**Not asked** — any code change.

## Review · 2026-12-31, fifth reading

Two new readers, of the fix Erez ordered. The validator found every open box to hold
and nothing else; the design reader found one case, which Erez ruled is left.

### The line after a display equation still pulls the next block up

**Found** — after a display equation followed by a space or a newline, Chromium and
WebKit start a triple-click past that white space, one character after the equation,
and `modelInputReplaced` takes only a start straight after the equation for a line's.
The code before the change refused the letter, and a paste joined there too.

**Done when**

- [x] `$$x$$ one` before a paragraph, `one` triple-clicked and typed, pasted or composed over → the next paragraph is as it was, or a decision says it joins
- [x] The same with a newline after the closing `$$`, and in a list item before another item → the same
- [x] A selection starting partway through a word, or at the end of a block's text → still joins

**Not asked** — any change to Backspace, Enter or Shift+Enter.

## What was done

2026-12-30: **done and tested**, the plan above, in `front/model-input.js`.
`modelInputWriteAcross` puts text over a selection across blocks,
`modelInputReplaced` leaves out a next block the selection only reaches, for text
and a paste, and `modelInputSpan` reads an end the engine puts in the editor
itself. A composition over such a selection is redone on the model at its end.
Paste without formatting and Shift+Enter draw the whole document where a deletion
took blocks. `sw.js` is `v1.151`.

Checks: `tests/write-fuzz.test.mjs` types, composes and pastes over a table of selections
against the real model, screen and file both asked, and types over random spans of
the fixtures. `tests/browser/typing-over-blocks.spec.mjs` makes the selections with
each engine's own keys and clicks. `npm test` passes, and the whole browser suite passes in the three engines on
a Mac, but for one Chromium test, `inline-code-links.spec.mjs`'s "a keyboard click
after a press on the bar still hides it", which failed once with six parts running at
once and passed eight times out of eight run again. Three checks of this
task's own spec failed in Firefox in that run, by a fault of the checks; they were
corrected and the spec passes in the three engines run by itself.

The span is read by the same function for Backspace, Enter, Shift+Enter, Cut and a
drag, so they change too where a selection's ends are in the editor itself. In
Chromium and WebKit that is a paragraph triple-clicked before a table or a rule:
Backspace, Enter and Shift+Enter did nothing over it, Cut left the text and a drag
copied it, and now it is deleted, replaced or moved. Backspace and Delete before a
table in Chromium are the exception and still do nothing. In Firefox it is Select
all: over paragraphs, or a paragraph and a rule, all of them did nothing and now
delete or replace the text; over a list Backspace and Enter already did, and Cut
and Shift+Enter now do. Where the document ends in a code block or an empty item,
Backspace and Enter over Select all still do nothing, and before a code block so do
Cut and Shift+Enter. A deletion
that runs across a whole table takes the table. Elsewhere all of these are as they
were.

Playwright's WebKit raises no composition, so a composition is checked there only
through the built events of `npm test`, and in Chromium and Firefox only as
Playwright raises one. Safari with a real input method has not been tried:
tests/fixtures/safari-check.md, section 5, has the steps.

The older faults met on the way are in docs/older-faults.md. CHANGELOG.md has the
prose.

Status: done

Reviewed by: unities:validator and unities:design-reader, five readings each; the last found the change to hold but for the display equation, which Erez ruled is left; and a sixth by unities:validator, of the notes changed after it, which was clean
