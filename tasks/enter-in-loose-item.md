# Enter in a loose item moves its next paragraph out of the list

## Context

Found on 2026-12-07 by the design reader of the write check's stage 2
([write-read-back-check.md](write-read-back-check.md)), and not fixed there:
by that task's plan, each divergence the check finds gets a task of its own.

In a list item holding two paragraphs — `- a`, a blank line, `  b` — press
Enter at the end of `a`. The model makes a new item after `a` and moves `b`
into it, behind an empty paragraph, and the screen shows that. The save writes
`- a\n-\n\n  b\n`: an empty item, then a blank line, then `b`. CommonMark lets
an item begin with at most one blank line, so the empty item ends there, and
`b` reopens as a paragraph outside the list.

No browser spec types this today. The `model` suite reaches it through
`modelInsertParagraph`, the function Enter calls, and pins it: the write
check reports the tightness flip first and the lost paragraph after it, and
that check fails once the fix lands, to come off with it.

Not started. Nothing is planned yet beyond what the fix must do: after Enter
in a loose item, the file reads back with every paragraph in the item it is
drawn in.

- [ ] `- a`, a blank line, `  b`, Enter at the end of `a`, written and read back → `b` is in the item it is drawn in, and the `model` suite's check naming this file is turned into an acceptance
