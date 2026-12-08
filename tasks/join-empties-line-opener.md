# A join leaves an outer item with no line when the text opened it too

## Context

Found on 2026-12-08 by the second reader of
[join-leaves-empty-item.md](join-leaves-empty-item.md)'s change, and not
fixed there: that change carries what the item a join empties holds under
the item the text joined, and reaches the item the paragraph opens and one
whose opening quote holds only the paragraph and blank `>` lines, but not
an outer item that the same line opens.

When the paragraph a join takes away is on a line that opens more than one
container — `- - b`, an item opening with an item, or `- > b` whose quote
holds more after `b` — the inner container is left holding the rest, and
the outer item is left with no line of its own. `- a`, `- - b`, `  - c`,
`b` joined onto `a`, is written `- ab`, `  - c`, and the screen draws `c`
under an empty outer item. `- a`, `- > b`, `  > - c`, joined, keeps an item
holding only the quote with `c` in it. `- a`, `- - b`, `    - c`, `  - d`
writes `d` a level from where it is drawn. Before join-leaves-empty-item
none of these carried anything either. Where the text above is in another
quote, join-leaves-empty-item refuses the join of `- - b` rather than leave
the outer item empty, and reaching that item would let it through.

Not started.

- [ ] `- a`, `- - b`, `  - c`, `b` joined onto `a`, written and read back → every leaf where the screen draws it, and no bullet holding nothing of its own
- [ ] `- a`, `- > b`, `  > - c`, joined → read back as drawn
- [ ] `- a`, `- > b`, `  >`, `  > more`, joined → read back as drawn
- [ ] `- a`, `- - b`, `    - c`, `  - d`, joined → `d` reads back at the depth the screen draws it
- [ ] `> q`, blank, `- - b`, `    - c` and `- a`, blank, `> - - b`, `>     - c`, joined → no longer refused, and read back as drawn
