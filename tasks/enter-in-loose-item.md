# Enter in a loose item moves its next paragraph out of the list

## Context

Found on 2026-12-07 by the design reader of the write check's stage 2
([write-read-back-check.md](write-read-back-check.md)), and not fixed there:
by that task's plan, each divergence the check finds gets a task of its own.

In a list item holding two paragraphs — `- a`, a blank line, `  b` — press
Enter at the end of `a`. The model makes a new item after `a` and moves `b`
into it, behind an empty paragraph, and the screen shows that. The save writes
`- a\n-\n\n  b\n`: an empty item, then a blank line, then `b`. CommonMark lets
an item begin with at most one blank line, so the empty item ends there, and
`b` reopens as a paragraph outside the list.

No browser spec types this today. The `model` suite reaches it through
`modelInsertParagraph`, the function Enter calls, and pins it: the write
check reports the tightness flip first and the lost paragraph after it, and
that check fails once the fix lands, to come off with it.

Not started. Nothing is planned yet beyond what the fix must do: after Enter
in a loose item, the file reads back with every paragraph in the item it is
drawn in.

### The plan (2026-12-08)

One stage, in the writer, not in Enter. What Enter makes is right — a new
item after `a`, holding the empty paragraph the caret is in and then `b`, as
Enter splits an item anywhere else — and the screen shows it. What cannot be
written is the blank line after that empty paragraph: its `-` alone on a line
followed by a blank line is an item that ends there. Followed directly by the
next line, `-` then `  b` is one item holding `b`, which CommonMark allows
(an item may start with one blank line, the rest of its marker's line).

So in `modelJoinBlocks`, a block that follows an item's empty first
paragraph — written as the bare marker — is joined to it by a single line
ending, whatever separator it carried. The empty paragraph itself reads back
as nothing, as every empty paragraph the file cannot hold does under the
write check's second decision; `b` reads back in its item. Whether the list
reads back tight or loose after this edit is
[list-tightness-after-edit.md](list-tightness-after-edit.md)'s, which owns
every such flip.

What it entails: the `model` suite's pinned check becomes an acceptance (the
file reads back with `b` in the second item, for a paragraph, a nested list
and a fence after the empty paragraph), the fuzz's known entry naming this
file comes off, and a Playwright check presses Enter at the end of `a` in the
three engines with the write check on.

- [x] `- a`, a blank line, `  b`, Enter at the end of `a`, written and read back → `b` is in the item it is drawn in, and the `model` suite's check naming this file is turned into an acceptance

## Decisions

### 2026-12-08 · The writer joins what follows a bare marker; Enter is unchanged

**Decision** — Enter at the end of a loose item's first paragraph goes on
making a new item that holds the rest, and the writer joins what follows the
new item's bare `-` by one line ending, so the file holds what the screen
shows.
**Rejected** — Making Enter there add a paragraph inside the same item, as
Enter in a quote does, which avoids the unwritable shape by changing what
the key does in one place only; and writing a blank line between the items
to keep the list loose, which is the tightness task's question for every
edit, not this one's.
**Why** — Enter splits an item at the caret everywhere else, and the screen
already showed the result; the fault was only that the file could not say
it. Fixing the writer keeps one rule for Enter and fixes the shape for any
edit that leaves an item's first paragraph empty with blocks behind it, in a
quote or not, where the item opens on its marker's line. An item written
with its marker alone on its line is
[marker-alone-item-emptied.md](marker-alone-item-emptied.md)'s.

## What was done

2026-12-08 — the one stage, *done and tested*. `modelJoinBlocks` in
`front/model.js` joins the block after an item's bare marker by a single
line ending. Inside a quote the blank `>` lines there are a `gap` block of
their own, or lead the next one (a reference definition is a `gap` block
too), so after a bare marker a gap's leading blank `>` lines are dropped and
whatever else it holds is written. Which paragraph is a bare marker
(`modelIsBareMarker`) is judged on what was written — the item's first
block by `modelItemAffix`, whose bytes are list markers and quote markers
alone, as many as an item opening its parent item carries (`- -`, `1. -`,
`- > -`) — so it is exactly what `modelEmitLeaf` wrote bare: an empty
paragraph, or one holding only a Shift+Enter's break, and never a link with
no text, which writes `[](x)`. `- a`, a blank line, `  b` with Enter at the
end of `a` is written `- a\n-\n  b\n` and reads back with `b` in the new
item.

