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
     - an outline move, through `outline.js` — *corrected at stage 2: no
       outline move exists; `outline.js` raises `input` only for a table of
       contents, which under the model goes through the input layer like
       any other edit.*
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
   - **The DOM it needs, written 2026-12-07 before it was built.**
     `tests/dom.mjs` cannot carry the typing path: the model renders through
     `insertAdjacentHTML`, and `makeEl` keeps HTML as a string, has no text
     node with `data`, no `Range` and no `Selection`. So the stage starts with
     a second, separate stand-in in `tests/dom.mjs`, `makeDocument()`,
     leaving `makeEl` and every suite on it untouched:
     - a node tree — element, text, document — with the tree operations the
       model and the input layer call, listed by reading both files;
     - a parser for HTML markdown-it writes with `html` off, which is
       well-formed and small: tags, attributes, the five entities, void
       elements, and nothing else, refusing what it does not know rather
       than guessing;
     - a `Range` and a `Selection` holding container and offset pairs, and
       `caretPositionFromPoint`, which the fuzz answers with the position it
       is dropping at, since turning coordinates into a position is the
       engine's half of a drop.
     The fuzz itself is `tests/write-fuzz.test.mjs`, a suite of `npm test`:
     the real `markdown-parser.js`, `markdown-style.js`, `model.js` and
     `model-input.js` over that document, each fixture loaded through
     `modelLoad`, and each edit raised as an event on the editor with a target
     range made from a model position through `modelDomLocate` — *corrected at
     stage 3: through `modelDomPosition`, which names a DOM position for a
     model one; `modelDomLocate` goes the other way.* It does not
     load `app.js`, so the write is `modelDocumentMarkdown` at the fixture's
     sniffed width, which is what `currentModelMarkdown()` asks.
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

- [x] `modelVerifyWrite` accepts every oracle file with every leaf touched and rejects each divergent `written` in the `model` suite
- [x] A character typed, an in-block delete and a composition's end, each with the check on → the check has run after each
- [x] A Playwright run in three engines with the check on fails on no divergence missing from `model-page.mjs`'s known list, and every entry on that list names a task file
- [x] The fuzz runs through `model-input.js`'s handlers, seeded, and reports a failing case as a seed, a document and a shortest edit sequence
- [x] Stage 4's choice is recorded as a decision in this file, with the check's measured cost in three engines on the longest fixture

### Stage 4's plan

Written 2026-12-09, after Erez chose the warning and answered three questions
about it the same day, and corrected the same day by the reading under
"Review · 2026-12-09 · stage 4's plan" below. Nothing is built yet.

**What the user sees.** About a second after a pause in typing, where the
document would not reopen as the screen shows it, one message: that this
paragraph will not reopen as it looks, with its first few words, and a button
that scrolls to it and puts the caret in it. The message is about the first
paragraph that differs, since that is the one the check can name with
certainty: a paragraph that merges or splits puts every paragraph after it
out of step, and they are not faults of their own. The message stays until it
is dismissed or the paragraph reads back right, when the app takes it away.
The edit is never refused. A paragraph is reported once; when it reads back
right again it is forgotten, so a later fault in it is reported afresh. When
the first is put right and another still differs, that one is reported at the
next pause. At Save and Save As, when the saved document still differs, the
save goes through and one message says so and offers the same button; it
gives no count, because the check cannot know one. A list drawn tighter or
looser than the file reads, with nothing else differing, raises no message.
A document the emitter refuses to write is said at Save, as now, and on the
console at the pause, as now.

**Where it runs.** The autosave's timer in `app.js` calls `flushAutosave` a
second after the last `input`, and `flushAutosave` asks
`currentModelMarkdown()`. The warning is called by that timer, after the
flush, with the bytes the flush wrote, so the document is written once and
the added cost is one parse and one comparison. It is not called from
`flushAutosave` itself, which also runs when a tab is left (`parkActive`),
after a file is opened or uploaded, and as the window closes: none of those
checks anything. Where the flush has no bytes — the emitter refused, or the
document is blank — nothing is checked. Where it has bytes and could not
store them, the check still runs, and the message says nothing of the
document having been stored.

**How it compares.** `modelVerifyWrite` reports by position and stops after
a handful, which suits a harness and not a count. The warning walks the two
sequences `modelWriteRecords` gives, of the tree and of the bytes read back,
to the first pair that differs, taking a paragraph drawn tight and one drawn
loose as the same. `modelVerifyWrite`, its cap, the harness's log lines and
the suites' pinned reports do not change. What is remembered is the set of
block ids already reported for the open document. At each check, every
remembered id that comes before the first differing leaf has read back right
and is forgotten, as is one whose block is gone; one that comes after it is
kept, since nothing is known of it. The set is emptied by both doors and kept
apart for each tab by `tabs.js`'s park and adopt.

**What is named.** The first pair that differs usually has a paragraph of
the tree on its side, and the message names it by its own id. Where the bytes
read back hold a leaf more than the tree, there is none: the message then
names the tree's last leaf before that place, which is where the extra was
written from and what `modelWriteDivergence` anchors on, and that leaf's id
is the one remembered. Where the record is a container's own, an empty item
or an empty quote, there are no first words to show: the message says it is
the empty item or quote after the paragraph it follows, quoting that
paragraph, and its button puts the caret in the empty block.

**A message and its document.** A standing message belongs to the document
it is about. It is taken away when another tab is shown, when Open, Reload or
New replaces the document, and when its tab is closed, so no button on screen
goes to a paragraph that is not showing. What is remembered for each id is
also whether the user dismissed its message. On returning to a tab, a
remembered paragraph whose message the app took away is shown again at once
if it still differs, checked then; one the user dismissed stays dismissed.
Whether `notify` can tell its caller that the user closed a toast is found in
stage 1, and if it cannot, the least change to `notify.js` that lets it is
part of that stage and of its record.

**A composition.** The autosave's timer is not held by a composition: one
set by the last edit before `compositionstart`, or by an `input` during it,
fires a second later whatever the IME is doing. So the warning asks
`modelInputComposing()` itself and does nothing while it answers yes. The
`input` that `compositionend` announces sets the timer again, and the check
runs about a second after it on the document holding the composed text. A
composition abandoned with nothing committed raises no `input`, so no check
follows it: an edit made just before it is checked at the next pause after
any edit, or at Save. The autosave's own write during a composition is as
now.

**A tab left, a save that outlives its tab.** A tab left within a second of
an edit is not checked as it goes: the timer, if it still fires, finds the
incoming document and checks that. The outgoing one is checked when it is
next on screen and edited, or saved. At Save the comparison is made when the
bytes are made, on the document then open, and its answer is kept with the
tab that saved. The reminder is shown from the one place both saves end
(`saveFileBody`), after the write succeeds and only if that tab is still on
screen (`stillOnTab`). A save the emitter refuses, one cancelled at the
overwrite question and one the server fails show no reminder, and a save the
overwrite question routes to Save As shows one.

**What it must not do.** Never refuse or undo an edit. Never stop a save or
change what `saveCurrentOrPrompt` and `saveFileAs` answer. Never run while a
composition is open. Never change when the autosave writes. Never show the
written bytes or the whole document in a message or a console line.

Three stages, one commit each, each with its record and its reading.

1. **The warning at the pause.** The function in `app.js`, its walk of the
   records, the remembered set, the message through `notify` with
   `timeout: 0` and one action, the handle that takes it back, and the
   message's leaving and returning with its document.
   `flushAutosave` hands back the bytes it wrote, or nothing. Whether the
   editable export, whose bundle carries `app.js` and `notify.js`, runs the
   autosave's timer at all is found in this stage, and the record says
   whether the warning reaches an exported document. `sw.js`'s `VERSION`
   goes up.
2. **The reminder at Save**, as described above.
3. **Measured and described.** The cost of the parse and comparison alone on
   the longest fixture in the three engines, printed by the spec that
   measures it and recorded here; the whole Playwright run with the warning
   on, since a message on screen must not get in a spec's way; a section in
   `tests/fixtures/hand-check.md` for a document in daily use; and
   `docs/architecture/model.md` and `documents.md` saying how it works.

The open lines of "Review · 2026-12-09 · stage 4's plan" and of its second
reading are cases of this plan and close with the stage that builds them, as are the three boxes of the
record that chose the warning.

- [x] A paragraph joined onto a line ending in `*Note.*`, then a pause → one message naming that paragraph, the edit kept, the autosave written
- [x] The same paragraph typed into again while it still diverges, then a pause → no second message
- [x] The paragraph edited so it reads back right → its message is taken away; made to diverge again → a new message
- [x] An edit whose save reads back as the tree, then a pause → no message
- [x] A list whose only difference is tightness, then a pause → no message
- [x] Another tab opened and the first returned to → a paragraph reported there and still read back differently is reported again, unless its message was closed (Erez, 2026-12-09; the decision below), as `save-warning.spec.mjs`'s "a message leaves with its document and comes back with its tab" checks in three engines
- [x] The full Playwright run in three engines with the warning on → passes, and the measured cost is in this file's record

## Decisions

### 2026-12-09 · A paragraph is reported again when its tab is returned to

**Decision** — on returning to a tab, a paragraph that was reported there and still reads back differently is reported again, as built; one whose message the user closed stays quiet. The plan's line that it is not reported again is struck.
**Rejected** — reporting each paragraph once per document whatever happens between, which is what the struck line asked.
**Why** — Erez's answer of 2026-12-09: err on the double report for now, and change it if it proves annoying or redundant in use.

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

### 2026-12-07 · A list's tightness is compared

**Decision** — a paragraph's record says whether it is drawn bare, which is the tightness of the list it sits in, so a tight list written back loose, or loose written tight, is a divergence.
**Rejected** — leaving tightness out as not text, marks or links, which the plan left open for stage 1 to settle.
**Why** — a reader sees it, as the space between items, and stage 1 found nothing flipping it: in the suite, every oracle file with every inline-bearing leaf touched reads back whole with the same tightness at width 0; and in a survey run once on 2026-12-07 and not kept in the suite, each inline-bearing leaf of each oracle file touched alone and written at 30 and at 80 columns, the only divergences were the two wrap faults this stage records, none of them a tightness. What was measured is a leaf rewritten from its tree, not a person's edit; stage 2's harness and stage 3's fuzz measure edits, and a flip they find is a finding like any other.

### 2026-12-07 · The comparison reads each character's node kind, and an atom's content

**Decision** — a leaf's content is read character by character as `modelInlineSignature` reads it — the character, its marks as a set, its link target — and also the kind of node it sits in, with an equation's TeX and an image's alt and address added for an atom. A link's or image's title, a tooltip, is not compared; a fence's info string is compared whole, and an indented code block is not a fence, since the emitter keeps both as written.
**Rejected** — `modelInlineSignature` alone, as the plan named it, which cannot tell a code span from the same characters in plain text, nor one equation or image from another, since it counts an atom as one character and a code span's content as text.
**Why** — the typing series included text that stopped being code, which the signature does not see; the signature was made for format commands, which never change a node's kind.

### 2026-12-07 · What counts as whitespace nobody can see, in the write check

