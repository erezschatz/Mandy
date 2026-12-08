# A new item made inside an item that opens its parent is written with the parent's marker

## Context

Found on 2026-12-08 by the third reader of
[enter-in-loose-item.md](enter-in-loose-item.md)'s change, and not fixed
there: it is so before that change.

An item whose first block is a list writes both markers on its first line:
`- - a` is an outer item opening with an inner one. Enter at the end of `a`
makes a second inner item, and the screen draws it inside the outer item;
but the file writes it `- -`, the outer marker as well as its own, so
`- - a` with Enter is written `- - a\n- -\n` and reopens as two outer items.
`1. - a` writes `1. - a\n2. -\n`, and `- > - a`, an inner list inside a quote
that opens the outer item, writes `- > - a\n- > -\n`. The new item seems to
take the line its parent opens on, `modelItemQuoteOpening`'s and
`modelOpeningChain`'s question, though that is not yet read.

Not started.

- [ ] `- - a`, Enter at the end of `a`, written and read back → two inner items in one outer item
- [ ] `- > - a`, `  >`, `  >   b`, Enter at the end of `a`, written and read back → `b` in the inner second item, inside the quote
