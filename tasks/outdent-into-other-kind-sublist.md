# An outdent puts numbered followers into the item's bullet sublist

## Context

Found on 2026-12-08 by the second reader of
[ordered-list-loses-first-item.md](ordered-list-loses-first-item.md)'s
change, and not fixed there: it is so before that change.

Shift+Tab on `1. a` in `- x`, `  1. a`, `     - s`, `  2. b` moves `a` out
to sit after `x` and carries `b`, its follower, in under it.
`modelAdoptItems` puts followers into the item's last child when that is a
list, whatever its kind, so the numbered `b` becomes an item of `a`'s bullet
sublist beside `s`, and is written `2. b` after it. The file then holds a
bullet list and a numbered one starting at 2, where the tree holds one
list of two kinds.

Not started.

- [ ] `- x`, `  1. a`, `     - s`, `  2. b`, Shift+Tab on `a`, written and read back → `s` and `b` in the lists the screen draws under `a`
