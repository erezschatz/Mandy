# A quote under a nested item cannot be saved once edited, and moves wrong

## Context

Found on 2026-12-08 while planning
[join-empties-line-opener.md](join-empties-line-opener.md), whose quote
shapes need a quote to move with the item holding it. Erez chose on
2026-12-08 to fix this first, as its own task, and come back to that one on
top of it.

Two faults, one under the other.

**A quote four or more columns in is read without its chain.** The parser
records each line's quote chain with CommonMark's own `>` rule, up to three
spaces of indent, counted from the line's start. A quote under a nested
item — `- a`, `  - b`, blank, `    > - x` — has its `>` at column 4, behind
the item's indent, so no chain is recorded: the whole `    > - ` is taken as
the paragraph's affix and the item inside the quote records no marker.
Typing one character in `x` then makes the document impossible to save —
the write throws "edited block inside an item with no recorded marker" —
and the same goes for a heading in such a quote and for a numbered list in
one. A quoted paragraph of more than one line loses its second line's
chain.

**A move does not carry a quote's chain with it.** `modelShiftUnder`, which
Tab, Shift+Tab and a join's carry all use to move a subtree to another
column, shifts every item marker and continuation indent under the block it
moves, and re-affixes the leaves. It does not know quotes: the indent in
front of a `>` is in each line's recorded chain, which it leaves alone, and
the markers of items inside the quote are counted from the quote's own
column, which it shifts anyway. Tab on `- a`, `- b`, blank, `  > x` writes
the quote where it was, and Shift+Tab on an item holding a quoted list
writes a file that cannot be saved. A fence inside a quoted list item has
its lines shifted in front of the `>` rather than behind it.

### The plan (2026-12-08)

Two stages, landing as one commit.

**Stage one, reading.** `modelQuotePrefix` takes, for each level of the
chain, the column the quote may stand at: three, plus the content column
of the item the quote sits in, counted inside the level before.
`modelTileRange` passes it down — the item's content column as it recurses
into an item, a fresh zero as it recurses into a quote — and
`modelItemQuoteOpening` checks a chain with the same bounds. Nothing else
changes: what the chain claims is the item's indent and the `>`, which is
what a quote under an item at column 2 already records, and the remainder
is still checked against what markdown-it called content. A lazy line
whose text starts with `>` past the bound stays text.

**Stage two, moving.** `modelShiftUnder` learns the quote: for every block
under a quote inside the moved subtree, it shifts the indent in front of
that quote's `>` in each recorded chain line and in each source line, and
it leaves the markers and indents of items inside that quote alone. For a
source leaf not under such a quote but inside an outer one, the shift goes
behind the outer chain rather than in front of it.

What it entails: a `model` check that typing in each shape — a quoted
list item under a nested item, a numbered one, a heading, a nested quote,
a quoted paragraph of two lines, and a quote under a numbered nested item —
writes and reads back as drawn; that a file holding each is written back
byte for byte untouched; that Tab, Shift+Tab, and a join carrying a quote
holding a paragraph, a list and a fence write and read back as drawn (all
but tightness, which [list-tightness-after-edit.md](list-tightness-after-edit.md)
owns); and Tab and Shift+Tab on an item holding a fence inside a quote.

- [x] `- a`, `  - b`, blank, `    > - x`, `    >   - y`, a character typed in `x` → written and read back as drawn
- [x] Shift+Tab on `b` in the same file → written and read back as drawn
- [x] Tab on `b` in `- a`, `- b`, blank, `  > x`, `  > z` → the quote written under `b` at its new depth, reading back as drawn
- [x] Tab on `b` in `> - a`, `> - b`, `>`, `>   ` + a fence → the fence written behind the `>`, reading back as drawn
- [x] the `model` suite's untouched-file checks → unchanged

## Decisions

### 2026-12-08 · Fix moving a quote before the joins that need it

**Decision** — Moving an item that holds a quote, and reading a quote
under a nested item, are fixed as their own task and commit, and
join-empties-line-opener.md is built on top of them.
**Rejected** — Folding the fix into join-empties-line-opener.md as its
first stage, one commit for both; and building that task without its
quote shapes, leaving this for later.
**Why** — Erez chose it on 2026-12-08. The fault reaches Tab and
Shift+Tab as well as joins, and since `0af712c` a join can write a
document that cannot be saved, so it stands apart from the join work and
should not wait on it.

### 2026-12-08 · A quote's `>` is read at any indent on a line inside the quote

**Decision** — Each level of a quote chain is recognised with any indent
in front of its `>`, on every line markdown-it placed inside the quote.
**Rejected** — CommonMark's three spaces from the line's start, which is
what left a quote under a nested item unread; and three spaces past the
content column of the item the quote sits in, the bound first built,
which is CommonMark's rule but not markdown-it's: markdown-it continues
an open quote on any line whose first non-blank is a `>`, however far in,
so `    > - x`, `        >   - y` still recorded no chain on its second
line and typing in `y` still threw. A design reader found it.
**Why** — The chain is asked only of lines the parser already put inside
the quote, and the parser that drew the screen is markdown-it, so its
rule is the one the chain must agree with; there a line whose text starts
with `>` is no lazy line but the quote's own. It is also the rule
`modelShiftAtLevel` reads a chain by, so the two agree.

### 2026-12-08 · A move holding a tab-indented code block in a quote does nothing