**Decision** — a soft break is a space and the spaces beside it go with it, whitespace at a leaf's two edges is dropped, and inside an equation or an image's alt text a run of whitespace is one space; a run of spaces in text, a hard break and every space in a code span are compared.
**Rejected** — collapsing every run of whitespace in text, as a browser renders it, which would hide a run of spaces a re-wrap writes as one: the editor draws each of them as a held space (`modelHoldSpaces`), so the user sees four and reopens to one; and comparing a leaf's edge spaces, which the editor also draws held, which would report every word typed at a paragraph's end, since each ends in a space until the next word comes.
**Why** — D3 exempts what nobody can see, and in this editor a run of spaces is seen; a re-wrapped paragraph and the TeX inside an equation are not. A space at a block's edge is one the file cannot hold (D91), a passing state while typing, and the design reader's case of a leading space typed and lost is that state left standing, which the check does not judge.

### 2026-12-07 · Unless handed the bytes, the check writes at the width it is given, 0 by default

**Decision** — `modelVerifyWrite(doc, md, written, width)` writes at `width`, 0 unless given, and a caller in the app passes the save's width (`markdownStyle.wrapWidth`) or hands in what `currentModelMarkdown()` wrote; the doc comment says so, and stage 2's hook is that caller.
**Rejected** — reading `markdownStyle` inside `model.js`, which would make the model's pure half reach for a global of `app.js` and leave the `model` suite, which has none, unable to call it; putting the width in the document, which nothing else needs.
**Why** — the model is a pure function over a string and a parser (the head of `model.js`), and where a wrap width comes from is the app's business; a width-0 default is what every suite caller wants, and the one caller that wants the save's has it to hand.

### 2026-12-07 · The `model` suite pins what the check finds by file and width, first divergence only

**Decision** — the suite writes every oracle file with every inline-bearing leaf touched at 30 and 80 columns, and a known list names, per file and width, the first leaf that diverges and the task file that owns it; a pair not listed must be accepted, and a listed one that stops diverging there fails, so the entry comes off with its fix.
**Rejected** — touching each leaf alone and checking every divergence, which found the same two faults and took about thirty seconds; leaving the widths out of the suite, which would have let both faults go unrecorded until stage 2.
**Why** — the stage's job is the check, and what it finds is to be recorded and owned without being fixed here; the first divergence per file and width is enough to keep each fault visible, and the per-leaf survey that found them is in each task file.

### 2026-12-07 · The harness check reads the save's own bytes, and waits out a composition

**Decision** — `verifyDocumentWrite` in `app.js` runs on every editor `input` and in both load doors, hands `modelVerifyWrite` what `currentModelMarkdown()` writes, reports a save that would throw as a divergence, and skips an `input` raised mid-composition.
**Rejected** — passing `markdownStyle.wrapWidth` and letting the check write its own bytes, which could drift from the save's call; running it mid-composition, where the IME owns the text and the model waits, so each check would re-read a model nothing has changed.
**Why** — the check is for what a save writes, and the save's own call is the one way to be sure of that; the composition's end announces its edit with an `input` of its own, so nothing is missed.

### 2026-12-07 · A paragraph of only whitespace is exempt as an empty one is

**Decision** — the empty-paragraph exemption takes in a paragraph holding only whitespace, by the same position rule, since the emitter writes it as nothing too.
**Rejected** — comparing it, which reported the paragraph of spaces `copy-gap.spec.mjs` already decides the file writes as a gap.
**Why** — after D3 it shows the reader nothing, and where it sits between two blocks it is compared as the gap the file writes, as an empty one is.

### 2026-12-07 · Bold or italic over a space is not compared; a strike through one is

**Decision** — a space's, or a soft break's, bold and italic are left out of its marks; its strike is kept.
**Rejected** — comparing every mark on every character, which reported the space typed at a bold word's end that D84 writes outside the mark on purpose; leaving every mark off a space, which would hide a strike through one.
**Why** — bold and italic draw nothing on a space a reader could tell apart, which is D84's own reason; a strike draws a line through it.

### 2026-12-07 · A known write divergence is matched by its shape

**Decision** — an entry on `model-page.mjs`'s known list matches the report's shape (for the tightness entry: same chain and text, kinds differing only in `:bare`), not one test's leaf text, and names the task file that owns it.
**Rejected** — one entry per failing test, matched on its text, which lists the same fault once for every test that happens to reach it and misses the next test that does.
**Why** — the list says which faults are known, and a fault is a shape; since the check reports every differing leaf, one line each, and compares a leaf's content whatever its kind, a narrow shape still lets any other divergence through to fail the run. The tightness entry covers any tightness-only flip, wider than the two edits its task file names, and the task owns them all.

### 2026-12-07 · After a known divergence the fuzz goes on from the file as written

**Decision** — when every leaf that differs is owned by a known entry, the run is not a failure: the page is loaded afresh from the bytes the save wrote, and the run's remaining edits are made to that, which is the document a person who saved there and reopened would have.
**Rejected** — stopping the run there, which ends most runs early, since every fixture has a heading over a wrapped paragraph and a join there is the commonest known fault, so most edits would never be made; going on with the tree, whose later edits each rediscover the same fault under another shape, which is how the first run reported each cause several times over.
**Why** — the fuzz is worth the edits it makes, and the reopened file is a real document; a failure after a known one is still shrunk, and the shortened run drops the known fault when it is not needed.

### 2026-12-07 · The fuzz's known divergences are told by predicates on the report

**Decision** — each entry on the fuzz's known list is a function of one differing leaf's report and of the edit just made, as narrow as its cause allows, naming the task that owns it and holding that task's reproduction, which the suite checks it still matches; an entry marked `shifts` is a fault that changes how many leaves or containers the file reads back, and no report after it in the same check is judged; a report missing one side is never known; and an entry that neither the run nor its reproduction reaches fails the suite, counted entry by entry.
**Rejected** — the stage 2 list's regular expressions over the report's JSON, which cannot say "the text with one space taken out" or "the next item's number after the paragraph's text"; one entry per failing seed and fixture, which moves with any change to the model; leaving an unreached entry quiet, which keeps an entry long after its fix.
**Why** — a fault is a shape, as the stage 2 decision says; a join that cuts a heading in two moves every later leaf against its partner, and judging those pairs reports the same fault again; an entry that stops matching is a fix landing or the run no longer reaching the fault, and either wants a person to look.

### 2026-12-07 · The fuzz raises the events around an edit that the input layer listens for

**Decision** — every selection the fuzz sets raises `selectionchange` on the document, and Enter, Backspace and a typed string are each preceded by a `keydown` on the editor, whose `preventDefault` stops the `beforeinput`, as an engine's does; `mousedown`, the clipboard events, `paste`, the composition events, `dragenter` and `dragover` are not raised.
**Rejected** — raising only the `beforeinput`, which the first build did, and which leaves typed maths unsettled, carried marks unread and Backspace at a quote's start unasked, so the writes the digit-after-equation fixes guard were never checked.
**Why** — a keystroke's path is the events around it as well as the edit; the ones left out belong to edits the fuzz does not make (a click, the clipboard, an IME), and a drag's own `dragstart`, `drop` and `dragend` are raised.

### 2026-12-07 · The fuzz runs the fixtures under a dozen kilobytes

**Decision** — `torture.md`, `hand-check.md`, `undo-check.md`, `break-test.md` (read, never saved) and `crlf.md`, six seeds each, sixty planned edits a run.
**Rejected** — adding `format-check.md`, three times the next in size, which took the run from about five seconds to about twenty, since every edit writes and parses the whole document; it was run once and what it found is recorded in [mark-edge-punctuation.md](mark-edge-punctuation.md).
**Why** — `npm test` is run on every change, and the fuzz is one suite of it; the five files between them hold headings, lists at several depths, quotes, tables padded and compact, code, links and autolinks, and CRLF line endings.

### 2026-12-09 · When a save would not read back as shown, the app says so and saves anyway

**Decision** — stage 4 is the warning. The running app runs the write check and, where what a save writes does not read back as the tree, tells the user which paragraph, once for that paragraph; the edit stands and the file is written. The cost it is chosen with is stage 1's: write, parse and compare timed together on the longest fixture, `tests/fixtures/corpus/claude.md`, with one paragraph typed into, median 14.9 ms in Chromium, 18.0 ms in Firefox and 16.0 ms in WebKit, under Playwright's engines on Erez's Mac and not Safari as shipped.
**Rejected** — refusing the edit, which keeps the file right but makes a key do nothing with no visible reason, in the middle of a sentence, for every fault still open that ordinary typing reaches; leaving the check to the suites, which costs nothing while typing and leaves every shape no suite reaches silent.
**Why** — asked by Erez's answer of 2026-12-09 to [fault-hunt-stop-rule.md](fault-hunt-stop-rule.md)'s first question. Refusing to save loses more than a wrong mark does, and a message turns the faults that are parked there from silent damage into something seen when it happens, which is what lets them be parked. What the warning cannot see is listed in that file.

### 2026-12-09 · The warning comes at a pause in typing, with the autosave

**Decision** — the app checks what a save would write about a second after the last edit, called by the autosave's timer with the bytes its flush wrote, and reports then. The flushes made when a tab is left, a file is loaded or the window closes check nothing, and nothing is checked while a composition is open.
**Rejected** — checking on every keystroke, which reports the instant an edit is made and costs the measured 15 to 20 ms on each key in a long document; checking only at Save, which costs nothing while writing and reports long after the edit, when the autosave has already stored the paragraph.
**Why** — Erez's choice of 2026-12-09. Typing never slows, the document is written once for both the autosave and the check, and a second after the edit is still close enough to it for the user to know which edit it was.

### 2026-12-09 · A difference of list spacing alone raises no message

**Decision** — where what is written reads back with a list tighter or looser than the tree and nothing else differing, the app says nothing. The harness's check still reports it, and [list-tightness-after-edit.md](list-tightness-after-edit.md) still owns the fault.
**Rejected** — reporting every difference the check finds, spacing included, which is the whole truth and would raise the message at most pastes into a list and most joins of list items until that task is done.
**Why** — Erez's choice of 2026-12-09. Every word, mark and link is intact, and a message that fires on ordinary list edits teaches the user to dismiss the one that matters.

### 2026-12-09 · Save reminds once when the document still diverges, without a count

**Decision** — Save and Save As go through, and where the saved document still does not read back as shown, one message says so, with a way to reach the first paragraph that differs. It gives no number.
**Rejected** — staying silent at Save because the paragraph was already reported when it happened; saying how many paragraphs differ, which is how the choice was put to Erez and what he chose.
**Why** — Erez's choice of 2026-12-09 was a reminder with a count. The reminder stands; the count does not, and this is Claude's change to what he agreed, made on the reader's finding: one paragraph that merges or splits puts every one after it out of step, so the check can name the first that differs and cannot count the faults. A number that says nine for one fault is worse than none.

### 2026-12-09 · The warning names the first paragraph that differs, and stays until dismissed or put right

**Decision** — at each pause the app reports the first leaf that differs, once, by a message that does not leave by itself and that the app takes away when the paragraph reads back right. A second, unrelated fault further on is reported when the first is put right.
**Rejected** — a message for every differing leaf the check reports, which gives one per later paragraph after a merge and stops at the check's cap; a message that leaves after eight seconds, as other warnings do, which a user looking at the keyboard never sees, with the paragraph then counted as reported.
**Why** — everything before the first difference is known to read back right and nothing after it is known at all, so the first is the one fault the app can name truthfully. A message shown once has to be there when the user looks up.

