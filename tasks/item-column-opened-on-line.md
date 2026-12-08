# Code that reads an item's indent as its column misplaces an item opened on its parent's line

## Context

Found on 2026-12-08 by the design reader of
[join-empties-line-opener.md](join-empties-line-opener.md)'s change.

An item opened on its parent item's line (`- - b`) records its marker and
content indent from after the parent's marker, so its `contentIndent` is
counted from the parent's content column, where every other item's is the
column itself. `modelItemColumn` gives the column for both, and the join
asks it; other code reads `modelIndentColumn(item.contentIndent)` as the
column and is off by the parent's for such an item: the Tab shift
(`modelIndentItem`'s columns), outdent's lift, `modelAdoptBlocks` landing a
paste under an item, and making a list under an item from its
`contentIndent`. [item-opening-item-split.md](item-opening-item-split.md)
may be one symptom.

Not started.

- [ ] `- - b`, `    - c`, Tab on `c` → written at the column the screen draws, reading back as drawn
- [ ] `- - b`, `    - c`, `      - d`, Shift+Tab on `d` → the same
- [ ] a list pasted at the end of `b` in `- - b` → lands under `b`, reading back as drawn
- [ ] each reader of an item's indent as its column found by a search for `contentIndent` → asks `modelItemColumn`, or says why not