**Decision** — Tab, Shift+Tab, a join, a list switch and taking an item
out of its list do nothing when what they would move holds a code block
inside a quote whose lines have a tab in their indent, quote chain
included (`modelMoveCodeTabbed`). Renumbering a list's first item, which
moves what it holds when the number's width changes, keeps the old width
instead: a narrower number is padded to it, and a wider one is not
written, the item keeping its old number and a list it heads starting at
that number (`modelRenumberItem`, `modelRenumberHead`).
**Rejected** — Moving such code by measuring its container's column and
carrying the rest as its text, which was built and which six readings in
turn found new shapes of — a tab after the `>`, a second `>`, code text
starting with `>` — where the parser places that column differently and
the code's text changed; and landing the moves as they stood, accepting
that a move could change such code.
**Why** — Erez chose it on 2026-12-08, asked in terms of what the key
does: such code is rare, and a key that does nothing there cannot change
what the code says, where every other answer so far could.
[code-tab-shifted-by-move.md](code-tab-shifted-by-move.md) holds moving it
properly.

### 2026-12-08 · A renumber that would pad five spaces writes leading zeros

**Decision** — Where a narrower number padded to the old width would put
five spaces after its delimiter, which reads the item's text as code, the
pad is spaces up to four and leading zeros for the rest — `09.    b` for
`10.    b` renumbered to 9 — so the width, and the tab-indented quoted
code under it, stay where they were. A marker written alone on its line
keeps no pad, so there it is zeros only (`09.` for `10.`). Where the zeros
would take the number past the nine digits a marker may have, the number
is not written, as with a wider one; so is a number whose pad holds a
tab, unless the item is one line of text, since the tab reaches its
column by tab stop and what is under it cannot be moved to match by
counting characters.
**Rejected** — Keeping the old number and starting the list at it, which
the eighth round's answer did: a list on the line under a paragraph may
start only at 1, so a kept `10.` there reads as the paragraph's text (the
ninth round). Moving the code is not on offer, by the decision above.
**Why** — Every parser reads `09` as 9 and `01` as the 1 a list under a
paragraph needs; the zeros are the only spelling that keeps both the
width and the number. It is reached only by a list holding tab-indented
code in a quote with a pad of four spaces or more, and moving such code
properly is [code-tab-shifted-by-move.md](code-tab-shifted-by-move.md).

## What was done

2026-12-08 — both stages, *done and tested*. Reading: `modelQuotePrefix`
in `front/model.js` takes a `>` at any indent, one level after another,
for the lines markdown-it placed inside the quotes. Moving:
`modelShiftUnder` shifts the indent in front of a quote's `>` in every
recorded chain line and source line under a quote inside the moved block
(`modelShiftAtLevel`, which leaves blank and lazy lines alone; rebuilds
the indent in front of a quote's `>`, when it holds a tab, to the column
it moves to, the tabs that still fit and then spaces, counting stops from
the line's start behind an outer quote's `>` as outside one), leaves the markers of items inside that quote
alone, shifts a code block under a quote the moved block is already
inside behind its `>`, and clears a moved table's recorded line prefixes
so it is written from where it now stands. `modelMoveItem`, which did its
own shifting, now goes through it, and so already did the list switch,
renumbering a list's head and taking an item out of its list, which all
move a quote correctly now too. A move that would carry a code block in a quote whose lines hold a tab in
their indent does nothing (`modelMoveCodeTabbed`, checked by Tab,
Shift+Tab, `modelJoinCarry`, the list switch and taking an item out of its
list). The `model` check that pinned a list
pasted beside a quote four columns in landing outside it now has it land
inside, as in a quote two columns in.

The plan was wrong once. It bounded the indent in front of a `>` by the
item the quote sits in, which is CommonMark's rule; markdown-it, which
draws the screen, has none on a line inside an open quote, and the design
reader found a shape that still threw. The decision above records it.

