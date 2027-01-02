# A mark applied from inside a word across another mark's end is not written

## Context

Found on 2026-12-08 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md), stage 3), once
[typed-newline-throws.md](typed-newline-throws.md)'s change added a section
to `tests/fixtures/hand-check.md` and moved where the run's edits land. Not
fixed there: it is so before that change. The fuzz
(`tests/write-fuzz.test.mjs`) lists it as a known divergence naming this
file.

`**xy b** T`, `y b T` selected — from inside the bold word `xy`, across the
bold's end, into plain text — and Italic applied: the tree marks the
selection italic and the screen draws it so, but the file is written
unchanged, `**xy b** T`, and reopens with no italic. The same selection
starting at a word's start, `**x bar.** The` over `bar. Th`, is written
`**x _bar._** *Th*e` and reads back. Where the format command's result is
judged and why this one is neither written nor refused is not yet read.


- [x] `**xy b** T`, Italic over `y b T` → what is written reads back with that text italic, or the command is refused and the tree and screen are left as they were
- [x] The fuzz's known entry naming this file → comes off, and the full run still passes

## What was done

Mended by [struck-edge-space.md](struck-edge-space.md): the format commands are now
judged by the write check's own comparison, which sees that the first spelling does not
read back, and the command goes on to one that does. `**xy b** T` with Italic over
`y b T` is written `**x*y b*** _T_`. The fuzz's known entry is gone.

Status: done
Reviewed by: unities:validator, the third and fourth readings of struck-edge-space.md
