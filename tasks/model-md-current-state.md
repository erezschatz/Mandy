# docs/architecture/model.md as a description of the running code

## Context

Named on 2026-12-07 by tasks/claude-md-split.md, which moved CLAUDE.md's model
sections verbatim into `docs/architecture/model.md` and left the rewrite for a
task of its own, so that the move could be checked against the text it
replaced. Started the same day from the session that ran the split.

The file is about 1,190 lines written as TODO 3.1's stages landed: "under the
flag", "slice 4 gave it…", "until stage 4", step numbers, a stage's closing
date, and paragraphs about the old core that is gone. Its opening tells the
reader to read "under the flag" as *now*. A session reading it to change
`front/model.js` has to translate every paragraph from history into the
present before it can use it.

### The plan

One commit, since the rewrite is one document and is checked as a whole.

1. **Check the claims.** Every function, field, rule and measurement the file
   names is checked against `front/model.js`, `front/model-input.js`,
   `front/undo.js`, `front/markdown-style.js` and `front/markdown-parser.js` as
   they are now (and `renderers.js` / `app.js` where it names them). What the
   code no longer does is corrected, not carried.
2. **Rewrite as current state.** Organised by subsystem rather than by stage:
   document state and the two doors, maths, the model's structure (tiling,
   containers, recorded spellings, the inline tree and its offsets), the
   emitter, the renderer and the selection mapping, the input layer (text,
   structure, composition, paste and drop, formats and block commands, tables),
   save fidelity, execCommand, undo. Kept: every decision and its reason, every
   measurement that still justifies a rule (the render timing, the state size,
   the `execCommand` finding, the engine measurements behind a binding).
   Dropped: when a slice or step landed, which stage was open, and what the old
   core or the flag did, except where the old behaviour is the reason for a
   rule. That history stays in docs/REWRITE.md and CHANGELOG.md, and the file
   says so.
3. **CLAUDE.md agrees.** Its "The document model" section is checked against
   the rewritten file and changed only where they disagree.

- [x] Every rule and reason in the file before the rewrite is in the file after it, checked by a reader that had not seen the work, comparing the two
- [x] No sentence in the rewritten file describes a stage, slice, step or flag as the state of things, `grep -n -E 'under the flag|slice [0-9]|step [0-9]|stage [0-9]' docs/architecture/model.md`

## What was done

2026-12-07: **done and checked.** `docs/architecture/model.md` is rewritten by
subsystem as a description of the running code, from 1,193 lines to 1,070,
with every decision, reason and still-relevant measurement kept and the stage
history left to docs/REWRITE.md and CHANGELOG.md. Every function and rule it
names was checked against `front/`; what the code no longer does was corrected,
and the CHANGELOG entry lists each correction. Dropped as history only, with no
rule behind them — examples, not the whole list: a state's `html` / `model`
choice and the flag read at capture; the `undoBreak` / `breakOnce` /
`runCommand` / `modelOwnsInput` paths that no longer exist; the three doors
"shut until built" (Code, TOC, Link — all built); Mermaid's place in the
render hand-off; TODO 1.1.8's note on a table caret; the per-stage hand-run
dates; the "twelve things" count; `app.js`'s old list handler as the
specification; the repo once having no blockquote; the superseded 0.19ms /
0.23ms saving; the check page's step becoming a regression check; and "the
keyboard stays the mechanism". The remaining "stage"/"slice"/"step" matches are
pointers to where docs/REWRITE.md records a decision or the tripwire, or to
when `legacy-storage.js` is deleted. The review's four findings are answered:
`markdownToHtml` is named as the old core's; the barrier keeps `modelTouch`'s
own reason, names the six confirmed by removal and says the later ones were
not, and the `structuredClone` and alias bullets keep their evidence and
reason; the CHANGELOG's count (sixteen besides `modelTouch`) and its list of
corrections are fixed; and model.md says a parked tab's return is not an
arrival, so CLAUDE.md's two doors agree with it unchanged. Docs only, so no
suite was run.

Reviewed by: a read-only general-purpose subagent that had not seen the work, against the staged diff and this file, briefed with docs/reviewer.md. It compared the old and new model.md section by section and spot-checked the new claims against `front/`; its four findings are the Review section below.

Status: done

## Review · 2026-12-07

### model.md still names a function that no longer exists

**Found** — `docs/architecture/model.md`, the renderer's first bullet, said the
output is what `markdownToHtml` produces; that function is gone from `front/`.

**Done when**

- [x] The renderer bullet names no function missing from `front/` → it says `md.render`, and names `markdownToHtml` as the old core's
- [x] The other old-core names (`undoLocateOffset`, `indexMarkdownBlocks`, `markdownSegments`, `execcommand.js`) → each introduced as the old core's or as living in `legacy-storage.js`

**Not asked** — A new section on the old core.

### The copy-before-write barrier lost a reason and some of its evidence

**Found** — model.md, Undo, "The barrier is the rule": `modelTouch`'s own
barrier's reason, the per-function removal evidence, the `structuredClone`
measurement's provenance and the alias `Map`'s reason were dropped or weakened.

**Done when**

- [x] The barrier bullet → says `modelTouch`'s own fails nothing when removed and stays for a writer not yet written
- [x] The barrier bullet → says each of the original six was confirmed by removal, and that the later ones were not each confirmed
- [x] The `structuredClone` bullet → names markdown-it 13.0.1 and the suite's reproduction
- [x] The alias bullet → keeps that a later alias stays isomorphic without further work
- [x] The rest of the Undo section → unchanged

**Not asked** — Re-running the sweep to re-measure.

### The CHANGELOG and the record misstate what the rewrite corrected and dropped

**Found** — CHANGELOG.md's new entry counted seventeen barriers, called the
Ctrl+B/I bindings and Cut and Copy formerly pending, and left out three
corrections; the record's dropped list was incomplete and said "done" with
both boxes open.

**Done when**

- [x] The CHANGELOG's barrier count → sixteen besides `modelTouch`
- [x] The CHANGELOG → no longer says Ctrl+B/I or Cut and Copy were pending
- [x] Every correction in the diff → in the CHANGELOG's list
- [x] The record's dropped list → names every item the review found, and says it gives examples
- [x] The record's status → agrees with its boxes

**Not asked** — Rewording the accurate parts of the entry.

### CLAUDE.md's "two doors" leaves out a route model.md names

**Found** — model.md named a parked tab's return through
`modelRestoreDocument` beside the two doors; CLAUDE.md says a document arrives
through the two doors only.

**Done when**

- [x] CLAUDE.md's two-doors bullet and model.md → agree, model.md saying a parked tab's return is not an arrival
- [x] CLAUDE.md's other model bullets → still agree with model.md

**Not asked** — Restructuring CLAUDE.md beyond that clause.
