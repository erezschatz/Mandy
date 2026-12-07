# Every typed delimiter is judged against the whole block

## Context

Asked by Erez on 2026-12-07, after three fixes of one family landed the same
day (`5bb2b1d`, `75639f1`, `2830d25`; tasks/typed-dollar-whole-block.md). The
emitter makes typed text literal one leaf at a time (`modelEscapeText`), and
markdown pairs and cancels delimiters across the whole paragraph, so a
character typed next to a neighbour can change what the neighbour means. The
`$` and backtick cases are closed by a whole-block pass,
`modelEscapeStrayPairs`, which judges those two characters against the block's
equations and code spans. The reviewers' fuzz — random typed pieces into
fifteen kinds of paragraph, the written bytes reparsed and compared leaf by
leaf with the tree — still finds about 1,840 wrong in 20,000. About 700 are
inside an edited autolink; of the rest, the real shapes are:

- an emphasis run typed against a mark's own delimiters: `**` typed at the
  start of a bold word writes `****bold`, `**` typed inside it before a space
  writes `**bold **`code` bold**`, `~~` beside a strikethrough;
- a backslash typed straight before a delimiter: at the end of `*em*` it
  writes `*em\*`, before an equation `\$x$`;
- a digit typed straight after an equation, `$x$5`, which no backslash can
  fix.

### The plan

One stage.

