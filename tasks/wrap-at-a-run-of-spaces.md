# A re-wrapped paragraph loses a run of spaces it breaks at

## Context

Found on 2026-12-07 by the write check's first run
([write-read-back-check.md](write-read-back-check.md), stage 1), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own.

An edited paragraph is re-wrapped at the document's width when it is saved.
Where the wrapper breaks at a run of two or more spaces, the whole run becomes
the line ending, and the parser reads a line ending as one space — or, in
plain text, as a soft break with the next line's leading spaces dropped. So a
run of spaces is written as one:

- **In a code span** the spaces are content: `` `*   one` `` comes back as
  `` `* one` ``. The oracle has three: in `tests/fixtures/corpus/claude.md`
  and twice in `tests/fixtures/corpus/rewrite.md`, at 30 columns.
- **In text** the editor draws every space that would collapse as a held
  space (`modelHoldSpaces`), so four spaces typed or read are four on screen,
  and one after the file is reopened. `tests/fixtures/corpus/todo.md` has one,
  `table**,    so`, which diverges at 80 columns as well as 30 — the width a
  document in daily use is commonly written at.

The `model` suite lists each file and width where this is the first
divergence as a known one naming this file.

Not started. Nothing is planned yet beyond what the fix must do: a break
inside a run of spaces keeps what the parser would otherwise drop, or the
wrapper does not break there.

- [ ] A paragraph holding `` `*   one` ``, and one holding `a,    b`, each touched and written at a width that breaks inside the run → `modelVerifyWrite` accepts both, and the known entries naming this file come off the `model` suite's list
