# Text pasted or dropped into a code block goes in

## Context

Erez asked for it on 2026-12-28. Ctrl+V, Edit → Paste, Paste without
formatting, Paste markdown and a drop all landed nothing in a fence or an
indented code block, and said nothing: `modelInsertBlocks` and
`modelInlineSplice` refuse a block with no inline tree. The refusal came after
the selection was deleted, and after a dragged word was taken out of where it
was, so both were gone from the document while the screen still showed them.
Seen in Chromium and Firefox, with the engine's own clipboard and mouse.

### The plan (2026-12-28)

1. Where the landing block bears source, the clipboard's plain text goes in
   through `modelSourceSplice` in `modelInputPlainText`, which the paste event,
   the three menu items and a drop all reach. It is never parsed.
2. What is to land is worked out before the selection is deleted, and an edit
   whose landing is refused after it is shown and announced.
3. A drag inside the document asks whether the target can take it before the
   source is taken out.
4. Checks in the `model-input` suite, and a spec with the engine's own clipboard
   and mouse.

### Acceptance

- [x] One line and three lines pasted with Ctrl+V into a fence and an indented code block, at the top level, in an item and in a quote → in the block, each line, in the file, with no save warning
- [x] The same by Edit → Paste, Paste without formatting and Paste markdown → the same, `**` and `#` as they were copied
- [x] A paste over a selected word in code → replaces it, and undo brings the word back
- [x] Formatted text copied from a page and pasted into code → its plain text
- [x] A word dragged from a paragraph into code → moved, in the file once
- [x] A paste with nothing on the clipboard to land, or a drop on what cannot take it → nothing is taken out of the document
- [x] A paste into a paragraph, a list item and a table cell → as before

## Decisions

### 2026-12-28 · A code block takes the clipboard's plain text

**Decision** — plain text, nothing parsed or escaped, whichever paste is asked
for; line endings are made `\n` and a non-breaking space a plain one, as typing
makes it. Whitespace alone may land nothing, by the rules each paste has
elsewhere. A clipboard holding only HTML gives the markdown
that HTML converts to.
**Rejected** — the HTML's markdown first, as elsewhere, which would put `**` and
backslashes into code copied from a page; and refusing an HTML-only clipboard.
**Why** — a code block shows its source, and the plain text is what the reader
saw when copying.

### 2026-12-28 · Text dragged into code goes as its markdown where it has any

**Decision** — words alone land as they are on screen; a range holding a format,
a link, an image or an equation lands as its markdown, `**word**`.
**Rejected** — the text alone always, as a paste gives; and the markdown always,
which put the file's backslashes and references into the code.
**Why** — a drag is a move, so what the text alone leaves out, a link's address
or an equation, would be gone from the document.

### 2026-12-28 · A fence is lengthened when what lands would close it

**Decision** — both its delimiters grow to one longer than the longest line in it
that could close it, whatever its indent, for a paste and a drop (`modelFenceOutgrow`).
**Rejected** — changing the pasted text; and doing it as one types, where the
third backtick would change the fence under the caret.
**Why** — it is how markdown holds a fence in a fence, and a markdown example
pasted into a code block is an ordinary thing to do.

## What was done

2026-12-28: **done and tested**. `modelInputPlainText` lands text in a code block
through `modelSourceSplice`, and the paste event, the menu's three pastes and a
drop from outside reach it; a drag inside the document calls the splice itself. `modelInputPaste` finds its place, which deletes the selection,
only when there is something to land; `modelInputNotLanded` shows the deletion
when the landing is refused after it; a drag is refused before its source is
taken out. The `model`, `model-input`,
`undo`, `write-fuzz`, `save-fidelity` and `self-reproduce` suites pass, and
`code-block-paste.spec.mjs` in Chromium and Firefox with the engine's own
clipboard and mouse. The menu's pastes are called there with the text, not
through the menu's clipboard read, and a drop from another application was not
tried. WebKit does not launch here.

The first reading and the design reading found what the Review below holds. A
paste over a selected word in a table cell, of something a cell cannot hold,
still deletes the word, shown and undoable; it did before, and is in
docs/older-faults.md.

Status: done

Reviewed by: three read-only reader subagents that had not seen the work, one after another, carrying out docs/reviewer.md against the staged diff and this file, and three design readers given the diff and the Context; what the first two of each found is in the Review below, and the third of each found nothing.

## Review · 2026-12-28

The first reader's items and the design reader's, joined where they met.

### Pasted text holding a line of backticks closes the fence it lands in

**Found** — "\n```js\nz\n```" pasted into a "```" fence closed it, and the old closing line opened another that swallowed what followed.

**Done when**

- [x] Such lines pasted by Ctrl+V or any of the menu's three into a "```" fence, at the top level, in an item and in a quote → it reads back as one block holding all of it, what follows stays outside, and no warning
- [x] The same dropped from outside the document → the same
- [x] The same into a "````" or "~~~" fence, or an indented code block → its delimiters unchanged
- [x] "```" pasted after other text on a line → the fence unchanged

**Not asked** — a change to typed backticks, or to the pasted text.

### A word dragged into code brings the file's escapes with it

**Found** — `_id_`, written `\_id\_`, landed as `\_id_`, and `a<b&` as `a&lt;b&amp;`.

**Done when**

- [x] `_id_` and `a<b&` dragged from a paragraph into a fence → as they were on screen
- [x] A bold word dragged into code → `**word**`, by decision
- [x] A bold word dragged into another paragraph → still bold

**Not asked** — a change to drags between paragraphs or into cells.

### The record says more than the code does

**Found** — that nothing is ever deleted without something landing, which a table cell is an exception to; that text lands "as it is", though a non-breaking space becomes a plain one; and that every drop goes through one function.

**Done when**

- [x] The task, the CHANGELOG and docs/architecture/model.md → true on each

**Not asked** — a change to the code for these.

### What the second reading found

**Found** — a line of backticks behind a tab still closed a fence in an item or a quote, where a tab is worth fewer columns; a paste of over 100,000 lines threw after the text was in the document; and four sentences not quite true.

**Done when**

- [x] A line of tab and backticks, and one of a space, a tab and backticks, pasted into a "```" fence in a bullet, a numbered item and a quote → one block holding all of it, what follows stays outside, and no warning
- [x] The same with tildes into a "~~~" fence, and dropped from outside → the same
- [x] A line of code behind a tab, with no backticks → the tab kept and the fence unchanged
- [x] 140,000 lines pasted into a fence, a line of backticks among them → on screen and in the file, the fence lengthened, and undo takes them back
- [x] The CHANGELOG, the comment on `modelInputPaste`, the spec's comment on `load` and the record's list of suites → true

**Not asked** — a limit on what can be pasted, or a change to the pasted text or to typed backticks.