### 2026-12-09 · The message's Show button takes it away without closing it

**Decision** — Show takes the caret to the paragraph and the message off the screen, as the app takes one away, and the paragraph is reported again at the next pause if it still differs; only the close button counts as the user putting it aside, which `notify` now tells its caller through a new `onDismiss` option.
**Rejected** — counting Show as closing it, which the first build did, and which left a fix that did not take unreported, and every paragraph after it with it; keeping the toast on screen after Show, which no other toast with an action does.
**Why** — the design reader's finding: a user who pressed Show is about to fix the paragraph, and is owed word of whether the fix took. A message back at the next pause is the answer.

### 2026-12-09 · Past a paragraph whose message was closed, the walk goes on while the file is in step

**Decision** — where the first difference is a paragraph whose message the user closed, and the two sequences are in step there (the pair in the same container chain, and either the pair after it reading back whole, or both sequences ending there, or the two of one length), the walk goes on to the next pair that differs and reports that one. A closed paragraph the walk passed is kept in what is remembered; one that reads back right is forgotten.
**Rejected** — stopping at the first difference whatever it is, which the first build did, so that closing one message silenced the rest of the document for as long as that paragraph differed; walking on past a merge or a split, where every later pair is out of step and nothing is known.
**Why** — the design reader's finding: a user who accepted one lost italic must still hear of the next. In step, a later pair is as comparable as the first.

### 2026-12-09 · A message the app took away comes back when its paragraph is next the first difference

**Decision** — a paragraph whose message the app took away, because another paragraph came first or its tab was left, keeps no mark of having been seen, and is shown again when it is next the first difference: at the next pause in its own tab, or at once on returning to the tab. One the user closed stays quiet; one the user went to with Show comes back at the next pause if it still differs, as the decision on Show says.
**Rejected** — counting a message once shown as reported for good, which after a fault earlier in the document leaves a later one silent until Save, though the user never saw it.
**Why** — "reported once" is there so the user is not told twice; a message the app took away before it could be read has not told them once. The plan said so for a tab returned to; the same holds in one tab.

### 2026-12-09 · The reminder at Save is the warning's one message, saying it was saved

**Decision** — the reminder goes up through the same slot as the pause's message, taking the place of any message standing, so one message about the document stands at a time; it is shown whether or not the user closed that paragraph's message before, and from then on it is the pause's message in every way: put right, it is taken away; still differing at the next pause, its words become the pause's; it leaves with its document.
**Rejected** — a second toast beside the pause's, which stacks two messages about the one paragraph; a toast that leaves by itself, as a `warn` does, which could go while the user is choosing a file name elsewhere; leaving out a paragraph the user closed, which would make Save silent about a file that has just been written wrong.
**Why** — the decision that Save reminds once says it is a reminder, not a second report; the save is the moment the difference reaches the file, so it is said whatever was closed before, and one message keeps one set of rules for leaving.

### 2026-12-09 · A save chosen at the unsaved-work question names the file, in a message that outlives the document

**Decision** — where Save is chosen at the question that guards Open, Reload and closing a tab, and what it saved will not reopen as it looked, the reminder is a toast of its own: "Saved", the file's name, that it will not reopen as it looked, and the paragraph's first words; no Show button, since the paragraph is about to leave the screen; it stays until closed and is not taken away by the document that replaces it. A save from the menu reminds as before. The question's Save reaches it through `saveBeforeDiscard`, its own entry point, since `saveCurrentOrPrompt` is a toolbar handler and is called with the item clicked.
**Rejected** — the slot's reminder, as built first, which the next document took away within a fetch, so the user never saw it at the moment the file was left as written; saying only "Saved" there, which leaves the pause's message, perhaps closed, as the only notice.
**Why** — Erez's choice of 2026-12-09, asked after both readers found the first build's reminder put up and taken away in one turn. It bends "a message belongs to its document", and only for this case: the message is about the file, not a paragraph on screen.

### 2026-12-09 · A reminder at Save re-opens a paragraph whose message the user had closed

**Decision** — where the paragraph Save names is one whose message the user closed, the save clears that: the reminder is a new report, and from then on the paragraph is an ordinary one, which the pause does not walk past, whose quote follows its words, whose Show brings it back if the fix does not take, and which comes back with its tab, until the user closes the reminder in its turn.
**Rejected** — keeping the closed state under the reminder and holding the reminder up by a special case at the pause, as built first, which the second readings found wrong three ways more (a stale quote, Show with a fix that did not take, a tab left and returned); leaving the closed state to win, so the reminder would be the last word on that paragraph until the next Save.
**Why** — Erez's choice of 2026-12-09, after Claude stopped at the third fault of the one kind, by the stop rule, and reported their common cause: a message on screen about a paragraph the rest of the code treated as silenced. One state for both removes the special case rather than adding three.

### 2026-12-09 · Two rare shapes of the warning are accepted as they are

**Decision** — a save at the unsaved-work question whose swap then does not happen (Open's fetch fails, a tab's close is refused) leaves the file-naming toast beside the warning's own message about the same paragraph; and a paragraph whose message the user closed, with no save since, does not come back when its tab is returned to.
**Rejected** — taking the file-naming toast away when the document stays, which needs the guard to report whether its action went ahead; showing a closed paragraph again on return, which contradicts "one the user dismissed stays dismissed".
**Why** — the design reader's second reading named both as defensible: the first is rare and both its messages are true, and the second is the closed-stays-closed rule; a Save says it again either way.

### 2026-12-09 · The hand check does not ask a screen reader about the warning

**Decision** — section 10 of tests/fixtures/hand-check.md checks the warning on a document in daily use and nothing else. Whether a polite toast is heard is section 5's, which checks it with VoiceOver; what the warning has that section 5 does not hear — its Show button inside the toast's atomic live region, and its words updated in place — goes to the accessibility phase after 1.0, a section of docs/ROADMAP.md, and is unchecked until then.
**Rejected** — a screen-reader step of the warning's own, as the section was first written, which repeats section 5 for most of what it asks, and checks the warning's two new shapes alone, apart from every other toast that will have them.
**Why** — Erez's call of 2026-12-09, and his asking the same day for an accessibility phase after everything else: the warning's toast is `notify`'s, with no live-region code of its own, so how its shapes are read is a question about the toast, asked once for all of them there.

### 2026-12-09 · Accessibility is a phase after 1.0

**Decision** — accessibility, taken as a whole, is a section of docs/ROADMAP.md, "Accessibility, taken as a whole", after 1.0; it holds the two shapes of the save warning's toast the hand check does not hear, and becomes a task file with its plan when it is picked up.
**Rejected** — a numbered task, 7.1, as the last step of 1.0 in docs/PLAN.md, as first drafted, which made it 1.0 work and still listed the unnumbered fixes after it.
**Why** — Erez's answer of 2026-12-09, asked when the reader found the draft's place against 1.0 unsettled: "after we get finished with everything else" means after 1.0.

## Review · 2026-12-07

### The harness check would not run after a keystroke

**Found** — the plan hooked the check where `modelVerifyRender` runs, which is `modelRender` alone; typing, in-block deletion and a composition re-render one block through `modelInputShow` → `modelRerenderBlock` and run no verify, so the check would miss the shapes the series found.

**Done when**

- [x] A character typed inside a paragraph with the check on → the write check has run on the document after that keystroke
- [x] An in-block delete, and a composition's end, with the check on → the write check has run after each
- [x] A structural edit (Enter, a merge, a drop) and a load → the check runs, as now
- [x] The check off → no write or parse happens on any of those paths

**Not asked** — turning on `modelVerifyRender` in `modelRerenderBlock` as well; separate choice, its own decision entry if wanted.

### Not every Playwright spec passes through `model-page.mjs`'s listener

**Found** — `equation-typing.spec.mjs` has its own console listener matching only `/render diverged/`, `storage-conversion.spec.mjs` adds a second one with the same pattern, and `open-edit-save.spec.mjs` neither imports `model-page.mjs` nor turns the verify on.

**Done when**

- [x] A write divergence during an equation-typing spec → that test fails
- [x] A write divergence during a storage-conversion or open-edit-save spec → that test fails, or the plan says why that spec is left out
- [x] A spec using `useModelPage` → fails on a write divergence not on the known list

**Not asked** — moving every spec onto `useModelPage`.

### The rejected-tree example would be accepted, and "untouched" proves nothing

**Found** — the plan's example of a tree to reject, a paragraph whose text starts with `# `, is escaped by `modelEmitLeaf` and reads back the same; and an untouched oracle file is written as its own bytes, so comparing it with itself cannot fail.

**Done when**

- [x] Every oracle file with every leaf touched → accepted by `modelVerifyWrite`
- [x] Each must-reject fixture → rejected, naming the first differing leaf; ~~each is built so that the real emitter writes the divergent bytes (no fixture relies on a guard being absent)~~ — struck by Erez on 2026-12-07, answered by the decision on the `written` parameter
- [x] A paragraph whose text starts with `# ` → accepted, because the emitter escapes it

**Not asked** — new escaping in the emitter.

### Hidden decision: blocks that exist in the model but are never written

**Found** — comparing "the same sequence of leaf blocks" reports, as divergences, the empty paragraph after a trailing table or rule, the one an Enter leaves at a document's end, and an empty paragraph in a list item; what is exempt was a choice not written down.

**Done when**

- [x] A document ending on a table, loaded with the check on → no divergence reported
- [x] Enter at the end of a document → no divergence reported
- [x] An empty paragraph between two top-level paragraphs (D20 gap) → written as a blank line, read back, no divergence reported
- [x] A typed line that becomes a lazy continuation of the block before it → reported

**Not asked** — changing what `modelJoinBlocks` writes.

### Hidden decision: which layer the fuzz drives, and where the cost is measured

**Found** — a fuzz in the `model` suite calls the model's functions and skips the input layer, where mark inheritance and the drag live; and the cost was to be measured under Deno, while the question is a keystroke's cost in a browser.

**Done when**

- [x] A fuzz-typed character → goes through the same code path a real `insertText` takes, or the task file records that it doesn't and why (a Decision with the rejected alternative)
- [x] A fuzz drag → goes through the drop path the app uses, or is recorded as out of reach the same way
- [x] Stage 4's recorded cost → states the engine it was measured in and that it covers write + parse + compare on the longest fixture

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

- [x] An empty paragraph between two paragraphs inside a quote → compared, and a save that drops it is reported
- [x] An empty paragraph at the start of the document, or first in a quote → not reported
- [x] Two Enters at the end of a document → not reported
- [x] An empty paragraph after a trailing table, and one in a list item → not reported, as the decision says
- [x] An empty paragraph between two top-level paragraphs → compared, as now

**Not asked** — deriving the exemption from `modelGapIds`, which would let the joiner judge itself.

### The must-reject approach contradicts a Done-when line of the first reading

**Found** — the first reading's line "each is built so that the real emitter writes the divergent bytes" cannot be ticked under the plan's `written` parameter, and no decision records that choice.

