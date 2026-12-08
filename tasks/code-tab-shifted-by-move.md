# A move outside a quote changes a code line whose indent holds a tab

## Context

Found on 2026-12-08 by the fourth reader of
[quote-under-nested-item.md](quote-under-nested-item.md)'s change, and not
caused by it: the code before the change does the same. That change fixed
the same fault behind a quote's `>`, where its own shift runs; outside any
quote the move goes through `modelShiftSource`, which paste uses too, and
a tab-marked item pasted somewhere depends on how it moves a tab, so it
was left for a change of its own.

Tab on `b` in `- a`, `- b`, `  ` and a fence, `  \tx`, writes the code
line with a whole tab added in front of its indent, `\t  \tx`, and the
code reads back as `  \tx`: the move changed what the code says. On a code
line the indent past its block's own is the code's text.

Inside a quote the same move is refused instead, since
quote-under-nested-item.md: Erez chose on 2026-12-08 that a move carrying
a code block in a quote whose lines hold a tab in their indent does
nothing, after six readings found shapes — a tab after the `>`, a second
`>`, code text starting with `>`, a tab-padded marker — where the parser
places the code's container column differently from any count tried.
Moving those properly is this task's too, and lifting that refusal with it.

Not started.

- [ ] `- a`, `- b`, `  ` and a fence holding `  \tx`, Tab on `b` → the fence inside `b`, its text `\tx`, reading back as drawn but for tightness
- [ ] the same, Tab then Shift+Tab → written back byte for byte
- [ ] every paste check with a tab-marked item → unchanged
- [ ] `- a`, `-\tb`, blank, `\t` and a fence holding `\t\tx`, Tab on `b` → the fence inside `b`, its text `\tx`
- [ ] the moves the `model` suite checks as doing nothing (a quoted fence with a tab in its code, behind `>\t`, behind two `>`, code starting with a tab and `>`) → moved, the code's text unchanged, reading back as drawn
