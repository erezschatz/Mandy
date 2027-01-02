# Decisions

Questions that came up while building Mandy, were argued out, and are settled.
They are here rather than in a task file under [tasks/](../tasks/) because they
are not work waiting to happen, and rather than in [CLAUDE.md](../CLAUDE.md) because that
describes how the code works — this is why it works that way, and what
changing it would cost. Where a decision points forward rather than at the current code,
that part lives in a task file or [ROADMAP.md](ROADMAP.md) instead — D4,
D6, D7 and D8 all point at [REWRITE.md](REWRITE.md), and D9 at the theme section
of [ROADMAP.md](ROADMAP.md).

D0 is the exception to that description: it is not a question that was argued
out but the position the rest of them follow from. It is numbered zero because
it was written last and belongs first.

**Since 2026-11-14 this file is compiled below its marker line.** D0–D9 above
it were written here by hand and stay as they are, numbers and all. A decision
taken since is written in the task file of the work that made it, under
`## Decisions`, and `deno task record` (`scripts/compile-record.mjs`) numbers it
and copies it below the marker — so nothing here is edited by hand any more,
and a decision is reopened by a new entry carrying `Supersedes: D<n>`, never by
changing the old one. [tasks/README.md](../tasks/README.md) has the format.

## D0. Humans should not be writing markup

Markup, data and configuration formats — HTML, CSS, JSON, XML, INI, markdown —
should never have been things people typed by hand. They are source. They are
written for a machine to read, and the only reason a human ever edits one
directly is that nobody built the other half of the tool.

Every other domain worked this out long ago. Nobody writes the binary of a
spreadsheet, or hand-edits the internal representation of an image, or types the
XML inside a `.docx`. There is a document, and there is what the document is
stored as, and the person works on the document. Markup formats are the holdout,
and the holdout has been rationalised into a virtue: we call these formats
"human-readable" and treat that as the end of the discussion.

YAML is what happens when the rationalisation is taken seriously enough to
design around. It was invented to be the friendly one, and it ended up the worst
of both worlds — not genuinely comfortable to read at any real size, and carrying
all the fragility of human text: significant indentation, half a dozen ways to
spell a string, and values that change type depending on how they are written.
It is neither reliably machine-safe nor actually pleasant, and it exists because
the problem was taken to be "the syntax is unfriendly" rather than "a person is
being asked to write source at all".

The answer is a clean separation of source and presentation. The human works on
a graphical, usable document. The machine handles the source. Neither one has to
compromise for the other, which is exactly what every "human-readable format"
asks them both to do.

**Where this stopped being an opinion and became the reason for this project:**
moving `.md` files back and forth with an LLM, and noticing that a real share of
the time was going into editing the *markdown* rather than the *text*. Fixing a
list marker. Re-wrapping a paragraph. Repairing a table whose columns no longer
lined up. None of that is writing, and none of it is work a person should be
doing — it is the machine's job, handed to a human because the editor was
missing.

The response is not a new format. Inventing a friendlier syntax is what produced
YAML, and there is no reason to expect the next attempt to go differently. The
response is to double down on the separation: leave markdown exactly as it is,
as the machine's artifact, and put a real editing surface in front of it.

Two things follow, and they are why the rest of this file is as long as it is:

- **The document must be edited as a document, not as text with a preview beside
  it.** A source pane with a live rendering is still a person editing markup —
  it just gives them a nicer view of the consequences. That is the cheap version
  and it would dissolve the whole save-fidelity problem at a stroke; it is
  refused because it solves the wrong problem.

  This is where the source-view proposal is closed rather than in TODO.md, where
  it sat for a while as an undecided item and as the suggested cheap escape
  hatch for table editing. Both readings are the same mistake: the reason a
  table cannot be edited structurally is that the editing surface is missing,
  and answering that with "type the pipes yourself" hands the user back exactly
  the work this project exists to take off them. A read-only source view is a
  different and much smaller question — it makes markdown visible without making
  it a second seat of truth — and nobody has asked for one.
- **The bytes it saves have to be the bytes it was given.** An editor that
  silently rewrites the file has not taken the source off the human's hands, it
  has just moved the work: now they read a diff of several hundred lines to find
  the one sentence they changed. D1 is that argument in full, and this is where
  it comes from.

Marky was the starting point because it was already open, web-based and small
enough to bend to this. The preference for open source, JavaScript and near-zero
dependencies is real but secondary — it decided *what to start from*, not what
to build.

## D1. A saved file gets its own bytes back

The consequence of D0, worked out in detail.

Markdown is loosely specified, so the same document has many legal spellings:
`-`, `*` or `+` bullets, `---`, `***` or `___` rules, setext or atx headings,
`_emph_` or `*emph*`, prose hard-wrapped at 80 columns or run onto one long
line. A serialiser has to choose one of each, and Turndown chooses its own —
which means the question is not whether a save is correct but what correct
means: does the file have to come back as the bytes it arrived as, or only as a
document that renders the same?

Nothing in a markdown file has to keep its original spelling for the file to
render identically, and for a personal document nothing much is lost when it
does not. Rewrite every bullet in a private note and the note still reads the
same; nobody is looking at the difference.

That stops being true the moment the file is under version control, which in a
software project it always is — and increasingly so when working with LLMs,
where markdown *is* the project documentation and the interface to it. Then the
diff is the artifact. An editor that re-spells the whole file on every save
turns a one-word change into several hundred rewritten lines, and that cost
lands on whoever reads the diff rather than on whoever made the edit. Rendering
equivalence is no comfort at that point: the reviewer cannot see what changed,
and neither can anything reading the history.

So: the bytes. An unedited document must come back unchanged, and editing one
paragraph must change one paragraph, wherever we can manage it.
[front/markdown-style.js](../front/markdown-style.js) is the implementation — see
the save fidelity section of [CLAUDE.md](../CLAUDE.md) for how its three layers
fit together.

"Wherever we can manage it" has one real boundary. A block that has actually
changed cannot be recovered from the source, so it goes through the serialiser
and comes back in Turndown's spelling. Three of those differences are ones we
chose and would not undo; the fourth used to be a bug and is now a much smaller
cost.

| Opened as | An edited block saves as | Why |
| --- | --- | --- |
| Setext `===` / `---` headings | `#` / `##` | chosen: `headingStyle: "atx"` |
| `~~~` fences | ` ``` ` | chosen |
| Indented code | fenced | chosen: `codeBlockStyle: "fenced"` |
| `[x][1]` + a definition block | `[x][1]`, definition intact | fixed |
| `[x][]` or bare `[x]` + a definition | the explicit `[x][1]` | accepted: the collapsed forms have no DOM node to survive on |

Measured by hand, opening and saving this repo's own files through the running
app: README.md and welcome.md come back byte-identical, CLAUDE.md and
docs/TODO.md one character short apiece. Before this, all four came back
wholly rewritten. That measurement predates D3 and the inline-code fix that
came with it, and has not been re-taken in a browser since.

D3 is the one deliberate exception to all of the above.

## D2. Blockquotes render as CommonMark defines them, not as GitHub does

In CommonMark `>` opens a container, not a line. Consecutive `>` lines are one
paragraph inside one blockquote, so the newline between them renders as a
space: `> one\n> two` is a single line on screen. People who write markdown in
GitHub comment boxes expect two lines, and ask why Mandy disagrees.

GitHub gets that by setting markdown-it's `breaks: true`, which is an extension
rather than CommonMark. Taking it would apply to every paragraph in the
document, not just quoted ones: every newline becomes a `<br>`, and the first
save of any hard-wrapped file would therefore append two trailing spaces to
every line in it — a rewrite of the whole file, which is exactly what D1 exists
to prevent.

So `markdownit()` in app.js keeps the default `breaks: false`. One vendor's
chat widget is not worth the file.

## D3. Byte fidelity stops at whitespace nobody can see

D1 says an unedited file comes back as the bytes it arrived as. There is one
category it does not extend to, and the decision is to break fidelity rather
than preserve it: U+00A0 where a space was meant, and elements with nothing in
them.

The argument is that the user has no move available. A trailing space is at
least visible in the sense that you can put the caret past it and press
Backspace, and a stray `<b>` is visible in the rendering. A non-breaking space
is none of those things. It looks like a space, it copies out as a space, and
find-in-page matches it against a space — so a document containing one cannot be
searched for the thing it appears to contain, and the user cannot find what they
cannot see. Worse, they did not put it there: the browser wrote it while they
were editing something nearby. The same goes for the blank `<p>` a paste leaves
behind, which renders as a hairline and spaces bullets unevenly with nothing on
screen to grab.

Preserving those bytes faithfully is preserving damage. So the promise is
narrowed and stated rather than quietly hedged: Mandy gives a file back byte for
byte *except* for invisible whitespace and empty elements, which it removes.

Two things keep the exception from eating D1. The normalisation runs on the HTML
before Turndown rather than on the markdown after `restoreSourceWrapping`, so a
U+00A0 an author genuinely wrote survives in any block they have not touched —
only edited text is normalised. And the paste sanitiser is targeted at empty
wrappers rather than being a round-trip through markdown, so pasting a web page
still keeps everything markdown can express.

It is worth saying out loud in the README rather than burying: this is a feature,
not a fidelity bug.

## D4. execCommand stays, and Mandy normalises after it

Deprecated is a worse position than removed, and that is the right way round to
worry about it. Removed would be a migration with a deadline. Deprecated means
the spec that defined it was abandoned, so nothing obliges any two engines to
agree about what a command produces, and no process exists to make them.

What keeps them honest instead is web compatibility, which is a harder constraint
than a spec ever was: spec compliance is voluntary, breaking a decade of editors
is not. The commands are frozen legacy code in engines nobody is funding to
change them. So the risk is not that they drift apart from here — it is that they
are *already* apart and nobody is going to fix it. Both halves of that were
measured rather than assumed; see the browser check below.

Three options were on the table.

**Reimplement the commands.** Own every mutation, drop execCommand entirely. The
argument against is not cost, it is aim: the half that would be replaced is the
frozen, predictable half. What actually moves underneath Mandy is contenteditable
— selection behaviour, IME, touch handles, autocorrect, mobile keyboards — and
that is under active development and would be untouched by the exercise. It is
expensive and pointed at the wrong target.

**Carry on and fix things as they surface.** What Mandy did until now, which
produced exactly one workaround (`isNested` in app.js) and a comment
misattributing a shared bug to one vendor for months.

**Normalise.** Let execCommand do the work, then fix what it left behind, in one
place, and only for the differences markdown cannot absorb. That is the choice,
and the last clause is what makes it cheap. Turndown flattens most vendor
disagreement on the way out — `<b>` and `<strong>` are both `**bold**`; whatever
an engine does to build an `<h2>`, it is `## ` — so the list of things that have
to be fixed is short and stays short. `front/execcommand.js` is the one door, and
a source scan in the `execcommand` suite is what stops a later call site skipping
it.

The boundary rule for new work, which is the operative part of this decision:

- A format with no execCommand behind it is written bespoke. There is no choice,
  and Mandy has been doing it since inline code.
- A format that has one uses it, unless the browser check puts it on the list of
  divergences that survive to the file.
- Existing call sites stay until they demonstrate a problem. Migrating on
  principle buys nothing that normalising has not already bought.

`applyFormat` is a single switch statement, which is what makes all of this
reversible: converting a case is a local change. That is also the answer to
whether this had to be settled before TODO 1.1 adds ten more controls. It did
not — but *deciding* was nearly free and discovering later would have cost 1.1
twice, which is why it was decided anyway.

**The check is the load-bearing part.** [tests/browser-check.html](../tests/browser-check.html)
runs the real commands in a real contenteditable and reports what came out. The
Deno suite structurally cannot do this — it has no editing engine, so it can only
assert what Mandy does with the output — which means every engine-specific claim
in the codebase is either measured by that page or is folklore. Two long-standing
beliefs died the first time it ran. Re-run it when adding a format, and when a
browser does something surprising.

**On the rewrite.** Everything above is a treatment rather than a cure, and the
cure is known: hold the document as a model in JS, render to the DOM, and treat
contenteditable as an input method whose changes are intercepted and
reinterpreted rather than accepted. That retires this decision, `undo.js`'s
snapshot design, and the reason table cells cannot be edited — not tabs, which
this sentence once counted: the tabbed view shipped on this core on
2026-09-07, and what the rewrite changes for it is the swap and, possibly, the
switch lock, per [REWRITE.md](REWRITE.md). It was a rewrite kept off the 1.0
route; as of D6 it is on it, as TODO 3.1, designed there. Until it lands, everything in this
decision describes the running code and the boundary rule above still governs
any change to `front/` — with one amendment: a *new* format is not written
against contenteditable at all, since the work would be discarded with the
core. D4 is marked retired, not deleted, when 3.1 ships.

The reason none of this becomes "just edit the markdown in a textarea with a
preview" — which would dissolve all of section 2 of the TODO at a stroke — is a
product position, not an oversight. Humans should not be editing markup by hand;
markdown files are used as code in real projects, so their diffs need the highest
signal-to-noise a tool can give them, ideally nothing but the actual change. A
WYSIWYG surface that saves byte-faithful markdown is the thing worth building.
Everything expensive in this repo follows from taking both halves of that
seriously.

## D5. A block control only ever makes the block it's named for

TODO 1.1.5 measured that execCommand's own `indent` does something beyond
indenting a list item: applied outside a list, it turns the current block into
a `<blockquote>`, with Chrome adding inline styles Firefox does not. That path
is not reachable today — `app.js` guards Tab, and the indent control TODO 1.1.3
added, to lists only — but 1.1.6 (blockquotes, written by hand rather than
through execCommand) was going to have to decide whether to meet it: should
indenting outside a list stay a no-op, or should it double as a way to make a
quote?

Settled: **it stays a no-op.** Tab and the indent control never touch a block
that isn't a list item, in either direction, permanently — not just until 1.1.6
ships. A blockquote is reachable only through its own control.

This is the same call TODO 1.1.5's other bullet already made for a heading
inside a list, generalised: a control that quietly does two different things
depending on context is a worse control than two controls that each do one
thing, even when both things are individually expressible in markdown. "Press
Tab enough times and a paragraph turns into a quote" is a discovery, not a
feature — nothing advertises it, nothing explains why it happens outside a
list but not inside one, and it would make indent's meaning depend on the
block it's pointed at rather than on the key that was pressed. The
Chrome/Firefox styling divergence never had to enter into it; the answer would
be the same if both engines agreed.

Nothing changes in `front/` for this — the guard that makes the path
unreachable already existed for lists, this decision is what keeps it that way
on purpose rather than by accident of scope. 1.1.6 is free to build blockquotes
however it needs to without reconciling itself against `indent`'s native
behaviour at all.

## D6. The editing core is rewritten before 1.0, not after

ROADMAP.md kept the rewrite D4 describes as a post-1.0 option, with a rule for
when it stopped being one: twice a cluster of contenteditable bugs had forced a
piece of the engine's behaviour to be replaced by hand-rolled DOM surgery
(`outdentListItem`, then the empty-`<li>` Enter/Backspace handler), and a third
such cluster would make the rewrite a 1.0 blocker, on the argument that past
that point the hand-rolls are the input-layer spec being discovered a keystroke
at a time.

The question put on 2026-09-06 was whether to finish the remaining editing
items on the current core first — blockquotes, images, tables, the invisible-
whitespace leak, the undo caret bug, search — and rewrite after, or to rewrite
now. The framing was arithmetic: two weeks of fixes then two of rewrite is a
toss-up; two of fixes, two of rewrite and two re-implementing the fixes is a
no; the trouble was that nobody had built the other side to estimate it.

Settled: **rewrite now.** Three reasons, in order of weight.

- **The arithmetic double counts.** The fix work is mostly discarded by the
  rewrite — every one of those items targets the layer the rewrite deletes —
  and the rewrite does not re-implement them, it makes them trivial: a table
  row is an array element, U+00A0 never enters the model, undo restores a
  small object rather than walking the whole editor for an offset. What the
  rewrite costs is the core, which has no counterpart today and costs the same
  whenever it is built. So fix-first is the rewrite plus two to three weeks
  that mostly evaporate.
- **The rule had already fired.** Tables are not a third cluster; they are
  cell navigation, row and column surgery, Enter and Backspace at cell edges,
  paste into a cell and a truce with each engine's native table editing, in
  three engines. Starting TODO 1.1.8 on the old core *was* the third cluster.
  Fix-first meant blockquotes and images, then the wall at tables, a week
  further on.
- **No date is waiting on 1.0.** That is the one case where fix-first wins: it
  ships a 1.0 in two to three weeks where the rewrite ships one in five to
  eight. Nobody is waiting, and `main` keeps working while the rewrite lives
  on a branch.

What the decision does *not* settle, deliberately: whether the rewrite can be
built without an engine dependency. [REWRITE.md](REWRITE.md) keeps that
constraint and puts a three-day spike in front of it as a gate — pass and the
plan proceeds, fail and the constraint is the first thing reopened. The
decision here is the order of work, not the feasibility, and it is made with
the estimate's tail (the input layer, one to two weeks of fallout on top of
four to six) stated rather than hoped away.

The consequence for open work: TODO 1.1.6, 1.1.7, 1.1.8, 1.4, 1.6 and 1.8 are
not started on the current core, because everything written there is discarded
with it. Section 2 is the exception: its items are pure serialiser work in
`markdown-style.js`, which lives through the rewrite and is called per block
rather than per document afterwards, so they can be fixed on `main` today and
the fix carries over. 2.2 was one and was fixed that way on 2026-09-13; 2.1's
table formatter is the one still open.

## D7. The rewrite simplifies the engine; the live editor changes when that helps

Decided 2026-09-13, when a question about where two markdown-it rules should
live was argued on a premise that turned out to be invented: that the `rewrite`
branch must not touch the running editor.

It must not *replace* it — `main` keeps a working editor until parity, and
nothing ships in between. That is **sequencing**, and it is the whole of what
D6 settled. It had hardened, in CLAUDE.md, in REWRITE.md and in `model.js`'s own
header, into something stronger and unearned: that the running editor was a
thing to be preserved, and that a slice touching a file the app loads had spent
something. It had not. Read that way, the constraint argues for exactly the
moves the rewrite exists to stop — leaving code where it does not belong,
because moving it would disturb something.

**What the rewrite is for.** The current core needs the document in two forms at
once, markdown and DOM, and most of the machinery around it exists to keep the
two in step: `normaliseEditorMarkup` after every command, the hand-rolled list
surgery where an engine could not be normalised at all, the content-keyed block
index and the sniff-and-restore layers, the copies in `localStorage`, the stashes
that keep Mermaid and LaTeX source alive through a render. None of that is
markdown being difficult. It is the cost of not owning the document. The rewrite
stores the markdown alone, renders it into the editor, and reads it back — and
the machinery goes with the second copy.

**So the rule for touching the live editor is not "don't", it is "for what".**

- A change that **fixes something, or makes a workaround unnecessary**, is the
  work. Make it.
- A change that **preserves current behaviour cheaply** is worth having; if
  preserving it means bending over backwards, it is not.
- A change that exists to stay **bug-compatible with the DOM or with an engine**
  is the thing this decision refuses. Markdown is a messy enough specification
  on its own; nothing is served by carrying the browser's mess forward into a
  core built to be free of it.

**And the order of repair is model first.** If a change to the engine breaks
something in the browser, that is what the suite is for — and a correct model
makes the browser fix simpler, where the reverse has been this project's
experience twice over. A working model with a broken browser is a bad state; a
plausible model reached by hacking the browser back into agreement with it is a
worse one, because it is the state the old core was already in.

The immediate consequence, and the question that produced this: the two custom
markdown-it rules in `app.js` — `math` and `referenceAwareLink` — move into a
file of their own as the first step of stage 1's slice 2. The model is defined
as *markdown parsed by this parser*, so the parser's configuration is part of
the model layer and is in `app.js` by accident of history rather than by design.
That the move touches a file the app loads is not a cost to be weighed.

## D8. The branch merges to `main` twice: at the end of stage 1, and at the end of stage 4

Decided 2026-09-16, asking whether `rewrite` could go back to `main` at each
stage boundary. It can at two of them, and the stage boundary turns out not to
be the unit — the useful seams are one finer and one coarser than the stage
list.

**Two reasons to merge at all, and neither is risk management.** The branch
exists to be finished, not to be safe. What merging buys is that **the work gets
exercised in the editor actually in daily use** rather than only in a suite, and
that **the two branches stop drifting**. The second is measured rather than
feared: the one merge taken so far in the other direction, `d4e52de` on
2026-09-13, merged **every line of code with no conflict at all** — and every
single conflict was in prose, all of them artefacts of the same item having
reached `main` as an adapted cherry-pick rather than by merging, plus one
duplicate git could not match and that had to be removed by hand. The code
converges. The documents are what diverge, and they diverge with time.

### Stage 1 — merge

It changes nothing the editor does. `model.js` is in none of the three
registries, so nothing loads it; what lands is a file the app never calls, a
suite, and a `deno.json`.

**Which means the first of the two reasons above does not apply to it, and that
is worth saying rather than glossing.** An inert model is not exercised by being
on `main`. What *is* exercised is the rest of what the stage carried:
`markdown-parser.js` — slice 2's step 0 — is a real refactor of the running
editor's parser configuration, in all three registries, and it is the kind of
change D7 says to make rather than defer. It does the editor good on `main` and
none on a branch. Stage 1 is therefore merged for the refactors and for the
drift, and the model comes along inert.

### Stages 2 and 3 — no

**The unusable window is not a stage, it is build-order steps 2 through 4** —
render, then input, then formats. Between a renderer that exists and formats at
parity the editor draws a document it cannot properly be edited in, and there is
no stopping point inside that.

End of stage 2 is a genuine boundary — "everything the app does today, on the
new core" — and it is still the wrong merge, though **not because the app would
break**. It would not: the replaced-code table records that the ~5,300 untouched
lines read the rendered DOM, which still exists. `file-api.js` would go on
reading `editor.innerHTML`, Turndown would go on serialising it, and a save
would work *the old way*. That is the objection. Merging there takes the whole
of the input layer's risk onto `main` while the save path is still the
three-layer restore, which is the thing the rewrite is for — all of the exposure,
none of the fidelity.

### Stage 4 — merge, and it cannot be taken back

This is the one that is irreversible, and the hazard is data rather than code.
Autosave changes from HTML to the model's serialised form, the `source` key
leaves `DOCUMENT_KEYS`, and the first load after landing has to recognise a
pre-rewrite `content` key and convert it once through Turndown. **That autosave
may be the only copy of unsaved work.** Once `main` has run the conversion, a
`git revert` does not put the storage back, so this merge wants the conversion
tested before it lands and not after.

