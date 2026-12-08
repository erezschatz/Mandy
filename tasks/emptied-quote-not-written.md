# A quote whose only paragraph is emptied is not written

## Context

Found on 2026-12-08 by the readers of
[quote-opening-item-emptied.md](quote-opening-item-emptied.md)'s change, and
not fixed there: it was so before that change.

An empty paragraph writes nothing, so a quote holding nothing but an emptied
paragraph writes nothing either, and the quote is gone from the file while
the screen still shows it, with the caret in it:

- `> o`, the `o` deleted: the file is empty.
- `- a`, a blank line, `  > o`, the `o` deleted: the file is `- a`, and the
  item's tightness reads back different too.
- `- - > o`, an item opening an item that opens a quote, the `o` deleted: the
  file is empty, both items gone with the quote; with `- next` after it, only
  `- next` is written. Enter at the start of `one` in `- - > one` writes the
  file unchanged. [1.18](1.18-quote-opening-an-item.md) did not read this
  shape, and the change named above reaches only the one it reads, `- > one`.

Not started. Nothing is planned yet beyond what the fix must do: a quote
emptied on screen is still a quote in the file as reopened, and so is every
container around it.

- [ ] `> o`, the `o` deleted → what is written reads back as a quote
- [ ] `- a`, a blank line, `  > o`, the `o` deleted → what is written reads back with the quote in the item, and the item as loose as before
- [ ] `- - > o` with `- next` after it, the `o` deleted → what is written reads back with both items, the quote in the inner one, then `next`
- [ ] `- - > one`, Enter at the start of `one` → what is written reads back with `one` in a quote inside the inner item
