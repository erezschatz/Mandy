# A selection from a code block or a table to outside it can be replaced and deleted

## Context

Asked by Erez on 2026-12-31, after
[typing-over-blocks.md](typing-over-blocks.md), which left it as a fault: a
selection with one end in a code block or a table and the other outside it is not
deleted, by Backspace, Enter, Shift+Enter, Cut, a letter or a paste, and nothing is
said. Select all in a document that starts with one is such a selection in the three
engines, and in one that ends with a code block it is in Chromium and WebKit.

Measured on 2026-12-31 in the three engines: typing, Backspace, Enter, Shift+Enter,
Cut and a paste change nothing over a paragraph into code, code into a paragraph, a
paragraph into a cell, a cell into a paragraph, and Select all over a document that
starts with code, a table or a rule.

**The cause** is one refusal in `modelInputDelete`: a deletion across two blocks is a
merge, and a paragraph and code, or a cell, have no text in common to merge.

**The plan**, in one stage, in `front/model-input.js`:

- **The deletion takes what is selected and joins only what can join.** Each end
  keeps what of it was not selected. Two ends that are both plain text join, as now;
  any other two stay two blocks. What lies wholly inside the selection goes.
- **A code block goes when all of it was selected, a table when all its cells were.**
  Part of a table selected empties those cells and the grid stays, as a deletion
  across cells does. A rule or an HTML block, which cannot be selected in part, goes.
- **Where the selection began in a block that goes, an empty paragraph takes its
  place**, and is where the caret is and the text lands. So Select all and a letter
  leaves a paragraph holding the letter.
- **Where it began in a block that stays, the text lands there**: in the code, or in
  the cell.
- **A selection that ends at the very start of a block only reaches it**, as for
  typing, so a triple-clicked last line of code is deleted without the next
  paragraph. This is for these selections alone; Backspace between two paragraphs
  joins them as before.
- **A bare caret is not a selection.** Backspace at the start of a paragraph after a
  code block or a table does nothing, as now, though its range reaches back.

### Acceptance

- [x] Paragraph into code, by letter, Backspace, Enter, Shift+Enter, Cut, a paste and a composition → the rest of each stays, and screen and file agree
- [x] Code into a paragraph, the same ways → the same, and the text is in the code
- [x] Paragraph into a table and a table into a paragraph, the same ways → the cells covered are empty, the grid stays, and the text is where the selection began
- [x] Select all in a document that starts, or ends, or both, with code, a table or a rule, and a letter → the letter is the whole document, in the three engines
- [x] The same by Backspace → an empty document
- [x] Code into other code, and a table into another table → each keeps what was not selected
- [x] A triple-clicked line of code before a paragraph, Backspace → the line goes and the paragraph is as it was
- [x] Backspace at the start of a paragraph after code, a table or a rule, with no selection → as before
- [x] A selection across cells of one table, by letter and Backspace → as before
- [x] One undo → the document as it was
- [x] The write fuzz draws selections with such ends → no divergence it did not have

## Decisions

### 2026-12-31 · Two ends that cannot join stay two blocks

**Decision** — a selection between blocks with no text in common to join is deleted
from each end, and the two stay apart. A code block selected to its end goes, and a
table all of whose cells were selected.
**Rejected** — turning what is left of the code or the cell into a paragraph so that
the two join; taking the whole code block or table whatever was selected of it.
**Why** — what was not selected should be as it was, and code turned into text, or a
table that goes for one cell, is not. It replaces the refusal settled on 2026-10-31
for a cell and anything outside its table (docs/REWRITE.md, stage 3).

### 2026-12-31 · Text over a selection that leaves a table lands in the cell it began in

**Decision** — the text goes in the cell, or the code, that the selection began in.
Text over cells of one table is still refused.
**Rejected** — refusing the text and allowing the deletion, for a selection that
leaves the table; allowing text across cells of one table too.
**Why** — a paste lands there already, and a selection that Backspace deletes and a
letter does not reads as broken. The other is Erez's to look at (D191).

### 2026-12-31 · Only a selection somebody made