### What it costs, named rather than hoped away

**Stage 5 is by construction what only real documents turn up** — IME beyond the
accent popup, autocorrect, spellcheck, Safari's quirks. Merging at the end of
stage 4 means `main` carries that tail for one to two weeks. That is the trade
taken deliberately: a rough `main` for a fortnight, against a branch that has
diverged for eight weeks and whose documents conflict every time either side is
edited. The first reason for merging at all is the same reason the tail gets
found — the editor in daily use is the only place stage 5's list comes from.

### This does not reopen D6 or D7

Both say `main` keeps a working editor until parity and nothing ships in
between. Neither merge contradicts it. Stage 1 **replaces nothing** — it is
inert by construction, which is what D7 already distinguishes from sequencing.
Stage 4 **is** parity: that is what reintegration means, and the point where the
sentence stops applying rather than being broken.

## D9. Mandy holds a document, never a page

The question, put on 2026-09-15 after being put several times before without
sticking: the documents people admire now are styled HTML pages, markdown next
to them is a typewriter, and Mandy is a markdown editor by conviction. Is that
building gas cars while the market goes electric? Can Mandy have both — edit
markdown as it does, and also hold, style and edit HTML — and what would it
take?

Settled: **no, and not for want of a plan.** The road is not taken because
every version of it ends with a person editing markup again, one level up from
where D0 found them. This entry says why, road by road, because the question
will be asked again and the answer has to be the same each time.

### A document is what it says; a page is how it looks

That is the whole distinction, and D0 already contains it. A document is
content with structure — headings, paragraphs, lists, tables, emphasis, links.
A page is a document plus a rendering: the colours, the type, the measure, the
layout. HTML conflates them, which is its power as a delivery format and its
disease as a source one, and it is why nobody should be editing it by hand any
more than they should be editing markdown by hand.

Mandy holds the first. It *makes* the second, twice already — the static export
and the editable export are pages, rendered from the document through a
stylesheet — and can make it better-looking than it does today, which is the
half of the question that gets a yes. What it will not do is hold a page as the
thing being edited, because a page's source is markup, and the moment the
editor's document *is* markup the separation D0 exists to enforce has been
given back.

The seam between the two is not a metaphor. [REWRITE.md](REWRITE.md) puts the
document in a model and makes the DOM a view of it, which places design in the
renderer and editing in the model by construction. One model, rendered as many
ways as anyone likes, is cheap. Two models is two products, and nothing
converts between them without loss — which is exactly the "two products in one
skin" unease that kept this question from settling on its own.

### The three roads, and why each one is closed

**Raw HTML inside the document.** The cheapest road and the most tempting: keep
an HTML block as an opaque island — bytes preserved, rendered as itself,
selected whole like an image, never edited inline. It would cost about a week
on the new core and sit on the invisible-block mechanism the reference
definitions already need. It is closed because of what an opaque block *is*: a
block whose only editing surface is its source. The person who needs to change
a word inside it opens the markup, which is the source pane D0 refuses, arrived
at through the back door. `html: false` in the parser is not a setting, it is
D0 in one line, and reopening it for this would be reopening D0. The same
ground that dropped underline and center ([ROADMAP.md](ROADMAP.md)), and it
holds regardless of the sanitiser question, which would have been the
dangerous part on its own.

**Styling on elements.** `{.callout}` on a paragraph, a colour on a span, an
alignment on an image. This is one-off formatting, the thing every word
processor learned to regret: direct formatting is how documents rot, because
nothing about the document says *why* this paragraph is red, so nothing can
keep it red for a reason or make it not-red for one. It is also markup in the
file — a spelling no CommonMark renderer knows and GitHub shows as literal
text — and inventing a friendlier spelling for it is precisely the move D0
names as the one that produced YAML. Closed. The document gets styles, in the
word-processor sense of named ones that apply to a kind of thing; it never gets
formatting that applies to one thing.

**An editable page.** The full road: Mandy as a canvas, the HTML held and
edited with its layout, its cards and its columns, and markdown as one export
among several. Closed as a second product rather than a feature, on three
grounds that do not depend on each other.

- *D1 has no HTML implementation and cannot get one cheaply.* The browser's own
  parser does not round-trip HTML — it requotes attributes, re-encodes
  entities, rewrites whitespace and closes what it finds open — so "a saved
  file gets its own bytes back" would need a source-preserving HTML parser
  Mandy owned outright. That is a fidelity stack the size of the one it has,
  for a second format.
- *The model is the wrong shape on purpose.* A `<div class="grid">` nests
  arbitrarily; a document is a list of blocks. REWRITE.md's first constraint
  rejects the tree-shaped, normalising model for the markdown document because
  normalising destroys what D1 keeps. A page would need exactly that model, so
  a page editor inside Mandy is the rejected design built alongside the chosen
  one, with an engine dependency the rewrite refused as its price of entry.
- *The controls are a different application.* A Format menu says what a thing
  is. A page needs a properties panel that says where it goes and what it
  looks like. That is Webflow with a markdown export, and Webflow exists.

### What is taken instead

**Design lives in the renderer, and the document carries a theme.** A theme is
a set of tokens — a colour per heading level, three fonts, a background, a
measure, each in a light and a dark value — that a document owns and both
exports inline. The human picks, the machine writes the CSS: D0 applied to
design. The ceiling is named rather than hidden: a theme can say what every H2
looks like and cannot say that this one paragraph is red, and anyone who needs
the second needs a different tool. The design is the theme section of
[ROADMAP.md](ROADMAP.md).

**Import is rescue; export is the product.** TODO 6.4 takes HTML in and keeps
markdown from then on — prose and structure, never the page. The way out is
where Mandy earns its place: markdown in, a designed page out, with nobody
having written a line of HTML. That is a position a canvas tool cannot hold,
and it is the one this project has held since D0.

### The gas cars

The analogy fails at the axle, and it is worth saying where. What is driving
HTML-as-canvas is models producing one-off deliverables — reports, pages,
dashboards — and those are terminal outputs, the way PDF and DOCX are terminal:
nobody edits one and sends it back, they edit the source and regenerate. What
is driving markdown is the same models in the other direction, and the
specs, READMEs, skill files and PR descriptions they read and write are more
numerous than a year ago, not fewer. Mandy is the source editor for that loop.
The electric cars are the deliverables; Mandy is not competing with them, it is
upstream of them.

Hedged where it should be: nobody knows whether HTML becomes something people
*author again* rather than regenerate. If it does, the third road matters and
Mandy is not that tool — a conclusion, not a loss, and better reached now than
after half of it is built. The evidence that would reopen this entry is cheap
and should be collected: each time an HTML document arrives for editing, note
whether the change wanted is to the text or to the layout. A run of layout is
the signal. A run of text is this decision confirmed.

<!-- Compiled from tasks/ by scripts/compile-record.mjs. Do not edit below this line by hand. -->

## D10 · 2026-11-14 · Strict staging, with the end-of-turn check reporting only

**Decision** — The commit is the scene: `git commit` refuses an incomplete one,
through the `PreToolUse` hook and `.githooks/pre-commit`. The `Stop` hook
reports what the tree is missing and never sends a turn back. Chosen
2026-10-19 and recorded here, when the procedure first asked for it by name.
**Rejected** — Adapted staging, where the pull request is the scene: this is
one developer, and `rewrite` reaches `main` by merge (D8), not through pull
requests. Strict's refusing `Stop` hook: a turn here often stops mid-change on
purpose, to argue a design before writing it or to hand over a browser recipe,
and a hook that sent those turns back would be fought rather than followed.
**Why** — The commit already is a complete unit here, so strict costs nothing at
the commit. At the end of a turn the scene is often not meant to be finished yet.

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D11 · 2026-11-14 · CHANGELOG.md stays hand-written

**Decision** — One dated entry per commit, in prose, with the hash backfilled by
the next commit. It counts as a change's doc line and is not a protected file.
The procedure's changelog compiler (its Appendix F), its marker and the release
check are not installed.
**Rejected** — Compiling CHANGELOG.md from the task records at release.
**Why** — That compiler stops several developers colliding in one file at
release. This is one developer with no tags and no release schedule, and the
hand-written entries carry the reasoning a compiled one would not. Revisit if
either changes. First deferred 2026-10-19.

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D12 · 2026-11-14 · The record compiler reads the hand-written D0–D9 numbers

**Decision** — `scripts/compile-record.mjs` is the procedure's Appendix K, with
its number search accepting `D9.` as well as `D9 ·`. D0–D9 stay where and as
they are, above the marker, and the first compiled decision is D10.
**Rejected** — The appendix verbatim. It recognises only `D<n> ·`, would see no
number above the marker, and would number the next decision D1, which collides
with an entry cited across CLAUDE.md and the code.
**Rejected** — Renumbering or retitling D0–D9 to the compiled form. That edits
ten settled entries to suit a regular expression.
**Why** — The procedure says the old entries keep their numbers. This is what
it takes for the compiler to see them.

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D13 · 2026-11-14 · A task is done when its last record says Status: done

**Decision** — The compiled plan reads three states: no `## What was done` is
open, sections without the closing line are in progress, and a last section
carrying a `Status: done` line is done. The three tasks already closed (1.6, 2.1
and export-equations) each got a short appended section carrying that line, and
so did this one.
**Rejected** — The appendix's rule that any `## What was done` section means
done. Seven task files have one, and 3.1 has seventeen and is not finished, so
the plan would have reported the rewrite as done.
**Rejected** — Reading "closed" or "done" out of the prose. Wording that cannot
be checked mechanically drifts.
**Why** — A task here gathers one section per landing, which tasks/README.md
already said. Done has to be a line someone writes on purpose.

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D14 · 2026-11-14 · The check script stays Deno-native and strict-only

**Decision** — `.claude/hooks/check-unit.mjs` keeps its own Deno form and its
two modes (`--staged` refuses, `--tree` reports). It gains the procedure's new
checks: the compiled record current and staged, its hand-written head
untouched, a compiled decision never removed, a `Reviewed by:` line on every
record a commit adds, acceptance boxes that are checks rather than outcomes,
the shape of review items, and a tombstone that may be deleted though not
edited. Its tests are `.claude/hooks/check-unit.test.mjs` (`deno task
hooks:test`), cut from the procedure's Appendix J to this staging.
**Rejected** — The procedure's Appendix A script verbatim. It is written for
Node, and under Deno its `node:child_process` calls need `--allow-env`, which
is how the first attempt's hook silently failed on every turn in October. Its
`--pr` gate, release check and adapted mode serve nothing in this staging.
**Why** — Same rules, in the runtime the repo already uses, without the parts
this staging has no use for.

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D15 · 2026-11-14 · CI checks the compiled record; no pull-request gate

**Decision** — `.github/workflows/ci.yml` runs `compile-record.mjs --check`, so a
commit that reached a push without the hook (`--no-verify`, a clone without
`deno task hooks`) is caught there.
**Rejected** — The procedure's full pull-request gate (`check-unit.mjs --pr`):
the check script has no `--pr` mode here, see the decision above, and in strict
staging the gate is an optional backstop.
**Why** — The cheap half of the backstop catches the one thing a bypassed hook
would let through silently, a record out of step with its task files. A missing
doc line or task record shows up in review of the commit itself.

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D16 · 2026-11-14 · docs/SPEC.md is short and points at CLAUDE.md

**Decision** — `docs/SPEC.md` holds why Mandy exists, what 1.0 is and is not, a
two-paragraph architecture and the stack table. For everything about how the
code works it points to CLAUDE.md's Architecture section and docs/REWRITE.md.
**Rejected** — A full spec that restates the architecture.
**Why** — CLAUDE.md already records the how at length, with the why for each
mechanism. A second copy would drift, and a fresh session needs the what in one
page and a pointer to the rest.

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D17 · 2026-11-14 · No developer's guide

**Decision** — `docs/working-on-a-task.md` is not written. CLAUDE.md's Unities
section does not point to one.
**Rejected** — Writing the guide the procedure's 4.8 describes.
**Why** — It is for people who receive tasks, and there is one developer, who
also wrote the rules. tasks/README.md is the format and CLAUDE.md is the working
practice. Write the guide the day a second person works here.

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D18 · 2026-11-14 · A paste writes a reference link inline

**Decision** — The `referenceLink` Turndown rule moves to `front/legacy-storage.js` with the old save path, and fires only while stored HTML is being converted with its own source. A pasted or dropped fragment, and the table of contents, are converted without it, so a link carrying a `data-ref-label` stamp comes out inline. The `mermaid` rule moves and is gated the same way.
**Rejected** — Keeping `referenceLink` on the shared Turndown service, so a link copied within a document would paste back in its reference form.
**Why** — A fragment is parsed by `modelParse` with no reference definitions, so `[text][label]` came back as literal brackets rather than a link. The inline form always resolves. The model's own emitter already chooses the reference form for an edited link when the document still defines the label, so nothing about a document's own references is lost.

Source: [tasks/3.1-editing-core-rewrite.md](../tasks/3.1-editing-core-rewrite.md)

## D19 · 2026-11-14 · D4 is retired: no execCommand edits the document

**Decision** — D4 ("execCommand stays, and Mandy normalises after it") no longer describes anything that runs. The editing core is the model; every edit is a model command made from a cancelled `beforeinput`, and the one `execCommand` left in `front/` is the Edit menu's `copy`, which edits nothing. D4 stays in docs/DECISIONS.md as written, as the record of why the old core was built that way; this entry is what marks it retired.
**Rejected** — Editing D4's text to say it is retired, which the record's rule forbids for the hand-written D0–D9; and deleting it, which loses the reasoning the rewrite answered.
**Why** — D4's own text said it would be "marked retired, not deleted, when 3.1 ships", and the compiled record's only way to reverse a decision is a new one that names it. execCommand fires `input` and never `beforeinput`, so it cannot coexist with a core that owns every mutation.
Supersedes: D4

Source: [tasks/3.1-editing-core-rewrite.md](../tasks/3.1-editing-core-rewrite.md)

## D20 · 2026-11-19 · An empty paragraph is written as a blank line

**Decision** — An empty paragraph between two others is saved as one more
blank line, and extra blank lines in a file are read back as empty
paragraphs, so a gap typed with Enter survives save, reopen and copy.
**Rejected** — Drawing an empty paragraph with no height or with a marker, so
the screen never shows what the file cannot keep; and leaving the behaviour
alone while making Shift+Enter easier to discover.
**Why** — The user chose it on 2026-11-19. It is the only option of the three where the gap the user typed is the
gap they get, and the file still reads correctly as plain text. The cost is
that other markdown renderers collapse the gap, and that existing files with
stray double blank lines will show them.

Source: [tasks/1.12-blank-lines-kept.md](../tasks/1.12-blank-lines-kept.md)

## D21 · 2026-11-19 · Claude Code is the only agent here

**Decision** — Nobody works in this repository with another agent, so the
procedure's 4.10 is not installed: the instructions stay in CLAUDE.md, and
there is no `AGENTS.md`, no `.codex/hooks.json` and no Codex reader. The check
script's `doc` role names `AGENTS.md` anyway, as the procedure's does, so the
file counts as a doc line the day it exists.
**Rejected** — Installing 4.10: moving CLAUDE.md to `AGENTS.md` behind a
one-line import and adding the Codex bindings, which nobody here would run and
nobody could verify.
**Why** — Asked once, as the procedure says for a repository adopted before
0.5.0, and answered by Erez on 2026-11-19. Revisit the day a second agent
works here.

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D22 · 2026-11-23 · The planted scripts are the plugin's, unchanged

**Decision** — From 0.6.8 the gate, its tests and both compilers are the
plugin's files, copied byte for byte and checked against
`.claude/hooks/unities.manifest.json`. Mandy's own values are in
`.claude/hooks/unities.json`. A change Mandy needs from a script is asked of
the plugin as a task. The gate's tests run under Node (`deno task hooks:test`
is `node --test`), because every case spawns `node` whatever runs the suite.
**Rejected** — Keeping Mandy's own Deno-native copy with the new checks cut in
by hand, as D14 did. 0.6.8's gate refuses a planted copy that differs from the
manifest. The plugin's scripts do run under Deno, through the `run` value, but
not with the procedure's Deno line: measured here, it fails every `git` call, so
the hooks grant `--allow-run=git,deno,/bin/sh` and full `--allow-env` (the third
ask in tasks/unities-plugin-asks.md). That is the `--allow-env` failure D14 was
written against, met again and fixed in the invocation, not in the script.
**Why** — One copy of the rules, kept where they are tested. The D-number
change D12 made is no longer needed: D10 onwards are compiled, so the
compiler numbers from them and never has to read D0–D9.
Supersedes: D12, D14

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D23 · 2026-11-23 · The end-of-turn check sends a turn back once

**Decision** — Strict's `Stop` binding is the plugin's `--branch`: a turn that
ends with the uncommitted tree missing something is sent back once, and the
second pass ends with a note to Erez. A turn that stops mid-change on purpose
says so and ends on that second pass. Asking the plugin for a strict `Stop` that
only reports is tasks/unities-plugin-asks.md. The rest of D10 stands:
the commit is the scene, and the commit refuses.
**Rejected** — Pointing `Stop` at the adapted mode with `UNITIES_SCENE=pr` so
that it only advises. In adapted, `--branch` measures from the merge base with
`main`, and this repo works on `main`, so it would most likely report nothing.
Also rejected: leaving `Stop` out, which loses the check entirely.
**Why** — Chosen by Erez on 2026-11-23 from three options. Of the two that
are available now, one extra pass on a deliberate stop costs less than an
end-of-turn check that never fires.
Supersedes: D10

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D24 · 2026-11-23 · Work a task still owes is an open box

**Decision** — The plugin's done rule holds: a task with a `## What was done`
section and no open box is done, and one with an open box is
`recorded, N boxes open`. The four tasks with records that are not finished —
1.1, 1.12, 3.1 and 6.8 — each gained a dated **Acceptance** block at the end of
their Context, with a box for each piece still owed. The `Status: done` lines
already written stay where they are and no longer decide anything.
**Rejected** — Asking the plugin for a configurable done marker and leaving the
plan wrong until it ships. Under 0.6.8 the plan would read the four as done,
the rewrite among them.
**Why** — Chosen by Erez on 2026-11-23. A box names what is left. A hidden
line names only that someone thought it was finished.
Supersedes: D13

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D25 · 2026-11-23 · CHANGELOG.md stays hand-written, through the configuration

**Decision** — D11 stands under 0.6.8. In `.claude/hooks/unities.json`, `shared`
matches nothing, `CHANGELOG.md` is in the `doc` role and `releaseFiles` matches
nothing. `scripts/compile-changelog.mjs` is copied in because the manifest lists
it, but no task runs it and nothing calls it.
**Rejected** — Leaving it out. The gate would report it missing on the first
commit that touches a planted script.
**Why** — D11's reasons have not changed: one developer, no tags, no releases.

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D26 · 2026-11-23 · No note for source changed without a test

**Decision** — The old gate's note when source changed with no test change is
gone, and nothing replaces it. `required` stays doc and task, so a missing test
is neither refused nor mentioned. CLAUDE.md's rule that a change no suite can
reach gives its browser recipe in the CHANGELOG entry still stands. It is now
held by the reader rather than by a note.
**Rejected** — Adding `test` to `required`. Many changes here have no suite
that can reach them, and a refusal would be answered with an empty test.
**Rejected** — Asking the plugin for a "notes" role. The cold reader already
asks what a change did that nothing records.
**Why** — The plugin's gate has no advisory output, and the note never refused
anything.

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D27 · 2026-11-24 · Reload all is Reload, once per tab, on screen

**Decision** — `reloadAllTabs()` switches to each tab with a file and calls the
existing `reloadFile()`, then switches back to the tab it started on. Cancel on
an edited tab keeps that tab and the run goes on.
**Rejected** — reading each background tab's file straight into its parked
bundle or storage without switching to it, and stopping the whole run on the
first Cancel.
**Why** — tabs do not act on each other's state. `reloadFile` and its guard only
ever ask about the document on screen, so switching first is the only way to
reuse them unchanged. This is the same reason `requestCloseTab` switches before
it asks. Cancel in that dialog means "keep this document", and when one tab of
five is edited, keeping it is no reason to leave the other four stale.

Source: [tasks/4.14-reload-all.md](../tasks/4.14-reload-all.md)

## D28 · 2026-11-24 · An edited tab lifts the cover for its question

