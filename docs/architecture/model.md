# The document model, the save path and undo

The document model, the input layer, the save path and undo: how each works
and why, as each stage of the editing-core rewrite (TODO 3.1) left it. Moved
out of CLAUDE.md on 2026-12-07 (tasks/claude-md-split.md); CLAUDE.md keeps the
rules every change to the core needs and points here. It was written as each
slice landed, so where it says "under the flag" or "under the model core",
read *now*. [docs/REWRITE.md](../REWRITE.md) is the design and the plan. Read
this before changing `front/model.js`, `front/model-input.js`,
`front/undo.js`, `front/markdown-style.js` or `front/markdown-parser.js`.

## Document state

**The document is a markdown model, and the DOM is drawn from it.**
[front/model.js](../../front/model.js) holds it as blocks that tile the file's bytes,
`modelRender` draws `#editor` from it through markdown-it's own renderer, and
[front/model-input.js](../../front/model-input.js) cancels every `beforeinput` and
makes each edit on the model, so the DOM changes only by a render. The next
section is the model in detail; [docs/REWRITE.md](../REWRITE.md) is the
design and D6 the decision.

**Two doors and one way out.** A document arrives through
`loadDocumentMarkdown` or `loadBlankDocument` in `app.js` — Open and Reload,
the welcome document, upload, New, the boot restore, a tab this session has
never shown, an exported document's boot — and nothing else assigns
`editor.innerHTML` (the `undo` suite counts it in every file that might). It leaves through
`documentMarkdown()`, which asks the model for the markdown a save writes:
Save, Save As, Download, Copy markdown and the autosave all ask it, so an
untouched block goes back as the bytes it was parsed from and only an edited
one is composed. Turndown is not on that path any more; it converts what
arrives as HTML from outside — a paste, a drop — and the table of contents
`outline.js` builds.

**Autosave holds that same markdown**, under the open document's `markdown`
key (see `documentKey` in [documents.md](documents.md)), written by `flushAutosave` on a one-second
debounce, a tab switch and `beforeunload`. A model the emitter refuses to write
leaves the last good autosave where it was and says so on the console. A
browser whose autosave predates stage 4 holds HTML under `content` instead;
`front/legacy-storage.js` converts it once at load and records
`mandy-storage-version`.

The `#editor` div in `index.html` ships **empty**. The welcome document is
[front/welcome.md](../../front/welcome.md), fetched and loaded by `app.js` when there
is no stored document to restore. Edit the markdown, not the markup — and note
`welcome.md` is a shell asset, so it needs its `sw.js` entry to survive
offline.

**Mermaid diagrams were removed on 2026-10-01.** A ` ```mermaid ` fence is an
ordinary code block, shown as its source. What remains is the conversion of a
diagram drawn before then and still in an old HTML autosave: the `mermaid`
Turndown rule in `legacy-storage.js` turns the wrapper back into its fence.

**Maths** is the one construct whose rendering destroys its source, and the
model sidesteps that by never reading the rendering: an equation is an atom in
the model, holding its TeX. On screen:

- **`<span data-math>`** wraps what markdown-parser.js's `math` rule writes, so
  an equation is one node — one character in the model's offset space — before
  and after MathJax runs.
- **`renderAfterModel`** in `renderers.js` typesets what each render built, and
  puts back a cached copy of an equation it has typeset before, by source,
  synchronously, so a render never paints a frame of TeX.
- **`stampLatexSource`** copies the TeX onto each `<mjx-container>` as
  `data-tex` / `data-display` while MathJax still knows it. The cache, the
  clipboard, the PDF and Word exports' pictures of equations and the `mathjax`
  Turndown rule (for an equation pasted back) all read it. An existing stamp is
  never overwritten, because MathJax re-typesets already-rendered maths in an
  exported document and reports MathML the second time.
- **A stamped container is `contenteditable="false"`**, with its wrapper. Left
  editable, Firefox walked the caret into MathJax's own elements and letters
  typed there vanished. An equation at a line's edge gets a caret stop from the
  DOM builder, which every walk counts as nothing.

On the way *in*, markdown-it has no notion of maths, so `$…$` used to pass
through every inline rule: `\{` and `\}` resolved as escapes and `$x = a*b*c$`
came back italicised. `mathSpan` and the `math` rule in
[markdown-parser.js](../../front/markdown-parser.js) claim the span ahead of the
`escape` rule. The rule runs before `backticks` in the chain but positionally
after it, so `` `$HOME` `` is still code; and it decides equation-versus-price on
two heuristics — an opening `$` is never followed by whitespace, a closing one
never by a digit — which `hasMathSpan` in `markdown-style.js` repeats, so the
line wrapper and the parser cannot disagree about what is an equation. Display
maths broken across a blank line is not handled, and need not be: a blank line
inside `$$…$$` is an error in TeX itself.

## The model

[model.js](../../front/model.js) is the document, and this section is how it came to
be, stage by stage. **It was written as each slice landed**, while the model
ran behind a flag beside the old core: where it says "under the flag" or "under
the model core", read *now*, since the flag went in stage 4's slice 4 and the
old core in slice 5; where it names an old-core function as running, that
function is gone. The closing paragraph says what stage 4 changed. Where each
stage stands is in [docs/REWRITE.md](../REWRITE.md). Everything down to the renderer is pure
string and token work, which is what lets the `model` suite drive it with no DOM
anywhere; the renderer's own DOM half is the exception, and the end of this
section says how it is watched instead.

`modelParse(markdown, md)` returns `{ prefix, blocks }`, and the invariant that
makes the rest work is that **every character of the input is in exactly one of
`prefix`, a block's `source`, or a block's `separator`**. `modelSerialise`
concatenates them, so an unedited document comes back byte-identical *because
nothing ever threw the bytes away* — not because a restore pass got most of them
back. That is the inversion the whole rewrite is for. (One exception since
2026-11-19: an empty paragraph read back from an extra blank line holds one
line end more than the file, and the joiner writes it back without — see the
empty-paragraph bullet in the model section.) Two identical paragraphs
cannot be confused for one another by a source span, and `indexMarkdownBlocks`
keys on content precisely because it has no span to use instead.

Twelve things that are decisions rather than details:

- **The parser is injected, never reached for.** `modelParse` takes the
  markdown-it instance as an argument. Both callers now configure it the same
  way, through `configureMarkdownParser` in
  [markdown-parser.js](../../front/markdown-parser.js): the app hands over the CDN
  instance it builds, the suite the `npm:` one, and both carry the `math` and
  `referenceAwareLink` rules. A module that fetched its own parser could not be
  tested without a browser, which is the entire reason this stage comes before
  the ones that are at risk — and a suite parsing with a *bare* instance was the
  same hole one step along, since it would have reported full marks on
  constructs the app never hands it.
- **`modelTouch` is the only door to `source = null`, and it walks up.** That
  assignment *is* the contract with D1: a path that changes a block's content
  without going through it leaves the file's old bytes on disk under new content,
  and the document looks right on screen either way. The walk is the same rule
  one level out — a container still holding its `source` is emitted from those
  bytes and never asked about its children, so an edited item under an untouched
  list would re-emit into nothing. It clears the whole chain rather than stopping
  at the first ancestor already cleared, because a stop condition is a second
  rule about when an ancestor may keep its bytes and there is no such case. The
  price is the `parent` link that makes it possible: **the model is cyclic and
  not `JSON.stringify`-able**, which is cheaper than searching the tree for a
  parent on every keystroke.
- **Blocks come from top-level tokens' `map`, which is a source span for free.**
  A block's `source` is the exact bytes and no trailing newline; the newline
  that ends its last line belongs to the separator, or every block would carry
  one and the two could not be told apart when a block is re-emitted.
- **A container's `map` runs into the blank line after it**, so trailing blanks
  are handed back to the separator. Without that an edited list loses or doubles
  that line depending on which side of the seam the emitter believed it was on.
- **Reference definitions are ordinary blocks.** markdown-it consumes a
  `[label]: url` line and emits no token, which is why today they have no DOM
  node to survive on and `appendReferenceDefinitions` collects them at the end of
  the file regardless of where the author put them. Here such a line is a block
  of kind `gap` in its own position, rendered to nothing — and a definition
  wrapped onto a second line, which `scanReferenceDefinitions` cannot see at all
  today, is only a taller one.
- **A container holds children that tile its own bytes, and the serialiser does
  not read them yet.** A list was one block, which was a known regression rather
  than the design: `docs/TODO.md` was 708 lines and sixteen top-level blocks when
  this was measured on 2026-09-12, the largest 239 of them, so editing one item
  would rewrite a third of the file —
  the unmergeable diff D1 exists to prevent, and *worse* than the three-layer
  restore this replaces, since `markdownSegments` splits on list markers for
  exactly this reason. Slice 1b is the fix, and its first two steps are in: a
  list holds its items, an item the blocks inside it, a quote its paragraphs, a
  table its head, body and rows — five deep on `docs/TODO.md`, with the row as
  the floor because `td_open` carries no `map`. The same invariant one level
  down: `leading` plus every child's `source` and `separator` is the parent's
  `source`, so a child's source is its lines whole and carries its own marker.
  Serialisation recurses with them (step 3): a block whose `source` is null and
  which has children emits its children instead of calling the emitter, so an
  edited child re-emits and **no sibling is ever re-serialised**. `modelTouch`
  clears the touched block's ancestors so that recursion reaches it (step 4 —
  see the bullet below). Editing the first bullet in `docs/TODO.md` therefore
  asks the emitter for a 10-line paragraph where the same edit used to
  re-serialise the whole list around it, and a bullet five blocks down costs
  one emitter call. Every item also carries its own marker and continuation
  indent (step 5), recorded at parse by `modelItemPrefix` because slice 3's
  emitter has to write both back and re-reading them at emit time would be a
  second place that can disagree. The indent is **read off the item's own
  continuation line** and only derived from the marker where there is no such
  line: deriving alone turned the marker `"-\t"` into the indent `" \t"` where
  the file continues under a bare `"\t"` — the same column, different bytes, and
  an edited item written back under an indent its author never used. **The
  metric is the suite's, not a human's** (step 6): editing the worst block in
  the oracle's copy of `docs/TODO.md` rewrites a handful of its lines where the
  same edit cost the whole enclosing list before the slice, and every block the
  suite drives rewrites exactly itself when edited one at a time. The figures
  are in the labels. A blockquote's `> `
  chain is the same problem as the marker, and is **recorded the same way**,
  which is slice 3's step 1 and landed 2026-09-16: `modelQuotePrefix` fills
  `quotePrefixes`, one string per line of a block's source. **Per line rather
  than per block**, because a lazy continuation carries no `>` at all and a
  quote can start indented, so one prefix for the whole block would write bytes
  the author never used. Depth is the number of quote containers a block is
  inside, so a block records the chain of the quotes it is *in* and never its
  own — a quote is a container and re-emits from its children. It is also what
  makes an item behind a `> ` an ordinary item: `modelItemPrefix` now scans the
  line with the chain already claimed, where before it found no marker at all.
  **A quote that opens its item records its first line's chain as the item's
  other lines carry it** (TODO 1.18): in `- > one` the marker comes before the
  `>`, so the chain read off that line is nothing, and every block made beside
  it copied that. `modelItemQuoteOpening` records `  > ` there instead, and
  `modelOpeningChain` has the emitter write the item's marker in place of the
  indent on the line the item opens on, as an item's own marker is written by
  whichever block comes first.
- **A heading's spelling is recorded too, and it is the model's one suffix.**
  Slice 3's step 2, same day. `level` has been on the block since slice 1 and
  says nothing about how the heading was written — `# T`, `# T #` and `T` over
  `=====` are all level 1, and `======` and `===` are the same heading in
  different bytes — so `modelHeadingShape` records `{ open, close, underline }`.
  Everything else markdown-it strips sits in *front* of the content; a closing
  hash run and a setext underline sit behind it, which is why the only blocks in
  the oracle whose source is not a per-line prefix plus their inline source are
  headings. The branch is taken on the parser's own `markup` rather than on a
  line count, and the result is checked against `inline.content` rather than
  trusted: a shape that does not line up is null, so the emitter has nothing to
  work from instead of the model inventing a spelling. **A heading directly
  inside a list item is read with the item's prefix taken off**
  (`modelItemHeadingShape`, TODO 1.17), and the emitter writes its marker or
  indent from the item, as it does a paragraph's — so whatever moves the item
  moves the heading. One whose lines do not fit the prefix keeps a shape
  marked `absolute`. `- - # h` is still null; `- > # h` has had one since TODO 1.18. 1b's step 5 left it open between that and re-applying the
  chain at emit time, for want of anything to measure — this repo has no
  blockquote in any of its nine markdown files. `tests/fixtures/torture.md` is
  the measurement, and it decides it: `modelItemPrefix` returns null for every
  list item inside a quote, because the marker it looks for sits behind a `> `,
  so an emit-time strip would be reaching for something parse had already lost.
  The work lands in slice 3.