**Decision** — `modelInputDeleteApart` runs only where the live selection is not a
bare caret.
**Rejected** — going by the event's range alone.
**Why** — Backspace, and Ctrl+Backspace above all, at the start of a paragraph
reports a range into the block before, and would eat the end of the code there.

### 2026-12-31 · A deletion that would run indented code into a list or other code is refused

**Decision** — nothing changes when the deletion would leave an indented code block
straight after a list or another indented code block.
**Rejected** — writing it, since the file reads the two as one; making the code a
fence, which rewrites a block nobody selected.
**Why** — markdown has no other way to keep them apart, and the shape is rare.

### 2026-12-31 · A blank line goes only between neighbours the deletion made

**Decision** — after the deletion, two blocks that were not neighbours before get a
blank line when one line end parts them and the lower could be read as more of the
upper. Neighbours the document already had are left as written.
**Rejected** — a blank line at every cut, which adds lines the file did not need;
writing the document and reading it back to see, which costs a parse on every such
key.
**Why** — a file's own spacing is kept where it works (D1), and the shapes that do
not part by themselves are few and known.

### 2026-12-31 · A rule or a fence left first in its quote keeps its bytes

**Decision** — `modelRemoveBlock` no longer marks such a block edited when it opens no
list item.
**Rejected** — refusing the deletion here.
**Why** — it takes no marker, so its bytes are still right, and a rule marked edited
cannot be written, which stops the whole document from saving. Deleting the paragraph
before it did that already, so this mends that too.

### 2027-01-01 · Enter over every cell of a table is Enter over the table

**Decision** — Enter and Shift+Enter keep the cells when the selection, as narrowed,
starts and ends in one table, unless it starts at the very beginning of the first
cell and ends past the last. That one takes the table.
**Rejected** — keeping the cells there too; telling Select all from a drag.
**Why** — Select all in a document that is only a table gives that same selection,
and it should clear the document.

## Review · 2026-12-31

Two readers, the validator and the design reader, of the change as first written.

### A block replaced whole inside a quote leaves an extra blank line in the file

**Found** — the paragraph that took the block's place was put in after it, with a
blank `>` line of its own beside the one already there.

**Done when**

- [x] Quote holding `a`, a fence and `two`; from the fence's start into `two`; a letter, a paste, a composition → one blank `>` line between `a` and the text, and the file reads back as the screen
- [x] The same by Backspace, Enter and Shift+Enter → the file reads back as the screen
- [x] The same with a table, with a rule, and with indented code taken whole up to the next block → the same
- [x] The same ending outside the quote, ending in a second code block of the quote, and taking the whole of the next paragraph → the same
- [x] The same with a list before the fence, and in a quote inside a list item → the same
- [x] The code opening the quote, `> a` with the fence straight under it, and code outside a quote → as before

**Not asked** — a change to how Enter, or a deletion between two paragraphs, writes
blank lines in a quote.

### Indented code still runs into the list or code before it past an empty paragraph

**Found** — the check that refuses it looked only at the block directly before the
code, and the empty paragraph the deletion leaves writes nothing. Both readers found
it.

**Done when**

- [x] List, then a paragraph, a fence or a rule, then indented code; from the middle block's start into the code; Backspace and Enter → nothing changes
- [x] The same three with indented code in place of the list → the same
- [x] Each of these by a letter or a paste → the text stands between the two and the file reads back
- [x] From partway through the paragraph → the text left there keeps the two apart
- [x] From the item before, or from the earlier indented code → refused, as before
- [x] A fence that opens the document before indented code → deleted, as before

**Not asked** — rewriting the indented code as a fence, or a fix for the paragraph
emptied on its own.

### Enter over a triple-clicked last cell erases the cell in WebKit

**Found** — WebKit ends that selection outside the cell, so Enter and Shift+Enter
took it for one that leaves the table.

**Done when**

- [x] WebKit, last cell triple-clicked, with a paragraph after the table or nothing, Enter or Shift+Enter → the cell keeps its text
- [x] WebKit, any other cell triple-clicked, Enter or Shift+Enter → as before
- [x] Last cell triple-clicked, Backspace or a letter → the cell is emptied, or holds the letter
- [x] A selection from a cell that takes part of the next paragraph, Enter → the covered cells are emptied and the paragraph's rest stays