**Decision** — Reload all runs under an opaque `busy()` cover, and an edited tab
takes the cover down for Reload's question and puts it back up after the
answer.
**Rejected** — asking every edited tab's question up front, in a pass over the
tabs before the cover goes up; and a see-through cover over the switching.
**Why** — the question is about a document you have to be able to see, and
lifting the cover is how most apps handle it (Erez's call). Asking up front
would mean a second pass over the tabs before the real one. A see-through cover
would still show the switching it is there to hide.

Source: [tasks/4.14-reload-all.md](../tasks/4.14-reload-all.md)

## D29 · 2026-11-19 · A copy keeps the gap as text the reader sees, not as markdown

**Decision** — Ctrl/Cmd+C and Edit → Copy go on writing the plain text a
reader sees, and an empty paragraph between two others at the top level is one
more blank line in it — so a run of plain paragraphs copies as
the file's bytes less the final newline, for an LF file. In the HTML such a paragraph keeps a `<br>`, the spelling Word
and Google Docs give an empty paragraph, so a receiving application draws it.
The same reach as the file's rule, and asked of the model as the file asks
it — a block is written when it emits bytes — so not at the ends of the copy,
not inside a container. The plain text is built by marking each such paragraph
with a private-use character the copy does not already hold and replacing the
marker and the two newlines after it with one newline once `innerText` has been
measured.
**Rejected** — Making the plain text the model's markdown for the selection:
it would put `**` and `#` into every copy of formatted text pasted into a plain
field, which is what Export → Copy markdown is for, and a selection starting
mid-block has no markdown of its own to cut from. And writing the plain text
from a `<br>` in the empty paragraph: measured 2026-11-19, `innerText` gives
`<p>a</p><p><br></p><p>b</p>` five newlines in Blink and Gecko and four in
WebKit, against two for the same paragraphs with no gap, so no engine gives
the one extra line and two of them disagree.
**Why** — A copy is for pasting somewhere else, and plain text that is the
reader's text is what every editor people arrive from writes. The marker makes
the answer the same in all three engines.

Source: [tasks/1.12-blank-lines-kept.md](../tasks/1.12-blank-lines-kept.md)

## D30 · 2026-11-19 · A gap read back from a file holds an Enter's separator

**Decision** — An empty paragraph `modelParse` makes of an extra blank line
carries a line end and then that line as its separator, the shape an Enter's
empty paragraph has, so the top level holds one byte more than the file at
each gap and the joiner writes it back without.
**Rejected** — Holding the blank line alone, which keeps the top level an exact
tiling of the file, and converting it to an Enter's shape on the first edit.
Built first and probed: every edit path that takes a block's separator over —
a split, a removal, an insertion after it — reads it before any touch, so Enter
in the gap wrote one blank line too many and a removal left the block before it
with no blank line under it, and each path would have needed teaching.
**Why** — With an Enter's shape a parsed gap is an empty paragraph made by
Enter in every respect but its `source`, so no edit needs to know where it came
from; nothing reads the top level as a concatenation, only through the joiner,
and a container's children, where a gap never is, still tile it exactly.

Source: [tasks/1.12-blank-lines-kept.md](../tasks/1.12-blank-lines-kept.md)

## D31 · 2026-11-19 · A list beside a gap joins across it

**Decision** — Making a paragraph a list item beside a list of the same kind,
with only gaps between them, joins the two lists and takes the gaps out.
**Rejected** — Refusing the command and keeping the gap; and giving the new
list a different bullet character, which markdown reads as a separate list, so
the gap survives at the cost of mixed bullets.
**Why** — The user chose it on 2026-11-19. Markdown keeps two lists of a kind
apart only with something between them that is not a blank line, so the file
would reopen as one list without the gap whatever the screen drew; joining is
what the command did before a file's gaps were read back.

Source: [tasks/1.12-blank-lines-kept.md](../tasks/1.12-blank-lines-kept.md)

## D32 · 2026-11-19 · A list or a quote over a selection drops the gaps inside it

**Decision** — Bulleted list, Numbered list and Blockquote over a selection
covering gaps take the empty paragraphs between two of the formatted blocks
out of the document, and leave the ones at either edge of the selection where
they are; a selection holding nothing but gaps is refused as before.
**Rejected** — Refusing the command, with a notice saying the gap is why.
**Why** — The user chose it on 2026-11-19. A gap cannot be a list item, and
one inside a list or a quote is not written to the file, so formatting around
it would draw what the file cannot keep; until stage 3 the same selection
formatted, because the file's gap was not a block to be in the way.

Source: [tasks/1.12-blank-lines-kept.md](../tasks/1.12-blank-lines-kept.md)

## D33 · 2026-11-19 · A file's line ending is the document's, sniffed once

**Decision** — `modelParse` records the commonest line ending in the file as
the document's and holds the text as LF; `modelSerialise` writes every line
ending as the document's. A uniformly CRLF file comes back byte for byte and
an edit in it writes only CRLF. A file whose line endings are mixed is written
wholly in its commonest one on its first save, edited or not.
**Rejected** — Keeping each block's bytes as the file had them and teaching
every place that composes bytes to use the document's ending, and every affix
check to ignore a trailing `\r`: about eighty sites, each a place to forget,
and the model's bytes and the parser's would still disagree. Recording each
line's own ending so a mixed file keeps its mix: a line's ending would have to
follow it through every split, merge and paste, for a file that is almost
always an accident.
**Why** — A line ending is whitespace nobody can see, the category D3 already
narrows D1 for; a mixed file is the damage D3 describes, not a spelling an
author chose. A uniform file is the case worth keeping exactly, because
rewriting every line of it would be the whole-file diff D1 exists to prevent,
and that is what this keeps.

Source: [tasks/1.13-crlf-files.md](../tasks/1.13-crlf-files.md)

## D34 · 2026-11-19 · The sniff normalises line endings itself

**Decision** — `sniffMarkdownStyle` turns `\r\n` and a lone `\r` into `\n`
before it reads, so whatever hands it a file gets the same answer for any
line ending.
**Rejected** — Normalising in `adoptMarkdownStyle` in `app.js`, the one caller
that hands it a file: it would fix today's caller and leave the function
wrong for the next one. Having `modelParse` hand its LF text to the sniff:
it ties the style module to the model's door for one `replace`.
**Why** — The sniff's answer is a fact about the file's conventions, and a
line ending is not one of them (D33); a pure function that is right for every
input is the cheapest place to keep that true.

Source: [tasks/1.14-crlf-wrap-width.md](../tasks/1.14-crlf-wrap-width.md)

## D35 · 2026-11-20 · A gap inside a quote is kept

**Decision** — An empty paragraph between two blocks of a quote is saved as one
more `>` line, and a run of extra `>` lines in a file is read back as that many
empty paragraphs, as at the top level.
**Rejected** — Leaving a quote's gap drawn and not saved, recorded as a limit.
**Why** — The user chose it on 2026-11-20. It is the promise D20 made, kept one
level in; and unlike a list, a quote is where a verse is quoted.

Source: [tasks/1.12-blank-lines-kept.md](../tasks/1.12-blank-lines-kept.md)

## D36 · 2026-11-20 · A list holds no gap

**Decision** — A list item holds no gap: Enter in one starts a new item as
before, an extra blank line inside an item reads as nothing, and a gap pasted
or dropped into an item is dropped.
**Rejected** — Showing and saving an extra blank line inside an item.
**Why** — The user chose it on 2026-11-20. A gap cannot be typed in an item,
since Enter there starts a new one, and an extra blank line in a list means
nothing to any other markdown reader, so it would be a gap only Mandy sees.

Source: [tasks/1.12-blank-lines-kept.md](../tasks/1.12-blank-lines-kept.md)

## D37 · 2026-11-20 · The exports show a gap

**Decision** — The HTML, PDF and Word exports draw a gap as a blank line,
wherever the file writes one; an empty paragraph the file does not write is
not drawn.
**Rejected** — Drawing the document as any markdown viewer would, with no gap.
**Why** — The user chose it on 2026-11-20. An export is the document as Mandy
shows it, and a song exported to PDF without its verse gaps is the bug this
task began with, one step further on.

Source: [tasks/1.12-blank-lines-kept.md](../tasks/1.12-blank-lines-kept.md)

## D38 · 2026-11-20 · A paste keeps the gaps copied out of Mandy

**Decision** — A paste keeps a gap that a copy out of Mandy marked as one, and
goes on dropping the empty paragraphs any other application leaves.
**Rejected** — Keeping every empty paragraph a paste brings, Word's and Google
Docs' blank lines included; and keeping none, with Paste markdown the way to
bring gaps in.
**Why** — The user chose it on 2026-11-20. A copy and a paste within Mandy
should give back what was copied, while the blank lines another application
puts in its HTML are the ghost lines `sanitisePastedHtml` exists to remove.

Source: [tasks/1.12-blank-lines-kept.md](../tasks/1.12-blank-lines-kept.md)

## D39 · 2026-11-20 · Only a block that renders bare keeps its edge whitespace

**Decision** — The rendering trim keeps a block's own edge whitespace only for
a block whose opening token is hidden, a tight item's paragraph, and trims
every other rendering whole. A block with an inline tree and no opening token
to ask is treated as bare too, keeping the older and more careful answer; none
of the oracle's 1,093 inline-bearing leaves takes that branch.
**Rejected** — Leaving the trim as it was and removing the whitespace text
nodes beside a block's element after it is built; and asking whether the
rendering ends in a closing tag.
**Why** — The first cleans up after a wrong answer rather than giving the right
one, and would have to tell a paragraph's own text from markdown-it's line end
again. The second cannot tell `a <strong>b</strong> `, a bare paragraph whose
trailing space is content, from `<p>a </p>`. Whether the block has a tag of its
own is the one fact that decides it, and the token says so.

Source: [tasks/1.12-blank-lines-kept.md](../tasks/1.12-blank-lines-kept.md)

## D40 · 2026-11-21 · Blockquote keeps the gaps inside a selection

Supersedes: D32

**Decision** — Blockquote over a selection keeps the gaps between the blocks it
wraps or unwraps, and leaves the ones at the selection's edges out of it. The
two lists go on dropping the gaps between, as D32 decided for them.
**Rejected** — Dropping them, as D32 did for all three.
**Why** — The user chose it on 2026-11-21. D32 dropped a quote's gaps because
one inside a quote was not written; since a quote's gap is kept (the decision
above), that reason is gone for a quote and stands for a list.

Source: [tasks/1.12-blank-lines-kept.md](../tasks/1.12-blank-lines-kept.md)

## D41 · 2026-11-21 · A split drops a line break at its cut, but not one opening the second half

**Decision** — Enter drops a soft break at the cut from either half, and a hard
break from the end of the first half, and keeps a hard break that opens the
second half.
**Rejected** — Keeping every break at the cut, as before; and dropping every
one, hard breaks opening the second half included.
**Why** — A paragraph cannot end in a break anyone sees: kept, the half ending
in one writes an empty last line, which is a blank line in the file and reopens
as a gap the screen never showed. A soft break opening a paragraph is nothing
either. A hard break opening one is a blank line the reader sees, and a
paragraph may open with one, so dropping it would delete what is on screen.

Source: [tasks/1.12-blank-lines-kept.md](../tasks/1.12-blank-lines-kept.md)

## D42 · 2026-11-21 · Word writes a quote of paragraphs as one paragraph each

**Decision** — The Word export writes a quote as one Word paragraph per child,
each with the quote's indent and border, a gap among them as an empty one and a
nested quote the same way one indent further in; a child that is not a
paragraph — a heading, code, a list — is a paragraph of its text, as the whole
quote used to be.
**Rejected** — Keeping a quote as one Word paragraph and drawing its gap as a
line break inside it.
**Why** — A quote drawn as one paragraph runs its paragraphs together, which
was already wrong before a gap was kept, and a break inside it is two lines
tall where a gap at the top level is one; one Word paragraph per child gives
both the same spacing as the rest of the document.

Source: [tasks/1.12-blank-lines-kept.md](../tasks/1.12-blank-lines-kept.md)

## D43 · 2026-11-21 · A pasted gap is marked with a NUL on its way through Turndown

**Decision** — The `mandyGap` Turndown rule writes a marked gap as a line
holding `\u0000G`, which `htmlFragmentToMarkdown` then removes, leaving the
extra blank line.
**Rejected** — A private-use character such as U+E000, chosen to be absent from
the fragment; and a bare blank line.
**Why** — Measured 2026-11-21: Turndown drops U+E000 from a rule's output, so the
mark vanished before it could be removed, and it collapses blank lines between
blocks to one, so a bare blank line would be lost the same way. A NUL survives
Turndown, as the table rules' marks already rely on, and parsed HTML cannot hold
one, so it can only ever be the mark.

Source: [tasks/1.12-blank-lines-kept.md](../tasks/1.12-blank-lines-kept.md)

## D44 · 2026-11-28 · The end-of-turn check only reports, as the plugin's does

**Decision** — From 0.7.0 the plugin's strict `Stop` tells the agent what the
uncommitted tree is still missing and never refuses the turn. Mandy takes it as
it comes, with no value set: a scene ends at its commit, a turn may end to ask,
and a change that is abandoned is reverted. This is the 2026-11-14 decision
again, now held by the plugin's gate and not by a mode of Mandy's own.
**Rejected** — Staying on 0.6.8 to keep the turn that is sent back once. D23
chose that only because reporting was not on offer, and said so.
**Why** — It is the first of the three asks in tasks/unities-plugin-asks.md,
answered. The commit still refuses, through the `PreToolUse` hook and
`.githooks/pre-commit`.
Supersedes: D23

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D45 · 2026-11-28 · A pasted quote's chain is composed, not parsed again

**Decision** — `modelAdoptBlocks` keeps the chain a block inside a pasted quote
recorded and puts the landing quote's prefix and the landing column in front
of each line of it.
**Rejected** — Writing the pasted quote as text at its landing place and
parsing it again, the way Format → Blockquote wraps and unwraps.
**Why** — The toggle parses a top-level block it already holds; a paste would
have to rebuild the landing block's containers as text to parse inside them,
before the split and the merges the insertion still has to make. The affixes a
pasted block recorded are right for its own bytes and only move, which the
sweep over torture.md checks byte for byte.

Source: [tasks/1.15-pasted-quote.md](../tasks/1.15-pasted-quote.md)

## D46 · 2026-11-28 · The landing column is the emitter's

**Decision** — When the landing block's chain holds a `>`, the column pasted
items, fences and chains move by is read through `modelItemAffix`, which stops
at a quote. When it holds none, it is the nearest item's, as before.
**Rejected** — `modelItemAncestor` everywhere, as before, which finds an item
above a quote too. `modelItemAffix` everywhere, which the first draft did.
**Why** — A landing block in a quote inside an item has the item's indent in
its chain already. Adding it again wrote `  >   - x` for a pasted list and
would have written `  >   > q` for a pasted quote. This also moves what Format
→ Code writes for a code block made in such a quote, to `  > ` and the fence.
The two landings under "Found on the way" whose chain was never recorded have
nothing carrying the indent, and the reader found that `modelItemAffix` alone
moved a list or fence pasted there, and a code block made there, out of the
list; they are wrong either way and keep the bytes they had.

Source: [tasks/1.15-pasted-quote.md](../tasks/1.15-pasted-quote.md)

## D47 · 2026-11-28 · Blank lines inside a pasted container take the landing quote

**Decision** — A blank line between two blocks of a pasted container is written
as the landing quote's bare `>`, and a `>` line there is moved as a chain is.
**Rejected** — Leaving the separators as parsed and fixing only the chain.
**Why** — A pasted item holding a quote, landing in a quote, would still end
the landing quote at its blank line, so the chain fix alone leaves its own
case broken. The same line fixes a loose list pasted into a quote, which had
the fault with no pasted quote in it.

Source: [tasks/1.15-pasted-quote.md](../tasks/1.15-pasted-quote.md)

## D48 · 2026-11-28 · A bare `>` line is written without a space after it

**Decision** — On adoption a line that is nothing but a quote chain loses its
trailing whitespace, in a gap block's bytes and in a separator.
**Rejected** — Keeping the pasted bytes, which is what a fence gets.
**Why** — Turndown writes every blank line of a quote as `> `. Before this
task those lines were the only ones of a pasted quote to keep their `>`; with
the quote kept they would put trailing whitespace on each. The emitter already
writes an empty quoted line as `>`, and D3 leaves invisible whitespace out of
fidelity.

Source: [tasks/1.15-pasted-quote.md](../tasks/1.15-pasted-quote.md)

## D49 · 2026-11-28 · A lazy line is not indented under a bullet

**Decision** — A line of a pasted quote that recorded no `>` gets the landing
quote's prefix and nothing else, so under a bullet it is written flush left.
**Rejected** — Giving it the item's indent, which is what its bytes would be
if the quote had been typed there.
**Why** — The emitter takes no item affix inside a quote, so an indent on that
line would have to live in the chain as a prefix with no `>` in it, which
`modelBlankSeparator` and the gap joiner both read as a line outside the quote.
Flush left it is still a lazy continuation and parses to the same quote.

Source: [tasks/1.15-pasted-quote.md](../tasks/1.15-pasted-quote.md)

## D50 · 2026-11-28 · A pasted heading's shape is moved, and the emitter is left alone

**Decision** — `modelAdoptBlocks` adds the landing column to a pasted heading's
`open` and `underline`.
**Rejected** — Having `modelEmitLeaf` give a heading its item's indent like any
other leaf, with `open` recorded without it.
**Why** — A parsed heading's `open` holds its indent already, and stage 1
pinned that the shape plus the chain is the heading's own source. Changing the
emitter would change what every heading in an item is written from, to fix the
one path that puts a heading somewhere new.

Source: [tasks/1.16-pasted-heading.md](../tasks/1.16-pasted-heading.md)

## D51 · 2026-11-28 · A two-line setext heading's second line is written flush left

**Decision** — Only `open` and `underline` move, so the second content line of
a pasted setext heading of two lines carries no indent.
**Rejected** — Indenting every content line, which needs the emitter to know a
heading's continuation indent.
**Why** — The shape has no field for it: a setext heading parsed inside an item
with two indented lines records no shape at all and is refused on edit, an
older limit. Flush left the line is a lazy continuation, and the file reopens
with one heading inside the item.

Source: [tasks/1.16-pasted-heading.md](../tasks/1.16-pasted-heading.md)

## D52 · 2026-11-28 · A heading under a pasted item moves as far as that item's content did

**Decision** — The columns added to a heading are the landing column at the
top of what was pasted, and under a pasted item the difference between the
column its marker ended at before and after the move. They are added as spaces
after whatever indent the heading had.
**Rejected** — Moving every heading by the landing column through
`modelShiftIndent`, which the first draft did.
**Why** — A tab-marked item pasted two columns in still starts its content at
column 4, so its heading must not move, and `modelShiftIndent` rounds a move
to whole tabs when the indent holds one; the reader found the draft turned
such a heading into a code block. Spaces after the indent add exactly the
columns asked for, where a tab after them would swallow some.

Source: [tasks/1.16-pasted-heading.md](../tasks/1.16-pasted-heading.md)

## D53 · 2026-11-28 · A heading that opens a list item is given a shape

**Decision** — A heading directly inside a list item has its shape read with
the item's prefix taken off, so one that opens its item records a shape.
**Rejected** — The refusal stage 1 chose and pinned with a `model` check: a
heading whose line does not start as a heading records `null`, and the emitter
throws on it.
**Why** — The refusal was written as "a spelling the model does not have
rather than one it could guess at". For this shape nothing is guessed: the
marker is the item's, already recorded, and the rest reads as a heading. And
the cost of refusing was not a block left alone but a document that could not
be saved after one keystroke in it.

Source: [tasks/1.17-heading-opening-an-item.md](../tasks/1.17-heading-opening-an-item.md)

## D54 · 2026-11-28 · A heading in a list item is written from where it sits

**Decision** — The emitter gives a heading its item's marker or continuation
indent on every line, as it gives a paragraph, and the shape holds only what
is past that.
**Rejected** — The first draft: a `marked` flag for a heading behind a marker,
with every other heading's `open` and every underline still holding an
absolute indent. And task 1.16's choice to leave the emitter alone and move
the shape.
**Why** — An indent recorded as bytes goes stale whenever the item moves, and
nothing told the heading. The reader found the draft wrote a setext heading
opening an item as a paragraph after a list switch, and a deep heading as a
code block after an unwrap; a heading further down an item was already
written outside a list switched to numbers, before any of this. Read from the
item at the moment of writing, none of that can happen.
Supersedes: D50

Source: [tasks/1.17-heading-opening-an-item.md](../tasks/1.17-heading-opening-an-item.md)

## D55 · 2026-11-28 · A heading the item's prefix does not fit stays absolute

**Decision** — A heading in an item whose lines do not start with the item's
marker or indent keeps the shape read from its own column 0, marked
`absolute`, and the emitter adds nothing to it.
**Rejected** — Recording no shape for it, which refuses the document. Reading
it positionally anyway.
**Why** — That is how every heading in an item was written until now, so such
a heading is no worse off, and no oracle heading is one. It is a narrow case:
a line indented short of its item's column, or to the same column in other
bytes, a tab under an item that continues with spaces. Reading the second as
the item's prefix would write the heading back in the item's bytes on any
edit, where it kept its own before.

Source: [tasks/1.17-heading-opening-an-item.md](../tasks/1.17-heading-opening-an-item.md)

## D56 · 2026-11-28 · A two-line setext heading under an item keeps its indent on every line

**Decision** — Every line of a heading in an item takes the item's indent, so
a setext heading of two lines is written indented on both and on its
underline, pasted or edited.
**Rejected** — Task 1.16's lazy second line.
**Why** — That decision followed from the shape having one indent to record.
Positional, every line gets the item's, and the heading is written the way it
would have been typed.
Supersedes: D51

Source: [tasks/1.17-heading-opening-an-item.md](../tasks/1.17-heading-opening-an-item.md)

## D57 · 2026-11-28 · What is under a pasted item moves as far as its content did

**Decision** — On adoption an item's continuation indent, the items, fences
and quote chains under it move by the columns its content moved, measured off
its marker before and after.
**Rejected** — The landing column for all of them, as before.
**Why** — A positional heading is written at its item's continuation indent,
so that indent has to be right. For a tab-marked item pasted two columns in
it was not: the marker's tab swallows the move, the content stays at column
4, and the indent was moved to column 8, which also wrote a paragraph there
as a code block. Task 1.16's reader named that fault and left it for a task;
it is fixed here because this change stands on it. With spaces the two
measures are the same number. The measure is taken only where the landing has
no quote chain: behind a `>` the parser places a line's tab stops in a way
this file's column count does not predict, and the second reader found the
measure moved what was under a tab-marked item out of it there, where the
landing column had been right.

Source: [tasks/1.17-heading-opening-an-item.md](../tasks/1.17-heading-opening-an-item.md)

## D58 · 2026-11-28 · An empty setext heading is written as hashes

**Decision** — A setext heading with no text is written as its level's `#`
run, and content typed in front of a closing run with no space before it gets
one.
**Rejected** — Leaving both, which are wrong at the margin too and older than
this task.
**Why** — Both were unreachable inside an item while such a heading threw,
and reachable there now: Enter at the start of a setext heading wrote `===`
as a paragraph. An underline with nothing over it is not a heading in
markdown, so there is no setext spelling to keep.

Source: [tasks/1.17-heading-opening-an-item.md](../tasks/1.17-heading-opening-an-item.md)

## D59 · 2026-11-28 · A heading that opens its item writes no indent of its own

**Decision** — The emitter drops the leading whitespace of a positional
heading's `open` when the heading is its item's first child.
**Rejected** — Writing it after the marker, as recorded.
**Why** — After a marker a space is the item's pad. It moves the item's
content column out from under a setext underline written at the item's
indent, and the heading comes back as a paragraph holding `===`; four are a
code block. A parsed heading never has such an indent, the marker having taken
the pad; Enter in a heading indented past its item makes one.

Source: [tasks/1.17-heading-opening-an-item.md](../tasks/1.17-heading-opening-an-item.md)

## D60 · 2026-11-28 · Two shapes stay refused

**Decision** — `- > # h` and `- - # h` record no shape and the emitter still
throws on an edit to one.
**Rejected** — Keeping the marker, and the `>`, in the heading's `open`.
**Why** — Recorded marker bytes are what the second decision exists to avoid.
A paragraph in either place carries them in its leading affix and has the
faults that follow: task 1.15 lists the first, and the reader measured the
second (`- - pp`, Enter, writes two outer items for one inner list). A loud
refusal is better than joining them.

