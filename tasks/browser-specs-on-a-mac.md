# The browser specs that fail on a Mac pass there

## Context

Found on 2026-12-29 by running `npm run test:browser` on a Mac, where the specs
added since 2026-12-27 had not been run. The program is right in each and
the spec is not; Erez asked for the fix on 2026-12-30. Three causes:

- **Line ends.** `End` and `Home` do not go to the ends of a line on macOS, and
  `Shift+End` selects past it. `model-page.mjs` exports `LINE_START` and
  `LINE_END` for this, and `code-block-lines`, `code-block-paste` and
  `drag-move` press the bare keys in places.
- **Drags.** On macOS Chromium and WebKit start a drag of selected text only when
  the button is held still a moment first; moved at once, the press makes a new
  selection. `code-block-paste`, `drag-move` and `empty-item-paste` move at once.
- **The menu's clipboard read.** `raw-spellings` uses Insert → Paste markdown,
  which calls `navigator.clipboard.readText()`. WebKit refuses it unless the
  person agrees, or the test grants `clipboard-read`, and the spec grants it to
  Chromium alone.

### The plan (2026-12-30)

One stage, in `tests/browser/` alone. The three specs press `LINE_START` and
`LINE_END`. `model-page.mjs` gains `pressToDrag`, which presses the button and on
macOS holds it, and the three drags use it. `raw-spellings` grants WebKit the read.
No assertion changes. Then the whole suite runs in the three engines, and if
WebKit passes, [markdown-it-15-app.md](markdown-it-15-app.md)'s WebKit box is ticked.

### Acceptance

- [x] `npm run test:browser` on a Mac → passes in Chromium, Firefox and WebKit
- [x] The keys, presses and grants on a platform that is not macOS → as before, but for WebKit's grant
- [x] What each changed spec asserts → as before

## Decisions

### 2026-12-30 · A drag holds the button first on macOS alone

**Decision** — `pressToDrag` waits after the press on macOS and nowhere else.
**Rejected** — waiting on every platform, which is one line simpler; a wait
written into each spec.
**Why** — the drags already passed on the other host this suite runs on, which
this Mac cannot check, and `LINE_START` and `LINE_END` part the platforms the same
way. In one helper, the next drag spec gets it by name.

### 2026-12-30 · WebKit is granted the clipboard read

**Decision** — `raw-spellings.spec.mjs` grants WebKit `clipboard-read`.
**Rejected** — skipping the spec in WebKit; pasting with the keyboard there, which
is another path through the app.
**Why** — in Safari a person is asked and agrees, and the grant is that answer.
The menu's own path is what the spec is for.

## Review · 2026-12-30

### The record leaves out the clean WebKit run

**Found** — `## What was done` below said the other specs were not run again. The
whole suite had since run in WebKit on the staged specs without a failure, and
that run is what the ticked boxes rest on.

**Done when**

- [x] The WebKit account in the record → names the whole-suite run on the staged specs, split in three, with no failure
- [x] The Chromium and Firefox account → still says the whole suite passed before the last change to `raw-spellings`, and that spec alone was run again after it
- [x] The section added to markdown-it-15-app.md, which points here for how the suite was run → unchanged, and true as it stands

**Not asked** — another run in any engine, a change to a spec, or to the CHANGELOG
entry.

## What was done

2026-12-30: **done and tested**, the plan above. `code-block-lines`,
`code-block-paste` and `drag-move` use `LINE_START` and `LINE_END`;
`code-block-paste`, `drag-move` and `empty-item-paste` start their drags with the
new `pressToDrag`; `raw-spellings` grants WebKit the read. No assertion changed.

The whole suite ran on a Mac in Playwright's three engines. Chromium and Firefox
passed, before a last change to `raw-spellings`, which alone was run again in them
after it and passed. In WebKit that first run failed `raw-spellings`, which then
also asked for `clipboard-write`, a permission Playwright's WebKit does not know.
With that taken out, the whole suite ran again in WebKit on the specs as
committed, split in three, and passed. The tests the suite skips by engine are
skipped as before.

The suite has not been run on the other host since; there the change is the same
keys by name, no wait, and the grant in WebKit. The grant also means the spec does
not see Safari's own question before a paste from the menu.
docs/architecture/tests.md says how a spec reaches a line's end and starts a drag.
The WebKit box of [markdown-it-15-app.md](markdown-it-15-app.md) is ticked by this
run. CHANGELOG.md has the prose.

Status: done

Reviewed by: a read-only subagent (unities:validator) that had not seen the work, carrying out docs/reviewer.md against the staged diff and both task files, checking the runs from their logs and running none itself. One finding, the review above; a second reader of the same kind read the correction and had none.