**Done when**

- [x] This file's `## Decisions` read for the `written` parameter → a dated entry with Decision, Rejected (producing divergent bytes through the real emitter) and Why, answering the first reading's item 3 second line
- [x] Each must-reject `written` case in the `model` suite → rejected, naming the first differing leaf
- [x] `modelVerifyWrite` called without `written` → checks what `modelSerialise` with `modelEmitLeaf` writes

**Not asked** — finding real emitter paths that produce each divergence.

## Review · 2026-12-07 · third reading

### D97 contradicts itself for a quote inside a list item

**Found** — the empty-paragraph decision compared a gap "inside a quote, at any depth" and left out one "anywhere in a list item", which collide for a quote inside a list item, where the joiner writes a gap.

**Done when**

- [x] An empty paragraph between two paragraphs of a quote that sits inside a list item → compared, and a save that drops it is reported
- [x] An empty paragraph inside a list item that sits inside a quote → not reported
- [x] An empty paragraph between two top-level paragraphs, or between two paragraphs of a top-level quote → compared, as D97 says
- [x] An empty paragraph first or last in a quote, at the document's start or end, or after a trailing table → not reported, as D97 says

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

## What was done

2026-12-07, stage 1: the check, `modelVerifyWrite` in `front/model.js`.
**Done and tested.** It writes the document (or takes `written`), parses it
back, and compares the two trees as the sequence of leaves a reader sees: a
numbered container chain, a kind (a heading's level, a list's order and start,
a cell's header and alignment, a paragraph's tightness), and the content
character by character, or a source block's token content. It hands back the
first leaf that differs, both sides, or null. Nothing in the app calls it yet.

- **The `model` suite** accepts every oracle file with every inline-bearing
  leaf touched — a fence, a rule or a gap has no tree for the emitter to
  compose from and throws if touched, so "every leaf" is every leaf the
  emitter writes — accepts a paragraph typed to start `# `, accepts italic
  then bold over one word, and rejects divergent `written` cases, each naming
  the leaf and, where the characters agree, the character and what it is: the
  three the plan names and a code span written as text, a changed link
  address, a lost strikethrough, a tight list written loose, an ordered list
  written as bullets, two items written as one, a dropped gap at the top
  level, in a quote and in a quote inside an item, a dropped paragraph and one
  the model does not have.
  The exempt empty paragraphs — after a trailing table or rule, one and two
  Enters at a document's end, at its start, first and last in a quote, in an
  item, in an item inside a quote, between two in an item — are accepted, and
  the compared gaps are accepted as a save writes them.
- **Two faults found and not fixed**, by the plan: re-wrapping breaks inside
  an angle-bracket link destination
  ([wrap-inside-link-destination.md](wrap-inside-link-destination.md)), and
  at a run of spaces, which comes back as one, in text and in code spans
  ([wrap-at-a-run-of-spaces.md](wrap-at-a-run-of-spaces.md)). Both are on the
  suite's known list by file and width. At width 0 nothing diverges.
- **The cost**, by `tests/browser/write-check-cost.spec.mjs` on
  `tests/fixtures/corpus/claude.md` (108,490 bytes, wrap width 80), write,
  parse and compare timed together with `performance.now()`, 15 runs after 3
  untimed: one paragraph typed into, median 14.9 ms in Chromium, 18.0 ms in
  Firefox, 16.0 ms in WebKit (slowest 22.2, 26.0, 18.0); every one of 266
  inline-bearing leaves touched, median 18.5, 21.0 and 19.0 ms. Measured
  2026-12-07 on Erez's Mac under Playwright's engines, not Safari as shipped.
  This is the number stage 4 is chosen with; its box stays open until then.
- **What the check reports**: the first leaf that differs, both sides,
  where the two leaves part and what the character there is on each side,
  and the bytes that were read. A leaf the file has and the model does not is
  anchored on the model's last leaf.
- **The plan's two open questions.** Tightness is compared (the decision
  above). Whether `modelVerifyRender` also runs after `modelRerenderBlock` is
  not decided here: no change was made, and it is left for stage 2, where the
  write check's own hook on `input` is built.
- **Boxes.** The ones that hold for the function are ticked. The first
  reading's "built so that the real emitter writes the divergent bytes" stays
  open: the decision on the `written` parameter rejected it, and only Erez can
  strike it. The ones about the check running in the app, a typed lazy
  continuation, the harness and the fuzz are stages 2 and 3.

Stage 2, stage 3: not started. Stage 4: waiting on Erez.

Reviewed by: a read-only reader subagent that had not seen the work, carrying out docs/reviewer.md against the staged diff and this file; and a design reader subagent that saw the staged source and tests and this file's Context only. Their findings are in the Review below, with what answers each.

## Review · 2026-12-07 · stage 1

### The default write is at width 0, not at the save's width

**Found** — `modelVerifyWrite` called without `written` writes at width 0, while a save writes at `markdownStyle.wrapWidth`; the wrap faults show only at a width.

**Done when**

- [x] ~~`modelVerifyWrite(doc, md)` on a document whose sniffed wrap width is 80 → compares the bytes `documentMarkdown()` returns for that document, re-wrapped at 80~~ — struck by Erez on 2026-12-07, answered by the decision that the check writes at the width it is given
- [x] `modelVerifyWrite(doc, md)` on a document with wrap width 0 → compares the unwrapped bytes, as now
- [x] `modelVerifyWrite(doc, md, written)` with `written` given → compares `written`, whatever the width
- [x] The docstring, `docs/architecture/model.md` and the record → say which width the default writes at, and that matches the code

**Not asked** — fixing the two wrap faults.

Answered by the decision "Unless handed the bytes, the check writes at the width it is given": the first line is not built, and is Erez's to strike or keep; stage 2's hook passes the save's width.

### The CHANGELOG quotes the measured cost and a count of cases

**Found** — the entry gave the milliseconds, which the plan keeps to this record, and the record and entry counted the must-reject cases.

**Done when**

- [x] The CHANGELOG entry → names the cost measurement and where it is recorded, without the figures
- [x] The must-reject cases in the record and the CHANGELOG → described without a count
- [x] The figures in the task file's stage 1 record → unchanged

**Not asked** — removing the figures from the task file.

### The tightness decision claimed more than the suite shows

**Found** — its Why said every file reads back with the same tightness at 30 and 80, where the suite sees only each file's first divergence.

**Done when**

- [x] The decision's Why → states only what the suite or a recorded survey shows
- [x] A tight list written loose, handed in as `written` → still rejected, as now

**Not asked** — reporting every divergence rather than the first.

### Design reading: the order marks nest in counted as a difference

**Found** — `modelWriteContent` built a character's marks in nesting order, so italic then bold, written `***abc***` and read back nested the other way, was reported though it draws the same.

**Done when**

- [x] Italic made, then bold over the same word, written by the emitter → accepted
- [x] An italic inside an italic, written as one → accepted
- [x] A strikethrough written away → still rejected

**Not asked** — any change to how the emitter spells nested marks.

### Design reading: the report did not show what differs when the characters agree

**Found** — `modelVerifyWrite` handed back only each side's chain, kind and text, so code become text, a lost mark or a changed address printed two identical sides, and a leaf the model lacks had no anchor.

**Done when**

- [x] A code span written as text → the report names the character where they part and each side's tag, code on one and text on the other
- [x] A link's address changed → the report shows both addresses in the tags
- [x] A leaf the file has and the model does not → the report is anchored on the model's last leaf
- [x] Any divergence → the report carries the bytes that were read

**Not asked** — a formatted log line; that is stage 2's.

### Design reading: a typed edge space is drawn and lost, and not judged

**Found** — `modelWriteContent` drops whitespace at a leaf's edges, so a leading space typed, drawn held and lost on save is not reported.

**Done when**

- [x] This file's decisions → say whether edge spaces are compared, with the rejected alternative and why

**Not asked** — changing what the emitter writes at a leaf's edge.

### Design reading: indented code, a fence's info string, titles

**Found** — an indented code block written as a fence would be reported, a fence's info compared whole, and a link's title not compared at all; none of it fires today, since the emitter keeps each as written.

**Done when**

- [x] This file's decisions → record each of the three as it stands

**Not asked** — any change to the comparison for them.

The design reader's finding on the default width is the reviewer's first item above.

## What was done

2026-12-07, the two Done-when lines that stage 1's decisions answered rather
than built are struck, at Erez's word: the first reading's "built so that the
real emitter writes the divergent bytes", answered by the decision on the
`written` parameter, and the stage 1 review's "on a document whose sniffed
wrap width is 80", answered by the decision that the check writes at the width
it is given. Each line is kept, struck through, with who struck it and which
decision answers it. No code changes; stages 2 and 3 not started, stage 4
waiting on Erez.

Reviewed by: a read-only reader subagent that had not seen the work, carrying out docs/reviewer.md against the staged diff and this file; it found that all five questions hold.

## What was done

2026-12-07, stage 2: the check on in the harness. **Done and tested** in
Chromium, Firefox and WebKit under Playwright; the composition case in
Chromium only.

- **Where it runs.** `verifyDocumentWrite` in `front/app.js`, behind
  `modelVerifySetEnabled`, after every editor `input` and in both load doors,
  on `currentModelMarkdown()`'s bytes; an `input` raised mid-composition is
  skipped. It logs `[model] write diverged from the model` once for each
  leaf that differs, with the report as JSON and the written bytes left out:
  `modelVerifyWrite` now hands back every differing leaf after the first, in
  `rest`, up to a handful, and compares the content of two leaves whenever
  their chains agree, so `at` is null only where the content does. `tests/browser/write-check.spec.mjs`
  counts the calls: once after a load, a letter, an in-block delete, Enter,
  and after an undo; at a composition's end and not while it is open,
  through Chromium's DevTools protocol; and with the verify off, no check and
  no parse beyond the load's own. A merge and a drop announce through the same
  `modelInputAnnounce` and are not counted separately.
- **Where it fails a test.** `model-page.mjs` has `modelProblem` and
  `KNOWN_WRITE_DIVERGENCES`; `useModelPage`, `equation-typing`,
  `storage-conversion` and `open-edit-save` all use it. `open-edit-save` turns
  the verify on before the open; `storage-conversion` turns it on after boot
  and checks the converted document once, since the verify is off while the
  app boots.
- **What the first run found**, every test in three engines:
  - a list's tightness flipping after blocks are pasted into a list item, and
    after Enter in a heading that opens one — real, owned by
    [list-tightness-after-edit.md](list-tightness-after-edit.md), on the known
    list and not fixed here;
  - a space typed at a bold word's end, which D84 writes outside the mark, and
    a paragraph of only spaces, which `copy-gap.spec.mjs` already decides is
    written as a gap — both the check being stricter than decisions already
    made, answered by the two decisions above and checked in the `model`
    suite;
  - one timeout in Chromium's `format-marks.spec.mjs` "typing over a bold word
    keeps it bold", waiting for the page to load, which passed on the rerun
    and in the run after.
  The run also showed stage 1 had given strong and strike the same letter in
  a character's marks, so bold could stand for a strike; each mark has its
  own letter now, and the suite rejects a strike written as bold.
