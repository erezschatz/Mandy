# CLAUDE.md split into a core and docs/architecture/

## Context

Raised by Erez on 2026-12-07: "One thing that keeps popping up is that
CLAUDE.md is too long." Measured that day, it is 2,702 lines and about 30,000
words, and every session loads all of it before any work starts. By section:
the model 936 lines, the tests and the browser checks 417, the menu bar and
the format bar 311, links and heading anchors 114, everything else about 900.
The model section was written as each stage of the rewrite landed, so it reads
as history ("under the flag", "slice 4 gave it…") and tells the reader to
read "under the flag" as *now*. The Unities procedure says the same thing from
the other side: a CLAUDE.md over a few hundred lines is a place to put less,
not more (docs/UNITIES.md, the survey).

### The plan

CLAUDE.md keeps what every session needs: the commands, how a change is made,
the Unities, the division of labour, and the traps that bite in any change,
each with a line or two of why and a pointer. The rest moves to
`docs/architecture/`, one file per subsystem, which a session reads when its
work touches that part. Each move is **verbatim**, so a reader can check that
the text removed from CLAUDE.md is the text added to the new file, and only
the headings and the references that now cross a file are changed. One stage
per commit:

1. **Tests.** "Tests" and "The browser checks" go to
   `docs/architecture/tests.md`. CLAUDE.md keeps the commands, the two rules
   about test data, the rule that a change no suite reaches is reported with a
   recipe and not as verified, and a pointer.
2. **The model.** "Document state", "The model", "Save fidelity",
   "execCommand" and "Undo" go to `docs/architecture/model.md`. CLAUDE.md keeps
   the two doors and one way out, `modelTouch` as the only door to an edited
   block, and that every `beforeinput` is cancelled.
3. **Documents.** "Links and heading anchors" (which also holds the autosave,
   `documentKey` and tabs), "The document versus the file", "The unsaved-work
   guard", "Lazy loading", "The two HTML exports", "Server" and "Degrading
   without the server" go to `docs/architecture/documents.md`. CLAUDE.md keeps
   the `documentKey` rule, the server's two security properties, the lazy
   loaders, and the two traps that write into the user's file.
4. **The interface.** "The menu bar", "The format bar", "The outline" and
   "Notifications" go to `docs/architecture/interface.md`. CLAUDE.md keeps that
   menus are defined in `TOOLBAR_MENUS` only, the lowercased-key rule, and that
   nothing uses `alert()` or `confirm()`.
5. **The core.** What is left is condensed: the editing-core preamble, the
   shared global scope and the load order, the three registries. The pointers
   that name CLAUDE.md's moved sections from living files (docs/SPEC.md,
   docs/MARKDOWN.md, tests/browser/package.json, code comments) are moved with
   each stage. Task files, CHANGELOG.md and docs/REWRITE.md are history and
   keep what they said.

Rewriting `docs/architecture/model.md` as a description of what runs now,
rather than of how each stage arrived, is a later task: done in the same
commit as the move, nobody could check the move.

- [ ] CLAUDE.md is under 500 lines, `wc -l CLAUDE.md`
- [ ] Every line removed from CLAUDE.md is in a `docs/architecture/` file or is
  replaced by a summary that points to one, checked by the reader of each stage

## Decisions

### 2026-12-07 · How the code works lives in docs/architecture/, and CLAUDE.md points to it

**Decision** — CLAUDE.md holds the rules and traps every session needs and
points to one file per subsystem under `docs/architecture/` for how the code
works and why. `docs/SPEC.md` points to that folder.
**Rejected** — Keeping it all in CLAUDE.md, which loads 30,000 words into every
session. Splitting CLAUDE.md with `@` imports, which loads the same text.
Moving it into docs/REWRITE.md, which is the design and history of one task.
**Why** — A session reads CLAUDE.md whole before it knows what it will touch;
a subsystem file it reads when the work reaches that subsystem. The trap that
must not be missed stays in CLAUDE.md as a line, with the detail one link away.
Supersedes: D16

## What was done

2026-12-07, stage 1: **done.** "Tests" and "The browser checks", 419 lines,
moved verbatim to `docs/architecture/tests.md`, with the headings one level up,
the relative links made to work from `docs/architecture/`, and a title and an
opening paragraph added saying what the file holds and when to read it. CLAUDE.md
has a 24-line Tests section in their place. Its Commands section and Save
fidelity's break-test pointer, `tests/browser/package.json`, the header of
`open-edit-save.spec.mjs` and docs/SPEC.md point at the new file; SPEC.md
points to `docs/architecture/` for what has moved and to CLAUDE.md for the rest
until stage 5. CLAUDE.md is 2,310 lines.
No code changed, so no suite was run. Stages 2 to 5 are not started.
The review below found the record leaving out the added title and paragraph,
D69 claiming a SPEC.md pointer that was not there, and two living pointers to
the break-test recipe still naming CLAUDE.md; all three are answered above.
Later stages name every addition to a moved file.

