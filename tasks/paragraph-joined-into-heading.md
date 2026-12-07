# A paragraph joined into a heading splits it at its line breaks

## Context

Found on 2026-12-07 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md), stage 3), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own. The fuzz (`tests/write-fuzz.test.mjs`) lists it as a known divergence
naming this file, and a run that meets it goes on from the file as written.

Backspace at the start of a paragraph that follows a heading joins the
paragraph into the heading, and the paragraph's own line breaks come with it.
`# h`, a blank line, then `para one` and `para two` on two lines: Backspace
before `para` gives a heading the screen draws as `hpara one para two`, and
the save writes `# hpara one` and `para two` on the next line, which reads
back as a heading ending at the first break and a paragraph after it. A heading
is never re-wrapped, so its own content must hold no line break; one that came
in from a joined paragraph does. It is the fuzz's most frequent finding, since
every fixture has a heading followed by a wrapped paragraph.

A drag does the same: text dragged from a wrapped paragraph into a heading
brings the paragraph's line breaks with it, and the heading reopens cut at
the first. The fuzz's entry takes either edit.

Asked by Erez on 2026-12-07 to be fixed. Measured before any change, the
fault is wider than a join and a drag:

- **A hard break does it too.** `# h`, a blank line, `one`, a two-space
  break, `two`: the join writes `# hone  ` over `two`, cut the same way.
- **Shift+Enter in an ATX heading** puts a hard break in it directly:
  `# heading`, Shift+Enter after `head`, writes `# head  ` over `ing`, and
  `ing` reopens as a paragraph. The screen draws the heading on two lines.
- **A setext heading is not affected**: its content may run over several
  lines, and a joined `h` over `===` with a two-line paragraph reads back
  whole.

The rule already exists for one path. `modelSetHeading` (the Format menu's
heading levels) turns a paragraph's soft and hard breaks into spaces as it
makes it a heading, and drops recorded bytes that run over a line — a code
span's or a link's or an image's tail — so they are written afresh, and puts
a space for a newline in an equation's TeX. The paths that bring content into
a heading that already is one never ask it.

### The plan

One stage, in `front/model.js` and `front/model-input.js`.

- **The rule is one function**, `modelOneLine(nodes)`, taken out of
  `modelSetHeading` unchanged, which goes on calling it.
- **A block that is an ATX heading is kept to one line wherever content lands
  in it**, by `modelHeadingOneLine(block)`, which runs `modelOneLine` over an
  ATX heading's inlines and leaves any other block alone:
  - `modelMergeBlocks`, on the block joined onto — a Backspace or Delete join,
    and the last block of a multi-block paste or drop;
  - `modelInsertBlocks`, where a single pasted or dropped block lands inline
    in the block at the caret.
  A break becomes a space, one character for one, so every offset the caller
  holds stays right.
- **Shift+Enter in an ATX heading does nothing**, as in a table cell: the
  input layer asks before it deletes a selection, so a selection is not
  deleted for a break that will not be made, and `modelInsertBreak` refuses
  an ATX heading for any caller that asks it directly.
- **Checks.** `model` suite cases for each path above, soft and hard breaks,
  a code span written over two lines, and a setext heading left with its
  breaks; the fuzz's entry for this file comes off, and the fuzz must pass
  without it.

Not in this change: what Enter does in a heading, and the screen's drawing
of a heading, which the tree decides.

- [x] `# h`, a blank line, `para one` over `para two`, Backspace at the start of `para one` → what is written reads back as one heading holding all of it, and the fuzz's known entry naming this file comes off

## Decisions

### 2026-12-07 · An ATX heading is kept to one line in the tree, where content lands in it

