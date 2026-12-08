# An item holding only a link reference definition loses it when renumbered

## Context

Found on 2026-12-08 by the thirteenth reader of
[quote-under-nested-item.md](quote-under-nested-item.md)'s change, and not
caused by it: the code before the change does the same.

`1. a`, `2. [r]: /u`, `a` taken out of its list, writes `a`, a blank line
and `1.` alone: the definition is gone from the file, and every `[x][r]`
in the document loses its destination on the next load. A definition
draws nothing, so the check that a write reads back as drawn does not
see it. The same happens with any pad.

Not started.

- [ ] `1. a`, `2. [r]: /u`, `a` taken out → the definition still in the file, under `1.`
- [ ] the same through Enter on an empty first item above it → the same
