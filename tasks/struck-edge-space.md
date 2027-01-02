# A struck space at a strike's edge is written outside it

## Context

Found on 2026-12-07 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md), stage 3), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own. The fuzz (`tests/write-fuzz.test.mjs`) lists it as a known divergence
naming this file, and a run that meets it goes on from the file as written.

`a ~~bc~~ d`, a space typed at the end of `bc`: the space takes the strike,
since typing at a mark's end continues it, and the screen draws the line
through it. The save writes the space outside the delimiters, `~~bc~~ `, by
[typed-flanking-marks.md](typed-flanking-marks.md)'s rule, since a closer after
a space is not a closer, and the space reads back unstruck.

Two decisions meet here and disagree. Typed-flanking-marks moved edge
whitespace out of every mark as something no one can see (D3). The write
check's stage 1 decided that bold and italic on a space are not compared and a
strike through one is, because a strike draws a line through a space. The
state is passing — the next letter typed lands inside the strike and the space
is inside again — and is reached only while typing or by a drag that ends
there.

Erez ruled on 2027-01-01: a strikethrough or an underline left hanging over a space
is not wanted, where bold and italic are not seen there, and is to be cleared.

Mandy has no underline of its own. What is drawn underlined is a link: on hover in the
editor, and always in most places a file is read. A link's edge has the same fault and
it stays in the file: a space typed at the end of `[bc](u)`, or its last word deleted,
writes `[bc ](u)`, a link that hangs over the space.

### The plan (2027-01-01)

One stage, in `front/model.js`. The space stays inside the strike or the link in the
tree, as it does now, so the next word typed goes on in it. What changes is what is
drawn and written:

- **Drawn**: whitespace at a strike's or a link's inner edge is drawn outside it
  (`modelInlineTokens`).
- **Written**: a link's edge whitespace is written outside it, as a mark's is
  (`modelPeelMarkEdge`), through marks and links nested in each other.
- **Compared**: the write check and the format commands' readback compare what is
  drawn.
- **Left alone**: a link that holds nothing but whitespace, which would lose its
  address; a bare address in angle brackets, whose text is the address (D184); and a
  link that the file itself wrote over a space.

### Acceptance

- [x] `a ~~bc~~ d`, a space typed at the end of `bc` → the space is drawn with no line through it, no save warning, and the fuzz's known entry naming this file is gone
- [x] The same, then a letter → the strike runs over the space and the letter
- [x] `~~bc d~~`, the `d` deleted → the strike ends at `bc`, drawn and written
- [x] `[bc](u) d`, a space typed at the end of `bc` → `[bc](u)  d`, drawn the same way, and a letter then typed is in the link
- [x] `[bc d](u)`, the `d` deleted → `[bc](u) `
- [x] A strike in a link, a link in a strike, in bold and in italic, a space at the end → drawn and written outside them all, and reads back
- [x] A strike or a link at its start, and in a table cell, a heading and a list item → the same
- [x] `[ ](u)`, and a link whose text is deleted to a space → the link stays
- [x] `[bc ](u)` in a file, its paragraph edited elsewhere or not → its bytes as they were
- [x] A space inside a strike or a link, between two words → struck, or linked, as before
- [x] Bold or a strike put on another word of the same paragraph while the space hangs → done, not refused
- [x] In a real engine: a space and then a word typed at the end of a strike and of a link, and undone

## Decisions

### 2027-01-01 · A strike and a link do not hang over a space

**Decision** — whitespace at a strike's or a link's inner edge is drawn and written
outside it, and stays inside in the tree until the file is next opened. Erez's ruling;
the link is how an underline is met here.
**Rejected** — leaving the strike as a passing state the write check does not report;
writing it so that it reads back struck; taking the space out of the strike as it is
typed, which would end the strike at every word (D84); the strike alone.
**Why** — a line through nothing, or under it, is a blemish a reader sees.

### 2027-01-01 · A link the file wrote over a space keeps it

**Decision** — `[bc ](u)` read from a file stays as written and as drawn, also when
another word of its paragraph is edited. Once the link's own text is edited, typed in,
deleted from or split, it is a link like any other, and both its edges are cleared.
**Rejected** — clearing it with any edit of the paragraph, which was built first.
**Why** — the file changes only where it was edited (D1); and next to a bracket or a
delimiter that stands as text, moving the space made the file read otherwise.

### 2027-01-01 · No more than one space is written before a line end

**Decision** — where a paragraph's line ends inside it, an edited paragraph is written
with one space there at the most, whatever left them: text, a strike or a link.
**Rejected** — keeping a link's spaces inside it at a line end only; leaving links to
join a fault that plain text and strikes already had.
**Why** — two spaces there are a hard break in markdown, which nobody asked for, and
spaces at a line's end are not seen (D3). One rule mends all three.

### 2027-01-01 · A format command is judged by the write check's own comparison

