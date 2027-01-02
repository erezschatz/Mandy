# The document model, the save path and undo

How the document model, the input layer, the save path and undo work, and why
each rule is the way it is. Read this before changing `front/model.js`,
`front/model-input.js`, `front/undo.js`, `front/markdown-style.js` or
`front/markdown-parser.js`; CLAUDE.md keeps the rules every change to them
needs and points here. This file describes the code as it runs. How it got
there — TODO 3.1's stages, slices and steps, the flag the model ran behind and
the old `execCommand` core it replaced — is in [docs/REWRITE.md](../REWRITE.md),
which is also the design, and in CHANGELOG.md. Where an old behaviour is the
reason for a rule, it is named here as that reason.

## Document state

**The document is a markdown model, and the DOM is drawn from it.**
[front/model.js](../../front/model.js) holds it as blocks that tile the file's
bytes, `modelRender` draws `#editor` from it through markdown-it's own
renderer, and [front/model-input.js](../../front/model-input.js) cancels every
`beforeinput` and makes each edit on the model, so the DOM changes only by a
render. D6 is the decision.

**Two doors and one way out.** A document arrives through
`loadDocumentMarkdown` or `loadBlankDocument` in `app.js` — Open and Reload,
the welcome document, upload, New, the boot restore, a tab this session has
never shown, an exported document's boot — and nothing else assigns
`editor.innerHTML` (the `undo` suite counts it in every file that might). A tab
this session has already shown is not an arrival: its document never left, and
it comes back as its parked model, through `modelRestoreDocument`, without a
parse (see Undo, below), as an undo puts back a state. A document leaves
through `documentMarkdown()`, which is `modelDocumentMarkdown` over the current
document: Save, Save As, Download, Copy markdown and the autosave all ask it,
so an untouched block goes back as the bytes it was parsed from and only an
edited one is composed. A document the emitter refuses is reported rather than
written. Every file operation binds its tab when it starts and checks the
screen is still on it before each thing it writes, stopping and saying so if
it has moved on, so an action cannot land in another tab's document
(`operationTab` / `stillOnTab` in `file-api.js`, stage 4's decision 4 in
docs/REWRITE.md). Turndown is not on that path; it converts what arrives as HTML from
outside — a paste, a drop — and the table of contents `outline.js` builds.

**Autosave holds that same markdown**, under the open document's `markdown`
key (see `documentKey` in [documents.md](documents.md)), written by
`flushAutosave` on a one-second debounce, a tab switch and `beforeunload`. A
model the emitter refuses to write leaves the last good autosave where it was
and says so on the console. A browser whose autosave predates the model holds
HTML under `content` instead; `front/legacy-storage.js` converts it once at
load and records `mandy-storage-version`.

**The exports start from the model.** The editable export carries its document
as markdown in `<script type="text/markdown" id="app-document">`, and the
static, PDF and Word exports clone the editor through `modelExportClone`, which
strips the renderer's view markup (caret stops, filler `<br>`s, block ids).

The `#editor` div in `index.html` ships **empty**. The welcome document is
[front/welcome.md](../../front/welcome.md), fetched and loaded by `app.js` when
there is no stored document to restore. Edit the markdown, not the markup — and
`welcome.md` is a shell asset, so it needs its `sw.js` entry to survive
offline.

**There are no Mermaid diagrams** (removed 2026-10-01). A ` ```mermaid ` fence
is an ordinary code block, shown as its source. What remains is the conversion
of a diagram drawn before then and still in an old HTML autosave: the `mermaid`
Turndown rule in `legacy-storage.js` turns the wrapper back into its fence.

## Maths

Maths is the one construct whose rendering destroys its source, and the model
sidesteps that by never reading the rendering: an equation is an atom in the
model, holding its TeX. On screen:

- **`<span data-math>`** wraps what markdown-parser.js's `math` rule writes, so
  an equation is one node — one character in the model's offset space — before
  and after MathJax runs.
- **`modelRender` and `modelRerenderBlock` hand what they built to
  `renderAfterModel`** in `renderers.js`, through `modelDecorate`, after the
  build and before the selection is applied. It typesets what each render
  built, and puts back a cached copy of an equation it has typeset before, by
  source, synchronously, before anything is awaited — so a render never paints
  a frame of TeX.
- **`stampLatexSource`** copies the TeX onto each `<mjx-container>` as
  `data-tex` / `data-display` while MathJax still knows it. The cache, the
  clipboard, the PDF and Word exports' pictures of equations and the `mathjax`
  Turndown rule (for an equation pasted back) all read it. An existing stamp is
  never overwritten, because MathJax re-typesets already-rendered maths in an
  exported document and reports MathML the second time.
- **A stamped container is `contenteditable="false"`**, with its wrapper. Left
  editable, Firefox walked the caret into MathJax's own elements and letters
  typed there vanished. An equation at a line's edge gets a caret stop from the
  DOM builder (`modelPlaceStops`), which every walk counts as nothing and a
  save drops.

On the way *in*, markdown-it has no notion of maths, so without a rule of its
own `$…$` passes through every inline rule: `\{` and `\}` resolve as escapes
and `$x = a*b*c$` comes back italicised. `mathSpan` and the `math` rule in
[markdown-parser.js](../../front/markdown-parser.js) claim the span ahead of
the `escape` rule. The rule runs before `backticks` in the chain but
positionally after it, so `` `$HOME` `` is still code; and it decides
equation-versus-price on two heuristics — an opening `$` is never followed by
whitespace, a closing one never by a digit — which `hasMathSpan` in
`markdown-style.js` repeats, so the line wrapper and the parser cannot disagree
about what is an equation. **A code span binds tighter than an equation**:
scanning for its closer, `mathSpan` skips a code span whole (`codeSpanEnd`,
which closes on the next run of the same length, backslashes escaping nothing),
so `` $5 `x$` y `` and `` It costs $5 to set `$PATH` `` are a price and a code
span rather than an equation from the price into the code. The cost, chosen:
an equation holding a lone backtick, `` $f`(x)$ ``, loses to a code span when
a backtick follows later in the paragraph. `modelMathCandidates` scans typed,
literal text, where a backtick is a character, and passes `literal` to skip
the rule. `hasMathSpan` does not repeat that rule, on purpose: it
only stops the wrapper wrapping a line, and calling such a line maths errs
toward leaving it alone. Display maths broken across a blank line is not
handled, and need not be: a blank line inside `$$…$$` is an error in TeX
itself.

**An equation can be typed.** `$x^2$` typed into a paragraph stays literal
until the caret leaves it, then converts, judged by `mathSpan` — the parser's
own function — so typing and reopening cannot disagree. The decision waits for
the character after the closing `$`: `mathSpan` says no to a closing `$`
followed by a digit, and at the end of the text it cannot see one coming, so
`$5 and $` must wait to see whether `10` follows. A span therefore converts on
the next character typed (not a digit), on Enter, or when the caret leaves by
any other route (`selectionchange`) — never on the closing `$` itself. The
conversion is its own undo step and an undone one stays text, and Backspace
into an equation reveals its source (`modelMathReveal`) instead of deleting the
atom. Without this, typed text being literal by design, a typed `$x^2$` would
be written to the file as `\$x^2$` and there would be no way to make an
equation in the editor. **It is on probation**: maths came with the fork and is
not why the project exists, and docs/REWRITE.md (slice 7, step 10) records the
tripwire agreed in advance — more than two rounds of fixes from its hand runs,
or a fix that has to reach into the input layer's routing, and removing maths
is proposed instead of the next fix. Two rounds are spent.

## The model

[model.js](../../front/model.js) is the document. Everything down to the
renderer is pure string and token work, which is what lets the `model` suite
drive it with no DOM anywhere; the renderer's own DOM half is the exception,
and "The renderer" below says how it is watched instead.

`modelParse(markdown, md)` returns `{ prefix, blocks }`, and the invariant that
makes the rest work is that **every character of the input is in exactly one of
`prefix`, a block's `source`, or a block's `separator`**. `modelSerialise`
concatenates them, so an unedited document comes back byte-identical *because
nothing ever threw the bytes away* — not because a restore pass got most of them
back. That is the inversion the whole rewrite was for. (One exception: an empty
paragraph read back from an extra blank line holds one line end more than the
file, and the joiner writes it back without — see "A block that emits nothing"
under Structure, below.) Two identical paragraphs cannot be confused for one
another by a source span, which is what the old core's content-keyed restore
(`indexMarkdownBlocks`, now in `legacy-storage.js`) could not say.

The decisions in its structure:

- **The parser is injected, never reached for.** `modelParse` takes the
  markdown-it instance as an argument. Both callers configure it the same way,
  through `configureMarkdownParser` in
  [markdown-parser.js](../../front/markdown-parser.js): the app hands over the
  CDN instance it builds, the suite the `npm:` one, and both carry the `math`
  and `referenceAwareLink` rules. A module that fetched its own parser could
  not be tested without a browser — and a suite parsing with a *bare* instance
  is the same hole one step along, since it would report full marks on
  constructs the app never hands it.
- **`modelTouch` is the only door to `source = null`, and it walks up.** That
  assignment *is* the contract with D1: a path that changes a block's content
  without going through it leaves the file's old bytes on disk under new
  content, and the document looks right on screen either way. The walk is the
  same rule one level out — a container still holding its `source` is emitted
  from those bytes and never asked about its children, so an edited item under
  an untouched list would re-emit into nothing. It clears the whole chain
  rather than stopping at the first ancestor already cleared, because a stop
  condition is a second rule about when an ancestor may keep its bytes and
  there is no such case. The price is the `parent` link that makes it possible:
  **the model is cyclic and not `JSON.stringify`-able**, which is cheaper than
  searching the tree for a parent on every keystroke.
- **Blocks come from top-level tokens' `map`, which is a source span for free.**
  A block's `source` is the exact bytes and no trailing newline; the newline
  that ends its last line belongs to the separator, or every block would carry
  one and the two could not be told apart when a block is re-emitted.
- **A container's `map` runs into the blank line after it**, so trailing blanks
  are handed back to the separator. Without that an edited list loses or doubles
  that line depending on which side of the seam the emitter believed it was on.
