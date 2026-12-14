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

### The plan (2026-12-08)

One stage. Typed text that holds a line ending is plain text arriving with
lines in it, which is what Edit → *Paste without formatting* already lands
(`modelPastePlain`): lines held apart by one line ending are one paragraph
with soft breaks, a blank line starts the next paragraph, nothing is parsed
as markdown, and in a table cell the lines join with a space. So
`modelInputWrite`, given such text in a block whose content is inline (not a
fence or an indented code block, whose body is source and already takes a
newline), deletes the range it replaces and lands the text through that same
path, shared between the two rather than copied. Landing blocks in an ATX
heading already makes their breaks spaces, by
[paragraph-joined-into-heading.md](paragraph-joined-into-heading.md), so the
heading stays one line without anything new. A fence's newline is taken
with `\r\n` and a lone `\r` made `\n` first, since its source holds them as
written.

What it entails: the shared helper in `front/model-input.js`; `model-input`
suite checks on the stubbed model that such text goes to blocks and not to a
splice, in a paragraph, a cell and a fence; a check on the real model and
input layer, the stand-in page the `write-fuzz` suite uses, that the
document is written and reads back as shown in a paragraph, a setext heading
and an ATX heading; and a Playwright check in the three engines using
`keyboard.insertText`, which also measures whether each engine hands a
newline over inside an `insertText` at all. Which real input sends one
(dictation, a text replacement) stays unmeasured, and the record says so.

- [x] `insertText` with `one`, a newline, `two` into a paragraph, a setext heading and an ATX heading → the document is saved without a throw and reads back, with the ATX heading on one line
- [x] The same text into a table cell and a fenced code block → the cell holds `one two` on its one line, and the fence's body holds the two lines

## Decisions

### 2026-12-08 · Typed text with line endings lands as Paste without formatting does

