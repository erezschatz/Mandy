# A composition in a code block never reaches the file

## Context

Found on 2026-12-08 while measuring
[typed-newline-throws.md](typed-newline-throws.md)'s fix in the three
engines, and not fixed there: it was so before that change, newline or not.

On `compositionend`, `modelInputCompositionEnd` diffs the block's DOM text
against the model's and applies the difference with `modelInlineSplice`. A
fenced or indented code block holds its content as source and has no inline
tree, so the splice refuses and the handler returns: what the composition
wrote stays on screen and never reaches the model, and a save writes the
block without it. Seen in Chromium with a composition driven through its
DevTools protocol (`Input.imeSetComposition`, then `Input.insertText`), and in
Firefox, which commits a string inserted whole as a composition. Any IME
typing into a code block — CJK, and a dead key where the engine composes one
— is the real case; none was run by hand.

Not started. Nothing is planned yet beyond what the fix must do: a
composition in a code block lands in its source.

### The plan (2026-12-08)

One stage. The cause is narrower than the splice: `modelBlockText` of a
block with no inline tree is `""`, so the diff on `compositionend` compares
the whole code block on screen with nothing and asks to insert all of it.
For a block that bears source (`modelBearsSource`: a fence or an indented
code block), `modelInputCompositionEnd` takes `was` from `modelSourceText`,
which is the body the `<pre>` draws, diffs as it does now, and applies the
difference with `modelSourceSplice` — the call typing in a code block
already makes — with each CR made a newline, as typed text there has since
[typed-newline-throws.md](typed-newline-throws.md). The rerender, the undo
join for a rewrite and the announcement stay as they are.

What it entails: a `model-input` suite check on the stubbed model that a
composition ending in a source-bearing block goes to the source splice with
the composed text; Playwright checks of a composition in a fence and in an
indented code block, driven through Chromium's DevTools protocol, and the
Firefox fence case in `typed-lines.spec.mjs` losing its `test.fail`. A real
IME in a code block stays a hand check.

- [x] `ab` composed at the end of `h x` in a fence, in Chromium through its DevTools protocol → the model's markdown holds `h xab` in the fence
- [x] `tests/browser/typed-lines.spec.mjs`'s fence case in Firefox → passes, and its `test.fail` naming this file comes off

## Decisions

### 2026-12-08 · A refused composition is taken off the screen

**Decision** — When the model refuses a composition's edit,
`modelInputCompositionEnd` draws the block again as the model holds it,
removing the composed text, and announces nothing.
**Rejected** — Returning as before, which leaves the composed text on screen
over a model that does not hold it, so the document looks saved with text a
save drops.
**Why** — It was this task's fault in another block: the code block's
refusal was exactly that silent loss. The rule that a refused edit leaves
model and screen agreeing was set by
[typed-newline-throws.md](typed-newline-throws.md) for typed lines, and a
composition is the one edit the engine writes before the model is asked, so
it is the one place a refusal needs a redraw.

## What was done

2026-12-08 — the one stage, *done and tested*. `modelInputCompositionEnd` in
`front/model-input.js` reads a source-bearing block's text from
`modelSourceText` and applies the difference with `modelSourceSplice`, CRs
made newlines; a refused composition now draws its block again as the model
holds it and announces nothing, where it used to leave the composed text on
screen over a model without it. The `model-input` suite checks the code
block, the CRs and the refusal, each failing before the fix;
`tests/browser/code-block-composition.spec.mjs` composes into a fenced and
an indented code block through Chromium's DevTools protocol, and
`typed-lines.spec.mjs`'s Firefox fence case, a composition there, passes
with its `test.fail` gone. The full Playwright run passes in the three
engines. A real input method in a code block is
`tests/fixtures/hand-check.md`'s section 9, the open box below.

The design reader's findings, each answered. A real U+00A0 in a code body
was compared with the screen's U+00A0 read as a space, so a composition
after it rewrote it as a space: the comparison now reads U+00A0 as a space
on both sides and takes the composed text from the screen as drawn, which a
`model-input` check pins (failing before) along with a paragraph's held
space; the same comparison keeps a U+00A0 a paragraph's file holds from being
rewritten beside a composition there. `docs/architecture/model.md`'s
composition paragraph says how a code block is read and what a refusal does. The redraw on refusal reaching inline blocks is the decision above.
The redraw's whole-document fallback is now checked, the routing reuses the
computed flag, and the browser spec composes into a fence inside a quote,
whose prefixed lines the source splice writes back. Left as they were, and
not this change's: a composition that started where the model could name no
block, or whose block has no element, still returns without a redraw, since
there is no block to draw.

- [ ] `tests/fixtures/hand-check.md`'s section 9, run in Chrome and Firefox → each run's result and `diff` are written here

Reviewed by: a read-only subagent given docs/reviewer.md, 2026-12-08; and a design reader, given the diff and the Context, whose findings are answered above
