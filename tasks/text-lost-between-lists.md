# Text over a selection between two lists of a kind is not lost

## Context

Found on 2026-12-31 while reading
[selection-out-of-code-or-table.md](selection-out-of-code-or-table.md), and kept in
docs/older-faults.md. Erez asked for the fix on 2027-01-01. In a document such as

```
- a

mid

more

- two
- c
```

a selection from the start of `mid` into `two`, and then a letter, a paste,
Backspace, Enter or Shift+Enter, leaves `- a` and `- c`. What was typed and the rest
of `two` are gone, screen and file agree, and nothing is said.

**The cause.** Markdown reads two lists of a kind with nothing but blank lines
between them as one, so a removal that leaves two such lists side by side joins them,
and drops an empty paragraph standing between. During a deletion the paragraph the
selection began in is empty for a moment, and is where the text is about to land.
Three steps drop it, each found by reproducing it:

- `modelInputDelete` taking out a block between the two ends (`modelPruneJoining`),
  which is told to keep the last block and not the first;
- an item whose line is taken and whose other paragraphs move out
  (`modelCarryRest`);
- a sub-list moved out of such an item, settling beside a list of its kind
  (`modelJoinCarried`).

**The plan**, in one stage: each of the three is told which paragraph the deletion
still needs, and does not join two lists over it. `modelMergeBlocks` and
`modelInputDeleteApart` go through the last two as well, and name theirs.

### Acceptance

- [x] `- a`, `mid`, `more`, `- two`, `- c`, from the start of `mid` to after the `t`, by a letter, a paste, a composition, Backspace, Enter and Shift+Enter → `wo` and what was typed stand between the two lists
- [x] The same to the end of `two`, and to its start → what was typed is in the file, and the list after keeps its text
- [x] The same with numbered lists, in a quote, in a list item, and with a rule or another list among the blocks between → the same
- [x] The same into the second paragraph of an item, and over an item's line with a second paragraph or a sub-list under it → what was typed and what was not selected are in the file
- [x] The same with code or a table as the first block → the same
- [x] From partway through `mid` → as before
- [x] A paragraph between two lists joined onto the first by Backspace → the lists join, as before
- [x] In a real engine, the first case by a letter and Backspace, and one undo → the document as it was

## Decisions

### 2027-01-01 · The paragraph a deletion leaves parts two lists, empty or not

**Decision** — two lists of a kind never join over the paragraph the selection began
in, also when the deletion leaves it empty and nothing is typed.
**Rejected** — joining them on Backspace, when nothing was left of the last block,
and keeping them apart only for text about to land.
**Why** — the caret is in that paragraph, so what is typed next goes with it. Until
then the file reads the two lists as one and the save warning says so, as
selection-out-of-code-or-table.md settled for the same shape.

### 2027-01-01 · The three checks of a padded number join their lists directly

**Decision** — three checks in `tests/model.test.mjs` of how a join renumbers an item
now call `modelJoinAdjacentList` on an empty line between two lists.
**Rejected** — keeping them as they were, a deletion that leaves its own paragraph
empty between the two, which is the fault; dropping them.
**Why** — what they check is the number's width, and a join over an empty line that no
edit needs still writes it.

## What was done

Done and tested. As planned: `modelPruneJoining`, `modelCarryRest` and
`modelJoinCarried` are told which paragraph the deletion still needs, by
`modelInputDelete`, `modelInputDeleteApart` and `modelMergeBlocks`, and
`modelJoinAdjacentList` takes it as well.

`npm test` has a check for these shapes by a letter, a paste, a composition,
Backspace, Enter and Shift+Enter, and where nothing is left, a letter typed after.
An item's second paragraph is checked there where all of it goes, and its first line
where a sub-list is under it. Enter between two lists in an item is not: it makes an
item that is drawn loose and written tight, as before (list-tightness-after-edit.md).
A search of its own, over about
163,000 selections between lists, lost text in 7,173 checks before and in none now,
counting a letter typed after Backspace or Enter. The browser spec has the first case
in the three engines, with undo and redo, and the whole browser suite passes there.

Status: done
Reviewed by: unities:validator and unities:design-reader, two readings
