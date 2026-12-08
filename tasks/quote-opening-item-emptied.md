# A quote that opens a list item loses the item once its first paragraph is empty

## Context

Found on 2026-12-07 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md)), once
[paragraph-joined-into-heading.md](paragraph-joined-into-heading.md)'s fix let
its runs go further, and not fixed there: each divergence the check finds gets
a task of its own. The fuzz (`tests/write-fuzz.test.mjs`) lists it as a known
divergence naming this file.

A list item that opens with a quote, `- > one`, has the item's marker on the
quote's first line, which [1.18](1.18-quote-opening-an-item.md) taught the
emitter to write. When the quote's first paragraph is empty, the file cannot
hold it and writes nothing for it, and the marker goes with it: what follows
reads back as a quote outside any list. Two ways the fuzz gets there:

- `- > one`, Enter at the start of `one`: the quote now opens with an empty
  paragraph, and the save writes `  > one`.
- `- > one`, Enter after `o`, then `o` deleted: the same, `  > ne`.

Asked by Erez on 2026-12-08 to be fixed.

### The plan

Written after the fix was tried, not before it as the project asks: the
first attempt was the fix, and this records it.

One stage, in `front/model.js`. The emitter's rule that an empty paragraph
writes nothing already has one exception, an item's own first paragraph,
because its marker is the item. The paragraph a quote opens its item on is
the same case one level in: `modelOpeningChain` puts the item's marker on its
first line. So an empty paragraph whose first line is that line writes it,
the bare `- >`, and what follows is written as it is beside any other
paragraph in the quote. `modelOpeningChain` already says which paragraph
that is: the one whose first line it gives the marker. Checks: the `model` suite for
Enter at the start, in a quoted item, in an item with more after it, and the
text deleted, each reading back; an empty paragraph anywhere else still
writing nothing; two Playwright cases in `blockquote.spec.mjs`; the fuzz's
entry for this file comes off.

- [x] `- > one`, Enter at the start of `one` → what is written reads back with `one` in a quote inside the list item
- [x] `- > o`, a quoted blank line, `  > ne`, the `o` deleted → what is written reads back with `ne` in a quote inside the list item, and the fuzz's known entry naming this file comes off

## Decisions

### 2026-12-08 · The empty paragraph that opens an item through a quote writes its line

**Decision** — an empty paragraph writes nothing, except one whose first line is the line a quote opens its item on, which writes the bare `- >`, the marker and the quote's `>`.
**Rejected** — moving the marker onto the first line the item writes, which a gap block's own bytes write before the paragraph after it, so it would have had to be done after the item was assembled, rewriting bytes another function wrote; dropping the empty paragraph from the model, which takes away the caret's place; writing the bare `- >` without the quoted blank line after it, `- >` then `  > one`, which reopens the same and would need the joiner to tell this paragraph's separator from every other empty paragraph's.
**Why** — an item's own empty first paragraph is already written as its bare marker for the same reason, so this is that rule one level in, and the file then reads back with the quote inside its item. The blank line after it is the separator any written paragraph in a quote has, kept so the joiner keeps one rule.

## Review · 2026-12-08

A reviewer under [docs/reviewer.md](../docs/reviewer.md) read the staged change
and found both boxes holding through the input layer, for `1. > one`, a tab
after the marker, `- > > one`, `> - > one`, a nested item, two Enters, and the
written file reopened and edited. A design reader, given the diff and the
Context, found the design sound. What they found, and what answers each:

### An item that opens an item that opens a quote loses everything once the quote is emptied

**Found** — `- - > o` with the `o` deleted writes nothing, both items and the
quote gone, as it did at `7011dbf`; Enter at the start of `- - > one` leaves
the file unchanged. The design reader found the same root for `> o` and for a
quote under `- a`: an emptied quote that opens no item is not written.
Answered by a task of its own, which holds these cases as its boxes; 1.18 did
not read this shape, and the root is not this task's.

**Done when**

- [x] `- - > o` emptied, `- - > o` with `- next` after it emptied, `- - > one` with Enter at its start → each the acceptance box of [emptied-quote-not-written.md](emptied-quote-not-written.md)
- [x] `- > one`, `- a` then `  - > one`, `1. > one`, `> - > one` with their first paragraph emptied → `- >` first and reading back inside the item, as now

