# A line typed in a code block leaves it, and Tab leaps to the next one

## Context

Reported by Erez on 2026-12-28, typing by hand in `docs/UNITIES.md`'s indented
code block: "tabs bounce from code block to code block across the document and I
get the attached warning", the save warning naming that block.

**The warning was right.** A line typed into an indented code block is written
without the block's indent, so it leaves the block: `    claude`, Enter, `x`
saves `    claude` and `x`. `modelSourceSplice` in `front/model.js` gives a new
line the prefix of the line at its place, and `modelSourcePrefixes` reads a
blank line's prefix as nothing, so the first letter typed after Enter lands at
the margin. Measured over 21 code blocks and five edits each, 61 of 105 are
written wrong. Behind the same function:

- a fence in a quote or a list item, whose new line loses the `>` or the
  indent, and an empty one there, whose first letter does;
- a line typed above the first, and one typed between two lines whose prefixes
  differ, since the prefixes are matched by place after the lines have moved;
- a fence nobody closed, whose last line is taken for the closing one and
  written twice.

**A blank line at a code block's edge** warns too: Enter at the end and a pause.
An indented code block cannot hold a blank line at either edge, so it does not
reopen; nothing a reader sees is lost.

**Tab.** Outside a list Tab was left to the browser, to leave the editor. A
code block with a line too long to show scrolls sideways, and Chromium and
Firefox make whatever scrolls a stop for Tab, so it goes from block to block.

The plan, one stage, asked of Erez where it was a choice:

1. Each line of a code block keeps its own prefix through an edit, and a new or
   blank one takes its neighbour's, or the opening fence's, or the last the
   block had. An unclosed fence is written unclosed.
2. The save warning passes over blank lines at an indented code block's edges.
3. Tab in a code block outside a list indents: the caret's line, or each line
   selected. Shift+Tab takes an indent off, and leaves the editor when there is
   none to take. No code block is a stop for Tab.

- [x] Enter and a letter in an indented code block, at its start, middle and end, at the top level, in a quote and in a list item → the letter is in the block in the file, which reads back as drawn
- [x] The same in a fence, and in an empty fence in a quote and in a list item → the same
- [x] A letter typed in a fence nobody closed → the file holds each line once
- [x] Enter at the end of an indented code block, then two seconds → no save warning, and a letter then typed is in the block
- [x] Tab in a code block outside a list → an indent at the caret, tab or spaces as the block has; over a selection, each line
- [x] Shift+Tab there → one indent off, and with none to take the focus leaves the editor
- [x] Tab from a paragraph above a code block that scrolls → the focus leaves the editor, not onto the block
- [x] Tab in a code block inside a list item, and in a table cell → as before

## Decisions

### 2026-12-28 · Tab in a code block outside a list indents it

**Decision** — Tab indents, by a tab where the block has them, else by its
shallowest indent, four spaces at most. Shift+Tab takes one off and leaves the
editor when there is none. No code block is a stop for Tab.
**Rejected** — always a tab character; and the rule as it stood, that outside a
list Tab only leaves the editor.
**Why** — Erez chose it on 2026-12-28. A keyboard user still gets out: Shift+Tab
where there is no indent, and Tab from any paragraph.

### 2026-12-28 · A blank line at an indented code block's edge is dropped quietly

**Decision** — it stays on screen, is not written, and raises no save warning.
**Rejected** — warning, which came a second after Enter, before the line had
been typed; making the block a fence, which rewrites the file's own spelling;
writing it, which leaves a gap beside the block when the file is reopened.
**Why** — the file has no way to hold it, and nothing a reader sees is lost.

### 2026-12-28 · The save check does not compare the last newline of a code body

**Decision** — `modelWriteContent` leaves one final newline out of a code
block's content, on both sides.
**Rejected** — keeping the model's body without the newline where the file ends
inside the fence, which every splice would then have to know about.
**Why** — a fence the file ends inside has no such newline to read back, so a
letter typed there warned though the file was right. The cost is that a fence of
one blank line and an empty one compare as equal; nothing written is different.

### 2026-12-28 · Typing on the blank lines after an unclosed fence is left

**Decision** — a letter typed on one of them still gains blank lines in the file
and raises the save warning, and is a line in docs/older-faults.md.
**Rejected** — taking the lines out of the separator as the body takes them.
**Why** — the code before was worse there, writing the last line twice, no text
is lost, and only a fence nobody closed with blank lines after it reaches it.

## What was done

2026-12-28: **done and tested**, in the `model` suite and in Playwright's
Chromium and Firefox. `modelSourceSplice` matches prefixes to lines through the
edit, `modelIndentSource` is Tab's, and `modelInputPassScrollers` takes the code
blocks out of the focus order for the one key. The suite types several ways into
each of its kinds of block and reads each back; `code-block-lines.spec.mjs` does the
keys, the warning and the focus. Before the answers
below, `npm test` had one `model` check fail, on how much Shift+Tab takes off:
the indent was not held to four spaces, and now is. After them every suite
passes, run one by one, and so does this change's spec in both engines. The full browser run was before them. In
Firefox `exports-opened.spec.mjs:86` timed out there waiting for the network, and
`exports.spec.mjs:108` found no equation pictures in the PDF, perhaps for the
same reason, which the log does not show; both pass alone, and
`typed-lines.spec.mjs:62` fails there as declared. WebKit does not launch here.

