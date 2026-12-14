# The hand check's screen-reader and dictation sections wait for the accessibility phase

## Context

Asked by Erez on 2026-12-14, while running tests/fixtures/hand-check.md: he
had asked on 2026-12-09 that accessibility be put off to a phase of its own
(D155, in [write-read-back-check.md](write-read-back-check.md)), and two
sections of the hand check were still asking for it before 1.0 — section 5,
a screen reader hearing a repeated toast, which held the three open lines of
[4.15-repeated-error-toasts.md](4.15-repeated-error-toasts.md), and section 8,
macOS dictation, which held the open box of
[typed-newline-throws.md](typed-newline-throws.md).

What changes: the two sections' steps go to docs/ROADMAP.md, "Accessibility,
taken as a whole"; the hand check keeps their headings as stubs so sections 9
to 11 keep the numbers other files name; the four boxes are ticked as moved,
each saying it was not run. One stage, no code.

## Decisions

### 2026-12-14 · The screen-reader and dictation hand checks move to the accessibility phase

**Decision** — sections 5 and 8 of tests/fixtures/hand-check.md move, steps and all, to the accessibility section of docs/ROADMAP.md, and the boxes they held in 4.15 and typed-newline-throws are ticked as moved and not run, so neither task waits on them for 1.0. The hand check keeps the two headings as stubs.
**Rejected** — leaving them in the 1.0 hand check, as D154 left section 5 on 2026-12-09 ("whether a polite toast is heard is section 5's"), a clause this decision makes untrue while D154's own choice, no screen-reader step in section 10, stands; opening the accessibility task file now to hold the boxes, which D155 says is written when the phase is picked up, with its plan; renumbering the hand check's sections, which other task files and a spec name by number.
**Why** — Erez's word of 2026-12-14: accessibility was put off as a whole, and these two are part of it. Dictation is there because he counts it so; what its section measures is an input question, whether a real input sends a line ending inside one insertion, and the roadmap entry says that.

## What was done

2026-12-14: **done; nothing to test.** The two sections are in
docs/ROADMAP.md as they stood, less what tied them to the hand-check file, and
are stubs in tests/fixtures/hand-check.md; docs/architecture/tests.md and the
hand check's opening say so. The four boxes are ticked as moved, in the two
task files. Neither check has been run by anyone. CHANGELOG.md has the prose.

The reader's four findings are the Review below, each answered in this commit.
The fourth found something older: 4.15's first record says the look of the
"×n" count was never checked by hand, and no box ever held it, so ticking the
screen-reader lines would have let the plan read 4.15 as done. 4.15 gains an
open box for it instead, and stays open.

Reviewed by: a read-only subagent (unities:validator) that had not seen the work, carrying out docs/reviewer.md against the staged diff and the three task files. It read once and sent the change back with the four findings below; the answers are wording in docs and were not read again.

## Review · 2026-12-14

### Section 10 of the hand check still says section 5 hears a polite toast

**Found** — tests/fixtures/hand-check.md, section 10's opening: "Section 5 checks that a polite toast is heard", when section 5 is now a stub.

**Done when**

- [x] Section 10's opening is read → it claims no screen-reader check the 1.0 hand check makes; all of it waits for the accessibility phase
- [x] Section 10's steps → unchanged
- [x] The stubs at 5 and 8 and the numbers of sections 6, 7, 9, 10 and 11 → unchanged

**Not asked** — no edit to D154's text or to write-read-back-check.md's committed review and record.

### The moved checks lost the hand check's preamble

**Found** — docs/ROADMAP.md, the two moved checks: in the hand check they ran under "Before you start", with the render verify on and a divergence warning counted as a failure, and under "What to send back"; moved, they said neither, nor where a result is written.

**Done when**

- [x] "Dictating a new line" read on its own → run with `modelVerifySetEnabled(true)`, a render-diverged warning a failure
- [x] "A screen reader hears a repeated message" read on its own → the same
- [x] Either read on its own → it says what a run reports and where that is written
- [x] The bold and italic steps of both → unchanged

**Not asked** — no accessibility task file and no plan for the phase; no new steps.

### The decision named D155 for what D154 decided

**Found** — this file's decision, **Rejected**: "as D155 left section 5", when the decision that left the polite-toast check to section 5 is D154.

**Done when**

- [x] The decision as compiled → names D154 and the clause of it that no longer holds
- [x] D154 and D155's own text → unchanged

**Not asked** — no rewrite of the Decision or the Why. No `Supersedes: D154` line was added: D154's choice stands and one clause of its wording is overtaken, said in the entry; whether that counts as reopening is Erez's to say.

### 4.15 would read done with its count never looked at

**Found** — docs/PLAN.md, 4.15's line went from three boxes open to done, while tasks/4.15-repeated-error-toasts.md's first record says how the "×n" count looks, in either theme, was not checked by hand, and no box held that.

**Done when**

- [x] 4.15 read with its PLAN line → an open box holds the look of the count in both themes, and the plan shows it open
- [x] typed-newline-throws' PLAN line → done; it has nothing else outstanding

**Not asked** — no edit to 4.15's committed records; no new hand-check section.
