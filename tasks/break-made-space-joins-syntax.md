# Text a line break held apart can read as syntax once the break is a space

## Context

Found on 2026-12-07 while answering the readers of
[paragraph-joined-into-heading.md](paragraph-joined-into-heading.md)'s change,
and not fixed there.

An ATX heading is one line, so a soft or hard break that lands in one becomes
a space. The text on either side keeps the bytes it was written with, which
were written for a line ending between them, and side by side they can read
as something else. `![a\` over `b] c`, with a definition `[a b]: u`, is a
paragraph of text holding a backslash hard break: the label `a\⏎b` names no
definition. Joined onto `# h`, or made a heading, it is written `# h![a b] c`,
and reopens as an image linked to `u`.

The same family as [joined-literal-delimiters.md](joined-literal-delimiters.md):
bytes written to sit apart, put side by side. Writing the text either side of
the break afresh, so the emitter's escape pass judges it, was tried and taken
back: the escape pass writes only the escapes a block needs, so every escape
already written in that text was lost, `foo\_bar` becoming `foo_bar` under
Format → Heading. A fix keeps the bytes that read the same and escapes only
what the space would join.

Not started.

- [ ] `![a\` over `b] c` with `[a b]: u`, joined onto `# h` or made Heading 1 → written so that it reads back as text, with `foo\_bar` beside a break still written `foo\_bar`