Reviewed by: a read-only subagent that had not seen the work, against the staged diff, briefed with docs/reviewer.md. It compared the removed lines with the new file mechanically, found them identical apart from the headings, 13 rewritten links (all resolving) and the added opening, and checked D69 and the compiled record. Its three findings are the Review section below.

## Review · 2026-12-07

### The move is not verbatim: tests.md opens with a paragraph that is not in CLAUDE.md

**Found** — `docs/architecture/tests.md` lines 1–8, a title and a paragraph
that were not in CLAUDE.md, which the record and the CHANGELOG did not name.

**Done when**

- [x] The stage 1 record and the CHANGELOG entry name every difference between the removed text and tests.md → headings, links, the added title and paragraph
- [ ] Stages 2 to 4 → every moved file's additions are named in that stage's record (stage 2's are)

**Not asked** — Removing the paragraph.

### D69 says docs/SPEC.md points to docs/architecture/, but SPEC.md is unchanged

**Found** — `docs/SPEC.md` lines 4–7 and 68 still sent every mechanism to
CLAUDE.md.

**Done when**

- [x] docs/SPEC.md → points to `docs/architecture/`, and to CLAUDE.md for what has not moved
- [x] docs/SPEC.md line 68 → agrees

**Not asked** — Rewriting SPEC.md beyond its pointers.

### Two living pointers to the break-test recipe still name CLAUDE.md

**Found** — `tests/browser/open-edit-save.spec.mjs:3` and CLAUDE.md's Save
fidelity paragraph sent the reader to a recipe that moved.

**Done when**

- [x] The spec's header comment → names docs/architecture/tests.md
- [x] CLAUDE.md's Save fidelity reference to break-test.md → points to docs/architecture/tests.md
- [x] CLAUDE.md's other references to the Tests section (Commands, Making a change, Division of labour) → answered by the short section

**Not asked** — Editing task files, CHANGELOG.md or REWRITE.md.

## What was done

2026-12-07, stage 2: **done.** "Document state", "The model", "Save
fidelity", "execCommand" and "Undo", 1,182 lines, moved verbatim to
`docs/architecture/model.md`. The differences from the removed text, all of
them: headings one level up; relative links made to work from
`docs/architecture/`; a title and an opening paragraph added, saying what the
file holds, that "under the flag" reads as *now*, and when to read it; and
"(see `documentKey` below)" now points to CLAUDE.md, where that paragraph
stays until stage 3. CLAUDE.md has a 39-line "The document model" section in
their place and is 1,167 lines. Pointers moved with it: the format bar's and
the outline's in CLAUDE.md, docs/MARKDOWN.md's two, and two comments in
`front/model.js` (comments only, so no suite was run). Stages 3 to 5 are not
started.

The review below found the summary stating the parser-judges rule more
strictly than the moved text and leaving out three rules that fail silently,
and one comment in `front/model-input.js` still pointing at CLAUDE.md. All
three are answered: the summary now says a tree is fixed at its edges or
refused, carries the synthetic `input`, the composition and the
`mathSpan`/`hasMathSpan` rules, and is 47 lines, and the comment names the
new file. CLAUDE.md is 1,175 lines.

Reviewed by: a read-only subagent that had not seen the work, against the staged diff, briefed with docs/reviewer.md. It rebuilt the five removed ranges from HEAD and diffed them against the new file, finding only the 16 rewritten links (all resolving), the added opening and the `documentKey` pointer; its three findings are the second Review section below.

## Review · 2026-12-07, stage 2

### The summary says a format result the parser does not read back is refused; the moved text says it is fixed at its edges or refused

**Found** — CLAUDE.md, "The document model", the token bullet, against
docs/architecture/model.md's slice 7 step 3.

**Done when**

- [x] CLAUDE.md's statement of the parser-judges rule → fixed at its edges or refused, never written
- [x] The other summary bullets → each still agrees with the moved text

**Not asked** — Expanding the bullet beyond the correction.

### Three silent-failure rules for the core are now only in model.md

**Found** — CLAUDE.md, "The document model": the synthetic `input`, no
render during a composition, and `mathSpan` with `hasMathSpan`.

**Done when**

- [x] A session reading only CLAUDE.md before adding a model command → learns that the command must send a synthetic `input` event
- [x] … before touching the render or input path → learns that nothing re-renders during a composition
- [x] … before changing the maths heuristics → learns that `mathSpan` and `hasMathSpan` change together
- [x] Rules the summary already carries → unchanged

**Not asked** — More than one line per rule.

### front/model-input.js still sends the reader to CLAUDE.md for the editor's description

**Found** — front/model-input.js:1818–1819.

**Done when**

- [x] model-input.js's header comment → names docs/architecture/model.md
- [x] The repointed comments at model.js:866 and 4896 → unchanged

**Not asked** — Rewriting the comment's "flag" wording.