- **Reference definitions are ordinary blocks.** markdown-it consumes a
  `[label]: url` line and emits no token, so a definition has no DOM node to
  survive on — which is why the old core collected them all at the end of the
  file regardless of where the author put them. Here such a line is a block of
  kind `gap` in its own position, rendered to nothing, and a definition wrapped
  onto a second line is only a taller one.
- **A container holds children that tile its own bytes.** A list holds its
  items, an item the blocks inside it, a quote its paragraphs, a table its
  head, body and rows — with the row as the floor for bytes, because `td_open`
  carries no `map` (cells are below). The same invariant one level down:
  `leading` plus every child's `source` and `separator` is the parent's
  `source`, so a child's source is its lines whole and carries its own marker.
  Serialisation recurses with them: a block whose `source` is null and which
  has children emits its children instead of calling the emitter, so an edited
  child re-emits and **no sibling is ever re-serialised**. A list as one block
  would be the unmergeable diff D1 exists to prevent: `docs/TODO.md` was 708
  lines and sixteen top-level blocks when this was measured on 2026-09-12, the
  largest 239 lines, so editing one item would have rewritten a third of the
  file — worse than the old core's restore layer, whose `markdownSegments`
  split on list markers for exactly this reason. With children, five deep on
  that file, editing its first bullet asks the emitter for a 10-line paragraph,
  and a bullet five blocks down costs one emitter call.
  **The metric is the suite's, not a human's**: editing the worst block in the
  oracle's copy of `docs/TODO.md` rewrites a handful of its lines, and every
  block the suite drives rewrites exactly itself when edited one at a time. The
  figures are in the labels.
- **Every item carries its own marker and continuation indent**, recorded at
  parse by `modelItemPrefix`, because the emitter has to write both back and
  re-reading them at emit time would be a second place that can disagree. The
  indent is **read off the item's own continuation line** and only derived from
  the marker where there is no such line: deriving alone turns the marker
  `"-\t"` into the indent `" \t"` where the file continues under a bare `"\t"`
  — the same column, different bytes, and an edited item written back under an
  indent its author never used. **An item opened on its parent item's line**
  (`- - b`, `1. - b`, `- > - b`) is recorded with the marker and indent
  of the line's first item, not its own; `modelItemColumn` reads its column
  off the line instead — the opener its first leaf recorded
  (`leadingAffix`), walked one container at a time, a quote starting a
  frame of its own — and gives every item's column in the frame of its
  innermost quote. Not every reader of an item's indent asks it yet
  (tasks/item-column-opened-on-line.md).
- **A blockquote's `> ` chain is recorded the same way, per line.**
  `modelQuotePrefix` fills `quotePrefixes`, one string per line of a block's
  source. Per line rather than per block, because a lazy continuation carries no
  `>` at all and a quote can start indented, so one prefix for the whole block
  would write bytes the author never used. Depth is the number of quote
  containers a block is inside, so a block records the chain of the quotes it is
  *in* and never its own — a quote is a container and re-emits from its
  children. Recording at parse, rather than stripping the chain at emit time, is
  measured: `tests/fixtures/torture.md` shows `modelItemPrefix` returning null
  for every list item inside a quote when the chain is not already claimed,
  because the marker it looks for sits behind a `> `, so an emit-time strip
  would reach for something parse had already lost. With the chain claimed
  first, an item behind a `> ` is an ordinary item. **A level's `>` is read
  at any indent** (tasks/quote-under-nested-item.md), the indent of the item
  the quote sits in included: the chain is asked only of lines markdown-it
  placed inside the quote, and markdown-it continues an open quote on any
  line whose first non-blank is a `>`, however far in. With CommonMark's
  three spaces, a quote under a nested item, four columns in, recorded no
  chain, the items inside it no marker, and the first character typed there
  made the document impossible to save.
- **A quote that opens its item records its first line's chain as the item's
  other lines carry it** (TODO 1.18). In `- > one` the marker comes before the
  `>`, so the chain read off that line is nothing, and every block made beside
  it would copy that. `modelItemQuoteOpening` records `  > ` there instead, and
  `modelOpeningChain` has the emitter write the item's marker in place of the
  indent on the line the item opens on, as an item's own marker is written by
  whichever block comes first. An empty paragraph writes nothing, except the
  one on that line, which writes the bare `- >`: it is the item's first line,
  as an item's own empty first paragraph is its bare `-`, and without it the
  marker went with it and the quote reopened outside the list.
  **What follows a bare `-` in its item is joined to it by one line ending**
  (`modelIsBareMarker`, in `modelJoinBlocks`): a marker alone on its line
  then a blank line is an item that ends there, so Enter at the end of a
  loose item's first paragraph, which makes a new item holding the empty
  paragraph and the rest, wrote the rest outside the list. `-` then `  b` is
  one item holding `b`. Inside a quote the blank `>` lines there are a `gap`
  block of their own or lead the next one, a reference definition being a
  `gap` too, so after a bare marker a gap's leading blank `>` lines are
  dropped and the rest of it is written. A bare marker is judged on what was
  written — the item's first block whose bytes are list markers and quotes
  alone, as many as an item opening its parent item carries (`- -`) — so
  it is exactly what the emitter wrote bare: an empty paragraph, or one
  holding only a dropped break, and not a link with no text.
- **A heading's spelling is recorded too, and it is the model's one suffix.**
  `level` says nothing about how the heading was written — `# T`, `# T #` and
  `T` over `=====` are all level 1, and `======` and `===` are the same heading
  in different bytes — so `modelHeadingShape` records `{ open, close,
  underline }`. Everything else markdown-it strips sits in *front* of the
  content; a closing hash run and a setext underline sit behind it, which is
  why the only blocks in the oracle whose source is not a per-line prefix plus
  their inline source are headings. The branch is taken on the parser's own
  `markup` rather than on a line count, and the result is checked against
  `inline.content` rather than trusted: a shape that does not line up is null,
  so the emitter has nothing to work from instead of the model inventing a
  spelling. **A heading directly inside a list item is read with the item's
  prefix taken off** (`modelItemHeadingShape`, TODO 1.17), and the emitter
  writes its marker or indent from the item, as it does a paragraph's — so
  whatever moves the item moves the heading. One whose lines do not fit the
  prefix keeps a shape marked `absolute`. `- - # h` is still null; `- > # h`
  has a shape (TODO 1.18).
- **A block's inline content is a tree, folded on `nesting` alone.** markdown-it
  hands inline content over flat, with `+1`/`-1`/`0` on each token, and
  `modelInlines` folds that back into the tree the markup describes — which is
  what an edited block is re-emitted from and what the format commands act on.
  Switching on `nesting` rather than on a list of mark kinds is the same rule
  the block tiler follows one level up: a construct this file has never heard
  of still nests correctly, and `MODEL_INLINE_KINDS` only names it. Three
  things it keeps. **A mark carries the delimiter as written** — `_a_` and
  `*a*` are both em and are told apart on the node, where `sniffMarkdownStyle`
  can only guess once per document; the oracle files spell every mark both
  ways, so this is measured rather than theoretical. **The token stays on the
  node**, because a link's href, title and `data-ref-label` stamp and an
  image's `src` are already on it, and re-deriving them from the source would be
  a second parser free to disagree with the first. **An image is one node
  rather than its alt text**, as the offset rule below needs. The one thing the
  fold drops is a zero-length text token, of which markdown-it leaves one
  either side of every mark it converts, and the oracle holds several hundred:
  they hold no bytes, and a position inside one cannot be told from a position
  beside it. The suite checks that omission as an omission — every token not in
  the tree is an empty text token, and everything else is there exactly once,
  in order.
- **A position in a block is an offset into the text that tree renders**:
  `modelInlineText`, `modelInlineOffset`, `modelInlineAt`. A code span's content
  counts and its backticks do not; a mark's delimiters are zero-width; a break
  is one character and that character is a newline; an image and an equation
  are one `￼` each, because what the reader sees is not the characters the
  model holds and counting the TeX would put the model's offsets and the DOM's
  out of step. **Characters means UTF-16 code units**, since a DOM `Range`
  counts those and mapping to one is the whole purpose. **A position at a
  boundary belongs to the node that *ends* there** (`remaining <= length`), out
  of range clamps to the end, and a node from another tree gets null rather
  than a 0 — the rule the old core's caret code (`undoLocateOffset`) used, kept
  so the caret behaves as it always did. `modelInlineAt` hands back the mark
  chain as `path`, which is how the tree answers what marks a position carries.
- **`leadingAffix` is everything markdown-it took off the first line, recorded
  whole.** A paragraph indented one to three spaces is still a paragraph and
  has that indent stripped off `inline.content` exactly as a list marker is, so
  without it an edited one comes back flush left, silently — and every check
  passed over that, because no paragraph in the oracle is indented. Whole
  rather than named because the pieces worth naming already are: the emitter
  subtracts the item prefix it is putting back and keeps the remainder, which
  is one subtraction in one place instead of a second derivation at parse.
  Verified against `inline.content`, and a null is a shape the emitter refuses
  on.

### The emitter

- **An edited leaf is put back together out of the affixes, not written from a
  house style.** `modelEmitLeaf` composes `modelInlineSource` for the content —
  which reconstructs an untouched inline tree byte for byte — and then, per
  line, the quote chain, the item marker or continuation indent, and for a
  heading its `open` and its closing run or setext underline. **The affixes are
  absolute**, so only the *nearest* item ancestor contributes: a child's source
  is its lines whole, so a nested item's marker already carries every outer
  indent, and stacking them reproduced 707 of the oracle's 861 inline-bearing
  leaves instead of all of them. Two suppressions follow from the same fact —
  an affix recorded from its own column 0 has already claimed the item's
  indent, so a quote *inside* a bullet and a heading inside one each take no
  item affix. It refuses rather than guesses, and each refusal is a `null`
  something recorded on purpose: a leaf with no inline tree (a fence, indented
  code, a rule, a gap — their content *is* source and is edited as source), a
  heading whose shape did not line up, an item whose marker was never found.
