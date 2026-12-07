# A digit typed straight after an equation keeps the equation

## Context

Asked by Erez on 2026-12-07, from the open list in
tasks/typed-delimiters-whole-block.md. A digit typed straight after an
inline equation — `$x$` then `5` — is written `$x$5`, and the parser's price
rule (`mathSpan` in `markdown-parser.js`: a closing `$` is never followed by
a digit, so that `$5 and $10` stays prose) reads that back as prose: the
equation is gone the next time the file opens. The screen is right; only the
file is wrong. No backslash helps, since a digit is not escapable.

### The plan

One stage, in the emitter.

- **A digit written straight after an inline equation's closing `$` is
  written as its numeric character reference**, `$x$&#53;`: the closer is
  then followed by `&`, so it closes, and the reference reads back as the
  digit. Only that one digit; the rest of a number follows it as typed
  (`$x$&#53;00`). Display equations (`$$`) need nothing, since the rule is
  inline only. An entity reads back and keeps its spelling since `b17cd69`
  (tasks/entities-open.md).
- **The reference is not typed text**, so it is kept out of the fresh ranges
  the whole-block pass may escape, or the pass would take its `&` for a
  typed one and write `\&#53;`.
- **Checks**: `model` suite cases with the oracle used for the other typing
  fixes — the digit typed, a number typed, the space deleted between an
  equation and a number, a digit after a display equation (unchanged), a
  digit after an equation inside a mark, and an equation whose following
  text is not a digit (unchanged) — each run against `b17cd69`'s `model.js`
  first to see it fail where it should. A Playwright case in
  `equation-typing.spec.mjs` types a digit after an equation with real keys
  and reads the markdown.

- [x] The `model` suite's new checks pass, and fail against `b17cd69`'s `model.js`

## Decisions

### 2026-12-07 · A digit after an equation is written as a character reference

**Decision** — A digit written straight after an inline equation's closing `$` is written as its numeric character reference, `$x$&#53;`, and the rest of a number as typed. When the reference is followed straight by marks' closing delimiters and then a character the parser counts as neither whitespace nor punctuation, that character is written as its reference too, `*$x$&#50;*&#98;`, since the reference's `;` would otherwise stop the closer.
**Rejected** — Leaving it open, which loses the equation on every reopen; writing an invisible character between them, which puts text in the document nobody typed; writing the equation with display delimiters, which changes how it looks; changing the parser's price rule, which would turn `$5 and $10` into an equation. For the character after the closer: writing the digit outside the mark, which changes what is italic; leaving it open as tasks/typed-flanking-marks.md leaves punctuation typed at a mark's edge, which would trade the equation for the mark in a case this change creates.
**Why** — A reference is the one spelling the parser reads back as exactly what is on screen, and it costs bytes only in the rare file that has a digit glued to an equation.

## What was done

**Done and tested**, in one stage as planned. `modelDigitAfterMath` replaces
the digit after each inline equation's closer once the block is written, and
splits the fresh ranges around it; `modelInlineSource` calls it after the
marks are settled. The CHANGELOG entry has the prose. The `model` suite's six
checks that lose the equation fail against `b17cd69`'s `model.js` and pass
now, and the three that must not change pass in both; the Playwright case
passes in all three engines and fails against `b17cd69` in Chromium; `npm
test` passes. The full Playwright run passed but for one case,
`inline-code-links.spec.mjs`'s "a keyboard click after a press on the bar
still hides it", in Chromium only, which touches no equation and passed
thirty times out of thirty run alone in three engines: a flake under the full
run's load, not this change, noted here for the next time it shows.

Reviewed by: a read-only subagent that had not seen the work, against the staged diff, briefed with docs/reviewer.md. It ran the `model` suite against the staged and `b17cd69`'s `model.js` and `equation-typing.spec.mjs` in three engines, probed a digit after an equation in a table cell, link text, before a hard break, across a deleted line break, at a wrap width, in a heading and a quoted list item and through the drag fragment, and found the two items in the Review below.

## Review · 2026-12-07

### A mark that ends in a digit after an equation, with a word outside it, now loses the mark instead

**Found** — `front/model.js`, `modelDigitAfterMath`: the reference ends in `;`, which is punctuation, so an italic holding an equation and a digit, with a letter straight after it, was written `a *$x$&#50;*b c`, whose closer cannot close; it reopened with literal asterisks. At `b17cd69` it kept the italic and lost the equation. Bold, and `_` respelt to `*`, the same.

