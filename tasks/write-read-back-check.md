# What is written reads back as what is on screen

## Context

Asked by Erez on 2026-12-07, after the typing-fix series (flanking marks,
digit after an equation, code span typed over, dragged line start). Each fix's
review found more of the same kind, several of them there since the core
rewrite, and Erez's question was where they come from and why they stayed
hidden.

**Where they come from.** The document is a tree, and a save writes it as
markdown. What a markdown character means depends on its neighbours, on
where it sits on its line, and on definitions elsewhere in the file. So an
edit that puts two pieces of text side by side can write bytes the parser
reads as something other than the tree. Each bug in the series was one shape
of that, and each fix was a guard for that shape: `modelEscapeLineStarts`, the
whole-block pass, the flanking peel, the digit rule, the drag guard.

**Why they stayed hidden.** The screen is drawn from the tree, not from the
file, so it always looks right. The file is read back only when the document
is next opened. `modelVerifyRender`, on in the Playwright harness, compares the
screen with the tree; nothing compares the tree with what a save writes and
reads back. `modelInlineReadable` asks that question, but only inside the
format commands, and only of inline text, marks and links. It does not see a
line that has become a heading, a list or a definition, or a block that has
merged into its neighbour. A suite catches a bad write only for the shapes
someone thought to write a check for, which is why the series found them one
review at a time.

**What this task does.** It checks the property itself rather than adding a
guard for the next shape: after an edit, write the document, read it back, and
compare it with the tree. That catches every shape at once, including ones
nobody has thought of yet, wherever a suite or the harness exercises the edit.

### The plan

Four stages. The first three are tooling and change nothing a person sees in
the app; the fourth is a decision for Erez before anything is built.

1. **The check, `modelVerifyWrite(doc, md, written)`.** It parses `written`
   with `modelParse` and compares the result with `doc` leaf by leaf: the
   same sequence of leaf blocks, each with the same kind, the same container
   chain (quote, item, list), the same inline signature
   (`modelInlineSignature`: text, marks, link targets) and, for a block whose
   content is source (a fence, code, a table row), the same content. It hands
   back the first leaf that differs, with both sides, or nothing. `written`
   defaults to what a save writes, `modelSerialise` with `modelEmitLeaf`.
   - **Why the whole document and not the edited block.** An edit can change
     how a neighbour reads: a line that becomes a lazy continuation, or a
     definition that makes a `[b]` elsewhere a link.
   - **Why `written` is a parameter.** A test can then hand the check bytes
     that diverge, without disabling one of the emitter's own guards to
     produce them.
   - **What is exempt** is in the decisions below: whitespace nobody can see
     (D3), and an empty paragraph where the file cannot hold one, judged by
     its nearest enclosing container: first or last at the top level or in a
     quote, or anywhere in a list item. A gap between blocks, at the top level
     or in a quote, is compared.
   - **What the `model` suite pins.**
     - It must accept every oracle file with every leaf touched, so that each
       one goes through `modelEmitLeaf`. An untouched file is its own bytes
       and proves nothing.
     - It must accept a paragraph whose text starts with `# `, since the
       emitter escapes it.
     - It must reject markdown handed in as `written` that reads back as
       another tree: a paragraph's text written unescaped as `# x`, a typed
       `[b]` written bare beside a definition of `b`, and a line that becomes
       a lazy continuation of the block before it.
   - **The cost**, measured in this stage: write, parse and compare together,
     on the longest fixture, in the app under Chromium, Firefox and WebKit
     through Playwright, timed with `performance.now()`. The first
     measurement is printed by the spec and recorded in this file's record,
     not in prose elsewhere.
2. **On in the harness, and what it finds triaged.**
   - **Where it runs.** Behind `modelVerifySetEnabled`, the check listens for
     the editor's `input` event: every model edit raises it, and autosave,
     the dirty flag, the outline and undo already hang off it. That reaches
     what a hook in `modelRender` would miss:
     - typing and in-block deletion, which `modelInputShow` re-renders one
       block at a time;
     - a composition's end;
     - an undo, through `undo.js`;
     - an outline move, through `outline.js`.
     A load runs it once as well. With the check off, nothing is written or
     parsed on any of these paths.
   - **What it reports.** It logs `[model] write diverged from the model` with
     the leaf, and a test fails on that line wherever it fails on `render
     diverged`:
     - `tests/browser/model-page.mjs`;
     - `equation-typing.spec.mjs`'s own listener;
     - `storage-conversion.spec.mjs`'s second one.
     `open-edit-save.spec.mjs` turns the verify on, which it does not do now.
   - **The runs.** `npm test`, then the whole Playwright run in three engines.
   - **What it finds.** Every divergence gets a task file of its own and is
     **not fixed in this task**, so this task's commit only adds the check. A
     divergence that would fail the run before its fix lands is listed in
     `model-page.mjs` as a known one, naming its task file, and comes off the
     list when the fix lands.
