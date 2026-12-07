# Two code spans left touching are written as one

## Context

Found on 2026-12-07 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md), stage 3), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own. The fuzz (`tests/write-fuzz.test.mjs`) lists it as a known divergence
naming this file, and a run that meets it goes on from the file as written.

A deletion that runs from inside one code span to inside the next leaves the
two spans side by side. In `` a `xx` b `yy` c ``, deleting `x b y` leaves two code
spans, `x` and `y`, touching, and the save writes `` a `x``y` c ``: the two
backticks in the middle are read as part of one span, `` x``y ``, with
backticks in it the screen never showed.

Not started. Nothing is planned yet beyond what the fix must do: two touching
code spans read back as what the screen draws — as two, or merged into one
before they are written.

- [ ] `` a `xx` b `yy` c `` with `x b y` deleted → what is written reads back with no backtick in the text, and the fuzz's known entry naming this file comes off