**Decision** — the breaks are turned into spaces in the model, by the rule `modelSetHeading` already applied, at the two places content lands in a block — `modelMergeBlocks` and `modelInsertBlocks`'s inline paste — when that block is an ATX heading.
**Rejected** — writing a break in an ATX heading as a space in the emitter, which would leave a hard break drawn on screen as a second line over a file holding one, and the tree disagreeing with the file it writes; a check in `modelTouch`, which some paths call before they write the content it would have to look at.
**Why** — the screen is drawn from the tree, so the tree is where a heading has to be one line for the screen and the file to agree; and the rule already existed for the one path that had met it.

### 2026-12-07 · Shift+Enter in an ATX heading does nothing

**Decision** — Shift+Enter in an ATX heading is refused, as in a table cell, before any selection is deleted; a setext heading still takes the break, which it can hold.
**Rejected** — putting a space in for the break, which types a character the user did not ask for; a notice saying why, which a cell does not give either and which would speak on every press; making the heading a setext heading so it can hold the break, which changes the heading's spelling in the file under a keystroke that asked for a line.
**Why** — a cell already answers the same question the same way, and nothing happening is what a heading that cannot hold a line looks like.

### 2026-12-07 · Shift+Enter is taken at its keydown, and is a line break in every block

**Decision** — a Shift+Enter keydown, outside a composition, is cancelled and handed to `modelInputLineBreak` with the live selection, so no `beforeinput` follows it; the 200 ms memory of a shifted Enter that let a cell tell WebKit's `insertParagraph` apart is gone. Shift+Enter is then a hard break in every engine and every block: in a paragraph, an item, a quote and a setext heading; in an empty item and an empty quoted paragraph, which it no longer leaves; nothing in a cell or an ATX heading.
**Rejected** — routing an `insertParagraph` that came within 200 ms of a Shift+Enter keydown to the line break, the first version of this change, which extended an old timing workaround and still let the empty-item and quote rules, which are Enter's, take the key first in WebKit; a heading-only case beside the cell's, which leaves Shift+Enter meaning Enter in WebKit everywhere else.
**Why** — WebKit raises `insertParagraph` for Shift+Enter in every block (measured under Playwright on 2026-12-07), so read from the `beforeinput` Shift+Enter in WebKit was Enter: a new paragraph, a new item, a new heading. The key says what was asked, and Tab, Ctrl+B and Backspace at a quote are already taken at theirs.

### 2026-12-07 · Shift+Enter in a fence is a newline in its body

**Decision** — Shift+Enter in a fence or an indented code block inserts a newline into the body, as Enter does there.
**Rejected** — doing nothing, which is what Chromium and Firefox did before (their `insertLineBreak` found no inline tree to break) and what WebKit would have done once Shift+Enter stopped being Enter in it.
**Why** — a fence's lines are its content, and a line break in it has one meaning.

### 2026-12-07 · Recorded bytes over two lines are kept on one, with a space for each line ending

**Decision** — where an image's alt text, or a link's or image's tail, holds a line ending, `modelOneLine` keeps the recorded bytes and puts one space for each line ending, and changes nothing else: a backslash before it and the spaces around it stay. An inline link's or image's title that held a line ending holds the space in the tree too; a reference's title is its definition's, written there unchanged, and is left alone. The text either side of a soft or hard break that becomes a space keeps its bytes, escapes and all.
**Rejected** — dropping the bytes and writing the leaf afresh from its content and token, this change's first two versions, which escaped the markup, escapes and entities an alt text held, wrote a label holding markup so that it no longer named its definition, and turned a full reference image into an inline one; a space taking a hard break's backslash and the spaces around the line ending with it, the third, which dropped a backslash that was literal in a title, made a label that named no definition name one, and took spaces a code span keeps; writing the text either side of a break afresh, the fourth, so the escape pass judges what the space joins, which also dropped every escape already written there, `foo\_bar` becoming `foo_bar` under Format → Heading, to answer one rare shape now in [break-made-space-joins-syntax.md](break-made-space-joins-syntax.md).
**Why** — the parser reads a line ending inside those bytes as one character of whitespace or as a literal line ending, so a space in its place is the same alt, label and reference, a title reads differently by that one character, and a code span the same, since it reads a line ending as a space; and the text around a break keeps its bytes because the alternative loses the user's escapes to fix a shape the rest of the family ([joined-literal-delimiters.md](joined-literal-delimiters.md)) shares.

