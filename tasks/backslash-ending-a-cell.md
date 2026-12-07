# A backslash at the end of a cell escapes the pipe after it

## Context

Found on 2026-12-07 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md), stage 3), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own. The fuzz (`tests/write-fuzz.test.mjs`) lists it as a known divergence
naming this file, and a run that meets it goes on from the file as written.

In a table written without padding, `|Unit|Mass|`, typing `b\` at the end of
`Unit` writes `|Unitb\|Mass|`: the backslash escapes the pipe, the header row
loses a column, and the whole table reads back as a paragraph. In a padded
table, `| Unit | Mass |`, the space after the backslash keeps it literal, which
is why it took the fuzz's compact table in `tests/fixtures/torture.md` to show.

Not started. Nothing is planned yet beyond what the fix must do: a cell's
trailing backslash is written so it reads back as itself.

- [ ] `|Unit|Mass|` over `|:--|--:|` and `|A|4|`, `b\` typed at the end of `Unit` → what is written reads back as the table with `Unitb\` in its first cell, and the fuzz's known entry naming this file comes off