- **The last full run**, after every change above: 453 passed, 2 skipped
  (the composition case outside Chromium), and 10 failed in Chromium on the
  network — `ERR_NETWORK_CHANGED`, a CDN script and MathJax not arriving — and
  passed when rerun; no `write diverged` line in it.
- **`npm test`** passes. Two suites load `app.js` with the model faked: the
  fake core in `tests/dom.mjs` now carries the verify flag, off, and
  `file-path` hands its `input` listeners an event, as a real one always has.
- **The review** found the known list could hide a divergence, in the same
  leaf as a tightness flip or in any leaf after one, since only the first was
  reported; answered by the change to `rest` and `at` above, with `model`
  suite checks. The design reader found a further fault that way, Enter in a
  loose item moving its next paragraph out of the list, owned by
  [enter-in-loose-item.md](enter-in-loose-item.md) and pinned in the `model`
  suite; no spec types it. The doc comment and the CHANGELOG named an outline
  move that does not exist; both are corrected, and the plan's list notes it.
- **Left open**: a typed line that becomes a lazy continuation — no spec types
  one; stage 3's fuzz is where it is reached.

Stage 3 not started; stage 4 waiting on Erez.

Reviewed by: a read-only reader subagent that had not seen the work, carrying out docs/reviewer.md against the staged diff and this file; and a design reader subagent that saw the staged source and tests and this file's Context only. Their findings are in the Review below, with what answers each.

## Review · 2026-12-07 · stage 2

### The check was said to run after an outline move, which does not exist

**Found** — `verifyDocumentWrite`'s doc comment, the CHANGELOG entry and the plan's stage 2 list named an outline move; `outline.js` raises `input` only for a table of contents, which under the model goes through the input layer.

**Done when**

- [x] `app.js`'s comment on `verifyDocumentWrite` → names only paths that raise `input`: the input layer's announcements and the undo stack
- [x] The stage-two CHANGELOG entry → says what the check runs after without naming an outline move
- [x] The plan's stage 2 "Where it runs" list → says no such edit exists
- [x] The undo, composition-end and load wording in all three places → unchanged

**Not asked** — building an outline move, or a counting test for the table of contents.

### The known-list entry could hide another divergence

**Found** — `modelVerifyWrite` reported only the first differing leaf and compared no content where the kinds differed, so a tightness flip on the known list hid a lost mark in the same leaf and any divergence in a later one; the design reader showed one, Enter in a loose item.

**Done when**

- [x] A leaf whose tightness flipped and whose marks, link or node kind also differ → reported with `at` set, which the tightness entry does not match, so the test fails
- [x] A document holding a known tightness flip, then a different divergence in a later leaf → reported as its own line from `rest`, so the test fails
- [x] A tightness flip alone, in either of the two named shapes → still passes as known
- [x] Any divergence that is not a tightness flip, in a document with no flip → fails, as now

**Not asked** — fixing the tightness fault, or moving every spec onto `useModelPage`.

### Enter in a loose item moves its next paragraph out of the list

**Found** — the design reader: in `- a`, a blank line, `  b`, Enter at the end of `a` writes `- a\n-\n\n  b\n`, and `b` reopens outside the list; it was hidden behind the tightness flip before it.

**Done when**

- [x] The fault → has a task file of its own, [enter-in-loose-item.md](enter-in-loose-item.md), and is not fixed in this task
- [x] The `model` suite → reports it past the first difference, and fails once the fix lands

**Not asked** — the fix.

## What was done

2026-12-07, stage 3: the fuzz, `tests/write-fuzz.test.mjs`, a suite of `npm
test`. **Done and tested** under Deno; nothing in `front/` changes.

- **The page.** `tests/dom.mjs` is extended, as the plan's stage 3 said it
  would be, with `makeDocument()`: a node tree, a parser for the HTML
  markdown-it writes, a `Range`, a `Selection` and `caretPositionFromPoint`.
  `makeEl` and every suite on it are untouched.
- **The run.** Five fixtures, six seeds each, edits drawn from a seeded
  generator: typing markdown's punctuation and ordinary text, deleting a
  range, Enter, Backspace at a block's start, bold, italic or strike over a
  range, and a drag. Each is raised on the editor as an event — `beforeinput`
  with a target range from `modelDomPosition`, `modelInputFormat` over a
  selection, `dragstart` and `drop` — with the `selectionchange` and
  `keydown` an engine raises around it, and `model-input.js` handles it. After
  each, the document is written by `modelDocumentMarkdown` at the fixture's
  sniffed width and `modelVerifyWrite` reads it back. A failure, or a throw, is
  reported as the seed, the fixture and the edits, shrunk one at a time to the
  shortest run that still fails. The counts are in the check's label.
- **What it found**: ten causes, each with a task file and a known entry —
  [paragraph-joined-into-heading.md](paragraph-joined-into-heading.md),
  [touching-code-spans.md](touching-code-spans.md),
  [join-leaves-empty-item.md](join-leaves-empty-item.md),
  [ordered-list-loses-first-item.md](ordered-list-loses-first-item.md),
  [adjacent-lists-merge.md](adjacent-lists-merge.md),
  [joined-literal-delimiters.md](joined-literal-delimiters.md),
  [backslash-ending-a-cell.md](backslash-ending-a-cell.md),
  [struck-edge-space.md](struck-edge-space.md), which is a question for Erez
  rather than a fault, and two left open by earlier tasks and now given their
  own, [autolink-edited-keeps-address.md](autolink-edited-keeps-address.md),
  which also takes typing inside an autolink, and
  [mark-edge-punctuation.md](mark-edge-punctuation.md). It also reaches four
  already owned: the two wrap faults, the tightness flip, and Enter in a
  loose item. Each was reproduced on a document of a few lines before its
  task file was written, and none is fixed here.
- **The lazy continuation** the plan's first reading asked to see reported is
  reached by a join, not by typing: inside an item, an ordered list whose
  first item is joined away is written straight after the paragraph and reads
  as its text. The suite pins that the check reports it.
- **What it does not reach.** The engine: what a real keyboard, IME, mouse or
  clipboard raises. The fuzz builds the target range an engine would hand
  over, and `modelInputSpan` reads it as the engine's. It raises no
  `mousedown`, clipboard, `paste`, composition, `dragenter` or `dragover`
  event, so the listeners on those are not reached. Undo, paste, Tab and the
  link and code commands are not among its edits.
- **`npm test`** passes, every suite.

Stage 4 waiting on Erez.

Reviewed by: a read-only reader subagent that had not seen the work, carrying out docs/reviewer.md against the staged diff and this file; it replayed every new task file's reproduction and ran `npm test`. Its four findings are in the Review below, with what answers each. No design reader: the commit changes no source in `front/` or `server/`.

## Review · 2026-12-07 · stage 3

### The fuzz raised no `selectionchange` or `keydown`, so part of a keystroke's path was never reached

**Found** — `apply` raised only `beforeinput`, the drag events or a direct `modelInputFormat`; `model-input.js` settles typed maths, carried marks and atoms on `selectionchange`, and reads Backspace at a quote's start and Enter's shift on `keydown`. A typed `$x$` stayed text in the fuzz where the app makes it an equation.

**Done when**

- [x] `hello world`, ` $x$` typed after `hello`, then a fuzz edit somewhere else → the tree holds `$x$` as an equation, as the app's does after a caret move, or a decision in this file records that the fuzz raises no `selectionchange`, and why
- [x] A fuzz Enter or Backspace → preceded by the `keydown` the app's listener receives, or the same decision names `keydown` as not raised
- [x] The record's "What it does not reach", the CHANGELOG entry and tests.md's `write-fuzz` paragraph → name every app listener the fuzz does not raise
- [x] The insertText, deletion, drop and format paths the fuzz reaches now → unchanged

**Not asked** — adding undo, paste, Tab or the link and code commands to the fuzz's edits.

Answered by raising both, with the decision above; the suite pins the equation case. With them raised the run found a drag carrying a paragraph's line breaks into a heading, now in [paragraph-joined-into-heading.md](paragraph-joined-into-heading.md) with a pinned reproduction, and a mark's delimiter against a code span's backtick, a shape of [mark-edge-punctuation.md](mark-edge-punctuation.md)'s.

### Typing inside an autolink diverged, and the fuzz filed it under a task about cutting one

**Found** — the autolink entry matched any link whose address differs where the character is the same, which takes typing inside an autolink, and an inline link written wrong; the task named only cutting.

**Done when**

- [x] `x <http://x.com/ab> y`, `a` typed after `x.c` → reported by the fuzz as unknown, or owned by a task file whose Context and box name typing inside an autolink
- [x] An inline link `[t](u)` whose written destination reads back as another address → not matched by the autolink entry
- [x] `x <https://a.com/menu> y`, Enter after `/m` → still matched by the `autolink-split.md` entry
- [x] Every other autolink case the run reaches now → matched by exactly the task whose file describes it

**Not asked** — the fix to either divergence.

Answered by renaming the task [autolink-edited-keeps-address.md](autolink-edited-keeps-address.md), whose Context and boxes name typing and cutting, both pinned; the entry now requires the read-back link's text to hold its address, which an autolink's does and an inline link's text, as a rule, does not.

### Several known entries matched a wider class than their task's cause

**Found** — the mark-edge entry took any marked character read back as a delimiter; join-leaves-empty-item any re-nesting; adjacent-lists-merge a case the reader read as an emptied item crossing two lists; enter-in-loose-item any paragraph read back empty.

**Done when**

- [x] Italic over `b` in `abc` written as `a_b_c` (a hypothetical regression) → reported as unknown, not matched by the mark-edge entry
- [ ] `undo-check.md`'s parent-item join described above → matched by `join-leaves-empty-item.md`'s entry, or by none, but not by `adjacent-lists-merge.md`'s
- [x] A paragraph read back as `empty` outside a loose item, after an edit other than Enter → not matched by the `enter-in-loose-item.md` entry
- [x] Each new task file's own reproduction → still matched by its own entry, and the full run still passes with every task still reached

**Not asked** — fixing any of the faults.

Answered by matching each entry on the edit just made as well — a join for the join faults, Enter for the loose item, typing for the cell — and by narrowing shapes: the mark-edge entry needs a delimiter run with punctuation on one side and a letter on the other, or against a code span; Enter in a loose item needs a loose paragraph in an item. The second box is left open, and is Erez's to strike or keep: the single join it names (`undo-check.md`, Backspace at the start of the paragraph after `- An item that never moves.`) removes the only paragraph between that list and `- A parent item.`'s, and the file writes the two lists with a blank line between them, which is two lists merging — matched by `adjacent-lists-merge.md`'s entry and, on that reading, rightly. A run that then joins `A parent item.` into the item above as well leaves its nested list as `join-leaves-empty-item.md` describes, and that entry takes it, across two lists too, since it no longer asks for one top-level list.

### An entry the run never reached passed, because "still reached" was counted per task

**Found** — the ordered list task owns two entries; the list-start one was reached by nothing, and the check counted by task.

**Done when**

- [x] Every entry in `KNOWN` → reached by the run or by a pinned case in the suite, and the suite fails if any single entry goes unreached
- [x] `p`, a blank line, `1. a`, `2. b`, Backspace at the start of `a` → pinned in the suite as matched by the list-start entry
- [x] Every entry reached today → still reported as reached, with its count