### 2026-12-07 · `modelSetHeading` goes on making every heading one line

**Decision** — Format → Heading keeps flattening the paragraph it makes a heading, a setext one included.
**Rejected** — asking `modelIsAtxHeading` once the shape is settled and leaving a setext heading its lines, which a setext heading can hold.
**Why** — it is what the command did before this change, and a heading made from a paragraph is one line in either spelling; changing it is another question from this task's.

## Review · 2026-12-07

Read by a reviewer under [docs/reviewer.md](../docs/reviewer.md), on the first
version of the staged change. It found the one acceptance box holding, and
the new `model` and `model-input` cases failing against `70c8c60`, as the
record said. What it found, and what answers each:

### In WebKit, Shift+Enter changed everywhere, not only in a heading

**Found** — the 200 ms route sent every `insertParagraph` after a Shift+Enter
keydown to the line break. WebKit raises one for Shift+Enter in every block, so
in WebKit a paragraph, an item, a quote and a setext heading went from Enter's
outcome to a hard break, and a fence from a newline to nothing, while an empty
item and an empty quoted paragraph, whose rules are asked first, still left the
list or the quote. None of it was in the record. Answered by the decision that
takes Shift+Enter at its keydown, and the one for a fence.

**Done when**

- [x] WebKit, Shift+Enter in the middle of a paragraph, a list item, a quote, a setext heading → a hard break, recorded under the keydown decision, with a Safari step in the hand recipe
- [x] WebKit, Shift+Enter in a fenced code block → a newline in the body, in all three engines
- [x] WebKit, Shift+Enter in an empty list item and in an empty quoted paragraph → a break in the item or the quote, as in Chromium and Firefox
- [x] Chromium and Firefox, Shift+Enter in each context above → a hard break as before, and a newline in a fence where it did nothing
- [x] Shift+Enter in an ATX heading, in all three engines → nothing happens

**Not asked** — any change to what plain Enter does.

### An image's alt text, or a reference link's label, written over two lines still cuts the heading

**Found** — `modelOneLine` checked an image's tail but not its alt text, and a
link's tail was dropped for a rebuild that wrote its reference label with the
line break still in it; `modelSetHeading` shares the rule. Answered by the
change: an image's alt text loses its bytes for a fresh write with a space
for the newline, and a reference label takes a space for its newline, which
the label still matches by.

**Done when**

- [x] `# h`, a blank line, `![a` over `b](u) c`, Backspace at the paragraph's start → one line, reads back as one heading holding the image
- [x] the same with `![a` over `b]` and a definition `[a b]: u` → one line, reads back
- [x] the same with `[x][a` over `b]` and a definition `[a b]: u` → one line, reads back as a link to `u`
- [x] Format → Heading 1 on each of those three paragraphs → one line, reads back
- [x] each of them pasted with Paste markdown into `# h x` → one line, reads back
- [x] an image or link whose alt or label is on one line → written byte for byte as before

**Not asked** — rewriting an image or link that has no line break in it.

### The record contradicts itself about the other two task files

**Found** — the fuzz bullet said the two shapes were written into their task
files, then that those files were not edited. Answered by the change.

**Done when**

- [x] the fuzz bullet in the What was done section → says once that the shapes are recorded here, which matches the diff

**Not asked** — editing the two other task files.

### The widened fuzz entries have no reproduction, and one is not narrowed to its cause

**Found** — the two clauses added to existing entries named no edit kind or
none narrow enough, and had no pin, so the suite could not say when either
stopped being reached. Answered by the change: each is now an entry of its
own naming the same task, with its own pin, and the matcher is handed the
file as written.

**Done when**