The first reading and the design reading found the faults in the Review below.
The answer changed how a line is matched: one the edit did not touch is written
as its own bytes, and code that starts inside a tab has a prefix of its own.
The other faults the readers met that the code already had are in
docs/older-faults.md; two more of them, code of two tabs and a fence ending in what looks like a closing line, are
fixed here, being the same lines. Pasting text into a code block, which does
nothing or loses the selection, is one left, and is the next task.

Two limits. A code block whose first line is cut down to spaces drops that line
from the file, as a blank one. And a Tab that comes into the page from the
browser's own buttons can still stop at a code block that scrolls: no key reaches
the page to be answered.

Status: done

Reviewed by: four read-only reader subagents that had not seen the work, one after another, carrying out docs/reviewer.md against the staged diff and this file, and two design readers given the diff and the Context; what they found and what answers it is in the Review below and the decisions above.

## Review · 2026-12-28

The first reader's items and the design reader's, joined where they met.

### A short first line of code in two tabs is written twice, and such code leaves its block

**Found** — where a tab straddles the column code starts at, no line ends in its content, so every prefix was null: the default four spaces knew nothing of the item or the quote, and a first line of a letter or two was taken for a list marker and written twice.

**Done when**

- [x] `x` typed at the start of the code in `"- p\n\n\t\tls\n"`, and in `"- p\n\n\t\t{\n\t\t  x\n\t\t}\n"` → each line is in the file once
- [x] A letter, and Enter then a letter, in code of two tabs under `- ` and under `1. ` → in the block in the file, every line reading back as drawn, and no warning
- [x] The same in `>\t\tfoo` → the line keeps its `>`; in `-\t\tfoo` → the marker stays
- [x] `"-     a\n      b\n"` and `"> -     a\n"` with `a` deleted and `x` typed → the marker is still written
- [x] One tab at the top level, and two under `-   p` → tabs kept

**Not asked** — blocks indented by spaces, or how an untouched block is written.

### A fence nobody closed still warns, and gains blank lines

**Found** — its content was given a last newline the file has not got, and the blank lines after it were written both as its own and as the separator.

**Done when**

- [x] A letter, and Enter then a letter, in an unclosed fence, empty or not, in a file with no final newline, at the top level and in a quote → each line once, and no warning
- [x] A letter typed above the blank lines after one, at the end of the file and in a list item with more after → as many blank lines as before, and no warning (on them: left by decision)
- [x] One whose last line is `    ``` ` or `> ``` ` → each line once
- [x] An unclosed fence in a file ending in one newline, and a closed fence or an indented code block in a file with none → as before

**Not asked** — closing the fence for the user, or adding a final newline to the file.

### Tab leaves the editor from a triple-clicked line, and from a selected blank one

**Found** — Chromium ends a triple-click at the start of the next block, which was read as a selection past the code; and Tab with only blank lines selected indented nothing and was passed to the browser.

**Done when**

- [x] Triple-click on the last line of a code block with a paragraph after it, then Tab → indented, the focus staying, in Chromium and Firefox; then Shift+Tab → one indent off
- [x] A selection that holds a character of the next block → nothing indented
- [x] Only a blank line selected, then Tab → the text unchanged and the focus in the editor
- [x] A caret on a blank line, then Tab → an indent goes in
- [x] Shift+Tab with no indent to take, at a caret or over a selection → the focus leaves

**Not asked** — indenting across several blocks, or blank lines.

### The welcome page still says Tab works only inside a list

**Found** — `front/welcome.md`'s shortcut list, and docs/architecture/tests.md on the `model-input` suite.

**Done when**

- [x] The welcome page's Tab entry → says Tab indents code, and that Shift+Tab with no indent left moves the focus
- [x] docs/architecture/tests.md's sentence → true of a code block

**Not asked** — any other change to the welcome page.

### What the second reading found

**Found** — typing on the blank lines after an unclosed fence, left by decision above; and the record not saying that the save check stopped comparing a code body's last newline.

**Done when**

- [x] The task's record → says the save check no longer compares it, and why

**Not asked** — any change to the check.

### What the third reading found

**Found** — the record saying `npm test` had passed where one check had failed, and two lines of docs/older-faults.md that did not say what the code before did.

**Done when**

- [x] The record of the runs → says what each gave
- [x] The two lines → true of the code before and of this one

**Not asked** — a fix for either fault.

The fourth reading, the last, found each of these a clause short: two export
failures called timeouts where one was, and "code" where only an indented code
block is meant. Both are corrected, and no reader has read the corrections: Erez
ordered the commit on 2026-12-28, told so.
