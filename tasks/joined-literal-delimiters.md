# Delimiters that were text in two blocks pair when the blocks are joined

## Context

Found on 2026-12-07 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md), stage 3), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own. The fuzz (`tests/write-fuzz.test.mjs`) lists it as a known divergence
naming this file, and a run that meets it goes on from the file as written.

`a *b`, a blank line, `c* d`: each `*` is text in its own paragraph, since
neither has a partner there. Backspace at the start of `c* d` joins them, and
the save writes `a *bc* d`, where the two now pair and `bc` reads back
italic. The whole-block pass escapes delimiters the user typed; a delimiter
that came from the file as text keeps its raw spelling, which was only safe in
the block it came from.

Not started. Nothing is planned yet beyond what the fix must do: after a join,
a delimiter that was text is written so it stays text.

- [ ] `a *b`, a blank line, `c* d`, Backspace at the start of `c` → what is written reads back as `a *bc* d` in plain text, and the fuzz's known entry naming this file comes off

## What was done

2026-12-08 — no fix; a second shape recorded, *not started*. The write fuzz
met the same cause reached by typing rather than a join, while
[typed-newline-throws.md](typed-newline-throws.md)'s change was being
measured: in `*b.*c **d e** *f g*`, `x` typed over ` e ` leaves the bold and
the italic touching, written `**dx***f g*`, and that run pairs with the `*`
that was text at the paragraph's start. A delimiter that came from the file
as text keeps its raw spelling, which was safe only among the delimiters
around it when it was read; a join is one way to change them and typing is
another. `tests/write-fuzz.test.mjs` holds a second known entry naming this
file, pinned to that reproduction, and the fix this file asks for — a
delimiter that was text is written so it stays text — clears both.

- [ ] `*b.*c **d e** *f g*`, `x` typed over ` e ` → what is written reads back with `*b.*c` as text, `dx` bold and `f g` italic, and the second known entry naming this file comes off

Reviewed by: a read-only subagent given docs/reviewer.md, 2026-12-08 (typed-newline-throws.md's change)