- **A block's inline content is a tree, folded on `nesting` alone.** Slice 2's
  step 1: markdown-it hands inline content over flat, with `+1`/`-1`/`0` on each
  token, and `modelInlines` folds that back into the tree the markup describes —
  which is what an edited block will be re-emitted from and what stage 2's
  format commands act on. Switching on `nesting` rather than on a list of mark
  kinds is the same rule the block tiler follows one level up: a construct this
  file has never heard of still nests correctly, and `MODEL_INLINE_KINDS` only
  names it. Three things it keeps that matter later. **A mark carries the
  delimiter as written** — `_a_` and `*a*` are both em and are told apart on the
  node, where `sniffMarkdownStyle` can only guess once per document; the oracle
  files spell every mark both ways, so this is measured rather than theoretical.
  **The token stays on the node**, because a link's href, title and
  `data-ref-label` stamp and an image's `src` are already on it and re-deriving
  them from the source would be a second parser free to disagree with the first.
  **An image is one node rather than its alt text**, which is step 2's offset
  rule arriving early. The one thing the fold drops is a zero-length text token,
  of which markdown-it leaves one either side of every mark it converts, of which
  the oracle holds several hundred: they hold no bytes, and a position inside one cannot be told
  from a position beside it. The suite checks that omission as an omission —
  every token not in the tree is an empty text token, and everything else is
  there exactly once, in order.