The `model` suite types a character in ten shapes — a quoted list item, a
numbered one, a heading, a quote in the quote, a two-line paragraph,
under a numbered item, under an item its line opens, on a quote line
further in than the quote's first, under an item and at the top level,
and a quoted list inside a nested quote — each written as given, reading
back as drawn, and written back byte for byte untouched; twenty-eight
moves — Tab and Shift+Tab on an item holding a quote, a quoted list, a
quote in a quote, a quoted fence, a quote or a quoted list indented with a
tab, or with a tab and spaces, a table and a quoted table, and on a
numbered item holding a tab-indented quote; Tab and Shift+Tab on an item
holding a fence inside a quote; a join carrying a quoted list, a quote to
the top level, a quoted fence, and a tab-indented quote under an item and
to the top level; inside an outer quote, Shift+Tab on an item, and on a
numbered one, holding a tab-indented quote or quoted list, and a join
carrying one; a list holding a quote, and one in a quote
holding a fence, switched to numbers; and an item holding a quote taken
out of its list — each written as given and reading back as drawn but for
tightness, which [list-tightness-after-edit.md](list-tightness-after-edit.md)
owns; and four Tab-then-Shift+Tab round trips on an item holding a
tab-indented quote, outside a quote and in one, a fence in it included,
each written back byte for byte. Run against the code before the change,
all but five fail, most by throwing on the write; typing in a quote in
the quote, Tab on an item holding a quoted fence, a join carrying a quoted
fence, and the round trips of a tab-indented quote outside any quote and
of a quoted fence already held, and are there to keep them. And twelve
moves that would carry a code block in a quote with a tab in its indent —
Tab, Shift+Tab, a join, a list switch and taking an item out of its list,
over code with a tab in it, starting with a tab and `>`, behind `>` and a
tab, behind two `>`, and in a quote indented with a tab — each leaving the
file as it was, by the decision above, and one with no tab, still moved.
Four renumbered heads, from Enter and Backspace on an empty first item and
from taking the first item out, the three holding such a block written
with the number padded to the old width and the code where it was, and one
with no tab moving its fence with the number; the three fail on the code
before the renumber guard. Eight more after the eighth round: a number
that would widen, kept and the list starting at it, and a pad that would
reach five spaces, `1.` after `100.` and `10000.` included, written in
leading zeros by the decision above, each reading back as drawn; two
with no tab, still renumbered. After the ninth, the first item of a list
under a paragraph line removed, writing `01.`, and Shift+Tab whose
follower heads a new sublist the same way, reading back as drawn but for
tightness; the six checks with a five-space pad fail on the code before
the ninth round's answer. After the tenth, a marker alone on its line,
`a` taken out and Enter on an empty first item, written `09.`; the same
with no tab, narrowed; and a join renumbering a carried item over a
tabbed quoted fence with eight, nine and two digits, written in at most
nine digits and as few zeros as the width needs, reading back as drawn
but for tightness; the five holding a tabbed fence fail on the code
before the tenth round's answer, and so do the two `100.` and `10000.`
checks, which now write `01.    b` rather than more zeros. After the
eleventh, a number whose pad holds a tab, over a tabbed fence, a fence
with no tab, and a paragraph outside any quote, kept and the list
starting at it, reading back as drawn; all three fail on the code before
that round's answer, the last there before this change too. After the
twelfth, a tab-padded number opening a quote of two lines, a sublist, a
fence and indented code, each kept and reading back as drawn; all four
fail on the code before that round's answer, the first new with this
change and the rest there before it. After the thirteenth, a tab-padded
number on a code span and on a link written over two lines, kept and
reading back, both failing on the code before that round's answer and
before this change; and one on a link on one line, still renumbered.
After the fourteenth, a tab-padded number on a link whose title continues
on the next line, its address changed, kept and reading back; it fails on
the code before that round's answer and before this change.
A move outside any quote still changes a code line whose indent holds a
tab, before the change as after: that goes through `modelShiftSource`,
which paste shares; it and moving such code inside a quote are
[code-tab-shifted-by-move.md](code-tab-shifted-by-move.md). Shift+Tab on `- a`, `  - b`, blank, `\t> x`,
which read back before, now writes the quote at the item's content
column, `  > x`, rather than leaving the tab four columns in. A nested list indented with a tab, `\t- x`, Tab on its item, still
writes a whole tab and reads back as code, before this change as after:
outside a quote the marker shift is the one every list move uses, and
behind a `>` whole tabs are what read, so changing it is a change to every
tab-indented list, not to this. `npm test` passes, and so does the full
Playwright run in Chromium, Firefox and WebKit.

Reviewed by: fifteen read-only subagents given docs/reviewer.md, 2026-12-08,
each after the first reading the answers to the rounds before it; and a
design reader, given the diff and the Context

## Review · 2026-12-08

### Tab turns a quote indented with a tab into a code block

**Found** — `modelShiftAtLevel` handed the indent in front of a quote's
`>` to `modelShiftIndent`, which adds a whole tab for a two-column move,
so Tab on `b` in `- a`, `- b`, blank, `\t> x` wrote `\t\t> x`, a code
block holding `> x`.

**Done when**

- [x] `- a`, `- b`, blank, `\t> x`, Tab on `b` → written with the quote inside `b`, reading back as drawn
- [x] the same with `\t> - x` → reading back as drawn
- [x] `- a`, `- b`, blank, `\t- x`, Tab on `b` → the record says why it is left
- [x] `- a`, `  - b`, blank, `\t> x`, Shift+Tab on `b` → still reading back as drawn
- [x] space-indented quotes in every move → unchanged

**Not asked** — Rewriting tabs as spaces anywhere the move does not touch.

### The change reaches three more commands, and neither the record nor a check names them

**Found** — `modelShiftUnder` is also what the list switch, renumbering
and taking an item out of its list move through, and the record named
only Tab, Shift+Tab and a join.

**Done when**

- [x] the task's `## What was done` read → it names the list switch, taking an item out of its list, and renumbering as moved by the same change
- [x] a `model` check switches `- b`, blank, `  > x`, `  > - y` to numbers → written `1. b`, blank, `   > x`, `   > - y`, reading back as drawn
- [x] a `model` check takes `b` out of its list in `- b`, blank, `  > x`, `  > - y` → written `b`, blank, `> x`, `> - y`, reading back as drawn
- [x] the same inside an outer quote (`> - b`, `>`, `>   ` + a fence, switched) → the fence behind the `>`, reading back as drawn

**Not asked** — A new decision entry.

### Extra blank lines inside an outer quote, not this change's

**Found** — An item inside a quote joined into a paragraph above it, or
taken out of its list, writes a doubled blank `>` line, before the change
as after.

**Done when**

- [x] the fault read → recorded as its own task, [quote-lift-doubles-blank-line.md](quote-lift-doubles-blank-line.md), with its cases as boxes

**Not asked** — Anything in this task's commit.

## Review · 2026-12-08, design reading

### The bound is CommonMark's, and markdown-it continues a quote at any indent

**Found** — `- a`, `  - b`, blank, `    > - x`, `        >   - y` recorded
no chain on its last line, and typing in `y` threw.

