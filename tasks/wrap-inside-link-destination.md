# A re-wrapped paragraph breaks inside a link's angle-bracket destination

## Context

Found on 2026-12-07 by the write check's first run
([write-read-back-check.md](write-read-back-check.md), stage 1), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own.

An edited paragraph is re-wrapped at the document's width when it is saved.
The wrapper breaks lines at spaces, and a link destination written in angle
brackets may hold one: `[link](<https://example.org/a file.pdf>)`. When the
break falls on that space, the file holds `<https://example.org/a` on one line
and `file.pdf>)` on the next, and an angle-bracket destination cannot hold a
line ending, so the parser reads the whole link back as plain text. The screen
shows a link; the reopened file shows `[link](<https://example.org/a file.pdf>)`
as text.

To reproduce in the `model` suite's terms: parse
`Some words before a [link](<https://example.org/a file.pdf>) and after.`,
touch the paragraph, and write it at width 30. `tests/fixtures/torture.md`
re-wrapped at 30 columns with every leaf touched diverges here first, and the
`model` suite lists that as a known divergence naming this file.

Not started. Nothing is planned yet beyond what the fix must do: a line break
is never written inside a link destination, or a title, that cannot hold one.

- [ ] A paragraph holding `[link](<https://example.org/a file.pdf>)`, touched and written at a width that would break on its space → `modelVerifyWrite` accepts it, and the known entry for `torture.md@30` comes off the `model` suite's list