3. **A committed fuzz, through the input layer.**
   - **What it does.** A seeded, deterministic run of random edits over the
     fixture documents in `tests/fixtures/`:
     - typing characters drawn from markdown's punctuation and from ordinary
       text;
     - deleting ranges;
     - Enter, and Backspace at a block's start;
     - a format command over a range;
     - a drag of a range to another place.
   - **Which path.** Each edit goes in as the event a person's edit raises:
     a `beforeinput` for typing and deletion, `dragstart` and `drop` for a
     drag, the format route for a command. It is handled by `model-input.js`
     against the real model, with `tests/dom.mjs` as the page. That way it
     takes the path a keystroke takes, mark inheritance and the drop
     included. Why this path and not another is the third decision below.
   - **The check.** After each edit it runs `modelVerifyWrite`.
   - **Reporting.** A failure is reported as the seed, the document and the
     edit sequence, cut down to the shortest sequence that still fails. The
     number of edits is set so the run stays within a few seconds, and the
     count is printed in the check's own label, not quoted anywhere else.
   - **Before it is built.** If `tests/dom.mjs` cannot carry the input
     layer's typing path, this stage starts by extending it, and says so in
     its record.
   - **What it finds** goes the same way as in stage 2: a task file, and the
     known list until it is fixed.
4. **What the running app does when the check fails — undecided.** Erez's
   call, written down here before anything is built:
   - *Warn only.* The check runs in the app too and, on a divergence, tells
     the user the document may not save as shown. The edit stands. Cheap and
     honest, but the user is left holding a document that will change on
     reopening, with nothing they can do about it.
   - *Refuse the edit.* The edit is undone and the user told why, the way a
     format command is refused today. The file never diverges, but a
     keystroke that does nothing is the worst kind of failure to feel, and a
     refusal in the middle of typing a sentence is hard to read.
   - *Leave it to the suites.* The app does nothing, and the check stays a
     testing tool. No cost while typing, but a shape no suite reaches is
     found by the user, as now.
   The cost decides part of it: stage 1's measurement, in the three engines,
   is the number the choice is made with.

**Not decided, for stage 1 to settle and record:**
- whether a list's tightness is compared. A tight list read back loose
  renders with paragraphs inside its items. That is visible but is not
  text, marks or links, and stage 1 measures how often an edit flips it
  before deciding.
- whether `modelVerifyRender` also runs after `modelRerenderBlock`, which it
  does not do now. That is a separate choice, and gets its own decision
  entry if it is made.

Stages 1 to 3 are one commit each, each with its own record and review. Stage 4
is not started until Erez has chosen.

- [ ] `modelVerifyWrite` accepts every oracle file with every leaf touched and rejects each divergent `written` in the `model` suite
- [ ] A character typed, an in-block delete and a composition's end, each with the check on → the check has run after each
- [ ] A Playwright run in three engines with the check on fails on no divergence missing from `model-page.mjs`'s known list, and every entry on that list names a task file
- [ ] The fuzz runs through `model-input.js`'s handlers, seeded, and reports a failing case as a seed, a document and a shortest edit sequence
- [ ] Stage 4's choice is recorded as a decision in this file, with the check's measured cost in three engines on the longest fixture

## Decisions

### 2026-12-07 · The check compares the whole document, read back from what a save writes

**Decision** — `modelVerifyWrite` parses the whole document's written markdown and compares it with the model leaf by leaf: kind, container chain, inline signature, and source content.
**Rejected** — extending `modelInlineReadable` to every edit, which judges one block's inline text and cannot see a line that has become a heading, a list or a definition, or a block merged into its neighbour; checking only the edited block, which misses an edit changing how a neighbour reads.
**Why** — the bugs the typing series found were changes of reading, and several were of a neighbour or of a block's kind, which only a whole-document read sees.

### 2026-12-07 · An empty paragraph the emitter writes as nothing is not compared

**Decision** — the exemption is stated by position, never read off the joiner, and the position is read off the empty paragraph's nearest enclosing container. Where that is the top level or a quote — a quote at any depth, one inside a list item included — an empty paragraph between two blocks is compared, as the gap a save writes as a blank line (D20), and one first or last is left out: the one `modelEnsureBlock` adds after a trailing table or rule, the ones Enter leaves at a document's end, one at a document's start. Where the nearest container is a list item — one inside a quote included — it is left out wherever it sits.
**Rejected** — comparing every leaf, which reports a divergence on every document ending in a table and every Enter at the end; leaving out every empty paragraph, which would hide a gap that a save loses; deriving the exemption from `modelGapIds`, which would let the joiner judge itself.
**Why** — the edges and the list item are places the caret can go and the file cannot hold, by design; a gap between blocks is content, at the top level and in a quote alike, and the check is for content a save changes.

