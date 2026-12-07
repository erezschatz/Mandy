# An ordered list whose first item is joined away reads back starting later

## Context

Found on 2026-12-07 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md), stage 3), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own. The fuzz (`tests/write-fuzz.test.mjs`) lists it as a known divergence
naming this file, and a run that meets it goes on from the file as written.

Backspace at the start of an ordered list's first item joins it into the
paragraph above. The rest of the list keeps its start in the tree, but each
item is written with the number it was read with, so the file says otherwise:

- `p`, a blank line, `1. a`, `2. b`: Backspace before `a` writes `pa`, a
  blank line, `2. b`, which reads back as a list starting at 2;
- inside an item, `- p`, `  1. a`, `  2. b`: the same writes `  2. b` on the
  line straight after `- pa`, and an ordered list not starting at 1 cannot
  interrupt a paragraph, so `2. b` reads back as text continuing `pa`, and
  the list is gone.

Not started. Nothing is planned yet beyond what the fix must do: the list's
first written number is its start, and a list after a paragraph in an item
reads back as a list.

- [ ] `p`, a blank line, `1. a`, `2. b`, Backspace at the start of `a` → what is written reads back as the list the screen draws, starting where the tree says
- [ ] `- p`, `  1. a`, `  2. b`, Backspace at the start of `a` → what is written reads back with `b` in a list, and the fuzz's known entry naming this file comes off