- [x] each new clause → an entry with its own pin, and the suite's reproduction check passes for it
- [x] `mark-edge-punctuation`'s new entry → matches only after a drag, with a delimiter run against a backtick in the file as written
- [x] a plain word that reads back marked for any other reason → not matched by either new entry, since one asks for a drag and a run against a backtick, and the other for a join after which the text differs only in where a delimiter stands
- [x] each entry's original pin → still matched

**Not asked** — fixing either fault.

### docs/architecture/model.md does not describe the new behaviour

**Found** — it still said a shifted Enter keydown is remembered for a cell,
and nothing of a heading kept to one line. Answered by the change, under the
input layer's Structure section and its Tables section.

**Done when**

- [x] `docs/architecture/model.md` → states that an ATX heading is kept to one line where content lands in it, that Shift+Enter does nothing in one, and that Shift+Enter is taken at its keydown and is a line break in every block, an empty item and an empty quoted paragraph included

**Not asked** — rewording unrelated sections.

### Typed text that holds a newline throws on save (not this change's fault)

**Found** — an `insertText` whose text holds a newline leaves it in a text node,
and the save throws, in any block, as it did at `70c8c60`. Answered by a task
of its own.

**Done when**

- [x] the fault → has its own task file, [typed-newline-throws.md](typed-newline-throws.md), holding the reviewer's case as its acceptance box

**Not asked** — any change to it here.

## Review · 2026-12-07, the second reading

The revised change was read again by a fresh reviewer under
[docs/reviewer.md](../docs/reviewer.md) and a design reader. The reviewer
found every box above holding as worded and the run passing; the design
reader found the design sound. What they found, and what answers each:

### An image's alt text over two lines is rewritten wrongly when it holds markup, an escape or an entity

**Found** — the first answer to the alt-text item dropped the alt's bytes for a
fresh write, which escaped what they held: `![*a` over `b*](u)` was written
`![\*a b*](u)`, an entity lost its meaning, an escape doubled, a code span
became text, a shortcut reference whose label held markup no longer named its
definition, and a full reference image was written inline. A link's title
holding a line ending was written back with it, cutting the heading, which the
design reader found. Answered by the decision that keeps the bytes with a
space for each line ending.

**Done when**

- [x] `# h`, a blank line, `![*a` over `b*](u)`, Backspace at the paragraph's start → one line, reads back as one heading holding an image whose alt is what it was
- [x] the same with `![a &amp;` over `b](u)`, `![a\*` over `b](u)` and ``![a `x` over `y`](u)`` → one line, each reads back with its alt unchanged
- [x] `![*a` over `b*]` with the definition `[*a b*]: u`, joined → one line, reads back as an image linked to `u`
- [x] `![x][a` over `b]` with `[a b]: u`, joined → one line, written `![x][a b]`, reads back as an image linked to `u`
- [x] Format → Heading 1, and Paste markdown into `# h x`, on each of those paragraphs → one line, reads back
- [x] an image whose alt holds no line break, with or without markup → written byte for byte as before
- [x] `![a` over `b](u)` and `![a` over `b]` with `[a b]: u` → still one line, still read back
- [x] `[a](u "t` over `x")` joined onto `# h` → one line, reads back

**Not asked** — rewriting an image or link whose alt or label has no line break in it; how the image dialog writes alt text.

### The design reader's other points

**Found**, and answered as each says:

- **An IME's committing key** — WebKit raises `compositionend` before the keydown of the key that commits, which then says `isComposing` false with `keyCode` 229; taking a Shift+Enter there would add a break after the committed text. Answered by the change: a keydown with `keyCode` 229 is left to the engine, for Shift+Enter and for the Backspace taken at a quote beside it. Only a real IME in Safari shows it; it is in the hand recipe.
- **A deletion landing in a heading** — Shift+Enter over a selection that starts outside an ATX heading could delete whole blocks and land the caret in one, where the break is then refused after the deletion. Answered by the change: the selection is deleted, as asked, and the break is not made, without asking `modelInsertBreak` to refuse it.
- **An empty item or quoted line after Shift+Enter** — it reads back as written, but a break at the very start of a block is not kept by the file, in any block and in Chromium and Firefox before this change. Answered by its own task, [leading-hard-break-dropped.md](leading-hard-break-dropped.md).
- **The rule sits where content lands, not in `modelTouch`** — answered by the first decision, which rejected `modelTouch` because some paths call it before they write the content; the fuzz is what would show a landing site that forgets it, and [typed-newline-throws.md](typed-newline-throws.md) is the next to meet the question.
- **`modelSetHeading` flattens a setext heading too** — answered by a decision that keeps it.

**Done when**

- [x] a Shift+Enter or Backspace keydown with `keyCode` 229 and `isComposing` false → left to the engine, in the `model-input` suite
- [x] Shift+Enter over a selection from a paragraph into blocks whose deletion lands the caret in an ATX heading → the selection is deleted and no break is made
- [x] a break at the start of a block → has its own task file with its acceptance boxes

**Not asked** — moving the one-line rule into `modelTouch`.

## Review · 2026-12-07, the third reading

A fresh reviewer read the answers to the second reading. It found every box
there holding, and two faults:

### The second reading's section was pasted into the middle of a first-reading box

**Found** — an edit placed the second reading inside the box of "The record
contradicts itself…", which then read as a stray `What was done` heading over
the first reading's last three items. Answered by the change.

**Done when**

- [x] the first reading's "record contradicts itself" item → its box reads with its `→` and its Not asked, followed by the first reading's other three items in their place
- [x] the second reading → a section of its own after the first reading's last item and before the What was done section
- [x] the task file → holds exactly one heading that begins `## What was done`

**Not asked** — rewording either reading's items.

### `modelOneLineBytes` removed a backslash that was not a hard break, and collapsed spaces the parser keeps

**Found** — the third version took a backslash before a line ending, and the
spaces around it, along with the line ending. Answered by the change: only the
line ending becomes a space. Checking it found one more case: `![a\` over `b] c`
is text holding a hard break, and a space in the break's place joined the two
text leaves into a reference. That was first answered by writing those leaves
afresh, which the fourth reading found too costly; it is now its own task.

**Done when**

- [x] `![a\` over `b](u) c` joined → one line, `![a\ b](u) c`, and the write check reports nothing
- [x] `![a\` over `b] c` with `[a b]: u`, joined → its own task, [break-made-space-joins-syntax.md](break-made-space-joins-syntax.md), holding the case as its acceptance box
- [x] `[a](u "t\` over `x")` joined → one line, and the title keeps its backslash
- [x] ``![a `x  `` over ``  y`](u)`` joined → one line, the code span's spaces kept, `` `x     y` ``
- [x] `[a](u "t  ` over `  x")` joined → one line, the title differing by the space for its line ending
- [x] the cases already in the suite → pass unchanged
- [x] the decision's Why, model.md and the What was done Checks bullet → say what the code does, and the Checks bullet names the `write-fuzz` landing check

**Not asked** — how an alt or tail with no line ending is written; the code-span and equation branches.

## Review · 2026-12-07, the fourth reading

A fresh reviewer read the answers to the third reading. It found the third
reading's boxes holding, every caller of `modelOneLine` unsharing first, and
entities kept, and two faults:

### Clearing the bytes of the text either side of a break also dropped escapes already written

**Found** — writing those leaves afresh let the escape pass take back every
escape the one line did not need: `foo\_bar` over `baz`, made Heading 1, was
written `# foo_bar baz`, where it had been `# foo\_bar baz`; the same for
`\*`, `1\.`, `\-` and `\#`, under a join and a paste too. Answered by the
change: the leaves keep their bytes, and the one shape that needed them
written afresh has its own task.

**Done when**

