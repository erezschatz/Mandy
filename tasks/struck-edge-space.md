# A struck space at a strike's edge is written outside it

## Context

Found on 2026-12-07 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md), stage 3), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own. The fuzz (`tests/write-fuzz.test.mjs`) lists it as a known divergence
naming this file, and a run that meets it goes on from the file as written.

`a ~~bc~~ d`, a space typed at the end of `bc`: the space takes the strike,
since typing at a mark's end continues it, and the screen draws the line
through it. The save writes the space outside the delimiters, `~~bc~~ `, by
[typed-flanking-marks.md](typed-flanking-marks.md)'s rule, since a closer after
a space is not a closer, and the space reads back unstruck.

Two decisions meet here and disagree. Typed-flanking-marks moved edge
whitespace out of every mark as something no one can see (D3). The write
check's stage 1 decided that bold and italic on a space are not compared and a
strike through one is, because a strike draws a line through a space. The
state is passing — the next letter typed lands inside the strike and the space
is inside again — and is reached only while typing or by a drag that ends
there.

Undecided, and Erez's call: whether a struck space at a strike's edge is
exempt from the write check as a passing state nobody keeps, or whether the
emitter or the input layer changes so it reads back struck.

- [ ] `a ~~bc~~ d`, a space typed at the end of `bc` → the decision is recorded in this file, and the fuzz's known entry naming this file comes off or the decision says why it stays
