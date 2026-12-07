# A line break at the very start of a block is not kept by the file

## Context

Found on 2026-12-07 while answering the design reader of
[paragraph-joined-into-heading.md](paragraph-joined-into-heading.md)'s change,
and not fixed there.

Shift+Enter at the start of a block puts a hard break before its first
character. The screen draws a blank first line, but markdown cannot write a
break there: a block's leading whitespace is not content, so the file holds
the block without it and it reopens without the blank line. `- a`, Enter, then
Shift+Enter in the empty item and `x` typed: the screen shows the item with
`x` on its second line, and the file writes `- x`. Chromium and Firefox did
this before that change, since they always sent Shift+Enter as a line break;
WebKit does it now that Shift+Enter is taken at its keydown, where before it
left the list. The write check does not report it, because a break is not
among what it compares.

Not started. Nothing is planned yet beyond what the fix must do: the screen
and the file agree about a block that begins with a line break.

- [ ] `- a`, Enter, Shift+Enter in the empty item, `x` typed → the screen and the file as reopened show the same item
- [ ] Shift+Enter at the start of a paragraph, then typing → the screen and the file as reopened show the same paragraph
