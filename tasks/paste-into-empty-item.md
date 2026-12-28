# Text pasted or dropped into an empty list item goes in

## Context

Erez asked for it on 2026-12-28. A paste into an empty bullet or numbered item
did nothing and said nothing, and a word dragged onto one was refused. An empty
item is a block with no paragraph in it, so there is nothing for a paste to land
in; typing there works because `modelInputWrite` gives it one first
(`modelInputRetarget`).

### The plan (2026-12-28)

1. Paste, the menu's three and a drop find their place through one function that
   gives an empty item its paragraph as typing does, once there is something to
   land.
2. A spec with the engine's own clipboard and mouse.

### Acceptance

- [x] A word, two lines and two paragraphs pasted with Ctrl+V into an empty bullet, numbered item and bullet in a quote → in that item, in the file, with no save warning, and undo empties it
- [x] The same by Edit → Paste, Paste without formatting and Paste markdown → in that item
- [x] A word dragged from a paragraph onto an empty item → moved there, in the file once
- [x] A paste with nothing on the clipboard, in an empty item → the document unchanged
- [x] A paste into an item that has text → as before

## Decisions

### 2026-12-28 · Whitespace pasted into an empty item is an edit

**Decision** — a space or a line break pasted there by Ctrl+V or Paste without
formatting counts as one, though nothing of it shows: the item's `- ` is written
as `-`, and undo brings it back.
**Rejected** — asking whether the text is only whitespace before the item is
given its paragraph.
**Why** — a space typed there does the same, and typing is the measure of what an
empty item does. Nothing a reader sees is lost.

## What was done

2026-12-28: **done and tested**. `modelInputFilled` gives an empty item its
paragraph through `modelInputRetarget`, for `modelInputCollapsed`, which the
paste event and the menu's three ask, and for a drop; a drag inside the document
asks it only when there is something to land. The `model-input` and `undo` suites
pass, and `empty-item-paste.spec.mjs`, `code-block-paste.spec.mjs` and
`drag-move.spec.mjs` in Chromium and Firefox. The menu's pastes are called there
with the text, not through the menu's clipboard read, and a drop from another
application was not tried. WebKit does not launch here.

Status: done

Reviewed by: two read-only reader subagents that had not seen the work, one after the other, carrying out docs/reviewer.md against the staged diff and this file, and a design reader given the diff and the Context; what the design reader found is in the Review below, and the first reader found nothing.

## Review · 2026-12-28

### Whitespace pasted into an empty item edits the document

**Found** — by the design reader: a space or a line break pasted there takes the marker's trailing space and is announced as an edit, where it did nothing before; and the acceptance box on nothing to land did not say which nothing.

**Done when**

- [x] The decision above → true of Ctrl+V and of Paste without formatting, and of a typed space
- [x] The acceptance box → names the empty clipboard

**Not asked** — a change to a space typed in an empty item.
