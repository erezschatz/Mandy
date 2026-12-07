# Typed text that holds a newline cannot be saved

## Context

Found on 2026-12-07 by the reader of
[paragraph-joined-into-heading.md](paragraph-joined-into-heading.md)'s change,
and not fixed there: it was already so at `70c8c60`, before that change, and in
every kind of block, not only a heading.

An `insertText` or `insertReplacementText` whose text holds a line ending —
`one`, a newline, `two`, typed at offset 1 of `h x` — goes through
`modelInputWrite` to `modelInlineSplice`, which puts it into a text node as it
stands. Nothing in the tree is a break, so the newline sits inside a leaf's
text, and `modelDocumentMarkdown` then throws "could not escape to a flat
reparse": the document cannot be saved. Seen in a paragraph, a setext heading
and an ATX heading alike. Which real input sends a newline this way is not
measured; a dictation service, an autocorrect or a text-replacement expansion
are the likely ones.

Not started. Nothing is planned yet beyond what the fix must do: such text is
saved, reads back, and leaves an ATX heading on one line.

- [ ] `insertText` with `one`, a newline, `two` into a paragraph, a setext heading and an ATX heading → the document is saved without a throw and reads back, with the ATX heading on one line
