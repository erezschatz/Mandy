# An edited autolink keeps its old address

## Context

Found on 2026-12-07 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md), stage 3), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own. The fuzz (`tests/write-fuzz.test.mjs`) lists it as a known divergence
naming this file, and a run that meets it goes on from the file as written.

An autolink's address is its text, and the tree keeps the address it was read
with however the text changes. Two ways in:

- **Typing inside the address.** `x <http://x.com/ab> y`, `a` typed after
  `x.c`: the screen shows `http://x.caom/ab` and the tree still links to
  `http://x.com/ab`. The save writes `<http://x.caom/ab>`, literally, as
  [autolink-literal-text.md](autolink-literal-text.md) decided, which reads
  back linking to `http://x.caom/ab`: the file and the tree disagree on where
  the link goes. The same with a typed `\`, `>`, `<` or space, and with an
  email autolink.
- **Cutting it.** Recorded as open in that same task, which named it and left
  it; it has a task of its own now that the fuzz lists it. Enter inside an
  autolink, a deletion across part of one or a drag of part of one leaves each
  part a link whose address is still the whole autolink's. `x
  <https://a.com/menu> y`, Enter after `/m`: the tree holds `https://a.com/m`
  linking to `https://a.com/menu`, and `enu` linking there too. The save
  writes `<https://a.com/m>`, whose address is its text, and `<enu>`, which is
  no autolink at all and reads back as text in angle brackets.

What the fix must do: an autolink,
or a part of one, is written so it reads back as what the tree holds, and the
tree's address follows the text the screen shows, or the edit says otherwise.

### The plan (2026-12-28)

Asked for by Erez, who met it as a save warning over a file written right. One
stage. Before a block is drawn, each autolink in it whose text was edited takes
the address the parser reads from what a save would write. It stays a link
whatever is typed. Only a part cut off by Enter that is no address, `enu`,
becomes the plain text it shows.

This is the second plan. The first settled the link at every key: an address that
read back otherwise became a written-out link, and one that was no address became
text. Two versions of it were built and read, and neither was committed. Typed a
key at a time, `%20` froze the link at `%2b`, `.org` changed to `.com` lost it,
and once it remembered what it had been, `my%20file` changed to `my%20doc` was cut
in two. Seven such cases came from one cause, judging a half-typed address as
finished, so Claude stopped there and Erez chose this plan.

- [x] `x <http://x.com/ab> y`, `a` typed after `x.c` → the tree's address and the address the written file reads back are the same
- [x] `x <https://a.com/menu> y`, Enter after `/m` → what is written reads back as the screen draws both halves
- [x] `<ann@b.org>` changed to `<ann@b.com>` a key at a time, and a `:` or `@` taken out and typed again → a link to what it shows, and no warning at the end
- [x] The fuzz's known entry naming this file → covers only a typed escape and an autolink whose text is no address, by a character, a paste, a drop or a mark over part of it

## Decisions

### 2026-12-28 · Typing never takes an autolink away

**Decision** — an autolink stays one on screen whatever its text, and where the
parser reads no address the last one holds and the save warning says so.
**Rejected** — making it plain text, or a written-out link for a typed `%20`, the
moment it stops reading back, built twice and put aside: a correction passes
through such states, and each guess at which were final lost or cut a link
without a warning.
**Why** — a warning over an unfinished address is true, and goes when it is
finished; a link lost silently is not seen. Chosen by Erez.

### 2026-12-28 · An edited autolink warns only where the file reopens otherwise

**Decision** — where the link on screen and the one in the file are the same, no
warning comes, though the edit may not be what was meant. That is words typed at
an autolink's edge where what they make is still an address, as before an email
(`<Email%20ann@b.org>`) and after a web address
(`<http://x.com/ab%20or%20call>`), and not the other way round; a word pasted over the end of one, which lands
after the link (`<http://x.com/my->new`), or anywhere both halves are addresses;
and Enter inside one, then Backspace.
**Rejected** — keeping the old address in those so that they warn, as they did:
the warning says the file will not reopen as it looks, and it will.
**Why** — the screen shows what the file holds. The file is written as before in
each, but that a half Enter left as no address stays plain text after the
Backspace, where it had angle brackets. Where the words land is the fault, and an
older one.

## What was done

2026-12-28: **done and tested**. `modelFollowAutolinks` in `front/model.js`, at
the top of `modelRender` and `modelRerenderBlock`, and a mark `modelInlineSplit`
leaves on both halves of an autolink that Enter or Shift+Enter cuts. The fuzz's known entry is narrowed
to what is left, and `write-fuzz` types into, corrects and cuts
autolinks a key at a time, checking what is drawn, what is written, and after
which keys the file does not read back. The daily-document spec no longer excuses
the warning.

Left as it was: a `%20` typed warns over a file that is right; words
typed straight after an autolink, or before one that opens a block, go into it; a word pasted or dropped into one cuts it
in two, with the warning where a half is no address; and Enter inside one, then Backspace, does not give the
link back. That last no longer warns, and is written otherwise: a half that was no
address is plain text and not in angle brackets, so an email cut after `ann` is no link at all, and one cut after `an` leaves a
link to what is after the cut.

Status: done

Reviewed by: unities:validator, four readings of this design, and unities:design-reader, three; the first plan was read by the validator once and the design reader twice

## Review · 2026-12-28

The first reader's items and the design reader's, joined where they met.

### A word pasted into an autolink cuts the link without a warning

**Found** — the mark meant for Enter was left by every split, and a paste and a drop split too, so `new` pasted after `my-` in `<http://x.com/my-file>` left a link to `http://x.com/my-` and nothing warned, where the committed code did.

**Done when**

- [x] `new` pasted there, or over `fi`; a letter pasted inside `<ann@b.org>`; a word dragged into an autolink → the save warning comes up
- [x] `new` pasted over `file`, over `an` in `<ann@b.org>`, or between an address and one inside it → written as before and reads back as drawn, by the decision above
- [x] two paragraphs pasted inside an autolink → written as before, or reads back as drawn
- [x] Enter and Shift+Enter inside one → a half that is an address links to itself, and one that is none is its text

**Not asked** — making a paste go into the address, or a rejoin after Enter.

### The record misstates which cases warn and what Enter leaves

**Found** — it named only words after a web address, and the CHANGELOG said Enter always leaves the first half a link.

**Done when**

- [x] The record, the CHANGELOG and a decision → true of words at either edge, of emails, and of Enter with and without Backspace
- [x] The known entry's box and comment → name a mark over part of an autolink

**Not asked** — a fix for typing at an autolink's edge.

### The mark Enter leaves outlives it

**Found** — a half with a bold part in it was passed over with its mark still on, so once unbolded and typed into while it was no address, it was made plain text.

**Done when**

- [x] `x <ann@bcd.org> y`: the `a` bolded, Enter after `bcd`, the `@` taken out, the `a` unbolded, `x` then `@` typed → the first half is a link, and warns while it is no address

**Not asked** — an autolink with a mark in it, which is an older fault.

### The second decision is inexact twice

**Found** — it said the file is written as before after Enter and Backspace, and that words typed at any edge come without a warning.

**Done when**

- [x] The decision and the record → true of Enter then Backspace, and of words typed before and after an email and a web address

**Not asked** — a change to the code.

The fourth reading found two sentences too broad, one here and one in
docs/older-faults.md, corrected in its own words. Erez ordered the commit without
a fifth, told that no reader has read those two as corrected; the boxes on the
record are ticked on that order.