**Done when**

- [x] that file, a character typed in `y` → written and read back as drawn
- [x] `> - x`, `    >   - y`, the same → written and read back as drawn
- [x] the decision read → gives markdown-it's rule and the bound it replaced as rejected

**Not asked** — Anything about lines outside a quote.

### Tables have the same move fault

**Found** — A table's recorded line prefixes were not moved, so Tab on an
item holding a table, quoted or not, wrote it where it was.

**Done when**

- [x] Tab and Shift+Tab on an item holding a table, and Tab on one holding a quoted table → written at the new depth, reading back as drawn

**Not asked** — Any change to how an untouched table is written.

### Comments the change made untrue

**Found** — `modelItemAffix`'s comment gave ` {0,3}>`, and
`modelAdoptBlocks`' named a quote four columns in as unrecorded; and
`modelShiftAtLevel` leaves blank lines alone where `modelShiftSource`
does not, unsaid.

**Done when**

- [x] those comments read → each says what the code does

**Not asked** — Any behaviour change.

## Review · 2026-12-08, second round

### Shift+Tab and a join leave a tab-indented quote where it was, and it reads back as code

**Found** — `modelShiftAtLevel` moved a tab-indented quote in by spaces
behind the tab, but a move out went to `modelShiftIndent`, which takes
only from the front and stops at a tab wider than what is left, so Tab
then Shift+Tab on `b` in `- a`, `- b`, blank, `\t> x` wrote `\t  > x`
under `b` at column 0, a code block; a join carrying it did the same.

**Done when**

- [x] `- a`, `- b`, blank, `\t> x`, Tab then Shift+Tab on `b` → written back as `- a`, `- b`, blank, `\t> x`
- [x] `- a`, `  - b`, blank, `\t  > x` (and `\t  > - x`), Shift+Tab on `b` → reading back as drawn
- [x] `- a`, `  - b`, blank, `\t  > x`, `b` joined onto `a` → the quote inside `ab`, reading back as drawn
- [x] `p`, blank, `- b`, blank, `\t> x`, `b` joined onto `p` → the quote at the top level, reading back as drawn
- [x] `1. a`, `   1. b`, blank, `\t   > x`, Shift+Tab on `b` → reading back as drawn
- [x] `- a`, `  - b`, blank, `\t> x`, Shift+Tab, and every space-indented quote in every move → reading back as drawn, the first now written `  > x` at the item's content column, and the record says so

**Not asked** — Changing how a tab-indented list marker (`\t- x`) moves.
Rewriting tabs the move does not touch.

### `MODEL_QUOTE_MARKER`'s comment still says three spaces

**Found** — The comment on the changed pattern itself was missed, and
`modelShiftAtLevel` carried its own copy of the pattern.

**Done when**

- [x] the comment above `MODEL_QUOTE_MARKER` read → it says any indent in front of the `>`, on lines the parser placed inside the quote
- [x] `modelShiftAtLevel` read → it matches a level with `MODEL_QUOTE_MARKER`

**Not asked** — Any behaviour change.

## Review · 2026-12-08, third round

### Inside an outer quote, a tab-indented quote still cannot move out, and reads back as code

**Found** — `modelShiftAtLevel` rebuilt a tab-indented indent only
outside any quote; behind an outer `>` it went to `modelShiftIndent`,
which cannot take two columns from a tab, though markdown-it counts the
stops from the line's start there too. `> - a`, `> - b`, `>`, a fence on
`> \t> ` lines, Tab then Shift+Tab, came back on `> \t\t> ` lines and
read as code, where the code before the change wrote it back byte for
byte.

**Done when**

- [x] `> - a`, `> - b`, `>`, `> \t> x`, Tab then Shift+Tab on `b` → written back as `> - a`, `> - b`, `>`, `> \t> x`
- [x] `> - a`, `>   - b`, `>`, `> \t\t> x` (and `> \t\t> - x`), Shift+Tab on `b` → reading back as drawn, the quote inside `b`
- [x] the same file, `b` joined onto `a` → the quote inside `ab`, reading back as drawn
- [x] `> 1. a`, `>    1. b`, `>`, `> \t\t > x`, Shift+Tab on `b` → reading back as drawn
- [x] `> - a`, `> - b`, `>`, `>  \t> x`, Tab then Shift+Tab on `b` → reading back as drawn, written back byte for byte
- [x] `> - a`, `> - b`, `>`, a fence on `> \t> ` lines, Tab then Shift+Tab on `b` → written back byte for byte, a fence
- [x] every second-round case outside a quote, and every space-indented quote inside or outside a quote in every move → unchanged, the `model` suite passing
- [x] the CHANGELOG entry and `## What was done` read → each claim about tab-indented quotes matches what the code does inside an outer quote, and each check it counts exists

**Not asked** — Changing how a tab-indented list marker (`\t- x`) moves.
Rewriting tabs the move does not touch. The doubled blank `>` line on a
join inside a quote, which quote-lift-doubles-blank-line.md owns.

## Review · 2026-12-08, fourth round

### Behind an outer quote, a move rewrites a code line whose indent holds a tab, changing the code

**Found** — The third round's rebuild ran on every line behind an outer
`>` whose indent held a tab, code lines included, where the indent past
the block's own is the code's text: Shift+Tab on `b` in `> - a`, `>   - b`,
`>     ` and a fence holding `>     \tx` wrote the code as `  x`, where the
code before the change kept `\tx`.

**Done when**

