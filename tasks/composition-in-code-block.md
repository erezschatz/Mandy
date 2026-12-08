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

- [ ] `ab` composed at the end of `h x` in a fence, in Chromium through its DevTools protocol → the model's markdown holds `h xab` in the fence
- [ ] `tests/browser/typed-lines.spec.mjs`'s fence case in Firefox → passes, and its `test.fail` naming this file comes off
