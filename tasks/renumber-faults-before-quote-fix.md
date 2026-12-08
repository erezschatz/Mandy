# Five ways renumbering a list writes what does not read back

## Context

Found on 2026-12-08 by the tenth reader of
[quote-under-nested-item.md](quote-under-nested-item.md)'s change, and not
caused by it: the code before the change does each the same, with or
without a tab in the document.

- **The join's delimiter.** A list carried by a join and renumbered takes
  its delimiter from the document's first ordered list, not the list it
  joins: `1) o`, blank, `k`, blank, `1. a`, `   1. p`, blank, `   s`,
  `2. q`, blank, `   7. y`, `s` to `q` deleted, writes `   2) y`, which
  reads as a second list starting at 2.
- **A marker alone under a paragraph.** `p`, `1. a`, `10.`, a fence four
  columns in, `a` removed, writes `1.` alone under `p`; an item whose
  first line is blank cannot interrupt a paragraph, so it reads as `p 1.`.
- **An item whose text is indented code.** `> > 9. a`, `> > 10.\t   b`,
  `a` taken out, leaves the file as it was while the model starts the list
  at 9.

- **A marker alone narrowed.** `1. a`, `100.`, `    c`, `a` taken out,
  writes `1.` over `    c`, and `c`, indented code beside the list, reads
  back as the item's paragraph; the same with a fence and in a quote.
  Found by the eleventh reader.
- **An item opening with a fence.** `10. a`, `20. ```, `    x`, `    ```,
  `a` taken out, leaves `20.` in the file while the model starts the list
  at 10. Found by the twelfth reader.

Not started.

- [ ] the join shape → `2. y`, read back as an item of `p`'s list
- [ ] the marker-alone shape → written so it reads back as a list under `p`
- [ ] the indented-code shape → the screen and the file number the list the same
- [ ] the marker-alone narrowed shape → `c` still indented code beside the list, reading back as drawn
- [ ] the fence-opening shape → the screen and the file number the list the same
