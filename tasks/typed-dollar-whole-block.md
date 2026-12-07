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

### Backticks, 2026-12-07

The first review's second item, asked for next. A code span pairs through a
mark's delimiters the same way an equation does: backticks typed after `b` in
`a **b** c` and after ` c` save as `` a **b`** c` ``, which reopens as a code
span holding `** c`. The plan, one stage:

- The whole-block pass judges backticks as well as dollars. Candidates are the
  unescaped `` ` `` and `$` in fresh bytes; the block's signature is its
  sequence of `math` and `code_inline` tokens, walked into an image's
  children too, since an alt can hold either. A candidate whose escaping
  changes the signature takes the backslash, leftmost first, until none does.
  A fresh backtick can never belong to a code span the tree holds, since
  those are emitted from `code-span` nodes, so the reasoning that made the `$`
  rule safe carries over unchanged.
- The function is renamed from `modelEscapeStrayDollars` to
  `modelEscapeStrayPairs`, since it is no longer about one character.
- The `model` suite gains the review's two cases, plus a typed backtick
  pairing with an untouched code span's opener; `format-marks.spec.mjs` gains
  the bold case typed with real keys. Each new check is run against today's
  `model.js` first, to see it fail.
- docs/REWRITE.md, docs/architecture/model.md and the comments drop the
  backtick case from the open neighbours.

## Decisions

### 2026-10-03 · A stray `$` is judged by asking the parser about the whole block

**Decision** — after a block's leaves are emitted, each unescaped `$` in fresh text whose escaping changes the block's sequence of `math` tokens takes a backslash, leftmost first, repeated until none does; only fresh bytes are ever escaped.
**Rejected** — escaping every typed `$`, which writes `\$5` for every price a person types; extending `modelEscapeText`'s per-leaf judgement, which cannot see a partner `$` in another leaf; escaping the untouched `$` of a pair, which rewrites bytes nobody edited.
**Why** — maths pairs straight through a mark's delimiters, so only the whole block can say whether a `$` pairs, and the parser is the only judge that agrees with the parser.

### 2026-12-07 · Backticks and dollars are judged in one pass, on one signature

**Decision** — the whole-block pass takes `$` and backtick candidates together and compares the block's `math` and `code_inline` tokens as one sequence.
**Rejected** — a second pass for backticks after the `$` one, which would judge each character against a block the other pass has not settled; escaping every typed backtick, which writes `` \` `` into prose that only mentions one.
**Why** — the two constructs interact: a code span hides a `$` from `mathSpan`, and an equation hides a backtick from the code-span rule, so escaping one can change what the other pairs with, and only a judgement on both at once is stable.

### 2026-12-07 · A run of typed backticks is one candidate, and a block that already parses right is left alone

**Decision** — a run of backticks typed side by side is escaped whole or not at all, and the pass escapes nothing once the block parses as it would with every candidate escaped, checking that before the first escape too.
**Rejected** — judging each backtick alone on "escaping it changes the signature", which the review measured writing a backslash before every backtick of a lone `` `` `` in 1,862 of 20,000 fuzzed edits; judging each candidate by whether it is needed with all the others escaped, which misreads a run the same way.
**Why** — the code-span rule reads a run as one delimiter, and a backslash does not stop a span closing on the backtick after it, so escaping part of a run makes a new span out of the rest; only the whole run, judged against a fixed target, says whether the run pairs.

### 2026-12-07 · A unit that changes which pairings there are is escaped before one that changes only what a pairing holds

**Decision** — each round of the pass first looks for the leftmost unit whose escaping changes the block's pairings themselves (their kinds and delimiters), and only when none does, the leftmost whose escaping changes anything.
**Rejected** — plain leftmost-first on any change, which the review found escaping a typed backtick inside a wrongly paired equation before the `$` that paired it.
**Why** — a unit inside a wrong pairing changes only that pairing's content when escaped, so it looks as if it matters when it does not; a change to which pairings exist is the evidence that a unit is taking part in one.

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

- [x] Two typed backticks either side of `**` in `a **b** c` → file reopens with bold `` b` `` and text `` c` ``, no code span
- [x] A typed backtick pair inside one leaf → unchanged from today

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

## What was done

2026-12-07, backticks. **Done and tested by machine in all three engines.**
The plan in Context landed as written: the whole-block pass, renamed
`modelEscapeStrayPairs`, judges backticks as well as dollars, against the
block's `math` and `code_inline` tokens with an image's alt walked too. The
`model` suite's three new checks pass, and the two cross-leaf ones fail against
`5bb2b1d`'s `model.js`; the third pins the in-leaf case's output, which the
old code already gave (`` a b \`x` ``). `format-marks.spec.mjs`'s new case
fails in all three engines without the fix and passes with it. `npm test`
passes, and so do the inline-code, format-marks, equation, table-cell, save
and round-trip specs. The first review's second item is closed; its third, the
`$` typed inside a code span, stays open. The CHANGELOG has the prose.