**Done when**

- [x] `a *$x$ 1* b c`, with ` 1` replaced by `2` and the space after the italic deleted → saves and reopens with the italic, the equation and `2` inside it, and `b c` after it
- [x] the same with `**` and with `_` → the strong, or the italic, and the equation both read back
- [x] the same with the digit followed by another digit (`27`) inside the mark → reads back as before (`a *$x$&#50;7*b c`)
- [x] the same with a space after the mark (`a *$x$&#50;* b`) → written as before
- [x] a mark with no equation, `a *y2*b c` → written as before

**Not asked** — A change to the flanking rule for punctuation typed by the user, which stays open under typed-flanking-marks.

### The task this item came from still lists it as open

**Found** — tasks/typed-delimiters-whole-block.md listed `$x$5` as open, untouched by the diff, where `573585b` set the precedent of marking a moved item closed with a pointer section.

**Done when**

- [x] tasks/typed-delimiters-whole-block.md's open list → says the digit after an equation moved to tasks/digit-after-equation.md and is closed there, with a pointer section
- [x] that file's other open items → unchanged, but for the flanking item, which `6830b3c` closed and the same pointer now says so

**Not asked** — No edit to docs/REWRITE.md's narrative, which is history.

## What was done

Both review items answered, **done and tested**. When the digit's reference
is followed straight by a mark's closing delimiters and then a letter or
digit, `modelDigitAfterMath` writes that character as its reference too,
`*$x$&#50;*&#98;`, so the closer has punctuation on both sides and closes;
both references are cut out of the fresh ranges. Five `model` checks, the
reviewer's cases, fail against `b17cd69` and pass now, and a sixth, a mark
with no equation, is written as before in both. tasks/typed-delimiters-whole-block.md
marks the item closed here, and the flanking item closed in
tasks/typed-flanking-marks.md, with a pointer section.

Reviewed by: the same read-only subagent, a second reading of the restaged diff by docs/reviewer.md. It found every Done-when line holding, checked chained closers, a surrogate-pair letter and fresh-range splitting, and found the two items in the second Review below.

## Review · 2026-12-07, second reading

### The decision still says "only that digit", but the code now writes a second character as a reference

**Found** — this file's `## Decisions` said the digit is written as a reference "and only that digit", while the code also writes the character after the mark's closer as one, a choice with rejected alternatives and no entry.

**Done when**

- [x] the task's `## Decisions` → has the character after the closing delimiters, with what it rejected and why, or no longer says "only that digit"
- [x] docs/DECISIONS.md → recompiled from that entry, staged

**Not asked** — No change to the code.

### The letter test misses characters that are neither letters nor punctuation

**Found** — `front/model.js`, `modelDigitAfterMath`: the character after the closers was referenced only when it was a letter or digit, but a closer fails before anything the parser counts as neither whitespace nor punctuation — a combining mark, a soft hyphen, a zero-width joiner.

**Done when**

- [x] an italic ending in an equation and `2`, then a combining mark, a soft hyphen or a zero-width joiner glued after it → reopens with the italic and the equation
- [x] the same with a letter, a CJK character or a surrogate-pair letter → written as before (`&#98;`, `&#23383;`, `&#119808;`)
- [x] the same with whitespace, an emoji, `$` or another mark's opener after it → written as before, with no reference

**Not asked** — No change to the open item for punctuation typed at a mark's edge.

## What was done

The second reading answered, **done and tested**. The decision, not yet
committed, is reworded to cover the character after the closer, with the
alternatives it rejected. `modelDigitAfterMath` asks the parser's own
character tests (`md.utils`'s `isWhiteSpace`, `isMdAsciiPunct`,
`isPunctChar`) rather than a letter class, so a combining mark, a soft hyphen
and a joiner are referenced too. Four more `model` checks — a combining mark,
a soft hyphen, a CJK character, and an emoji that needs nothing — pass.
`npm test` passes, and the full Playwright run passes in three engines with
no failure this time.

Reviewed by: the same read-only subagent, a third reading of the restaged diff by docs/reviewer.md, with no findings. It ran `npm test` and the equation and format specs in three engines, reparsed every Done-when case and further characters after a closer (kinds of whitespace, symbols, U+2028, private-use, U+FEFF), checked the character test against markdown-it 15.0.3's own `scanDelims`, and that every caller of `modelInlineSource` passes the configured parser.
