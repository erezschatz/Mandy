# A typed `$` is judged against the whole block

## Context

Written 2026-10-03 as part of TODO 3.1's slice 2, step 4 (the emitter's
escaping), on a worktree branch (`claude/wizardly-rosalind-7c9680`, `877b01a`)
that was never merged. Found there on 2026-12-07 while clearing out stale
worktrees, and landed on `main` from that commit, rebased onto `69767ac`.

The emitter escapes fresh text one leaf at a time, and a `$` cannot be judged
that way: `mathSpan` scans the raw source straight through a mark's
delimiters. A `$` typed inside `**b**` and another typed after it each look
literal alone, and together `a **b$** c$` reparses as an equation that
swallows the closing `**`. A typed `$` can likewise pair with an untouched
equation's opener, or close an untouched price. When the fix was written this
reached no file, since saving still went through Turndown; since stage 4 this
emitter is the save path, and on `main` at `37daae7` all three shapes are
written into the file as equations.

The plan, unchanged from 2026-10-03: `modelInlineSource` records where fresh
text lands; `modelEscapeStrayDollars` asks the real parser about each
unescaped `$` in fresh text against the whole emitted block, and escapes the
leftmost one whose escaping changes the block's `math` tokens, until none
does. Only fresh bytes are candidates, so untouched leaves keep their `raw`
(D1). One stage.

- [x] The `model` suite's four `$` checks pass, and the first three fail against `main`'s `model.js`
- [x] `format-marks.spec.mjs` types `$` inside a bold word and after it, in Chromium, Firefox and WebKit, and the save path writes `a **b\$** c$`

## Decisions

### 2026-10-03 · A stray `$` is judged by asking the parser about the whole block

**Decision** — after a block's leaves are emitted, each unescaped `$` in fresh text whose escaping changes the block's sequence of `math` tokens takes a backslash, leftmost first, repeated until none does; only fresh bytes are ever escaped.
**Rejected** — escaping every typed `$`, which writes `\$5` for every price a person types; extending `modelEscapeText`'s per-leaf judgement, which cannot see a partner `$` in another leaf; escaping the untouched `$` of a pair, which rewrites bytes nobody edited.
**Why** — maths pairs straight through a mark's delimiters, so only the whole block can say whether a `$` pairs, and the parser is the only judge that agrees with the parser.

## What was done

2026-12-07. **Done and tested by machine.** The
`877b01a` change lands as written, with one conflict: `main` has since taught
the code-span case to recompute its fence, and that case now writes through
the recorded emit. The `model` suite's four checks pass, the first three fail
against `main`'s `model.js`, `npm test` passes, and the Playwright specs that
type equations, save, and edit table cells pass in all three engines.
`format-marks.spec.mjs` gains a case typing the two dollars with real keys,
which fails in all three engines against `main`'s `model.js`; it stands in for
a hand check, since nothing here is engine-blind. Of the
two neighbouring cases left open on 2026-10-03, the backslash typed straight
before an untouched equation is still open on `main` (`a q\$x$ b` loses the
equation), as docs/REWRITE.md says. `sw.js` goes to v1.114.

