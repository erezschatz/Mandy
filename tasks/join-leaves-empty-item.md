# An item joined into the one above leaves its nested list behind a missing marker

## Context

Found on 2026-12-07 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md), stage 3), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own. The fuzz (`tests/write-fuzz.test.mjs`) lists it as a known divergence
naming this file, and a run that meets it goes on from the file as written.

Backspace at the start of a list item that holds a nested list joins its
paragraph into the item above and leaves the item in the tree with only its
nested list. `- a`, `  - b`, `    - c`: Backspace before `b` gives `ab` and an
item with no paragraph holding `c`'s list, and the save writes `- ab` and
`    - c` with no marker for the emptied item, so `c` reads back one level up.
The same happens at the top level, where the emptied item's nested list moves
into the item above it.

Not started. Nothing is planned yet beyond what the fix must do: after the
join, the file reads back with every item where the screen draws it — either
the emptied item is written with its marker, or the join moves its nested list
into the item above, and the screen draws that.

- [ ] `- a`, `  - b`, `    - c`, Backspace at the start of `b` → what is written reads back with `c` at the depth the screen draws it, and the fuzz's known entry naming this file comes off