- [x] `> - a`, `>   - b`, `>     ` + a fence, `>     \tx`, Shift+Tab on `b` → the fence reads back with text `"\tx"`, reading back as drawn but for tightness
- [x] the same file, `b` joined onto `a` → the fence text `"\tx"`, reading back as drawn but for tightness
- [x] `> - a`, `> - b`, `>   ` + a fence, `>   \tx`, Tab on `b` → the fence inside `b`, text `"\tx"`, reading back as drawn but for tightness
- [x] `> - a`, `>   - b`, `>`, `>         \tcode`, Shift+Tab on `b` → an indented code block with text `"\tcode"`
- [x] the third-round cases → unchanged, the `model` suite passing
- [x] every space-indented quote and fence in every move → unchanged
- [x] `- a`, `- b`, `  ` + a fence, `  \tx`, Tab on `b` → recorded as its own task, [code-tab-shifted-by-move.md](code-tab-shifted-by-move.md), since the fix there reaches paste
- [x] `## What was done`, the CHANGELOG entry and model.md read → each says which lines the tab rebuild applies to

**Not asked** — Changing how a tab-indented list marker (`\t- x`) moves.
Rewriting tabs the move does not touch. The doubled blank `>` line, which
quote-lift-doubles-blank-line.md owns. List tightness, which
list-tightness-after-edit.md owns.

## Review · 2026-12-08, fifth round

### A code line whose text starts with `>` gets the quote's indent rebuild

**Found** — `modelShiftAtLevel` took any line whose tab-holding indent was
followed by a `>` for a quote line, so a fence line `>     \t> x` behind
an outer quote, Shift+Tab, had its tab rebuilt and its code became
`  > x`, where the code before the change kept `\t> x`.

**Done when**

- [x] `> - a`, `>   - b`, `>     ` + a fence, `>     \t> x`, Shift+Tab, and the same joined, and `> - a`, `> - b`, `>   ` + a fence, `>   \t> x`, Tab, and `> - a`, `>   - b`, `>`, `>         \t> code`, Shift+Tab → the code text `"\t> x"` (`"\t> code"`), reading back as drawn but for tightness
- [x] every fourth-round and third-round case, and every tab-indented quote inside and outside an outer quote in every move → unchanged, the `model` suite passing
- [x] every space-indented quote and fence in every move → unchanged

**Not asked** — Changing how a tab-indented list marker (`\t- x`) moves.
Changing moves outside any quote, which code-tab-shifted-by-move.md owns.

### A code line whose indent starts with a tab, or is not tab-stop aligned, still changes on a move behind an outer quote

**Found** — A code line that was not a quote line went to
`modelShiftIndent` moving out, which cannot take two columns from a
leading tab, and took spaces in front moving in, which moves every tab and
so its width: `> - a`, `>   - b`, `>     ` + a fence, `> \t  \tx`,
Shift+Tab, changed the code `\tx` to `  \tx`, where the code before the
change kept it.

**Done when**

- [x] `> \t  \tx` under `b`, Shift+Tab and joined; the same under `>     y`; and `> \t\tx` under `> - b`, Tab → the fence text unchanged (`"\tx"`, `"y\n\tx\n"`), reading back as drawn but for tightness
- [x] the fourth round's `>     \tx` / `>   \tx` cases and the third round's cases → unchanged
- [x] `## What was done`, the CHANGELOG entry, model.md and the comment in `modelShiftAtLevel` read → each says that only the container's part of a code line moves and the code's text is carried as it is

**Not asked** — Rewriting tabs that the move does not touch. Fixing moves
outside any quote (code-tab-shifted-by-move.md). The doubled blank `>` line
(quote-lift-doubles-blank-line.md). List tightness
(list-tightness-after-edit.md).

## Review · 2026-12-08, sixth round

### A code line behind a `>` followed by a tab loses its tab on a move

**Found** — The column the fifth round's code-line rebuild counted from
was past where the parser starts a quote's content after `>` and a tab,
so `> - a`, `>   - b`, `>`, a fence, `>\t  \tx`, Shift+Tab, changed the code
`\tx` to `  x`.

**Done when**

- [x] each of the four shapes the reader gave, moved as stated → the file left as it was, since the move does nothing by the decision above, and the fence text with it
- [x] the same shapes with `> ` in place of `>\t` → left as they were too, for the same reason, their indents holding a tab
- [x] `>\t` lines holding a tab-indented quote or indented code → nothing in them moved, reading back as before

**Not asked** — Rewriting the `>\t` chain itself. Moves outside any quote
(code-tab-shifted-by-move.md).

### Behind two `>`, the column count disagrees with markdown-it

**Found** — `> > - a`, `> >   - b`, `> >`, a fence, `> > \t  \tx`, Shift+Tab,
changed the code `\tx` to `  \tx`.

**Done when**

- [x] that shape, Shift+Tab and joined → the file left as it was, the fence text `"\tx"`
- [x] `> > - a`, `> > - b`, `> >`, a fence, `> > \t\tx`, Tab → the file left as it was
- [x] the one-quote cases and every case in the fifth round → left as they were, a `model` check each for the moves of the fifth round

**Not asked** — Changing how markdown-it counts tabs. Moves outside a quote.

### A tab-padded marker's fence is left behind on Tab, not this change's

**Found** — `> - a`, `> -\tb`, `>`, `> \t` + a fence, `> \t\tx`, Tab, read
the fence back outside `b`; outside a quote `- a`, `-\tb`, blank, `\t` + a
fence, `\t\tx`, Tab, read it as indented code; before the change as after.

