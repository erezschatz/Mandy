# What only Safari can show — the pass before 1.0

This file is the protocol and the document it runs on, in one, the way
`hand-check.md` is. It collects every check whose real verification is Safari
as shipped, which is not run by hand until stage 5 of the editing-core
rewrite, the last before 1.0 (docs/REWRITE.md). Playwright's WebKit has run
each of these by machine already; what is left is what only the shipping
Safari, its own input methods and a real keyboard can show. A check is added
here when a change asks for one, rather than asked of anyone at the time.

**Bold** is what you do; *italics* is what should happen. Each section names
the task file it came from, so a result can be written there, and the stage 5
line in docs/REWRITE.md records the pass as a whole.

## Before you start

**In Safari, with the server running (`npm run serve`), open
`http://localhost:9130`.** **Open the Web Inspector's console and run
`modelVerifySetEnabled(true)`.** *It answers `undefined` and prints nothing
else.* Throughout, *the console stays empty*: a
`[model] render diverged from the model` warning is a failure, and so is any
red error.

**File → Open… this file (`tests/fixtures/safari-check.md`).** *It opens.*

Never save over this file. Every section that saves uses File → Save As… to a
scratch file outside the repository, such as `~/safari-check-scratch.md`, and
compares it with this one:

```bash
diff tests/fixtures/safari-check.md ~/safari-check-scratch.md
```

To start again, File → Reload from disk, and discard.

## 1. A heading stays on one line, and Shift+Enter is a line break

From tasks/paragraph-joined-into-heading.md. Start from a fresh copy:
**File → Reload from disk, and discard.**

### A heading for the check

A paragraph written over
two lines, to join onto the heading above.

- item

```
code
```

**Put the caret at the start of `A paragraph` and press Backspace.** *The
heading holds the whole paragraph on one line, with a space where its first
line ended.*

**Press Shift+Enter in the heading.** *Nothing happens; the caret stays
where it was.*

**Press Shift+Enter after `item` and type `x`.** *`x` is on a second line of
the same bullet, with no new bullet.*

**Press Shift+Enter after `code` and type `y`.** *`y` is a new line inside
the code block.*

**File → Save As… to the scratch file, and run the `diff`.** *The heading
line reads `### A heading for the checkA paragraph written over two lines, to
join onto the heading above.` on one line; the item reads `- item` with two
spaces at the end, then `  x`; the code block holds `code` and then `y`.*

## 2. An input method's committing key

From tasks/paragraph-joined-into-heading.md. Needs a Japanese or Chinese
input source in System Settings → Keyboard → Input Sources. Start from a
fresh copy: **File → Reload from disk, and discard.**

A line to type into.

**Click after `into`, before the full stop, switch to the Japanese or Chinese input
source, type a word, and commit the candidate with Shift+Enter** (if the input
source accepts it) **or with Enter.** *The word is committed, and no line
break or new paragraph follows it.* **Switch back to your usual input source.**

## 3. A quote that opens a list item, its first line emptied

From tasks/quote-opening-item-emptied.md. Start from a fresh copy:
**File → Reload from disk, and discard.**

- > one
- next

**Put the caret at the start of `one` and press Enter.** *An empty line opens
the quote, and `one` is under it, still in the first bullet.*

**File → Save As… to the scratch file, then File → Open… it.** *The quote
is still inside the first bullet, holding `one`, with no empty line above it:
the file cannot hold an empty paragraph, and reopens without it.*
**Run the `diff`.** *The item reads `- >`, then `  >`, then `  > one`.*

## 4. Text copied from a web page keeps its spaces

From tasks/pasted-space-in-its-own-tag.md. Start from a fresh copy:
**File → Reload from disk, and discard.**

A line to paste after.

**In another Safari tab, open a web page with a bold word or a link inside a
sentence, such as a Wikipedia article, select that sentence and press Cmd+C.
Back in Mandy, click at the end of `A line to paste after.`, press Enter and
Cmd+V.** *The sentence is there with a space on each side of every bold word
and link that had one on the page.*

## 5. An accent over a selection that spans two paragraphs

From tasks/typing-over-blocks.md. Start from a fresh copy:
**File → Reload from disk, and discard.**

The first of two lines.

And the second of them.

**Click right after `first`, Shift+click right after `second`, press Option+E and
then E.** *The two lines are one: `The firsté of them.`* **Press Cmd+Z once.** *Both lines are back.* **Make the
same selection, switch to the Japanese or Chinese input source, type a word and
commit it.** *The word stands where the selection was, in one line, and the line
under it is gone.* **Switch back to your usual input source.**

**File → Save As… to the scratch file, then File → Open… it.** *It reads as it did
on screen.*

## What to send back

The Safari version, and for each section whether every italic line held. For
a failure, which line did not hold, what happened instead, and any `diff`
output or console line — only the part that shows the failure.
