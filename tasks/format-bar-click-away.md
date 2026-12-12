# Pressing a format button counts as clicking away

## Context

Found 2026-11-12 during stage 4's slice 4 (TODO 3.1), in the full Playwright
run, and handed to its own session by the session landing that slice.
`inline-code-links.spec.mjs`'s "Code over a word makes a code span, and again
turns it back" failed in Firefox every time, at `dfe0f14` and after: the second
press of Code found the format bar hidden. Chromium and WebKit passed. The
question was whether the bar really fails to appear in Gecko or whether the
spec's gesture was wrong for Gecko.

The fix was committed on 2026-11-12 in a worktree branch
(`claude/suspicious-wiles-5efc25`, `cc693cb`) that was never merged, and found
there on 2026-12-07 while clearing out stale worktrees. It lands on `main` from
that commit, rebased onto `06d1c05`, unchanged in `format-bar.js`.

- [x] The format-bar specs pass in Chromium, Firefox and WebKit on today's `main`
- [x] Erez runs the hand check below in real Firefox

## What was done

2026-11-12, landed on `main` 2026-12-07. **Done and tested by machine in all
three engines; the hand check in real Firefox has not been run.** Rebased onto
`06d1c05`, the specs that press the bar (`inline-code-links`, `block-kinds`,
`format-marks`, `final-pass`, `lists`) pass in all three engines; at `37daae7`
itself the Firefox "Code over a word" case fails. The cause was the bar, not the spec: the
release after a press on a format button could land off the bar once it
re-showed somewhere else, and the document's click-away listener then hid it.
`format-bar.js` now judges a click by where its press began. The CHANGELOG
entry has the measured event order.

Hand check in real Firefox: `npm run serve` and open `http://localhost:9130`.
**Type `Run npm now.` in a new tab, double-click `npm`, and press Code in the
format bar.** *The word becomes a code span and the bar stays up over it.*
**Press Code again without reselecting.** *The span is plain text again.*
**Click in the empty margin beside the document.** *The bar goes away.* That
only shows the fix left no bar stuck on screen: the same click also clears the
selection, which hides the bar by itself, so it does not prove the click-away
rule fires on its own.

Reviewed by: a read-only subagent that had not seen the work, against the staged diff, briefed with docs/reviewer.md. It reran the Firefox spec and found the two items in the Review below.

## Decisions

### 2026-11-12 · A click is judged by where its press began

**Decision** — the document's click-away listener ignores a click whose press began inside the format bar, through a capture-phase `mousedown` flag that the click spends and a keyboard click (`detail` 0) never reads.
**Rejected** — changing `inline-code-links.spec.mjs`'s gesture for Gecko, which would have hidden a bug present in every engine; making the format buttons act on `click` instead of `mousedown`, which would let the press take the editor's selection; not re-showing the bar after Code, which would leave nothing to press a second time.
**Why** — the release after a press on a button can land off a bar that moved under it, and the click then targets a common ancestor; where the press began is the only thing that says the person was using the bar.

## Review · 2026-12-07

### A keyboard-triggered click inherits the flag from the last mouse press

**Found** — `front/format-bar.js`, the `pressBeganInBar` flag: only a `mousedown` reset it, so a click made by Enter on a menu-bar trigger or a tab, after a press on a format button, was not read as a click away and the bar stayed up. The CHANGELOG's "every press resets the flag" was true only of mouse presses.

**Done when**

- [x] Bar shown over a selection, a format button pressed with the mouse, then Enter on a menu-bar trigger reached by keyboard → the bar is hidden
- [x] Same, with no format button pressed beforehand → the bar is hidden (unchanged)
- [x] Code over a double-clicked word in Firefox, then Code again without reselecting → the span turns back, and the bar is there for the second press
- [x] Press on a bar button, drag off, release elsewhere → the bar is not hidden by that click
- [x] Mouse click in the margin outside the editor and the bar, with the press starting there → the bar is hidden
- [x] Touch tap on a format button whose re-shown bar moves out from under the finger → the bar stays up

**Not asked** — no change to when the buttons act, no timers, no listeners beyond what stops the flag outliving its press.

### The choice of fix is not recorded as a decision

**Found** — the task file had no `## Decisions` entry, though the fix rejected changing the spec and other alternatives.

**Done when**

- [x] The task file carries a dated `### 2026-11-12 · …` entry under `## Decisions` with Decision, Rejected and Why → present
- [x] `deno task record` has compiled it into docs/DECISIONS.md → compiled and staged

**Not asked** — no code change for this item.

## What was done

2026-12-07. **Done and tested by machine in all three engines.** The click
listener now spends the flag: it reads it, clears it, and ignores it for a
click with `detail` 0, so a keyboard click after a press on the bar is a click
away again. `inline-code-links.spec.mjs` gains "a keyboard click after a press
on the bar still hides it", which fails in all three engines without this and
passes with it; the bar's other specs still pass. The drag-off and touch lines
of the review are read from the code rather than run: a drag off the bar makes
a click whose press began in it, and a tap's compatibility `mousedown` and
`click` (`detail` 1) behave as a mouse's. The decision is written above.

Reviewed by: the same read-only subagent, rereading the staged diff after the fix.

## What was done

2026-12-12. **Done and tested, by machine in all three engines and by hand in
real Firefox.** Erez ran section 1 of tests/fixtures/hand-check.md, "The
format bar in real Firefox", which is the hand check above, and reported it
good. That ticks the last open box. No code changes.

Status: done

Reviewed by: a read-only subagent that had not seen the work, against the staged diff by docs/reviewer.md. All five questions held; it found nothing.