- **The emitter is handed the document, and that is what a reference link
  costs.** `modelRebuildTail` writes `[text][label]` off the `data-ref-label`
  stamp for a link a command built or changed, and whether that label still
  resolves is a question about the whole document — so
  `modelReferenceLabels(doc, md)` searches it, and a label nobody defines any
  more falls back to the inline form instead of a reference that renders as
  literal text. It searches **every leaf with no inline tree**, not the `gap`
  blocks: `> [b]: u` is a quote whose only content is the definition, so it has
  no children and is a childless leaf, and a scan of the gaps misses it. And it
  asks **`md.parse`**, whose `env.references` is markdown-it's own record —
  which is what makes a definition **wrapped onto a second line** count, where
  the old core's single-line regex could not see one at all. The scan is lazy,
  at most once per emitted block and never cached across blocks, since an edit
  to a definition is exactly what a cache would go stale on. Handed no document
  it keeps the stamp's spelling: a caller not given the means to answer should
  not materialise a possibly stale href on a guess. **A reference *image* is
  the one thing this cannot reach** — `referenceAwareLink` replaces
  markdown-it's `link` rule and nothing else, so an image carries no stamp; an
  untouched one round-trips on its recorded tail and a rebuilt one comes back
  inline.
- **Every typed delimiter is judged against the whole block, not its own
  leaf.** `modelEscapeText` escapes fresh text one leaf at a time, and
  markdown pairs and cancels delimiters across the whole paragraph: `$` typed
  inside `**b**` and another after it save as `a **b$** c$`, an equation
  swallowing the closer; backticks in the same places make a code span; `**`
  typed at the start of a bold word writes `****bold`; a backslash typed at
  the end of `*em*` escapes its closer. So `modelInlineSource` records where
  fresh text lands, and `modelEscapeStrayDelimiters` judges every unescaped
  character there that can be syntax — `*`, `_`, `~`, backticks, `$`, `\`,
  `[`, `]`, `!`, `<`, `&` — asking the real parser. The target is the block
  parsed with every candidate escaped, which is what the tree holds, since
  typed text is literal. A block that already parses to it is written as it
  stands, for two parses; one that does not starts from every candidate
  escaped, right by construction, and takes escapes back a group at a time,
  right to left, halving a group that changes the meaning, then tries each
  escape left with its escaped neighbour, so a typed `[x]` inside a link stays
  bare. Prose holds hundreds of harmless candidates and a few that matter, and
  asking about groups finds the few in a few dozen parses. The parse knows the
  document's reference definitions (`defines.labels`), so a bracket that would
  make or break a `[text][label]` link is judged too. A run of `*`, `_`,
  `~` or backticks typed together is one candidate, since each is read as one
  delimiter run and escaping part of one frees the rest; a backslash is
  escaped by doubling it. Only fresh bytes are candidates, so an untouched
  leaf keeps its `raw` (D1); a leaf that was edited is fresh as a whole, so an
  older character in it can be the one escaped. Every caller of
  `modelInlineSource` gets the pass — the save path, the drag fragment, table
  cells and the format commands' readback. A digit typed straight after an
  equation, `$x$5`, which no backslash fixes, is the next item's.
- **A digit straight after an inline equation is written as its character
  reference**, `$x$&#53;`: a closing `$` before a digit is the parser's price
  rule, so `$x$5` would reopen as prose. `modelDigitAfterMath` replaces that
  one digit once the block is written and cuts it out of the fresh ranges, so
  the whole-block pass never takes its `&` for a typed one; the reference
  reads back as the digit. The reference ends in `;`, so where marks close
  straight after it and a character the parser counts as neither whitespace
  nor punctuation follows them, that character is written as a reference
  too, `*$x$&#50;*&#98;`, or the closer could not close
  (tasks/digit-after-equation.md).
- **A mark's delimiters are written where they can flank.** No backslash
  makes a delimiter open or close, so the emitter itself keeps them readable
  when text is typed at a mark's edge: whitespace and line breaks at a mark's
  inner edges are written outside its delimiters, through nested marks
  (`modelPeelMarkEdge`), so a space typed at the end of `**b**` saves as
  `**b** `; and an `_` mark that a letter or digit reaches on both sides of an
  edge is written with `*` once the whole block is written
  (`modelRespellMarks`, `modelMarkSpelling`'s rule), and two marks of one
  kind whose delimiters then touch in the same character are written as one,
  since `*a**b*` closes neither: `modelJoinMarks` joins them in a copy of the
  tree and the block is written again until nothing touches, so marks inside
  them brought together are joined too. The tree is not changed,
  so the caret stays inside the mark and the next word typed is in it too;
  the space reads back outside the mark, which no one can see (D3) for bold
  and italic. A strike or a link over a space does show, so `modelClearEdges`
  draws and compares those two as they are written, a link's edge space being
  written outside it too, unless the file itself wrote it inside and the
  link's text is unedited (`modelHangs`). Before a softbreak no more than one
  space is written, since two are a hard break. The write check leaves out the
  spaces no one sees, bold or italic over a space and spaces beside a line
  break, and `modelInlineSignature`, the judge of format and link commands, is
  that same comparison
  (tasks/struck-edge-space.md). Open, in
  tasks/typed-flanking-marks.md: a delimiter with a letter outside it and
  punctuation inside — typed (`w*e.*w`) or another mark's delimiter
  (`z~~*b*~~`) — which no delimiter can spell.
- **Text inside an autolink is literal, both ways.** Inside `<…>` a
  backslash escapes nothing, and the parser hands back the address with its
  percent-escapes and a punycode host decoded, so neither the escape scan nor
  the escaping above applies there. At parse the text leaf's `raw` is the
  bytes up to the closing `>`, whole, while its `content` is the decoded
  text the caret walks; the two may differ in length because `raw` is only
  ever written back whole. The leaf also keeps that spelling, with the text
  it decoded to, as `spelling`, which an edit does not clear. An edited one
  is written by `modelAutolinkText`: what is unchanged at either end from its
  recorded bytes, cut where a raw prefix decodes to a prefix of the old text
  — found by halving, so tried only where a longer prefix decodes to longer
  text: where a character starts, and inside the host at a label's edge,
  punycode decoding a label at a time — and the edited middle literally, but for a space, a control character, `<`
  and `>`, which would end the autolink and are percent-encoded instead,
  decoding back to the same character. The whole is read back by the
  parser, and written afresh unless it is an autolink holding the text.
  It is never a candidate for the whole-block pass. A link command that
  unlinks an autolink or gives it another address clears the text's `raw`
  and `spelling`, since those bytes were spelled for inside `<…>` — after
  refusing a command that changes nothing, never before. Open, in
  tasks/autolink-literal-text.md: text typed so that the address can no
  longer be an autolink at all — into its scheme, or a character an email
  address cannot hold.
- **An edited autolink's address follows its text** (`modelFollowAutolinks`,
  first thing in `modelRender` and `modelRerenderBlock`): the address is the one
  the parser reads from what a save would write. The link is never taken away
  for what is typed, since an address is typed a key at a time through states
  that are none; until the parser reads one again the last address holds.
  Enter and Shift+Enter mark both halves of an autolink they cut (`cut`), and a
  half that is no address becomes the text it shows. A paste or a drop splits one
  unmarked, so its halves stay links, and the save warns where one is no address.
- **Re-wrapping is applied to one block.** `modelEmitLeaf` takes a width and
  hands each over-long composed line to `wrapMarkdownLine` — **with the
  prefixes it recorded at parse rather than letting the wrapper read them back
  off the line**, which is that function's third argument (`wrapMarkdownPrefixes`
  is its default). The difference is the tab: derived, the marker `"-\t"`
  continues under two spaces, the same column in different bytes, on 1 item in
  343 across the oracle. Most of the value is in what is *not* wrapped — never
  a heading (a wrap turns its tail into a paragraph, and a `#` scan cannot see
  a setext one), never a line carrying maths, and never a line already inside
  the width, because `inline.content` keeps the author's own breaks so only a
  line the edit made too long is touched. A width of 0 is a real answer meaning
  *this file is not hard-wrapped*, and `README.md` is one. This is why
  `model.js` loads **after** `markdown-style.js`: it calls `wrapMarkdownLine`
  and `hasMathSpan` rather than carrying a second copy of either.

### The renderer

`modelRenderBlock` is a block's HTML out of markdown-it's own renderer,
`modelRender` builds `#editor`'s children from it, and `modelRerenderBlock`
replaces one subtree. The decisions in it:

- **Never a hand-written HTML emitter.** Everything goes through `md.renderer`,
  so the output is what `md.render` produces, as the old core's
  `markdownToHtml` did — which is what keeps
  `outline.js`'s observer, `headingAnchors`, the format bar's geometry, the
  static export's clone and `renderers.js` reading the DOM they expect. A
  second renderer would be a second thing free to disagree with the parser,
  which is the mistake `modelInlines` already refuses to make by keeping the
  token on the node.
- **A block is rendered with the token that precedes it**, when that token is
  hidden, which is the one thing a block's own slice does not carry. markdown-it
  opens a block-level tag on a new line when the token before it is hidden — the
  tight list item `<li>Walk the transect.\n<ol>` — and prepending costs nothing
  because a hidden token renders to the empty string by markdown-it's own rule.
  Without it, `tests/fixtures/torture.md` is the one oracle file whose blocks do
  not concatenate to `md.render` of itself. That equality, over the oracle
  files, is the renderer's instrument, and it needs no DOM at all.
- **Identity is a minted id on `data-block`, never an index path and never
  `id`.** A path goes stale on every splice and the input layer splices
  constantly; `id` is what `headingAnchors` stamps on the static export's clone
  and the two must not collide. The counter is on the document, so a block the
  editor creates takes the next one, and none is ever reused.
