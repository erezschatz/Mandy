# Older faults

Faults a reader met while reading a change, which the code before that change
already had. One line each: the date, the task whose change was being read,
the shape, and what happens. A line here is not a task: it has no fix planned
and no reader, and it becomes a task file when the fault is met in a real
document or Erez asks for it. The rule is in CLAUDE.md's Unities section, and
[tasks/fault-hunt-stop-rule.md](../tasks/fault-hunt-stop-rule.md) is why.

The older faults found before 2026-12-09 have task files of their own, sorted
in that task's Context, and are not repeated here.

<!-- newest last -->

- 2026-12-09, [fault-hunt-stop-rule.md](../tasks/fault-hunt-stop-rule.md): a decision that links a task file beside its own (`[x.md](x.md)`) is copied into docs/DECISIONS.md as written, so the link points into `docs/` and leads nowhere.
- 2026-12-09, [write-read-back-check.md](../tasks/write-read-back-check.md): `closeTab` on the active tab leaves the autosave's timer running, so a second later it flushes the incoming tab's document under its key, which is harmless, and now also checks it, as stage 4's plan accepts.
- 2026-12-09, [3.1-editing-core-rewrite.md](../tasks/3.1-editing-core-rewrite.md): the render verify reads a list item holding a fence and words as diverged on opening, since a fence's text counts as empty while the item's element shows its lines; the screen is right (`torture.md`'s "Holding a fence").
- 2026-12-09, [3.1-editing-core-rewrite.md](../tasks/3.1-editing-core-rewrite.md): in WebKit the PDF export of a document whose pictures fail to load raises uncaught errors (an `[object Event]`, or with the service worker live an opaque response refused), and the PDF is still saved.
- 2026-12-09, [3.1-editing-core-rewrite.md](../tasks/3.1-editing-core-rewrite.md): the PDF export slices the page at a fixed height, with no `pagebreak` mode, so a page break can cut through a line of text.
- 2026-12-09, [3.1-editing-core-rewrite.md](../tasks/3.1-editing-core-rewrite.md): the Word export runs everything in a list item after its first line, a second paragraph, a nested list, a fence, a quote, a table or a heading, into the item's line with no space between them. Taken up in [word-export-structure.md](../tasks/word-export-structure.md), and fixed by its stage 3 on 2026-12-09.
- 2026-12-09, [3.1-editing-core-rewrite.md](../tasks/3.1-editing-core-rewrite.md): the Word export writes a heading inside a quote as a plain paragraph, and runs a list, a table or a fence inside one into a single paragraph. Taken up in [word-export-structure.md](../tasks/word-export-structure.md), and fixed by its stage 4 on 2026-12-09.
- 2026-12-09, [3.1-editing-core-rewrite.md](../tasks/3.1-editing-core-rewrite.md): the Word export keeps only a span's outer format, so bold italic is one or the other by its spelling, a link holding bold or code is plain and a link inside bold is lost, and an equation, picture or line break inside such a span is dropped. Taken up in [word-export-structure.md](../tasks/word-export-structure.md), and fixed by its stage 2 on 2026-12-09 except a picture, which waits for its stage 5.
- 2026-12-09, [3.1-editing-core-rewrite.md](../tasks/3.1-editing-core-rewrite.md): the Word export numbers every ordered list as one run through the document, ignoring a list's start number and its `)`. Taken up in [word-export-structure.md](../tasks/word-export-structure.md), and fixed by its stage 3 on 2026-12-09.
- 2026-12-09, [3.1-editing-core-rewrite.md](../tasks/3.1-editing-core-rewrite.md): the Word export drops every picture that is not an equation, alt text and all. Taken up in [word-export-structure.md](../tasks/word-export-structure.md), and fixed by its stage 5 on 2026-12-09: a picture is embedded, or a marked placeholder when it cannot be read.
- 2026-12-09, [3.1-editing-core-rewrite.md](../tasks/3.1-editing-core-rewrite.md): the Word export writes headings at levels 5 and 6 as level 4, and struck text as plain. Taken up in [word-export-structure.md](../tasks/word-export-structure.md); struck text fixed by its stage 2 and the headings by its stage 5, both on 2026-12-09.
- 2026-12-09, [word-export-structure.md](../tasks/word-export-structure.md): the Word export ends every code block with an empty code line, since it splits the block's text, which ends in a newline, at each newline.
- 2026-12-09, [word-export-structure.md](../tasks/word-export-structure.md): the Word export draws a nested quote with its own bar only, one step in, and the outer quote's bar stops beside it.
- 2026-12-09, [word-export-structure.md](../tasks/word-export-structure.md): the Word export writes every table at the page's full width, so a table indented into a list item or a quote runs past the right margin by its indent.
- 2026-12-09, [word-export-structure.md](../tasks/word-export-structure.md): a picture written as a relative path in a document opened from disk is resolved against the app's server, not the document's folder, so the editor shows it broken (and a name matching a file in `front/`, such as `welcome-banner.png`, shows Mandy's own), and every export lacks it.
- 2026-12-12, [open-leaves-no-caret.md](../tasks/open-leaves-no-caret.md): Open in an exported document (the upload, `fileInput`'s change handler in `app.js`) loads the file with no caret and no scroll reset, so under WebKit typing lands nowhere until a click, as a picked file did in the app before that task.
- 2026-12-28, [6.10-hand-checks-under-machine.md](../tasks/6.10-hand-checks-under-machine.md): a code block copied with a paragraph after it has one blank line too many between them in plain text, since the fence's text ends in a newline of its own.
- 2026-12-28, [code-block-lines-and-tab.md](../tasks/code-block-lines-and-tab.md): pasting plain text into a code block, one line or several, does nothing and says nothing, and a selection there is deleted first, unseen; a word dragged into one is lost the same way. Chromium and Firefox, with the engine's own clipboard and mouse. Taken up in [paste-into-code-block.md](../tasks/paste-into-code-block.md).
- 2026-12-28, [code-block-lines-and-tab.md](../tasks/code-block-lines-and-tab.md): an indented code block emptied in a list item, the item then indented or outdented, and typed in again is written at the indent it had before the move; before this task it was written at the margin, moved or not.
- 2026-12-28, [code-block-lines-and-tab.md](../tasks/code-block-lines-and-tab.md): an indented code block emptied of all its text raises the save warning.
- 2026-12-28, [code-block-lines-and-tab.md](../tasks/code-block-lines-and-tab.md): text typed on the blank lines after a fence nobody closed, or in an empty one with blank lines after it, adds blank lines to the file and raises the save warning.
- 2026-12-28, [code-block-lines-and-tab.md](../tasks/code-block-lines-and-tab.md): spaces typed into an empty fence nobody closed, at the end of a file with no last newline, are not read back, and raise the save warning.
- 2026-12-28, [code-block-lines-and-tab.md](../tasks/code-block-lines-and-tab.md): spaces typed before a code line indented less than its fence are read back fewer than typed, since the fence strips up to its own indent.
- 2026-12-28, [code-block-lines-and-tab.md](../tasks/code-block-lines-and-tab.md): code that opens a list item, its first line emptied above a blank line, reads back outside the item, since an empty item cannot go on past a blank line.
- 2026-12-28, [paste-into-code-block.md](../tasks/paste-into-code-block.md): a paste into an empty list item, by any of the menu's three, does nothing and says nothing; typing there works.
- 2026-12-28, [paste-into-code-block.md](../tasks/paste-into-code-block.md): one line put in by Paste without formatting over a selection across two paragraphs joins them in the file, while the screen still shows the second one below.
- 2026-12-28, [paste-into-code-block.md](../tasks/paste-into-code-block.md): a rule, a link definition or only spaces pasted over a selected word in a table cell deletes the word and lands nothing; undo brings it back.
- 2026-12-28, [paste-into-code-block.md](../tasks/paste-into-code-block.md): a line of three backticks typed in a fence of three closes it when the file is reopened, and raises the save warning.
- 2026-12-28, [paste-into-code-block.md](../tasks/paste-into-code-block.md): a drag that starts in a code block does nothing and says nothing.
- 2026-12-28, [paste-into-code-block.md](../tasks/paste-into-code-block.md): the render check, on only under test, says "render diverged from the model" for a code block in a list item after any edit there.
- 2026-12-28, [paste-into-code-block.md](../tasks/paste-into-code-block.md): a paste over a selection running between a code block and another block does nothing and says nothing; nothing is lost.
- 2026-12-28, [paste-into-code-block.md](../tasks/paste-into-code-block.md): Enter, or a paste ending in a newline, at the end of a fence nobody closed in a list item with more after it writes one blank line too many and raises the save warning.