### 2026-12-07 · A divergence the check must reject is handed to it as written markdown

**Decision** — `modelVerifyWrite` takes what was written as a parameter, defaulting to what a save writes, and the `model` suite hands it markdown that reads back as another tree to show it rejects one.
**Rejected** — producing each divergence through the real emitter, which needs an edit the emitter gets wrong today, so a fixed bug would take its must-reject case with it; disabling one of the emitter's guards to produce one, which tests a program that does not ship.
**Why** — what is being tested is the comparison, and it should be shown to reject divergent bytes whatever the emitter currently does; the emitter's own correctness is what the harness and the fuzz test.

### 2026-12-07 · The fuzz drives the input layer's handlers, not the model's functions

**Decision** — stage 3's fuzz raises the events a person's edit raises and lets `model-input.js` handle them against the real model, with `tests/dom.mjs` as the page.
**Rejected** — calling `modelInlineSplice` and the other model functions directly from the `model` suite, which skips mark inheritance, retargeting, the maths settling and the whole drop path, where several of the series' fixes sit; driving it through Playwright, which is the real path but costs seconds a case and could not run the thousands of edits a fuzz needs.
**Why** — a fuzz is worth what it reaches, and the bugs were in the path a keystroke takes, not only in the model underneath it.

## Review · 2026-12-07

### The harness check would not run after a keystroke

**Found** — the plan hooked the check where `modelVerifyRender` runs, which is `modelRender` alone; typing, in-block deletion and a composition re-render one block through `modelInputShow` → `modelRerenderBlock` and run no verify, so the check would miss the shapes the series found.

**Done when**

- [ ] A character typed inside a paragraph with the check on → the write check has run on the document after that keystroke
- [ ] An in-block delete, and a composition's end, with the check on → the write check has run after each
- [ ] A structural edit (Enter, a merge, a drop) and a load → the check runs, as now
- [ ] The check off → no write or parse happens on any of those paths

**Not asked** — turning on `modelVerifyRender` in `modelRerenderBlock` as well; separate choice, its own decision entry if wanted.

### Not every Playwright spec passes through `model-page.mjs`'s listener

**Found** — `equation-typing.spec.mjs` has its own console listener matching only `/render diverged/`, `storage-conversion.spec.mjs` adds a second one with the same pattern, and `open-edit-save.spec.mjs` neither imports `model-page.mjs` nor turns the verify on.

**Done when**

- [ ] A write divergence during an equation-typing spec → that test fails
- [ ] A write divergence during a storage-conversion or open-edit-save spec → that test fails, or the plan says why that spec is left out
- [ ] A spec using `useModelPage` → fails on a write divergence not on the known list

**Not asked** — moving every spec onto `useModelPage`.

### The rejected-tree example would be accepted, and "untouched" proves nothing

**Found** — the plan's example of a tree to reject, a paragraph whose text starts with `# `, is escaped by `modelEmitLeaf` and reads back the same; and an untouched oracle file is written as its own bytes, so comparing it with itself cannot fail.

**Done when**

- [ ] Every oracle file with every leaf touched → accepted by `modelVerifyWrite`
- [ ] Each must-reject fixture → rejected, naming the first differing leaf; each is built so that the real emitter writes the divergent bytes (no fixture relies on a guard being absent)
- [ ] A paragraph whose text starts with `# ` → accepted, because the emitter escapes it

**Not asked** — new escaping in the emitter.

### Hidden decision: blocks that exist in the model but are never written

**Found** — comparing "the same sequence of leaf blocks" reports, as divergences, the empty paragraph after a trailing table or rule, the one an Enter leaves at a document's end, and an empty paragraph in a list item; what is exempt was a choice not written down.

**Done when**

- [ ] A document ending on a table, loaded with the check on → no divergence reported
- [ ] Enter at the end of a document → no divergence reported
- [ ] An empty paragraph between two top-level paragraphs (D20 gap) → written as a blank line, read back, no divergence reported
- [ ] A typed line that becomes a lazy continuation of the block before it → reported

**Not asked** — changing what `modelJoinBlocks` writes.

### Hidden decision: which layer the fuzz drives, and where the cost is measured

**Found** — a fuzz in the `model` suite calls the model's functions and skips the input layer, where mark inheritance and the drag live; and the cost was to be measured under Deno, while the question is a keystroke's cost in a browser.