- **The pass judges every typed character that can be markdown syntax**, not
  just `$` and backticks: `*`, `_`, `~`, `` ` ``, `$`, `\`, `[`, `]`, `!`,
  `<` and `&`. A run of `*`, `_`, `~` or backticks typed side by side is one
  candidate, since each is read as one delimiter run. Line-start markers stay
  `modelEscapeLineStarts`'s.
- **The signature becomes the block's whole inline meaning**: the rendered
  inline HTML, which says every mark, link, code span, equation and literal
  character. The target is the block rendered with every candidate escaped,
  which is what the tree holds — typed text is literal. The rules the `$`
  pass settled carry over: stop, or never start, when the block already
  renders as the target; prefer a candidate whose escape changes the block's
  token structure over one that only changes text; leftmost first.
- **A typed backslash is escaped by doubling it**, which the same mechanism
  does: a backslash inserted before it.
- **The function is renamed `modelEscapeStrayDelimiters`**, since it is no
  longer about pairs.
- **Not in this stage, recorded as open**: the digit after an equation, which
  has no escape; escaping inside an edited autolink, where a backslash is
  literal and the per-leaf pass should not have put one; the code span that
  loses its mark when its whole word is typed over.
- **Checks**: a `model` suite helper with the fuzz's own oracle — the written
  bytes reparsed, leaf by leaf against the tree — over the shapes above, each
  run against `2830d25`'s `model.js` first to see it fail; a Playwright case
  typing `**` into a bold word with real keys. The fuzz is rerun against
  `2830d25`, and must never be worse.

- [x] The `model` suite's new oracle checks pass, and fail against `2830d25`'s `model.js`
- [x] The reviewers' fuzz over three seeds finds no case right at `2830d25` and wrong after

## Decisions

### 2026-12-07 · Typed delimiters are judged on the block's whole inline meaning

**Decision** — the whole-block pass takes every typed character that can be syntax as a candidate, and judges against a description of every inline token — type, markup, code and maths content, attributes, and the text between them — with the target the block parsed with every candidate escaped.
**Rejected** — one signature per construct, extended as each was found (equations, then code spans), which is how the class kept reopening; the rendered HTML as the signature, which in the app would render every equation through the maths library on each try.
**Why** — typed text is literal, so the right reading is always the all-escaped one, and comparing against it whole catches any construct a typed character disturbs, including ones nobody has listed yet.

### 2026-12-07 · Text inside an autolink is never the whole-block pass's

**Decision** — an autolink's text is emitted without recording it as fresh, so no candidate lies inside one.
**Rejected** — letting the pass judge it, which doubled a typed backslash and wrote a different address, since a backslash is literal inside `<…>`.
**Why** — escaping exists to make a character literal, and inside an autolink everything already is; the leaf pass's own backslashes there are the separate open item below.

### 2026-12-07 · The pass starts from everything escaped and takes back what it can

**Decision** — when typed text does not already read right, the pass starts from every candidate escaped, which reads right by construction, and takes escapes back right to left a group at a time, halving a group that changes the meaning, then tries each escape left together with the next one left; it parses with the document's reference definitions.
**Rejected** — the leftmost-first search that preceded it, which tried every remaining candidate for each fix and took 2.5 s on a paragraph of forty bold words each holding typed `**`, now that every typed `_`, `&`, `!` and `*` is a candidate; parsing with no definitions, which cannot see a typed bracket making or breaking a `[text][label]` link.
**Why** — prose holds hundreds of harmless candidates and a few that matter, so asking about groups finds the few in a few dozen parses, and the final pair pass keeps a typed `[x]` bare where either bracket alone would break the link around it.

### 2026-12-07 · A drop is parsed with the document's reference definitions

**Decision** — a drag inside the editor writes its fragment and parses the drop with `modelReferenceEnv(doc, md)`, so a dragged `[text][label]` link lands as a link.
**Rejected** — keeping the drop's parse without definitions, where a dragged reference link landed as the flat text `[l][b]` and the whole-block pass, judging with definitions, would disagree with the parse that reads its output.
**Why** — the fragment is written and read back by the same rules only if both know the same labels, and a link moving as a link is what a person dragging it expects; a paste from outside keeps its own path.

## What was done

2026-12-07. **Done and tested by machine in all three engines.** The plan in
Context landed as written but for the signature, which is a description of
the block's inline tokens rather than the rendered HTML the plan named, by the
first decision below. `modelEscapeStrayPairs` is now
`modelEscapeStrayDelimiters`, whose candidates are the typed `*`, `_`, `~`,
backticks, `$`, `\`, `[`, `]`, `!`, `<` and `&`, runs as units, judged against
the block's whole inline meaning; autolink text is excluded, by the second
decision. The `model` suite gains fifteen oracle checks — eleven shapes the
fuzz found, nine of which fail against `2830d25`'s `model.js`, and four kinds
of typed text that must stay bare — and `format-marks.spec.mjs` types `**` into
a bold word, failing without the change in all three engines. The fuzz, with
brackets, `!`, `&` and `<` added to its pieces, over seeds 1, 3 and 11 at
20,000 each: never worse than `2830d25`, 665 to 826 more right per seed. Of
seed 1's 365 still wrong outside autolinks, 250 differ only by whitespace
typed at the block's edge, trimmed on purpose (D3), and 115 lose a mark whose
delimiter can no longer flank. `npm test` passes, and the whole Playwright
suite passes, 432 cases in three engines.

Open, found by this work and not fixed by it:

- a digit typed straight after an equation, `$x$5`, which no backslash
  fixes — moved to tasks/digit-after-equation.md and closed there;
- a mark whose delimiter can no longer flank: a space typed just inside it,
  `*e *` or `**b **`, or a letter typed against an `_` mark, `a_e_` — moved
  to tasks/typed-flanking-marks.md and closed there, but for punctuation at
  a mark's edge against a word, which that task keeps open;
- the leaf pass's backslashes inside an edited autolink, which write a
  different address — and a file holding `<http://a.com\\>` throws when
  Mandy opens it, at `2830d25` as now ("cannot recover the raw spelling of a
  text node") — moved to tasks/autolink-literal-text.md and closed there;
- a code span loses its mark when its whole word is typed over, where bold
  keeps it — moved to tasks/code-span-typed-over.md and closed there;
- a dragged continuation line that reads as a definition, `[b]: v`, lands as
  one and shows nothing — moved to tasks/dragged-block-start.md and closed
  there, with every other piece of a line that opens a block when it starts
  one.

Reviewed by: a read-only subagent that had not seen the work, against the staged diff, briefed with docs/reviewer.md. It reran the suites, three specs and the fuzz over three seeds, probed about sixty hand-made cases against `2830d25`, timed the pass on long paragraphs, and found the three items in the Review below.

## Review · 2026-12-07

### The record says the plan landed as written, but the signature changed

**Found** — the plan named the rendered inline HTML as the signature; what was built is a description of the tokens, which the first decision explains, yet the record said the plan landed as written.

**Done when**

- [x] The task file's What was done → says the signature is a token description rather than the rendered HTML the plan named, and points to the decision.
- [x] Every other claim in that section (fifteen checks, nine failing at `2830d25`, 665–826 per seed) → unchanged, since each checks out.

**Not asked** — rewriting the Context plan itself.

### The pass slows down sharply on a long paragraph of typed text

**Found** — `modelEscapeStrayDelimiters` reparsed the whole block once per remaining candidate for each fix, and ordinary prose supplies hundreds of candidates: 2,326 parses and 545 ms for a 4 KB typed paragraph with two cross-leaf fixes, 17,962 parses and 2.5 s for 40 bold words each holding typed `**`, on every emit of the block.

**Done when**

- [x] A 4 KB typed paragraph with two cross-leaf fixes → its emit costs about as many parses as candidates, not candidates × fixes.
- [x] A 2 KB paragraph with 40 bold words each holding typed `**` → its emit takes milliseconds, not seconds.
- [x] Typed prose that already reads right → still two pass parses per emit.
- [x] Every oracle check and fuzz seed → the same outcomes as now.

**Not asked** — caching escapes across emits in the tree, or changing the leaf pass.

### Reference links are invisible to the pass

**Found** — the pass parsed with an empty environment, so a `[text][label]` the document's definitions resolve read to it as plain text: `]` typed inside a reference link's text wrote `see [a]][b] here`, and `[b]` typed as prose where `b` is defined wrote a live link. Both wrong at `2830d25` too.

**Done when**

- [x] `]` typed inside the text of `[a][b]`, with `[b]` defined → reads back as a link whose text holds `a]`.
- [x] `[b]` typed as prose, with `[b]` defined → reads back as text.
- [x] `[z]` typed with no definition, or `[note]` in plain prose → still written bare.
- [x] `]` typed inside an inline link → still `\]`, as now.

**Not asked** — what happens when a link's own label is edited until it no longer resolves.

## What was done

2026-12-07, the review answered. **Done and tested by machine in all three
engines.** The pass now starts, when typed text does not already read right,
from every candidate escaped and takes escapes back in groups, right to left,
halving a group that changes the meaning, then tries each escape left with its
escaped neighbour; it parses with the document's reference definitions, which
the two `defines` builders now hand over as `defines.labels`. The second
decision above has the reasons. The `model` suite gains four reference-link
checks, read back inside the whole document, and three that count the pass's
own parses: 19 for the long paragraph with two fixes, 79 for the forty bold
words, 2 for typed prose that already reads right. The reviewer's timing
scripts give 6 to 11 ms and 67 ms where they gave 545 ms and 2.5 s. The fuzz
over seeds 1, 3 and 11: never worse than `2830d25`, the same cases right as
the first version, and never a backslash more than `2830d25` — 116, 112 and
47 cases with fewer. The first record's signature wording is corrected. `npm
test` passes, and so does the whole Playwright suite, 432 cases in three
engines.

Reviewed by: the same read-only subagent, rereading the staged diff after the answer.

## Review · 2026-12-07 (second reading)

### The format commands' readback is not given the reference labels, so it disagrees with the save path

**Found** — `modelSetMark`'s `readable` and `modelInlineReadable` parse a command's result with the document's references but called `modelInlineSource(tree, md)` without `defines`, so the pass ran there without definitions: with `[b]` typed as text in a document defining `[b]`, or `]` typed inside `[l][b]`'s text, Bold on another word was refused, while the save path writes the escaped form. The drag fragment, `modelInlineSourceRange`, also ran without labels. Refused at `2830d25` too.

**Done when**

- [x] Typed `[b]` in a paragraph of a document defining `[b]`, then Bold on another word there → the word is bolded, and the file holds `\[b]` and `**word**`.
- [x] `]` typed inside `[l][b]`'s text, then Bold on another word → the word is bolded, and the file holds `[l\]][b]`.
- [x] Typed `[z]` with no definition, then Bold → bolded, `[z]` still bare, as now.
- [x] Bold, code and link commands in a paragraph with no typed brackets → unchanged.
- [x] A dragged selection holding typed `[b]`, dropped in a document defining `[b]` → lands as the text `[b]`, not a link.

**Not asked** — changing how a link's own label is rebuilt when it stops resolving.

## What was done

2026-12-07, the second reading answered. **Done and tested by machine in all
three engines.** `modelDefinesFor(env, md)` turns a reference `env` into the
`defines` the save path builds, labels included, and the format commands'
readback passes it to `modelInlineSource`. The drag writes its fragment with it
and parses the drop with the same `env`, which the drop did not have before:
a dragged `[a][b]` link lands as a link now, and a typed `[b]` as text. The
`model` suite gains four Bold checks and two drag checks; the two Bold checks
with typed brackets and the typed-`[b]` drag fail against the version the
second reading read, and the rest pin what must not change. `npm test`
passes, and so does the whole Playwright suite, 432 cases in three engines.

Reviewed by: the same read-only subagent, rereading the staged diff after the answer.

## Review · 2026-12-07 (third reading)

### The drop now resolves reference links, but no decision records it

**Found** — `modelInputDrop` now parses the dropped fragment with the document's definitions, so a dragged `[l][b]` lands as a link where it landed as text; the CHANGELOG says so, but no decision recorded the change or its rejected alternative.

**Done when**

- [x] tasks/typed-delimiters-whole-block.md `## Decisions` → has a dated entry for the drop parsing with the document's definitions, with Decision, Rejected and Why.
- [x] `docs/DECISIONS.md` → recompiled with that entry.
- [x] A dragged `[l][b]` with `b` defined → still lands as a link.
- [x] A dragged typed `[b]` → still lands as text.

