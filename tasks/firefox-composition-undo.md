# Firefox under Playwright does not undo a committed composition

## Context

Found on 2026-12-08 while measuring
[typed-newline-throws.md](typed-newline-throws.md)'s fix in the three
engines, and not fixed there: it was so before that change, newline or not.

`h x`, the caret at its end, `keyboard.insertText("ab")`, then Ctrl/Cmd+Z: in
Firefox the document still reads `h xab`. Firefox commits a string inserted
whole as a composition (`insertCompositionText`). In Chromium a composition
driven through its DevTools protocol, then the same undo, gives `h x` back, so
the input layer's composition path and `undo.js` agree there. Whether a real
IME in Firefox shows it, or only Playwright's way of inserting, is not known:
no hand run was made.

Not started. Nothing is planned yet beyond finding where the step goes.

- [ ] `h x`, `ab` inserted at its end with `keyboard.insertText` in Firefox, then Ctrl/Cmd+Z → the document reads `h x`, or the cause is recorded here as Playwright's and the check says so
- [ ] `tests/browser/typed-lines.spec.mjs`'s undo case in Firefox → passes, and its `test.fail` naming this file comes off, or the decision above says why it stays