**Done when**

- [ ] A fuzz-typed character → goes through the same code path a real `insertText` takes, or the task file records that it doesn't and why (a Decision with the rejected alternative)
- [ ] A fuzz drag → goes through the drop path the app uses, or is recorded as out of reach the same way
- [ ] Stage 4's recorded cost → states the engine it was measured in and that it covers write + parse + compare on the longest fixture

**Not asked** — a DOM-backed fuzz harness, unless the decision chooses one.

### The CHANGELOG entry claims a hash fill the other session's staged entry also claims

**Found** — the other session's staged entry already fills `61e09b7` into the drag entry's header, so the plan's entry, landing after it, would claim a fill it does not carry; and its "nothing compares" sentence left out `modelInlineReadable`.

**Done when**

- [ ] This change committed after the other session's → its entry says it fills that commit's hash into "An image's alt text…" (and does), not `61e09b7`
- [ ] This change committed before the other session's → exactly one of the two entries claims the `61e09b7` fill
- [ ] The entry's "nothing compares" sentence → consistent with the task's Context, which names `modelInlineReadable` as the partial exception

**Not asked** — any change to the other session's entry beyond the header fill the CLAUDE.md rule already requires.

## Review · 2026-12-07 · second reading

### The empty-paragraph decision leaves out gaps inside a quote

**Found** — the decision named only a top-level gap as compared, while `modelJoinBlocks` writes gaps inside a quote at any depth; and its list of exempt cases missed an empty paragraph at the very start of a document or a quote, which the joiner also writes as nothing.

**Done when**

- [ ] An empty paragraph between two paragraphs inside a quote → compared, and a save that drops it is reported
- [ ] An empty paragraph at the start of the document, or first in a quote → not reported
- [ ] Two Enters at the end of a document → not reported
- [ ] An empty paragraph after a trailing table, and one in a list item → not reported, as the decision says
- [ ] An empty paragraph between two top-level paragraphs → compared, as now

**Not asked** — deriving the exemption from `modelGapIds`, which would let the joiner judge itself.

### The must-reject approach contradicts a Done-when line of the first reading

**Found** — the first reading's line "each is built so that the real emitter writes the divergent bytes" cannot be ticked under the plan's `written` parameter, and no decision records that choice.

**Done when**

- [x] This file's `## Decisions` read for the `written` parameter → a dated entry with Decision, Rejected (producing divergent bytes through the real emitter) and Why, answering the first reading's item 3 second line
- [ ] Each must-reject `written` case in the `model` suite → rejected, naming the first differing leaf
- [ ] `modelVerifyWrite` called without `written` → checks what `modelSerialise` with `modelEmitLeaf` writes

**Not asked** — finding real emitter paths that produce each divergence.

## Review · 2026-12-07 · third reading

### D97 contradicts itself for a quote inside a list item

**Found** — the empty-paragraph decision compared a gap "inside a quote, at any depth" and left out one "anywhere in a list item", which collide for a quote inside a list item, where the joiner writes a gap.

**Done when**

- [ ] An empty paragraph between two paragraphs of a quote that sits inside a list item → compared, and a save that drops it is reported
- [ ] An empty paragraph inside a list item that sits inside a quote → not reported
- [ ] An empty paragraph between two top-level paragraphs, or between two paragraphs of a top-level quote → compared, as D97 says
- [ ] An empty paragraph first or last in a quote, at the document's start or end, or after a trailing table → not reported, as D97 says

**Not asked** — changing what `modelJoinBlocks` or `modelGapIds` writes.

## What was done

2026-12-07, the plan. **Not started**: the four stages above are written down
and nothing is built. The first reading's six items are answered in the plan
itself: the check listens for `input`, every spec that watches for `render
diverged` watches for this too, the must-reject cases are handed in as
`written`, and three decisions are entered. The second reading's two items
are answered the same way: the empty-paragraph decision is stated by position,
quote gaps compared, and a fourth decision records the `written` parameter.
The third reading's item is answered by stating the position by the nearest
enclosing container, which the decision, not yet committed, now does.
Their boxes are about the built check and stay open with the stages. The
CHANGELOG entry has the prose.

Reviewed by: a read-only reader subagent that had not seen the work, carrying out docs/reviewer.md against this file, the CHANGELOG hunk and the code it names (`modelVerifyRender`, `modelInlineReadable`, `modelJoinBlocks`, `modelGapIds`, `modelInputAnnounce`, `undo.js`, `outline.js`, the Playwright specs), in four readings; it found the six items of the first Review, the two of the second and the one of the third, answered above, and nothing in the fourth.