**Not asked** — a new row, or a move down, from Enter in WebKit.

### Two blocks brought together with no blank line read back as one

**Found** — by both readers of the second reading. A fence, a rule, a heading or a
table may stand straight under text with no blank line, and text straight under most
of them. With the block between gone, the text on either side was a line end apart,
and the file read the two as one. Part of it came with the answer to the quote's
extra blank line above.

**Done when**

- [x] A paragraph with a fence, a rule or a table straight under it, from that block's start into the next paragraph; a letter, a paste, a composition, Backspace, Enter, Shift+Enter → two paragraphs in the file, as on screen
- [x] The same taking the whole of the next paragraph, or stopping at the start of the one after → the text is a paragraph of its own in the file
- [x] The same inside a quote, with a list or a quote straight above the block, and in a list item → the text does not join the text above it in the file
- [x] A rule or a fence with indented code straight under it, from its start or from a paragraph above it into the code → the text and the code read back as two blocks
- [x] Part of a table, over a rule, a heading or a fence with no blank lines, into a paragraph or another table → neither is read as rows of the first
- [x] A fence with text straight under it, part of the code into the text → no blank line added
- [x] A heading straight above the block → the file reads back as the screen
- [x] A block with blank lines round it → written as before
- [x] Code into a quote whose first paragraph goes and whose next block is a rule → the document can be saved

**Not asked** — a repair of tight neighbours that other edits leave behind, or a blank
line where the two already read apart. An item of a tight list whose two paragraphs
are parted this way is loose in the file and tight on screen, which
list-tightness-after-edit.md owns.

### Text over a selection between two lists of a kind goes with the paragraph it landed in

**Found** — by the design reader of the third reading. The empty paragraph put in for
the first block counted as nothing between two lists, so taking the next block out
joined them over it, and what was typed, and what was left of the last block, went
with it. Screen and file agreed, so no warning came up.

**Done when**

- [x] `1. one`, a fence, `Then:`, `2. two`, `3. three`, from the start of the code to the end of `Then:`, a letter or a paste → the text stands between the two lists, and typing goes on there
- [x] The same by Backspace, then a letter → the letter stands between the two lists
- [x] The same to after the `t` of `two`, by a letter, a paste and Backspace → `wo` is still in the file
- [x] The same with a table or a rule first, with a fence, a heading or a whole table last, and inside a quote → the same
- [x] A paragraph between two lists of a kind joined onto the first → the lists still join, as before

**Not asked** — a change to when two lists join in other edits, or renumbering. The
same loss between two ordinary paragraphs is older, and in docs/older-faults.md.

### Enter does nothing over a selection from text through the end of a table

**Found** — by the validator of the third reading. The answer to the triple-clicked
cell asked about the selection as narrowed, and one that runs from text to the edge
after a table narrows to end in its last cell.

**Done when**

- [x] Select all in a document that starts with a paragraph, a heading or a list item and ends with a table, Enter → what was selected goes
- [x] The same by Shift+Enter, from a paragraph or a list item → the same
- [x] From the start of a paragraph, a list item or a heading over a whole table to the start of the paragraph after it, Enter → the selection goes and the paragraph after keeps its text
- [x] The same where the block after the table is a rule, code or a second table, or with other blocks before the table → what was selected goes and that block is as it was
- [x] From partway through the paragraph, to the edge after the table → the paragraph's start stays and the table goes
- [x] WebKit, a table's last cell triple-clicked, Enter or Shift+Enter → the cell keeps its text
- [x] A selection across cells of one table, Enter or Shift+Enter → as before

**Not asked** — a change to Shift+Enter in an ATX heading.

### A blank line is added under indented code where the two already read apart

**Found** — by the validator of the third reading. The kinds that close themselves
left indented code out.

**Done when**

- [x] Indented code with a rule or a fence straight under it, from that block, or from inside the code, into the paragraph under it → no blank line added
- [x] A rule or a paragraph straight above indented code that stays → a blank line after a paragraph, and the two read back as two blocks

**Not asked** — a wider test of what reads apart.

### Enter over several cells erases them when the selection ends outside the table