**Done when**

- [x] the quoted shapes → left as they were, the move doing nothing by the decision above
- [x] the shape outside a quote → recorded in [code-tab-shifted-by-move.md](code-tab-shifted-by-move.md) with its case as a box

**Not asked** — Changing how a tab-indented list marker (`\t- x`) moves.

## Review · 2026-12-08, seventh round

### Renumbering a list's new head moves tab-indented quoted code past the guard

**Found** — `modelRenumberItem` shifts what an item holds when its number
changes width, through `modelShiftUnder` and not past
`modelMoveCodeTabbed`, so `> > 9.` (empty), `> > 10. b`, `> >`, a fence,
`> > \t  \tx`, Enter or Backspace on the empty item, changed the code
`\tx` to ` \tx`; taking `a` out of `> > 9. a`, `> > 10. b` over the same
fence did the same. The one-quote shape `> 9.`, `> 10. b`, `>`,
`>\t    \tx`, Enter predates the change.

**Done when**

- [x] the two-quote shape, Enter and Backspace on the empty item → `> > 9.  b`, the fence and its code `"\tx"` as they were, reading back; a `model` check each
- [x] taking `a` out of the same list → `> > a`, then `> > 9.  b` over the fence as it was; a `model` check
- [x] the one-quote shape, Enter → `> 9.  b`, the code `"  x"` as it was
- [x] the same with a fence and no tab → `> 9. b`, the fence moved with the number, reading back; a `model` check

**Not asked** — Renumbering further down a list, which the screen does not
show and nothing writes. Renumbering outside a quote
(code-tab-shifted-by-move.md).

## Review · 2026-12-08, eighth round

The seventh round's four boxes hold; every caller of `modelShiftUnder` is
behind `modelMoveCodeTabbed`.

### A wider number kept on a list's head leaves the screen and the file numbering the list differently

**Found** — The guard kept the old number when the new one was wider, but
the list's start, which the screen numbers from, still said the new one:
`> > 10.` (empty), `> > 9. b`, `> >`, a fence, `> > \t \tx`, Enter, wrote
`> > 9. b` while the screen showed 10; taking `a` out of `> > 10. a`,
`> > 9. b` did the same.

**Done when**

- [x] the two shapes above → the screen and the file both number the list from 9, the fence text `"\tx"`; a `model` check each, reading back as drawn
- [x] the same shapes with no tab in the code → `10. b` written, the fence moving with the number, reading back; a `model` check
- [x] a wider number kept on an item past the list's first (the list-join renumber) → the file reads back as drawn, the `model` suite passing

**Not asked** — Renumbering items past the head. Moving tab-indented
quoted code (code-tab-shifted-by-move.md).

### Padding a narrower number can push the pad to five spaces, making the item's first line code

**Found** — `> > 9. a`, `> > 10.    b`, `> >`, a fence, `> > \t     \tx`,
`a` taken out, wrote `> > 9.     b`, and `b` read back as code swallowing
the fence; so did `1.` after `100.   b` and `10000. b`.

**Done when**

- [x] `> > 9. a` / `> > 10.    b` over the tab-indented quoted fence, `a` taken out → `> > 10.    b` kept, the list starting at 10, the fence text `"\tx"`; a `model` check
- [x] `> > 1. a` / `> > 100.   b` and `> > 1. a` / `> > 10000. b` over such a fence, `a` taken out → the number kept the same way; a `model` check each
- [x] Enter on an empty first item instead → the same; a `model` check
- [x] the seventh round's `> > 9.  b` cases → as they were, their checks passing
- [x] the same shapes with no tab in the code → the number written narrower, the code moving with it, reading back; a `model` check

**Not asked** — Moving the code (code-tab-shifted-by-move.md). Changing
how a pad of four or fewer spaces is written.

### Outdent leaves its followers outside the outdented item, not this change's

**Found** — `9. a`, `   - b`, `   - c`, Shift+Tab on `b`, writes `10. b`
with `c` three columns in, reading back as a list of its own; before the
change as after.

**Done when**

- [x] that shape → recorded in [outdent-followers-left-by-wider-number.md](outdent-followers-left-by-wider-number.md) with its cases as boxes

**Not asked** — Fixing it here.

## Review · 2026-12-08, ninth round

The eighth round's boxes hold, starts of 1 and 0 included, and undo forks
keep the list's old start.

### A kept number on a list directly under a paragraph line makes the list read as that paragraph's text

**Found** — The eighth round's answer kept `10.` where the pad would reach
five spaces and started the list at 10; a list on the line under a
paragraph may start only at 1, so `- a`, `  1. x`, `  10.    y`, blank, a
quoted fence nine columns in holding `\tz`, Shift+Tab on `x`, wrote `y`
as `x`'s text and the fence as indented code; `> > p`, `> > 1. a`,
`> > 10.    b` over a tabbed quoted fence, `a` removed, did the same.

**Done when**

- [x] the Shift+Tab shape → `  01.    y` written, the fence text `"\tz"`, reading back as drawn but for tightness; a `model` check
- [x] the removal shape → `> > 01.    b` written, the fence text `"\tx"`, reading back; a `model` check
- [x] the same two shapes with no tab in the code → `1.    y` / `1.    b`, reading back, as before
- [x] the eighth round's wider-number cases → as they were, starting at the kept number, their checks passing
- [x] the eighth round's five-space cases → written in zeros (`09.`, `001.`, `00001.`), the fence as it was, reading back; their checks updated
- [x] a follower whose pad stays under five → padded with spaces, as before