The `model` suite's pin is now an acceptance for thirteen shapes, every one
of them failing before, the nested item included:
a paragraph, one with an item after it, a nested list and a fence; a
paragraph, a nested list, a fence, two paragraphs and an ordered list, each
inside a quote; a Shift+Enter typed into the new item; a nested loose item;
and a reference definition before the paragraph, in a quote and not, kept
with its link resolving; each leaves at most a tightness difference, which
[list-tightness-after-edit.md](list-tightness-after-edit.md) owns. A quote's
blank `>` line between two plain paragraphs is checked to be still written,
and so is the blank line after an item opening with `[](x)`, in a quote and
not. A second table empties the first paragraph of an item that opens its
parent item — `- -`, `1. -`, `- > -` — and checks that what follows stays in
it, and that `- -` holding text keeps its blank line.

The fuzz's known entry naming this file is gone and the run passes without
it. `tests/browser/lists.spec.mjs` presses Enter there in Chromium, Firefox
and WebKit with the write check on — leaving the new item empty, typing into
it, and inside a quote — and reopens what was written. `npm test` passes, and
so does the full Playwright run. In one full run before the third round,
Firefox's "a song copies with its verse gaps" failed once; it passed four
times alone and in every full run since, and it is a clipboard test this
change does not touch.

Both readers found that the first version missed a loose item in a quote,
whose blank line is a block and not a separator, and the design reader that
a new item holding only a Shift+Enter's break was not taken for a bare
marker, since the joiner kept its own copy of the emitter's rule. Both are
fixed above and in the reviews below. The second reader found that the first
answer dropped every `gap` block after a bare marker, reference definitions
included, and still judged a bare marker on the paragraph's text, so an item
opening with `[](x)` lost the blank line after it; both are fixed by judging
the written bytes and dropping only blank `>` lines, which also answers the
design reader's third finding, the joiner's own copy of the emitter's rule.
The third reader found that an item opening its parent item, whose bare
marker is `- -`, was not matched; the pattern was widened to the parent-
opening checks above, and `modelJoinBlocks`' doc comment, which the new
helper had separated from it, was put back on it. Enter in such an item
writes the parent's marker too, which is so before this change and is
[item-opening-item-split.md](item-opening-item-split.md)'s. The fourth
reader found the record wrong in three places, now corrected above, and an
item written with its marker alone on its line, which this change does not
reach and is [marker-alone-item-emptied.md](marker-alone-item-emptied.md)'s.

Reviewed by: five read-only subagents given docs/reviewer.md, 2026-12-08, one per round, each after the first reading the answers to the one before; and a design reader, given the diff and the Context

## Review · 2026-12-08

### A loose item inside a quote still loses its second paragraph on Enter

**Found** — `modelJoinBlocks` forced the separator after a bare marker to one
line ending, but inside a quote the blank line between an item's paragraphs
is a `gap` block writing `>`, so `> - a`, `>`, `>   b` with Enter at the end
of `a` was written `> - a\n> -\n>\n>   b\n` and `b` reopened outside the
list.

**Done when**

- [x] `> - a`, `>`, `>   b`, Enter at the end of `a`, written and read back → `b` is in the second item, inside the quote
- [x] The same with an ordered marker (`> 1. a` / `>` / `>    b`) → `b` is in item 2, inside the quote
- [x] The same with a nested list or a fence in place of `b`, inside a quote → each reads back in the second item
- [x] A nested loose item outside any quote (`- x\n  - a\n\n    b\n`) → still written `…  -\n    b\n`, `b` in the inner second item
- [x] The four unquoted shapes the `model` suite checked → written byte for byte as they were
- [x] A quote holding a blank `>` line between two top-level paragraphs, with no list → still written with that blank `>` line

**Not asked** — Any change to what Enter does in a quote or an item, or to tightness.

## Review · 2026-12-08, second round

### A reference definition behind a bare marker is deleted from the file

**Found** — the first answer skipped every `gap` block after a bare marker,
and a reference definition is one: `- a\n\n  [r]: /u\n\n  b [r]\n`, Enter at
the end of `a`, wrote `- a\n-\n  b [r]\n`, and the quoted shape the same.

**Done when**

- [x] `- a`, a blank line, `  [r]: /u`, a blank line, `  b [r]`, Enter at the end of `a`, written and read back → the file still holds `[r]: /u`, `b` links to `/u`, and `b` is in the second item
- [x] The same inside a quote → the same, inside the quote
- [x] A blank `>` line after a bare marker inside a quote → still dropped, so `b` stays in its item
- [x] Every shape in the `model` suite's acceptance for this task → written byte for byte as before

**Not asked** — Any change to Enter, to where definitions are kept, or to tightness.

### An item opening with an empty-text link is taken for a bare marker

**Found** — `modelIsBareMarker` judged the paragraph's text, so `- [](x)\n\n  b\n`
with `b` edited was written `- [](x)\n  zb\n`, its two paragraphs read back
as one, and the quoted form the same.