**Not asked** — changing which tasks own which entries beyond the findings above.

Answered by counting per entry and by giving every entry its task file's reproduction where one is a few lines long; the two wrap faults and the tightness flip have none and rest on the run.

## What was done

**2026-12-09 — stage 4: chosen, not started.** Erez chose the warning, in
answer to [fault-hunt-stop-rule.md](fault-hunt-stop-rule.md)'s first question;
the decision of that date above records it with stage 1's measured cost.
Nothing is built. The plan for building it — where the check runs in the app,
how a paragraph is named, when the message is shown again — is written into
this file before the work starts.

- [x] In the running app, an edit whose save does not read back as the tree → one message naming the paragraph, the edit kept and the file written
- [x] The same paragraph edited again while it still diverges → no second message
- [x] An edit whose save reads back as the tree → no message

Reviewed by: the general-purpose subagent that read tasks/fault-hunt-stop-rule.md's change by docs/reviewer.md, 2026-12-09, against the same staged diff; it found both boxes ticked here to hold.

## Review · 2026-12-09 · stage 4's plan

### The autosave's timer does not wait out a composition

**Found** — the plan said the warning waits because the autosave's timer restarts at `compositionend`. The `input` listener that sets the timer has no `isComposing` test and `flushAutosave` none for a composition, so a timer set before or during a composition fires mid-composition, against a model that does not yet hold the composed text.

**Done when**

- [x] A composition begun within a second of an edit and held open past the second → no check has run and no message is shown until it ends
- [x] A composition held open for more than a second with no key pressed → no check runs during it
- [x] The composition ended → the check runs about a second later, on the document holding the composed text
- [x] A composition abandoned with no text committed → the plan says whether a check follows
- [x] The autosave's own write during a composition → unchanged, as now
- [x] The plan's sentence on why the warning waits → states the guard that makes it so

**Not asked** — any change to when the autosave writes, or to the composition path in model-input.js.

### `flushAutosave` runs at more than the pause, and not always with bytes

**Found** — the plan hung the warning on `flushAutosave`, which also runs as a tab is left, after a load and an upload, and in `beforeunload`, and three of whose branches write nothing: the emitter throwing, a blank document, and storage failing.

**Done when**

- [x] A tab left within a second of an edit that diverges → the plan says whether a message is shown, and if one is, its button reaches the paragraph or is absent
- [x] A file opened, reloaded or uploaded, untouched → no message, or the plan says a load is checked
- [x] The window closed over a diverging document → no check runs, or the plan says it does
- ~~The emitter refusing at the pause → one message, raised from the branch that has no bytes, and the plan says what makes it be said again~~ — the plan no longer asks for this message; see the last item but one
- [x] The autosave failing to store → the message does not say the document was written
- [x] A pause after an ordinary edit → checked once, with the flush's own bytes, as the plan says

**Not asked** — a second write of the document, or a check on a background tab.

### A report is not a count of paragraphs

**Found** — the plan kept "the paragraphs already reported" from `modelVerifyWrite`'s report and counted them at Save. Records are compared by position and the report stops at the first plus eight, so one faulty paragraph can come back as nine, twelve as nine, and a list read back with other spacing can fill the report and hide a real divergence after it.

**Done when**

- [x] One paragraph that reads back merged into its neighbour, in a document with twenty paragraphs after it → one message, not one per later paragraph
- ~~Save over that document → the count given is one~~ — no count is given; the decision "Save reminds once when the document still diverges, without a count"
- [x] Save with more diverging paragraphs than one report holds → the count is right, or the message does not give a number it cannot know
- [x] A long list read back with other spacing, and a diverging paragraph after it → the paragraph's message is shown
- [x] A paragraph still diverging but past what one report holds → not forgotten, so not reported a second time
- ~~Two unrelated paragraphs diverging, leaves in step → two messages at the pause, a count of two at Save~~ — one message, for the first, and the second when the first is put right; the decision "The warning names the first paragraph that differs"
- [x] The harness's log lines and the `model` suite's pinned reports → unchanged

**Not asked** — a change to what the check compares, or to the known lists of the specs and the fuzz.

### Save can finish for a tab that is no longer on screen

**Found** — the plan asked for what still diverges after the write succeeds; after the awaited write the tab that saved may have been left, so the reminder would be about another tab's document.

**Done when**

- [x] Save, then another tab shown before the write returns, the saved document diverging → no reminder about the tab now on screen
- [x] Save on a diverging document that stays on screen → one message, and the save answers true
- [x] Save refused by the emitter, cancelled at the overwrite question, or failed at the server → no reminder, the answer false, as now
- [x] Save routed to Save As by the overwrite question → one reminder, not two

**Not asked** — a change to what `saveFileBody` returns or to the "Saved" toast.

### A `warn` toast leaves by itself after eight seconds

**Found** — the plan's message was a `warn` toast with no `timeout`, which removes itself after eight seconds; a paragraph is reported once, so a user looking at the keyboard would get no message until Save.

**Done when**

- [x] The plan → says whether the pause's message stays until dismissed or leaves, and for how long
- ~~If it leaves: a paragraph reported and unseen → the plan says what, before Save, still tells the user~~ — it does not leave
- [x] Every other `warn` toast in the app → lifetime unchanged

**Not asked** — a new severity, or a change to `NOTIFY_TIMEOUTS`.

### The refusal message reverses a recorded choice with no decision

**Found** — the plan had a document the emitter refuses said once at the pause, where `flushAutosave`'s comment records the console line as chosen, and no decision covered it.

**Done when**

- [x] The task file's `## Decisions` → an entry for telling the user of a refused write at the pause, with the console line as the rejected alternative and why, or the plan no longer asks for the message and its box is gone

**Not asked** — any change to what Save says when the emitter refuses.

### The new subsection splits the old plan from its own tail

**Found** — "Stage 4's plan" and its boxes sat between item 4 of "The plan" and that plan's closing lines and boxes, which then read as part of stage 4's plan.

**Done when**

- [x] The file read top to bottom → "Not decided, for stage 1" and "Stages 1 to 3 are one commit each" sit with the four-stage plan they belong to, and stage 4's plan with its boxes follows them
- [x] The wording of both, and every box's state → unchanged

**Not asked** — rewording the older plan.

## Review · 2026-12-09 · stage 4's plan · second reading

### A message that stays has no end when its document leaves the screen

**Found** — the answers made the message stay until dismissed or put right, and said what happens to the check and the remembered ids at a tab switch and at the doors, and nothing of a message already on screen: it would stand over another document, its button going to a paragraph that is not there, and if taken away at the switch the paragraph would be remembered with nothing telling the user until Save.

**Done when**

- [x] A message standing, then another tab shown → the plan says whether it is taken away, and no button on screen goes to a paragraph of a document that is not showing
- [x] That tab returned to, the paragraph still diverging → the plan says whether the message is back, and the user is not left with a remembered paragraph and no message
- [x] A message standing, then Open, Reload or New over the document → the message is gone with the document
- [x] A message standing, the tab closed → gone
- [x] A message dismissed by the user, the paragraph still diverging, same tab → no second message, as the plan says now
- [x] A message standing, the paragraph put right at the next pause → taken away, as the plan says now

**Not asked** — a check on a background tab, or a change to how other toasts behave at a tab switch.

### The first pair that differs need not hold a paragraph of the tree

**Found** — the walk names "the first paragraph that differs" by block id; where the bytes read back hold more leaves than the tree the first differing pair has no record on the tree's side, and a record can be a container's own, an empty item or quote. The plan set `modelWriteDivergence`'s report aside and did not say what the warning does.

**Done when**

- [x] A document whose written bytes read back with a leaf more than the tree at its end → the plan says which paragraph the message names and what id is remembered
- [x] The first difference at an empty item or an empty quote → the plan says what the message names and where its button goes
- [x] The first difference at an ordinary paragraph → named by its own id, as the plan says now

**Not asked** — a change to `modelWriteRecords`, `modelWriteDivergence` or what the harness logs.

## What was done

**2026-12-09 — stage 4: planned, not started.** "Stage 4's plan", the last
part of the Context, says what the user sees, where the check runs, how it
compares, what it does around a composition, a tab switch and a save, what it
must not do, and its three stages. Erez answered three questions about it,
entered as the decisions of this date on timing, list spacing and Save. No
code changed and no suite was run.

The reading found seven things the first draft got wrong about the code it
rests on, and the plan above is the corrected one. In answer: the warning
tests for a composition itself; it is called by the autosave's timer and not
by every flush; it walks the records to the first difference and neither
counts nor trusts the capped report; the reminder at Save is made with the
bytes and shown only for the tab still on screen; the message stays until
dismissed or put right; the message for a refused write at the pause is
dropped; and the plan sits after the older plan. Two of these change what
Erez was told: Save's reminder gives no count, and one message is shown at a
time, for the first paragraph that differs. Both are decisions above. The
review's lines about what the program does stay open until the stage that
builds them, and the four it struck are answered otherwise, each saying how.

The second reading found every answer to hold and two things the answers had
left unsaid, both now in the plan: a standing message leaves and returns with
its document ("A message and its document"), and what the message names when
the first difference is not at a paragraph of the tree ("What is named").
Those two answers have not been read: two readings is the rule.

Reviewed by: a general-purpose subagent that had not seen the work, read-only, given docs/reviewer.md and the staged diff, 2026-12-09; it read the sources the plan rests on, found the seven items in the Review above, and read the answers once more, finding them to hold and the two items of the second reading, whose answers it has not read.

## What was done

2026-12-09, stage 4's first stage: the warning at the pause. **Done and
tested** under Playwright in Chromium, Firefox and WebKit, the composition in
Chromium only; not tried by hand.

- **The walk.** `modelWriteFirstDifference` in `front/model.js` walks the
  tree's and the bytes' `modelWriteRecords` to the first pair that differs,
  with a paragraph's `:bare` left out, and hands back the tree's records with
  it. `modelVerifyWrite`, its cap and the harness's log lines are unchanged.
- **Where it runs.** `flushAutosave` hands back what it wrote, or null where it
  wrote nothing (refused, blank, no model); the autosave's timer now calls
  `autosaveAtPause`, the flush then `warnIfWriteDiverges` on its bytes. The
  flushes at a tab switch, a load and `beforeunload` call `flushAutosave`
  alone and check nothing. The warning returns at once while
  `modelInputComposing()` answers yes.
- **What is shown.** One `warn` toast, `timeout: 0`: "This will not reopen as
  it looks:", the first words of the leaf, and a Show button that puts the
  caret at its start and scrolls it under the chrome. An empty item or quote
  is named by the words of the leaf before it; a leaf more in the bytes, by
  the tree's last leaf. The message says nothing of storage.
- **What is remembered**, as the plan says, plus three decisions of this
  date above: Show takes a message away without closing it; a message the app
  took away comes back when its paragraph is next the first difference; and
  past a paragraph whose message was closed the walk goes on, while the file
  is in step, to the next that differs. A standing message whose words have
  changed has them brought up to date in place, through a new `update` on
  the handle `notify` gives back, so it is never a second message. `notify` gains `onDismiss`,
  called by the close button alone; every other toast is as it was.