**Not asked** — Moving the code (code-tab-shifted-by-move.md). A carried
list in a quote not joined to the same-kind list beside it, and Enter on
an empty middle item in a quote, both before this change, the second
transient while the caret is in the emptied line; the first is
[quote-carried-list-not-joined.md](quote-carried-list-not-joined.md).

## Review · 2026-12-08, tenth round

The ninth round's boxes hold; `)` delimiters, a start of 0, and every
reader of a marker's digits take leading zeros as the number they spell.

### The list-join renumber zero-pads past nine digits

**Found** — The join renumbers a carried item with the document's own
pad, one space, so the zeros filled the item's old pad as well:
`1. a`, `   1. p`, blank, `   s`, `2. q`, blank, `   10000000.   y`, blank,
a quoted fence at column 15 holding `\tz`, `s` to `q` deleted, wrote
`0000000002. y`, ten digits, reading as `p`'s text with the fence as code.

**Done when**

- [x] that shape → `0000002.    y`, `y` an item of the joined list, the fence text `"\tz"`, reading back but for tightness; a `model` check
- [x] `100000000.    y` in that shape → `000000002.    y`, nine digits, the same; a `model` check
- [x] `10.    y` in that shape → `02.    y`, one zero, the fence where it was; a `model` check
- [x] the same with no tab in the code → `2. y`, the fence moving with it, reading back but for tightness
- [x] the head-renumber cases → `09.`, `01.`, their checks passing, `1.` after `100.` and `10000.` now `01.    b`, fewer zeros for the same width

**Not asked** — Moving the code (code-tab-shifted-by-move.md). Changing
what number the join gives an item.

### A marker written alone on its line loses the padding that keeps its width

**Found** — The line holding a marker alone is written trimmed, so `9.`
padded to `10.`'s width lost the pad and what is under it read a column
deeper: `> > 9. a`, `> > 10.`, a fence at column 7 holding `\tx`, `a`
taken out, read the fence back as indented code.

**Done when**

- [x] that shape, `a` taken out → `> > 09.`, the fence text `"\tx"`, still a fence, reading back as drawn; a `model` check
- [x] Enter on an empty first item `> > 9.` over it → the same; a `model` check
- [x] a marker alone that would widen (`> > 10. a` / `> > 9.` over a tabbed fence) → `9.` kept, the list starting at 9, reading back
- [x] the same with no tab → `9.`, the fence moving with it, reading back; a `model` check

**Not asked** — How a marker alone is written when nothing under it holds
tab-indented quoted code.

### Three faults the reader found that predate the change

**Found** — The join renumber takes its delimiter from the document's
first ordered list, so `2) y` lands in a `.` list and reads as a second
list; a head left as a marker alone under a paragraph line reads as the
paragraph's text; and an item whose text is indented code (`10.\t   b`)
keeps its number while the model starts the list at the new one. Each the
same at HEAD, with or without a tab.

**Done when**

- [x] each → recorded in [renumber-faults-before-quote-fix.md](renumber-faults-before-quote-fix.md) with its case as a box

**Not asked** — Fixing them here.

## Review · 2026-12-08, eleventh round

The tenth round's boxes hold, with leading indent, pads over four,
trailing bytes on a marker alone, and the join's ignored refusal.

### A list head whose pad holds a tab is narrowed by counting the tab as one column

**Found** — The pad rule and the shift under the item counted a tab as
one column, where it reaches the content column by tab stop: `> 1. a`,
`> 10.\tb`, `>`, a fence holding `\tx`, `a` taken out, wrote `> 1.\t b`
and read `b` as code; with no tab in the code the fence was moved a
column and fell out of `b`. Outside a quote, `1. a`, `10.\tb`, blank,
`    c`, wrote `   c` out of the item, before this change as after.

**Done when**

- [x] `> 1. a`, `> 10.\tb` over the tabbed fence, `a` taken out → `> 10.\tb` kept, the list starting at 10, the fence in `b`, reading back as drawn; a `model` check
- [x] the same with the first item removed → the same
- [x] `> 1. a`, `> 100.\tb`, and `> > 9. a`, `> > 10. \tb`, over a tabbed fence → kept, reading back as drawn
- [x] `> > 1. a`, `> > 10000.\tb` over a tabbed fence → kept, `b` a paragraph, reading back
- [x] `> 1. a`, `> 10.\tb` over a fence with no tab → kept, the fence still in `b`, reading back as drawn; a `model` check
- [x] `1. a`, `10.\tb`, blank, `    c`, no quote → kept, `c` still `b`'s paragraph, reading back as drawn; a `model` check
- [x] every tenth-round case with a space-only pad → as it was, its check passing

**Not asked** — Moving the tabbed code (code-tab-shifted-by-move.md).
Renumbering a tab-padded number whose item holds only its first line,
which is written as before.

### A marker alone narrowed takes in the block below it, not this change's

**Found** — `1. a`, `100.`, `    c`, `a` taken out, writes `1.`, `    c`,
and `c`, indented code beside the list, reads back as the item's
paragraph; the same with a fence and in a quote. Before this change as
after.

**Done when**

- [x] that shape → recorded in [renumber-faults-before-quote-fix.md](renumber-faults-before-quote-fix.md) with its case as a box

**Not asked** — Fixing it here.

## Review · 2026-12-08, twelfth round