**Decision** — Text arriving through `insertText` or `insertReplacementText`
with line endings in it lands exactly as Edit → *Paste without formatting*
lands the same text: soft breaks between lines, paragraphs at blank lines,
spaces in a cell, never parsed.
**Rejected** — Each line ending a hard break (Shift+Enter's), which would
write a trailing-space or backslash spelling the user never typed for every
line of a dictated passage; each line ending a new paragraph (Enter's), which
makes a two-line text replacement two paragraphs where a paste of the same
text is one; and line endings made spaces everywhere, which loses the
paragraphs a longer expansion carries.
**Why** — The same characters arriving at the same caret should give the
same document whichever door they came through, and the paste path is
already tested, already handles a cell and a heading, and already never
parses.

### 2026-12-08 · Typed lines take no marks and settle no equations

**Decision** — Text holding a line ending lands unmarked, as a paste of it
does: it does not take the marks of the text at the caret or a selection it
replaces, a mark set at a bare caret is dropped rather than applied, and a
`$x$` in it stays text rather than settling into an equation. U+2028, U+2029,
a vertical tab and a form feed are not line endings here, as markdown-it does
not read them as ones; they stay in the text, which can be written.
**Rejected** — Applying the caret's marks over each landed line, as a typed
splice does (`modelInputMarkTyped`), which would make a dictated passage
inside a bold word bold.
**Why** — The design reader of this change pointed out that the same words
then come out bold or plain depending on whether they hold a line break. That
is so, and it is also the line a paste already draws: once text carries its
own lines it is a passage arriving, not keystrokes, and Paste without
formatting is the one rule for a passage of plain text. Applying marks across
blocks is a second landing path this change would have to build and test for
an input nobody has yet been seen to send; the hand run in section 8 is what
would show whether it is wanted.

### 2026-12-08 · The write fuzz reads a frozen copy of the hand-check protocol

**Decision** — `tests/write-fuzz.test.mjs` reads
`tests/fixtures/fuzz-hand-check.md`, `hand-check.md` as it stood before this
change, and the copy is never brought up to date with the protocol. Erez
chose it.
**Rejected** — Keeping the fuzz on the live protocol and giving every fault a
reworded hand check turns up its own task file and known entry in that same
change.
**Why** — The fuzz's edits are placed by fractions of the document, so any
edit to a document it reads moves where every later edit lands. Adding this
task's section 8 to the protocol turned up three older faults that had
nothing to do with it, and would have held a change of wording hostage to
whatever the next reshuffle found. A fault should surface because the code
changed, not because a protocol's prose did; more ground for the fuzz is
added on purpose, as a fixture or a seed.

## What was done

2026-12-08 — the one stage, *done and tested*. Typed text holding a line
ending goes through `modelInputLandLines` in `front/model-input.js`, which
deletes the range it replaces and lands the lines through
`modelInputPlainText`, now shared with Paste without formatting; a refusal
after the deletion shows the block as the model holds it, and one that
changed nothing announces nothing. In a fence its CRs become newlines and it
is spliced into the source. Measuring it in the three engines showed Firefox hands a string
inserted whole to the page as a composition, not as `insertText`, so
`modelInputCompositionEnd` takes the same route for a committed composition
holding a line ending, through the same helper. Checked by the
`model-input` suite on the stubbed model (fence, paragraph, a Safari-shaped
replacement, cell, and both refusals), the `write-fuzz` suite on the real
model and input layer (paragraph, blank line, CRLF, over a selection, setext
and ATX headings with and without a blank line, a list item, a cell, each
failing before the fix; a blank line in a list item meets
[list-tightness-after-edit.md](list-tightness-after-edit.md)'s known fault
and the check names it), and `tests/browser/typed-lines.spec.mjs` in
Chromium, Firefox and WebKit, whose annotations record the `beforeinput`
each engine raised. Both boxes hold; the fence's box in Firefox is held up
by an older fault below, and the spec marks it so.

Two older faults turned up, each with its own task file and a `test.fail`
in the spec naming it: a composition in a code block never reaches the
model, in Chromium too
([composition-in-code-block.md](composition-in-code-block.md)), and in
Firefox under Playwright one undo does not take back a composition
([firefox-composition-undo.md](firefox-composition-undo.md)). Which real
input sends a line ending inside one insertion is still unmeasured;
`tests/fixtures/hand-check.md`'s section 8 is the hand run for dictation in
Chrome and Firefox, and is the open box below.

Adding that section to `hand-check.md`, which the fuzz read, moved where the
run's edits land, and the run found three older faults, none of them this
change's; each fails the same way with the input layer as it was before.
Each is on the fuzz's known list with a reproduction of a few lines, and the
fuzz now reads a frozen copy of the protocol (the decision above):

- `**xy b** T`, Italic over `y b T`: the tree and the screen are italic, and
  the file is written unchanged. New:
  [format-across-mark-end.md](format-across-mark-end.md).
- `*b.*`, a blank line, `5 x*y*`, joined: the closer after `.` cannot close
  against `5`, and pairs with the later mark. A new shape of
  [mark-edge-punctuation.md](mark-edge-punctuation.md)'s fault, reached by a
  join.
- `*b.*c **d e** *f g*`, `x` typed over ` e `: the bold and the italic now
  touch, and the run written between them pairs with the `*` that was text.
  A new shape of [joined-literal-delimiters.md](joined-literal-delimiters.md)'s
  fault, a raw delimiter made unsafe by typing rather than a join.

- [x] `tests/fixtures/hand-check.md`'s section 8, run in Chrome and Firefox → moved on 2026-12-14 at Erez's word to the accessibility phase after 1.0 (docs/ROADMAP.md, "Dictating a new line"), not run: each run's console lines and `diff` are written there

The design reader's findings, each answered: a refusal after the deletion
left the screen showing text the model no longer held, and a refused
composition announced an unchanged document — both fixed by the one helper
the two routes now share, which was its third finding; marks, equations and
Unicode separators are the decision of the same date; a blank line in a
heading and a line ending in a list item are now checked; the undo check now
types a key first, so it pins that the lines join that keystroke's step.

Reviewed by: a read-only subagent given docs/reviewer.md, 2026-12-08, twice — before and after the answers below; and a design reader, given the diff and the Context

## Review · 2026-12-08

### The new fuzz entries for two existing tasks are recorded only in this task's file

**Found** — `tests/write-fuzz.test.mjs`'s known list gains an entry naming
`tasks/mark-edge-punctuation.md` (`*b.*`, a blank line, `5 x*y*`, joined) and
one naming `tasks/joined-literal-delimiters.md` (`*b.*c **d e** *f g*`, `x`
typed over ` e `), and neither task file holds its new shape; a fix that
clears each one's first reproduction could close it with the second entry
still standing.

**Done when**

- [x] `tasks/mark-edge-punctuation.md` is read → it holds the join-reached shape, and its acceptance names both known entries naming it
- [x] `tasks/joined-literal-delimiters.md` is read → it holds the typed shape, and its acceptance names both known entries naming it
- [x] `tasks/format-across-mark-end.md` is read → unchanged: it holds its reproduction and its one entry

**Not asked** — no fix to either fault, and no change to the fuzz's matching or pins.

## What was done

2026-12-14, the dictation run leaves this task **not run**. Erez asked that
accessibility checks wait for the phase after 1.0 (D155), and counted
dictation among them: section 8 of tests/fixtures/hand-check.md is now in
docs/ROADMAP.md under "Accessibility, taken as a whole", and the box above is
ticked as moved there. A tick here means moved, not measured: which real input
sends a line ending inside one insertion is still unknown, and the question
the mark decision above left to that run is still open. The decision is in
[hand-check-accessibility.md](hand-check-accessibility.md). No code changed
and no suite was run.

Reviewed by: a read-only subagent (unities:validator) that had not seen the work, carrying out docs/reviewer.md against the staged diff and this file; its findings and their answers are the Review in [hand-check-accessibility.md](hand-check-accessibility.md).