**Not asked** — reading `- > - x`; how a non-empty `- - > one` is written.

### The new helper split `modelOpeningChain` from its doc comment, and worked the same line out twice

**Found** — `modelOpensItemThroughQuote` sat between `modelOpeningChain`'s doc
comment and the function, and `modelEmitLeaf` asked `modelOpeningChain` once
through it and once more for the line; the comment beside the changed line
still named one exception. Answered by the change: the helper is gone,
`modelEmitLeaf` works the opening line out once and uses it for both, and the
comment names both exceptions.

**Done when**

- [x] `modelOpeningChain` → directly preceded by its own doc comment
- [x] `modelEmitLeaf` → asks `modelOpeningChain` once per block, and its comment names both exceptions

**Not asked** — rewording either comment.

### The decision did not say why the quoted blank line after the bare `- >` is kept

**Found** — Enter at the start writes `- >`, `  >`, `  > one` where `- >`,
`  > one` reopens the same, and the decision's second rejection read as if it
were about that line. Answered by the decision, reworded.

**Done when**

- [x] the decision → names writing `- >` without the blank line as rejected, and says why it is kept

**Not asked** — changing the joiner.

### A reopened file's gap block holds the marker, and Backspace there was not driven

**Found** — after reopening, the marker sits in a gap block, and no check
pressed Backspace at the start of `one` there. Answered by a Playwright case,
which shows it keeps the file as it is in all three engines.

**Done when**

- [x] `- >`, `  >`, `  > one`, `- next` opened, Backspace at the start of `one` → two items, the quote in the first, the file unchanged

**Not asked** — any change to what Backspace does there.

### The Safari recipe did not say what the reopened quote shows above `one`

**Found** — the recipe's reopen step did not say whether the empty line is
still there. Answered by the change.

**Done when**

- [x] the recipe's reopen step → states that an empty quoted line stands above `one`, as before the save

**Not asked** — keeping the empty paragraph as a paragraph across a reopen.

These answers — the helper folded into `modelEmitLeaf`, which writes the same
bytes, a Playwright case, the decision's wording and a new task file — were
not given a second reading; `npm test` and `blockquote.spec.mjs` in three
engines pass after them, and the whole Playwright run passed before the
helper was folded in.

## What was done

2026-12-08, the one stage. **Done and tested**: `npm test`, and the whole
Playwright run in Chromium, Firefox and WebKit.

- `modelEmitLeaf` works out the paragraph's opening line once, from
  `modelOpeningChain`, and lets an empty paragraph write it when it carries
  the item's marker; `docs/architecture/model.md` says so beside the TODO
  1.18 rule.
- **Checks.** The `model` suite: Enter at the start of `- > one`, of
  `> - > one`, and of an item with a second paragraph after the quote, and the
  text of `- > o` deleted, each writing `- >` first and reading back; all four
  fail against `7011dbf`'s `model.js`. An emptied later paragraph in the quote
  and an emptied paragraph in a quote that opens nothing write as before.
  `blockquote.spec.mjs`, in three engines: Enter at the start of the quote's
  first paragraph, Backspace emptying it, and Backspace at the start of the
  file such an edit writes, reopened, which keeps it as it is.
- **The fuzz.** This file's known entry is off, and the fuzz passes without it.
- **Found alongside**: a quote whose only paragraph is emptied is not
  written, in any container, and with `- - > o` takes both items with it; it
  was so before this change, and is its own task,
  [emptied-quote-not-written.md](emptied-quote-not-written.md).

**What no suite reaches**, for Erez: Safari as shipped and a real document.
In Safari, open a file holding `- > one` and `- next` on the next line. **Put
the caret at the start of `one` and press Enter.** *An empty line opens the
quote and `one` is under it, still in the first bullet.* **Save As a scratch
file and diff it, then reopen the scratch file.** *It holds `- >`, a line
`  >`, then `  > one`, and reopens with the quote inside the first bullet,
an empty quoted line above `one` as before the save.*

Reviewed by: a general-purpose subagent under docs/reviewer.md that had not seen the work, and a design reader (a general-purpose subagent given the staged diff and the Context)