**Found** — by the validator of the fourth reading, the last. A selection of two or
more cells that runs to the table's end, and that the browser ends just below it, is
not taken for one inside the table, and Enter or Shift+Enter empties the cells.

**Done when**

- [x] WebKit, a cell triple-clicked and extended to the table's last cell, Enter or Shift+Enter → the cells keep their text
- [x] Chromium and WebKit, a drag from inside a cell to just below the table, taking nothing of the next block, Enter or Shift+Enter → the cells keep their text
- [x] The same selections by Backspace, a letter or a paste → the cells are emptied, or hold the text
- [x] Select all in a document that is only a table, or ends with one, Enter or Shift+Enter → what was selected goes

**Not asked** — a new row or a move down from Enter over several cells.

### Two quotes brought together get no blank line

**Found** — by the design reader of the fourth reading. `modelInputOpensAnywhere`
answers yes for a quote whatever stands above it, and a quote straight under a quote
is one quote.

**Done when**

- [x] `> text`, a fence and `> next` with no blank lines, from inside the first quote into the code, by a letter, Backspace, Enter and Shift+Enter → two quotes in the file
- [x] The same where the upper quote ends in a heading, a fence or a table → two quotes
- [x] The same where the upper quote ends in a blank `>` line → two quotes
- [x] Plain text brought straight above a quote → no blank line added

**Not asked** — merging the two quotes.

### A list that opens with an empty item is taken to have text

**Found** — by the design reader of the fourth reading. `modelIsEmptyBlock` answers
no for an item with no children, so no blank line parts text from such a list.

**Done when**

- [x] Text, a fence, then `-` and `- z` with no blank lines, from inside the text into the code, by a letter and Backspace → a paragraph and a list of two in the file
- [x] The same where the first marker stands alone on its line with its text under it → the same
- [x] The same with `+`, `*` and `1.` → the same
- [x] A list whose first item has text → no blank line added

**Not asked** — a change to what `modelIsEmptyBlock` answers elsewhere.

## What was done

Done and tested. `modelInputDelete` hands a selection between two blocks that cannot
join (`modelInputApart`) to `modelInputDeleteApart`, which does what the plan says,
on a fork first, as every deletion across blocks does. `modelInputSpan` says whether
the range is a selection somebody made. Enter, Shift+Enter, letters, a paste, a
composition and both cuts go through it. A selection that starts in a rule, an HTML
block or an empty list item, which the same refusal stopped, works too, and in
Firefox Cut and Shift+Enter over Select all now take an empty last item, as
Backspace does.

`npm test` passes, with each shape by each key against the real model, and a new
part of the write fuzz that draws selections with such an end. The whole browser
suite passes in the three engines on a Mac, with a new
`tests/browser/selection-out-of-code-or-table.spec.mjs`. Cut and a composition are
checked there over Select all and in `npm test` respectively; a real input method
in Safari has not been tried, as for typing-over-blocks.md.

Dragging a selection that spans blocks is still refused, as before. Older faults met
on the way are in docs/older-faults.md, two of them on the fuzz's known list.
CHANGELOG.md has the prose.

`modelMergeBlocks` now keeps the paragraph it joins into when the block it takes away
stood between two lists, for every join. So a selection of two whole paragraphs
between two lists of a kind, typed over, no longer loses the text, and Backspace over
it leaves an empty paragraph there, which the save warning reports until something is
typed (lists-left-touching.md).

The three things the fourth reading found were fixed on 2027-01-01, on Erez's order:
Enter over cells that runs to just below the table, two quotes brought together, and
a list that opens with an empty item. Two near shapes went with them, a quote ending
in a blank `>` line and a list whose first marker stands alone. `npm test` has a check
for each, and the browser spec for Enter over cells.

Both readers read those fixes in a fifth reading, by Erez's leave, and found them to
hold. Left as it is: a blank line is now also written above such a list where a quote
or another list stands above it, which would read apart without one.

The last whole browser run lost the network when the Mac slept, and one test failed
in each half for it, a known Firefox failure aside. The three spec files those tests
are in passed when run again in the three engines.

Status: done
Reviewed by: unities:validator and unities:design-reader, five readings, the last of the three late fixes alone