**Done when**

- [x] `- [](x)`, a blank line, `  b`, with `b` edited → written with the blank line, reads back as two paragraphs in one item
- [x] The same inside a quote → the blank `>` line is still written
- [x] An item's first paragraph holding only a Shift+Enter's break → still joined as a bare marker
- [x] An item's empty first paragraph after Enter → still written as the bare marker with the next block on the next line

**Not asked** — Any change to how an empty-text link is written.

### The record says less is dropped than the code drops

**Found** — the record and `docs/architecture/model.md` said only blank `>`
lines were dropped and that the predicate matched the emitter exactly; the
code dropped every `gap` and judged the text.

**Done when**

- [x] The `## What was done` section and `docs/architecture/model.md` → name exactly which blocks after a bare marker are dropped, and what decides that the paragraph is written bare

**Not asked** — Rewording beyond those two claims.

## Review · 2026-12-08, third round

### An item that opens its parent item is not taken for a bare marker

**Found** — `MODEL_BARE_MARKER` allowed one list marker after `>` prefixes,
but an item opening its parent item writes every enclosing marker on its
first line, so `- - a\n\n    b\n` with `a` deleted was written
`- -\n\n    b\n` and `b` reopened in the outer item.

**Done when**

- [x] `- - a`, a blank line, `    b`, with `a` deleted, written and read back → `b` is in the inner item
- [x] `1. - a`, a blank line, `     b`, with `a` deleted → `b` is in the inner item
- [ ] `- > - a`, `  >`, `  >   b`, Enter at the end of `a` → `b` is in the inner second item, inside the quote — held by [item-opening-item-split.md](item-opening-item-split.md); the same shape emptied rather than split now reads back right, and the `model` suite checks it
- [x] The thirteen shapes in the `model` suite's acceptance, the `[](x)` cases and the quoted blank-line case → written byte for byte as before
- [x] An item whose first line is `- -` followed by a non-empty paragraph → written as before

**Not asked** — The outer-marker fault in `- - a` + Enter, unless it is recorded as its own task (it is: item-opening-item-split.md). Any change to Enter or to tightness.

### `modelJoinBlocks`' doc comment no longer sits on it

**Found** — the bare-marker comment, constant and function were inserted
between `modelJoinBlocks`' doc comment and the function.

**Done when**

- [x] `modelJoinBlocks`' doc comment → directly above `function modelJoinBlocks`, with the bare-marker comment, constant and function placed before that doc comment

**Not asked** — Rewording either comment.

## Review · 2026-12-08, fourth round

### The record says the predicate and the before-state wrongly

**Found** — `## What was done` described the bare marker as a list marker
alone behind any quote prefix, said the nested shape held before the
change, and named none of the third round's work.

**Done when**

- [x] `## What was done` read against `MODEL_BARE_MARKER` and the `model` suite → names list and quote markers as an item opening its parent carries, says all thirteen shapes failed before, and names the third round's work

**Not asked** — Rewording the record beyond those three.

### An item written with its marker alone loses what follows when emptied

**Found** — `-`, `  a`, a blank line, `  b` with `a` deleted is written
`-\n\n  b\n` and `b` leaves the item, and quoted the same, because
`modelItemAffix` counts a paragraph first only when its item opens on the
marker's line. So before this change too; the decision's **Why** claimed
every item.

**Done when**

- [x] The decision's **Why** → names the item opening on its marker's line, and points the marker-alone shape to [marker-alone-item-emptied.md](marker-alone-item-emptied.md), which holds it with two boxes
- [x] `-`, `  a`, a blank line, `  b`, Enter at the end of `a`, through the fuzz's `apply` → written `-\n  a\n-\n  b\n`, a tightness difference only
- [x] `- a`, a blank line, `  b`, `a` deleted, through the fuzz's `apply` → written `-\n  b\n`, a tightness difference only

**Not asked** — Fixing the marker-alone shape here.

## Review · 2026-12-08, fifth round

### The record lists the quoted shapes wrongly

**Found** — `## What was done` said the quoted shapes were the last three of
"a paragraph, one with an item after it, a nested list, a fence", naming a
quoted item-after shape the suite lacks and leaving out the quoted
paragraph it has.

**Done when**

- [x] `## What was done` read against the table in tests/model.test.mjs → names each of the thirteen shapes the table holds, the quoted ones being a paragraph, a nested list, a fence, two paragraphs, an ordered list and a definition, and names no shape the table lacks
- [x] The CHANGELOG entry's "for thirteen shapes" and the rest of `## What was done` → unchanged, since they already match the suite

**Not asked** — Adding a quoted "paragraph with an item after it" shape to the suite to fit the wording, or any other rewording.