Source: [tasks/1.17-heading-opening-an-item.md](../tasks/1.17-heading-opening-an-item.md)

## D61 · 2026-11-29 · Reload all silences each reload with an option on reloadFile

**Decision** — `reloadFile({ announce })`, true by default, with Reload all
passing `false` and showing one summary toast of its own.
**Rejected** — a second reload function for Reload all to call, and swapping
out `notify` for the length of the run.
**Why** — a second function would be a second Reload to keep in step with the
first, which is what stage 1 set out not to have. Swapping a global for the
length of an async run would also silence any toast another part of the app
raised meanwhile, errors included. The option leaves one Reload, which still
decides every other notice itself.

Source: [tasks/4.14-reload-all.md](../tasks/4.14-reload-all.md)

## D62 · 2026-11-30 · A repeated toast is merged in notify(), for every toast

**Decision** — `notify()` merges a toast into one already on screen with the
same message and severity and no actions, showing a count, for every caller.
**Rejected** — merging only Reload all's errors inside `reloadAllTabs()`, and
dismissing errors on a timer.
**Why** — the same message stacking is a property of the toast, not of Reload
all: a failing save pressed three times stacks the same way. Doing it in the one
place every toast is built covers them all. Errors staying until closed is the
rule that makes them readable, and a count keeps it without the pile.

Source: [tasks/4.15-repeated-error-toasts.md](../tasks/4.15-repeated-error-toasts.md)

## D63 · 2026-11-30 · Every call holds a merged toast, and it goes when all let go

**Decision** — each `notify()` call gets a handle of its own, and a merged
toast is taken back by its handles only when every call that merged into it has
let go. The close button and the timer remove it outright.
**Rejected** — one shared handle, where any caller's handle removes the toast,
which the review's case "closed with the handle from any one of the calls"
describes.
**Why** — two overlapping PDF exports share one "Generating PDF…" toast, and a
shared handle let the first to finish take it away while the second was still
working. Nobody takes an error back through its handle, so for the errors this
task is about the close button is what removes one, and it still does at once.

Source: [tasks/4.15-repeated-error-toasts.md](../tasks/4.15-repeated-error-toasts.md)

## D64 · 2026-12-06 · The markdown-it 15 bump is not taken with the 0.7.5 upgrade

**Decision** — The root `deno.json` and `deno.lock`, which an `ncu` run moved
from markdown-it 13.0.1 to 15.0.3, stay out of the commit that brings the
Unities up to 0.7.5. They are left in the tree for the work that moves the app
and the suite to 15 together.

**Rejected** — Taking the bump with this commit, either as it is, which commits
a failing `model` check ("no token in the oracle carries a meta"), or with the
token clone copying `meta` so that the check passes.

**Why** — The app loads markdown-it 13.0.1 from the CDN, and the suite exists to
parse with the same configuration as the app. Making the check pass would leave
the suite measuring a parser the app does not run, with nothing failing to say
so. Version 15 also records a reference's label in `token.meta`, which is close
to what `referenceAwareLink` exists to do, so the upgrade needs a design
decision about that rule rather than a patch. The rule that dependency bumps
ride along names `server/deno.json`, and this bump breaks a check where those
did not.

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D65 · 2026-12-06 · The model suite takes markdown-it 15 while the app stays on 13

**Decision** — The root `deno.json` and `deno.lock` move the `model` suite's
markdown-it to 15.0.3. The check on `meta` accepts a reference's `{ label }`
and nothing else. The app keeps loading 13.0.1 from the CDN.

**Rejected** — Leaving the bump out until the app moves with it, which D64
chose. Also copying `meta` in the token clone so that the old check passes
unchanged, which would remove the tripwire instead of narrowing it.

**Why** — D64's reason was that the suite would measure a parser the app does
not run. Measured, the two parse every markdown file in the repo identically,
tokens and rendering, apart from `meta`, which nothing in `front/` uses. The
`{ label }` 15 writes is a string that nothing writes to, so sharing it between
undo states is harmless. The check is still worth having for anything else a
later parser might put there. It also ends the rule recorded in
docs/REWRITE.md on 2026-09-11, that the suite's pin and the CDN's are kept in
step; that file now points here.
Supersedes: D64

Source: [tasks/markdown-it-15-suite.md](../tasks/markdown-it-15-suite.md)

## D66 · 2026-12-06 · The recorded Firefox failure is the next task after Erez's hand runs

**Decision** — This task is the first thing worked on once Erez has finished
the hand runs open on 2026-12-06: tasks/1.15-pasted-quote.md's paste,
tasks/1.12-blank-lines-kept.md's stage 4, tasks/4.15-repeated-error-toasts.md's
and tasks/markdown-it-15-app.md's. Nothing else is started before it.

**Rejected** — Leaving it in the plan's file-name order, which puts it among
the 6.x items and behind every open 1.x and 4.x task. Also renaming the file to
sort first, which would make its number say something the other task numbers
do not.

**Why** — The open boxes that wait on a spec passing in three engines cannot be
closed honestly while one Firefox failure is expected and unnamed, and each
new record that quotes the phrase makes it harder to trace. Erez asked for it
next.

Source: [tasks/6.9-the-recorded-firefox-failure.md](../tasks/6.9-the-recorded-firefox-failure.md)

## D67 · 2026-12-07 · The opening line records the continued chain, and the emitter writes the marker

**Decision** — A block on the line a quote opens its item on records that
line's chain as the item's continuation lines carry it (`  > `), and the
emitter writes the item's marker in place of the content indent on the first
line of whichever block opens the item through the quotes.
**Rejected** — Keeping the chain as read off the line (nothing) and teaching
each place that copies a chain for a new block to work out the continued one;
there are a dozen of them, and every new one would have to know. Also
rejected: recording `- > ` as the first line's chain, which every one of those
copies would then carry to a new block as a second marker.
**Why** — It is how an item's own marker already works: recorded once,
written by the first block, a continuation indent everywhere else. With the
continued chain recorded, a block made by a split, a paste or the gap joiner
copies the right chain without knowing about the case, and a block that
becomes first after a deletion writes the marker. Not when the block left
first is a quote's `>` gap, as before this change; the app has no edit that
leaves one there.

Source: [tasks/1.18-quote-opening-an-item.md](../tasks/1.18-quote-opening-an-item.md)

## D68 · 2026-12-07 · An item opening inside such a quote is left as it is

**Decision** — `- > - x`, an item opening inside the quote on the line the
outer item opens on, keeps what it recorded before, and so does the inner
item.
**Rejected** — Reading it as well, which needs the inner item's marker read
off the right column first.
**Why** — The inner item's marker is read off the line's start, so it is the
outer item's marker; nothing recorded below it can be trusted, and fixing that
is a parse fault of its own. A paste into it writes what it wrote before.

Source: [tasks/1.18-quote-opening-an-item.md](../tasks/1.18-quote-opening-an-item.md)

## D69 · 2026-12-07 · How the code works lives in docs/architecture/, and CLAUDE.md points to it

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

Source: [tasks/claude-md-split.md](../tasks/claude-md-split.md)

## D70 · 2026-11-12 · A click is judged by where its press began

**Decision** — the document's click-away listener ignores a click whose press began inside the format bar, through a capture-phase `mousedown` flag that the click spends and a keyboard click (`detail` 0) never reads.
**Rejected** — changing `inline-code-links.spec.mjs`'s gesture for Gecko, which would have hidden a bug present in every engine; making the format buttons act on `click` instead of `mousedown`, which would let the press take the editor's selection; not re-showing the bar after Code, which would leave nothing to press a second time.
**Why** — the release after a press on a button can land off a bar that moved under it, and the click then targets a common ancestor; where the press began is the only thing that says the person was using the bar.

Source: [tasks/format-bar-click-away.md](../tasks/format-bar-click-away.md)

## D71 · 2026-10-03 · A stray `$` is judged by asking the parser about the whole block

**Decision** — after a block's leaves are emitted, each unescaped `$` in fresh text whose escaping changes the block's sequence of `math` tokens takes a backslash, leftmost first, repeated until none does; only fresh bytes are ever escaped.
**Rejected** — escaping every typed `$`, which writes `\$5` for every price a person types; extending `modelEscapeText`'s per-leaf judgement, which cannot see a partner `$` in another leaf; escaping the untouched `$` of a pair, which rewrites bytes nobody edited.
**Why** — maths pairs straight through a mark's delimiters, so only the whole block can say whether a `$` pairs, and the parser is the only judge that agrees with the parser.

Source: [tasks/typed-dollar-whole-block.md](../tasks/typed-dollar-whole-block.md)

## D72 · 2026-12-07 · Backticks and dollars are judged in one pass, on one signature