- **A block owns an element only when its rendering is exactly one**,
  whitespace aside. markdown-it hides a tight list item's paragraph, so it
  renders to bare text with nothing to stamp — and **the re-render unit is
  therefore the nearest ancestor that does own one**, which for such a
  paragraph is its `<li>`. That is not a heuristic: replacing an element with a
  block's rendering is correct exactly when that rendering *is* the element.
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
- **A block's rendering is trimmed to its own text, not `trim()`ed.** The trim
  strips markdown-it's pretty-printing, which is right exactly while a block's
  rendering begins and ends with a tag — and markdown-it **hides a tight list
  item's paragraph**, so that block renders as bare text whose edges are its
  content. Delete a bullet's last word and the model keeps the space before it,
  correctly, and a `trim()` eats it in all three engines. `modelTrimRendering`
  keeps back exactly the edge whitespace the block's text has: not a heuristic
  but the invariant `modelVerifyRender` checks, applied where the markup is
  built. It covers a hidden paragraph ending in a hard break, too, whose final
  newline *is* the break's one character. **Only a block that renders bare
  keeps its edge whitespace** (`modelRendersBare`): a paragraph being typed
  ends in a space after every word, and keeping that held markdown-it's line
  end back outside its `</p>` — a text node beside it that no block owns, which
  Firefox copied as a blank line. The **file** gains no trailing whitespace,
  since markdown strips it on the next parse: the last composed line is trimmed
  on the way out, and only ever the last, because a hard break's two spaces are
  never on it.
- **No leaf may vanish on the way to the renderer.** A node the model builds
  has no parser token — correctly, as there is no parse behind it — and
  `modelInlineTokens`, which puts the tokens back in step with the tree, once
  dropped exactly those, so Shift+Enter put a newline in the model and no `<br>`
  on screen. The *markdown* was right throughout, because `modelEmitLeaf`
  composes from the tree and the node carries its own `raw`, which is why every
  check in the suite passed over it. Breaks are synthesised; **an atom with no
  token throws**, because an image's rendering *is* its `src`, alt and title
  and an equation's *is* its delimiters and TeX, so there is no honest way to
  make one here. Hence the rule: **a command that creates an image or an
  equation takes its token from the parser**, never hand-builds one.
- **A structural edit re-renders the whole document.** One block's re-render
  cannot express a block that was added or removed. Named rather than hidden —
  16.8ms on a 1,325-block document, about a frame, and rare next to a keystroke.

**`modelVerifyRender`** is a permanent assertion, off by default
(`modelVerifySetEnabled`): after a render, each block's atom-aware DOM text
against `modelBlockText` at every block that owns an element, so a block
holding maths is checked rather than skipped and one owning no element is
covered by its container. What it does not measure is a block bearing no
inline tree anywhere: a fence, a rule and a gap. A table's cells each have an
inline tree, so the verify covers them like any other block.