- **Under a cover.** A tab adopted while a `busy()` cover is up, as Reload
  all's are, is not checked at once; `reloadAllTabs` checks the tab it ends
  on once the cover is down (`writeWarningRecheck`). Done by reading, not
  tested.
- **With its document.** Both doors call `writeWarningReset`; `tabs.js`'s
  `parkActive` keeps the set on the tab and takes the message away, and
  `adoptActive` hands it back after the content and, where a paragraph's
  message was taken away rather than closed, checks at once.
- **The editable export** carries `app.js`, `model.js` and `notify.js` and runs
  the same `input` listener, so the warning reaches an exported document. Found
  by reading the bundle's `ASSETS`; not run in one.
- **`sw.js`** `VERSION` goes to v1.137. `tests/dom.mjs`'s fake core answers the
  walk with null, since two suites boot `app.js` over it and the timer fires
  there.
- **Tests.** `tests/browser/save-warning.spec.mjs`: the `*Note.*` join raising
  one message with the edit and the autosave kept and Show reaching the
  paragraph; no second message while it still differs or after closing; undo
  taking it away and redo raising a new one; an ordinary edit raising none;
  spacing alone raising none, handed in as bytes, against a lost word that
  does; the message leaving with a new tab, coming back on return, and staying
  closed once closed; Open and a tab's close taking it away; a composition
  held past the pause with no walk run and the message after its end; and,
  with bytes handed in, a merge before twenty paragraphs raising one message
  and a list with other spacing not hiding a paragraph after it; after the
  readings, Show followed by a pause bringing the message back, a closed
  first message not silencing a later join, the words following an edit, and
  an empty item after a rule named by the words before the rule. `npm test`
  passes. The whole Playwright run on the files committed, with the warning on as it always is now, passed in three engines but for Firefox tests that failed on the page logging a web font failing to download from Google's font host, or on a page-load timeout, a different two in each of the runs made; each passed when rerun, and one of them failed the same way with this change stashed. The last run was made after the second reading's answers, on the files committed. The cost is stage 3's.
- **Left open.** "Another tab opened and the first returned to → a paragraph
  already reported there is not reported again" is kept open for Erez to
  strike or keep: the plan's "A message and its document", written after it,
  shows the message again on return when the app had taken it away, which is
  what was built; one the user closed is not shown, which the spec checks.
  The reminder at Save is stage 2; the cost and the whole run with the warning
  on, the hand check and the architecture documents, stage 3.

Reviewed by: a read-only reader subagent that had not seen the work, carrying out docs/reviewer.md against the staged diff and this file, which ran `npm test` and the new spec; and a design reader subagent that saw the staged source and tests and this file's Context only. Each read twice, the second time the answers to the first; their findings are in the two Reviews below, with what answers each, and the answers to the second reading are unread, as the stop rule has it.

## Review · 2026-12-09 · stage 4, the warning at the pause

### An empty item or quote after a wordless leaf was named "at the start"

**Found** — the reader and the design reader: `writeWarningNamed` quoted only the record before the empty container, so after a rule or an image the message said "at the start"; and a leaf more in the bytes after an empty container was called "a line with no text".

**Done when**

- [x] An empty item or quote is the first difference, right after a rule, an image or another wordless leaf → the message quotes the nearest earlier leaf that has words
- [x] An empty item or quote is the first difference and no leaf before it has words → "at the start"
- [x] An empty item or quote right after a paragraph with words → quotes that paragraph, as now
- [x] An ordinary paragraph is the first difference → named by its own first words and id, as now

**Not asked** — any change to `modelWriteRecords` or to what the button reaches.

### The working tree was not the staged diff

**Found** — the reader read the index while the design reader's answers were being made in the tree, so the two disagreed about Show and the walk, and the spec ran against the tree.

**Done when**

- [x] The commit as made → its code, this record, the decisions and the CHANGELOG all describe the same Show and walk behaviour
- [x] Show pressed, the paragraph still differing, next pause → the message is back, as the decision on Show says
- [x] A closed message whose paragraph still differs, with a later paragraph also differing → the later one is reported, as the decision on the walk says
- [x] The Playwright result quoted in this record → run against the files committed

**Not asked** — anything beyond reconciling these.

### Design reading: closing the first message silenced the rest of the document

**Found** — the walk stopped at the first difference, so once its message was closed no later paragraph was ever reported.

**Done when**

- [x] A first difference closed, then a second join lower down, in step → a message for the second

**Not asked** — walking past a merge or a split.

### Design reading: Show counted as closing

**Found** — a fix that did not take after Show went unreported.

**Done when**

- [x] Show, then a pause with the paragraph still differing → the message is back

**Not asked** — keeping the toast after Show.

### Design reading: a standing message quoted deleted words

**Found** — a message stood while its paragraph kept its id, whatever its words became.

**Done when**

- [x] Words deleted from a reported paragraph, then a pause → one message, quoting the words it has now

**Not asked** — updating the message between pauses.

### Design reading: messages flashed under Reload all's cover

**Found** — `writeWarningAdopt` checked at once on every adopt, including the switches Reload all makes behind its cover, and a toast sits above the cover.

**Done when**

- [x] A tab adopted while a `busy()` cover is up → no check at adoption; checked by reading
- [x] A tab returned to by the user → checked at once, as before

**Not asked** — the message beside Close's question for a dirty tab, which is the document's own and leaves with it.

The reader's other item, that the open box on returning to a tab should be struck, is Erez's to strike, and stays open until he does. Its older fault, `closeTab` leaving the autosave's timer running, is one line in docs/older-faults.md.

## Review · 2026-12-09 · stage 4, the warning at the pause · second reading

Both readers read the answers once more. Their findings are answered below and, by the stop rule, these answers have not been read.

### Design reading: a merge further down still let a closed paragraph silence it

**Found** — "in step" compared the whole document's length, so a merge or split anywhere later stopped the walk at a closed paragraph, which then said nothing.

**Done when**

- [x] A closed paragraph that only lost a mark, with a merge lower down → the merge's paragraph is reported
- [x] A closed paragraph read back merged into the next one → the walk does not pass it, and nothing names a later paragraph; checked by reading

**Not asked** — walking past a merge or a split.

### The first answer to that let a closed merge be passed

**Found** — the reader: the tree's first answer, the next pair alike in chain and kind, passed a closed top-level paragraph merged into the next, and named the next one.

**Done when**

- [x] A closed top-level paragraph read back merged into the next, with paragraphs after it → no message naming the next paragraph

**Not asked** — any other measure of being in step.

### Design reading: Reload all's starting tab lost its message

**Found** — the run's last switch is under the cover too, so the tab it ends on was not checked until its next pause.

**Done when**

- [x] Reload all ended → the tab on screen is checked, by `writeWarningRecheck` after the cover is down; by reading

**Not asked** — checking each tab as the run passes it.

### A message whose words changed was raised again

**Found** — the reader, and the design reader as a flicker: replacing the toast when its words changed made typing into a short reported paragraph raise the message again at every pause, against the two ticked boxes for no second message.

**Done when**

- [x] A reported paragraph of a few words typed into at its end, then a pause → the same toast, its words updated
- [x] Words deleted from a reported paragraph's head, then a pause → the message quotes the current words

**Not asked** — updating it between pauses.

### D149 said a paragraph gone to by Show stays quiet

**Found** — the reader: the decision's last sentence disagreed with the decision on Show and the code.

**Done when**

- [x] The decision → says a paragraph gone to by Show comes back at the next pause if it still differs

**Not asked** — any change to the code.

## What was done

2026-12-09, stage 4's second stage: the reminder at Save. **Done and tested**
under Playwright in Chromium, Firefox and WebKit, and in the `tabs` suite;
not tried by hand.

- **Where it is made.** `saveFileBody` in `front/file-api.js`, which both
  saves end in, asks `writeWarningAtSave` of the bytes it is about to write,
  as soon as `documentMarkdownFor` has made them, on the document they were
  made from. After the write succeeds, and only while the tab that saved is
  still on screen (`stillOnTab`), it hands the answer to `writeWarningRemind`,
  after the "Saved" toast. A save the emitter refuses, one cancelled at the
  overwrite question and one the server fails return before either; a save
  the question sends to Save As goes round `saveFileBody` once more, and only
  the inner pass reaches the end, so it reminds once. What `saveFileBody`,
  `saveCurrentOrPrompt` and `saveFileAs` answer is unchanged.
- **What it says.** "Saved, but this will not reopen as it looks:" and the same
  naming as the pause's, with the same Show button and no count. It goes up
  through `writeWarningShow`, which the pause now uses too, so it takes the
  place of a standing message and leaves by the same rules (the decision
  above). At the next pause its quote is brought up to date and it still
  says it was saved. A paragraph whose message the user had closed is
  re-opened by the reminder and is from then on an ordinary one (Erez's
  choice, the decision above), which replaced a first answer that held the
  reminder up by a special case at the pause.
