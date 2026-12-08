# An item lifted out of a list inside a quote writes its blank `>` line twice

## Context

Found on 2026-12-08 by the reader of
[quote-under-nested-item.md](quote-under-nested-item.md)'s change, and not
caused by it: the code before the change does the same.

When an item inside a quote is joined into a paragraph above it, or taken
out of its list, the blocks lifted with it get a doubled blank `>` line in
front of them, and what is written does not read back as drawn. `> p`,
`>`, `> - b`, `>`, `>   c`, `b` joined onto `p`, is written `> pb`, `>`,
`>`, `> c`; `> - b`, `>`, `>   ` and a fence, `b` taken out of its list, is
written with three blank `>` lines between `b` and the fence.

Not started.

- [ ] `> p`, `>`, `> - b`, `>`, `>   c`, `b` joined onto `p` → written `> pb`, `>`, `> c`, reading back as drawn
- [ ] `> - b`, `>`, `>   ` and a fence, `b` taken out of its list → written with one `>` line between `b` and the fence, reading back as drawn
- [ ] the same shapes outside a quote → unchanged
