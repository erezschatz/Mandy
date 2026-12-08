# The Safari checks, gathered for the pass before 1.0

## Context

Asked by Erez on 2026-12-08. Real Safari is not run by hand until stage 5 of
the editing-core rewrite, the last before 1.0 — decided on 2026-10-17 and
written in [docs/REWRITE.md](../docs/REWRITE.md)'s stage 5 line. The two
fixes before this one, [paragraph-joined-into-heading.md](paragraph-joined-into-heading.md)
and [quote-opening-item-emptied.md](quote-opening-item-emptied.md), each
ended by asking for a Safari run at once, in their own records, where the
pass would have to find them one task file at a time. The other checks owed
by a person are in one document, `tests/fixtures/hand-check.md`, but for one:
[raw-spelling-alt-and-label.md](raw-spelling-alt-and-label.md) left opening
and pasting its two shapes in a real browser to Erez, in its record and in no
document.

### The plan

One stage, documents only: `tests/fixtures/safari-check.md`, the protocol and
the document it runs on, in `hand-check.md`'s form, holding the two task
files' Safari recipes as its sections; a paragraph in REWRITE.md's stage 5
saying the pass runs that file and that a change needing Safari adds its
check there; the same in `docs/architecture/tests.md` beside `hand-check.md`;
and a section 7 in `hand-check.md` for raw-spelling-alt-and-label's shapes.

- [x] `tests/fixtures/safari-check.md` → holds every Safari-as-shipped recipe a task file has asked for since `hand-check.md` was written, each section naming its task file

## Review · 2026-12-08

A reviewer under [docs/reviewer.md](../docs/reviewer.md) ran sections 1 and 3
in Playwright's WebKit and through the fuzz's page: every `diff` expectation
held, and the fixture opens with no divergence.

### The reopened quote shows no empty line above `one`

**Found** — section 3 said the reopened quote shows an empty quoted line above
`one`; the line is read back as a gap, which draws as nothing. Answered by the
change.

**Done when**

- [x] section 3's reopen step → the quote in the first bullet holding `one`, with no empty line above it
- [x] section 3's step after Enter, and its `diff` step → unchanged

**Not asked** — keeping the empty paragraph across a reopen; editing quote-opening-item-emptied's recorded recipe.

### The search claim left out a hand check that no document held

**Found** — raw-spelling-alt-and-label's record left a real-browser check to
Erez that neither document held, and the drag step went unmentioned. Answered
by the change: the record says what the search found, and the check is
`hand-check.md`'s section 7.

**Done when**

- [x] the record → names the two Safari recipes, the drag step in section 6, and the raw-spelling check
- [x] raw-spelling-alt-and-label's hand check → a section of `hand-check.md`
- [x] the Context's sentence on `hand-check.md` → true as the commit lands

**Not asked** — moving non-Safari checks into `safari-check.md`.

## What was done

2026-12-08, the one stage. **Done, untested**: documents only, so no suite
reaches them but the fuzz, which opens `hand-check.md`. Every task file
changed since `8be2b1b`, which made
`hand-check.md`, was searched for a hand recipe. It found the two Safari
ones, both now in `safari-check.md`, the input-method step its own section;
the drag step of [dragged-block-start.md](dragged-block-start.md), already in
`hand-check.md`'s section 6; and raw-spelling-alt-and-label's, now
`hand-check.md`'s section 7, with its two shapes in the document so that
opening it is the first check. The two task files keep their recipes as
written, since their records stand; `safari-check.md` names them, and its
section 3 says what the reopened quote shows, which quote-opening-item-emptied's
recipe got wrong: no empty line above `one`, since the file cannot hold an
empty paragraph. `hand-check.md` is one of the fuzz's fixtures, so the change
to it was run through `npm test`.

Reviewed by: a general-purpose subagent under docs/reviewer.md that had not seen the work; section 7 and the reworded reopen line were not read again
