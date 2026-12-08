# In Firefox, a selection ending at the end of a paragraph before a list deletes nothing

## Context

Found on 2026-12-08 while checking
[adjacent-lists-merge.md](adjacent-lists-merge.md) under Playwright, and not
caused by it. In `- a`, `p`, `- b`, `q`, `- c`, parted by blank lines, select
from after `a` to the end of `q` and press Backspace: Chromium and WebKit hand
the deletion a target range ending in `q`'s text, and the lists join; Firefox
ends it at `#editor`, offset 4, after `q`'s paragraph, which the input layer
does not map to a place in the model, so the deletion is refused and nothing
changes. `lists.spec.mjs`'s "and one that empties the paragraph it ends in
joins them too" skips Firefox, naming this file.

Not started.

- [ ] the shape above, in Firefox → the selection is deleted, `- a`, `- c` written, and the skip comes off
