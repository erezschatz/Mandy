# Tests and the browser checks

How the automated suites and the browser checks work, suite by suite, and why
each exists. Moved out of CLAUDE.md on 2026-12-07 (tasks/claude-md-split.md);
CLAUDE.md keeps the rules every change needs and points here. Read this before
adding a check, a suite or a check page, or when a change's verification is in
question.

## Tests

[tests/](../../tests/) has no framework. Each suite loads the real `front/` sources
into a scope with a hand-rolled DOM stub ([tests/dom.mjs](../../tests/dom.mjs)) and
drives them, so a suite breaks when the source it names changes. Run one suite
by importing it directly; `tests/run.mjs` runs them all.

One suite is the exception to both halves of that: `model` needs no stub and
does need a dependency. See its entry below.

**No suite reads a living project file as test data, and no metafile quotes a
number a suite computes.** Both rules were broken by the same arrangement and
were fixed together on 2026-09-16 (D8's sibling problem, written up in the
`model` entry below). Test data belongs in [tests/fixtures/](../../tests/fixtures/),
where it can be edited to cover a construct — a living document cannot be, since
nobody is going to put a quote inside a list in `README.md` for a test, so
coverage ends up hostage to what the prose happens to need to say. And a count
belongs in the check label that computes it and nowhere else: while `CLAUDE.md`
and `docs/REWRITE.md` both described the suite *and* were read by it, editing
either moved the numbers quoted in both, and refreshing those moved them again.
A figure written in prose is one that will be wrong later; the labels are the
report.

They cover the invariants that fail *silently* rather than loudly:

- **toolbar** — every item a variant renders has a handler in a script that
  variant's bundle ships. Both bundle lists are parsed out of `index.html` and
  `html-export.js`, so the test cannot drift from the real ones. Also drives the
  menus the way a browser would — toolbar listener first, then the document's,
  as the event bubbles — plus arrow-key navigation, hover-to-switch, and
  `visibleItems` directly, since the real spec strands no separator today.