- [x] `foo\_bar` over `baz`, Format → Heading 1 → `# foo\_bar baz`, and the write check reports nothing
- [x] the same paragraph joined onto `# h` → the `\_` kept
- [x] `a \*`, `1\.`, `\#` beside a break, made a heading or joined → each escape kept
- [x] `![a\` over `b] c` with `[a b]: u`, joined → recorded in [break-made-space-joins-syntax.md](break-made-space-joins-syntax.md)
- [x] entities beside a break → kept byte for byte
- [x] the decision, model.md and the What was done section → say that the text beside a break keeps its bytes

**Not asked** — how text not next to a break is written.

### A link's title over two lines kept its line ending in the tree while the file got a space

**Found** — the tail was put on one line, but the token's `title` was not.
Answered by the change: a title holding a line ending is set with the space
too.

**Done when**

- [x] `[a](u "t` over `x") c` joined onto `# h` → the title in the tree is the title the written file reads back as
- [x] a title with no line ending → its token unchanged, since nothing touches a token whose title holds none

**Not asked** — how a title is written to the file.

## Review · 2026-12-07, the fifth reading

A fresh reviewer read the answers to the fourth reading. It found every box
there holding, including for an image's title, and the title clone safe
against an undo state, and one fault:

### A title that comes from a reference definition was changed in the tree, but not in the file

**Found** — the title rule ran on every token whose title held a line ending,
so a reference link's or image's title, which is its definition's and written
there unchanged, became `t x` in the tree while the file kept `t⏎x`, even with
no break in the joined paragraph. Answered by the change: only an inline link's
or image's title, which is in the heading's own bytes, takes the space.

**Done when**

- [x] `[a][b] c` with `[b]: u "t` over `x"`, joined onto `# h` → the tree's title is `t⏎x`, the one the file reads back as
- [x] the same with `![a][b]`, `[b]` and `[b][]`, joined and made Heading 1 → the same
- [x] `[a](u "t` over `x") c`, joined → title `t x` in the tree and in the file, as before
- [x] a title with no line ending → its token unchanged
- [x] the decision, model.md and the What was done section → say that only a title in the heading's own bytes takes the space

**Not asked** — how a definition's title is written, or comparing titles in the write check.

This answer, a guard of two lines in `modelOneLine` and its checks, was not
given a sixth reading; the `model` suite covers each box above.

## What was done

2026-12-07, the one stage. **Done and tested**: `npm test`, and the whole
Playwright run in Chromium, Firefox and WebKit.

- `modelOneLine` is `modelSetHeading`'s rule taken out, and widened after
  review to an image's alt text, a reference label and a title written over
  two lines, whose bytes are kept with a space for each line ending and
  nothing else changed (`modelOneLineBytes`), and an inline link's or
  image's title so changed is changed in the tree too, a reference's title
  being its definition's and left alone; the text either side of a break made a space keeps
  its bytes;
  `modelHeadingOneLine` applies it to an ATX heading after `modelMergeBlocks`
  and after a single block lands inline in `modelInsertBlocks`;
  `modelIsAtxHeading` says which headings, and `modelInsertBreak` refuses one.
- **Shift+Enter is taken at its keydown** and handed to
  `modelInputLineBreak`, which refuses an ATX heading before deleting a
  selection, asking only the block the break would land in, and after a
  deletion that lands in one, and puts a newline in a fence's body. A keydown
  an IME took, `keyCode` 229, is left to the engine. Playwright's first run of the new heading spec found
  WebKit making a new paragraph there; the first answer, a 200 ms timing
  route, was replaced after the design reader and the reviewer both read it,
  and `modelEnterShifted` is gone with it.