**`modelVerifyWrite(doc, md, written, width)`** is the other half: it writes
the document (or takes `written`), parses it back, and compares the two trees
as the sequence of leaves a reader sees — each with its numbered container
chain, its kind (a heading's level, a list's order and start, a cell's header
and alignment, a paragraph's tightness) and its content, character by
character with marks (as a set), link target and node kind, or a source block's token
content. It hands back the first leaf that differs, both sides, where they part and
the bytes read, or null. Unless handed the bytes it writes at `width`, 0 by
default, so a caller in the app passes the save's `markdownStyle.wrapWidth`.
Whitespace nobody can see is no difference (D3), and an empty paragraph the
file cannot hold is not compared — first or last at the top level or in a
quote, anywhere in a list item. It is stage 1 of
[tasks/write-read-back-check.md](../../tasks/write-read-back-check.md).
Behind the same `modelVerifySetEnabled`, `verifyDocumentWrite` in `app.js`
runs it after every editor `input` and in both load doors — not in
`modelRender`, which typing never reaches — on the bytes
`currentModelMarkdown()` writes, and logs `[model] write diverged from the
model` (stage 2). An `input` raised mid-composition is skipped. With the
verify off nothing is written or parsed.
The `write-fuzz` suite asks it of random edits made through the input layer
over the fixtures (stage 3; see [tests.md](tests.md)).

**The running app asks the same question, always on**, through
`modelWriteFirstDifference(doc, md, written, pass)` — stage 4, the warning
([documents.md](documents.md) says what the user sees). It walks the same
`modelWriteRecords` sequences as the verify but to the first pair that
differs and no further, since everything before it reads back right and
nothing after it is known once a merge or a split has put the two out of
step; and it takes a paragraph drawn tight and one drawn loose as the same,
since list spacing alone raises no message. Nor does what a code block cannot
show or hold: the last newline of its body, and blank lines at an indented
one's edge. `pass` lets the caller walk on
past a pair — the warning passes a paragraph whose message the user closed —
and is asked only where the pair is in step: in one container chain, with
the pair after it reading back whole, or both sequences ending there, or the
two of one length. The verify and its log lines are untouched by it. The
cost of the parse and walk alone, on the longest fixture, is printed by
`tests/browser/write-check-cost.spec.mjs` and recorded in the task file.

### The selection mapping

`(block, offset)` maps to a DOM position and back through `modelDomText`,
`modelDomOffset` and `modelDomLocate`, which count a block's subtree by the
boundary rule above, plus two things a plain text walk would not know about.

- **Atoms.** `modelIsAtomNode` is the DOM half of `MODEL_ATOM_KINDS` and the
  two have to agree, or the directions disagree by the length of some TeX. An
  `<img>` contributes nothing to `textContent` and one character here; an
  equation is the `<span data-math>` above, one character whether or not
  MathJax has replaced its contents. A `<br>` is deliberately *not* an atom:
  measured, markdown-it renders a hard break as `<br>\n`, so the newline is the
  text node after it and the `<br>` is zero characters — which is also what
  makes the filler `<br>` cost nothing.
- **A block with no element of its own.** markdown-it hides a tight list item's
  paragraph, so it has none — and most of this repo's documents are tight
  lists, so this is not an edge. It is addressed through the nearest ancestor
  that owns one, shifted by the text of the siblings in front of it, which
  works because **a container's text is its children's concatenated**: the
  tiling invariant one more level down, in text rather than in bytes.
  `modelBlockText` is that recursion.

`modelApplySelection` and `modelReadSelection` are the two ends in the
browser's own terms, and `modelRender` / `modelRerenderBlock` take a selection
to apply, because **nothing holds a `Range` across a render** — every node the
old one pointed at has just been thrown away.

**An uneditable island is not a caret barrier.** Measured by hand in all three
engines on 2026-09-21, an engine keeping the caret out of a
`contenteditable="false"` subtree is Blink's behaviour and nobody else's:
Gecko and WebKit let the caret in. So nothing relies on `contenteditable="false"`
to refuse an edit; the model refuses it, and the attribute is there for what
the engine would otherwise do inside (MathJax's elements, above).

## The input layer

[model-input.js](../../front/model-input.js) is its own file because it is an
event layer rather than the model. `beforeinput` fires on the editable root
*before* the engine mutates anything, so the handler **cancels every one of
them, handled or not**, and the DOM can then only change through `modelRender`.
That is D4's treatment reversed, and it is the one line the whole design rests
on: an `inputType` nobody has heard of is a keystroke that does nothing, rather
than one the engine gets to act on behind the model's back.

**Every edit ends by dispatching a synthetic `input`**, because
`preventDefault()` means the engine will not — and autosave, the dirty flag,
the outline and the undo stack all hang off exactly that.

### Text

`insertText`, `insertReplacementText` and the delete types. The delete-word and
delete-content types are **one implementation**, because the engine has
already decided what a word is and says so in `getTargetRanges()` — which is
also why "a deletion whose target range spans two blocks is a merge" falls out
rather than being special-cased.

Text over a selection that spans blocks is that merge and then the text where it
closed, drawn as a whole document (`modelInputWriteAcross`), and what the merge
refuses is refused, as is text across the cells of one table. A selection between
two blocks with no text in common to join — code, a cell, a rule, an empty item —
is not a merge (`modelInputDeleteApart`): each end keeps what was not selected, a
block or a table selected whole goes, and where the first one goes an empty
paragraph takes its place. It runs only for a selection somebody made, never for
the range a bare caret's Backspace reports. Two blocks it brings together get a
blank line where a line end alone would let the file read them as one
(`modelInputPart`). A selection of whole blocks
that ends at the start of the next, which is a triple-click in Chromium and
WebKit, leaves the next one out of it (`modelInputReplaced`), for text and a
paste alike, and takes the blocks before it whole, whatever their kind. A table
a deletion runs across goes as one block, not cell by cell. A composition that begins over such a selection has the document
drawn again as the model holds it when it ends, and its text goes in the same way,
since the engine has by then joined the blocks' elements in its own fashion.

`modelInlineSplice` is the mutation on the tree, and the contract it keeps is
`modelInlineSource`'s: every leaf emits `raw ?? <rebuilt from content>`, so an
edit sets `content` and **clears `raw`** — `modelTouch`'s rule one level down,
meaning the same thing. Then:

- **Text typed at a mark's edge goes inside when the caret was inside**, and
  that needs no code: `modelInlineAt`'s boundary rule already puts a position
  at the node that *ends* there, so the caret after `**bold**` is in the mark
  and the one before it is not.
- **An atom is all or nothing.** One character each, so a range covers one
  whole or not at all — there is no partial overlap to define.
- **U+00A0 is normalised once, at the boundary** (`modelNormaliseTyped`), which
  closes TODO 1.4 by construction. Its other half needs nothing: the browser
  cannot rewrite a trailing space behind our back when it is not the one
  writing.
- **`modelInlineTokens` puts the tokens back in step with the tree**, and
  without it an edited block does not render at all — the renderer goes
  through markdown-it over the block's *tokens* and an edit changes the *tree*.
  The tokens the tree carries on its nodes are what it hands back. Re-parsing
  the emitted source is the alternative and is worse: a reference link's
  source is `[text][label]`, and resolving it needs the whole document's
  definitions in the parser's env.
- **A text edit that carries no text is refused, not treated as a deletion.**
  Safari's `insertReplacementText` has `data` null and its text in
  `dataTransfer`, where the specification puts it for that type. Reading `data`
  alone turned the accent popup into a Backspace that erased the letter.
- **Typed text holding a line ending lands as Paste without formatting lands
  it** (`modelInputLandLines`, then `modelInputPlainText`, which Paste without
  formatting shares): soft breaks between lines, a paragraph at a blank line,
  one line in a cell, never parsed, and unmarked — the caret's marks and a
  pending one are not applied, as they are not to a paste. Spliced as it
  stood, the newline sat inside a text node, which no markdown can write, and
  every save threw. In a fence it is source and goes in as written, with each
  CR made a newline. Chromium and WebKit hand a string inserted whole to
  `beforeinput` as one `insertText`; Firefox commits it as a composition, so
  `compositionend` takes the same route. Which real input sends one —
  dictation, a text replacement — is not measured.
- **An edit that rewrites what was just typed joins its undo step.** The macOS
  press-and-hold accent types the vowel as a keystroke, waits on the popup well
  past the coalescing window, then replaces it — so one Ctrl+Z took back the
  accent and left a bare vowel nobody typed. `undoJoin()` merges the next edit
  whatever its type and timing, and `modelInputRevises` decides when to call
  it: **the edit's range sits inside what the last keystroke typed and ends
  where it ended**, recorded in model coordinates and cleared by any other
  edit. Measured on `front/input-check.html`: Firefox replaces the vowel with
  an `insertText` over it, Safari with an `insertReplacementText` over it. Two
  guesses came first and both were wrong — a composition (neither engine starts
  one), and *a range while the selection is collapsed* (failed in Firefox, most
  likely because macOS marks the vowel while the popup is up) — which is why
  the rule reads the model rather than the selection. The composition hook is
  kept for an engine that does it. The join is set only after the splice
  succeeds, so a refused edit cannot leave one standing.

**Composition is decided rather than discovered.** `insertCompositionText`
cannot be cancelled, so from `compositionstart` to `compositionend` the engine
owns the one text node under the caret and **nothing re-renders** — a render
during composition takes that node away from the IME, which is how CJK input
breaks outright. On `compositionend` the block's DOM text is diffed against the
model's and the difference applied as one edit, which is also one undo step for
one composed word. In a code block the model's side is its source body,
`modelSourceText`, which is what its `<pre>` draws, and the difference goes to
`modelSourceSplice`; read as inline text, a code block's was `""`, and every
composition in one was refused. A refused composition draws its block again
as the model holds it, since the composed text is on screen with nothing
under it, and announces nothing.

### Structure

The edits that change how many blocks there are, and the ones that act on a
block with no inline tree:

- **What Enter splits is the block, and then its container when that container
  is an item.** So Enter in a top-level paragraph makes a paragraph, Enter in a
  quoted paragraph makes a second quoted paragraph — a quote is not an item,
  and the walk stops — and Enter in a bullet makes a bullet rather than two
  paragraphs inside one. At the end of a heading it opens a paragraph; anywhere
  else in a heading it splits into two headings of the same level, because the
  text after the caret is still heading text.
- **A new block's tokens come from the parser, never hand-built.** That is the
  twin of the rule that keeps `modelRenderBlock` honest — a fresh paragraph is
  `md.parse` of a one-character template with its inline children replaced,
  and everything else is cloned from the block it came from. Its affixes are
  **computed from its position rather than copied**, because a split's second
  half is never its item's first child and so takes the continuation indent
  where the original took the marker.
- **A block that emits nothing takes the separator before it with it.**
  `modelJoinBlocks` is both the document's fold and a container's, and this
  clause is what makes markdown's lack of an empty paragraph survivable: the
  model holds a block for the caret, the file has nothing to say about it, and
  an Enter nobody has typed into yet costs **zero bytes**. Nothing the parser
  produces emits empty, so an opened-and-saved file is untouched. **Two
  exceptions, both TODO 1.12 (D20):** an empty paragraph between two blocks at
  the top level is a gap the user can see, so it is written as one more blank
  line — and read back as one: `modelReadGaps` makes each extra blank line
  between two top-level blocks an empty paragraph, whose `source` is `""` and
  whose separator is an Enter's shape, a line end and then that line. **That
  one byte is the only place the top level does not tile its file**; nothing
  reads the top level but the joiner. And a quote keeps a gap too: there the
  blank line is a `>` line and a block of its own, kind `gap`, so
  `modelReadQuoteGaps` reads a run of them back and the joiner writes an empty
  paragraph between two of a quote's blocks as one more, and a quote's children
  stop tiling it at a gap by the same byte. At either end of the document or of
  a quote, and inside a list, which holds no gap, the zero-byte rule holds.
- **The list rules are model rules**, with no engine in them — Enter and
  Backspace on an empty item, and outdenting one. **Tab is bound on `keydown`**,
  since that is where Tab arrives; it is not an `inputType`. In a code block
  outside a list it indents (`modelIndentSource`), and Shift+Tab leaves the
  editor once there is no indent to take, so a keyboard is never held there.
  Anywhere else Tab leaves, passing over the code blocks that scroll, which
  Chromium and Firefox make stops of (`modelInputPassScrollers`).
- **The indent is absolute**, so an outdent shifts every marker and
  continuation indent beneath the item it moves — and a follower that comes
  across with it does not move at all, because it goes out one level and down
  one level at the same moment. Tabs stay tabs, as in `modelItemPrefix`.
  Tab, Shift+Tab and a join's carry all move a subtree through
  `modelShiftUnder`, which **moves a quote inside it by its chain**: the
  indent in front of the quote's `>`, in every recorded chain line and source
  line under it, and not the markers of the items inside, which count from
  the quote's own column. A code block under a quote the moved item is
  already inside moves behind that quote's `>` (`modelShiftAtLevel`, which
  rebuilds the indent in front of a quote's `>`, when it holds a tab, to the
  column it moves to, the tabs that still fit and then spaces, its stops
  counted from the line's start behind an outer `>` too), and a
  moved table's recorded line prefixes are dropped, so it is written from
  where it now stands. The list switch, renumbering and taking an item out
  of its list move through `modelShiftUnder` too. **A move that would
  carry a code block in a quote whose lines hold a tab in their indent
  does nothing** (`modelMoveCodeTabbed`, Erez's choice): past its
  container's column the indent is the code's text, and where the parser
  puts that column behind a `>` no count tried reproduced in every shape.
  Renumbering such an item keeps the old width: a narrower number is
  padded to it, in spaces up to four and leading zeros past them (zeros
  only for a marker alone on its line), and a wider one, or one the zeros
  would take past nine digits, is not written; a list it heads then starts
  at the number kept. A number whose pad holds a tab is kept the same way,
  tabbed code or not, unless the item is one line of text as written —
  a code span or a link's destination or title over two lines counts as
  two, the title read from the link's token where its tail is rebuilt
  (`modelInlineSpansLines`): the
  tab reaches its column by tab stop, which counting characters cannot
  follow.
- **An ordered list's numbers are written as read, except its first.** A
  new item takes the next number after the one above it, and siblings are
  never renumbered (`modelNextMarker`): CommonMark reads no number after the
  first. But the first is the list's start, and the screen numbers the list
  from its start, so every edit that gives a list a new head writes that
  head with the start (`modelRenumberHead`, the start read by
  `modelOrderedStart`, 0 included), keeping its indent, delimiter and pad:
  the head joined away, deleted or pruned (`modelRemoveBlock`), and a list
  cut in two by turning off numbering on an item or by Enter on an empty
  one, whose second half keeps the start the screen draws. **A new sublist
  starts at 1** (`modelRestartList`), whether Tab made it or an outdent
  carried an item's followers into it: it follows the item's paragraph on
  the next line, and only a `1.` may. A marker whose width changes moves
  its content indent and everything under it (`modelRenumberItem`), unless
  that indent was written wider than the marker and still is; an item
  whose marker stands alone on its line holds that line as a `gap`, which
  is rewritten in place, and an empty item is that line alone, written
  again from its quote chain and marker whenever the list code touches it
  (`modelTouchItem`: a removal's heir, a renumbered head, a switched list
  and the items a join moves), since there is nothing to compose it
  from.
- **A join leaves no item whose first paragraph it took.** When a paragraph
  a join or a deletion takes away opens an item that holds more — a nested
  list, a second paragraph — what it holds moves under the item the text
  joined (`modelJoinCarry`, `modelCarryRest`, `modelJoinCarried`, from
  `modelMergeBlocks` and from `modelInputDelete` for the paragraphs between
  a deletion's ends): to the end of the container holding the first
  paragraph, or ahead of the child holding the emptied item when that
  container holds it, shifted by the columns between the two content
  indents, and a list carried beside one it would read as one with joins
  it. An item whose first line is not its own cannot be written, since its
  marker goes with its paragraph, and what it held read back under the item
  above; the user chose on 2026-12-08 that the screen draws it there too.
  **The climb reaches every container the paragraph's line opens**, up to
  the outermost item on it (`- - b`, `- > b`, `- > - b`): an item on the way
  is dissolved, its other children carried as they are; a quote or a list
  on the way is carried whole with the child the line opens taken out of
  it, a quote's leading blank `>` lines dropped; a level holding only blank
  `>` lines carries nothing; and the outermost item is then removed whole
  (tasks/join-empties-line-opener.md), each block shifted by the columns
  between the joined item and the item it stood in (`modelItemColumn`). A
  quote chain is recorded, so nothing moves into or out of a quote: where
  the text above and the outermost item are in different quotes, on either
  side, what it holds goes one level out, where the item stood, when the
  item opens its list, and otherwise the join is refused; what an item
  inside a quote the line opens holds goes one level out inside that quote,
  where the item stood, and the quote carries it. A list carried without
  the line's item is written from its start, as any removal writes its new
  head; and what lands under a block it did not stand under before takes a
  blank line where it would otherwise read as part of it — a paragraph or
  indented code under a paragraph, a quote under a quote, a numbered list
  not starting at 1 under a paragraph. Two lists of a kind that a removal
  leaves side by side are merged (`modelPruneJoining`), since the file would
  reopen them as one. A deletion across blocks
  runs on a fork first, so a refusal at any step cuts nothing, and an item
  it takes whole, nested blocks and all, has nothing to carry and refuses
  nothing.
- **A fence and an indented code block are edited as source**, which is the
  second text space: offsets into the block's own body rather than into an
  inline tree. **Such a leaf keeps a `source`, and it is the new bytes**
  (`modelSourceSplice`) — `modelTouch` read inverted, and the honest shape
  rather than an exception, since the contract is that a block whose content
  changed must not re-emit its *old* bytes. The parser's own `content` is
  updated alongside, because that is what markdown-it's fence rule renders
  from. A gap renders to nothing and an `html_block`'s text is not its source,
  so neither is edited. **A line the edit did not touch is written as its own
  bytes**, matched from the block's start above the edit and from its end below;
  one it did keeps the prefix the file gave it, its quote's `>` and its indent.
  Where the code starts inside a tab that prefix is its columns, as spaces
  (`modelSplitTabPrefix`). A line the edit made, or a blank one, whose bytes do
  not say, takes its neighbour's, then the opening fence's, then the last the
  block had (`sourcePrefix`). **A blank line at an indented code block's edge is not
  written**, since the file cannot hold one there: `sourceUnwritten` counts those
  left out at its start, and the save warning passes over them.
- **`modelEnsureBlock` keeps somewhere for the caret to go.** A table as the
  last block would leave nowhere below it, so an empty paragraph is kept after
  one — free, because of the fold above — and nothing a key does in a cell
  leaves the table downwards. **Deleting everything leaves one empty paragraph
  block**, so there is never a filler paragraph belonging to no block.
- **A split trims the whitespace a markdown block cannot carry**, at the cut, on
  both sides and into marks. Not tidying: four leading spaces make the tail an
  **indented code block**, and a space before a closing `**` stops it being
  emphasis at all.
- **An ATX heading is one line, wherever content lands in it.** A written `#`
  heading ends at its first line ending, so a break in its tree would cut it
  there on the next open while the screen showed it whole. `modelOneLine`
  turns soft and hard breaks into spaces, one character for one so offsets
  hold; the text either side keeps its bytes, escapes and all. Recorded bytes that run over a line — an
  image's alt text, a link's or image's tail — are kept with a space for each
  line ending and nothing else changed, so an alt keeps its markup and a label
  its definition, and an inline link's or image's title takes the same space
  in its token (a reference's title is its definition's and is left alone); a code span's are dropped for a fresh write, and an
  equation's TeX takes a space for its newline. `modelSetHeading` asks it, and
  `modelHeadingOneLine` asks it for an ATX heading after a join
  (`modelMergeBlocks`) and after a block lands inline (`modelInsertBlocks`).
  A setext heading holds as many lines as it likes and keeps them.
- **Shift+Enter is taken at its keydown**, not from the `beforeinput` it
  raises, because WebKit raises `insertParagraph` for it in every block, where
  Chromium and Firefox raise `insertLineBreak` (measured under Playwright on
  2026-12-07, and in a cell on 2026-11-01). `modelInputLineBreak` is then the
  one route in every engine: a hard break in the document's spelling; a
  newline in a fence's body; nothing in a cell or an ATX heading, asked before
  a selection is deleted, or after a deletion that lands in one. A keydown an
  IME took (`keyCode` 229, which WebKit gives the key that commits, after
  `compositionend`) is left to the engine. An empty item or an empty quoted paragraph takes the
  break too, since leaving the list or the quote is Enter's rule and is not
  asked. An `insertLineBreak` that still arrives, from an engine's own menu or
  a mobile keyboard, goes the same way.

### Paste and drop

The one thing the model cannot produce for itself, and so the one place
Turndown converts somebody else's HTML on the way in. A drag needs the button
released after selecting and then a fresh press on the highlight, which is every
engine's behaviour and not this editor's.

- **A paste parses to a second document, and nothing in it is safe as it
  stands.** `modelParse` mints ids from 1, so every pasted block wears an id the
  target is already using, and `modelElementFor` is a `querySelector` — it would
  answer with whichever element it met first. And a pasted block's bytes were
  written flush left, so dropping them into a quote or a list item would write
  lines carrying no `> ` and no indent. `modelAdoptBlocks` re-mints every id and
  **clears every `source`**, letting the emitter compose the chain from the
  block it lands beside, the leading affix from its new position, and an item's
  marker shifted to the column its new container starts at. **A block inside a
  pasted quote keeps the chain it recorded, with the landing quote's prefix and
  column put in front** (TODO 1.15): a quote writes nothing itself, so that
  chain is the only record of its `>`. **A pasted heading needs nothing done**,
  being positional (TODO 1.17); only one marked `absolute` has the landing
  column put into its shape (TODO 1.16). What is under a pasted item moves as
  far as that item's content did.
- **Except a leaf with no inline tree, which keeps its bytes and has them
  moved.** A fence's content *is* source and the emitter refuses it outright,
  so clearing it would leave nothing able to write the fence back at all. Its
  lines are shifted and given the quote chain instead.
- **The splice rule is the conventional one**, written down because it is where
  pasting feels wrong when it is wrong: the block splits at the caret, the
  first pasted block merges into the head, the last into the tail, and whole
  blocks land between. A one-block paste is that with nothing in the middle and
  reduces to an inline splice. **A pasted container joins neither end** and
  sits between them.
- **Pasted blocks land as siblings of the block the caret was in.** Enter
  promotes to the nearest item; a paste does not, so three pasted paragraphs
  give one bullet holding three rather than three bullets. Nothing is lifted
  out of the container the caret was in, which is the direction worth being
  cowardly in.
- **A paste must not trim at the cut.** A split trims both edges because a
  markdown block cannot carry whitespace at its own edge — true of a split that
  *stays* split. A paste rejoins both sides around what it inserts, so that
  whitespace ends up mid-line where it is ordinary text, and trimming it ran
  two words together. `modelSplitLeaf` takes a `trim` flag, false for this one
  caller; the trim returns on the tail when nothing joined it.
- **A code block takes the clipboard's plain text, never parsed**, through
  `modelInputPlainText`, whichever paste is asked for, and `modelFenceOutgrow`
  lengthens a fence that a landed line would close. What is to land is worked
  out before the selection is deleted, and a drag is refused before its source
  is taken out, so a refusal loses nothing. A cell is the exception: it flattens
  what lands after the deletion, and may be left with nothing.
- **An empty item gets its paragraph before anything lands in it**
  (`modelInputFilled`), as it does for typing.
- **Plain text is never parsed.** A pasted `*foo*` becomes a text node whose
  `raw` is null, so `modelEmitLeaf` escapes it and it stays literal in the file
  rather than becoming emphasis on the next save. One line is an ordinary
  splice; several become paragraphs, with single newlines kept as softbreaks.
- **The `paste` and `drop` events rather than `beforeinput`.** Both fire first,
  both carry their data by specification, and cancelling either stops the
  insertion before an `insertFromPaste` is raised. `beforeinput` goes on
  cancelling those types anyway, so a browser that raised one without the event
  before it still changes nothing behind the model's back.
- **A drag that started inside the editor is a move, not a copy.** The engine
  raises `deleteByDrag` and `insertFromDrop` as a pair, both are cancelled, and
  doing only the insert would duplicate the text and leave the original
  standing — which looks like it worked. The source range is recorded at
  `dragstart` in model coordinates, the deletion runs first, and the drop
  offset moves back by what was taken out when the two are in the same block.
  A drag spanning two blocks, or dropped inside itself, does nothing.
- **What a drag moves lands as the text it was** (`modelDropBlocks`). The
  fragment is one block's inline text, and a piece of a line can start with
  what opens a block when it starts one — a continuation line's `[b]: v`, a
  line's middle `# x` or `***` — so its line starts are guarded with
  `modelEscapeLineStarts` before it is parsed, and it reads as one paragraph;
  its edge spaces, which the parse would strip, go in as character references.
  The backslashes and references are then taken back out of the raw spelling
  of what landed, since the paragraph it lands in guards its own line starts;
  when the landed tree no longer writes the fragment back exactly, they stay.
  A line reading as a reference definition is guarded at its colon,
  `[b]\: v`, which leaves the label whatever it was, a link or text — and so a
  table cell, which runs the same guard, writes and parses with the
  document's definitions.
- **A break an edited block ends with is not written.** Markdown cannot end a
  paragraph with one — a trailing `\` reads back as a literal backslash — and
  one is left there whenever what followed it goes: a line dragged off, a
  deletion, a Shift+Enter at the end.
- **`dragover` has to be cancelled or there is no `drop` at all**, and that is
  the spec rather than a quirk: an element accepts a drop only if something
  cancels `dragover` over it. A `contenteditable` is a drop target the engine
  handles **natively**, and the model suppresses exactly that, so the editor is
  an ordinary scripted target and has to say so. Without the handler, drag and
  drop did nothing in Blink and WebKit while working in Gecko (found by hand,
  2026-09-21) — the engines disagreeing about how much they will still do for a
  `contenteditable` that has stopped behaving like one. `dropEffect` is set
  alongside it, because the cursor has to promise what will actually happen —
  a move for a drag that started here, a copy for anything from outside, which
  we cannot remove from wherever it came from.
- **`htmlFragmentToMarkdown` is the Turndown half alone.** The old core's
  document conversion also appended the reference definitions, re-wrapped to
  the sniffed width and restored the opened file's bytes, and none of that
  means anything for a fragment from somebody else's clipboard. That
  conversion is `legacy-storage.js`'s, for the old autosave alone; a fragment
  has no `referenceLink` rule to resolve against (D18), so a pasted reference
  link comes in inline.
- **Both converters are feature-tested, and that is not defensive coding.**
  `front/input-check.html` deliberately ships no `app.js`, so there the HTML
  branch falls through to the plain text and the page says so. The questions
  that page exists to ask are untouched: does the engine hand over `text/html`,
  does cancelling stop the insertion, where does a drop land.

### Formats and block commands

Every command acts on the model, and **the parser judges the result**.

- **Bold, italic and strikethrough**: `modelSetMark` rebuilds one block's tree
  with one mark kind given or taken, and the block's new inline source goes
  back through `md.parseInline`; a tree the parser does not read back exactly
  is fixed at its edges or refused, never written. `applyFormat` in
  `format-bar.js` calls `modelInputFormat`; a bare caret sets a pending mark
  for the next letters typed, and typing over a selection keeps what the
  selection was marked with. Ctrl/Cmd+B and Ctrl/Cmd+I are bound on `keydown`
  in `model-input.js`, matched on a lowercased `key` (TODO 1.7).
- **Inline code and the link**: `modelWrapRange` puts a new container around a
  range, under the marks that cover all of it, and the parser judges what comes
  out. A code span is a leaf, not a mark, so typing over a selection inside
  one — the whole word or part of it, with nothing else selected but
  whitespace under the same marks, and something other than whitespace
  typed — is settled in `modelInlineSplice` itself: the typed text
  replaces the selected part of the span's content in place
  (`modelSpliceCodeTarget`, tasks/code-span-typed-over.md).
- **Paragraph, Heading 1–6 and the code block**: `modelSetHeading` changes a
  block's kind and keeps its id and inline tree, and `modelMakeFence` /
  `modelUnfence` turn whole blocks into one fence and back, adopted into place
  the way a pasted fence is.
- **The lists**: `modelWrapList`, `modelUnwrapItems` and `modelSwitchList` keep
  the paragraphs they move as the same blocks, and **`modelSettleLists` lets the
  parser decide what is tight or loose**, refusing any operation it would read
  as a different shape.
- **The rule, the table of contents and Clear**; the first two are run on a
  fork through the same shape check.
- **The Edit menu's Cut and Copy** go through the model's own clipboard
  handler: Copy is `document.execCommand("copy")`, which raises the `copy`
  event the model answers, and Cut is that copy plus the model's deletion.
- **The blockquote.** Format → Blockquote toggles one quote over the selection,
  and Enter and Backspace at a quote's edge are the empty-item rules' twins.
  **A wrap or an unwrap is done as text and parsed again**, which is the one
  place the model re-parses a block it already holds: the top-level block
  holding the change is emitted, `> ` goes on or comes off each line at the
  column its outer containers end, and `modelParse` reads it back with the
  document's reference definitions in its env — then every leaf takes the id of
  the leaf it replaces, and a parse that hands back different leaves is a
  refusal. It is done that way because a quote inside an item splits its prefix
  between `quotePrefixes` and `leadingAffix`, and the parser already knows how.
  **The Backspace rule is also on `keydown`**, because WebKit raises no
  `beforeinput` for a Backspace at the very start of the document (measured
  2026-10-27 in Playwright's WebKit); cancelling the keydown means no
  `beforeinput` follows, so the rule runs once either way.
- **The image.** Insert → Image… puts one in at the caret, or edits the one
  image selected, through `askForInput`'s `fields`. Its token comes from the
  parser, the rule for every atom, and the parser checks the block it lands in.
  **A click on an image selects it**, because only Gecko does that itself.
  **An image is drawn inline**, as markdown has it, and `app.css` must not make
  it a block again: a block image takes a line of its own and the caret beside
  it draws on the line above or below (found by hand in Firefox, 2026-10-31).

**The Format menu checks every format that is not plain text** — the marks,
Code, Heading 1–6, both lists and Blockquote — so it says what the caret is in;
a new control for something that is not plain text gets its check with it, and
`modelBlockState` is the model's answer for the block formats. An image gets no
check: like an equation, the caret is never inside one.

### Tables

A row's `children` are its cells, of kind `cell`, each with the parser's three
tokens and an inline tree and **no `source`**: `td_open` has no `map`, so the
row is the floor for bytes and the cell is the floor for text — the one place
children do not tile their parent, which the `model` suite's tiling walks
exempt by name. So a touched table is the one container `modelEmitBlock` hands
to `emit` whole, and `modelEmitTable` writes it: a table that keeps to a
convention, recorded at parse with each line's prefix, is laid out whole by the
formatter (under Save fidelity, below), which gives every untouched row back
byte for byte unless a column widened; one that keeps to none keeps its
untouched lines and writes the edited row alone.

In a cell, text, the deletes, marks, code spans, links, images and equations
work; a deletion across cells empties what it covers and never merges, and one that
leaves the table does the same unless it covers every cell, when the table goes; the
block formats are refused with a notice; Shift+Enter does nothing; and a paste
or drop is flattened to one line — by `modelCellBlocks` for anything that
arrives as blocks, and by joining the lines with a space for Paste without
formatting. WebKit reports Shift+Enter in a cell as `insertParagraph`
(measured 2026-11-01, where Chromium sends `insertLineBreak`), which is one of
the reasons the input layer takes Shift+Enter at its keydown (under Structure,
above).

Insert → Table makes three columns, a header and two body rows, in the
convention the document's other tables keep. Ten Format controls — row above
and below, column left and right, delete row, column and table, and three
alignments that show the caret's column — are disabled outside a table. Tab
and Shift+Tab move through the cells and select the content, Tab on the last
cell and Enter on the last row add a row, and Backspace at the start of the
paragraph after a table goes into the last cell. The decisions:

- **A new row or cell is taken from the parser** as a template table of the
  right width, never built by hand.
- **The parser judges every result**: each command writes the table the way the
  emitter will and parses that, and a grid that does not come back is a
  refusal.
- **A structural edit writes the whole table** — in its convention, or in the
  formatter's default with `tableLines` null, since a row's index no longer
  names its line — and **a table with a row longer than its header refuses all
  of them**, because its extra cells were never shown and the rewrite would
  drop them from the file.
- **A table that arrives by paste or Insert works its line prefixes out from
  where it sits** (`modelTablePrefixes`): the recorded ones belong to the
  document it was parsed in, and a pasted table written with them lost the `>`
  of the quote it landed in.

## Save fidelity

D1 is the promise: **a saved file gets its own bytes back**, and an edit costs
the diff of the edit. Under the model that is mostly structural; the old core's
three layers of repair around Turndown's house style survive only inside the
old autosave's conversion.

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
- **New content follows the document as it is now** (stage 4's decision 1 in
  docs/REWRITE.md). `sniffMarkdownStyle` in
  [markdown-style.js](../../front/markdown-style.js) reads the conventions the
  document follows — rule character, bullet marker and pad per nesting depth,
  emphasis delimiters, ordered-list delimiter and numbering, autolinks, the
  hard-break spelling, table convention and wrap width — every time a document
  arrives, including from the autosave, which holds the document as it now
  stands. A new mark takes the delimiter the document's own marks already use
  most, counted off the model's tree.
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
  markdown-it needs this diffed against the new source** — and stamps the label
  a link resolved through as `data-ref-label`. The emitter writes
  `[text][label]` off the stamp when it rebuilds a link, if the document still
  defines the label (`modelReferenceLabels`, under The emitter, above);
  otherwise the inline form. A definition is an ordinary block in its own
  position, so it stays where the author put it. **A reference *image* is the
  one thing this cannot reach**: the stamp is on links only, so an edited image
  resolved through a reference comes back inline.

**One category is deliberately exempt: whitespace nobody can see.** D3 is the
argument. U+00A0 is normalised to a plain space at the boundary — typed text in
`modelNormaliseTyped`, pasted HTML in `normaliseNbsp` before Turndown, which
also lets the code-span shield see a trailing space — and the engine cannot
write one in place of a trailing space, since it writes nothing.
`sanitisePastedHtml` drops the empty inline wrappers and blank `<p>`/`<div>`
blocks a paste brings in, and leaves an inline wrapper's own whitespace where it
stood: WebKit copies the space beside a bold word as a span of its own, and
highlighted code holds its newlines so. It is targeted rather than a round-trip through
markdown, so a pasted page keeps its bold, links and tables; and
`isGhostElement` treats `<br>` asymmetrically on purpose — a `<p>` or `<div>`
holding only one *is* the ghost line Word and Docs emit, while inside an inline
element it is a real break. **Except a gap copied out of Mandy** (TODO 1.12):
the copy marks one `data-mandy-gap`, the predicate keeps it, and the `mandyGap`
Turndown rule writes it as a line `htmlFragmentToMarkdown` then takes out,
leaving the extra blank line the parse reads back as a gap. The predicate is a
pure function because the test stub has no HTML parser, so the decision is
testable and the walk is not.

**Turndown converts what arrives as HTML**, and nothing else: a paste, a drop,
and the table of contents. Its rules in `app.js` exist because Turndown 7 ships
no GFM: `table` and its helpers (laying a pasted table out in the document's
convention, with U+0000-marked pieces handed up from the cell and row rules),
`strikethrough`, a `listItem` that takes the pad and numbering from the
document, `autolink` (gated on the sniff, and on a scheme, since `<notes.md>` is
not an autolink), `mathjax` (an equation copied out of a document comes back as
its stamped TeX), `modelFiller` (the renderer's caret stops and filler `<br>`s
are not content) and `mandyGap`. There is **no `referenceLink` rule** on it —
D18: a pasted fragment is parsed with no definitions, so a reference would come
back as literal brackets.

**The old core's three layers live on in
[front/legacy-storage.js](../../front/legacy-storage.js)**, for the one-time
conversion of an old HTML autosave and nothing else: the sniff, the
whole-document `reflowMarkdown`, and the restore layer (`indexMarkdownBlocks` /
`restoreSourceWrapping`, which keyed every segment of the opened file on its
whitespace-insensitive content and handed back the original bytes of any that
still matched), with the reference scan and the `referenceLink` and `mermaid`
rules, which fire only while it converts. It takes the source itself for a
document nobody edited, and keeps nothing to undo the conversion with. Its own
comments carry the design as it was. It is deleted when stage 5 of TODO 3.1
closes.

[tests/fixtures/break-test.md](../../tests/fixtures/break-test.md) is the
document the hard-break and wrap behaviour is checked against, by hand or by
`open-edit-save.spec.mjs` — see [docs/architecture/tests.md](tests.md).

## execCommand

**There is none, bar one.** The model cannot use it: `execCommand` fires
`input` but **never `beforeinput`** (measured in Chrome 152), so every call
would be a DOM mutation the model can neither cancel nor hear about. So the
formats, Clear and the list moves are model commands. The one call left is the
Edit menu's `execCommand("copy")` in `model-input.js`, which edits nothing and
raises the `copy` event the model answers — and the `notify` suite's source
scan allows exactly that one. The old core's use of it, behind
`execcommand.js` and a per-engine normaliser, was D4; D19 retired it.

## Undo

[undo.js](../../front/undo.js) keeps the document's history, and
[tests/fixtures/undo-check.md](../../tests/fixtures/undo-check.md) is its hand
protocol. The browser's own
stack has nothing on it: every `beforeinput` is cancelled, so the engine never
edits anything. Ctrl/Cmd+Z, Ctrl+Shift+Z and Ctrl+Y are taken with
`preventDefault` and routed here — falling through would hand the key to a
native stack that, in an engine that ever recorded something, would change the
page behind the model's back. The Edit menu's Undo and Redo are toolbar actions
on the same functions, so the shortcut and the menu cannot drift apart.

**The engine's own undo gesture is routed too, and on the desktop never
arrives.** `historyUndo` and `historyRedo` come as `beforeinput` — the macOS
trackpad swipe, a context menu, a mobile keyboard's own button — and reach
`undo()` / `redo()`, **feature-tested**, because `front/input-check.html`
ships no `undo.js` (undo is the application around the input layer, not the
layer), so there the route finds nothing and does nothing rather than throwing.
Measured on that page in Chrome, Firefox and Safari on 2026-09-21: **no engine
raises `historyUndo` at all**, from its own gesture or after a Ctrl+Z. Safari
says why, and the reason generalises — its *Edit → Undo* is **disabled**,
because every `beforeinput` is cancelled, so its own stack is empty and it has
nothing to raise. So no suppression for a double-fire is needed, the route
stays for a mobile keyboard's undo button and for an engine that changes its
mind, and Ctrl+Z is the only undo on the desktop, since the browser's own menu
item is dead.

**Undo restores the model, never a rendering.** A history of DOM snapshots
over a model that does not move is a divergence that looks like it worked: the
next inline edit patches one block out of the unreverted model into the
reverted DOM, and `modelReadSelection` maps the caret through DOM text the
document no longer has. That happened once, while the model ran beside the old
core, and it is why what a state is lives in two functions,
`undoCaptureState` and `undoApplyState`, and the rest of the file is the
stack — coalescing, `UNDO_LIMIT`, the redo branch, the ids `file-api.js`
reads, park and adopt — which never asks.

### What a state is

**A state is a fork of the model**, with the caret beside it as a
`(blockId, offset)`. `modelForkDocument` copies the document's **outline** —
which blocks exist, nested in what, and every affix each records — and **shares
its contents**, the inline tree and the parser's tokens, marking every block it
walks `shared` on the way past. `modelUnshare` is the other half: before
anything writes to a block's contents, that block gets its own.

- **Sharing is what makes a state affordable.** Measured 2026-09-21 to
  2026-09-28, a full copy of the model is cheap in *time* — 0.57ms on
  `corpus/todo.md`, 1.22ms on `corpus/claude.md`, about 40% of a parse — and
  expensive in *space*: **743KB and 1,610KB per state**, against the 51KB and
  119KB HTML strings of the old core, roughly 15KB of state per KB of markdown,
  which would make `UNDO_LIMIT = 100` 73MB and 157MB **per tab**. Of that, on
  `corpus/claude.md`, tokens were 62%, inline nodes 32% and blocks 5% — the
  inline layer 94% of a state. A fork is **84KB per state where the copy was
  1,610KB**, 0.068ms where it was 1.22ms, and 8.2MB for a hundred states where
  the old core's HTML strings were 11.6MB. `UNDO_LIMIT`'s comment says why no
  byte budget is kept beside it.
- **The barrier is the rule, and every writer carries it.** Sharing without a
  barrier is a real hazard, not a theoretical one: `modelSourceSplice` writes
  `token.content` on a fence in place, so a shared fence token would give back
  an undo whose `source` holds the old bytes and whose token holds the new —
  rendering the code the undo was meant to take back while a save files the
  code it did — and `modelVerifyRender` skips exactly the blocks with no inline
  tree, so nothing would report it. `modelTouch` is where every content change
  is supposed to pass, so the barrier is there; and every function that writes
  to a block's contents *before* calling it carries its own `modelUnshare` —
  the splices, the split, the break, the merge, the block inserts, the marks,
  code, links, images, headings, the maths conversion and reveal, the quote
  keys and the cell alignment. A new function that writes to a block's contents
  calls `modelUnshare` first. The original six — `modelInlineSplice`,
  `modelSplitLeaf`, `modelInsertBreak`, `modelMergeBlocks`, `modelSourceSplice`,
  `modelInsertBlocks` — were each confirmed by removing it and watching the
  `undo` sweep fail; the ones added since were not each confirmed that way.
  **`modelTouch`'s own barrier is the only one whose removal fails nothing**,
  and it stays for the writer nobody has written yet.
- **The outline is deliberately still copied.** Sharing it would take a state
  to almost nothing, but `parent` is in it, and one block cannot be the third
  item of a list in one state and a top-level paragraph in another. Sharing it
  would mean removing `parent` and rewriting every place that asks it — the
  expensive half, for 5% of a state.
- **Not `structuredClone`.** It handles the cycle `parent` makes and then hands
  back markdown-it's `Token` as a bare object — the structured clone
  algorithm's own rule for a class instance — so the renderer throws
  `token.attrIndex is not a function` on the first image or fence. Measured
  against the then-pinned markdown-it 13.0.1, and reproduced through the suite
  by putting it back. The copy in
  `modelUnshare` and the fork preserves prototypes.
- **Aliases are preserved rather than flattened.** A block's `inline` is one of
  its own `tokens`, and a `hiddenBefore` is a token out of the block before it;
  copied twice they can disagree about the `hidden` flag `modelFillItem` sets.
  A `Map` keyed on the original token makes the copy's token graph isomorphic
  rather than merely equivalent, which is one allocation and a property that
  survives a later change adding another alias without further work.
- **`parent` is rebuilt to point inside the fork**, and that is the one that
  half-works for a long time if it is wrong: nothing reads it until `modelTouch`
  walks up from an edited block, and then the edit clears the ancestors of a
  document nobody is showing while the one on screen re-emits its stale bytes.
- **The check compares renderings, not bytes.** Comparing a state's
  *serialised bytes* is vacuous — an untouched block emits its `source` and
  never consults its contents — so the `undo` sweep once passed with the
  barrier removed entirely. It compares the state's **rendering**, and it
  checks that each of its edits changed its own document first, since two of
  them were silently doing nothing.

### Applying a state

- **Applying installs a fork of the stored state**, never the entry itself.
  The next edit mutates what was installed, so handing over the entry would
  edit the history — and the way that fails is undo, redo, undo, where the
  second visit finds what the first one left behind.
- **The caret resolves against the fork being installed**, never against the
  state. A state's selection is a `(blockId, offset)` rather than a block,
  because a block reference would point into the document the state is a copy
  of. `modelRecordSelection` and `modelResolveSelection` are the two ends;
  `undoApplyState` forks the state and resolves into the fork, so the caret
  lands in the tree about to be rendered. Ids survive the fork, so the way back
  is a lookup rather than a search for something that looks the same. A block
  the document has not got gives null rather than a guess, and an end that has
  gone leaves the caret that has not.
- **`modelRestoreDocument` is the model's half**, in `model.js` because
  `modelDocument` is that file's variable. It deliberately does not call
  `modelEnsureBlock`: every state came from a document that had already been
  through it, so calling it again could only append a block the state never
  had — a document the user never saw and cannot undo back out of.
- **The position moves before the `input` event an undo raises, not after.**
  Applying a state dispatches `input` so autosave, the dirty flag and the
  outline hear it, behind a re-entrancy guard so the undo does not record
  itself. `file-api.js` asks `undoPosition()` from inside its own input
  handler, so dispatching first told it the document was still in the state
  undo had just left, and undoing back to the last save went on reporting
  `(edited)`. `undoPosition()` is an id minted once per state, never a stack
  index, which `UNDO_LIMIT` would recycle into naming a different state. **The
  stack records every edit for the same reason**: a history that stood still
  would report every edit as clean, taking the unsaved-work guard and the
  `beforeunload` warning down together.

### The stack

- **`undoReset()`, `undoPark()` and `undoAdopt()` are the whole API, and they
  turn on a document boundary.** History never crosses one. Undo after an Open
  must not hand back the previous file's text, because that text would then be
  sitting under the new file's path, one Ctrl+S away from being written there.
  Every caller of the two document doors picks a side — `undoReset()`, or raise
  an `input` event and be undoable — and the `undo` suite counts that none of
  the files that might assigns `editor.innerHTML`.
- **A tab switch is the one sanctioned crossing.** The history is one
  detachable `history` object: `undoPark()` hands it back for the caller to keep
  on the outgoing tab and leaves a fresh one, and `undoAdopt(bundle)` installs
  the incoming tab's — `undoAdopt(null)` being exactly `undoReset()`. The
  bundle moves whole and two stacks are never merged. The caller puts the
  document on screen before adopting: adopt trusts the bundle matches it and
  never re-snapshots. **The model is parked beside its history**
  (`modelParkDocument` in `tabs.js`'s `parkActive`) and restored as the same
  object (`modelRestoreDocument` in `adoptActive`), because the states are
  forks of it: a re-parse would hand the history a document it was never taken
  from, with another parse's ids. `tabs.js` never looks inside a bundle; it
  calls `undoPark` and `undoAdopt` and names no state field (the `tabs` suite
  scans for that), and the one thing
  it may ask a parked bundle is `undoBundlePosition`, for a save that finishes
  after its tab has left the screen.
- **What an undo restores is where the caret was when the undone edit began.**
  The current state follows the caret on `selectionchange` until the next edit
  pushes it (`undoFollowCaret`); a caret outside the editor, or one while an
  IME holds the text, does not count. A state carrying the caret it was *taken*
  with — just after the edit before it — is the same place only when the caret
  never moved between: a click then an edit sent an undo's caret to wherever
  the previous edit had left it, and the first edit after an Open, whose state
  has no caret at all, sent it nowhere (TODO 1.6's caret half).
- **Coalescing is by `inputType`, not just by time.** Consecutive `insertText`,
  `deleteContentBackward` or `deleteContentForward` of the same type inside
  600ms collapse into one step; everything else — Enter, a format, a paste, a
  synthetic event with no `inputType` — starts its own. **`undoJoin()` merges
  the next edit whatever its type** — the press-and-hold accent, under Text
  above. Any fresh edit, coalesced or not, clears the redo branch.