The eleventh round's boxes hold, a same-width tab pad and the join
included.

### A tab-padded number over a single child that spans several lines is renumbered, and what is under it falls out

**Found** — The rule counted the item's children, where the record says
anything below its first line: an item holding one quote, sublist, fence
or code block of several lines passed it, and `1. a`, `10.\t> x`,
`    > y`, `a` taken out, wrote `y` out of the item, new with this change;
the sublist, fence and code shapes did the same before it.

**Done when**

- [x] `1. a`, `10.\t> x`, `    > y`, `a` taken out → `10.\t> x` kept, `y` in the item's quote, reading back as drawn; a `model` check
- [x] the same with `)` delimiters, and with a `>` line between `x` and `y` → the same
- [x] `1. a`, `10.\t- x`, `    - y`, `a` taken out → kept, `y` in the sublist, reading back; a `model` check
- [x] `1. a`, `10.\t` and a fence holding `x`, `a` taken out → kept, the fence text `x\n` in the item, reading back; a `model` check; carried by a join, kept as an item past the head, reading back
- [x] `1. a`, `10.\t    x`, `        y`, `a` taken out → kept, one code block `x\ny\n`, reading back; a `model` check
- [x] `1. a`, `10.\tb`, `    c` → kept now, a paragraph of two lines, reading back as drawn
- [x] `1. a`, `10.\tb` with nothing below it → `1.\tb`, as before
- [x] the eleventh round's cases → as they were, their checks passing

**Not asked** — Following tab stops to write the narrower number. Moving
tabbed code (code-tab-shifted-by-move.md).

### An item whose first line opens a fence keeps its old number in the file, not this change's

**Found** — `10. a`, `20. ```, `    x`, `    ```, `a` taken out, starts the
list at 10 in the model while the file still says `20.`; with a space pad
too, before this change as after.

**Done when**

- [x] that shape → recorded in [renumber-faults-before-quote-fix.md](renumber-faults-before-quote-fix.md) with its case as a box

**Not asked** — Fixing it here.

## Review · 2026-12-08, thirteenth round

The twelfth round's boxes hold; hard breaks, inline HTML and math over two
lines, a heading, and a marker alone on its line are all kept, and a kept
number never numbered a list differently on screen and in the file.

### A tab-padded item whose one paragraph spans lines inside a code span or a link is renumbered, and its second line becomes a new item

**Found** — The one-line test read the text on screen, which shows a code
span's line ending as a space and a link's destination not at all:
`1. a`, ``10.\tb `x``, ``    2. y` c``, `a` taken out, wrote `1.\t` and
read `2. y` back as a new item; links, images and titles continued on the
next line did the same. Before this change as after.

**Done when**

- [x] `1. a`, ``10.\tb `x``, ``    2. y` c``, `a` taken out → `10.\t` kept, one paragraph with its code span, reading back as drawn; a `model` check
- [x] the same with `)` delimiters, with `11. y`, with the code span alone on the line, and inside a `>` quote → the same
- [x] `1. a`, `10.\t[b](`, `    2. "t")`, `a` taken out → kept, one link, reading back; a `model` check; the same for an image and a continued title
- [x] `1. a`, `10.\tb` with nothing below it, and `10.\t[b](u)` on one line → `1.\t…`, as before; a `model` check for the link
- [x] the same shapes with a space pad → renumbered to `1.`, reading back, as before
- [x] the twelfth round's cases → as they were, their checks passing

**Not asked** — Following tab stops to write the narrower number.

### An item holding only a link reference definition loses it, not this change's

**Found** — `1. a`, `2. [r]: /u`, `a` taken out, writes `1.` and nothing
else; the definition draws nothing, so the check that the file reads back
as drawn passes. With a space pad too, before this change as after.

**Done when**

- [x] that shape → recorded in [item-definition-lost.md](item-definition-lost.md) with its case as a box

**Not asked** — Fixing it here.

## Review · 2026-12-08, fourteenth round

The thirteenth round's boxes hold. The scan errs safe on an entity
written as one line (`&#10;`), and screen and file agree there.

### A tab-padded link whose title spans lines is renumbered once its address has been changed, and the title's second line becomes a new item

**Found** — A link whose address is changed has its tail rebuilt from its
token, and the title's line ending is then only in the token's
attributes, which the scan did not read: `1. a`, `10.\t[b](u "t`,
`    2. y")`, the address changed to `v`, `a` taken out, wrote `1.\t` and
read `2. y")` back as a new item. Before this change as after.

**Done when**

- [x] that shape → `10.\t` kept, one link with its title over two lines, reading back as drawn; a `model` check
- [x] the same with an image, and with `)` delimiters → the same
- [x] the address changed and the title on one line → `1.\t…`, reading back
- [x] the same shape with a space pad → renumbered to `1. `, reading back, as before
- [x] an untouched link or image with a title over two lines → kept, as before
- [x] the thirteenth round's cases → as they were, their checks passing

**Not asked** — Rewriting the title onto one line, or following tab stops
to write the narrower number.

## Review · 2026-12-08, fifteenth round

The fourteenth round's boxes hold, and nothing new was found. Reading a
token's attributes cannot throw on a missing or empty list, and only
reads. It errs safe on a reference link whose definition's title spans
lines (`10.\t[b][r]` is now kept where it was renumbered), with screen and
file agreeing. A title written as `&#10;` that comes back as a real line
ending when the link's address changes is there before this change, and
is [relink-respells-entity-title.md](relink-respells-entity-title.md).
