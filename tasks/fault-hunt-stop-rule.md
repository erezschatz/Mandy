# The fault hunt: a stop rule for readers, and the open tasks sorted

## Context

Asked by Erez on 2026-12-09, after two days in which the work was one fault
fixed after another. His question was what caused the run, how much of it was
fixing our own fixes, and what is left. This file is the answer written down,
a sorting of what is open, and three questions for Erez. It was written with
nothing decided; Erez answered all three the same day, and the answers are
under `## Decisions`.

### What happened

- **The gap.** The screen is drawn from the tree, and the file is written by
  the emitter and read back only when the document is next opened. The
  rewrite's gates compared the screen with the tree, and an untouched file
  with its own bytes. Nothing checked an edit, saved and reopened, as a
  property. Stage 4 closed on 2026-11-19 with that gap in it: a space typed at
  the end of a bold word lost the bold on reopening, and a file holding
  `&nbsp;` did not open.
- **2026-12-07.** Two old unmerged branches landed, their reviews found
  neighbours, and Erez asked where they came from. The answer was
  [write-read-back-check.md](write-read-back-check.md) and its fuzz. The
  faults fixed that day were ones ordinary typing reaches.
- **2026-12-08.** The fuzz and the readers moved into lists and quotes. The
  shapes grew rarer and the fixes larger, and one change
  ([quote-under-nested-item.md](quote-under-nested-item.md)) was read fifteen
  times, each reading finding an older fault that became a task of its own.
- **Not fixes of fixes.** Nearly every task opened in those two days says the
  code before the change does the same. A mistake a fix made was caught by its
  own review before it landed.
- **Not found in use.** No task opened in those two days records a fault met
  in a real document. The readers and the fuzz found them.
- **Why it does not end by itself.** Mandy keeps the file's own spelling (D1,
  D3), so a structural edit is surgery on the file's indents and markers, and
  what a markdown character means depends on its neighbours. The shapes are
  without end, so a reader told to look, with a random search to hand, always
  finds another. The readers had no rule for when to stop, and each finding
  outside the change became a task.

### The open tasks, sorted

Of the task files opened since 2026-12-07, thirty-five still have an open
box. They are sorted here by one question: **can a document someone actually
writes, edited the ordinary way, reach this?** The sorting was made by reading
each task's Context. No shape was run again for it, so a task may be in the
wrong pile, and Erez moving one is part of the third question.

**Pile one: no code owed, only a hand check or a decision.**

- [typed-newline-throws.md](typed-newline-throws.md): fixed; a hand run in
  Chrome and Firefox is owed.
- [composition-in-code-block.md](composition-in-code-block.md): fixed; a hand
  run with a real input method is owed.
- [dragged-block-start.md](dragged-block-start.md): fixed; a drag made by
  hand is owed.
- [format-bar-click-away.md](format-bar-click-away.md): fixed; a hand check
  in real Firefox is owed.
- [firefox-composition-undo.md](firefox-composition-undo.md): may be only
  Playwright's way of inserting text; a hand run with a real input method in
  Firefox says whether it is a fault at all.
- [1.18-quote-opening-an-item.md](1.18-quote-opening-an-item.md): fixed; a
  paste through a real clipboard, by hand, is owed.
- [struck-edge-space.md](struck-edge-space.md): two decisions disagree about
  a space nobody can see struck or unstruck; it needs one choice.
- [write-read-back-check.md](write-read-back-check.md): its stage 4 is the
  first question below, and building what is chosen is code. Its four other
  open boxes are review lines: two about the order of two commits that have
  both landed, one about a sentence in a CHANGELOG entry, and one about which
  of the fuzz's known entries takes a join in `undo-check.md`, which its
  answer left to Erez to strike or keep.

**Pile two: ordinary editing reaches it.**

- [mark-edge-punctuation.md](mark-edge-punctuation.md): a paragraph joined
  onto a line ending in an italic sentence, `*Note.*`, loses the italic.
- [format-across-mark-end.md](format-across-mark-end.md): Italic over a
  selection that crosses the end of a bold word shows on screen and is not
  saved.
- [wrap-inside-link-destination.md](wrap-inside-link-destination.md): a link
  to an address with a space in it becomes plain text when the line wraps
  there.
- [wrap-at-a-run-of-spaces.md](wrap-at-a-run-of-spaces.md): several spaces
  inside a code span become one when the line wraps there. The fixtures hold
  three.
- [touching-code-spans.md](touching-code-spans.md): deleting from inside one
  code word to inside the next writes backticks into the text.
- [joined-literal-delimiters.md](joined-literal-delimiters.md): two
  paragraphs each holding a lone `*`, joined, turn the text between italic.