- **Checks.** The `model` suite: soft, two-space and backslash breaks, a code
  span over two lines, a closing run, a heading in a quote, a pasted block
  with a break and several pasted blocks, all written on one line and read
  back whole, with the caret at the join; an image's alt text, a shortcut
  reference image, a full reference link and image, an alt holding emphasis,
  an entity, an escape, a code span or a two-space hard break, and a title,
  each over two lines, joined, made a heading and pasted; an alt or a title
  whose line ends in a backslash, a code span in an alt and a title with
  spaces around the line ending, keeping them; escapes and entities beside a
  break kept, made a heading and joined; a title the same in the tree as in
  the file, an inline one and a reference's from its definition alike; a label holding markup still
  naming its definition, and a full reference image staying one; the same on
  one line kept byte for byte;
  Shift+Enter refused in an ATX heading and made in a setext one; a setext
  heading and a paragraph keeping their lines. The new multi-line cases fail
  against the change's first version, and the heading cases against
  `70c8c60`'s `model.js`. The `model-input` suite: Shift+Enter at the keydown
  in a cell, an ATX heading, a paragraph and an empty item, and left to the
  engine in a composition and for a key an IME took. In the `write-fuzz`
  suite, through the real input layer: Shift+Enter over two paragraphs after
  a heading deletes them and makes no break. In `block-kinds.spec.mjs`, in three engines:
  Backspace joining a two-line paragraph onto a heading; Shift+Enter in a
  heading, a paragraph, an item, a quote, a fence, an empty item and an
  empty quoted paragraph.
- **The fuzz.** This file's known entry is off. With headings no longer cut,
  its runs went further and met three more shapes. One is new, a quote that
  opens a list item losing the item once its first paragraph is empty, with
  its own task, [quote-opening-item-emptied.md](quote-opening-item-emptied.md),
  and entry. Two are existing faults met from the other side, recorded here
  and not in their own task files, each with a known entry of its own naming
  that task and a reproduction of its own:
  [mark-edge-punctuation.md](mark-edge-punctuation.md)'s, text dropped
  between the halves of a code span inside a mark, written
  `` **a `b`**y**`c` d** ``, where neither `**` can act beside a backtick and
  the dropped `y` reads back bold; and
  [joined-literal-delimiters.md](joined-literal-delimiters.md)'s, a mark's
  closing `*` that a join leaves before a digit, `*a b.*6`, which then pairs
  with a `*` that was text in the joined block, `x*c`, and leaves the mark's
  opening `*` as text.
- **The design reader** read the first version and found the design sound.
  Its points, each answered: the timing route extends an old workaround, and
  the empty-item and quote rules took the key first (the keydown decision);
  Shift+Enter in a fence would do nothing (the fence decision); the
  `to`-block check was too broad (only the block the break lands in is
  asked); typed text holding a newline cuts a heading (its own task, as
  above); a notice on a refused Shift+Enter is optional (rejected, in the
  heading decision).
- **Seen and left**: a join inside a quote leaves a quoted blank line after
  the quote, `> # hone two` then `>`, as it did before for paragraphs; it
  reads back the same.

**What no suite reaches**, for Erez: Safari as shipped. In Safari, open a file
holding `# Title`, a blank line, a paragraph over two lines, a blank line,
`- item`, and a fence holding `code`. **Put the caret at the start of the
paragraph and press Backspace.** *The heading holds the whole paragraph on one
line.* **Press Shift+Enter in the heading.** *Nothing happens.* **Press
Shift+Enter after `item` and type `x`.** *`x` is on a second line of the same
item, with no new bullet.* **Press Shift+Enter after `code` and type `y`.**
*`y` is a new line inside the code block.* **With a Japanese or Chinese input
source, type a word in the paragraph and commit the candidate with Shift+Enter,
if the input source accepts it, or with Enter.** *The word is committed and no
line break follows it.* **Save As a scratch file and diff
it.** *The heading is one line, `# Title` followed by the paragraph's words
with spaces where its line ended; the item reads `- item` then `  x` with two
spaces ending its first line; the fence holds `code` and `y`.*

Reviewed by: five readers under docs/reviewer.md, each a general-purpose subagent that had not seen the work, one per reading above, and a design reader (a general-purpose subagent given the staged diff and the Context) twice
