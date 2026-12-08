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

Not started.

- [ ] `-`, `  a`, blank, `  b`, `a` deleted, written and read back → `b` in the same item
- [ ] `> -`, `>   a`, `>`, `>   b`, `a` deleted, written and read back → `b` in the same item, inside the quote