Reviewed by: a read-only subagent that had not seen the work, against the staged diff, briefed with docs/reviewer.md. It ran the suites and two Playwright specs, fuzzed 20,000 typed edits against this `model.js` and `5bb2b1d`'s, and found the one item in the Review below.

## Review · 2026-12-07 (backticks)

### A typed run of two or more backticks is backslashed even when it pairs with nothing

**Found** — `modelEscapeStrayPairs` escaped a candidate whenever escaping it changed the signature, without asking whether the block already parsed right. Escaping the second backtick of a lone `` `` `` makes a code span holding `\`, which changes the signature, and the next round escapes the first to undo it: `` `` `` typed before `a b` saved as `` \`\`a b ``, where `5bb2b1d` saved it bare. 1,862 of 20,000 fuzzed edits rendered right both ways and wrote more backslashes here.

**Done when**

- [x] `` `` `` typed into `a b` with nothing else in the block → saves `` ``a b `` and reopens as the same text
- [x] ```` ``` ```` typed before `a`, with an untouched `` `x` `` further on → saves ```` ```a `x` b ````, and `x` stays a code span
- [x] `` `` `` typed after `b` in `a `x` b` → saves ``a `x` b`` `` with no backslash
- [x] `` `` `` typed after `b` in `a **b** c` and `` ` `` typed after ` c` → nothing pairs, and no backslash is written where the bare bytes already reparse right
- [x] Two typed backticks either side of `**` in `a **b** c` → still saves `` a **b\`** c` `` with no code span
- [x] A typed backtick before an untouched `` `x` ``'s opener → still saves `` \`a `x` b ``, with `x` kept
- [x] A typed backtick pair inside one leaf → still saves ``a b \`x` ``
- [x] A fresh `$` that pairs with nothing (`a **b$** c$5`) → still bare

**Not asked** — escaping inside an edited autolink, already broken before and on the per-leaf path; the `$` typed inside a code span after a price, already open; any change to the code-span rule.

## What was done

2026-12-07, the backtick review answered. **Done and tested by machine.** A
run of typed backticks is now one candidate, escaped whole or not at all, and
the pass stops — or never starts — once the block parses as it would with
every candidate escaped; the decision above has the rejected alternatives. The
`model` suite gains four checks for the review's first four lines, each failing
before this and passing now; the other four lines were already checks and
still pass. The reviewer's fuzz, rerun over two seeds of 20,000: never worse
than `5bb2b1d`, about 3,200 cases fixed, the same cases right as the first
version of this change, and one output differing from `5bb2b1d` where both are
right — a backslash more before a backtick that `` h\`x`\$ere `` did not need.
`npm test` and the six specs pass in all three engines.

Reviewed by: the same read-only subagent, rereading the staged diff after the answer.

## Review · 2026-12-07 (backticks, second reading)

### A typed backtick or `$` inside a wrongly paired span is backslashed though it pairs with nothing

**Found** — `modelEscapeStrayPairs` took the leftmost unit whose escape changed the signature, and the signature includes each pairing's content, so a fresh unit inside a wrongly paired equation or code span was taken before the unit that paired it: `costs $5 and `y` here` with `` ` `` typed after `h` and `$` after `e` saved `` h\`e\$re ``, where `5bb2b1d` saved `` h`e\$re ``. 1 and 22 of 20,000 fuzzed edits on two seeds; never a change to what renders.

**Done when**

- [x] `costs $5 and `y` here`, `` ` `` typed after `h` and `$` after `e` → saves ``costs $5 and `y` h`e\$re``
- [x] A fresh `$` inside a code span that fresh backticks would wrongly pair → only the backticks are escaped
- [x] Every case in the current Review boxes → unchanged

**Not asked** — the `$` typed inside a code span after a price, already open; autolinks.

## What was done

2026-12-07, the second reading answered. **Done and tested by machine.** Each
round of the pass now prefers the leftmost unit whose escape changes which
pairings there are — their kinds and delimiters, not their content — and falls
back to any change only when none does; the decision above says why. The
`model` suite gains the review's case, failing before and passing now; its
second line holds by the same rule, and the rest are the existing checks, which
pass. The reviewer's fuzz, rerun on seeds 1, 3 and 11 at 20,000 each: never
worse than `5bb2b1d`, the same cases fixed as before, and 0, 2 and 11 outputs
differing from `5bb2b1d` where both are right — some with a backslash fewer,
some with one more, as in `` \`\$\`\`\$5a `` against `` `\$``\$5a ``, where
leftmost-first still takes a backtick whose escape happens to change the
pairings. None changes what renders. `npm test` and the six specs pass.

Reviewed by: the same read-only subagent, rereading the staged diff after the answer.

