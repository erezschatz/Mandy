# An item written with its marker alone loses what follows when its first paragraph is emptied

## Context

Found on 2026-12-08 by the fourth reader of
[enter-in-loose-item.md](enter-in-loose-item.md)'s change, and not fixed
there: it is so before that change, which does not reach it.

An item may be written with its marker alone on its line and its content on
the next, `-`, `  a`, a blank line, `  b`. Delete `a` and the screen shows
an empty item holding `b`, but the file is written `-\n\n  b\n`: a marker
followed by a blank line ends the item, so `b` reopens as a paragraph after
the list. Quoted, `> -`, `>   a`, `>`, `>   b` is written `> -\n>\n>   b\n`
and loses `b` the same way. The writer's bare-marker join, which
enter-in-loose-item added, does not fire here, because `modelItemAffix`
counts a paragraph as its item's first only when the item opens on the
marker's own line (`leading` empty), and an item written this way does not.

A list whose first item opens with a blank line — its marker alone on its
line, or an empty item — cannot interrupt a paragraph either, at any
number, so a list that comes to start that way straight after a paragraph
in an item reopens as that paragraph's text.
[ordered-list-loses-first-item.md](ordered-list-loses-first-item.md)'s
second reader found two: `- p`, `  1. a`, `  2.`, `     b` with Backspace
at the start of `a`, written `- pa`, `  1.`, `     b`, and Shift+Tab on `a`
in `- x`, `  1. a`, `  2.`, `  3. c`, written `- x`, `- a`, `  1.`, `  3. c`.
Both are so before that change, with `2.`. Its third reader found two
more, `- p`, `  1. a`, `  2.`, `  3. c` with Backspace at the start of `a`,
written `- pa`, `  1.`, `  3. c`, and the same with `a` deleted, written
`- p`, `  1.`, `  3. c`; before that change these did not write text but
stopped the document saving, as an empty item that became a list's head
could not be written at all.

Not started.

- [ ] `-`, `  a`, blank, `  b`, `a` deleted, written and read back → `b` in the same item
- [ ] `> -`, `>   a`, `>`, `>   b`, `a` deleted, written and read back → `b` in the same item, inside the quote
- [ ] `- p`, `  1. a`, `  2.`, `     b`, Backspace at the start of `a`, written and read back → `b` in a list under `pa`
- [ ] `- x`, `  1. a`, `  2.`, `  3. c`, Shift+Tab on `a`, written and read back → the empty item and `c` in a list under `a`
- [ ] `- p`, `  1. a`, `  2.`, `  3. c`, Backspace at the start of `a`, written and read back → the empty item and `c` in a list under `pa`
- [ ] `- p`, `  1. a`, `  2.`, `  3. c`, `a` deleted, written and read back → the empty item and `c` in a list under `p`
