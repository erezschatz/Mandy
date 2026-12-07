# Two lists parted by a paragraph merge when the paragraph is joined away

## Context

Found on 2026-12-07 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md), stage 3), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own. The fuzz (`tests/write-fuzz.test.mjs`) lists it as a known divergence
naming this file, and a run that meets it goes on from the file as written.

`- a`, a blank line, `p`, a blank line, `- b`: Backspace at the start of `p`
joins it into `a`, and the tree keeps two lists, each of one item. The save
writes `- ap`, a blank line, `- b`, and two lists with the same marker parted
only by a blank line are one list, loose, so `b` reads back as the second item
of the first list and both items gain the space of a loose list.

Not started. Nothing is planned yet beyond what the fix must do: either the
two lists are written so they read back as two, or the join merges them in the
tree and the screen draws one list.

- [ ] `- a`, `p`, `- b` parted by blank lines, Backspace at the start of `p` → what is written reads back as the lists the screen draws, and the fuzz's known entry naming this file comes off
