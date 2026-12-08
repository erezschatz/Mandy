# An outdent onto a wider number leaves the item's followers outside it

## Context

Found on 2026-12-08 by the eighth reader of
[quote-under-nested-item.md](quote-under-nested-item.md)'s change, and not
caused by it: the code before the change does the same.

Shift+Tab on `b` in `9. a`, `   - b`, `   - c` writes `9. a`, `10. b`,
`   - c`. `b` now takes the number after `a`, two digits where `a` had one,
so its content starts a column further in; `modelAdoptItems` carries `c`
in under `b` but moves only item markers, and `c`'s stays three columns
in, short of `b`'s content, so `c` reads back as a bullet list of its own
after the numbered one rather than under `b`. A follower whose marker
did move would leave a quote or code under it behind for the same reason.

Not started.

- [ ] `9. a`, `   - b`, `   - c`, Shift+Tab on `b` → `c` written under `10. b`, reading back as drawn
- [ ] the same with a quote or a fence under `c` → it moves with `c`, reading back as drawn