Reviewed by: a read-only subagent that had not seen the work, against the staged diff, briefed with docs/reviewer.md. It ran the suites and the Playwright case, fuzzed 20,000 typed edits against the fix (no mismatch; 12,551 against `main`'s `model.js`), and found the four items in the Review below.

## Review · 2026-12-07

### The record leaves out the other callers this change alters

**Found** — `modelInlineSource` is also the judge for the format commands' readback (`readable`, `modelInlineReadable`), for table cells (`modelTableLines`, `modelTableJudge`) and for `modelCellBlocks`, and all of them now get the escaping: Bold over `b$` in a typed `a b$ c$` was refused on `main` and now applies, writing `a **b\$** c$`. docs/REWRITE.md named only `modelEmitLeaf` and the drag fragment.

**Done when**

- [x] Bold over `b$` in a typed `a b$ c$` → applies, file reads `a **b\$** c$`
- [x] A typed `$` pair in a table cell around `**x**` → cell saves `**x\$** y$`, the table judge accepts it
- [x] A format command on a tree with no fresh `$` → same result as on `main`

**Not asked** — no change to code; this is about what the record says.

### Maths is not the only construct that pairs across a mark's delimiters

**Found** — the decision's **Why**, the CHANGELOG and the `modelEscapeText` comment said maths is the one construct that pairs through a mark. Code spans do too: backticks typed after `b` in `a **b** c` and after ` c` save as `` a **b`** c` ``, which reopens as a code span holding `** c`. The same on `main`, so not a regression.

**Done when**

- [ ] Two typed backticks either side of `**` in `a **b** c` → file reopens with bold `` b` `` and text `` c` ``, no code span
- [ ] A typed backtick pair inside one leaf → unchanged from today

**Not asked** — fixing it in this change; recording it as open meets the finding.

### A `$` typed inside a code span can close an untouched price

**Found** — in `` costs $5 `x` y ``, a `$` typed after `x` inside the code span saves `` costs $5 `x$` y ``, which reopens as an equation. A code span's bytes cannot take a backslash and the untouched `$` is never a candidate. The same on `main`; nothing listed it as open.

**Done when**

- [ ] A `$` typed inside a code span after an untouched `$5` → file reopens with the price as text and the code span `` x$ ``
- [ ] A `$` typed inside a code span with no `$` before it → unchanged

**Not asked** — escaping the untouched price's `$`, which the decision rejects, without recording a decision first.

### "The typed one is escaped" holds only across leaves

**Found** — the CHANGELOG said that where an untouched `$` pairs with a typed one, the typed one is escaped. Within a leaf that was edited the whole leaf is fresh: type ` x$` after `costs $5 and`, make `and` italic, and the file saves `costs \$5 *and* x$`.

**Done when**

- [x] Typing ` x$` after `costs $5 and`, then italic on `and` → the record says an edited leaf's older `$` can be the one escaped
- [x] The suite's untouched-leaf case → still `costs $5 **and** morex\$`

**Not asked** — tracking which characters inside a leaf were typed, unless recorded as a decision first.

## What was done

2026-12-07. **The record answered; the two open cousins not started.**
docs/REWRITE.md's step 4 now names every caller the pass reaches and the
edited-leaf case, and lists the two constructs the review found among the
cases still open; docs/architecture/model.md's emitter section, rewritten on
`main` in the meantime, gains a bullet for the rule. The CHANGELOG, the decision's **Why** and the comments on
`modelEscapeText`, `modelInlineSource` and `modelEscapeStrayDollars` no longer
say maths is the only construct that pairs through a mark. The first item's
boxes are ticked on the reviewer's measurements, not on a check in a suite.
The second and third items' boxes stay open: they are the same on `main`, and
this task keeps them. No code changed beyond comments.

Reviewed by: the same read-only subagent, rereading the staged diff after the answers.

## Review · 2026-12-07 (second reading)

### Two places still say `$` is the only cross-mark case

**Found** — docs/REWRITE.md step 4's lead ("Every other construct pairs inside the bounds of the mark") and the `modelEscapeStrayDollars` header ("the one character it cannot settle") contradicted the backtick case listed beside them.

**Done when**

- [x] REWRITE step 4's lead and the `modelEscapeStrayDollars` header → no longer say `$` is the only character or construct that pairs across a mark
- [x] The comments on `modelEscapeText` / `modelInlineSource`, the decision **Why**, the CHANGELOG and model.md → unchanged

**Not asked** — code changes.

### The list of open neighbours is incomplete and points to the wrong file

**Found** — model.md's new bullet and the CHANGELOG named three open neighbours, leaving out the digit typed after an untouched equation, and the bullet said all three were kept in this task file, which keeps only two.

**Done when**

- [x] model.md's bullet → names the four neighbours docs/REWRITE.md keeps open, and says which two this task also keeps
- [x] The CHANGELOG's list of what is still open → matches docs/REWRITE.md

**Not asked** — new task items or a code fix for any of the neighbours.

## What was done

2026-12-07. **Done; wording only.** Both items of the second reading are
fixed as their lines say: REWRITE's lead and the function header say "a"
character rather than "the one", and model.md and the CHANGELOG list all four
open neighbours with where each is kept.

Reviewed by: the same read-only subagent, whose second reading found these two; the fixes are the wording its Done-when lines name.

