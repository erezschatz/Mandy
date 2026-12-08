# Removing a list item can leave the blocks either side of it reading as one

## Context

Found on 2026-12-08 by the cold reader of
[join-empties-line-opener.md](join-empties-line-opener.md)'s change, in a
sweep of joins, and not caused by it: the code before the change does the
same.

When a join or a deletion removes the last item of a list, the blocks on
either side of that list end up next to each other, and the separator
`modelRemoveBlock` leaves between them can be the list's own, which may hold
no blank line. Blocks that were apart then read as one: `p`, blank, `- b`,
`2. d`, `b` joined onto `p`, is written `pb`, `2. d`, where `2. d` reads as
`pb`'s text; `> - a`, `- - b`, `> c`, joined, is written `> - ab`, `> c`,
where the two quotes read as one. Two lists of the same kind brought
together are [adjacent-lists-merge.md](adjacent-lists-merge.md).

Not started.

- [ ] `p`, blank, `- b`, `2. d`, `b` joined onto `p` → `2. d` reads back as a list after `pb`
- [ ] `> - a`, `- - b`, `> c`, joined → the two quotes read back as two