- [list-tightness-after-edit.md](list-tightness-after-edit.md): a list's
  spacing on screen differs from the reopened file after a paste or a join.
  Every list check of 2026-12-08 is written "but for tightness" because of it.
- [emptied-quote-not-written.md](emptied-quote-not-written.md): a quote whose
  text is all deleted is gone from the file while the screen shows it.
- [lists-left-touching.md](lists-left-touching.md): two lists with the
  paragraph or table between them emptied or deleted reopen as one.
- [leading-hard-break-dropped.md](leading-hard-break-dropped.md):
  Shift+Enter at the start of a block shows a blank line the file does not
  keep.
- [autolink-edited-keeps-address.md](autolink-edited-keeps-address.md):
  typing inside a `<http://…>` address leaves the link pointing at the old
  address until the file is reopened.
- [code-tab-shifted-by-move.md](code-tab-shifted-by-move.md): Tab on a list
  item holding code indented with tabs changes the code. Narrow, but a
  document with Go or a Makefile in a list has it.

**Pile three: it takes an unusual document or an unusual sequence.**

- [item-opening-item-split.md](item-opening-item-split.md),
  [item-column-opened-on-line.md](item-column-opened-on-line.md) and the box
  [enter-in-loose-item.md](enter-in-loose-item.md) still holds: an item that
  opens another item on its own line, `- - a`.
- [marker-alone-item-emptied.md](marker-alone-item-emptied.md): an item
  written with its marker alone on its line.
- [renumber-faults-before-quote-fix.md](renumber-faults-before-quote-fix.md),
  [outdent-followers-left-by-wider-number.md](outdent-followers-left-by-wider-number.md)
  and [outdent-into-other-kind-sublist.md](outdent-into-other-kind-sublist.md):
  renumbering and outdenting in lists of mixed kinds or across the ninth item.
- [quote-carried-list-not-joined.md](quote-carried-list-not-joined.md) and
  [quote-lift-doubles-blank-line.md](quote-lift-doubles-blank-line.md):
  joins of list items inside a quote that carry other blocks.
- [removal-leaves-neighbours-touching.md](removal-leaves-neighbours-touching.md):
  a bullet list directly followed by a numbered one, its last item joined
  away.
- [break-made-space-joins-syntax.md](break-made-space-joins-syntax.md): an
  unclosed image label broken across two lines, made a heading.
- [backslash-ending-a-cell.md](backslash-ending-a-cell.md): a backslash typed
  at the end of a cell in a table written without padding.
- [firefox-range-ends-at-editor.md](firefox-range-ends-at-editor.md): one
  selection across three lists that Firefox will not delete. Nothing is
  damaged.
- [relink-respells-entity-title.md](relink-respells-entity-title.md): a
  link's title keeps its meaning and loses its spelling when the address is
  changed.
- [item-definition-lost.md](item-definition-lost.md): a list item holding
  only a link definition loses it when the item above is taken out.

**What a warning in the app would not catch** (the first question below):
[item-definition-lost.md](item-definition-lost.md), since a definition draws
nothing; [leading-hard-break-dropped.md](leading-hard-break-dropped.md),
since the check does not compare breaks;
[relink-respells-entity-title.md](relink-respells-entity-title.md), which
reads back the same; and
[firefox-range-ends-at-editor.md](firefox-range-ends-at-editor.md), where
nothing is written. The first of these loses link addresses silently and is
the one parked task that would stay silent.

### The three questions

Each is Erez's to answer, and each answer is entered under `## Decisions`
when it is given. Claude's recommendation is marked as such.

**1. When a save would not reopen as the screen shows, what should Mandy
do?** This is stage 4 of [write-read-back-check.md](write-read-back-check.md),
open since 2026-12-07, and its answer is recorded there. It matters here
because it decides whether pile three can be left: with a warning, a rare
shape stops being silent damage and becomes a message at the moment it
happens.

- *Tell the user, and save anyway.* A message naming the paragraph, once per
  paragraph. The file is still written, since refusing to save loses more
  than a wrong mark does. Cost: the measured 15 to 20 ms on each edit, and a
  message the user can do little about beyond retyping the paragraph.
  **Recommended.**
- *Refuse the edit.* The file is never wrong, but a key that does nothing
  with no visible reason is its own fault, and the faults in pile two would
  make ordinary typing refuse.
- *Leave it to the suites.* The app stays as it is and the fuzz is the only
  guard. Then every shape in pile three stays silent, and parking them means
  accepting that.

**2. When does a reader stop?** Today every finding is answered before the
commit and every older fault a reader meets becomes a task, which is what
made fifteen readings of one change.