- **A position in a block is an offset into the text that tree renders.** Slice
  2's step 2 is that space plus the two functions in and out of it:
  `modelInlineText`, `modelInlineOffset`, `modelInlineAt`. A code span's content
  counts and its backticks do not; a mark's delimiters are zero-width; a break
  is one character and that character is a newline; an image and an equation are
  one `\uFFFC` each, because what the reader sees is not the characters the
  model holds and counting the TeX would put the model's offsets and the DOM's
  out of step. **Characters means UTF-16 code units**, since a DOM `Range`
  counts those and mapping to one is the whole purpose. The boundary rule is
  `undo.js`'s and is kept on purpose: a position at a boundary belongs to the
  node that *ends* there (`undoLocateOffset`'s `remaining <= length`), out of
  range clamps to the end, and a node from another tree gets null rather than a
  0 — so stage 2 ports the caret behaviour instead of re-deciding it.
  `modelInlineAt` hands back the mark chain as `path`, which is how the tree
  answers what marks a position carries.
- **An edited leaf is put back together out of the affixes, not written from a
  house style.** `modelEmitLeaf` is slice 3's step 3 and is what
  `modelEmitBlock`'s `emit` argument stood in for: `modelInlineSource` for the
  content — which slice 2 already reconstructs byte for byte — and then, per
  line, the quote chain, the item marker or continuation indent, and for a
  heading its `open` and its closing run or setext underline. **The affixes are
  absolute**, so only the *nearest* item ancestor contributes: a child's source
  is its lines whole, so a nested item's marker already carries every outer
  indent, and stacking them reproduces 707 of the oracle's 861 inline-bearing
  leaves instead of all of them. Two suppressions follow from the same fact, and
  both are 1b's tab bug one layer along — an affix recorded from its own column
  0 has already claimed the item's indent, so a quote *inside* a bullet and a
  heading inside one each take no item affix. It refuses rather than guesses
  three times over, and each refusal is a `null` something recorded on purpose:
  a leaf with no inline tree (a fence, indented code, a rule, a gap, a table
  row — their content *is* source and is edited as source), a heading whose
  shape did not line up, an item whose marker was never found.
- **The emitter is handed the document, and that is what a reference link costs.**
  Slice 3's step 4, and the slice's one piece of new plumbing.
  `modelRebuildTail` writes `[text][label]` off the `data-ref-label` stamp for a
  link a command built or changed, and whether that label still resolves is a
  question about the whole document — so `modelReferenceLabels(doc, md)`
  searches it and a label nobody defines any more falls back to the inline form
  instead of a reference that renders as literal text. It searches **every leaf
  with no inline tree**, not the `gap` blocks: `> [b]: u` is a quote whose only
  content is the definition, so it has no children and is a childless leaf, and
  a scan of the gaps misses it. And it asks **`md.parse`**, whose
  `env.references` is markdown-it's own record — which is what makes a
  definition **wrapped onto a second line** work here where
  `scanReferenceDefinitions`'s single-line regex cannot see one at all. The scan
  is lazy, at most once per emitted block and never cached across blocks, since
  an edit to a definition is exactly what a cache would go stale on. Handed no
  document it keeps the stamp's spelling, which is slice 2's behaviour: a caller
  not given the means to answer should not materialise a possibly stale href on
  a guess. **A reference *image* is the one thing this cannot reach** —
  `referenceAwareLink` replaces markdown-it's `link` rule and nothing else, so
  an image carries no stamp; an untouched one round-trips on its recorded tail
  and a rebuilt one comes back inline.
- **Re-wrapping is the second layer, and it is applied to one block.** Slice 3's
  step 5. `modelEmitLeaf` takes a width and hands each over-long composed line to
  `wrapMarkdownLine` — **with the prefixes it recorded at parse rather than
  letting the wrapper read them back off the line**, which is that function's
  new third argument and the reason `wrapMarkdownPrefixes` now exists as its
  default. The difference is the tab: derived, the marker `"-\t"` continues
  under two spaces, the same column in different bytes, on 1 item in 343 across
  the oracle. Most of the value is in what is *not* wrapped — never a heading
  (a wrap turns its tail into a paragraph, and a `#` scan cannot see a setext
  one), never a line carrying maths, and never a line already inside the width,
  because `inline.content` keeps the author's own breaks so only a line the edit
  made too long is touched. A width of 0 is a real answer meaning *this file is
  not hard-wrapped*, and `README.md` is one. This is why `model.js` must load
  **after** `markdown-style.js`: it calls `wrapMarkdownLine` and `hasMathSpan`
  rather than carrying a second copy of either.
- **`leadingAffix` is everything markdown-it took off the first line, recorded
  whole.** A paragraph indented one to three spaces is still a paragraph and has
  that indent stripped off `inline.content` exactly as a list marker is — so
  until 2026-09-18 an edited one came back flush left, silently, and every check
  passed because no paragraph in the oracle is indented. Whole rather than named
  because the pieces worth naming already are: the emitter subtracts the item
  prefix it is putting back and keeps the remainder, which is one subtraction in
  one place instead of a second derivation at parse. Verified against
  `inline.content`, and a null is a shape the emitter refuses on.

**Stage 1 is closed** — 2026-09-18, all four slices. The model parses a
document, holds it as blocks that tile the file and children that tile their
containers, records every spelling markdown-it discards, and emits an edited
block back in the conventions its own bytes recorded.

**Stage 2's slice 1 gave it a renderer**, 2026-09-20, and that is the whole of
what it can do in the DOM so far: `modelRenderBlock` is a block's HTML out of
markdown-it's own renderer, `modelRender` builds `#editor`'s children from it,
and `modelRerenderBlock` replaces one subtree. Six things in it are decisions
rather than details.

- **Never a hand-written HTML emitter.** Everything goes through `md.renderer`,
  so the output is identical to what `markdownToHtml` produces today — which is
  what keeps `outline.js`'s observer, `headingAnchors`, the format bar's
  geometry, the static export's clone and `renderers.js` reading a DOM that
  still looks the same. A second renderer would be a second thing free to
  disagree with the parser, which is the mistake `modelInlines` already refuses
  to make by keeping the token on the node.
- **A block is rendered with the token that precedes it**, when that token is
  hidden, which is the one thing a block's own slice does not carry. markdown-it
  opens a block-level tag on a new line when the token before it is hidden — the
  tight list item `<li>Walk the transect.\n<ol>` — and prepending costs nothing
  because a hidden token renders to the empty string by markdown-it's own rule.
  Without it, `tests/fixtures/torture.md` is the one oracle file whose blocks do
  not concatenate to `md.render` of itself. That equality, over the six oracle
  files, is the slice's instrument, and it needs no DOM at all.
- **Identity is a minted id on `data-block`, never an index path and never
  `id`.** A path goes stale on every splice and the input layer splices
  constantly; `id` is what `headingAnchors` stamps on the static export's clone
  and the two must not collide. The counter is on the document, so a block the
  editor creates takes the next one, and none is ever reused.
- **A block owns an element only when its rendering is exactly one**, whitespace
  aside. markdown-it hides a tight list item's paragraph, so it renders to bare
  text with nothing to stamp — and **the re-render unit is therefore the nearest
  ancestor that does own one**, which for such a paragraph is its `<li>`. That
  is not a heuristic: replacing an element with a block's rendering is correct
  exactly when that rendering *is* the element.
- **An empty block renders a marked filler `<br>`**, because a block holding no
  text has no height in a `contenteditable` and takes no caret — which is why
  `BLANK_DOCUMENT` has always been `<p><br></p>`. The mark goes on the `<br>`
  rather than on the block, since `<p>foo<br><br></p>` is an ordinary shape and
  the parent cannot say which of the two it means. The filler belongs to the DOM
  builder rather than to the renderer, which is what keeps the equality above
  exact: `md.render("#\n")` is `<h1></h1>`, so an empty block is parseable, and
  a renderer that filled one in would diverge on any file holding a bare `#`.
  Nothing here reaches anyone's file, so simplicity was the only criterion.
- **Blocks are built one at a time into their real parent**, rather than as one
  string assigned to `#editor`. That is what makes the block-to-element map fall
  out instead of having to be reconstructed, and it gets the fragment parsing
  context right for free — an `<li>` goes into its `<ul>` and a `<tr>` into its
  `<tbody>`, where the same markup parsed detached would be thrown away.
  Measured 2026-09-20 on a 2,399-line document of 1,325 blocks: 16.8ms against
  13.4ms for one `innerHTML`, so the map costs about a quarter more on a
  document three times the size of anything in this repo.

**Slice 2 added the selection mapping**, 2026-09-20: `(block, offset)` to a DOM
position and back. The model half was built in stage 1 on purpose —
`modelInlineText`, `modelInlineOffset`, `modelInlineAt`, written to `undo.js`'s
boundary rule so this ports the caret behaviour rather than re-deciding it — so
what this adds is `modelDomText`, `modelDomOffset` and `modelDomLocate`, which
are `undoTextOffset` / `undoLocateOffset` over one block's subtree, plus two
things those never had to know about.

- **Atoms.** `modelIsAtomNode` is the DOM half of `MODEL_ATOM_KINDS` and the two
  have to agree, or the directions disagree by the length of some TeX. An
  `<img>` contributes nothing to `textContent` and one character here; an
  equation is the `<span data-math>` above, one character whether or not MathJax
  has replaced its contents. A `<br>` is deliberately *not* an atom: measured,
  markdown-it renders a hard break as `<br>\n`, so the newline is the text node
  after it and the `<br>` is zero characters — which is exactly what
  `undoTextOffset` has always counted, and what makes the filler `<br>` slice 1
  renders cost nothing too.
- **A block with no element of its own.** markdown-it hides a tight list item's
  paragraph, so it has none — and most of this repo's documents are tight lists,
  so this is not an edge. It is addressed through the nearest ancestor that owns
  one, shifted by the text of the siblings in front of it, which works because
  **a container's text is its children's concatenated**: the tiling invariant
  one more level down, in text rather than in bytes. `modelBlockText` is that
  recursion.

`modelApplySelection` and `modelReadSelection` are the two ends in the browser's
own terms, and `modelRender` / `modelRerenderBlock` take a selection to apply,
because **nothing holds a `Range` across a render** — every node the old one
pointed at has just been thrown away.

`modelVerifyRender` is the spike's step 6 kept as a permanent assertion: after a
render, each block's DOM text against the text its tree says it holds. Off by
default. Slice 2 made it **exact** — it compares atom-aware DOM text against
`modelBlockText` at every block that owns an element, so a block holding maths
is checked rather than skipped and one owning no element is covered by its
container. The one thing it still does not measure is a block bearing no inline
tree anywhere: a fence, a rule and a gap. **A table was on that list** until
stage 3's slice 4 gave its cells an inline tree each, and since then the verify
covers them like any other block.

**Slice 3 gave it input**, 2026-09-20, in [model-input.js](../../front/model-input.js)
— its own file because it is an event layer rather than the model, and because
slices 4 and 5 grow it. `beforeinput` fires on the editable root *before* the
engine mutates anything, so the handler **cancels every one of them, handled or
not**, and the DOM can then only change through `modelRender`. That is D4's
treatment reversed, and it is the one line the whole design rests on: an
`inputType` nobody has heard of is a keystroke that does nothing, rather than
one the engine gets to act on behind the model's back.

What slice 3 handles is text: `insertText`, `insertReplacementText`, and the
five delete types. The four delete-word and delete-content types are **one
implementation**, because the engine has already decided what a word is and
says so in `getTargetRanges()` — which is also why "a deletion whose target
range spans two blocks is a merge" falls out rather than being special-cased.
Slice 4, below, is what does the merging.

`modelInlineSplice` is the mutation the tree never had. Stage 1 only ever read
it, and the contract a mutation keeps was already written down in
`modelInlineSource`: every leaf emits `raw ?? <rebuilt from content>`, so an
edit sets `content` and **clears `raw`** — `modelTouch`'s rule one level down,
meaning the same thing. Four things about it:

- **Text typed at a mark's edge goes inside when the caret was inside**, and
  that needed no code: `modelInlineAt`'s boundary rule already puts a position
  at the node that *ends* there, so the caret after `**bold**` is in the mark
  and the one before it is not. The rule that ships is the one stage 1 wrote
  for the caret.
- **An atom is all or nothing.** One character each, so a range covers one
  whole or not at all — there is no partial overlap to define.
- **U+00A0 is normalised here, once, at the boundary**, which is TODO 1.4
  closed by construction. Its other half goes more quietly still: the browser
  cannot rewrite a trailing space behind our back when it is not the one
  writing.
- **No `execCommand` edits anything**, and that is a measurement rather than
  tidiness: Chrome 152, `execCommand` fires `input` but **never
  `beforeinput`**, so it cannot be intercepted at all. Every call would be a
  DOM mutation the model can neither cancel nor hear about. So the formats,
  Clear and the list moves are model commands, and the one `execCommand` left
  in `front/` is the Edit menu's `copy`, which edits nothing — the `notify`
  suite's scan allows exactly that one.
- **`undo.js` refused too, between 2026-09-21 and slice 6's step 2, and it was
  the door nobody shut.** Found 2026-09-21,
  after the marker above had been claiming for a day that Ctrl+Z does nothing
  here. It did something: the keydown handler is on `document` and was never
  gated, and the stack is fed by the synthetic `input` every model edit raises —
  so an undo restored an earlier *rendering* over a model that had not moved.
  That is a divergence rather than a no-op, and worse than one, because it looks
  like it worked: the next inline edit patches one block out of the unreverted
  model into the reverted DOM, and `modelReadSelection` maps the caret through
  DOM text the document no longer has. `undo()` and `redo()` return false under
  the flag; the keydown goes on calling `preventDefault`, because falling
  through hands the key to the native stack, which is the same mutation behind
  the model's back one layer down. **The stack goes on recording**, which is the
  half that is not optional: `file-api.js` reads `undoPosition()` to know
  whether the document is back at the last save, and a history that stood still
  would report every model edit as clean — taking the unsaved-work guard and the
  `beforeunload` warning down together. **Step 2 replaced the refusal with the
  branch it was standing in for**, so this is history rather than current
  behaviour — kept because the failure it describes is what the two seams exist
  to prevent.
- **`modelInlineTokens` puts the tokens back in step with the tree**, and
  without it an edited block does not render at all — the renderer goes through
  markdown-it over the block's *tokens* and an edit changes the *tree*. The
  tokens the tree carries on its nodes are what it hands back, which is the
  second thing that design pays for. Re-parsing the emitted source was the
  alternative and is worse: a reference link's source is `[text][label]`, and
  resolving it needs the whole document's definitions in the parser's env.

**Composition is decided rather than discovered.** `insertCompositionText`
cannot be cancelled, so from `compositionstart` to `compositionend` the engine
owns the one text node under the caret and **nothing re-renders** — a render
during composition takes that node away from the IME, which is how CJK input
breaks outright. On `compositionend` the block's DOM text is diffed against the
model's and the difference applied as one edit, which is also one undo step for
one composed word.

Every edit ends by dispatching a synthetic `input`, because `preventDefault()`
means the engine will not — and autosave, the dirty flag, the outline and the
undo stack all hang off exactly that.

**Slice 4 gave it structure**, 2026-09-20, in the same two files: the edits that
change how many blocks there are, and the ones that act on a block with no
inline tree. **Driven through by hand in all three engines on 2026-09-21, clean
in all three after two rounds of fixes** — they found two real bugs, both of
which every check in the suite passed straight over, and both reproduced and
cleared everywhere. Seven steps, and the ones worth knowing from outside:

- **What Enter splits is the block, and then its container when that container
  is an item.** So Enter in a top-level paragraph makes a paragraph, Enter in a
  quoted paragraph makes a second quoted paragraph — a quote is not an item, and
  the walk stops — and Enter in a bullet makes a bullet rather than two
  paragraphs inside one. At the end of a heading it opens a paragraph; anywhere
  else in a heading it splits into two headings of the same level, because the
  text after the caret is still heading text.
- **A new block's tokens come from the parser, never hand-built.** That is the
  exact twin of the rule that keeps `modelRenderBlock` honest — a fresh
  paragraph is `md.parse` of a one-character template with its inline children
  replaced, and everything else is cloned from the block it came from. Its
  affixes are **computed from its position rather than copied**, because a
  split's second half is never its item's first child and so takes the
  continuation indent where the original took the marker.
- **A block that emits nothing takes the separator before it with it.**
  `modelJoinBlocks` is both the document's fold and a container's, and this
  clause is what makes markdown's lack of an empty paragraph survivable: the
  model holds a block for the caret, the file has nothing to say about it, and
  an Enter nobody has typed into yet costs **zero bytes**. Nothing the parser
  produces emits empty, so an opened-and-saved file is untouched. **Since
  2026-11-19 there is one exception** (TODO 1.12, D20): an empty paragraph
  between two blocks at the top level is a gap the user can see, so it is
  written as one more blank line — and read back as one: `modelReadGaps`
  makes each extra blank line between two top-level blocks an empty
  paragraph, whose `source` is `""` and whose separator is an Enter's shape, a
  line end and then that line. **That one byte is the only place the top level
  does not tile its file**; nothing reads the top level but the joiner. **Since
  2026-11-21 a quote keeps a gap too** (TODO 1.12's stage 5): there the blank
  line is a `>` line and a block of its own, kind `gap`, so `modelReadQuoteGaps`
  reads a run of them back and the joiner writes an empty paragraph between two
  of a quote's blocks as one more, and a quote's children stop tiling it at a
  gap by the same byte. At either end of the document or of a quote, and inside
  a list, which holds no gap, the rule above still holds.
- **The two hand-rolled list clusters are model rules now**, with no engine in
  them — Enter and Backspace on an empty `<li>`, and `outdentListItem`. What
  `app.js`'s handler does is the specification, because it is what users have;
  what changes is that there is no DOM surgery to watch in three browsers.
  **Tab is the first thing the input layer binds that is not an `inputType`**,
  and it has to be, since a keydown is where Tab arrives.
- **The indent is absolute**, so an outdent shifts every marker and continuation
  indent beneath the item it moves — and a follower that comes across with it
  does not move at all, because it goes out one level and down one level at the
  same moment. Tabs stay tabs, which is 1b's step 5 in the one other place that
  writes an indent.
- **A fence and an indented code block are edited as source**, which is the
  second text space: offsets into the block's own body rather than into an
  inline tree. **Such a leaf keeps a `source`, and it is the new bytes** —
  `modelTouch` read inverted, and the honest shape rather than an exception,
  since the contract is that a block whose content changed must not re-emit its
  *old* bytes. A gap renders to nothing, an `html_block`'s text is not its
  source, and a table refused until stage 3's slice 4 made its cells editable.
- **A table refused edits from here until stage 3's slice 4**, and the
  rendering was how it said so: its subtree was `contenteditable="false"`.
  `modelEnsureBlock` closed the trap that came with that — a table as the last
  block would leave nowhere for the caret to go — by keeping an empty paragraph
  after it, which is free, because of the fold above, and it still does, since
  nothing a key does in a cell leaves the table downwards. The same
  function answers the other half: **deleting everything leaves one empty
  paragraph block**, so the filler paragraph belonging to no block is no longer
  reachable from the app.
- **A split trims the whitespace a markdown block cannot carry**, at the cut, on
  both sides and into marks. Not tidying: four leading spaces make the tail an
  **indented code block**, and a space before a closing `**` stops it being
  emphasis at all.
- **A structural edit re-renders the whole document.** One block's re-render
  cannot express a block that was added or removed. Named rather than hidden —
  16.8ms on a 1,325-block document, about a frame, and rare next to a keystroke.
- **No leaf may vanish on the way to the renderer**, which is the rule the first
  hand run bought. A node the model builds has no parser token — correctly, as
  there is no parse behind it — and `modelInlineTokens` was dropping exactly
  those, so Shift+Enter put a newline in the model and no `<br>` on screen. The
  *markdown* was right throughout, because `modelEmitLeaf` composes from the
  tree and the node carries its own `raw`, which is why every check in the suite
  passed over it. Breaks are synthesised now; **an atom with no token throws**,
  because an image's rendering *is* its `src`, alt and title and an equation's
  *is* its delimiters and TeX, so there is no honest way to make one here. The
  rule slices 5 and 7 inherit: **a command that creates an image or an equation
  takes its token from the parser**, never hand-builds one.
- **A block's rendering is trimmed to its own text, not `trim()`ed.** The trim
  strips markdown-it's pretty-printing, which is right exactly while a block's
  rendering begins and ends with a tag — and markdown-it **hides a tight list
  item's paragraph**, so that block renders as bare text whose edges are its
  content. Delete a bullet's last word and the model keeps the space before it,
  correctly, and `trim()` ate it in all three engines. `modelTrimRendering`
  keeps back exactly the edge whitespace the block's text has: not a heuristic
  but the invariant `modelVerifyRender` checks, applied where the markup is
  built. It covers a second case nobody had reached — a hidden paragraph ending
  in a hard break, whose final newline *is* the break's one character. The
  **file** still gains no trailing whitespace, since markdown strips it on the
  next parse: the last composed line is trimmed on the way out, and only ever
  the last, because a hard break's two spaces are never on it. **Only a block
  that renders bare keeps its edge whitespace** (`modelRendersBare`), and that
  is 2026-11-20's fix: every block with text kept it until then, so a paragraph
  being typed, which ends in a space after every word, held markdown-it's line
  end back outside its `</p>` — a text node beside it that no block owns, which
  Firefox copied as a blank line.
- **Two engines out of three put a caret inside the table anyway** — history
  since stage 3's slice 4, which took the refusal away. The
  refusal's signal was meant to be the rendering — an engine will not put a
  caret inside a `contenteditable="false"` island — and measured by hand in all
  three, **that is Blink's behaviour and nobody else's**: Gecko and WebKit both
  let the caret in, so there the door is shut without looking shut. The decision
  stands and nothing is lost — the edit is refused either way and a selection
  across the table still works everywhere — but the **mitigation** failed.
  Recorded against TODO 1.1.8, which is what makes the caret welcome again,
  rather than patched for a one-stage life; what is left on the table there is a
  once-per-document notice, which the original "it would fire per keystroke"
  argument does not reach.

**Slice 5 gave it paste and drop**, 2026-09-21 — the one thing the model cannot
produce for itself, and so the one place Turndown survives into the new core,
converting somebody else's HTML on the way in. It leaves the save path at stage
4; this is the last thing it does. **Driven clean by hand in all three engines
on 2026-09-21**, after one real bug — no `dragover` handler, below — and one
gesture: a drag needs the button released after selecting and then a fresh press
on the highlight, which is every engine's behaviour and not this editor's.
What is worth knowing:

- **A paste parses to a second document, and nothing in it is safe as it
  stands.** `modelParse` mints ids from 1, so every pasted block wears an id the
  target is already using and `modelElementFor` is a `querySelector` — it would
  answer with whichever element it met first. And a pasted block's bytes were
  written flush left, so dropping them into a quote or a list item would write
  lines carrying no `> ` and no indent. `modelAdoptBlocks` re-mints every id and
  **clears every `source`**, letting the emitter compose the chain from the
  block it lands beside, the leading affix from its new position, and an item's
  marker shifted to the column its new container starts at. **A block inside
  a pasted quote keeps the chain it recorded, with the landing quote's prefix
  and column put in front** (TODO 1.15): a quote writes nothing itself, so that
  chain is the only record of its `>`. **A pasted heading needs nothing
  done**, being positional (TODO 1.17); only one marked `absolute` has the
  landing column put into its shape (TODO 1.16). What is under a pasted item
  moves as far as that item's content did.
- **Except a leaf with no inline tree, which keeps its bytes and has them
  moved.** Slice 4's inversion again: a fence's content *is* source and the
  emitter refuses it outright, so clearing it would leave nothing able to write
  the fence back at all. Its lines are shifted and given the quote chain
  instead.
- **The splice rule is the conventional one**, written down because it is where
  pasting feels wrong when it is wrong: the block splits at the caret, the first
  pasted block merges into the head, the last into the tail, and whole blocks
  land between. A one-block paste is that with nothing in the middle and reduces
  to an inline splice. **A pasted container joins neither end** and sits between
  them.
- **Pasted blocks land as siblings of the block the caret was in.** Enter
  promotes to the nearest item; a paste does not, so three pasted paragraphs
  give one bullet holding three rather than three bullets. Nothing is lifted out
  of the container the caret was in, which is the direction worth being cowardly
  in.
- **A paste must not trim at the cut.** Slice 4 trims both edges of a split,
  because a markdown block cannot carry whitespace at its own edge — true of a
  split that *stays* split. A paste rejoins both sides around what it inserts,
  so that whitespace ends up mid-line where it is ordinary text, and trimming it
  ran two words together. `modelSplitLeaf` takes a `trim` flag, false for this
  one caller; the trim returns on the tail when nothing joined it.
- **Plain text is never parsed, which is stronger here than it is today.** A
  pasted `*foo*` becomes a text node whose `raw` is null, so `modelEmitLeaf`
  escapes it and it stays literal in the file rather than becoming emphasis on
  the next save. One line is an ordinary splice; several become paragraphs, with
  single newlines kept as softbreaks.
- **The `paste` and `drop` events rather than `beforeinput`.** Both fire first,
  both carry their data by specification, and cancelling either stops the
  insertion before an `insertFromPaste` is raised. `beforeinput` goes on
  cancelling those types anyway, so a browser that raised one without the event
  before it still changes nothing behind the model's back.
- **A drag that started inside the editor is a move, not a copy.** The engine
  raises `deleteByDrag` and `insertFromDrop` as a pair, both are cancelled, and
  doing only the insert would duplicate the text and leave the original standing
  — which looks like it worked. The source range is recorded at `dragstart` in
  model coordinates, the deletion runs first, and the drop offset moves back by
  what was taken out when the two are in the same block. A drag spanning two
  blocks, or dropped inside itself, does nothing.
- **`dragover` has to be cancelled or there is no `drop` at all**, and that is
  the spec rather than a quirk: an element accepts a drop only if something
  cancels `dragover` over it. The old core never had to, because a
  `contenteditable` is a drop target the engine handles **natively** — and the
  model core suppresses exactly that, so the editor becomes an ordinary scripted
  target and has to say so. Missing from slice 5 as first written, and found by
  hand on 2026-09-21: drag and drop did nothing in Blink and WebKit while
  working in Gecko, which is the engines disagreeing about how much they will
  still do for a `contenteditable` that has stopped behaving like one.
  `dropEffect` is set alongside it, because the cursor has to promise what will
  actually happen — a move for a drag that started here, a copy for anything
  from outside, which we cannot remove from wherever it came from.
- **`htmlFragmentToMarkdown` is the Turndown half alone.** The old core's
  document conversion also appended the reference definitions, re-wrapped to
  the sniffed width and restored the opened file's bytes, and none of that means
  anything for a fragment from somebody else's clipboard. That conversion is
  `legacy-storage.js`'s now, for the old autosave alone; a fragment never had a
  `referenceLink` rule to resolve against (D18), so a pasted reference link
  comes in inline.
- **Both converters are feature-tested, and that is not defensive coding.**
  `front/input-check.html` deliberately ships no `app.js`, so there the HTML
  branch falls through to the plain text and the page says so. The questions
  that page exists to ask are untouched: does the engine hand over `text/html`,
  does cancelling stop the insertion, where does a drop land.

**Slice 6 gave it undo**, 2026-09-21 to 2026-09-28, and its protocol —
[tests/fixtures/undo-check.md](../../tests/fixtures/undo-check.md) — is clean by hand
in all three engines. It began with the one piece of it that is pure model:
`modelCloneDocument`, which is what an undo state is. Four things in it.

- **Not `structuredClone`**, which was the plan's word for it. It handles the
  cycle `parent` makes perfectly well and then hands back markdown-it's `Token`
  as a bare object — the structured clone algorithm's own rule for a class
  instance — so the renderer throws `token.attrIndex is not a function` on the
  first image or fence. Measured against the pinned 13.0.1, and reproduced
  through the suite by putting it back.
- **Every token is cloned and none is shared**, which the cheaper option loses
  on a fact rather than on taste: `modelSourceSplice` writes `token.content` on
  a fence, so a shared fence token would give back an undo whose `source` holds
  the old bytes and whose token holds the new — rendering the code the undo was
  meant to take back while a save files the code it did — and
  `modelVerifyRender` skips exactly the blocks with no inline tree, so nothing
  would report it. The saving was 0.19ms on `docs/TODO.md` and 0.23ms on this
  file, per step, against a 16.8ms render.
  **Superseded by step 7**: that argument holds against sharing with nothing
  protecting it, which is what was on the table here. It does not hold against
  sharing with a copy-before-write barrier, and the saving it weighed was time
  rather than space. A state shares its contents now and copies them on write.
- **Aliases are preserved rather than flattened.** A block's `inline` is one of
  its own `tokens`, and a `hiddenBefore` is a token out of the block before it;
  copied twice they can disagree about the `hidden` flag `modelFillItem` sets.
  A `Map` keyed on the original token makes the clone's token graph isomorphic
  rather than merely equivalent, which is one allocation and a property that
  survives a later slice adding an alias.
- **`parent` is rebuilt to point inside the clone**, and that is the one that
  half-works for a long time if it is wrong: nothing reads it until `modelTouch`
  walks up from an edited block, and then the edit clears the ancestors of a
  document nobody is showing while the one on screen re-emits its stale bytes.

**Step 2 gave `undo.js` the two seams**, same day, and with it Ctrl+Z works
under the flag. The branch between the two cores is exactly two functions —
`undoCaptureState` and `undoApplyState` — and everything else in that file is
core-independent and stays one implementation: coalescing, `UNDO_LIMIT`, the
redo branch, the ids `file-api.js` reads, `breakOnce`, park and adopt. A second
history in a second file was the other candidate and is worse for the reason
`app.js` has three doors: `undoReset`/`undoPark`/`undoAdopt`/`undoPosition` have
seven callers, and a second owner would make each of them ask which core is
running. Three things in it:

- **A state carries exactly one of `html` and `model`**, and **applying reads
  that rather than the flag**. So a state says which core took it and can only
  be put back the way it was taken; asking the flag again would make a state's
  meaning depend on when it is applied. The flag is asked once, in capture.
- **Applying installs a clone of the stored state**, never the entry itself —
  the next edit mutates what it installs, and the way that fails is undo, redo,
  undo, where the second visit finds what the first one left behind.
- **`modelRestoreDocument` is the model's half**, in `model.js` because
  `modelDocument` is that file's variable. It deliberately does not call
  `modelEnsureBlock`: every state came from a document that had already been
  through it, so calling it again could only append a block the state never had
  — a document the user never saw and cannot undo back out of.

**Step 3 gave it the caret**, same day. A state's selection is a
`(blockId, offset)` rather than a block, because a block reference would point
into the document the state is a copy of — the one the restore is about to throw
away. `modelRecordSelection` and `modelResolveSelection` are the two ends, and
the second is **resolved against the document being installed**, never against
the state: `undoApplyState` clones the state and resolves into the clone, so the
caret lands in the tree that is about to be rendered. Ids survive the clone, so
the way back is a lookup rather than a search for something that looks the same.
A block the document has not got gives null rather than a guess, and an end that
has gone leaves the caret that has not.

**What an undo restores is where the caret was when the undone edit began.**
The state that is current follows the caret on `selectionchange` until the next
edit pushes it, in both cores — `undoFollowCaret` in `undo.js`, which reads the
state's own shape rather than the flag. Until 2026-09-23 a state carried the
caret it was *taken* with, just after the edit before it, which is the same
place only when the caret never moved between. It had moved in the two cases a
hand run in Firefox tripped over: a click then an edit sent an undo's caret to
wherever the previous edit had left it, and the first edit after an Open — whose
state has no caret at all — sent it nowhere. That second one was the caret
half of the undo bug once filed as TODO 1.6, closed 2026-09-28. A caret outside
the editor does not count, and nor does one while an IME holds the text.

**An edit that rewrites what was just typed joins its step.** The macOS
press-and-hold accent types the vowel as a keystroke, waits on the popup well
past the coalescing window, then replaces it — so one Ctrl+Z took back the accent
and left a bare vowel nobody typed. `undoJoin()` merges the next edit whatever
its type and timing, and `modelInputRevises` decides when to call it: **the
edit's range sits inside what the last keystroke typed and ends where it
ended**, recorded in model coordinates and cleared by any other edit. Measured
on `front/input-check.html`: Firefox replaces the vowel with an `insertText`
over it, Safari with an `insertReplacementText` over it. Two guesses came first
and both were wrong — a composition (neither engine starts one), and *a range
while the selection is collapsed* (failed in Firefox, most likely because macOS
marks the vowel while the popup is up) — which is why the rule reads the model
rather than the selection. The composition hook is kept for an engine that does
it. The join is set only after the splice succeeds, so a refused edit cannot
leave one standing.

**A text edit that carries no text is refused, not treated as a deletion.**
Safari's `insertReplacementText` has `data` null and its text in
`dataTransfer`, where the specification puts it for that type. Reading `data`
alone turned the accent popup into a Backspace that erased the letter.

**Step 4 routed the engine's own undo gesture.** `historyUndo` and
`historyRedo` arrive as `beforeinput` — the macOS trackpad swipe, a context
menu, a mobile keyboard's own button — and were cancelled and routed nowhere,
which is the right default for a type nobody has claimed and the wrong one for a
pair meaning exactly what Ctrl+Z means. They now reach `undo()` / `redo()`,
**feature-tested** for the same reason slice 5's converters are:
`front/input-check.html` ships no `undo.js`, because undo is the application
around the input layer rather than the layer, so there the route finds nothing
and does nothing rather than throwing and taking the protocol with it. The
keyboard stays the mechanism and this is a bonus entry point.

**And the bonus is never collected, on the desktop.** Measured on
`front/input-check.html` — always the model core, flag or no flag, which is what
makes the reading this core's — in Chrome, Firefox and Safari on 2026-09-21: **no engine raises `historyUndo` at all**,
from its own gesture or after a Ctrl+Z. Safari says why and the reason
generalises — its *Edit → Undo* is **disabled**, because every `beforeinput` is
cancelled, so the engine never edited anything, so its own stack is empty and it
has nothing to raise. A consequence of the design rather than a quirk, which is
why all three agree. So no suppression for a double-fire was needed, the route
stays for a mobile keyboard's own undo button and for an engine that changes its
mind, and the check page's step is a regression check rather than an open
question — the same shape `paste-check.html` reached. The consequence worth
knowing: under the model core Ctrl+Z is the only undo, since the browser's own
menu item is dead.

**Step 5 was the tab switch, and it needed no code.** `tabs.js` parks a bundle
and adopts a bundle and never looks inside one, so a state changing shape from
an HTML string to a model clone reached it as nothing at all. That is a source
scan now rather than a fact about today — only `undoPark` and `undoAdopt` are
called, no state field is named, and `adoptActive` still loads the content
before adopting the history and the history before the file. `undoBreak`'s one
caller is already unreachable under the flag, which was also checked rather than
assumed: both paste menu items branch on `modelOwnsInput()` first and the
editor's own `paste` listener returns early.

The switch is where **step 3's choice pays**. This stage re-parses on adopt, so
the document on screen after a switch is a different *object* from the one the
parked bundle's states describe, with its own ids — and a state's caret resolves
inside the state's own clone, so that cannot matter. Resolved against the live
document instead, the ids would be another parse's.

**Step 6 measured what a state costs, and one of the plan's claims did not
survive it.** A clone is cheap in *time* — 0.57ms on `corpus/todo.md`, 1.22ms on
`corpus/claude.md`, about 40% of a parse and a fraction of a 16.8ms render — and
expensive in *space*: **743KB and 1,610KB per state**, against the 51KB and
119KB HTML strings it replaces. **Fourteen to fifteen times**, or roughly 15KB
of state per KB of markdown, which means `UNDO_LIMIT = 100` is 73MB and 157MB
**per tab**. That constant's own comment says it is sized so "a large document
cannot run the tab out of memory", and that was calibrated against strings.
Where it goes, on `corpus/claude.md`: tokens 62%, inline nodes 32%, blocks 5% —
the inline layer is 94% of a state.

**Step 7 made a state share what the edit did not touch**, which is what the
measurement turned into. `modelForkDocument` copies the document's **outline** —
which blocks exist, nested in what, and every affix each records — and **shares
its contents**, the inline tree and the parser's tokens, marking every block it
walks `shared` on the way past. `modelUnshare` is the other half: before
anything writes to a block's contents, that block gets its own. **84KB per state
where the copy was 1,610KB**, 0.068ms where it was 1.22ms, and 8.2MB for a
hundred states where the old core's HTML strings are 11.6MB — so the 2026-09-19
claim that this is cheaper than what ships is finally true.

Four things about it:

- **The barrier is the rule, plus six exceptions.** `modelTouch` is where every
  content change is supposed to pass, so the barrier goes there. Six functions
  write to a block's contents *before* calling it — `modelInlineSplice`,
  `modelSplitLeaf`, `modelInsertBreak`, `modelMergeBlocks`, `modelSourceSplice`,
  `modelInsertBlocks` — so those carry their own, each confirmed by removing it
  and watching the sweep fail. `modelTouch`'s own is the only one whose removal
  fails nothing; it stays for the path nobody has written yet.
- **The outline is deliberately still copied.** Sharing it would take a state to
  almost nothing, but `parent` is in it, and one block cannot be the third item
  of a list in one state and a top-level paragraph in another. That means
  removing `parent` and rewriting the 42 places that ask it — the expensive
  half, for 5% of a state.
- **It re-opens what step 1 recorded as settled.** Step 1 chose to clone rather
  than share, on correctness (`modelSourceSplice` writes into a token in place,
  so a shared token lets a later edit reach backwards into an older state) and
  on a *time* measurement. Both true; neither covered sharing with a
  copy-before-write barrier, which is exactly what removes the hazard it named.
- **The check that proves it had to be fixed twice.** Comparing a state's
  *serialised bytes* is vacuous — an untouched block emits its `source` and
  never consults its contents — so the sweep passed with the barrier removed
  entirely. It compares the state's **rendering** now, and two of its edits were
  silently doing nothing, so it also checks that each edit changed its own
  document first.

**Slice 7 has begun**, 2026-09-28: the formats, the keyboard, and the
renderers. Its first two steps are in. Step 1 shut three doors that edited the
DOM without the model knowing: Code, Insert TOC and Link…. They do nothing
under the flag until their own steps build them. Step 2 made maths survive a
render, and that is an architectural fact worth knowing from outside:
**`modelRender` and `modelRerenderBlock` hand what they built to
`renderAfterModel` in `renderers.js`**, through `modelDecorate`, after the build
and before the selection is applied. It puts back a copy of the stamped
`mjx-container` an earlier render typeset, by source, before anything is
awaited, so a render never paints a frame of TeX. Every equation and its
`<span data-math>` wrapper are uneditable, and an equation at a line's edge gets
a caret stop from the DOM builder (`modelPlaceStops`), which every walk counts
as nothing and a save drops. Step 2 handled Mermaid diagrams as well, until they
were removed on 2026-10-01. **Step 10 lets an equation be typed**, on probation:
`$x^2$` typed into a paragraph stays literal until the caret leaves it, then
converts, judged by `mathSpan` — the parser's own function — so typing and
reopening cannot disagree. The conversion is its own undo step and an undone
one stays text, and Backspace into an equation reveals its source instead of
deleting it, which under the model core reverses the one-press delete described
above. **Step 3 made bold, italic and strikethrough model commands**:
`modelSetMark` rebuilds one block's tree with one mark kind given or taken, and
**the parser judges the result** — the block's new inline source goes back
through `md.parseInline`, and a tree the parser does not read back exactly is
fixed at its edges or refused, never written. `applyFormat` calls
`modelInputFormat` for the three under the flag; a bare caret sets a pending
mark for the next letters typed, and typing over a selection keeps what the
selection was marked with. **Step 4 did inline code and the link** the same way:
`modelWrapRange` puts a new container around a range, under the marks that
cover all of it, and the parser judges what comes out. **Step 5 did Paragraph,
Heading 1–6 and the code block**: `modelSetHeading` changes a block's kind and
keeps its id and inline tree, and `modelMakeFence` / `modelUnfence` turn whole
blocks into one fence and back, adopted into place the way a pasted fence is.
**Step 6 did the lists**: `modelWrapList`, `modelUnwrapItems` and
`modelSwitchList` keep the paragraphs they move as the same blocks, and
**`modelSettleLists` lets the parser decide what is tight or loose**, refusing
any operation it would read as a different shape. **Step 7 did the rule, the
table of contents and Clear**, the first two run on a fork through the same
shape check. **Step 8 bound Ctrl/Cmd+B and Ctrl/Cmd+I** under the flag, which
is TODO 1.7 for the model core, and made the Edit menu's Cut and Copy go
through the model's own clipboard handler: `runCommand` lets `copy` alone
through, and Cut is that copy plus the model's deletion. Step 9, the hand pass
over the whole slice, is what is left of slice 7.

**Stage 3's slice 1 gave it the blockquote**, 2026-10-27 to 2026-10-30: Format → Blockquote
toggles one quote over the selection, and Enter and Backspace at a quote's edge
are the empty-item rules' twins. **A wrap or an unwrap is done as text and
parsed again**, which is the one place the model re-parses a block it already
holds: the top-level block holding the change is emitted, `> ` goes on or comes
off each line at the column its outer containers end, and `modelParse` reads it
back with the document's reference definitions in its env — then every leaf
takes the id of the leaf it replaces, and a parse that hands back different
leaves is a refusal. It is done that way because a quote inside an item splits
its prefix between `quotePrefixes` and `leadingAffix`, and the parser already
knows how. **The Backspace rule is also on `keydown`**, because WebKit raises no
`beforeinput` for a Backspace at the very start of the document. **The Format
menu checks every format that is not plain text** — the marks, Code, Heading
1–6, both lists and Blockquote — so it says what the caret is in; a new control
for something that is not plain text gets its check with it, and
`modelBlockState` is the model's answer for the block formats.

**Slice 2 gave it the image**, 2026-10-30: Insert → Image… puts one in at the
caret, or edits the one image selected, through `askForInput`'s `fields`. Its
token comes from the parser, the stage 2 rule for every atom, and the parser
checks the block it lands in. **A click on an image selects it**, under the model
core, because only Gecko does that itself. An image gets no menu check: like an
equation, the caret is never inside one. **An image is drawn inline**, as
markdown has it, and `app.css` must not make it a block again: a block image
takes a line of its own and the caret beside it draws on the line above or
below, which the Firefox hand run found on 2026-10-31.

**Slice 3 gave tables a formatter** — `formatMarkdownTable` and
`sniffTableConvention` in `markdown-style.js`, under Save fidelity below — and
**slice 4 gave cells the caret**, 2026-10-31. A row's `children` are its cells,
of kind `cell`, each with the parser's three tokens and an inline tree and **no
`source`**: `td_open` has no `map`, so the row is still the floor for bytes and
the cell is the floor for text — the one place children do not tile their
parent, which the `model` suite's tiling walks exempt by name. So a touched
table is the one container `modelEmitBlock` hands to `emit` whole, and
`modelEmitTable` writes it: a table that keeps to a convention, recorded at
parse with each line's prefix, is laid out whole by the formatter, which gives
every untouched row back byte for byte unless a column widened; one that keeps
to none keeps its untouched lines and writes the edited row alone. In a cell,
text, the deletes, marks, code spans, links, images and equations work; a
deletion across cells empties what it covers and never merges; the block
formats are refused with a notice; Shift+Enter does nothing; and a paste or
drop is flattened to one line — by `modelCellBlocks` for anything that arrives
as blocks, and by joining the lines with a space for Paste without formatting.

**Slice 5 gave tables their structure**, 2026-11-01: Insert → Table (three
columns, a header and two body rows, in the convention the document's other
tables keep), and ten Format controls — row above and below, column left and
right, delete row, column and table, and three alignments that show the caret's
column. They are disabled outside a table. Tab and Shift+Tab move through the
cells and select the content, Tab on the last cell and Enter on the last row
add a row, and Backspace at the start of the paragraph after a table goes into
the last cell. Four things are decisions rather than details. **A new row or
cell is taken from the parser** as a template table of the right width, never
built by hand. **The parser judges every result**: each command writes the table
the way the emitter will and parses that, and a grid that does not come back is
a refusal. **A structural edit writes the whole table** — in its convention, or
in the formatter's default with `tableLines` null, since a row's index no
longer names its line — and **a table with a row longer than its header refuses
all of them**, because its extra cells were never shown and the rewrite would
drop them from the file. And **a table that arrives by paste or Insert works its
line prefixes out from where it sits** (`modelTablePrefixes`): the recorded ones
belong to the document it was parsed in, and a pasted table written with them
lost the `>` of the quote it landed in. WebKit reports Shift+Enter in a cell as
`insertParagraph`, so the input layer remembers a shifted Enter keydown.

**Stage 3 closed on 2026-11-07**, with a hand pass of its sections in Firefox
on one document ending in a Save As and a reopen. Stage 4, reintegration, came
next, and the irreversible merge to `main` at its end, on 2026-11-19.

**Stage 4 put the model in charge of the file**, 2026-11-07 to 2026-11-14 —
reintegration, in seven slices, each in REWRITE.md. What it changed from
outside:

- **The model writes the file.** Save, Save As, Download and Copy markdown ask
  `documentMarkdown()`, which is `modelDocumentMarkdown` over the current
  document, and a document the emitter refuses is reported rather than written
  (slice 1). Every file operation binds its tab and its model when it starts,
  and refuses to read or write once the screen has moved on, so an action
  cannot land in another tab's document (slice 3, decision 4).
- **The exports start from the model.** The editable export carries its
  document as markdown in `<script type="text/markdown" id="app-document">`,
  and the static, PDF and Word exports clone the editor through
  `modelExportClone`, which strips the renderer's view markup (slice 2).
- **The autosave is markdown, and the flag is gone** (slice 4). The old HTML
  autosave is converted once by `legacy-storage.js`, which takes the source
  itself for a document nobody edited (decision 2) and keeps nothing to undo
  the conversion with (decision 3).
- **The old core is deleted** (slice 5), and its check pages and the server's
  test routes with it (slice 6).

## Save fidelity

D1 is the promise: **a saved file gets its own bytes back**, and an edit costs
the diff of the edit. Under the old core that took three layers of repair around
Turndown's house style; under the model it is mostly structural, and the repair
layers survive only inside the old autosave's conversion.

- **An untouched block is its source.** Every character of a file is in
  exactly one block's `source` or `separator`, and `modelSerialise`
  concatenates them, so a block nobody edited goes back as the bytes it was
  parsed from — not because anything restored them, but because nothing threw
  them away. `modelTouch` is the one door to `source = null`, and it walks up,
  so only the edited block and its containers are re-emitted, and a container
  re-emits from its children rather than around them.
- **An edited block is composed from what it recorded.** Each node keeps its
  spelling as written — a mark its delimiter, a heading its ATX or setext
  shape, an item its marker and continuation indent, a quote its `>` chain per
  line, a hard break its two spaces or backslash — and `modelEmitLeaf` puts the
  affixes back around the inline source. So a block written the minority way
  keeps its own spelling when edited, which closed TODO 2.3.
- **New content follows the document as it is now** (stage 4's decision 1).
  `sniffMarkdownStyle` in [markdown-style.js](../../front/markdown-style.js) reads the
  conventions the document follows — rule character, bullet marker and pad per
  nesting depth, emphasis delimiters, ordered-list delimiter and numbering,
  autolinks, the hard-break spelling, table convention and wrap width — every
  time a document arrives, including from the autosave, which holds the
  document as it now stands. A new mark takes the delimiter the document's own
  marks already use most, counted off the model's tree.
- **Re-wrapping is one block's, and only a line the edit made too long.**
  `modelEmitLeaf` hands an over-long composed line to `wrapMarkdownLine` with
  the prefixes it recorded at parse, at the sniffed width. Never a heading,
  never a line carrying maths, never a line already inside the width. The width
  is measured, not assumed: `sniffWrapWidth` takes the **95th percentile** of
  prose line lengths and gives up (width 0, no wrap) on a file with fewer than
  three wrapped paragraphs, fewer than ten prose lines, or a result outside
  40–120 columns — so a file like README.md that is not hard-wrapped is never
  wrapped. A break never strands a `#`, `-`, `1.`, `>` or `---` at the start of
  a line, where it would reparse as a block marker.
- **An edited table is laid out in the document's convention** by
  `formatMarkdownTable` — compact, one-space or padded to width, with or without
  edge pipes — read by `sniffTableConvention` **by reproduction**: a table keeps
  to a convention when the formatter writes it back byte for byte, and one that
  keeps to none is not guessed at. A table that keeps to none keeps its
  untouched lines and writes the edited row alone. That is TODO 2.1.
- **A reference link stays a reference.** `referenceAwareLink` in
  [markdown-parser.js](../../front/markdown-parser.js) replaces markdown-it's own
  inline `link` rule — a near-verbatim copy of markdown-it 13.0.1's, diffed
  against 15.0.3 when the app moved to it, so **an upgrade of the CDN
  markdown-it needs this diffed against the new source** —
  and stamps the label a link resolved through as `data-ref-label`. The model's
  emitter writes `[text][label]` off the stamp when it rebuilds a link, if the
  document still defines the label (`modelReferenceLabels`, which asks the
  parser, so a definition wrapped onto a second line counts); otherwise the
  inline form. A definition is an ordinary block in its own position, so it
  stays where the author put it. **A reference *image* is the one thing this
  cannot reach**: the stamp is on links only, so an edited image resolved
  through a reference comes back inline.

**One category is deliberately exempt: whitespace nobody can see.** D3 is the
argument. U+00A0 is normalised to a plain space at the boundary — typed text in
`modelNormaliseTyped`, pasted HTML in `normaliseNbsp` before Turndown, which
also lets the code-span shield see a trailing space — and the engine can no
longer write one in place of a trailing space, since it writes nothing.
`sanitisePastedHtml` drops the empty inline wrappers and blank `<p>`/`<div>`
blocks a paste brings in. It is targeted rather than a round-trip through
markdown, so a pasted page keeps its bold, links and tables; and
`isGhostElement` treats `<br>` asymmetrically on purpose — a `<p>` or `<div>`
holding only one *is* the ghost line Word and Docs emit, while inside an inline
element it is a real break. **Except a gap copied out of Mandy** (TODO 1.12):
the copy marks one `data-mandy-gap`, the predicate keeps it, and the `mandyGap`
Turndown rule writes it as a line `htmlFragmentToMarkdown` then takes out,
leaving the extra blank line the parse reads back as a gap. The predicate is a pure function because the test
stub has no HTML parser, so the decision is testable and the walk is not.

**Turndown converts what arrives as HTML**, and nothing else: a paste, a drop,
and the table of contents. Its rules in `app.js` exist because Turndown 7 ships
no GFM: `table` and its helpers (laying a pasted table out in the document's
convention, with U+0000-marked pieces handed up from the cell and row rules),
`strikethrough`, a `listItem` that takes the pad and numbering from the
document, `autolink` (gated on the sniff, and on a scheme, since `<notes.md>` is
not an autolink), `mathjax` (an equation copied out of a document comes back as
its stamped TeX) and `modelFiller` (the renderer's caret stops and filler
`<br>`s are not content). There is **no `referenceLink` rule** on it — D18: a
pasted fragment is parsed with no definitions, so a reference would come back as
literal brackets.

**The old core's three layers live on in
[front/legacy-storage.js](../../front/legacy-storage.js)**, for the one-time
conversion of an old HTML autosave and nothing else: the sniff, the
whole-document `reflowMarkdown`, and the restore layer (`indexMarkdownBlocks` /
`restoreSourceWrapping`, which keyed every segment of the opened file on its
whitespace-insensitive content and handed back the original bytes of any that
still matched), with the reference scan and the `referenceLink` and `mermaid`
rules, which fire only while it converts. Its own comments carry the design as
it was. It is deleted when stage 5 closes.

[tests/fixtures/break-test.md](../../tests/fixtures/break-test.md) is the document
the hard-break and wrap behaviour is checked against, by hand or by
`open-edit-save.spec.mjs` — see [docs/architecture/tests.md](tests.md).

## execCommand

**There is none, bar one.** Until stage 4's slice 5 twelve of the thirteen
formats, paste and Tab-indent went through `document.execCommand`, behind one
door (`execcommand.js`) and a normaliser that fixed what each engine left
behind; D4 was the decision, and D19 retired it. The model core cannot use it:
`execCommand` fires `input` but never `beforeinput` (measured in Chrome 152), so
every call is a mutation the model can neither cancel nor hear about. The one
call left is the Edit menu's `execCommand("copy")` in `model-input.js`, which
edits nothing and raises the `copy` event the model answers — and the `notify`
suite's source scan allows exactly that one.

## Undo

[undo.js](../../front/undo.js) keeps the document's history. The browser's own stack
has nothing on it: every `beforeinput` is cancelled, so the engine never edits
anything — Safari's own Edit → Undo is disabled for exactly that reason — and
Ctrl/Cmd+Z, Ctrl+Shift+Z and Ctrl+Y are taken with `preventDefault` and routed
here. The engine's own undo gesture arrives as `historyUndo` / `historyRedo` and
is routed here too, though on the desktop no engine raises one.

**A state is a fork of the model**, with the caret beside it as a
`(blockId, offset)`. `modelForkDocument` copies the document's outline — which
blocks exist, nested in what, with every affix each records — and shares its
contents, the inline tree and the parser's tokens, marking each block `shared`;
`modelUnshare` gives a block its own contents before anything writes to them.
That makes a state about 84KB on a large document where a full copy was
1,610KB, and a hundred states smaller than the old core's HTML strings were.
What a state is lives in exactly two functions, `undoCaptureState` and
`undoApplyState`; the rest of the file is the stack and never asks.

Five things worth knowing:

- **`undoReset()`, `undoPark()` and `undoAdopt()` are the whole API, and they
  turn on a document boundary.** History never crosses one. Undo after an Open
  must not hand back the previous file's text, because that text would then be
  sitting under the new file's path, one Ctrl+S away from being written there.
  Every caller of the two document doors picks a side — `undoReset()`, or raise
  an `input` event and be undoable — and the `undo` suite counts that none of
  the files that might assigns `editor.innerHTML`. The one sanctioned
  crossing is a **tab switch**: the history is one detachable `history` object,
  `undoPark()` hands it back for the caller to keep on the outgoing tab and
  leaves a fresh one, and `undoAdopt(bundle)` installs the incoming tab's —
  `undoAdopt(null)` being exactly `undoReset()`. The bundle moves whole and two
  stacks are never merged. The caller puts the document on screen before
  adopting: adopt trusts the bundle matches it and never re-snapshots.
- **Applying installs a fork of the stored state**, never the entry, and
  resolves the caret against that fork. The next edit mutates what was
  installed, so handing over the entry would edit the history — the failure is
  undo, redo, undo finding what the first visit left behind.
- **What an undo restores is where the caret was when the undone edit began.**
  The current state follows the caret on `selectionchange` until the next edit
  pushes it (`undoFollowCaret`); a caret outside the editor, or one while an IME
  holds the text, does not count. Until 2026-09-23 a state carried the caret it
  was taken with, which was wrong whenever the caret moved between edits.
- **Coalescing is by `inputType`, not just by time.** Consecutive `insertText`
  or `deleteContentBackward` inside 600ms collapse into one step; everything
  else — Enter, a format, a paste, a synthetic event with no `inputType` —
  starts its own. **`undoJoin()` merges the next edit whatever its type**, for
  an edit that rewrites what was just typed: the macOS press-and-hold accent
  types the vowel, waits on the popup, then replaces it, and one Ctrl+Z should
  take back the accented letter whole. `modelInputRevises` decides when.
- **The position moves before the `input` event an undo raises, not after.**
  Applying a state dispatches `input` so autosave, the dirty flag and the
  outline hear it, behind a re-entrancy guard so the undo does not record itself.
  `file-api.js` asks `undoPosition()` from inside its own input handler, so
  dispatching first told it the document was still in the state undo had just
  left, and undoing back to the last save went on reporting `(edited)`.
  `undoPosition()` is an id minted once per state, never a stack index, which
  `UNDO_LIMIT` would recycle into naming a different state.