**Decision** — the whole-block pass takes `$` and backtick candidates together and compares the block's `math` and `code_inline` tokens as one sequence.
**Rejected** — a second pass for backticks after the `$` one, which would judge each character against a block the other pass has not settled; escaping every typed backtick, which writes `` \` `` into prose that only mentions one.
**Why** — the two constructs interact: a code span hides a `$` from `mathSpan`, and an equation hides a backtick from the code-span rule, so escaping one can change what the other pairs with, and only a judgement on both at once is stable.

Source: [tasks/typed-dollar-whole-block.md](../tasks/typed-dollar-whole-block.md)

## D73 · 2026-12-07 · A run of typed backticks is one candidate, and a block that already parses right is left alone

**Decision** — a run of backticks typed side by side is escaped whole or not at all, and the pass escapes nothing once the block parses as it would with every candidate escaped, checking that before the first escape too.
**Rejected** — judging each backtick alone on "escaping it changes the signature", which the review measured writing a backslash before every backtick of a lone `` `` `` in 1,862 of 20,000 fuzzed edits; judging each candidate by whether it is needed with all the others escaped, which misreads a run the same way.
**Why** — the code-span rule reads a run as one delimiter, and a backslash does not stop a span closing on the backtick after it, so escaping part of a run makes a new span out of the rest; only the whole run, judged against a fixed target, says whether the run pairs.

Source: [tasks/typed-dollar-whole-block.md](../tasks/typed-dollar-whole-block.md)

## D74 · 2026-12-07 · A unit that changes which pairings there are is escaped before one that changes only what a pairing holds

**Decision** — each round of the pass first looks for the leftmost unit whose escaping changes the block's pairings themselves (their kinds and delimiters), and only when none does, the leftmost whose escaping changes anything.
**Rejected** — plain leftmost-first on any change, which the review found escaping a typed backtick inside a wrongly paired equation before the `$` that paired it.
**Why** — a unit inside a wrong pairing changes only that pairing's content when escaped, so it looks as if it matters when it does not; a change to which pairings exist is the evidence that a unit is taking part in one.

Source: [tasks/typed-dollar-whole-block.md](../tasks/typed-dollar-whole-block.md)

## D75 · 2026-12-07 · An equation does not close inside a code span

**Decision** — `mathSpan`, scanning for its closing `$`, skips a code span whole, closing it on the next backtick run of the same length with no backslash escapes inside, for inline and display maths alike.
**Rejected** — the old leftmost reading, where the equation that opens first wins, which is also how pandoc's `tex_math_dollars` and the markdown-it maths plugins read it; a middle rule letting code win only over an equation that holds a space; escaping the untouched price's `$`, which rewrites bytes nobody edited (D1); changing the typed code span's fence, which cannot keep a `$` out of a span's bytes; refusing the edit.
**Why** — the text cannot tell the two readings apart: `It costs $5 to set `$PATH`` and `$f`(x)$ … `code`` are the same sequence of `$`, backtick, `$`, backtick, and one of them reads wrong either way. Erez chose code winning, on 2026-12-07, asked in those terms: prices beside shell-style code (`$PATH`, `echo $HOME`) read right, and a `$` typed into code after a price stays code. The cost is accepted and pinned by the `latex` suite: an equation holding a lone backtick — `$f`(x)$`, `$\text{`a'}$` — loses to a code span when a backtick follows later in the paragraph, on one line or across lines, inline or display; and a backtick inside an autolink counts, though markdown-it would not form that code span. Read with the old parser and the new, no paragraph of the repository's markdown files renders differently.

Source: [tasks/typed-dollar-whole-block.md](../tasks/typed-dollar-whole-block.md)

## D76 · 2026-12-07 · `hasMathSpan` does not learn about code spans

**Decision** — `hasMathSpan` in `markdown-style.js` keeps its two rules and does not skip code spans as `mathSpan` now does.
**Rejected** — repeating `codeSpanEnd` in it, as CLAUDE.md asks of the two rules.
**Why** — it only stops the line wrapper wrapping a line, so where it now says "maths" and the parser does not, a line is left unwrapped, which is the safe way to disagree; repeating a scanner to save a wrap is weight with nothing behind it.

Source: [tasks/typed-dollar-whole-block.md](../tasks/typed-dollar-whole-block.md)

## D77 · 2026-12-07 · Typed delimiters are judged on the block's whole inline meaning

**Decision** — the whole-block pass takes every typed character that can be syntax as a candidate, and judges against a description of every inline token — type, markup, code and maths content, attributes, and the text between them — with the target the block parsed with every candidate escaped.
**Rejected** — one signature per construct, extended as each was found (equations, then code spans), which is how the class kept reopening; the rendered HTML as the signature, which in the app would render every equation through the maths library on each try.
**Why** — typed text is literal, so the right reading is always the all-escaped one, and comparing against it whole catches any construct a typed character disturbs, including ones nobody has listed yet.

Source: [tasks/typed-delimiters-whole-block.md](../tasks/typed-delimiters-whole-block.md)

## D78 · 2026-12-07 · Text inside an autolink is never the whole-block pass's

**Decision** — an autolink's text is emitted without recording it as fresh, so no candidate lies inside one.
**Rejected** — letting the pass judge it, which doubled a typed backslash and wrote a different address, since a backslash is literal inside `<…>`.
**Why** — escaping exists to make a character literal, and inside an autolink everything already is; the leaf pass's own backslashes there are the separate open item below.

Source: [tasks/typed-delimiters-whole-block.md](../tasks/typed-delimiters-whole-block.md)

## D79 · 2026-12-07 · The pass starts from everything escaped and takes back what it can

**Decision** — when typed text does not already read right, the pass starts from every candidate escaped, which reads right by construction, and takes escapes back right to left a group at a time, halving a group that changes the meaning, then tries each escape left together with the next one left; it parses with the document's reference definitions.
**Rejected** — the leftmost-first search that preceded it, which tried every remaining candidate for each fix and took 2.5 s on a paragraph of forty bold words each holding typed `**`, now that every typed `_`, `&`, `!` and `*` is a candidate; parsing with no definitions, which cannot see a typed bracket making or breaking a `[text][label]` link.
**Why** — prose holds hundreds of harmless candidates and a few that matter, so asking about groups finds the few in a few dozen parses, and the final pair pass keeps a typed `[x]` bare where either bracket alone would break the link around it.

Source: [tasks/typed-delimiters-whole-block.md](../tasks/typed-delimiters-whole-block.md)

## D80 · 2026-12-07 · A drop is parsed with the document's reference definitions

**Decision** — a drag inside the editor writes its fragment and parses the drop with `modelReferenceEnv(doc, md)`, so a dragged `[text][label]` link lands as a link.
**Rejected** — keeping the drop's parse without definitions, where a dragged reference link landed as the flat text `[l][b]` and the whole-block pass, judging with definitions, would disagree with the parse that reads its output.
**Why** — the fragment is written and read back by the same rules only if both know the same labels, and a link moving as a link is what a person dragging it expects; a paste from outside keeps its own path.

Source: [tasks/typed-delimiters-whole-block.md](../tasks/typed-delimiters-whole-block.md)

## D81 · 2026-12-07 · An edited autolink is percent-encoded only where it would stop being one

**Decision** — an edited autolink's text is written literally, but for a space, a control character, `<` and `>`, which are written as their percent-escapes; the parser decodes those back to the same character.
**Rejected** — `modelEscapeText`, which wrote backslashes that inside `<…>` are part of the address; writing every character literally, where a typed space ends the autolink; markdown-it's own `normalizeLink`, which would also rewrite characters nobody touched, such as an `é` in the path.
**Why** — inside `<…>` the only way to write a character is the character itself or its percent-escape, and the escape is needed only where the character itself would end the autolink.

Source: [tasks/autolink-literal-text.md](../tasks/autolink-literal-text.md)

## D82 · 2026-12-07 · Text leaving an autolink is written afresh

**Decision** — when a link command unlinks an autolink or gives it another address, its text leaf's `raw` is cleared, so the text is escaped as ordinary text in its new place.
**Rejected** — keeping the bytes, which out of `<…>` read differently (`\*` reads as `*`) and which made the command's readback refuse an unlink that `1f43771` could not do.
**Why** — the bytes were spelled for inside `<…>`, where nothing is an escape, and the text is what the person sees and means to keep.

Source: [tasks/autolink-literal-text.md](../tasks/autolink-literal-text.md)

## D83 · 2026-12-07 · An edited autolink keeps the bytes of what was not touched

**Decision** — an autolink text leaf records the spelling it was read with, and an edit writes the stretch unchanged at each end from those bytes, found by decoding raw prefixes with the parser's own `normalizeLinkText`, and only the edited middle afresh; the whole is read back by the parser, and written afresh unless it is an autolink holding the text.
**Rejected** — writing the decoded text whole, as the first version did, which respelt `%C3%A9` as `é`, `%41` as `A`, `%7e` as `~` and a punycode host as Unicode, anywhere in an autolink once a character was typed into it — the respelling the first decision rejected `normalizeLink` for; a per-character map from text to bytes, which a punycode host has no answer for.
**Why** — the parser decodes what an autolink holds, so its text alone cannot say how the file spelled it, and the file's spelling is the author's (D1).

Source: [tasks/autolink-literal-text.md](../tasks/autolink-literal-text.md)

## D84 · 2026-12-07 · Edge whitespace moves outside a mark when it is written, not when it is typed

**Decision** — The emitter writes whitespace at a mark's inner edge outside its delimiters, and leaves the tree as it is, so the space stays inside the mark until the file is next opened.
**Rejected** — Moving the space out of the mark in the tree as it is typed, the way `modelSetMark` does when a mark is made; and escaping or entity-encoding the space so it can stay inside.
**Why** — Moved as it is typed, the caret would land outside the mark and the next word typed after the space would not be bold, which is the common case: a word typed at the end of a bold phrase. A space spelt `&#32;` keeps the mark exact, but writes bytes nobody typed for a difference nobody can see (D3), and a file holding one does not open today.

Source: [tasks/typed-flanking-marks.md](../tasks/typed-flanking-marks.md)

## D85 · 2026-12-07 · Punctuation at a mark's edge against a word is left open

**Decision** — A delimiter with a letter or digit on its outer side and punctuation on its inner side still loses its mark, and is recorded as open: punctuation typed at a mark's inner edge (`w*e.*w`), or a letter typed against a mark whose contents start or end with another mark's delimiter (`z~~*b*~~`).
**Rejected** — Writing the punctuation outside the mark, as whitespace is; swapping the nesting of the two marks; writing the mark as HTML.
**Why** — No delimiter can open or close there, whichever mark is outside, so the only fixes change what the reader sees (a full stop that is no longer italic) or put HTML in the file, and either is a choice for Erez rather than a fix.

Source: [tasks/typed-flanking-marks.md](../tasks/typed-flanking-marks.md)

## D86 · 2026-12-07 · An edited leaf keeps its entities, and only its entities

**Decision** — A text leaf read with entities records where each was; when the leaf is written after an edit, an entity whose character lies whole in the unchanged stretch at either end of its text is written as it was, and everything else in the leaf afresh, escapes included.
**Rejected** — Writing an edited leaf wholly afresh, as before, which turns `&nbsp;` into a bare U+00A0 and `&#32;` into a space that a mark's edge then moves outside it; keeping the whole unchanged head and tail of the old spelling, escapes too, the way an autolink's text is kept, which would change what an edit does to every leaf holding an escape, well beyond this fix.
**Why** — An entity is usually there for something the bare character cannot do — a space that stays inside a mark, a no-break space the author can see in the file — so losing it on an unrelated edit changes the file's meaning or its readability; an unneeded escape respelt is the loss the model already accepts, and widening that is a decision of its own.

Source: [tasks/entities-open.md](../tasks/entities-open.md)

## D87 · 2026-12-07 · A digit after an equation is written as a character reference

**Decision** — A digit written straight after an inline equation's closing `$` is written as its numeric character reference, `$x$&#53;`, and the rest of a number as typed. When the reference is followed straight by marks' closing delimiters and then a character the parser counts as neither whitespace nor punctuation, that character is written as its reference too, `*$x$&#50;*&#98;`, since the reference's `;` would otherwise stop the closer.
**Rejected** — Leaving it open, which loses the equation on every reopen; writing an invisible character between them, which puts text in the document nobody typed; writing the equation with display delimiters, which changes how it looks; changing the parser's price rule, which would turn `$5 and $10` into an equation. For the character after the closer: writing the digit outside the mark, which changes what is italic; leaving it open as tasks/typed-flanking-marks.md leaves punctuation typed at a mark's edge, which would trade the equation for the mark in a case this change creates.
**Why** — A reference is the one spelling the parser reads back as exactly what is on screen, and it costs bytes only in the rare file that has a digit glued to an equation.

Source: [tasks/digit-after-equation.md](../tasks/digit-after-equation.md)

## D88 · 2026-12-07 · Text typed over a code span goes into the span, in the splice

**Decision** — `modelInlineSplice` puts text typed over a selection inside one code span (plus whitespace around it) into the span's content in place, replacing the selected part.
**Rejected** — Restoring code after the edit in the input layer, the way marks are restored, which with part of a span selected leaves two code spans touching that read back as one with backticks in it; making any selection that touches a code span typed over as code, which would turn the text of a selection reaching past the span into code too.
**Why** — A code span is one leaf whose content is the text, so editing that content is the edit the user made; and the splice is the one place every typing path goes through.

Source: [tasks/code-span-typed-over.md](../tasks/code-span-typed-over.md)

## D89 · 2026-12-07 · A dragged fragment is guarded at its line starts, and the guard taken back out

**Decision** — the drop guards the fragment's line starts with `modelEscapeLineStarts` before parsing it, then takes each backslash it added back out of the raw spelling of the text it landed in, keeping them when the landed tree would then write something other than the fragment.
**Rejected** — parsing the fragment as inline markdown with no block parse at all, which would need a paragraph built by hand around inline tokens, against the rule that a new block's tokens come from the parser; keeping the guard's backslashes, as a paste into a table cell does, which writes `q\# x r` into the file for a `#` that no longer starts a line.
**Why** — the paragraph the fragment lands in guards its own line starts when it is written, so the backslash is needed only for the fragment's own parse, and the moved text should be in the file as it was written.

Source: [tasks/dragged-block-start.md](../tasks/dragged-block-start.md)

## D90 · 2026-12-07 · A line reading as a reference definition is guarded at its colon

**Decision** — `modelEscapeLineStarts` escapes a definition-shaped line's colon, `[b]\: v`, leaving its label whole; a label it cannot find keeps the bracket escape.
**Rejected** — the bracket escape, `\[b]: v`, which it did until now.
**Why** — escaping the bracket turns a `[b]` the document defines from a link into text, and a dragged `[b]: v` whose `[b]` was a link landed as text; the colon escape stops the line being a definition and leaves `[b]` whatever it was. A typed `[a]: /u` in a new paragraph is now written `[a]\: /u`, which reads the same.

Source: [tasks/dragged-block-start.md](../tasks/dragged-block-start.md)

## D91 · 2026-12-07 · A dragged fragment keeps its edge spaces

**Decision** — the spaces at a dragged fragment's edges land with it where they land mid-line, written into the parse as character references and put back as spaces in what landed: ` x` dragged after `q` in `q r` is `q x r`. At a line's start or end, which the input layer tells the drop, they are left out, and so are spaces beside a break at the fragment's edge.
**Rejected** — letting the paragraph parse fold them everywhere, as the drop did, which loses a space a mouse selection often takes in and joins words; keeping them everywhere, which shows a space at a block's start or end that the file cannot hold.
**Why** — the drop should land the text that was dragged, and the source loses those spaces with the move, so folding them deletes them; but a space the file cannot hold would make the screen and the file disagree.

Source: [tasks/dragged-block-start.md](../tasks/dragged-block-start.md)

## D92 · 2026-12-07 · A break at the very end of an edited block is not written

**Decision** — `modelEmitLeaf` writes a block's inline content without the soft and hard breaks it ends with.
**Rejected** — taking the break out of the model where it is left, in the drop, which leaves every other way of leaving one — a Shift+Enter at the end, a deletion after a break — writing it.
**Why** — markdown cannot end a paragraph with a break: a backslash there is a literal backslash on reading back, and spaces or a newline are stripped, so writing it only ever put a visible `\` or an empty line into the file.

Source: [tasks/dragged-block-start.md](../tasks/dragged-block-start.md)

## D93 · 2026-12-07 · A break at either end of a dragged fragment is not carried

**Decision** — `modelDropBlocks` drops a break the fragment starts or ends with, and the spaces beside it, before parsing.
**Rejected** — carrying it, which has no spelling: a backslash break at the end of the landed paragraph's parse is a literal backslash, a two-space one is stripped, and the references for the edge spaces beside it were left in the file as `&#32;`.
**Why** — a break with nothing on one side of it is no line break in what lands, and markdown cannot end a paragraph with one; the emitter already writes none at a block's end.

Source: [tasks/dragged-block-start.md](../tasks/dragged-block-start.md)

## D94 · 2026-12-07 · A reference link pasted into a table cell is written inline unless the document defines it the same way

**Decision** — `modelCellBlocks` writes a pasted reference link inline, to the address it was pasted with, when the document does not define its label or defines it as another address or title.
**Rejected** — writing it in its own `[t][zz]` form, as before, which read back as text where the document has no `zz` and as a link to the document's address where it has another; carrying its definition into the document.
**Why** — the definition arrives as a block, and a cell holds one line of inline content with nowhere for one; writing the link inline keeps it a link to where it pointed.

Source: [tasks/dragged-block-start.md](../tasks/dragged-block-start.md)

## D95 · 2026-12-07 · A reference label is measured by the parser's own label rule

**Decision** — `modelLinkOrImageTail` ends a `[label]` tail where `md.helpers.parseLinkLabel`, run on an inline state over the block's inline source, ends it.
**Rejected** — Keeping the hand-written search for the next `]` and teaching it to skip a backslash-escaped character, which would fix this shape but still disagree with the parser wherever its rule skips a nested token.
**Why** — The tail's length moves the cursor for every node after the link, so any disagreement with the parser throws as the file opens; the rule the parser used is the only measure that cannot disagree with it.

Source: [tasks/raw-spelling-alt-and-label.md](../tasks/raw-spelling-alt-and-label.md)

## D96 · 2026-12-07 · The check compares the whole document, read back from what a save writes

**Decision** — `modelVerifyWrite` parses the whole document's written markdown and compares it with the model leaf by leaf: kind, container chain, inline signature, and source content.
**Rejected** — extending `modelInlineReadable` to every edit, which judges one block's inline text and cannot see a line that has become a heading, a list or a definition, or a block merged into its neighbour; checking only the edited block, which misses an edit changing how a neighbour reads.
**Why** — the bugs the typing series found were changes of reading, and several were of a neighbour or of a block's kind, which only a whole-document read sees.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D97 · 2026-12-07 · An empty paragraph the emitter writes as nothing is not compared

**Decision** — the exemption is stated by position, never read off the joiner, and the position is read off the empty paragraph's nearest enclosing container. Where that is the top level or a quote — a quote at any depth, one inside a list item included — an empty paragraph between two blocks is compared, as the gap a save writes as a blank line (D20), and one first or last is left out: the one `modelEnsureBlock` adds after a trailing table or rule, the ones Enter leaves at a document's end, one at a document's start. Where the nearest container is a list item — one inside a quote included — it is left out wherever it sits.
**Rejected** — comparing every leaf, which reports a divergence on every document ending in a table and every Enter at the end; leaving out every empty paragraph, which would hide a gap that a save loses; deriving the exemption from `modelGapIds`, which would let the joiner judge itself.
**Why** — the edges and the list item are places the caret can go and the file cannot hold, by design; a gap between blocks is content, at the top level and in a quote alike, and the check is for content a save changes.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D98 · 2026-12-07 · A divergence the check must reject is handed to it as written markdown

**Decision** — `modelVerifyWrite` takes what was written as a parameter, defaulting to what a save writes, and the `model` suite hands it markdown that reads back as another tree to show it rejects one.
**Rejected** — producing each divergence through the real emitter, which needs an edit the emitter gets wrong today, so a fixed bug would take its must-reject case with it; disabling one of the emitter's guards to produce one, which tests a program that does not ship.
**Why** — what is being tested is the comparison, and it should be shown to reject divergent bytes whatever the emitter currently does; the emitter's own correctness is what the harness and the fuzz test.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D99 · 2026-12-07 · The fuzz drives the input layer's handlers, not the model's functions

**Decision** — stage 3's fuzz raises the events a person's edit raises and lets `model-input.js` handle them against the real model, with `tests/dom.mjs` as the page.
**Rejected** — calling `modelInlineSplice` and the other model functions directly from the `model` suite, which skips mark inheritance, retargeting, the maths settling and the whole drop path, where several of the series' fixes sit; driving it through Playwright, which is the real path but costs seconds a case and could not run the thousands of edits a fuzz needs.
**Why** — a fuzz is worth what it reaches, and the bugs were in the path a keystroke takes, not only in the model underneath it.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D100 · 2026-12-07 · A design reader reads each commit that changes source

**Decision** — Beside the cold reader, every commit that changes `front/` or
`server/src/` is also given to the plugin's design reader
(`unities:design-reader`), with the staged diff and the task's `## Context`
and nothing else of the task file. Each finding it marks as this change's is
answered before the commit: by the change, written into the task file as a
review item; or by a decision, new or already in the task file, that says why
it is left. A finding already in `HEAD` is shown to Erez and goes no further.
A commit that changes only docs or the record is not given to it. The
configuration records the answer as `"designReader": true`.

**Rejected** — One reader per commit, as before and as the procedure's default
where the person has no view.

**Why** — Erez chose it when asked during the 0.8.0 upgrade, knowing the cost:
a second reading before each source commit, and findings that a decision the
reader may not see has already settled, answered by pointing to that decision.
The cold reader is shown the developer's account and asks whether it is true;
a reader that has just agreed with why the code is right is the wrong one to
ask whether it is, which is what the design reader is kept from seeing.

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D101 · 2026-12-07 · A list's tightness is compared

**Decision** — a paragraph's record says whether it is drawn bare, which is the tightness of the list it sits in, so a tight list written back loose, or loose written tight, is a divergence.
**Rejected** — leaving tightness out as not text, marks or links, which the plan left open for stage 1 to settle.
**Why** — a reader sees it, as the space between items, and stage 1 found nothing flipping it: in the suite, every oracle file with every inline-bearing leaf touched reads back whole with the same tightness at width 0; and in a survey run once on 2026-12-07 and not kept in the suite, each inline-bearing leaf of each oracle file touched alone and written at 30 and at 80 columns, the only divergences were the two wrap faults this stage records, none of them a tightness. What was measured is a leaf rewritten from its tree, not a person's edit; stage 2's harness and stage 3's fuzz measure edits, and a flip they find is a finding like any other.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D102 · 2026-12-07 · The comparison reads each character's node kind, and an atom's content

**Decision** — a leaf's content is read character by character as `modelInlineSignature` reads it — the character, its marks as a set, its link target — and also the kind of node it sits in, with an equation's TeX and an image's alt and address added for an atom. A link's or image's title, a tooltip, is not compared; a fence's info string is compared whole, and an indented code block is not a fence, since the emitter keeps both as written.
**Rejected** — `modelInlineSignature` alone, as the plan named it, which cannot tell a code span from the same characters in plain text, nor one equation or image from another, since it counts an atom as one character and a code span's content as text.
**Why** — the typing series included text that stopped being code, which the signature does not see; the signature was made for format commands, which never change a node's kind.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D103 · 2026-12-07 · What counts as whitespace nobody can see, in the write check

**Decision** — a soft break is a space and the spaces beside it go with it, whitespace at a leaf's two edges is dropped, and inside an equation or an image's alt text a run of whitespace is one space; a run of spaces in text, a hard break and every space in a code span are compared.
**Rejected** — collapsing every run of whitespace in text, as a browser renders it, which would hide a run of spaces a re-wrap writes as one: the editor draws each of them as a held space (`modelHoldSpaces`), so the user sees four and reopens to one; and comparing a leaf's edge spaces, which the editor also draws held, which would report every word typed at a paragraph's end, since each ends in a space until the next word comes.
**Why** — D3 exempts what nobody can see, and in this editor a run of spaces is seen; a re-wrapped paragraph and the TeX inside an equation are not. A space at a block's edge is one the file cannot hold (D91), a passing state while typing, and the design reader's case of a leading space typed and lost is that state left standing, which the check does not judge.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D104 · 2026-12-07 · The `model` suite pins what the check finds by file and width, first divergence only

**Decision** — the suite writes every oracle file with every inline-bearing leaf touched at 30 and 80 columns, and a known list names, per file and width, the first leaf that diverges and the task file that owns it; a pair not listed must be accepted, and a listed one that stops diverging there fails, so the entry comes off with its fix.
**Rejected** — touching each leaf alone and checking every divergence, which found the same two faults and took about thirty seconds; leaving the widths out of the suite, which would have let both faults go unrecorded until stage 2.
**Why** — the stage's job is the check, and what it finds is to be recorded and owned without being fixed here; the first divergence per file and width is enough to keep each fault visible, and the per-leaf survey that found them is in each task file.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D105 · 2026-12-07 · Unless handed the bytes, the check writes at the width it is given, 0 by default

**Decision** — `modelVerifyWrite(doc, md, written, width)` writes at `width`, 0 unless given, and a caller in the app passes the save's width (`markdownStyle.wrapWidth`) or hands in what `currentModelMarkdown()` wrote; the doc comment says so, and stage 2's hook is that caller.
**Rejected** — reading `markdownStyle` inside `model.js`, which would make the model's pure half reach for a global of `app.js` and leave the `model` suite, which has none, unable to call it; putting the width in the document, which nothing else needs.
**Why** — the model is a pure function over a string and a parser (the head of `model.js`), and where a wrap width comes from is the app's business; a width-0 default is what every suite caller wants, and the one caller that wants the save's has it to hand.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D106 · 2026-12-07 · The harness check reads the save's own bytes, and waits out a composition

**Decision** — `verifyDocumentWrite` in `app.js` runs on every editor `input` and in both load doors, hands `modelVerifyWrite` what `currentModelMarkdown()` writes, reports a save that would throw as a divergence, and skips an `input` raised mid-composition.
**Rejected** — passing `markdownStyle.wrapWidth` and letting the check write its own bytes, which could drift from the save's call; running it mid-composition, where the IME owns the text and the model waits, so each check would re-read a model nothing has changed.
**Why** — the check is for what a save writes, and the save's own call is the one way to be sure of that; the composition's end announces its edit with an `input` of its own, so nothing is missed.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D107 · 2026-12-07 · A paragraph of only whitespace is exempt as an empty one is

**Decision** — the empty-paragraph exemption takes in a paragraph holding only whitespace, by the same position rule, since the emitter writes it as nothing too.
**Rejected** — comparing it, which reported the paragraph of spaces `copy-gap.spec.mjs` already decides the file writes as a gap.
**Why** — after D3 it shows the reader nothing, and where it sits between two blocks it is compared as the gap the file writes, as an empty one is.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D108 · 2026-12-07 · Bold or italic over a space is not compared; a strike through one is

**Decision** — a space's, or a soft break's, bold and italic are left out of its marks; its strike is kept.
**Rejected** — comparing every mark on every character, which reported the space typed at a bold word's end that D84 writes outside the mark on purpose; leaving every mark off a space, which would hide a strike through one.
**Why** — bold and italic draw nothing on a space a reader could tell apart, which is D84's own reason; a strike draws a line through it.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D109 · 2026-12-07 · A known write divergence is matched by its shape

**Decision** — an entry on `model-page.mjs`'s known list matches the report's shape (for the tightness entry: same chain and text, kinds differing only in `:bare`), not one test's leaf text, and names the task file that owns it.
**Rejected** — one entry per failing test, matched on its text, which lists the same fault once for every test that happens to reach it and misses the next test that does.
**Why** — the list says which faults are known, and a fault is a shape; since the check reports every differing leaf, one line each, and compares a leaf's content whatever its kind, a narrow shape still lets any other divergence through to fail the run. The tightness entry covers any tightness-only flip, wider than the two edits its task file names, and the task owns them all.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D110 · 2026-12-07 · After a known divergence the fuzz goes on from the file as written

**Decision** — when every leaf that differs is owned by a known entry, the run is not a failure: the page is loaded afresh from the bytes the save wrote, and the run's remaining edits are made to that, which is the document a person who saved there and reopened would have.
**Rejected** — stopping the run there, which ends most runs early, since every fixture has a heading over a wrapped paragraph and a join there is the commonest known fault, so most edits would never be made; going on with the tree, whose later edits each rediscover the same fault under another shape, which is how the first run reported each cause several times over.
**Why** — the fuzz is worth the edits it makes, and the reopened file is a real document; a failure after a known one is still shrunk, and the shortened run drops the known fault when it is not needed.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D111 · 2026-12-07 · The fuzz's known divergences are told by predicates on the report

**Decision** — each entry on the fuzz's known list is a function of one differing leaf's report and of the edit just made, as narrow as its cause allows, naming the task that owns it and holding that task's reproduction, which the suite checks it still matches; an entry marked `shifts` is a fault that changes how many leaves or containers the file reads back, and no report after it in the same check is judged; a report missing one side is never known; and an entry that neither the run nor its reproduction reaches fails the suite, counted entry by entry.
**Rejected** — the stage 2 list's regular expressions over the report's JSON, which cannot say "the text with one space taken out" or "the next item's number after the paragraph's text"; one entry per failing seed and fixture, which moves with any change to the model; leaving an unreached entry quiet, which keeps an entry long after its fix.
**Why** — a fault is a shape, as the stage 2 decision says; a join that cuts a heading in two moves every later leaf against its partner, and judging those pairs reports the same fault again; an entry that stops matching is a fix landing or the run no longer reaching the fault, and either wants a person to look.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D112 · 2026-12-07 · The fuzz runs the fixtures under a dozen kilobytes

**Decision** — `torture.md`, `hand-check.md`, `undo-check.md`, `break-test.md` (read, never saved) and `crlf.md`, six seeds each, sixty planned edits a run.
**Rejected** — adding `format-check.md`, three times the next in size, which took the run from about five seconds to about twenty, since every edit writes and parses the whole document; it was run once and what it found is recorded in [mark-edge-punctuation.md](mark-edge-punctuation.md).
**Why** — `npm test` is run on every change, and the fuzz is one suite of it; the five files between them hold headings, lists at several depths, quotes, tables padded and compact, code, links and autolinks, and CRLF line endings.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D113 · 2026-12-07 · The fuzz raises the events around an edit that the input layer listens for

**Decision** — every selection the fuzz sets raises `selectionchange` on the document, and Enter, Backspace and a typed string are each preceded by a `keydown` on the editor, whose `preventDefault` stops the `beforeinput`, as an engine's does; `mousedown`, the clipboard events, `paste`, the composition events, `dragenter` and `dragover` are not raised.
**Rejected** — raising only the `beforeinput`, which the first build did, and which leaves typed maths unsettled, carried marks unread and Backspace at a quote's start unasked, so the writes the digit-after-equation fixes guard were never checked.
**Why** — a keystroke's path is the events around it as well as the edit; the ones left out belong to edits the fuzz does not make (a click, the clipboard, an IME), and a drag's own `dragstart`, `drop` and `dragend` are raised.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D114 · 2026-12-07 · An ATX heading is kept to one line in the tree, where content lands in it

**Decision** — the breaks are turned into spaces in the model, by the rule `modelSetHeading` already applied, at the two places content lands in a block — `modelMergeBlocks` and `modelInsertBlocks`'s inline paste — when that block is an ATX heading.
**Rejected** — writing a break in an ATX heading as a space in the emitter, which would leave a hard break drawn on screen as a second line over a file holding one, and the tree disagreeing with the file it writes; a check in `modelTouch`, which some paths call before they write the content it would have to look at.
**Why** — the screen is drawn from the tree, so the tree is where a heading has to be one line for the screen and the file to agree; and the rule already existed for the one path that had met it.

Source: [tasks/paragraph-joined-into-heading.md](../tasks/paragraph-joined-into-heading.md)

## D115 · 2026-12-07 · Shift+Enter in an ATX heading does nothing

**Decision** — Shift+Enter in an ATX heading is refused, as in a table cell, before any selection is deleted; a setext heading still takes the break, which it can hold.
**Rejected** — putting a space in for the break, which types a character the user did not ask for; a notice saying why, which a cell does not give either and which would speak on every press; making the heading a setext heading so it can hold the break, which changes the heading's spelling in the file under a keystroke that asked for a line.
**Why** — a cell already answers the same question the same way, and nothing happening is what a heading that cannot hold a line looks like.

Source: [tasks/paragraph-joined-into-heading.md](../tasks/paragraph-joined-into-heading.md)

## D116 · 2026-12-07 · Shift+Enter is taken at its keydown, and is a line break in every block

**Decision** — a Shift+Enter keydown, outside a composition, is cancelled and handed to `modelInputLineBreak` with the live selection, so no `beforeinput` follows it; the 200 ms memory of a shifted Enter that let a cell tell WebKit's `insertParagraph` apart is gone. Shift+Enter is then a hard break in every engine and every block: in a paragraph, an item, a quote and a setext heading; in an empty item and an empty quoted paragraph, which it no longer leaves; nothing in a cell or an ATX heading.
**Rejected** — routing an `insertParagraph` that came within 200 ms of a Shift+Enter keydown to the line break, the first version of this change, which extended an old timing workaround and still let the empty-item and quote rules, which are Enter's, take the key first in WebKit; a heading-only case beside the cell's, which leaves Shift+Enter meaning Enter in WebKit everywhere else.
**Why** — WebKit raises `insertParagraph` for Shift+Enter in every block (measured under Playwright on 2026-12-07), so read from the `beforeinput` Shift+Enter in WebKit was Enter: a new paragraph, a new item, a new heading. The key says what was asked, and Tab, Ctrl+B and Backspace at a quote are already taken at theirs.

Source: [tasks/paragraph-joined-into-heading.md](../tasks/paragraph-joined-into-heading.md)

## D117 · 2026-12-07 · Shift+Enter in a fence is a newline in its body

**Decision** — Shift+Enter in a fence or an indented code block inserts a newline into the body, as Enter does there.
**Rejected** — doing nothing, which is what Chromium and Firefox did before (their `insertLineBreak` found no inline tree to break) and what WebKit would have done once Shift+Enter stopped being Enter in it.
**Why** — a fence's lines are its content, and a line break in it has one meaning.

Source: [tasks/paragraph-joined-into-heading.md](../tasks/paragraph-joined-into-heading.md)

## D118 · 2026-12-07 · Recorded bytes over two lines are kept on one, with a space for each line ending

**Decision** — where an image's alt text, or a link's or image's tail, holds a line ending, `modelOneLine` keeps the recorded bytes and puts one space for each line ending, and changes nothing else: a backslash before it and the spaces around it stay. An inline link's or image's title that held a line ending holds the space in the tree too; a reference's title is its definition's, written there unchanged, and is left alone. The text either side of a soft or hard break that becomes a space keeps its bytes, escapes and all.
**Rejected** — dropping the bytes and writing the leaf afresh from its content and token, this change's first two versions, which escaped the markup, escapes and entities an alt text held, wrote a label holding markup so that it no longer named its definition, and turned a full reference image into an inline one; a space taking a hard break's backslash and the spaces around the line ending with it, the third, which dropped a backslash that was literal in a title, made a label that named no definition name one, and took spaces a code span keeps; writing the text either side of a break afresh, the fourth, so the escape pass judges what the space joins, which also dropped every escape already written there, `foo\_bar` becoming `foo_bar` under Format → Heading, to answer one rare shape now in [break-made-space-joins-syntax.md](break-made-space-joins-syntax.md).
**Why** — the parser reads a line ending inside those bytes as one character of whitespace or as a literal line ending, so a space in its place is the same alt, label and reference, a title reads differently by that one character, and a code span the same, since it reads a line ending as a space; and the text around a break keeps its bytes because the alternative loses the user's escapes to fix a shape the rest of the family ([joined-literal-delimiters.md](joined-literal-delimiters.md)) shares.

Source: [tasks/paragraph-joined-into-heading.md](../tasks/paragraph-joined-into-heading.md)

## D119 · 2026-12-07 · `modelSetHeading` goes on making every heading one line

**Decision** — Format → Heading keeps flattening the paragraph it makes a heading, a setext one included.
**Rejected** — asking `modelIsAtxHeading` once the shape is settled and leaving a setext heading its lines, which a setext heading can hold.
**Why** — it is what the command did before this change, and a heading made from a paragraph is one line in either spelling; changing it is another question from this task's.

Source: [tasks/paragraph-joined-into-heading.md](../tasks/paragraph-joined-into-heading.md)

## D120 · 2026-12-08 · The empty paragraph that opens an item through a quote writes its line

**Decision** — an empty paragraph writes nothing, except one whose first line is the line a quote opens its item on, which writes the bare `- >`, the marker and the quote's `>`.
**Rejected** — moving the marker onto the first line the item writes, which a gap block's own bytes write before the paragraph after it, so it would have had to be done after the item was assembled, rewriting bytes another function wrote; dropping the empty paragraph from the model, which takes away the caret's place; writing the bare `- >` without the quoted blank line after it, `- >` then `  > one`, which reopens the same and would need the joiner to tell this paragraph's separator from every other empty paragraph's.
**Why** — an item's own empty first paragraph is already written as its bare marker for the same reason, so this is that rule one level in, and the file then reads back with the quote inside its item. The blank line after it is the separator any written paragraph in a quote has, kept so the joiner keeps one rule.

Source: [tasks/quote-opening-item-emptied.md](../tasks/quote-opening-item-emptied.md)

## D121 · 2026-12-08 · Typed text with line endings lands as Paste without formatting does

**Decision** — Text arriving through `insertText` or `insertReplacementText`
with line endings in it lands exactly as Edit → *Paste without formatting*
lands the same text: soft breaks between lines, paragraphs at blank lines,
spaces in a cell, never parsed.
**Rejected** — Each line ending a hard break (Shift+Enter's), which would
write a trailing-space or backslash spelling the user never typed for every
line of a dictated passage; each line ending a new paragraph (Enter's), which
makes a two-line text replacement two paragraphs where a paste of the same
text is one; and line endings made spaces everywhere, which loses the
paragraphs a longer expansion carries.
**Why** — The same characters arriving at the same caret should give the
same document whichever door they came through, and the paste path is
already tested, already handles a cell and a heading, and already never
parses.

Source: [tasks/typed-newline-throws.md](../tasks/typed-newline-throws.md)

## D122 · 2026-12-08 · The write fuzz reads a frozen copy of the hand-check protocol

**Decision** — `tests/write-fuzz.test.mjs` reads
`tests/fixtures/fuzz-hand-check.md`, `hand-check.md` as it stood before this
change, and the copy is never brought up to date with the protocol. Erez
chose it.
**Rejected** — Keeping the fuzz on the live protocol and giving every fault a
reworded hand check turns up its own task file and known entry in that same
change.
**Why** — The fuzz's edits are placed by fractions of the document, so any
edit to a document it reads moves where every later edit lands. Adding this
task's section 8 to the protocol turned up three older faults that had
nothing to do with it, and would have held a change of wording hostage to
whatever the next reshuffle found. A fault should surface because the code
changed, not because a protocol's prose did; more ground for the fuzz is
added on purpose, as a fixture or a seed.

Source: [tasks/typed-newline-throws.md](../tasks/typed-newline-throws.md)

## D123 · 2026-12-08 · Typed lines take no marks and settle no equations

**Decision** — Text holding a line ending lands unmarked, as a paste of it
does: it does not take the marks of the text at the caret or a selection it
replaces, a mark set at a bare caret is dropped rather than applied, and a
`$x$` in it stays text rather than settling into an equation. U+2028, U+2029,
a vertical tab and a form feed are not line endings here, as markdown-it does
not read them as ones; they stay in the text, which can be written.
**Rejected** — Applying the caret's marks over each landed line, as a typed
splice does (`modelInputMarkTyped`), which would make a dictated passage
inside a bold word bold.
**Why** — The design reader of this change pointed out that the same words
then come out bold or plain depending on whether they hold a line break. That
is so, and it is also the line a paste already draws: once text carries its
own lines it is a passage arriving, not keystrokes, and Paste without
formatting is the one rule for a passage of plain text. Applying marks across
blocks is a second landing path this change would have to build and test for
an input nobody has yet been seen to send; the hand run in section 8 is what
would show whether it is wanted.

Source: [tasks/typed-newline-throws.md](../tasks/typed-newline-throws.md)

## D124 · 2026-12-08 · A refused composition is taken off the screen

**Decision** — When the model refuses a composition's edit,
`modelInputCompositionEnd` draws the block again as the model holds it,
removing the composed text, and announces nothing.
**Rejected** — Returning as before, which leaves the composed text on screen
over a model that does not hold it, so the document looks saved with text a
save drops.
**Why** — It was this task's fault in another block: the code block's
refusal was exactly that silent loss. The rule that a refused edit leaves
model and screen agreeing was set by
[typed-newline-throws.md](typed-newline-throws.md) for typed lines, and a
composition is the one edit the engine writes before the model is asked, so
it is the one place a refusal needs a redraw.

Source: [tasks/composition-in-code-block.md](../tasks/composition-in-code-block.md)

## D125 · 2026-12-08 · The writer joins what follows a bare marker; Enter is unchanged

**Decision** — Enter at the end of a loose item's first paragraph goes on
making a new item that holds the rest, and the writer joins what follows the
new item's bare `-` by one line ending, so the file holds what the screen
shows.
**Rejected** — Making Enter there add a paragraph inside the same item, as
Enter in a quote does, which avoids the unwritable shape by changing what
the key does in one place only; and writing a blank line between the items
to keep the list loose, which is the tightness task's question for every
edit, not this one's.
**Why** — Enter splits an item at the caret everywhere else, and the screen
already showed the result; the fault was only that the file could not say
it. Fixing the writer keeps one rule for Enter and fixes the shape for any
edit that leaves an item's first paragraph empty with blocks behind it, in a
quote or not, where the item opens on its marker's line. An item written
with its marker alone on its line is
[marker-alone-item-emptied.md](marker-alone-item-emptied.md)'s.

Source: [tasks/enter-in-loose-item.md](../tasks/enter-in-loose-item.md)

## D126 · 2026-12-08 · The new head of a list takes its start; its siblings keep their numbers

**Decision** — When an ordered list's first item goes, the item that heads
the list now is written with the start the list was read with, and only
that item changes.
**Rejected** — Renumbering every item after it, which writes tidy numbers
but re-emits every sibling of the edit, against `modelNextMarker`'s rule and
D1, for numbers markdown does not read; and dropping the list's start to
match the file, which renumbers what the reader sees on screen to suit the
bytes.
**Why** — The screen numbers the list from its start, and the file numbers
it from its first marker, so making the first marker the start is the one
byte change that makes the two agree. It is also the one that keeps a list
after a paragraph in an item a list, since only a `1.` interrupts a
paragraph and a list that opened there opened at 1.

Source: [tasks/ordered-list-loses-first-item.md](../tasks/ordered-list-loses-first-item.md)

## D127 · 2026-12-08 · A new sublist starts at 1; a list cut from another keeps the start it is drawn with

**Decision** — Every edit that gives an ordered list a new head writes that
head with the list's start, and a new sublist made under an item — by Tab,
or by Shift+Tab carrying an item's followers under it — starts at 1, on its
own copy of the open token. A list cut off the rest of one, by turning off
numbering on an item or by Enter on an empty one, keeps the start the
screen already drew it with, which is the original list's start, since it
is cut from that list's tokens.
**Rejected** — Keeping a new sublist's inherited start, which after the
item's paragraph reads back as that paragraph's text unless it is 1; and
continuing a cut list's numbering from the items before the cut, which
would change what the screen draws today. That is a question about what
the list should show, not about the file agreeing with it, and is left.
**Why** — The design reader found Shift+Tab on `3. a` under a paragraph
writing a number no paragraph can be followed by, and probing found the
cut lists writing their old numbers against a start of 1, Tab's new
sublist written `1.` over a start of 3, and the numbering toggle on a first
item writing `2.` — all one fault, a head whose written number is not its
list's start. One rule, in `modelRenumberHead`, answers all of them; Tab
already started a new sublist's numbers again at one.

Source: [tasks/ordered-list-loses-first-item.md](../tasks/ordered-list-loses-first-item.md)

## D128 · 2026-12-08 · A renumbered item keeps an author's wider indent only while it still continues the item

**Decision** — `modelRenumberItem` keeps an item's content indent where it
was written wider than the marker, and follows the new width when the
indent was the marker's width or would now be narrower than the marker.
This changes `modelJoinAdjacentList`, whose renumbering always reset the
indent to the marker's width.
**Rejected** — Always resetting it, which rewrites an indent the author
chose; always keeping it, which leaves continuation lines short of a wider
marker and outside the item.
**Why** — It is `modelNextMarker`'s rule for the same question, and the
narrower guard is the one case where keeping the author's bytes would lose
content.

Source: [tasks/ordered-list-loses-first-item.md](../tasks/ordered-list-loses-first-item.md)

## D129 · 2026-12-08 · A joined item's nested blocks go under the item the text joined

**Decision** — When a join, or a deletion across blocks, takes the
paragraph that opens an item holding more, what the item holds moves under
the item the text joined, and the emptied item goes. Where the two sit in
different quotes — the text above behind a quote the item is not in, or
the item behind one the text is not in — what it holds goes one level out,
where the item stood, if the item opens its list; it is refused before
anything is cut when the item does not, and when that level out is one the
item's own line opens: a quote opening an item, or an item its list
opens.
**Rejected** — Keeping the emptied item and writing its marker, `- ab`,
`- - c`, which keeps every block at its depth but leaves a bullet holding
nothing of its own, drawn as two bullets on one line; for the quote case,
carrying the blocks anyway with their quote chain rewritten, which this
file has no spelling for; and refusing every join across a quote, which
the first version did and which made Backspace do nothing at the start of
a list under a quote, a shape that is not rare.
**Why** — Erez chose it on 2026-12-08, asked in terms of where `c` ends up
after Backspace at the start of `b`: it is what most editors do, it leaves
no empty bullet, and it is what the file already wrote, so only the tree
and the screen change. One level out is where it already goes under a
plain paragraph above the list, so the quote case lands where the same
shape without the quote does.

Source: [tasks/join-leaves-empty-item.md](../tasks/join-leaves-empty-item.md)

## D130 · 2026-12-08 · Fix moving a quote before the joins that need it

**Decision** — Moving an item that holds a quote, and reading a quote
under a nested item, are fixed as their own task and commit, and
join-empties-line-opener.md is built on top of them.
**Rejected** — Folding the fix into join-empties-line-opener.md as its
first stage, one commit for both; and building that task without its
quote shapes, leaving this for later.
**Why** — Erez chose it on 2026-12-08. The fault reaches Tab and
Shift+Tab as well as joins, and since `0af712c` a join can write a
document that cannot be saved, so it stands apart from the join work and
should not wait on it.

Source: [tasks/quote-under-nested-item.md](../tasks/quote-under-nested-item.md)

## D131 · 2026-12-08 · A quote's `>` is read at any indent on a line inside the quote

**Decision** — Each level of a quote chain is recognised with any indent
in front of its `>`, on every line markdown-it placed inside the quote.
**Rejected** — CommonMark's three spaces from the line's start, which is
what left a quote under a nested item unread; and three spaces past the
content column of the item the quote sits in, the bound first built,
which is CommonMark's rule but not markdown-it's: markdown-it continues
an open quote on any line whose first non-blank is a `>`, however far in,
so `    > - x`, `        >   - y` still recorded no chain on its second
line and typing in `y` still threw. A design reader found it.
**Why** — The chain is asked only of lines the parser already put inside
the quote, and the parser that drew the screen is markdown-it, so its
rule is the one the chain must agree with; there a line whose text starts
with `>` is no lazy line but the quote's own. It is also the rule
`modelShiftAtLevel` reads a chain by, so the two agree.

Source: [tasks/quote-under-nested-item.md](../tasks/quote-under-nested-item.md)

## D132 · 2026-12-08 · A move holding a tab-indented code block in a quote does nothing

**Decision** — Tab, Shift+Tab, a join, a list switch and taking an item
out of its list do nothing when what they would move holds a code block
inside a quote whose lines have a tab in their indent, quote chain
included (`modelMoveCodeTabbed`). Renumbering a list's first item, which
moves what it holds when the number's width changes, keeps the old width
instead: a narrower number is padded to it, and a wider one is not
written, the item keeping its old number and a list it heads starting at
that number (`modelRenumberItem`, `modelRenumberHead`).
**Rejected** — Moving such code by measuring its container's column and
carrying the rest as its text, which was built and which six readings in
turn found new shapes of — a tab after the `>`, a second `>`, code text
starting with `>` — where the parser places that column differently and
the code's text changed; and landing the moves as they stood, accepting
that a move could change such code.
**Why** — Erez chose it on 2026-12-08, asked in terms of what the key
does: such code is rare, and a key that does nothing there cannot change
what the code says, where every other answer so far could.
[code-tab-shifted-by-move.md](code-tab-shifted-by-move.md) holds moving it
properly.

Source: [tasks/quote-under-nested-item.md](../tasks/quote-under-nested-item.md)

## D133 · 2026-12-08 · A renumber that would pad five spaces writes leading zeros

**Decision** — Where a narrower number padded to the old width would put
five spaces after its delimiter, which reads the item's text as code, the
pad is spaces up to four and leading zeros for the rest — `09.    b` for
`10.    b` renumbered to 9 — so the width, and the tab-indented quoted
code under it, stay where they were. A marker written alone on its line
keeps no pad, so there it is zeros only (`09.` for `10.`). Where the zeros
would take the number past the nine digits a marker may have, the number
is not written, as with a wider one; so is a number whose pad holds a
tab, unless the item is one line of text, since the tab reaches its
column by tab stop and what is under it cannot be moved to match by
counting characters.
**Rejected** — Keeping the old number and starting the list at it, which
the eighth round's answer did: a list on the line under a paragraph may
start only at 1, so a kept `10.` there reads as the paragraph's text (the
ninth round). Moving the code is not on offer, by the decision above.
**Why** — Every parser reads `09` as 9 and `01` as the 1 a list under a
paragraph needs; the zeros are the only spelling that keeps both the
width and the number. It is reached only by a list holding tab-indented
code in a quote with a pad of four spaces or more, and moving such code
properly is [code-tab-shifted-by-move.md](code-tab-shifted-by-move.md).

Source: [tasks/quote-under-nested-item.md](../tasks/quote-under-nested-item.md)

## D134 · 2026-12-08 · A join takes every container its line opens, and the outermost item goes

**Decision** — When the paragraph a join takes away is on a line that opens
more than one container, each gives up what it holds besides that line,
carried under the item the text joined in file order — an item dissolved,
a quote or a list carried whole without the line — and the outermost item
the line opens is removed. Where the quote chains differ, the outermost
item's level decides as join-leaves-empty-item's rule does, and its two
refusals for a level the item's own line opens go, being unreachable. A
block inside a quote the line opens is not carried out of it: what an item
inside such a quote holds goes one level out inside the quote, where the
item stood, as join-leaves-empty-item sends it one level out across
differing quotes, and the quote carries it.
**Rejected** — Leaving the outer item holding the rest, which cannot be
written: its line went with the paragraph. Refusing every join from such a
line, which keeps the file safe and makes Backspace do nothing on a shape
people type; and, on the same ground, refusing the join of an item inside a
quote the line opens (`- > - b`), which the first build did. Moving what an item inside a chain quote holds out of the
quote by rewriting its chain, which the model does not do anywhere: a
chain is recorded, not composed.
**Why** — It is join-leaves-empty-item's decision, which the user made on
2026-12-08, carried up the line: what the emptied item held goes under the
item above, as in most editors, and nothing is left with no line of its
own.

Source: [tasks/join-empties-line-opener.md](../tasks/join-empties-line-opener.md)

## D135 · 2026-12-08 · Two lists a removal leaves side by side are merged into one

**Decision** — A join or a deletion across blocks that takes away the only
block between two lists that would read as one — empty paragraphs and blank
`>` lines aside — merges them in the tree, with the separator the lists' own
items use, loose where either was; the screen draws one list.
**Rejected** — Writing the second list so it reads back as its own (another
bullet character, or an HTML comment between them), which writes bytes nobody
typed into the user's file and keeps two lists the screen shows side by side
with nothing between; and keeping the paragraph's blank line between the two
lists, which makes a joined pair of tight lists loose.
**Why** — It is what TODO 1.12 decided on 2026-11-19 for a list made beside
a list of its kind across an empty paragraph, and what the file says anyway:
markdown parts two such lists only with something that is not a blank line.

Source: [tasks/adjacent-lists-merge.md](../tasks/adjacent-lists-merge.md)

## D136 · 2026-12-08 · The second list of a join keeps the numbers it was written with

**Decision** — The items the merge moves keep their bytes, numbers included,
and only a second list written as far in as the first list's last item's
content is moved out to that item's column, since it would otherwise read
back nested under it.
**Rejected** — Renumbering the moved items on from the first list, which
`modelJoinAdjacentList` does for a list just made, and which here rewrote
lines the author wrote — `3. a` and `7. b` joined wrote `2. b`.
**Why** — Markdown reads no number after a list's first, so the screen's
numbering holds either way, and no other removal renumbers siblings
(`modelNextMarker`); the author's numbers are theirs (D1).

Source: [tasks/adjacent-lists-merge.md](../tasks/adjacent-lists-merge.md)

## D137 · 2026-12-08 · Whether the joined list is loose is read off the two lists

**Decision** — The merge judges each list loose by its separators — a blank
line between two items, or two blocks in one — or by a paragraph drawn
spaced, and draws every item spaced when either is.
**Rejected** — Asking the parser, as list commands do through
`modelSettleLists`, which needs the markdown-it instance a join does not
hold and refuses the edit on any shape it reads differently.
**Why** — The separators are what the parser keys tightness on, so the two
agree; a flip the merge does not cause, the holding item's spacing, stays
list-tightness-after-edit.md's.

Source: [tasks/adjacent-lists-merge.md](../tasks/adjacent-lists-merge.md)

## D138 · 2026-12-08 · Other edits that leave two lists touching are their own task

**Decision** — This task merges what a join, a deletion across blocks and the
item a carry empties leave; a move or an outdent, an emptied paragraph, a
table deleted, a fence unfenced, an item lifted and a quote unwrapped are
tasks/lists-left-touching.md.
**Rejected** — A pass after every edit that joins lists around the edited
block, which the design reader proposed and which reaches every command in
the file at once.
**Why** — Each of those predates this change and has its own place to join
from; the join's own paths are the box, and a pass after every edit wants
its own plan.

Source: [tasks/adjacent-lists-merge.md](../tasks/adjacent-lists-merge.md)

## D139 · 2026-12-09 · A reader stops: two readings, older faults on one list, no wide search

**Decision** — three parts. A change is read at most twice under each brief: once, and once more after the answers; a third reading is asked of Erez, not started. A fault the code before the change already had is not the change's: it gets one line in [docs/older-faults.md](../docs/older-faults.md) and no task file, no fix and no further reader. A reader probes the shapes the change touches and runs no fuzz or sweep of its own; the standing fuzz (`tests/write-fuzz.test.mjs`) is the wide search. The rule is in CLAUDE.md's Unities section, and docs/reviewer.md carries the parts that are the reader's.
**Rejected** — only the cap on readings, which still turns each older fault into a task file and lets the count of open tasks grow; going on as before, with every finding chased, which finds real faults and does not end.
**Why** — the shapes an edit can leave in a markdown file are without end, so a reader with a random search always finds another, and on 2026-12-08 one change was read fifteen times. A review is there to judge the change. "Under each brief" is Claude's reading of Erez's "at most twice": the reader's brief and the design reader's are counted apart, so a source change can be read four times in all.

Source: [tasks/fault-hunt-stop-rule.md](../tasks/fault-hunt-stop-rule.md)

## D140 · 2026-12-09 · Piles one and two are fixed before 1.0; pile three is parked

**Decision** — the tasks of pile one and pile two in this file's Context are 1.0 work. Pile three's stay as task files and are not marked, which differs from the recommendation as it was put to Erez ("each marked parked"): the gate takes any edit to a task file as work on it and asks for a record, and a record would turn each from open to recorded in the plan, which says the opposite of parked. So a parked task is told only by this file's pile three and by the plan's "Not in scope" line, and its own file does not say. One is taken up when the fault it names is met in a real document or Erez asks for it. [item-definition-lost.md](item-definition-lost.md) moves from pile three to pile two, because the warning decided in [write-read-back-check.md](write-read-back-check.md) cannot see it: a definition draws nothing. Pile two is done when the fuzz's known list holds only pile three's entries and a full run meets nothing else.
**Rejected** — fixing all three piles, at the pace and size of 2026-12-08's fixes, for shapes no document in use has shown; pile one only and then a document in daily use, which leaves pile two's known damage in the app while it is used.
**Why** — with the warning, a rare shape is a message at the moment it happens rather than silent damage, so what is left unfixed is known and seen. The sorting was made from each task's Context and no shape was run again for it, so a task found to be in the wrong pile is moved by a new entry.
Not in scope: before 1.0, the faults of pile three in [fault-hunt-stop-rule.md](../tasks/fault-hunt-stop-rule.md) — fourteen task files that take an unusual document or sequence to reach — until one is met in a real document

Source: [tasks/fault-hunt-stop-rule.md](../tasks/fault-hunt-stop-rule.md)

## D141 · 2026-12-09 · When a save would not read back as shown, the app says so and saves anyway

**Decision** — stage 4 is the warning. The running app runs the write check and, where what a save writes does not read back as the tree, tells the user which paragraph, once for that paragraph; the edit stands and the file is written. The cost it is chosen with is stage 1's: write, parse and compare timed together on the longest fixture, `tests/fixtures/corpus/claude.md`, with one paragraph typed into, median 14.9 ms in Chromium, 18.0 ms in Firefox and 16.0 ms in WebKit, under Playwright's engines on Erez's Mac and not Safari as shipped.
**Rejected** — refusing the edit, which keeps the file right but makes a key do nothing with no visible reason, in the middle of a sentence, for every fault still open that ordinary typing reaches; leaving the check to the suites, which costs nothing while typing and leaves every shape no suite reaches silent.
**Why** — asked by Erez's answer of 2026-12-09 to [fault-hunt-stop-rule.md](fault-hunt-stop-rule.md)'s first question. Refusing to save loses more than a wrong mark does, and a message turns the faults that are parked there from silent damage into something seen when it happens, which is what lets them be parked. What the warning cannot see is listed in that file.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D142 · 2026-12-09 · A run of faults of one kind is reported before the next is fixed

**Decision** — at the third fault of one family, or as soon as one is rarer than the last, Claude stops before fixing the next and tells Erez what happened, the common cause, whether a real document reaches them, what each fix costs and where it proposes to stop. It is the fourth line of "A reader stops" in CLAUDE.md's Unities section.
**Rejected** — leaving it to Claude's memory between sessions, which binds only a session that recalls it; leaving it out, since the reader's rule above bounds the readers and says nothing of the one who keeps fixing.
**Why** — asked by Erez on 2026-12-09: the diagnosis and the stop rule were a good step, and he would have liked to be told "here is what happened, here is how we will fix it" in advance rather than be led through the fifteenth fault found. The pattern was visible on 2026-12-07 and he had to stop it himself. "The third" and "rarer than the last" are Claude's wording of where to stop, not Erez's.

Source: [tasks/fault-hunt-stop-rule.md](../tasks/fault-hunt-stop-rule.md)

## D143 · 2026-12-09 · The warning comes at a pause in typing, with the autosave

**Decision** — the app checks what a save would write about a second after the last edit, called by the autosave's timer with the bytes its flush wrote, and reports then. The flushes made when a tab is left, a file is loaded or the window closes check nothing, and nothing is checked while a composition is open.
**Rejected** — checking on every keystroke, which reports the instant an edit is made and costs the measured 15 to 20 ms on each key in a long document; checking only at Save, which costs nothing while writing and reports long after the edit, when the autosave has already stored the paragraph.
**Why** — Erez's choice of 2026-12-09. Typing never slows, the document is written once for both the autosave and the check, and a second after the edit is still close enough to it for the user to know which edit it was.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D144 · 2026-12-09 · A difference of list spacing alone raises no message

**Decision** — where what is written reads back with a list tighter or looser than the tree and nothing else differing, the app says nothing. The harness's check still reports it, and [list-tightness-after-edit.md](list-tightness-after-edit.md) still owns the fault.
**Rejected** — reporting every difference the check finds, spacing included, which is the whole truth and would raise the message at most pastes into a list and most joins of list items until that task is done.
**Why** — Erez's choice of 2026-12-09. Every word, mark and link is intact, and a message that fires on ordinary list edits teaches the user to dismiss the one that matters.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D145 · 2026-12-09 · Save reminds once when the document still diverges, without a count

**Decision** — Save and Save As go through, and where the saved document still does not read back as shown, one message says so, with a way to reach the first paragraph that differs. It gives no number.
**Rejected** — staying silent at Save because the paragraph was already reported when it happened; saying how many paragraphs differ, which is how the choice was put to Erez and what he chose.
**Why** — Erez's choice of 2026-12-09 was a reminder with a count. The reminder stands; the count does not, and this is Claude's change to what he agreed, made on the reader's finding: one paragraph that merges or splits puts every one after it out of step, so the check can name the first that differs and cannot count the faults. A number that says nine for one fault is worse than none.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D146 · 2026-12-09 · The warning names the first paragraph that differs, and stays until dismissed or put right

**Decision** — at each pause the app reports the first leaf that differs, once, by a message that does not leave by itself and that the app takes away when the paragraph reads back right. A second, unrelated fault further on is reported when the first is put right.
**Rejected** — a message for every differing leaf the check reports, which gives one per later paragraph after a merge and stops at the check's cap; a message that leaves after eight seconds, as other warnings do, which a user looking at the keyboard never sees, with the paragraph then counted as reported.
**Why** — everything before the first difference is known to read back right and nothing after it is known at all, so the first is the one fault the app can name truthfully. A message shown once has to be there when the user looks up.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D147 · 2026-12-09 · The message's Show button takes it away without closing it

**Decision** — Show takes the caret to the paragraph and the message off the screen, as the app takes one away, and the paragraph is reported again at the next pause if it still differs; only the close button counts as the user putting it aside, which `notify` now tells its caller through a new `onDismiss` option.
**Rejected** — counting Show as closing it, which the first build did, and which left a fix that did not take unreported, and every paragraph after it with it; keeping the toast on screen after Show, which no other toast with an action does.
**Why** — the design reader's finding: a user who pressed Show is about to fix the paragraph, and is owed word of whether the fix took. A message back at the next pause is the answer.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D148 · 2026-12-09 · Past a paragraph whose message was closed, the walk goes on while the file is in step

**Decision** — where the first difference is a paragraph whose message the user closed, and the two sequences are in step there (the pair in the same container chain, and either the pair after it reading back whole, or both sequences ending there, or the two of one length), the walk goes on to the next pair that differs and reports that one. A closed paragraph the walk passed is kept in what is remembered; one that reads back right is forgotten.
**Rejected** — stopping at the first difference whatever it is, which the first build did, so that closing one message silenced the rest of the document for as long as that paragraph differed; walking on past a merge or a split, where every later pair is out of step and nothing is known.
**Why** — the design reader's finding: a user who accepted one lost italic must still hear of the next. In step, a later pair is as comparable as the first.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D149 · 2026-12-09 · A message the app took away comes back when its paragraph is next the first difference

**Decision** — a paragraph whose message the app took away, because another paragraph came first or its tab was left, keeps no mark of having been seen, and is shown again when it is next the first difference: at the next pause in its own tab, or at once on returning to the tab. One the user closed stays quiet; one the user went to with Show comes back at the next pause if it still differs, as the decision on Show says.
**Rejected** — counting a message once shown as reported for good, which after a fault earlier in the document leaves a later one silent until Save, though the user never saw it.
**Why** — "reported once" is there so the user is not told twice; a message the app took away before it could be read has not told them once. The plan said so for a tab returned to; the same holds in one tab.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D150 · 2026-12-09 · The reminder at Save is the warning's one message, saying it was saved

**Decision** — the reminder goes up through the same slot as the pause's message, taking the place of any message standing, so one message about the document stands at a time; it is shown whether or not the user closed that paragraph's message before, and from then on it is the pause's message in every way: put right, it is taken away; still differing at the next pause, its words become the pause's; it leaves with its document.
**Rejected** — a second toast beside the pause's, which stacks two messages about the one paragraph; a toast that leaves by itself, as a `warn` does, which could go while the user is choosing a file name elsewhere; leaving out a paragraph the user closed, which would make Save silent about a file that has just been written wrong.
**Why** — the decision that Save reminds once says it is a reminder, not a second report; the save is the moment the difference reaches the file, so it is said whatever was closed before, and one message keeps one set of rules for leaving.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D151 · 2026-12-09 · A save chosen at the unsaved-work question names the file, in a message that outlives the document

**Decision** — where Save is chosen at the question that guards Open, Reload and closing a tab, and what it saved will not reopen as it looked, the reminder is a toast of its own: "Saved", the file's name, that it will not reopen as it looked, and the paragraph's first words; no Show button, since the paragraph is about to leave the screen; it stays until closed and is not taken away by the document that replaces it. A save from the menu reminds as before. The question's Save reaches it through `saveBeforeDiscard`, its own entry point, since `saveCurrentOrPrompt` is a toolbar handler and is called with the item clicked.
**Rejected** — the slot's reminder, as built first, which the next document took away within a fetch, so the user never saw it at the moment the file was left as written; saying only "Saved" there, which leaves the pause's message, perhaps closed, as the only notice.
**Why** — Erez's choice of 2026-12-09, asked after both readers found the first build's reminder put up and taken away in one turn. It bends "a message belongs to its document", and only for this case: the message is about the file, not a paragraph on screen.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D152 · 2026-12-09 · A reminder at Save re-opens a paragraph whose message the user had closed

**Decision** — where the paragraph Save names is one whose message the user closed, the save clears that: the reminder is a new report, and from then on the paragraph is an ordinary one, which the pause does not walk past, whose quote follows its words, whose Show brings it back if the fix does not take, and which comes back with its tab, until the user closes the reminder in its turn.
**Rejected** — keeping the closed state under the reminder and holding the reminder up by a special case at the pause, as built first, which the second readings found wrong three ways more (a stale quote, Show with a fix that did not take, a tab left and returned); leaving the closed state to win, so the reminder would be the last word on that paragraph until the next Save.
**Why** — Erez's choice of 2026-12-09, after Claude stopped at the third fault of the one kind, by the stop rule, and reported their common cause: a message on screen about a paragraph the rest of the code treated as silenced. One state for both removes the special case rather than adding three.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D153 · 2026-12-09 · Two rare shapes of the warning are accepted as they are

**Decision** — a save at the unsaved-work question whose swap then does not happen (Open's fetch fails, a tab's close is refused) leaves the file-naming toast beside the warning's own message about the same paragraph; and a paragraph whose message the user closed, with no save since, does not come back when its tab is returned to.
**Rejected** — taking the file-naming toast away when the document stays, which needs the guard to report whether its action went ahead; showing a closed paragraph again on return, which contradicts "one the user dismissed stays dismissed".
**Why** — the design reader's second reading named both as defensible: the first is rare and both its messages are true, and the second is the closed-stays-closed rule; a Save says it again either way.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D154 · 2026-12-09 · The hand check does not ask a screen reader about the warning

**Decision** — section 10 of tests/fixtures/hand-check.md checks the warning on a document in daily use and nothing else. Whether a polite toast is heard is section 5's, which checks it with VoiceOver; what the warning has that section 5 does not hear — its Show button inside the toast's atomic live region, and its words updated in place — goes to the accessibility phase after 1.0, a section of docs/ROADMAP.md, and is unchecked until then.
**Rejected** — a screen-reader step of the warning's own, as the section was first written, which repeats section 5 for most of what it asks, and checks the warning's two new shapes alone, apart from every other toast that will have them.
**Why** — Erez's call of 2026-12-09, and his asking the same day for an accessibility phase after everything else: the warning's toast is `notify`'s, with no live-region code of its own, so how its shapes are read is a question about the toast, asked once for all of them there.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D155 · 2026-12-09 · Accessibility is a phase after 1.0

**Decision** — accessibility, taken as a whole, is a section of docs/ROADMAP.md, "Accessibility, taken as a whole", after 1.0; it holds the two shapes of the save warning's toast the hand check does not hear, and becomes a task file with its plan when it is picked up.
**Rejected** — a numbered task, 7.1, as the last step of 1.0 in docs/PLAN.md, as first drafted, which made it 1.0 work and still listed the unnumbered fixes after it.
**Why** — Erez's answer of 2026-12-09, asked when the reader found the draft's place against 1.0 unsettled: "after we get finished with everything else" means after 1.0.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D156 · 2026-12-09 · The Word export's older faults get a task of their own

**Decision** — the Word export's shapes found by the export pass are fixed before 1.0, as this task, in the stages above. The stop rule stands: this is one exception, at Erez's asking, and its lines in docs/older-faults.md point here.
**Rejected** — leaving them as lines in docs/older-faults.md with no task, no fix and no further reader, as tasks/fault-hunt-stop-rule.md has it for a fault older than the change that finds it.
**Why** — Erez's answer of 2026-12-09, asked once the export pass had found them: the stop rule keeps a reader from chasing faults its change did not make, and these are a shipped export losing most of a document's structure, which anyone opening a Word file made by Mandy would meet at once.

Source: [tasks/word-export-structure.md](../tasks/word-export-structure.md)

## D157 · 2026-12-09 · The Word-file spec runs with the render verify off

**Decision** — `tests/browser/word-export.spec.mjs` opens its fixture with the render verify off, and its console check watches errors and write divergences only.
**Rejected** — leaving the item holding a fence out of the fixture, which drops a shape the task names; and keeping the verify on with the item's divergence listed as known, which needs a known-list for render divergences that `model-page.mjs` does not have, built for an older fault that has no task.
**Why** — what the spec checks is the file the export writes, which the render verify does not judge, and the fence's divergence is the older fault docs/older-faults.md already records: the screen is right. Every other model spec keeps the verify on.

Source: [tasks/word-export-structure.md](../tasks/word-export-structure.md)

## D158 · 2026-12-09 · A numbered list's delimiter reaches the Word export by pairing the lists in order

**Decision** — `markListDelimiters` reads each numbered list's delimiter off the model's open token, finds the list's element in the editor, and copies the delimiter onto the export clone's `<ol>` at the same position among the clone's lists.
**Rejected** — drawing a `data-delimiter` on every `<ol>` at render time, which puts an attribute on the screen and in the static export for the Word export's sake alone, and needs the render verify and the clone's view list told about it; and looking the clone's lists up by block id before `modelStripView` removes the ids, which means changing `modelExportClone`, shared by every export, for one of them.
**Why** — the clone is a deep copy that drops only fillers, and with raw HTML off no `<ol>` reaches the editor except a list block's, so the two documents' lists pair off one to one; the work stays inside the Word export.

Source: [tasks/word-export-structure.md](../tasks/word-export-structure.md)

## D159 · 2026-12-09 · A list nested past nine levels is drawn at Word's ninth

**Decision** — a list nested deeper than Word's nine levels (0 to 8) is written at level 8, its items' later blocks at that level's indent.
**Rejected** — writing the real depth, which names levels the numbering does not define and leaves how Word, Pages or LibreOffice draw it unknown; and flattening the deeper items into their parent's line, as before.
**Why** — nine is all Word's numbering offers, every app reads level 8, and a tenth level is rare enough that drawing it beside the ninth loses only a step of indent.

Source: [tasks/word-export-structure.md](../tasks/word-export-structure.md)

## D160 · 2026-12-09 · A list written from 0 is kept at 0 by reaching into docx

**Decision** — `keepZeroStarts` replaces the numbering instance docx 7.1.0 makes for a top-level list written from 0 with one whose level-0 start override is 0, reaching into the library's numbering internals, with a note to re-check them on any upgrade, as `equationRun` already does.
**Rejected** — leaving such a list numbered from 1, which the file does not say; upgrading docx, which is a dependency change outside this task and unchecked against the equation position's reach; and rewriting `numbering.xml` in the finished zip, which means unzipping and rezipping in the browser.
**Why** — docx gives every instance a level-0 start override from the config's level-0 start when that is truthy and 1 otherwise, and no option reaches it; the replacement is a dozen lines against a pinned version.

Source: [tasks/word-export-structure.md](../tasks/word-export-structure.md)

## D161 · 2026-12-09 · A quote's bar steps in beside a list in it

**Decision** — a list in a quote is written with each line at its own indent and the quote's border on each line, so Word draws the bar at each line's indent: it steps in beside the list and out after it. Section 11 of the hand check says so.
**Rejected** — moving the bar back to the quote's edge with the border's `space`, which Word caps at 31 points, less than a list level's 36, and whose drawing beside a hanging indent no engine here can check; and drawing a quote as a one-cell table with a left border, which changes how every quote is written to straighten the one case.
**Why** — the bar marks what is quoted, and a stepped bar still marks every line of the list; a straight one is a larger change for a look nothing here can confirm.

Source: [tasks/word-export-structure.md](../tasks/word-export-structure.md)

## D162 · 2026-12-09 · A picture Word cannot be given is a marked placeholder

**Decision** — a picture whose bytes the export cannot read or decode is written as an italic `[Picture: its alt text]` where it stood (`[Picture]` when it has none).
**Rejected** — its alt text alone, which reads as the document's own prose and hides that a picture was meant to be there; and nothing, which is what the export did and loses the picture without a trace.
**Why** — Erez's answer of 2026-12-09, asked at stage 5: a reader of the Word file should see that something is missing, and what.

Source: [tasks/word-export-structure.md](../tasks/word-export-structure.md)

## D163 · 2026-12-09 · A picture from a site that refuses to share it is a placeholder in Word

**Decision** — the Word export reads a picture's bytes with the browser's `fetch`, so a picture on another site that does not allow other pages to read it (no CORS header) becomes the marked placeholder, though the editor shows it.
**Rejected** — fetching such pictures through the local server, which would add a server route that reaches anywhere on the network at a page's asking, to a server whose file API is already kept to `127.0.0.1` for what it can reach; and drawing the editor's own loaded `<img>` onto a canvas, which the browser forbids reading back for the same pictures.
**Why** — the placeholder names what is missing, which is Erez's call for a picture the export cannot read; a picture in a `data:` address, on the app's own origin, or on a site that shares its pictures is embedded, and widening the server is a decision of its own, not this task's. A picture written as a path to a file on disk is a placeholder too, since the editor resolves it against the app's server rather than the document's folder, which is older (docs/older-faults.md).

Source: [tasks/word-export-structure.md](../tasks/word-export-structure.md)

## D164 · 2026-12-09 · A paragraph is reported again when its tab is returned to

**Decision** — on returning to a tab, a paragraph that was reported there and still reads back differently is reported again, as built; one whose message the user closed stays quiet. The plan's line that it is not reported again is struck.
**Rejected** — reporting each paragraph once per document whatever happens between, which is what the struck line asked.
**Why** — Erez's answer of 2026-12-09: err on the double report for now, and change it if it proves annoying or redundant in use.

Source: [tasks/write-read-back-check.md](../tasks/write-read-back-check.md)

## D165 · 2026-12-12 · The caret comes from the parked model, read when the tab is left

**Decision** — `parkActive` reads the caret with `modelReadSelection` off the document it is about to park, and `adoptActive` hands it to `modelRestoreDocument`; the scroll offset is read at the same moment, through `documentScroll`.
**Rejected** — undo's character offsets (`undoTextOffset` / `undoLocateOffset`), which the Context above proposed before the model core, when a switch rebuilt the document from HTML; the undo bundle's last selection, which is where the caret was at the last edit rather than when the tab was left; storing the position for a page load, which stays undecided above.
**Why** — the tab now parks the model as the same object, so block references read off it are still good when it comes back, and a conversion to offsets and back would only add a second rule for where a boundary falls.

Source: [tasks/4.13-tab-switch-position.md](../tasks/4.13-tab-switch-position.md)

## D166 · 2026-12-12 · A press on the tab bar leaves the selection where it is

**Decision** — `tabs.js` prevents the default on `mousedown` over `#tabBar`, so a click on a tab leaves the focus and the selection in the document until the switch has read them.
**Rejected** — tracking the caret continuously on `selectionchange`, which is a listener running on every caret move to serve a moment that happens on a click; reading it on the editor's `focusout`, whose order against the selection moving is the engine's to choose.
**Why** — it is the rule the menu bar and the format bar already follow for the same reason, a press that must not take the selection; the click still fires and the keyboard still reaches the bar. Tabs cannot be dragged yet (4.8); a drag that needs the press will have to start from a `pointerdown` instead.

Source: [tasks/4.13-tab-switch-position.md](../tasks/4.13-tab-switch-position.md)

## D167 · 2026-12-12 · An opened file ends at its top, from the dialog's row

**Decision** — the Open dialog's file row calls `showDocumentStart` once `openFile` reports success and the same tab is still on screen.
**Rejected** — doing it in `openFile` or `openFileBody`, which Reload shares, and a reload has a place in the document worth keeping; focusing the editor without placing a caret or resetting the scroll, which leaves WebKit showing the old document's depth.
**Why** — a picked file is a document swapped in whole, the case `showDocumentStart` already serves for New.

Source: [tasks/open-leaves-no-caret.md](../tasks/open-leaves-no-caret.md)

## D168 · 2026-12-14 · The screen-reader and dictation hand checks move to the accessibility phase

**Decision** — sections 5 and 8 of tests/fixtures/hand-check.md move, steps and all, to the accessibility section of docs/ROADMAP.md, and the boxes they held in 4.15 and typed-newline-throws are ticked as moved and not run, so neither task waits on them for 1.0. The hand check keeps the two headings as stubs.
**Rejected** — leaving them in the 1.0 hand check, as D154 left section 5 on 2026-12-09 ("whether a polite toast is heard is section 5's"), a clause this decision makes untrue while D154's own choice, no screen-reader step in section 10, stands; opening the accessibility task file now to hold the boxes, which D155 says is written when the phase is picked up, with its plan; renumbering the hand check's sections, which other task files and a spec name by number.
**Why** — Erez's word of 2026-12-14: accessibility was put off as a whole, and these two are part of it. Dictation is there because he counts it so; what its section measures is an input question, whether a real input sends a line ending inside one insertion, and the roadmap entry says that.

Source: [tasks/hand-check-accessibility.md](../tasks/hand-check-accessibility.md)

## D169 · 2026-12-15 · Stage 4's machine half is two engines on WSL

**Decision** — This box's Playwright half is met by `song-round-trip.spec.mjs`
and `copy-gap.spec.mjs` passing in Chromium and Firefox on the WSL machine
where the rewrite has been run, without WebKit.
**Rejected** — Holding the box open until WebKit runs again, either by
installing its system packages on WSL or by running the specs on the Mac.
**Why** — Erez decided it on 2026-12-15. The three-engine runs were made on his
Mac, and this box is closed on WSL, where WebKit does not launch: Playwright
lists 210 of its system packages missing there.

Source: [tasks/1.12-blank-lines-kept.md](../tasks/1.12-blank-lines-kept.md)

## D170 · 2026-12-19 · A reader stops at the scene's fourth reading, as the procedure has it

Supersedes: D139

**Decision** — the count of readings is the procedure's of 0.8.4 (Appendix G,
*A fix is read too*), not the two of 2026-12-09. A change is read as written,
and again after each round of answers: by a new cold reader each time, and by
the design reader too where the round changed source. A review box is ticked
only on a reader's finding, made after the fix, that it holds. When the third
reading of fixes, the scene's fourth, is still not clean, Claude stops and
tells Erez what each round found, and Erez rules on what is left. The other
two parts of D139 stand as they were: a fault the code before the change
already had is not the change's, and gets one line in
[docs/older-faults.md](../docs/older-faults.md) and no task file, no fix and no
further reader; a reader probes the shapes the change touches and runs no fuzz
or sweep of its own, since `tests/write-fuzz.test.mjs` is the wide search.

**Rejected** — keeping D139's two readings under each brief and writing the
procedure's new sentences with "second" for "fourth".

**Why** — Erez chose the procedure's count when the 0.8.4 upgrade asked which
limit should hold. D139's cap answered a change read fifteen times, and four
still ends the readings. Its other two parts are what keep each reading short,
so they stay.

Source: [tasks/adopt-unities.md](../tasks/adopt-unities.md)

## D171 · 2026-12-28 · A check is a person's only once a machine has been tried

**Decision** — before a check is written up for a person, it is tried in
Playwright, and the hand check says what was tried and what it could not see.
A box that says Erez runs or reports something may be ticked on a spec that
does the same steps with trusted input, naming the spec. What is left to a
person is an operating system's input method, Safari as shipped, how a file
looks in the application it is for, and a clipboard shared with an application
outside the browser. A document in daily use is a person's to name and a
machine's to run: a spec takes its path and works on a scratch copy, and a box
asking for one is ticked on that run and never on a fixture's.
**Rejected** — keeping "a real clipboard" and "a real drag" as beyond any
suite: `keys-clipboard.spec.mjs` already pasted through the engine's clipboard,
and the try of 2026-12-07 that found the mouse starts no drag does not hold in
Chromium and Firefox when made again; letting a fixture stand for the document
in daily use, since only a real one shows the save warning quiet when nothing
is wrong (D154, which stands); ticking such boxes with no rule saying so, since each was written as
Erez's word.
**Why** — the lull of December 2026 was finished work waiting on hand runs a
spec can make. Erez agreed to it on 2026-12-28, told that boxes reading "Erez
reports" would be closed by machine.

Source: [tasks/6.10-hand-checks-under-machine.md](../tasks/6.10-hand-checks-under-machine.md)

## D172 · 2026-12-28 · These checks are held by Chromium and Firefox

**Decision** — a box this task closes is met by a pass in Playwright's Chromium
and Firefox. The specs run in WebKit too wherever it launches.
**Rejected** — holding each box for WebKit, which does not launch on the WSL
machine the work is done on.
**Why** — the hand checks asked for Chrome or Firefox, or "any browser", and
Safari's have a file of their own (tests/fixtures/safari-check.md).

Source: [tasks/6.10-hand-checks-under-machine.md](../tasks/6.10-hand-checks-under-machine.md)

## D173 · 2026-12-28 · An autolink with a punycode host is left failing its test

**Decision** — `daily-document.spec.mjs` fails on a document whose first web
autolink is written `<https://xn--…>`, and that is left as a known limit. The
app shows such a host decoded and writes the edited address as shown, which is
right; the spec looks for its letter in the `xn--` spelling. Section 6 of the
hand check says so.
**Rejected** — fixing it before the commit, which would need a sixth reading or
go in unread.
**Why** — it takes an address nobody is likely to have written, and the worst it
does is a false failure. Erez ordered the commit on 2026-12-28, told of it.

Source: [tasks/6.10-hand-checks-under-machine.md](../tasks/6.10-hand-checks-under-machine.md)

## D174 · 2026-12-28 · Tab in a code block outside a list indents it

**Decision** — Tab indents, by a tab where the block has them, else by its
shallowest indent, four spaces at most. Shift+Tab takes one off and leaves the
editor when there is none. No code block is a stop for Tab.
**Rejected** — always a tab character; and the rule as it stood, that outside a
list Tab only leaves the editor.
**Why** — Erez chose it on 2026-12-28. A keyboard user still gets out: Shift+Tab
where there is no indent, and Tab from any paragraph.

Source: [tasks/code-block-lines-and-tab.md](../tasks/code-block-lines-and-tab.md)

## D175 · 2026-12-28 · A blank line at an indented code block's edge is dropped quietly

**Decision** — it stays on screen, is not written, and raises no save warning.
**Rejected** — warning, which came a second after Enter, before the line had
been typed; making the block a fence, which rewrites the file's own spelling;
writing it, which leaves a gap beside the block when the file is reopened.
**Why** — the file has no way to hold it, and nothing a reader sees is lost.

Source: [tasks/code-block-lines-and-tab.md](../tasks/code-block-lines-and-tab.md)

## D176 · 2026-12-28 · The save check does not compare the last newline of a code body

**Decision** — `modelWriteContent` leaves one final newline out of a code
block's content, on both sides.
**Rejected** — keeping the model's body without the newline where the file ends
inside the fence, which every splice would then have to know about.
**Why** — a fence the file ends inside has no such newline to read back, so a
letter typed there warned though the file was right. The cost is that a fence of
one blank line and an empty one compare as equal; nothing written is different.

Source: [tasks/code-block-lines-and-tab.md](../tasks/code-block-lines-and-tab.md)

## D177 · 2026-12-28 · Typing on the blank lines after an unclosed fence is left

**Decision** — a letter typed on one of them still gains blank lines in the file
and raises the save warning, and is a line in docs/older-faults.md.
**Rejected** — taking the lines out of the separator as the body takes them.
**Why** — the code before was worse there, writing the last line twice, no text
is lost, and only a fence nobody closed with blank lines after it reaches it.

Source: [tasks/code-block-lines-and-tab.md](../tasks/code-block-lines-and-tab.md)

## D178 · 2026-12-28 · A code block takes the clipboard's plain text

**Decision** — plain text, nothing parsed or escaped, whichever paste is asked
for; line endings are made `\n` and a non-breaking space a plain one, as typing
makes it. Whitespace alone may land nothing, by the rules each paste has
elsewhere. A clipboard holding only HTML gives the markdown
that HTML converts to.
**Rejected** — the HTML's markdown first, as elsewhere, which would put `**` and
backslashes into code copied from a page; and refusing an HTML-only clipboard.
**Why** — a code block shows its source, and the plain text is what the reader
saw when copying.

Source: [tasks/paste-into-code-block.md](../tasks/paste-into-code-block.md)

## D179 · 2026-12-28 · Text dragged into code goes as its markdown where it has any

**Decision** — words alone land as they are on screen; a range holding a format,
a link, an image or an equation lands as its markdown, `**word**`.
**Rejected** — the text alone always, as a paste gives; and the markdown always,
which put the file's backslashes and references into the code.
**Why** — a drag is a move, so what the text alone leaves out, a link's address
or an equation, would be gone from the document.

Source: [tasks/paste-into-code-block.md](../tasks/paste-into-code-block.md)

## D180 · 2026-12-28 · A fence is lengthened when what lands would close it

**Decision** — both its delimiters grow to one longer than the longest line in it
that could close it, whatever its indent, for a paste and a drop (`modelFenceOutgrow`).
**Rejected** — changing the pasted text; and doing it as one types, where the
third backtick would change the fence under the caret.
**Why** — it is how markdown holds a fence in a fence, and a markdown example
pasted into a code block is an ordinary thing to do.

Source: [tasks/paste-into-code-block.md](../tasks/paste-into-code-block.md)

## D181 · 2026-12-28 · Whitespace pasted into an empty item is an edit

**Decision** — a space or a line break pasted there by Ctrl+V or Paste without
formatting counts as one, though nothing of it shows: the item's `- ` is written
as `-`, and undo brings it back.
**Rejected** — asking whether the text is only whitespace before the item is
given its paragraph.
**Why** — a space typed there does the same, and typing is the measure of what an
empty item does. Nothing a reader sees is lost.

Source: [tasks/paste-into-empty-item.md](../tasks/paste-into-empty-item.md)

## D182 · 2026-12-28 · A PDF is drawn twelve pages at a time

**Decision** — the document is laid out as before and drawn in windows of twelve
whole pages, each added to the one file.
**Rejected** — four at a time, which took 45 seconds on the manuscript where
twelve take about 16, since each window lays the document out again; and a
smaller scale, which blurs every page and only moves the limit.
**Why** — twelve pages are some 25,000 pixels high, well inside the 65,535
Chromium and Firefox drew here, with room for an engine whose limit is lower.
Safari was not tried.

Source: [tasks/export-long-documents.md](../tasks/export-long-documents.md)

## D183 · 2026-12-28 · An inner link that names no heading is its text in Word

**Decision** — `[Ian Hault](#16-ian-hault)`, with no such heading, is written as
plain words.
**Rejected** — a link to a bookmark that is not there, which Word reports as an
error when it is clicked.
**Why** — it goes nowhere on screen either.

Source: [tasks/export-long-documents.md](../tasks/export-long-documents.md)

## D184 · 2026-12-28 · Typing never takes an autolink away

**Decision** — an autolink stays one on screen whatever its text, and where the
parser reads no address the last one holds and the save warning says so.
**Rejected** — making it plain text, or a written-out link for a typed `%20`, the
moment it stops reading back, built twice and put aside: a correction passes
through such states, and each guess at which were final lost or cut a link
without a warning.
**Why** — a warning over an unfinished address is true, and goes when it is
finished; a link lost silently is not seen. Chosen by Erez.

Source: [tasks/autolink-edited-keeps-address.md](../tasks/autolink-edited-keeps-address.md)

## D185 · 2026-12-28 · An edited autolink warns only where the file reopens otherwise

**Decision** — where the link on screen and the one in the file are the same, no
warning comes, though the edit may not be what was meant. That is words typed at
an autolink's edge where what they make is still an address, as before an email
(`<Email%20ann@b.org>`) and after a web address
(`<http://x.com/ab%20or%20call>`), and not the other way round; a word pasted over the end of one, which lands
after the link (`<http://x.com/my->new`), or anywhere both halves are addresses;
and Enter inside one, then Backspace.
**Rejected** — keeping the old address in those so that they warn, as they did:
the warning says the file will not reopen as it looks, and it will.
**Why** — the screen shows what the file holds. The file is written as before in
each, but that a half Enter left as no address stays plain text after the
Backspace, where it had angle brackets. Where the words land is the fault, and an
older one.

Source: [tasks/autolink-edited-keeps-address.md](../tasks/autolink-edited-keeps-address.md)

## D186 · 2026-12-29 · An empty wrapper goes and its whitespace stays as written

**Decision** — `sanitisePastedHtml` puts an inline wrapper's own whitespace in
its place, unchanged but for U+FEFF, which goes.
**Rejected** — not counting a wrapper with a space in it as empty, which leaves
in place the tag, and any U+FEFF beside the space; putting one plain space there, which
flattens the newlines and indents of highlighted code; keeping U+FEFF, which
editors write in a span to hold a caret and which would reach the file unseen.
**Why** — the tag is what nobody asked for. The space was on the page.

Source: [tasks/pasted-space-in-its-own-tag.md](../tasks/pasted-space-in-its-own-tag.md)

## D187 · 2026-12-30 · A drag holds the button first on macOS alone

**Decision** — `pressToDrag` waits after the press on macOS and nowhere else.
**Rejected** — waiting on every platform, which is one line simpler; a wait
written into each spec.
**Why** — the drags already passed on the other host this suite runs on, which
this Mac cannot check, and `LINE_START` and `LINE_END` part the platforms the same
way. In one helper, the next drag spec gets it by name.

Source: [tasks/browser-specs-on-a-mac.md](../tasks/browser-specs-on-a-mac.md)

## D188 · 2026-12-30 · WebKit is granted the clipboard read

**Decision** — `raw-spellings.spec.mjs` grants WebKit `clipboard-read`.
**Rejected** — skipping the spec in WebKit; pasting with the keyboard there, which
is another path through the app.
**Why** — in Safari a person is asked and agrees, and the grant is that answer.
The menu's own path is what the spec is for.

Source: [tasks/browser-specs-on-a-mac.md](../tasks/browser-specs-on-a-mac.md)

## D189 · 2026-12-30 · Whole blocks replaced leave the next block alone

**Decision** — for text and a paste, a selection that begins at a block's start and
ends at the very start of a later block takes the blocks before that one whole,
whatever their kind, and leaves that one alone. One that begins partway through a block joins, as Backspace over it does,
unless the two cannot join, as before a table.
**Rejected** — joining always, as Backspace does, which pulls the next paragraph up
into what was typed over a triple-clicked one; stopping short always, which leaves
a selected paragraph break standing where the person selected just that; changing
Backspace and Enter to match, which work today and were not asked about.
**Why** — a triple-click means the paragraph, and Chromium and WebKit report it as
reaching the next. Firefox does not, and this is what typing over one does there.

Source: [tasks/typing-over-blocks.md](../tasks/typing-over-blocks.md)

## D190 · 2026-12-30 · A composition over blocks is redone on the model when it ends

**Decision** — the selection is kept when the composition starts; when it ends the
document is drawn as the model holds it and the composed text is typed over the
kept selection. One taken back deletes the selection, as one inside a block does.
**Rejected** — deleting the selection on the model when the composition starts,
which draws the document under an input method that owns the text; comparing the
page with the model afterwards, as inside one block, since the engine has joined
the blocks' elements in its own way.
**Why** — nothing may be drawn while an input method holds the text, and the text
it commits is the one thing about the page that is known for certain.

Source: [tasks/typing-over-blocks.md](../tasks/typing-over-blocks.md)

## D191 · 2026-12-30 · Text across table cells is still refused

**Decision** — typing or composing over a selection across cells changes nothing,
and a composition's text is taken off the screen again.
**Rejected** — emptying the cells and typing into the first, as a paste does.
**Why** — it was settled on 2026-10-31 (docs/REWRITE.md, stage 3), and settled
because a selection across blocks was refused too. That reason is gone, so it is
Erez's to look at again, not this change's to turn over.

Source: [tasks/typing-over-blocks.md](../tasks/typing-over-blocks.md)

## D192 · 2026-12-30 · A table a deletion runs across goes whole

**Decision** — `modelInputDelete` takes a table that lies wholly between the two
ends out as one block, for Backspace, Enter, a cut, a paste and typed text alike.
**Rejected** — leaving it as an older fault, which a letter would now reach where
before it did nothing; refusing the selection, which would take Backspace over it
away.
**Why** — its cells taken one by one emptied the table on screen and left `||` in
the file, which reads back as text.

Source: [tasks/typing-over-blocks.md](../tasks/typing-over-blocks.md)

## D193 · 2026-12-30 · An empty last item stays under Select all in Chromium and WebKit

**Decision** — where a selection ends at the start of an empty item, the item is
left, though Select all may have meant it.
**Rejected** — taking the item, which would also take it when the item before it is
triple-clicked.
**Why** — both browsers give the same end for the two, and leaving a bullet loses
nothing. Firefox gives different ends, and there the item goes.

Source: [tasks/typing-over-blocks.md](../tasks/typing-over-blocks.md)

## D194 · 2026-12-31 · A line after a hard break or an equation is a line's start

**Decision** — a selection that starts straight after a hard break or an equation and
ends at the start of a later block leaves that block alone, as one from a block's
start does. At the end of a block's text it joins, since no line is selected.
**Rejected** — joining, which pulled the next paragraph onto a triple-clicked last
line of a verse; leaving the equation out, which cannot be told from a drag begun
there but is the same gesture in both engines; counting clicks.
**Why** — Chromium and WebKit start a triple-click there, and a paragraph pulled up
unasked is worse than one a drag leaves standing.

Source: [tasks/typing-over-blocks.md](../tasks/typing-over-blocks.md)

## D195 · 2026-12-31 · The line after a display equation still joins

**Decision** — Erez ruled that a triple-clicked line after a display equation and a
space or a newline is left joining the next block, as a known fault in
docs/older-faults.md.
**Rejected** — taking a start past that white space for a line's start too, which asks
for a sixth reading.
**Why** — it takes text straight after a display equation in one paragraph,
triple-clicked and typed over, which is rarer than anything found before it, and it
shows at once.

Source: [tasks/typing-over-blocks.md](../tasks/typing-over-blocks.md)

## D196 · 2026-12-31 · Two ends that cannot join stay two blocks

**Decision** — a selection between blocks with no text in common to join is deleted
from each end, and the two stay apart. A code block selected to its end goes, and a
table all of whose cells were selected.
**Rejected** — turning what is left of the code or the cell into a paragraph so that
the two join; taking the whole code block or table whatever was selected of it.
**Why** — what was not selected should be as it was, and code turned into text, or a
table that goes for one cell, is not. It replaces the refusal settled on 2026-10-31
for a cell and anything outside its table (docs/REWRITE.md, stage 3).

Source: [tasks/selection-out-of-code-or-table.md](../tasks/selection-out-of-code-or-table.md)

## D197 · 2026-12-31 · Text over a selection that leaves a table lands in the cell it began in

**Decision** — the text goes in the cell, or the code, that the selection began in.
Text over cells of one table is still refused.
**Rejected** — refusing the text and allowing the deletion, for a selection that
leaves the table; allowing text across cells of one table too.
**Why** — a paste lands there already, and a selection that Backspace deletes and a
letter does not reads as broken. The other is Erez's to look at (D191).

Source: [tasks/selection-out-of-code-or-table.md](../tasks/selection-out-of-code-or-table.md)

## D198 · 2026-12-31 · Only a selection somebody made

**Decision** — `modelInputDeleteApart` runs only where the live selection is not a
bare caret.
**Rejected** — going by the event's range alone.
**Why** — Backspace, and Ctrl+Backspace above all, at the start of a paragraph
reports a range into the block before, and would eat the end of the code there.

Source: [tasks/selection-out-of-code-or-table.md](../tasks/selection-out-of-code-or-table.md)

## D199 · 2026-12-31 · A deletion that would run indented code into a list or other code is refused

**Decision** — nothing changes when the deletion would leave an indented code block
straight after a list or another indented code block.
**Rejected** — writing it, since the file reads the two as one; making the code a
fence, which rewrites a block nobody selected.
**Why** — markdown has no other way to keep them apart, and the shape is rare.

Source: [tasks/selection-out-of-code-or-table.md](../tasks/selection-out-of-code-or-table.md)

## D200 · 2026-12-31 · A blank line goes only between neighbours the deletion made

**Decision** — after the deletion, two blocks that were not neighbours before get a
blank line when one line end parts them and the lower could be read as more of the
upper. Neighbours the document already had are left as written.
**Rejected** — a blank line at every cut, which adds lines the file did not need;
writing the document and reading it back to see, which costs a parse on every such
key.
**Why** — a file's own spacing is kept where it works (D1), and the shapes that do
not part by themselves are few and known.

Source: [tasks/selection-out-of-code-or-table.md](../tasks/selection-out-of-code-or-table.md)

## D201 · 2026-12-31 · A rule or a fence left first in its quote keeps its bytes

**Decision** — `modelRemoveBlock` no longer marks such a block edited when it opens no
list item.
**Rejected** — refusing the deletion here.
**Why** — it takes no marker, so its bytes are still right, and a rule marked edited
cannot be written, which stops the whole document from saving. Deleting the paragraph
before it did that already, so this mends that too.

Source: [tasks/selection-out-of-code-or-table.md](../tasks/selection-out-of-code-or-table.md)

## D202 · 2027-01-01 · Enter over every cell of a table is Enter over the table

**Decision** — Enter and Shift+Enter keep the cells when the selection, as narrowed,
starts and ends in one table, unless it starts at the very beginning of the first
cell and ends past the last. That one takes the table.
**Rejected** — keeping the cells there too; telling Select all from a drag.
**Why** — Select all in a document that is only a table gives that same selection,
and it should clear the document.

Source: [tasks/selection-out-of-code-or-table.md](../tasks/selection-out-of-code-or-table.md)

## D203 · 2027-01-01 · The paragraph a deletion leaves parts two lists, empty or not

**Decision** — two lists of a kind never join over the paragraph the selection began
in, also when the deletion leaves it empty and nothing is typed.
**Rejected** — joining them on Backspace, when nothing was left of the last block,
and keeping them apart only for text about to land.
**Why** — the caret is in that paragraph, so what is typed next goes with it. Until
then the file reads the two lists as one and the save warning says so, as
selection-out-of-code-or-table.md settled for the same shape.

Source: [tasks/text-lost-between-lists.md](../tasks/text-lost-between-lists.md)

## D204 · 2027-01-01 · The three checks of a padded number join their lists directly

**Decision** — three checks in `tests/model.test.mjs` of how a join renumbers an item
now call `modelJoinAdjacentList` on an empty line between two lists.
**Rejected** — keeping them as they were, a deletion that leaves its own paragraph
empty between the two, which is the fault; dropping them.
**Why** — what they check is the number's width, and a join over an empty line that no
edit needs still writes it.

Source: [tasks/text-lost-between-lists.md](../tasks/text-lost-between-lists.md)

## D205 · 2027-01-01 · A strike and a link do not hang over a space

**Decision** — whitespace at a strike's or a link's inner edge is drawn and written
outside it, and stays inside in the tree until the file is next opened. Erez's ruling;
the link is how an underline is met here.
**Rejected** — leaving the strike as a passing state the write check does not report;
writing it so that it reads back struck; taking the space out of the strike as it is
typed, which would end the strike at every word (D84); the strike alone.
**Why** — a line through nothing, or under it, is a blemish a reader sees.

Source: [tasks/struck-edge-space.md](../tasks/struck-edge-space.md)

## D206 · 2027-01-01 · A link the file wrote over a space keeps it

**Decision** — `[bc ](u)` read from a file stays as written and as drawn, also when
another word of its paragraph is edited. Once the link's own text is edited, typed in,
deleted from or split, it is a link like any other, and both its edges are cleared.
**Rejected** — clearing it with any edit of the paragraph, which was built first.
**Why** — the file changes only where it was edited (D1); and next to a bracket or a
delimiter that stands as text, moving the space made the file read otherwise.

Source: [tasks/struck-edge-space.md](../tasks/struck-edge-space.md)

## D207 · 2027-01-01 · No more than one space is written before a line end

**Decision** — where a paragraph's line ends inside it, an edited paragraph is written
with one space there at the most, whatever left them: text, a strike or a link.
**Rejected** — keeping a link's spaces inside it at a line end only; leaving links to
join a fault that plain text and strikes already had.
**Why** — two spaces there are a hard break in markdown, which nobody asked for, and
spaces at a line's end are not seen (D3). One rule mends all three.

Source: [tasks/struck-edge-space.md](../tasks/struck-edge-space.md)

## D208 · 2027-01-01 · A format command is judged by the write check's own comparison

**Decision** — `modelInlineSignature`, which says whether the parser reads a format's or
a link's result back, is the write check's `modelWriteContent`; the second comparison
beside it is gone.
**Rejected** — teaching the second one, in turn, each space the write check leaves out.
**Why** — it refused a format on any word of a paragraph where a bold word or a link in
one ended in a space, which the write check lets pass, and let pass an italic the file
did not get (format-across-mark-end.md).

Source: [tasks/struck-edge-space.md](../tasks/struck-edge-space.md)

## D209 · 2027-01-01 · Spaces beside a hard break are not compared

**Decision** — the write check leaves out the spaces on either side of a hard break, as
it does at a soft line end.
**Rejected** — trimming them as they are written.
**Why** — the parser drops them and no one sees them, so the warning was over nothing.
At the start of a line the screen shows one until the file is opened again, as it does
after a soft line end.

Source: [tasks/struck-edge-space.md](../tasks/struck-edge-space.md)