- **format-bar** — formatting never replaces `#editor`. Regression cover for a
  bug that detached the editable root and left the app looking unstyled and
  dead until reload. `applyFormat` is a router now: every format reaches its
  model command (stubbed here, since what the command does to a document is the
  `model` and `model-input` suites' business), a heading inside a list item is
  refused before the model is asked, and a bundle without the input layer does
  nothing rather than editing the DOM. Also where the bar sits, the caret bar,
  and the active states read off the whole selection.
- **self-reproduce** — an exported document re-exports without touching the
  network, and hands its successor byte-identical CSS and JS.
- **static-export** / **file-path** — the document-only export's contents, and
  everything the app remembers about the file it has open: the path, the last
  browsed directory, the edited marker, and the mtime baseline that Reload and
  the disk-changed marker measure against. It drives a fake disk, so a reload,
  an outside edit and a save over one all have a real file to disagree with.
  It also drives the unsaved-work guard, where the property under test is not
  that a dialog appears but that every answer except Discard leaves the document
  where it was — including a Save the user backed out of halfway.
- **export-variant** — `app.js` booted as an exported document rather than as
  the app, which nothing did until 2026-09-22: `data-exported` appeared in one
  other place in `tests/`, and that one loads `toolbar.js` alone. So the bundle
  here is the export's — no `file-api.js`, no `tabs.js` — and what it covers is
  the code that exists only for that configuration. The keydown gates, both
  ways: Ctrl+S downloads a blob and Ctrl+O opens the file picker where the app
  would save and browse, Ctrl+Shift+P is bound to nothing because PDF is
  app-only, and Ctrl+K is the control that works in both. New, which here falls
  through `typeof confirmDiscard === "function"` to app.js's own plain question
  and resets in place. And the startup branch that keeps the *embedded*
  document and ignores this browser's autosave — getting that backwards shows
  the reader a document of their own in place of the one they were sent. It
  fires `window` `load` rather than skipping it, since all of that startup is
  inside the listener. It cannot be a flag on `file-path`'s `boot()`: that
  harness's tail returns `currentFilePath` and `fileDescriptor()`, so a bundle
  without `file-api.js` throws before a check runs. The two suites meet at one
  place instead — `file-path` checks that Ctrl+S in the app does *not* also
  download, which is the same gate from the other side.
- **latex** — that `stampLatexSource` copies each equation's TeX onto its
  container and makes it uneditable, never overwrites a stamp and never stamps
  MathJax's own nested copy; the render cache that puts a typeset equation back
  without a frame of TeX; the PDF and Word exports' pictures of equations; and
  the `mathjax` and `modelFiller` Turndown rules.
- **links** — Ctrl/Cmd+click and its scheme allowlist, the anchor slugs a table
  of contents needs (and why `slugifyTitle` is not one), the hint as a CSS
  variable rather than a `title` Turndown would serialise, the address the link
  dialog's answer becomes, and that a pasted reference link is written inline
  (D18).
- **outline** — the depth algorithm, the inline allowlist, and the shape of the
  list Insert TOC writes. The depths are a pure function over heading levels, so
  the pathological document is a table rather than a fixture; the list shape is
  there because a sublist placed beside its parent `<li>` instead of inside it
  serialises to a flat list, into the user's file, looking fine on screen.
- **notify** — that no `front/` file has slipped back to `alert()` or
  `confirm()`, that every bundle holding a module which calls `notify`/`ask`
  also ships `notify.js` ahead of it, and that dismissing a dialog does not
  resolve to the same thing as agreeing with it. The source scan is the half
  that matters: an `alert()` looks fine from inside the app right up until the
  user has silenced dialogs and their save failure disappears. **Since stage 4's
  slice 5 it also scans for `execCommand`**, and allows exactly one call — the
  Edit menu's Copy in `model-input.js`, which edits nothing. Any other call
  would be the engine editing behind the model's back.
- **undo** — the coalescing rules, the redo branch, that history does not
  survive `undoReset()`, that `undoPark()`/`undoAdopt()` carry it across a tab
  switch whole rather than merging two tabs' stacks, and the two seams where a
  state is captured as a model fork and applied as one, caret and all. The stack
  checks run on a model stand-in that mirrors the editor; the seam checks on a
  block-shaped one. It also counts `editor.innerHTML` assignments, because the
  way this regresses is not a broken stack but a new assignment the stack never
  hears about: **zero in each of the eight files it names** (`app.js`,
  `file-api.js`, `tabs.js`, `undo.js`, `format-bar.js`, `model-input.js`,
  `outline.js`, `renderers.js`). `model.js`'s render, which draws the
  document into the root it is handed, is the one place allowed to.
- **save-fidelity** — the conventions a document is written back in. The
  Turndown options `app.js` asks for, for what Turndown still converts (a paste
  and the table of contents), and then `markdown-style.js` directly: the
  sniffers, the line wrapper the model calls on an over-long composed line, and
  the table formatter. It also covers the invisible-whitespace rules: that
  U+00A0 is normalised in both spellings, and the ghost-element predicate,
  including the `<br>` asymmetry that decides whether a block is a blank line or
  an inline is a real one. Only the predicate — the traversal around it needs an
  HTML parser the stub does not have, which is why the decision lives in one
  pure function.
- **legacy-storage** — `front/legacy-storage.js`, the one-time conversion of the
  old HTML autosave. Its control flow on a stub store — which keys, the
  read-back, a failed write held in memory, decision 2's comparison, the version
  key, a second run doing nothing — and, since stage 4's slice 5, the old core's
  save path it holds: the restore layer, the whole-document re-wrap (every guard
  that once wrote into the user's file) and the reference-definition scan and
  rule. The real conversion of real stored HTML is
  `tests/browser/storage-conversion.spec.mjs`'s.
- **model** — `front/model.js`, TODO 3.1's stage 1 and stage 2. It is the suite
  with **no HTML parser** in it, which is the constraint that actually matters
  and is what "no DOM" always meant: the model is string and token work, so it
  borrows dom.mjs's file helpers — and, since stage 2's slice 2, `makeEl` and
  `makeText`, because the selection walks are pure functions over a node tree
  and a tree built by hand answers `nodeType`, `textContent`, `childNodes` and
  `hasAttribute` the way a real one does. What it still cannot do is turn a
  string into a tree, which is why everything that renders markup is measured
  in a real browser instead: the render verify, switched on under every
  `tests/browser/` spec, and those specs themselves. (An untracked scratch
  harness did that during stage 2 and was deleted when the stage closed.) It
  loads `markdown-style.js` ahead of `model.js`, and that order is load-bearing
  rather than tidy: since slice 3's
  step 5 the model calls `wrapMarkdownLine` and `hasMathSpan` rather than
  carrying a second copy of either. Its oracle is `ORACLE_FILES`, and every file in
  it is a **fixture** — `tests/fixtures/corpus/`, five frozen copies taken on
  2026-09-16 of documents this project maintains by hand, plus
  [tests/fixtures/torture.md](../../tests/fixtures/torture.md).

  **It drove the living files until then, and that was the wrong shape.** Real
  prose is what makes the oracle worth having — a human wrote it to be read, so
  it carries the conventions prose carries rather than the ones a parser test
  would think to invent — but a *living* file cannot be written for the test.
  Nobody is going to put a quote inside a list in `README.md` to cover a
  construct, so coverage was hostage to what the documents happened to need to
  say. And these documents describe the suite, so every count quoted in one
  moved the moment the other was edited: a documentation change became a failing
  test about list items, and refreshing the figures moved them again. Copies fix
  both at once — they can be edited to cover a construct, and editing the
  originals cannot move a number here. **Anything in `corpus/` is oracle**;
  there is no README in there and nothing that is not in the list, so a new file
  is a deliberate addition. Refreshing one is deliberate too: copy the living
  file over it and expect the counts in the labels to move.

  `torture.md` is a different answer to a different half. The five are a
  **biased** sample and the bias runs one way: all written in one voice, so
  uniformly well-formed, and between them holding no blockquote, no hard break,
  no strikethrough and no reference definition at all. It found two things on
  its first run that no repo file could: a tab-marked item derived a
  continuation indent the file does not use, **fixed the same day**, and a list
  item inside a blockquote gets no marker, which stays pinned as a check — the
  thing slice 3 records the quote chain to fix. It is also the only suite with
  a dependency — a real markdown-it, since the point is to parse real markdown
  with no browser anywhere. Since 2026-09-14 it configures that instance
  with `configureMarkdownParser`, the same call `app.js` makes, so the suite and
  the app parse with one configuration rather than the suite seeing a bare
  parser with no `math` token and no `data-ref-label` stamp in it. What it asserts is D1: every file in the oracle comes back byte-identical,
  and editing one paragraph rewrites exactly that paragraph. Since slice 1b it
  also asserts the same invariant one level down — a container's children tile
  its own bytes, at every depth, on those same files — plus the spans the tiler
  hands back at each level, pinned by exact file line numbers. Four of its
  checks exist only to stop those two passing by doing nothing: a parse that
  found no blocks hands the file back untouched, which is byte-identical and
  worthless, and a model with no children anywhere tiles vacuously, which is
  exactly the state slice 1 left it in. It also carries **the metric**, because
  the number slice 1b exists to move should not be something a human measured
  once and quoted: the worst edit in each of those files as a share of it, the
  guard that `corpus/todo.md`'s largest top-level block is still a third of the
  file so the share moved for the right reason, and every block in the oracle
  edited alone to prove it rewrites exactly itself. **The counts live in the
  check labels and nowhere else**, so a run reads as a report and no prose
  anywhere has to be kept in step with them. Since slice 2's step 1 it also drives the
  inline tree, where the invariant is the same shape one level down again:
  across every inline-bearing block in the oracle, all of the nodes are the
  parser's own tokens, each in the tree exactly once and in order, and every
  token left out is one of the empty text tokens the fold drops on purpose.
  Step 2 adds the offset space over that tree, where the property is a fixpoint:
  every leaf in those files, at both edges and the middle, maps to an
  offset that maps back to the same place — plus the one check the model cannot
  mark its own homework on, that in a block holding no markup at all the
  text it renders is the content markdown-it recorded. Slice 3's step 3 is the
  same shape once more and the sharpest of the three: throw away every
  inline-bearing leaf's `source` and emit it from its tree alone, and every one
  comes back byte-identical. Its hand-written cases are one per affix rule, and
  each rule was broken on purpose first to confirm the check fails — two of them
  were caught only by the oracle sweep on the first pass, which is how a case
  reaching for the wrong leaf was found. Step 4 adds the reference-definition
  search, checked against the parser's own answer for the whole file rather than
  against itself: on the six oracle files, where all five definitions are in
  `torture.md`, and on ten hand-written cases either side of the line — in a
  list item, in a quote, two quotes deep, two in one block, wrapped, and the
  four places a definition-shaped line is not one.

  Stage 2's slice 4 adds the structural edits, and its sharpest check is the
  one that is **D1 one step further out**: stage 1 only ever proved that an
  edited block rewrites itself, so every inline-bearing block in the oracle is
  now **split in half** and the file that comes back has to be the file that
  went in everywhere outside that block. Its instrument had to be fixed before
  it meant anything — `indexOf` finds the wrong copy of a paragraph whose bytes
  occur twice, and both `claude.md` and `corpus/todo.md` have one — so the
  block's position is measured with the sentinel sweep instead of searched for.
  Every nested item is also outdented, where what is asserted is not the bytes
  (an outdent is meant to change those) but that what it wrote re-parses to
  itself. The hand-written cases beside them are one per decision in the slice.
- **model-input** — `front/model-input.js`: the input layer's **routing**, and
  the one suite here whose stubs are the model rather than the DOM. That is
  deliberate and is the opposite of the usual arrangement: `beforeinput` is
  unreachable from `tests/dom.mjs`, which has no editing engine, so a stub could
  only deliver what it was told and would agree with any handler at all — but
  which `inputType` goes where, what is cancelled, and what happens during a
  composition are pure functions of the event, which a hand-built one answers
  honestly. `modelInlineSplice` and the render are covered against the real
  thing in `model`, so stubbing them is what lets this assert routing rather
  than re-assert those. What it pins: that **every** inputType is cancelled
  whether handled or not, that a cross-block deletion merges and a cross-block
  *replacement* is refused, that a source-bearing block is routed to the source
  space and not the inline one, that the empty-item rules are asked before the
  generic edit, and that Tab is taken from the browser inside a list and left to
  it in a paragraph. The half neither suite can reach — does an engine actually
  send these, is it actually cancelable, what does a real IME do — is the
  Playwright specs and, for what only a person can do, `front/input-check.html`.
- **write-fuzz** — the write check
  ([tasks/write-read-back-check.md](../../tasks/write-read-back-check.md),
  stage 3) asked of edits nobody wrote a case for. Seeded random edits —
  typing, deleting, Enter, Backspace at a block's start, a format, a drag — go
  in as the events a person's edit raises, `keydown` and `selectionchange`
  included, handled by the real `model-input.js` over the real model, and
  after each one `modelVerifyWrite` reads back what a save writes. It raises
  no `mousedown`, clipboard, `paste`, composition, `dragenter` or `dragover`
  event, so those listeners are not reached. It runs on `makeDocument()`, the second
  stand-in in [tests/dom.mjs](../../tests/dom.mjs): a node tree, a parser for
  the HTML markdown-it writes, a `Range`, a `Selection` and
  `caretPositionFromPoint`, which `makeEl` has none of — the reason the
  `model-input` suite above stubs the model instead. It builds the target
  range an engine would hand over rather than asking an engine for one, so
  what an engine actually sends stays the Playwright specs' question. A
  failure is the seed, the fixture and the shortest run of edits that still
  fails. A divergence owned by a task file is on the suite's known list,
  matched by its shape and the edit just made, and checked against its task
  file's reproduction; the run goes on from the file as written, and an entry
  neither the run nor its reproduction reaches fails the suite. Its fixtures
  are frozen: it reads `fuzz-hand-check.md`, a copy of the hand-check protocol
  as it stood on 2026-12-08, not the protocol itself, since every edit to a
  document the run reads moves where its edits land, and a reworded hand
  check turned up faults that had nothing to do with it. The copy is never
  brought up to date.
- **tabs** — the per-tab state boundaries and the swap between documents: that
  park and adopt are lossless and adopting nothing is a blank document rather
  than a half-cleared one; the migration off the flat keys and both ways a
  write can fail; the switch lock; the ordering inside `switchToTab`; the
  hydration of a tab this session has never shown; `beforeunload` seeing a
  background tab's edits; and the bar — the dot's precedence, close asking by
  switching first, and the keyboard. It loads `undo.js` for real rather than
  stubbing it, because what is under test is an ordering and a stub would
  agree with any order at all. The seam between `file-api.js` and `undo.js` is
  where stage 4's real bug lived, invisible to either suite alone.

**Opening a document, editing it and saving it is tested** — by
`tests/browser/open-edit-save.spec.mjs`, in a real browser through the file
API, and by the `model` suite with no browser at all, because the model goes
markdown to markdown. Until stage 4 neither was possible for the running
editor: the save was markdown → HTML → an editing engine → HTML → markdown, and
[tests/dom.mjs](../../tests/dom.mjs) has no HTML parser. The hard-break loss fixed on
2026-09-13 lived in exactly that seam — Turndown wrote the break and the
re-wrapper ate it, each passing its own checks.

**So when a change's real verification is something no suite reaches — an
operating system's input method, Safari as shipped, how a file looks in the
application it is for, a clipboard shared with an application outside the
browser — say so, and give the recipe**: what to open, what to do, what to look
at afterwards. A document in daily use is Erez's to name and a spec's to run,
on a scratch copy; a fixture does not stand in for it. Try it in Playwright
first: "a real clipboard" stood on this list until 2026-12-28, and a real drag
was held to be beyond its mouse, and both work in its Chromium and Firefox
([tasks/6.10-hand-checks-under-machine.md](../../tasks/6.10-hand-checks-under-machine.md)).
Never report such a change as verified because `npm test` passed. This is the
rule the check pages below exist under, and the same honesty `npm test` gets
for what it *does* cover.

[tests/fixtures/break-test.md](../../tests/fixtures/break-test.md) is the document for
that recipe on the save path, and `open-edit-save.spec.mjs`'s, kept because the alternative was measured: it was
generated outside the repo for TODO 2.2's verification, deleted as scratch the
same day, and by the time it was wanted again it survived only in one browser's
`localStorage`. Its filler is load-bearing rather than padding — `sniffWrapWidth`
gives up entirely on a file with fewer than three wrapped paragraphs or ten prose
lines, so a short fixture would pass every check by never wrapping at all — and
its five labelled paragraphs are one case each: **ALPHA** a two-space break on a
line long enough to be re-wrapped, **BRAVO** a short-line control, **CHARLIE**
the backslash spelling, **DELTA** no break but long enough that it must re-wrap,
**ECHO** untouched and byte-identical.

**Never save over it.** The run is Save As to a scratch name, diff that against
the fixture, delete the scratch — the fixture is the pristine copy the diff is
taken against, so a save over it destroys the only thing that makes the next run
mean anything. It is also the document TODO 2.3 was found with, and CHARLIE is
the paragraph that finds it.

## The browser checks

**`npm test` cannot see an editing engine**, so everything about what a real
browser does is measured in one, in two ways.

**The Playwright harness, [tests/browser/](../../tests/browser/)**, is the machine
half: `npm run test:browser` from the root, under Playwright's Chromium,
Firefox and WebKit. Its specs drive the running app with Playwright's keyboard
and mouse, which are trusted, so the engine raises real `beforeinput`s (TODO
6.8 has the measurement). They stand in for the hand protocols of stages 2 and
3 — `tests/fixtures/format-check.md`'s sections through `format-marks`,
`inline-code-links`, `block-kinds`, `lists`, `blockquote`, `image`,
`table-cells`, `table-structure`, `insert-clear`, `keys-clipboard` and
`equation-typing` — and they cover what stage 4 reintegrated:
`open-edit-save.spec.mjs` opens `tests/fixtures/break-test.md` through the file
API, types into it and saves it to a scratch file, `exports.spec.mjs` makes each
export and checks none carries the renderer's view markup, `word-export.spec.mjs`
unzips the Word file made from `tests/fixtures/word-export.md` and reads its
XML, with each shape the converter does not yet meet declared `test.fail`
under the stage of [tasks/word-export-structure.md](../../tasks/word-export-structure.md)
that fixes it and a control that the reader finds what it already writes,
`tabs-model.spec.mjs`
parks and adopts models, and `storage-conversion.spec.mjs` seeds old HTML
autosaves captured from both cores and checks what they convert to.
`real-clipboard.spec.mjs` copies and pastes with trusted keys through the
engine's own clipboard, into another page and back; `copy-gap` reads the copy
handler's two halves off a built event instead.
`code-block-paste.spec.mjs` pastes and drags into code blocks, and
`empty-item-paste.spec.mjs` into empty list items.
`pasted-spaces.spec.mjs` pastes text whose spaces are each in a tag of their own.
`typing-over-blocks.spec.mjs` replaces a selection that spans blocks, by letters, a
composition, a paste and Shift+Enter, and types over a triple-clicked paragraph.
`selection-out-of-code-or-table.spec.mjs` does it with one end in a code block or a
table, and with each engine's own Select all.
`space-at-a-mark-edge.spec.mjs` types a space and then a word at the end of a strike
and of a link.
`drag-move.spec.mjs` moves a selection by drag and drop with the mouse, so
`dragstart`, `dragover` and `drop` are the engine's. Until 2026-12-28 it built
those events itself, from a try where the mouse moved nothing; why that try
differed is not known.
Two things a spec does through `model-page.mjs`, or it fails on a Mac: it goes to
a line's ends with `LINE_START` and `LINE_END`, since `Home` and `End` do not go
there on macOS, and it presses the button over selected text with `pressToDrag`,
which holds it still a moment, as Chromium and WebKit want there before a drag.
`raw-spellings.spec.mjs`, `repeated-toast.spec.mjs` and
`exports-opened.spec.mjs` make checks that were a person's: an entity and an
escaped bracket through Paste markdown and a save (WebKit is granted the
clipboard read, which Safari asks a person for), the look of a repeated
error's count in both themes, and the exports downloaded and opened from disk.
`daily-document.spec.mjs` edits scratch copies of the documents named in
`MANDY_DAILY_DOCS`, and `torture.md` when none is, which tests the spec and not
a real document.
`write-check-cost.spec.mjs` measures nothing for correctness: it times
`modelVerifyWrite` on the longest fixture in each engine and prints the figures,
which [tasks/write-read-back-check.md](../../tasks/write-read-back-check.md)
records.
`write-check.spec.mjs` shows the write check runs after a load, a letter, an
in-block delete, Enter, an undo and (in Chromium, through its DevTools
protocol) a composition's end, and that with the verify off nothing is
written back or parsed.
`model-page.mjs` fails a test on any render divergence or console error, and on
any write divergence not on its `KNOWN_WRITE_DIVERGENCES` list, each entry of
which names the task file that owns it; `equation-typing`, `storage-conversion`
and `open-edit-save` use the same `modelProblem` rule through their own
listeners.

It is not part of `npm test` and will not be: it wants a browser engine and a
`node_modules`, the one dependency of that kind this project has agreed to
(TODO 6.8). First time only, `cd tests/browser && npm install && npm run
engines`. The run starts `deno task start` itself when nothing is on the port
and uses the dev server when there is. Each test is a fresh profile, so a run
never reads or writes the autosave of any browser you use.

Two things it measures less than a hand run, stated so a green run is not read
as more than it is. Playwright's WebKit is WebKit and not Safari — the editing
code is WebCore's in both, so engine claims carry, but it tracks trunk and
usually runs ahead of the shipping Safari, so a measurement with a Safari
version on it still wants real Safari by hand. Its Firefox is likewise a pinned
build rather than the one installed.

**The check pages are the hand half**, for what an engine-driven run does not
reach, or has not been tried at. **It is the only thing in the repo that can
tell measurement from folklore** — every engine-specific claim in `front/` and
in the metafiles came from a check page, a spec, or is a guess — and the pages
that watched the old core proved it: their first run killed two long-standing
beliefs about execCommand. Those three (`browser-check`, `list-indent-check`,
`list-empty-item-check`) retired with the old core in stage 4's slice 6, and
with them the server's `/tests/:name` route and its `/report` sink. Every page
left is opened as a file or from `front/`, and reports on the page.

[tests/fixtures/hand-check.md](../../tests/fixtures/hand-check.md) is the
same hand half as a document, in the form `undo-check.md` set: the protocol
and the text it runs on in one file, opened in the app itself. It collects
what is still a person's, with what the machine does already beside each check, and each section names the task file whose open box it closes.
Its screen-reader and dictation sections moved on 2026-12-14 to the
accessibility phase in [docs/ROADMAP.md](../ROADMAP.md), and are stubs.

[tests/fixtures/safari-check.md](../../tests/fixtures/safari-check.md) is its
twin for Safari as shipped, which is not run by hand until stage 5 of the
rewrite ([docs/REWRITE.md](../REWRITE.md)). A change whose real verification
only the shipping Safari can give — its own input methods, its own keyboard
handling — adds a section there, naming its task file, instead of asking for
the run when it lands; stage 5's pass runs the whole file.

[front/input-check.html](../../front/input-check.html) is TODO 3.1's, and it is
the one the rewrite's riskiest stage is measured by: does an engine send a
`beforeinput` for each thing a keystroke means, is it cancelable, what does
`getTargetRanges()` say, and what does a real IME do. Most of what it asks is
now asked by the Playwright specs above, in the app, in three engines; its
keyboard step is driven on the page itself by `final-pass.spec.mjs`. **What is
left for a person** is what no engine-driven run reaches: a real IME (the
press-and-hold accent), the engine's own undo gesture and menu, a formatted
paste from another application, a drop from another window — and whether Cmd+B
opens Firefox's bookmarks sidebar. Moving a selection by drag is a machine's
now (6.10); the two refused drags have not been tried there. Run by hand in
Chrome and Firefox on 2026-11-14 for stage 4's slice 6, clean in both. It
reports every event the engine sent and, after each one, whether any block's
DOM text has come adrift from its model's. Slice 4 added eight steps to its
protocol — the split, the merge across a block boundary, Tab and Shift+Tab, the
empty-item rules, a fence edited as source, the table refusing the caret
(typing in a cell since stage 3's slice 4), and the guard paragraph that stops
a trailing table trapping it, and slice 5 added seven more for paste and drop.
**It reports a drag that never begins**, added 2026-09-21: pressing inside a
selection is the gesture that should start one, so the page logs that and then
whether a `dragstart` followed — a drag that does not happen logs nothing
otherwise, and a page that says nothing reads as having no opinion. The same
lesson the divergence banner learnt. **Driven in Gecko on 2026-09-21, and it
earned its keep twice over.** Two real bugs, both of which the whole suite
passed over because the emitted markdown was right in each: a hard break the
renderer dropped, and a bullet's trailing space the DOM builder's `trim()` ate.
One per-engine fact — Blink keeps the caret out of the uneditable table and
Gecko and WebKit both let it in. One instruction that was wrong rather than the
code, about dragging over part of an equation. And three faults in the page:
its document was set in the page's own monospace, so a fenced code block was
indistinguishable from a paragraph; the divergence banner sat below the fold;
and a divergence that fixed itself left no trace at all, so one was hit and
then lost. The banner is first and sticky now, it keeps a count that survives a
recovery, and every divergence goes into the log as well. **All three engines
pass the whole protocol** — the same gate stage 0 set, and the same answer —
including the merge, which no machine can drive in any of them: a constructed
`InputEvent` carries no target ranges, so a synthetic Backspace at a block's
start is a zero-width deletion where a real keystroke hands over a range
spanning two blocks. It lives in `front/` so the static handler already serves
it same-origin with `/model.js`, and it installs the input layer on its own
document, so running it does not touch the app's state on the same origin. It
is in none of the three registries: it is a page, not a module.

[tests/paste-check.html](../../tests/paste-check.html) is run by hand: it
measures what a browser puts in a paste event for the paste-as-plain-text
binding. Whether Playwright's keyboard reaches that binding has not been tried.
**It answered the question in all three engines, and the answer was no every
time** — Chrome 152 and Firefox 154 on 2026-08-30, Safari 26.6.2 on 2026-09-18:
each offers `text/plain` alone on its own plain-text binding, so the plain
branch already fires and there was never anything to build. That is the
opposite of what the item behind it predicted for all three, which is the whole
argument for the check pages, and it is what closed that item with no code —
see CHANGELOG.md, since the item has left docs/TODO.md and its number is free
for something else. All three deliver the `keydown` to the page as well, so the
flag-from-keydown shape stays available if a browser ever changes its mind.

**So the page is now a regression check rather than an open question, and that
is why it stays**: the answer is per browser and per version, and the way it
comes back is a browser release rather than a change here.

Safari was the last of the three and cost a bug first: until 2026-09-18 the page
could not have measured it. Its binding is Cmd+Shift+Option+V, the keydown
matcher tested `e.key === "v"`, and on macOS Option composes characters — Option
and V make `√` — so the match never fired. **It did not fail loudly**: the
keydown was dropped and the paste was attributed to whichever keystroke came
before it, reading as `Ctrl/Cmd+V` if the tester was quick and `menu or unknown`
if they were not. It now matches `e.code`, names the binding from the modifiers
actually pressed, logs every keydown it sees, and consumes a keystroke once a
paste has used it. A check page that drops evidence quietly is worse than none,
since the whole point is to report what the browser did rather than what we
expected. It needs no server and no app — open the file itself.

[spike/block-model.html](../../spike/block-model.html) is the same family and the
only page outside `tests/` and `front/`: stage 0's gate, kept as the record of
it. It carries its own protocol and needs no server.

[tests/tab-shortcut-check.html](../../tests/tab-shortcut-check.html) is the same kind
of page and the same kind of question, for the tab bar's keyboard: Ctrl+Tab,
Ctrl+Shift+Tab and Ctrl+1–9 are all bindings some browser claims for its own tab
strip, and two separate things have to be true before one of ours works — the
keydown has to reach the page at all, and `preventDefault` has to suppress the
browser's own action. The answer is per browser *and* per platform, because
macOS switches browser tabs on Cmd+1–9 and leaves Ctrl+1–9 free while Windows
and Linux do not. Measured so far: Chrome 148 on macOS delivers all of them and
reports each as cancelable. Nothing else — no Windows, no Linux, no Firefox, no
Safari — so the shipped bindings are provisional, and TODO 4.2 says so. It needs
no server and no app either.

[tests/caret-guard-check.html](../../tests/caret-guard-check.html) measures what
Firefox needs before it will put a caret beside an uneditable equation at the
very start or end of a line — every typeset equation is uneditable since
2026-09-29, and measured by hand on 2026-10-01 Gecko then leaves the start
fiddly and the end unreachable. Four copies of one line: no stop, which is the
control, then a trailing `<br>`, zero-width characters, and a zero-width
character with a hidden image and `<br>`. It reports where typed letters landed
on the page. It needs no server and no app.