- *A rule with three parts.* **Recommended.**
  - A change is read at most twice: once, and once more after the answers. A
    third reading is asked of Erez, not started.
  - A fault the code before the change already had is not the change's. It
    gets one line in a single list of older faults and no task file, no fix
    and no further reader.
  - A reader probes the shapes the change touches. The standing fuzz is the
    wide search, and a reader does not run one of its own.
- *Only the cap on readings.* Simpler, but the older faults still arrive as
  tasks, one file each, and the count of open tasks keeps growing.
- *As now.* Every finding chased. It finds real faults, and it does not end.

Where the rule would be written: CLAUDE.md's Unities section, which says what
is done with a reader's findings. [docs/reviewer.md](../docs/reviewer.md) is
the reader's own brief and would gain only the third part.

**3. Which piles are fixed before 1.0?**

- *Piles one and two; pile three parked.* **Recommended**, if the answer to
  the first question is the warning. Pile three's tasks stay as files, each
  marked parked, and are reopened by a fault met in a real document.
  [item-definition-lost.md](item-definition-lost.md) moves to pile two, since
  no warning would catch it.
- *All three.* Nothing known is left, at the pace of 2026-12-08, and each fix
  is read again under whatever the second answer is.
- *Pile one only, then a real document in daily use.* The fastest way to
  learn which faults matter, with pile two's known damage still in the app
  while it is used.

Pile two is done when the fuzz's known list holds only pile three's entries
and a full run meets nothing else. That is a count the fuzz computes, not a
reader's opinion.

- [x] Each of the three questions has a dated entry under `## Decisions`, the first in write-read-back-check.md and the other two in this file
- [x] The stop rule as decided is in CLAUDE.md's Unities section, and docs/reviewer.md says the same where it speaks of it
- [x] docs/PLAN.md lists pile three under "Not in scope", compiled from the decision below

## Decisions

### 2026-12-09 · A reader stops: two readings, older faults on one list, no wide search

**Decision** — three parts. A change is read at most twice under each brief: once, and once more after the answers; a third reading is asked of Erez, not started. A fault the code before the change already had is not the change's: it gets one line in [docs/older-faults.md](../docs/older-faults.md) and no task file, no fix and no further reader. A reader probes the shapes the change touches and runs no fuzz or sweep of its own; the standing fuzz (`tests/write-fuzz.test.mjs`) is the wide search. The rule is in CLAUDE.md's Unities section, and docs/reviewer.md carries the parts that are the reader's.
**Rejected** — only the cap on readings, which still turns each older fault into a task file and lets the count of open tasks grow; going on as before, with every finding chased, which finds real faults and does not end.
**Why** — the shapes an edit can leave in a markdown file are without end, so a reader with a random search always finds another, and on 2026-12-08 one change was read fifteen times. A review is there to judge the change. "Under each brief" is Claude's reading of Erez's "at most twice": the reader's brief and the design reader's are counted apart, so a source change can be read four times in all.

### 2026-12-09 · Piles one and two are fixed before 1.0; pile three is parked

**Decision** — the tasks of pile one and pile two in this file's Context are 1.0 work. Pile three's stay as task files and are not marked, which differs from the recommendation as it was put to Erez ("each marked parked"): the gate takes any edit to a task file as work on it and asks for a record, and a record would turn each from open to recorded in the plan, which says the opposite of parked. So a parked task is told only by this file's pile three and by the plan's "Not in scope" line, and its own file does not say. One is taken up when the fault it names is met in a real document or Erez asks for it. [item-definition-lost.md](item-definition-lost.md) moves from pile three to pile two, because the warning decided in [write-read-back-check.md](write-read-back-check.md) cannot see it: a definition draws nothing. Pile two is done when the fuzz's known list holds only pile three's entries and a full run meets nothing else.
**Rejected** — fixing all three piles, at the pace and size of 2026-12-08's fixes, for shapes no document in use has shown; pile one only and then a document in daily use, which leaves pile two's known damage in the app while it is used.
**Why** — with the warning, a rare shape is a message at the moment it happens rather than silent damage, so what is left unfixed is known and seen. The sorting was made from each task's Context and no shape was run again for it, so a task found to be in the wrong pile is moved by a new entry.
Not in scope: before 1.0, the faults of pile three in [fault-hunt-stop-rule.md](../tasks/fault-hunt-stop-rule.md) — fourteen task files that take an unusual document or sequence to reach — until one is met in a real document

### 2026-12-09 · A run of faults of one kind is reported before the next is fixed

