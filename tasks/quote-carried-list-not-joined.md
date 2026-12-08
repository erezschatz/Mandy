# A list carried by a join inside a quote is not joined to the list beside it

## Context

Found on 2026-12-08 by the ninth reader of
[quote-under-nested-item.md](quote-under-nested-item.md)'s change, and not
caused by it: the code before the change does the same.

`> - a`, `>`, `>   9. x`, `> - b`, `>`, `>   1. z`, `b` joined onto `a`:
`b`'s numbered list is carried under `ab` beside `a`'s, but the model keeps
two lists, starting at 9 and at 1, where the file reads one list starting
at 9. Outside a quote the two are joined and the write reads back.

Not started.

- [ ] that shape, `b` joined onto `a` → one list under `ab`, starting at 9, reading back as drawn
- [ ] the same outside a quote → unchanged
