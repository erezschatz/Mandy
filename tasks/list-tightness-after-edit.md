# A list drawn tight or loose reopens the other way after some edits

## Context

Found on 2026-12-07 by the write check's first harness run
([write-read-back-check.md](write-read-back-check.md), stage 2), and not
fixed there: by that task's plan, each divergence the check finds gets a task
of its own.

markdown-it draws a tight list's paragraphs bare and a loose list's inside
`<p>`, and the model draws a paragraph by the token it holds, so the screen
shows whatever tightness that token says. Two edits leave a token saying one
thing while the file reads back as the other, in Chromium, Firefox and WebKit
alike:

- **Blocks pasted into a list item.** In `- x` / `- y`, the caret after `x`,
  paste a paragraph, a quote and a paragraph (`copy-gap.spec.mjs`, "a quote
  pasted into a list item stays in the item"; the heading and gap cases beside
  it are the same). The item's first paragraph, now `xone`, keeps its tight
  list's bare token, while the file writes the item with blank lines inside it,
  which makes the whole list loose: drawn tight, reopened loose.
- **Enter in a heading that opens a list item.** In `- # Title` / `- b`, Enter
  at the heading's end and type `next` (`lists.spec.mjs`, "typing into a
  heading that opens a list item still saves"). The new item's paragraph is
  drawn inside `<p>`, while the file writes `- next` in a tight list: drawn
  loose, reopened tight.

`tests/browser/model-page.mjs` lists both as a known write divergence naming
this file, matched as a paragraph whose tightness alone differs — from any
edit, not only these two, so this task owns every such flip.

Not started. Nothing is planned yet beyond what the fix must do: after an edit
inside a list, every paragraph's token says the tightness the file will read
back.

- [ ] The two shapes above, typed in each of the three engines with the write check on → no write divergence, and the entry naming this file comes off `model-page.mjs`'s known list