- **At the unsaved-work question.** Its Save now goes through
  `saveBeforeDiscard`, which threads `leaving` down `saveCurrentOrPromptBody`,
  `saveFileBody` and `saveFileAsBody`; there the reminder is a toast of its
  own naming the file, with no Show, that the next document does not take
  away (the decision above, Erez's choice).
- **Tests.** `tests/browser/save-warning.spec.mjs`: a save of a differing
  document answers true and reminds once, and a pause after it still shows
  one message; a save that reads back reminds not at all; a save the server
  fails answers false with no reminder; one cancelled at the overwrite
  question answers false with no reminder; one the question routes to Save As
  answers true and reminds once; a reminder about a paragraph whose message
  was closed stands past an edit elsewhere and a pause, and goes when the
  join is undone; and, re-opened, such a paragraph's reminder follows its
  words, comes back after Show when the fix did not take, comes back with its
  tab, and once closed again stays closed; Save at the unsaved-work question before a Reload names
  the file in a message still there once the file is reloaded, with no Show
  and no slot reminder, and so does Save there before a tab's close; Discard
  there says nothing more; a reminder about a closed paragraph, with an
  unclosed one differing after it, stays the one message. The server's failure is a Playwright route,
  with the service worker blocked for that test, since in WebKit it answered
  the request before the route could. The `tabs` suite: a save whose write
  finishes after its tab has moved off screen answers true and reminds
  nothing, beside one on screen that reminds once; the suite's `notify` stub
  now hands back a handle, as the real one does. A save the emitter refuses is
  checked by reading: it returns before the bytes are walked.
- **`sw.js`** `VERSION` goes to v1.138.
- **`npm test`** passes, and the whole Playwright run passed in three
  engines with nothing failed.

Stage 3, the cost, the whole run under the warning, the hand check and the
architecture documents, is not started.

Reviewed by: a read-only reader subagent that had not seen the work, carrying out docs/reviewer.md against the staged diff and this file, which ran `npm test` and the spec; and a design reader subagent that saw the staged source and tests and this file's Context only. Each read twice; their findings are in the two Reviews below, with what answers each, and the answer to the second reading, Erez's choice after the stop rule's report, has not been read, as the rule has it.

## Review · 2026-12-09 · stage 4, the reminder at Save

### A reminder about a paragraph the user had closed went at the next pause

**Found** — both readers: the reminder names a closed paragraph, but the pause walks past a closed one, so with nothing else differing it took the reminder away, and with a later difference it put that one up instead, though the paragraph still differed.

**Done when**

- [x] A paragraph's message closed, Save, then an edit elsewhere and a pause, the paragraph still differing → the reminder stays on screen
- [x] The same, with the paragraph put right before the pause → the reminder is taken away
- [x] The same, with a second, unclosed paragraph differing further on → one message on screen, never two
- [x] A paragraph never closed, Save, then a pause with it still differing → the reminder's quote is updated in place, and it still says it was saved

**Not asked** — any change to when a closed paragraph's own pause message comes back.


### Save chosen at the unsaved-work question: the reminder went up and the next document took it away

**Found** — both readers: `confirmDiscard`'s Save raised the slot's reminder and the action it guarded replaced the document at once, so the user was not told at the moment the file was left as written.

**Done when**

- [x] Save chosen at the question before Reload, the document differing → a message naming the file still on screen once the file is reloaded, with no Show
- [x] The same before a tab's close → the same
- [x] Save or Save As from the menu, the document staying on screen → one reminder in the slot, as before
- [x] Discard chosen at the question → no reminder

**Not asked** — any change to the question's answer or its order.

Answered by Erez's choice of 2026-12-09, the decision above. New and Open reach the same `confirmDiscard` and `saveBeforeDiscard` as Reload and a tab's close, and are not driven apart.

### Design reading: a reminder's "Saved" became the pause's words a second later

**Found** — a Save within a second of an edit left the autosave's timer to fire, and the pause rewrote the reminder's words to the pause's, so "Saved, but" was barely seen.

**Done when**

- [x] Save on a differing document, then a pause → the message still begins "Saved, but"

**Not asked** — holding the autosave's timer at a save.

## Review · 2026-12-09 · stage 4, the reminder at Save · second reading

Both readers read the answers once more and found them to hold, and the
reader found two more faults of the first item's kind, the third and fourth
with the first answer's own; the design reader found two rare shapes. At the
third of one kind Claude stopped and reported the common cause to Erez, who
chose the fix: the decision that a reminder re-opens the paragraph. That fix
has not been read.

### A reminder about a closed paragraph kept quoting deleted words

**Found** — the reader: the special case that held such a reminder up returned before its quote was brought up to date.

**Done when**

- [x] Closed paragraph, Save, its words edited while it still differs, a pause → the reminder quotes its current words and still begins "Saved, but"
- [x] Closed paragraph put right, a pause → the reminder is taken away

**Not asked** — any change to a closed paragraph with no save since.

### Show on a reminder about a closed paragraph, and a tab returned to

**Found** — the reader: under the reminder the paragraph stayed closed, so after Show a fix that did not take was walked past, and a tab left and returned did not bring the reminder back.

**Done when**

- [x] Closed paragraph, Save, Show, the paragraph still differing at the next pause → a message about it is up again
- [x] Closed paragraph, Save, tab left and returned, still differing → the message is back
- [x] Never-closed paragraph, Save, Show, still differing → the message back at the next pause, as before

**Not asked** — a change to the pause's handling of a closed paragraph with no save since.

### Design reading: two rare shapes

**Found** — a prompt save whose swap does not happen leaves two messages about one paragraph; a closed paragraph does not come back on a tab's return.

**Done when**

- [x] This file's decisions → say each is accepted, and why

**Not asked** — any change for either.

## What was done

2026-12-09, stage 4's third stage: measured and described. **Done and
tested** for the measurement and the whole run; the hand check is written
and **not yet run**, which is Erez's.

- **The cost.** `tests/browser/write-check-cost.spec.mjs` gains a second
  test, which times what the warning adds to a pause: the parse and walk of
  bytes already written (`modelWriteFirstDifference`), the write made once
  outside the clock, as the autosave makes it. On
  `tests/fixtures/corpus/claude.md` (108,490 bytes, wrap width 80), one
  paragraph typed into, 15 timed runs after 3 untimed, one engine at a time:
  median 27.6 ms in Chromium, 38.0 ms in Firefox, 29.0 ms in WebKit (slowest
  32.8, 39.0, 32.0). Measured 2026-12-09 on Erez's Mac under Playwright's
  engines, not Safari as shipped. In the same run stage 1's own measurement,
  write, parse and compare together, came to medians of 28.3, 37.0 and
  29.0 ms, about twice what it measured on 2026-12-07 (14.9, 18.0, 16.0): the
  rise is in the work it shares with the warning, the parse and the record
  walk, not in this stage, and whether it is the machine or the code's
  changes since is not found here.
  The write itself is small beside the rest. It is paid once per pause, a
  second after the last keystroke, never on one.
- **The whole Playwright run** with the warning on, as it always is now,
  passed in Chromium, Firefox and WebKit with nothing failed; the one test
  marked as Firefox's expected failure (tasks/firefox-composition-undo.md)
  failed as expected. No message on screen got in a spec's way.
- **The hand check.** `tests/fixtures/hand-check.md` gains section 10, the
  save warning on a document in daily use: a few minutes of ordinary editing
  with no message, the `*Note.*` join raising one (the italic made with
  Ctrl/Cmd+I, since a typed `*` is text; the spec drives that path with keys,
  in three engines), undo taking it away, Save
  saying "Saved, but", a closed message coming back at Save, a screen reader
  hearing it, and a `diff` at the end. It is the one place a false alarm on a
  real document can be seen.
- **The documents.** `docs/architecture/documents.md` gains "The save
  warning", what the user sees at a pause and at Save and where each part
  lives; `docs/architecture/model.md` says what `modelWriteFirstDifference`
  walks and how it differs from the verify.
- **A correction.** Stage 2's decision on a save at the unsaved-work question
  named New among the actions that ask; in the app New makes a tab and asks
  nothing (documents.md, "The unsaved-work guard"), so the decision now names
  Open, Reload and closing a tab. Its CHANGELOG entry is left as written and
  this stage's says so.

No source in `front/` changes, so there is no design reader; `npm test` was
not run, since no suite reads what changed.

Stage 4's boxes still open: "Another tab opened and the first returned to → …
not reported again", Erez's to strike or keep, as stage 1 recorded; and the
hand check, which closes when section 10 has been run.

- [ ] tests/fixtures/hand-check.md section 10 run in a browser on a document in daily use → every italic line held, with the browser named in the record

Reviewed by: a read-only reader subagent that had not seen the work, carrying out docs/reviewer.md against the staged diff and this file, which ran the cost spec; it read twice, and its findings are in the Review below, with what answers each. No design reader: the commit changes no source in `front/` or `server/`.

## Review · 2026-12-09 · stage 4, measured and described

### The hand check had the tester type the asterisks

**Found** — section 10 asked for `See *Note.*` typed; a typed `*` is text, escaped on save, so the join read back as the tree and no message came, and every step after it failed with it.

**Done when**

- [x] Section 10's join step followed as written → the paragraph holds an italic `Note.` before the join, and after the Backspace and a pause one "will not reopen" message appears; driven with keys in `save-warning.spec.mjs` in three engines
- [x] Every later step that names "the message" → follows from a state the earlier steps produce
- [x] The opening step and the final `diff` step → unchanged in what they ask and expect

**Not asked** — any input rule that turns typed asterisks into emphasis.

### The section named the expected console lines only at the join

**Found** — with the verify on, every edit made while the paragraph is joined prints `[model] write diverged` lines, which "Before you start" calls a failure; and two steps undid one step too few or saved before the pause had passed.

**Done when**

- [x] Each step of section 10 → says what the console shows: the section turns the verify off at its start, says the console stays empty throughout, and turns it on again at its end
- [x] The screen-reader step followed as written → the join is undone, by undoing until the paragraphs are apart, before the step says the message goes
- [x] The final Save → made after the message has gone, as the step now says

**Not asked** — any change to how or when the verify logs.

A second reading found the step's "press End" does not move the caret on a Mac, where Enter then replaced the selected `Note.`, and that the spec pressed Cmd+→ there instead; both now press →, which collapses the selection at its end on every platform, and the spec drives the key the protocol names. That answer has not been read, as the stop rule has it.

The reader's note that the rise in stage 1's cost could as well be in `modelWriteRecords`, which both share, as in the parse is taken: the record now says "in the work the two share".

## What was done

2026-12-09, the hand check trimmed. Section 10 of
`tests/fixtures/hand-check.md` loses its screen-reader step, and its opening
says what section 5 checks and that the rest goes to the accessibility
phase, a section this commit adds to docs/ROADMAP.md, after 1.0 (the two
decisions above). The section's other steps are unchanged; its last step's undo now
takes back both the word typed in another paragraph and the join, where the
dropped step had undone them and redone the join, so the document ends as it
did and the `diff` expectation is unchanged. No code changes and no suite was
run.

Reviewed by: a read-only reader subagent that had not seen the work, carrying out docs/reviewer.md against the staged diff and this file; it read twice, and its findings are in the Review below, with what answers each.

## Review · 2026-12-09 · the hand check trimmed

### Section 5 does not hear a toast with a button in it

**Found** — the decision and section 10's opening said the warning is the toast section 5 checks, but the warning's Show button sits inside the atomic live region, and no toast section 5 raises has one.

**Done when**

- [x] The decision's statement of what is new in the warning → names the Show button inside the atomic live region, as well as the in-place update
- [x] The warning's announcement with Show inside the region → recorded as left unchecked, owned by the accessibility section of docs/ROADMAP.md
- [x] Section 10's opening sentence about section 5 → says no more than section 5 checks
- [x] Section 5's existing three steps → unchanged

**Not asked** — moving the actions row out of the live region, or any other change to notify.js.

### The record's account of the last step's undo

**Found** — the record said the last step's undo took back the word and the join "as before the step was dropped", when before it the last step took back the join alone.

**Done when**

- [x] The record's sentence about the last step → says its undo now takes back both, and that the end state and the `diff` expectation are unchanged
- [x] The rest of the record → as it was

**Not asked** — any change to section 10's steps.

A second reading found the answers to hold, and the draft's task 7.1 placed as the last step of 1.0 with nothing saying whether that was meant. Erez answered that it is after 1.0, so the task file is gone and the phase is a section of docs/ROADMAP.md, with the decision above. That answer has not been read, as the stop rule has it.

## What was done

2026-12-09, the box kept open for Erez decided by him: a paragraph is
reported again when its tab is returned to, which is what was built and what
the spec already checks, so the box is rewritten to say so and ticked, with
the decision above. A message the user closed stays closed, as the plan's "A
message and its document" and the decision "Two rare shapes of the warning
are accepted as they are" have it. No code changes.

Reviewed by: a read-only reader subagent that had not seen the work, carrying out docs/reviewer.md against the staged diff and this file; its finding is in the Review below, with what answers it, and the answer has not been read again.

## Review · 2026-12-09 · the tab-return box decided

### The record dated the closed-stays-closed rule wrongly

**Found** — the record said the rule was decided on 2026-12-08, and the task file has no entry of that date for it.

**Done when**

- [x] The new record's pointer to the closed-stays-closed rule → names the plan's paragraph and the decision by their titles
- [x] The other dates in the new record, the box and the decision → unchanged

**Not asked** — any rewording of the earlier sections or decisions.