**Decision** — `modelInlineSignature`, which says whether the parser reads a format's or
a link's result back, is the write check's `modelWriteContent`; the second comparison
beside it is gone.
**Rejected** — teaching the second one, in turn, each space the write check leaves out.
**Why** — it refused a format on any word of a paragraph where a bold word or a link in
one ended in a space, which the write check lets pass, and let pass an italic the file
did not get (format-across-mark-end.md).

### 2027-01-01 · Spaces beside a hard break are not compared

**Decision** — the write check leaves out the spaces on either side of a hard break, as
it does at a soft line end.
**Rejected** — trimming them as they are written.
**Why** — the parser drops them and no one sees them, so the warning was over nothing.
At the start of a line the screen shows one until the file is opened again, as it does
after a soft line end.

## Review · 2027-01-01

Found by the readers of the change as first written.

- [x] **A link that came over a space went on hanging after it was edited.** `hangs`
  was set at the parse, never cleared, and copied to both halves of a split.
  *Done when*: `a [bc d ](u) e`, two Backspaces at the link's end → `a [bc](u)  e`;
  `a [bc ](u) d`, its space deleted and typed again, or a word and a space typed →
  the space outside the link; `[ab cd ](u) ef`, a link put over `cd  ef` →
  `[ab](u) [cd  ef](v)`; the paragraph edited elsewhere → the link as it was.
- [x] **A space moved out of a link at a line's end could make a hard break.**
  *Done when*: `a [bc](u)` and a line under it, two spaces typed at the link's end, and
  `a [bc  d](u)` with the `d` deleted → one space before the line end and no save
  warning; a hard break the file has stays.

Found by the second readers.

- [x] **A space at the end of a link in bold or italic stopped every format and link in
  the paragraph.** *Done when*: `word a **[bc](u)** d`, a space typed at the link's end,
  then Italic or a link over `word`, or another address for the link → done.
- [x] **A space at a link's edge beside a hard break raised the save warning.** *Done
  when*: `a [bc](u)` before a hard break, a space typed at the link's end; `[b c](u)`
  after one, the `b` deleted; a link over a hard break, its second line deleted → no
  save warning, and the break stays.
- [x] **A space the file wrote as `&#32;` before a plain one was drawn and written
  apart.** *Done when*: `a [bc&#32; **d**](u) e`, the `d` deleted → file and drawing agree.
- [x] **A link that came over a space was the file's again when its text came back
  after Enter, or inside a strike.** *Done when*: `a [bc ](u) d`, Enter at the link's end,
  then a space typed after `bc` → the space outside the link; `d ~~[ j](u)~~ l`, a space
  typed and taken back → `d  ~~[j](u)~~ l`.

Found by the third readers.

- [x] **A picture was refused where its description held a backtick or a `$` that pairs
  with one in the paragraph**, by the change that first answered the second readers.
  *Done when*: `` run `npm` now `` and `It costs $5 now`, a picture put in described
  `` the ` key `` and `US$` → put in, escaped, no save warning.
- [ ] **Two comments said what the code no longer did, and the record claimed checks
  that were not there.** *Done when*: the comments over `modelWriteContent` and
  `modelImageNode` are true of them; each review item's shapes are in `npm test`.

Found by the fourth readers, the last the rule gives a change. The box above held but
for three shapes, which are in `npm test` since.

- [ ] **Every format, link, code and picture was refused in a paragraph with an empty
  line between two hard breaks**, since the shared comparison tells a hard break from a
  soft one. *Done when*: `one`, a hard break and `two`, Shift+Enter twice and `x` at the
  end, then Bold over `one` → done; the same after the middle of three such lines is
  deleted, for a strike, italic and a link → done.

Erez ordered these two fixed and committed without another reading, so no reader has
seen the fix, and both boxes stay open.

## What was done

Done and tested, as planned. `modelClearEdges` gives a strike or a link as it is drawn
and written, and the drawing, the writing, the write check and the format commands'
readback all ask it. `modelPeelMarkEdge` goes through links as it does through marks.
A link that the file wrote over a space records its text at the parse (`hangs`), and is
left as written while it still has it. A line end inside a paragraph is written with one
space before it at the most, which also mends plain text and strikes there.

The format and link commands are judged by the write check's own comparison, which
closes format-across-mark-end.md. It compares an image's description with its
escapes undone: compared as spelt, one put in with a `*` in it raised the save warning
before, and was now refused. A hard break alone on its line is written as a backslash
already where a command is judged, as it is in the file.

`npm test` has the typed shapes, with the file and the drawing after every key, and the
commands, with the file they leave; the
fuzz's known entry is gone. The browser spec types a space and a word at the end of a
strike and of a link, takes them back, and undoes, in the three engines.

A random search of typing and deleting round strikes, links, bold and italic, about
120,000 runs beside the version before, found 12 that read back right before and not
now, and far more the other way. Each has a stray `**`, `_` or `[` standing as text
against the link, which the moved space lets open or close.

Status: done
Reviewed by: unities:validator and unities:design-reader, four readings each; the fix of what the fourth found is unread, on Erez's order
