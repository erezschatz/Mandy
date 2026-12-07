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

Not started. Nothing is planned yet beyond what the fix must do: with the
quote's first paragraph empty, the file reads back with the rest of the quote
inside the list item.

- [ ] `- > one`, Enter at the start of `one` → what is written reads back with `one` in a quote inside the list item
- [ ] `- > o`, a quoted blank line, `  > ne`, the `o` deleted → what is written reads back with `ne` in a quote inside the list item, and the fuzz's known entry naming this file comes off