**Decision** — at the third fault of one family, or as soon as one is rarer than the last, Claude stops before fixing the next and tells Erez what happened, the common cause, whether a real document reaches them, what each fix costs and where it proposes to stop. It is the fourth line of "A reader stops" in CLAUDE.md's Unities section.
**Rejected** — leaving it to Claude's memory between sessions, which binds only a session that recalls it; leaving it out, since the reader's rule above bounds the readers and says nothing of the one who keeps fixing.
**Why** — asked by Erez on 2026-12-09: the diagnosis and the stop rule were a good step, and he would have liked to be told "here is what happened, here is how we will fix it" in advance rather than be led through the fifteenth fault found. The pattern was visible on 2026-12-07 and he had to stop it himself. "The third" and "rarer than the last" are Claude's wording of where to stop, not Erez's.

## Review · 2026-12-09

### One task opened since 2026-12-07 with an open box is in no pile

**Found** — "The open tasks, sorted" and the CHANGELOG entry said thirty-four; the history gives thirty-five. `tasks/1.18-quote-opening-an-item.md`, added 2026-12-07 with a hand check by Erez still open, was named in no pile, so the second decision left it neither 1.0 work nor parked.

**Done when**

- [x] `tasks/1.18-quote-opening-an-item.md` → named in a pile, or the Context says why it is outside the sorting
- [x] The count in the Context and in the CHANGELOG entry → the number of files the piles name plus any named exclusion
- [x] The Not in scope line's "fourteen" → unchanged if 1.18 goes to pile one or two
- [x] The other thirty-four files → stay in the piles they are in

**Not asked** — a re-sorting of any other task, or running any shape.

### Pile one's line for the write check misdescribes its open boxes

**Found** — pile one's last bullet said the write check's other open boxes were all about the order of two commits. Two are; one is about a CHANGELOG sentence, and one asks which of the fuzz's known entries matches a join, under a heading that says no code is owed.

**Done when**

- [x] The pile-one line for `write-read-back-check.md` → says what each of its open boxes is, or the box about the join is shown to hold and ticked by a record that says so
- [x] The three older review boxes → described as they are (two on commit order, one on an entry's sentence)
- [x] The three new stage 4 boxes → still open

**Not asked** — a change to the fuzz or its known list in this commit.

### "Each marked parked" was the recommendation taken; the decision says "untouched"

**Found** — question 3's recommended answer reads "each marked parked", Erez took it, and the decision left the files unmarked without saying so. A parked task file is told from an open one only by the plan's Not in scope line, which names no file.

**Done when**

- [x] The decision "Piles one and two are fixed before 1.0; pile three is parked" → says the files are left unmarked and why, or each pile-three file carries the mark
- [x] A reader opening one of the fourteen parked task files, or its line in `docs/PLAN.md` → can tell it is parked, or the decision says that only the Not in scope line tells
- [x] Pile one's and pile two's files → unmarked either way

**Not asked** — a new status in the compiler or the hook; a change to any parked task's Context or boxes.

## Review · 2026-12-09 · second reading

### The record calls the older-faults list empty, and it now has a line

**Found** — `## What was done`, first paragraph, said `docs/older-faults.md` was "new and empty"; the second paragraph and the staged file give it a first line.

**Done when**

- [x] The record's first paragraph on `docs/older-faults.md` → agrees with the staged file, which holds one line
- [x] The record's second paragraph and the line in `docs/older-faults.md` → unchanged

**Not asked** — a further reading for this; a change to the line in `docs/older-faults.md` or to the compiler's links.

## What was done

**2026-12-09 — written, decided, and the rule put in place; done.** This
file, from a reading of the commits, the CHANGELOG and the task files of
2026-12-07 and 2026-12-08, and Erez's answer to its three questions, "Yes, all
three", entered as the first two decisions above and one in
[write-read-back-check.md](write-read-back-check.md). The stop rule is in
CLAUDE.md's Unities section and in docs/reviewer.md, and
[docs/older-faults.md](../docs/older-faults.md) is the list it names, new,
with the one line the paragraph below gives it. No code changed and no suite was run. Not done here: no task file in
the piles was edited, and the warning itself is the write check's stage 4,
chosen and not started.

The review's three findings are answered in this file: 1.18 is in pile one
and the count is thirty-five; the write check's open boxes are described as
they are; and the second decision says pile three's files are left unmarked,
and why. The older fault the reader met, links in docs/DECISIONS.md that lead
nowhere, is the first line of docs/older-faults.md.

Reviewed by: a general-purpose subagent that had not seen the work, read-only, given docs/reviewer.md and the staged diff, 2026-12-09; it found the three items in the Review above, and read the answers once more, finding every line to hold and the one item of the second reading, which is answered by the sentence it names and was not read again. The third decision and its line in CLAUDE.md were added after both readings, at Erez's asking with the commit, and no reader has read them.

Status: done
