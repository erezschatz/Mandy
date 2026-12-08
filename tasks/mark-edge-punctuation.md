# Punctuation at a mark's edge against a letter outside it loses the mark

## Context

Found on 2026-12-07 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md), stage 3), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own. The fuzz (`tests/write-fuzz.test.mjs`) lists it as a known divergence
naming this file, and a run that meets it goes on from the file as written.

Recorded as open in [typed-flanking-marks.md](typed-flanking-marks.md), which
decided to leave it; it has a task of its own now that the fuzz lists it, and
the fuzz reaches it more often by joining blocks than by typing. `a *b.*`, a
blank line, `c`: Backspace at the start of `c` writes `a *b.*c`, where a
closing `*` with punctuation inside and a letter outside cannot close, so the
mark reads back as two literal asterisks. No delimiter can spell it.

A run of the fuzz over `tests/fixtures/format-check.md`, which the committed
fuzz leaves out for time, found two more shapes of it: an italic closing after
a full stop with a bold opening straight after it, written `right.***Select`,
whose `***` can open but not close; and a letter dropped by a drag between two
halves of a code span inside an italic, written `` `[mode`*p*`l]` `` with the
italic around it, where the `*` beside each backtick cannot act.

Not started. Nothing is planned yet beyond what the fix must do: such a mark
is written so it reads back — by moving the punctuation out of the mark, or
otherwise — or the edit that makes it is decided as left, with the fuzz's
entry kept and saying so.

- [ ] `a *b.*`, a blank line, `c`, Backspace at the start of `c` → what is written reads back with `b` italic and no asterisk drawn, and the fuzz's known entry naming this file comes off

## What was done

2026-12-08 — no fix; a second shape recorded, *not started*. The write fuzz
met this fault by a join with a mark later in the paragraph, while
[typed-newline-throws.md](typed-newline-throws.md)'s change was being
measured: `*b.*`, a blank line, `5 x*y*`, joined, writes `*b.*5 x*y*`, where
the closer after `.` cannot close against `5` and pairs with the later mark,
so `5 x` reads back italic. `tests/write-fuzz.test.mjs` now holds a second
known entry naming this file, pinned to that reproduction. The fix this file
asks for must clear both entries.

- [ ] `*b.*`, a blank line, `5 x*y*`, joined → what is written reads back with `b.` italic and `5 x` plain, and the second known entry naming this file comes off

Reviewed by: a read-only subagent given docs/reviewer.md, 2026-12-08 (typed-newline-throws.md's change)