**Not asked** — any change to the drop's code.

## What was done

2026-12-07, the third reading answered. **Done; record only.** The decision
is entered above and compiled; the two drag checks the second answer added pin
the last two lines. Seen by the third reading and added to the open list: a
paragraph's continuation line that reads as a definition, `p\n[b]: v`, drags
as `[b]: v` and lands as a definition that shows nothing, at `2830d25` as now.

Reviewed by: the same read-only subagent, whose third reading found this; the fix is the record its Done-when lines name.

## What was done

2026-12-07, a pointer. The open item on the leaf pass's backslashes inside an
edited autolink, and the throw on opening `<http://a.com\\>`, moved to
tasks/autolink-literal-text.md, which fixes both; its open list now says so.
The rest of the list stands.

Reviewed by: the read-only subagent that reviewed tasks/autolink-literal-text.md, whose reading asked for this pointer.

## What was done

2026-12-07, a pointer. Two more items of the open list moved: the digit
typed straight after an equation to tasks/digit-after-equation.md, which
fixes it, and the mark whose delimiter can no longer flank to
tasks/typed-flanking-marks.md, which fixed it in `6830b3c` and keeps
punctuation at a mark's edge against a word open there. The list now says
so; its other items stand.

Reviewed by: the read-only subagent that reviewed tasks/digit-after-equation.md, whose reading asked for this pointer.

## What was done

2026-12-07, a pointer. The code span that lost its code when its whole word
was typed over moved to tasks/code-span-typed-over.md, which fixes it; the
open list says so. Its last item, the dragged line that reads as a
definition, stands.

Reviewed by: the read-only subagent that reviews tasks/code-span-typed-over.md, against the same staged diff.

## What was done

2026-12-07, a pointer. The last item of the open list, the dragged line that
reads as a definition, moved to tasks/dragged-block-start.md, which fixes it
along with the rest of its kind; the list says so, and nothing on it stays
open.

Reviewed by: the read-only subagent that reviews tasks/dragged-block-start.md, against the same staged diff.
