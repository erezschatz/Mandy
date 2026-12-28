# Documents, tabs, files and exports

Everything about a document other than its model: links and heading anchors,
the autosave and the per-tab storage keys, tabs, the document versus the file
on disk, the unsaved-work guard, lazy loading, the two HTML exports, and the
server. How each works and why. Moved out of CLAUDE.md on 2026-12-07
(tasks/claude-md-split.md); CLAUDE.md keeps the rules every change needs and
points here. Read this before changing `app.js`'s storage or link handling,
`tabs.js`, `file-api.js`, `lazy-load.js`, either export, or `server/`.

## Links and heading anchors

markdown-it does not slug headings — that is GitHub's extension, not CommonMark
— so `[x](#section)` arrives pointing at an element that does not exist. Two
different mechanisms fix that, because the two outputs have different powers:

- **In the editor** (and the editable export), `headingAnchors(root)` in
  `app.js` resolves slugs against the live DOM on every Ctrl/Cmd+click. Nothing
  is stamped, so an id cannot go stale when a heading is edited.
- **In the static export**, there is no JS at all, so `documentBody()` in
  `static-export.js` calls `headingAnchors(clone, true)` to write real `id`
  attributes into the markup. It stamps the *clone*, never the editor, so
  nothing reaches Turndown.

`outline.js` is a third consumer: it builds both the sidebar and the inserted
TOC out of `headingAnchors`, rather than slugging headings a second time, so the
outline and the editor's own Ctrl+click resolution cannot disagree about what a
heading is called.

That is a second cross-file dependency on `app.js` alongside `slugifyTitle` —
`static-export.js` must stay after `app.js` in both `index.html` and `ASSETS`,
and after `outline.js` for the same reason.

Two traps here, both of which write into the user's file if you get them wrong:

- **`anchorSlug` is not `slugifyTitle`.** The filename slug strips non-ASCII and
  truncates at 50 characters, so it would slug `## Ünïcode Heading` to
  `ncode-heading` and never match the `#ünïcode-heading` link markdown-it wrote.
  They look interchangeable and are not.
- **The Ctrl+Click hint is a CSS variable, never a `title` attribute.** Turndown
  serialises a link title into the markdown as `[text](href "title")`, so
  stamping tooltips onto links would write them into the document on save.
  `app.js` sets `--link-hint` on `documentElement` and `app.css` draws it with a
  `:hover::after`, which never enters the DOM. The rule is scoped to
  `#editor[contenteditable="true"]` so the static export — where links are
  ordinary links needing no modifier — does not advertise a shortcut.

Autosave writes the model's markdown to the open document's `markdown` key on a
1s debounce — separate from, and unaware of, the file on disk.

**Every storage key naming part of the open document goes through
`documentKey(name)` in `app.js`, never a literal.** There are five —
`markdown`, `path`, `dirty`, `mtime`, `dir` — and `DOCUMENT_KEYS` in `app.js`
holds the flat names they have while Mandy holds one document (`mandy-markdown`,
`mandy-current-file` and so on). `markdown` replaced the old `content` (the
editor's HTML) and `source` (the markdown it was opened from) in stage 4's slice
4, under a new name so that no stored document is ever asked which it holds.
**Every reader goes through `storedDocument()`**, because a document
`legacy-storage.js` converted on this load but could not write is held in
memory there. [tabs.js](../../front/tabs.js)
scopes them to the active tab when it is loaded; without it — an exported
document, and the test suites that boot the same modules without it — the flat
names are what everything resolves to. One indirection in one place, so the
single-document path stays the fallback rather than becoming a second
implementation.

`tabs.js` owns which documents are open, which one is showing, where each is
persisted, and the bar that draws them; none of the state itself lives there. It joins two of the three
registries in [CLAUDE.md](../../CLAUDE.md) — `index.html` and `SHELL_ASSETS` — and deliberately not
`ASSETS`: an exported document holds one document and has no file API. Its place
in the load order is load-bearing in both directions: after `app.js`, which
defines `DOCUMENT_KEYS`, and **before `file-api.js`**, which reads the open
file's path out of storage at its own load time and so has to be handed the
active tab's key by then.

**The swap is where a tab costs more than a key prefix, and two orderings inside
it are load-bearing.** `switchToTab` gates on `tabsSwitchAllowed()`, then
`flushAutosave()` — while `documentKey` still resolves to the *outgoing* tab,
since the timer resolves its key when it fires and a flush after the flip would
write the outgoing document under the incoming tab's name — then parks the
history, file and style bundles and **the model itself** onto the outgoing
record, flips `activeTabId`, and only then puts the incoming document on screen
and adopts. A parked model is rendered as it stands, with no parse, so it comes
back as the same object its history's states were forked from; a tab never
shown this session is loaded from its stored markdown. **Content before adopt**: `undoAdopt` trusts the
bundle to describe what is on screen and never re-snapshots. **Undo before
file**: `cleanPosition` is an id minted inside one history bundle, so the file
state has to land on top of the history it was measured against, or a dirty
document reports clean — which switches off the unsaved-work guard and the
`beforeunload` warning together, and only when two tabs' edit counts line up.
**A tab comes back where it was left**: `parkActive` also reads the caret off
the model (before the model is parked, so its block references are into the
parked document itself) and the view's offset, and `adoptActive` renders the
caret with the model, focuses without scrolling and puts the offset back. A
tab never shown ends as New does, in `showDocumentStart`: at the top, with a
caret. The offset goes through `documentScroll` / `setDocumentScroll` in
`app.js`, the one place 4.10 repoints when the scroll leaves the window. The
caret is read when the tab is left, which is why a press on the tab bar must
not take the selection (interface.md). In-session only: no position is
stored, so a page load brings every tab back at its top
(tasks/4.13-tab-switch-position.md).

A tab this session has never shown — one restored from a page load — is an id
and five storage keys, with no parked bundle and no undo history, which does not
survive a reload. So an adopt with no bundle hydrates from storage instead:
`loadDocumentMarkdown` sniffs the style from the stored markdown, and
`fileAdoptStored()` is the load-time restore reused rather than a second
reading of the same keys, which is why
`restoreCurrentFile` is a function with two callers rather than the IIFE it was.
`closeTab` is the one operation that neither parks nor flushes: the document is
being thrown away, and flushing would write it straight back under the key the
close has just removed. It asks nothing either — `confirmDiscard` reads the
*active* document's flag and filename and cannot ask about a background tab at
all, so guarding a close belongs to whatever offers the close —
`requestCloseTab`, which switches to a dirty tab before asking about it.

**The bar is redrawn whole, from `renderCurrentFile()`.** That function is
already file-api.js's single "the active document's identity changed" hook, so
the dot cannot fall out of step with the flags without every other consumer
falling out of step too. Each tab's name and marks come from `tabDescriptor`,
which reads the live modules for the document on screen, the parked bundle for
one this session has shown, and the tab's own storage keys for one restored by a
page load — three sources, one shape. A session whose migration failed has no
list at all and still gets one tab standing for its one document, without a
close on it: there is no list to take that document out of, and a control that
cannot do its job is worse than an absent one.

Moving an existing document onto tab storage happens once, in `tabs.js`, and it
copies, reads each value back under its new name, and only then deletes the
originals. `localStorage` offers no transaction, a blown quota does not always
announce itself by throwing, and a half-migrated document whose source of truth
has already been deleted is the one outcome here that destroys the user's work.
A failure anywhere rolls back the partial copies and leaves the session running
on the flat names — one document, no list, nothing lost — rather than on a tab
list pointing at storage the document is not under.

## The document versus the file

A page load restores the document from autosave, never by re-reading the file,
so the two can drift apart from either end. `file-api.js` tracks both directions
and hands them to the bar through `fileDescriptor()`, which draws them as one
dot on the tab: red for edited, the toolbar's own text colour for
disk-changed-only, nothing when clean. The sentence the old `plan.md (edited,
disk changed)` label spelled out lives on as the tab's `title` and `aria-label`,
because colour on its own is not a signal everyone can read.

The two marks part company on one case, and the label used to get it wrong.
Disk-changed is meaningless with no file open — there is nothing to be out of
step with — but *edited* is not: unsaved work in a document that was never saved
anywhere is the most urgent version of it, and `beforeunload` has always said so.
The label gated both on a path only because with no filename on screen there was
nothing for "(edited)" to attach to.

- **Our edits** are `isDirty`, set from the editor's own `input` event —
  compared against `cleanPosition`, undo.js's id for the state as of the last
  open, reload, save or clear, rather than latched true forever. That is what
  lets undoing an edit back to that exact position read clean again instead of
  the flag only ever being set, never cleared: `markClean()` in `file-api.js`
  records the id, and undo/redo reaching it back is indistinguishable from
  never having left, since `undoPosition()` hands back an id an edit mints once
  and undo/redo reuse rather than a stack index that `UNDO_LIMIT` can recycle
  into naming a different state. It differs from asking "does the content
  match" on one case, deliberately left alone: type a character and Backspace
  it and the id has moved on even though the text has not, so the document
  still reads dirty.
- **Everybody else's** are `fileMtime`, the mtime the file had when we last read
  or wrote it. `GET /api/file` returns it; `?stat=1` returns *only* it, which is
  the call `checkDiskChanged` makes on window `focus`, on `visibilitychange`, and
  once at startup — a page load has already missed the `focus` event for the tab
  it loads into.

Both flags are persisted (the `dirty` and `mtime` keys) and restored only
alongside the content, for the same reason the path is: autosave carries unsaved
edits across a browser reload, and a baseline that reset to null would make the
first check call a file nobody has touched changed.

Setting a new baseline always clears the changed flag, because `openFile`,
`reloadFile` and `saveFile` are exactly the three moments the document and the
file are back in step. A document restored from before this shipped has no
baseline, and `checkDiskChanged` stays silent rather than inventing one — we do
not know when that document was read.

The flag has teeth in one place: `confirmOverwrite` re-stats before a save that
would write over the open file, because overwriting a file that moved on destroys
whatever moved it and Mandy has no merge to offer. A Save As to any *other* path
is not gated on it — the baseline says nothing about a file we never read.

`reloadFile` is the discard path as much as the refresh one, so it is the one
action that confirms when there are edits to lose. It has no keyboard shortcut:
Ctrl+R, Ctrl+Shift+R and F5 all belong to the browser.

## The unsaved-work guard

`confirmDiscard` in [file-api.js](../../front/file-api.js) is the single gate in front
of every action that throws the open document away — Open, Reload and closing a
tab. **New is not one of them any more**: in the app it makes a tab, so nothing
is discarded and nothing is asked. It still resets in place in an exported
document, which ships no `tabs.js` and has nowhere to put a second document —
and no `file-api.js` either, so what it asks there is the plain question below
rather than this guard.

**Closing a tab asks by switching to it first.** The guard reads the *active*
document's dirty flag and filename, so a background tab is a subject it cannot
name; `requestCloseTab` in `tabs.js` makes the dirty tab the active one and then
asks the question unchanged, which is why there is no second implementation and
no extra parameter. A clean tab closes with neither a switch nor a dialog. Before it, the three
disagreed: Reload asked, Open replaced the document with no check at all
despite calling the identical function, and New/Clear asked a question whose
wording read the same whether it was about to discard an untouched welcome
document or an hour of work. The presence of a dialog was therefore a bad
signal about how much was at stake, which is worse than no dialog.

Four things about it that are decisions rather than details:

- **Three buttons, not two.** A yes/no asks the user to choose between losing
  their work and abandoning what they were doing, when what they want is almost
  always neither. This is the case `ask()`'s arbitrary action list was built for.
- **Dismissing is cancelling.** `dismiss: "cancel"` is passed explicitly, so
  Escape, the backdrop and the close button all abandon the action rather than
  agreeing to discard. Get it backwards and a stray keypress destroys the work
  the guard exists to protect.
- **Save must report whether it saved.** `saveCurrentOrPrompt` and `saveFileAs`
  return booleans for this reason alone: an unnamed document opens the save
  dialog, an overwrite of a file that moved asks again, and the write itself can
  fail. In each of those the edits are still unsaved, so the action waiting on
  the save must not go ahead either. The `file-path` suite drives exactly that
  path with a queue of dialog answers.
- **New picks one dialog or the other, never both.** The guard's question
  already says everything the plain one does and adds the filename and a Save
  button, so a dirty document gets the guard and a clean one gets the plain
  question. Asking twice would only teach the user to click through the first.

Two of the four guards do not go through it. `confirmOverwrite` is about
somebody *else's* work rather than the user's, so it asks its own question — but
it gained the same third button, Save as…, which is the only answer to "your file
changed underneath you" that does not require someone's work to be lost. It
cannot recurse: the new path is not `currentFilePath`, so the staleness check
returns early. And `beforeunload` in `app.js` cannot use `ask()` at all, because
the browser will not wait on a Promise — it sets `returnValue` from
`documentIsDirty()` and takes the browser's own wording. It asks
`tabsBackgroundDirty()` as well: the question is whether anything would be lost,
not whether the document on screen would be, and a window shut over an unsaved
background document is the same loss either way. Which tab it is cannot be
named, since the string is the browser's.

An exported document ships no `file-api.js`, and has no file to be dirty against.
Both call sites in `app.js` therefore feature-test (`typeof confirmDiscard ===
"function"`) and fall back to the plain question. That is an honest absence
rather than a second implementation of a flag with nothing behind it.

**New and Clear are two different weights, not one action with two names.**
Clear used to be both: it emptied the editor *and* dropped the autosave, the
sniffed style and (via `file-api.js`'s `"new"` hook — see below) the file
association, guarded by the dialog above. That is the right behaviour for
starting a document over, and the wrong one for emptying the document you have
open, which should read like Ctrl+A then Delete: the content goes, the file
you're editing doesn't. So New kept all of Clear's old weight — same handler
body, same guard, same reset — and Clear became an ordinary edit:
one model edit (`modelInputClear`), which raises `input` the same way typing
does, so it undoes as one step and needs no dialog of its own.
Clear no longer touches `file-api.js` at all — nothing it does can leave a
filename pointed at the wrong content, so there is nothing for that module to
guard.

That weight has since moved again rather than being lost. In the app New makes a
tab, and the body it used to run is `resetDocument()` in `app.js` — the reset
primitive an exported document's New still calls. `file-api.js`'s `"new"` hook
returns early when `tabs.js` is loaded: it exists to drop the file association
after an in-place reset, and there is no in-place reset left for it to follow.

## The save warning

The screen is drawn from the model, so it always looks right; what a save
writes is read back only when the file is next opened. Where the two would
part, the app says so, and saves anyway
([tasks/write-read-back-check.md](../../tasks/write-read-back-check.md),
stage 4). It never refuses or undoes an edit, never stops a save, and never
changes what a save answers or when the autosave writes.

**At a pause.** The autosave's timer in `app.js`, a second after the last
`input`, calls `autosaveAtPause`: `flushAutosave` writes the document and
hands back the bytes, and `warnIfWriteDiverges` reads them back with
`modelWriteFirstDifference` (see [model.md](model.md)). The document is
written once for both. The flushes at a tab switch, a load and the window
closing check nothing, and nothing is checked while a composition is open:
the timer is not held by one, so the warning asks `modelInputComposing()`
itself, and the composition's end sets the timer again.

**One message, for the first paragraph that differs**: a `warn` toast that
stays (`timeout: 0`), quoting the paragraph's first words, with a Show button
that puts the caret in it. The app takes it away when the paragraph reads
back right, and brings its words up to date in place, through the `update` on
`notify`'s handle, when they change. What is remembered is the block ids
reported in the open document and, for each, whether the user closed its
message (`notify`'s `onDismiss`): a closed paragraph is not reported again
and the walk goes past it while the file is in step; one whose message the
app took away — by Show, by another paragraph coming first, or by its tab
being left — is shown again when it is next the first difference. Both doors
empty the set, `tabs.js` parks and adopts it with the tab, and a tab come
back is checked at once, unless a `busy()` cover is up, as Reload all's is;
`reloadAllTabs` checks the tab it ends on once the cover is down.

**At Save.** `saveFileBody`, where both saves end, walks the bytes it is about
to write with `writeWarningAtSave` and, after the write succeeds and only while
the tab that saved is still on screen, `writeWarningRemind` puts up "Saved,
but this will not reopen as it looks", with no count. It takes the place of
any message standing and from then on is the pause's message, its
"Saved, but" kept; a paragraph whose message the user had closed is re-opened
by it. A save refused, cancelled at the overwrite question or failed at the
server says nothing more, and one the overwrite question sends to Save As
reminds once. **Save chosen at the unsaved-work question** goes through
`saveBeforeDiscard`, threading `leaving` down the save, and there the reminder
is a toast of its own naming the file, with no Show, which the document that
replaces it does not take away.

The editable export carries `app.js`, `model.js` and `notify.js` and runs the
same timer, so the pause's warning reaches an exported document; it has no
`file-api.js`, so no Save and no reminder.

## Lazy loading

MathJax, html2pdf, docx and FileSaver load on first actual
use via the memoised loaders in [lazy-load.js](../../front/lazy-load.js). Only
markdown-it and Turndown load eagerly. Never add a top-level `<script>` for a
heavy library — add an `ensure*` loader.

`ensureMathSvg` is the odd one: MathJax's SVG output (`tex-svg.js`, same
package) in a hidden `<iframe>` of its own, for the pictures of equations the
PDF and Word exports carry (`exportEquationImages` in `renderers.js`). It cannot
share the page's MathJax — loaded beside `tex-mml-chtml`, the two outputs' font
data clash and it throws.

## The two HTML exports

There are two, and they are different deliverables:

- **HTML** ([static-export.js](../../front/static-export.js)) — the document alone as
  a standalone page, the same kind of artifact as PDF or DOCX. Inlines
  `app.css`, copies MathJax's runtime-generated `<style id="MJX…">` so maths
  lays out without MathJax present, strips `contenteditable`, and ships no
  editor JS at all. It is also the one place a
  table of contents is written into the document rather than drawn beside it:
  this file never goes back through Turndown, so nothing added here can reach
  anyone's `.md`. See the outline section in [interface.md](interface.md).
- **Editable** ([html-export.js](../../front/html-export.js)) — bundles the editor
  *with* the document so recipients can edit in-browser and send it back.
  **The document travels as markdown** (stage 4's slice 2): escaped in
  `<script type="text/markdown" id="app-document">`, with an empty editor, and
  the boot loads it through `loadDocumentMarkdown`. A file exported before then
  carries HTML in its editor instead and runs the bundle it was exported with;
  should this code ever meet one, the HTML goes into the model through the paste
  converter.

**The PDF is drawn twelve pages at a time** (`savePagedPDF`): past a
canvas's limit Chromium draws nothing and says nothing, and Firefox fails, so a
long document on one canvas came out white or not at all. **A link to a heading is Word's own inner link**, to a
bookmark on the heading that `linkedHeading` in `app.js` finds for a click too
(`findDocxInnerLinks` names it, `headingRuns` places it).

The static export, PDF and Word all start from `modelExportClone` in
`model.js`, which strips the model renderer's block ids, fillers, caret stops
and `contenteditable` from a copy of the editor. A new document export starts
there too, or the zero-width stop beside an equation reaches the file. **It
is handed `modelGapIds`**, the joiner's own answer to which empty paragraphs
the file writes as gaps (TODO 1.12), and keeps a plain `<br>` in each, so the
HTML and the PDF draw a gap a line tall; Word makes it one empty paragraph and
draws an empty paragraph that is not a gap as nothing. The copy handler asks
the same function.

**Exported documents are self-reproducing.** They carry the export set a
document can travel on in — markdown, HTML and Editable — so the collaboration
chain survives more than one hop. The trick is that an exported file has no origin to fetch from but is
already carrying everything inline, so both export modules read the document
itself when it can: `static-export.js` takes the stylesheet from
`<style id="app-style">`, and `html-export.js` takes CSS *and* the whole bundle
from `<style id="app-style">` + `<script id="app-script">`, falling back to
`fetch` only when those are absent (i.e. when running in the app). Rename either
id and re-export silently degrades to a fetch of nothing.

**The exported document is a nerfed Mandy, not Mandy.** What ships is an editable
*document*; the application around it is the means, not the deliverable. Four
modules are deliberately excluded from `ASSETS`, for two different reasons.

The first two are excluded because the thing they drive does not exist in an
exported document:

- `file-api.js` — it drives the server-backed open/save, and an exported
  document has no server. It falls back to blob download instead, which is why
  `app.js` guards `downloadBtn` / `uploadBtn` / `fileInput` with existence
  checks, and why those two buttons are the only real split in the toolbar spec.
- `theme-manager.js` — it binds the theme toggle, which `toolbar.js` only
  renders for the `app` variant. Exported documents follow the reader's OS
  preference via the inline `THEME_SCRIPT` instead.

The other two are excluded because the formats they produce are dead ends:

- `pdf-export.js` and `docx-export.js` — nobody edits a PDF or a Word file and
  sends it back, so neither format extends the chain the editable export exists
  to keep going. They were 12% of the bundle inlined into every exported copy to
  produce artifacts that can never be exported *from*. Their `export-pdf` /
  `export-docx` items are `variants: ["app"]` for the same reason, and the two
  halves have to move together: drop the scripts alone and the items become dead
  controls, drop the items alone and the bundle carries dead weight. The toolbar
  suite catches the first, the self-reproduce suite the second.

  `ensureHtml2Pdf` and `ensureDocx` stay in `lazy-load.js`, which is a shared
  file with no variants — unreachable in an export rather than absent from it.

`outline.js` *is* in `ASSETS` — the sidebar needs no server — but an exported
document opens with it closed regardless of the author's stored preference, for
the same reason it ignores the author's theme: it is the reader's copy.

Both files build `</script>` from a constant rather than writing it literally,
for the reason documented at the top of `html-export.js`. They use *different*
constant names (`CLOSE` vs `DOC_CLOSE`) because top-level `const`s collide in
the shared global scope — see the load-order section in [CLAUDE.md](../../CLAUDE.md).

## Server

[server/src/server.ts](../../server/src/server.ts) is the whole thing. Routes:
`/api/home`, `GET /api/browse`, `GET|POST /api/file`, then a catch-all static
handler for `front/`.

Both `/api/file` methods report the file's mtime, which is what lets the editor
notice a file changing underneath it. `GET` with `stat=1` answers with that
alone and never reads the file: the editor asks on every window focus while a
file is open. `POST` returns the mtime of what it just wrote, so a save
re-baselines from the reply — without it the next check reads our own save as
somebody else's edit.

Two security properties to preserve:

- The server binds `127.0.0.1` only. The file API reads and writes anywhere the
  user can, so it must never be network-reachable.
- The static handler resolves inside `FRONT_DIR` and verifies the result stays
  there. The file API intentionally does *not* have that restriction — it is
  gated on extension (`.md`, `.markdown`, `.txt`) instead, which is the point of
  the tool.

`POST /api/file` writes only into a directory that already exists — it does not
`mkdir -p` its way there. The editor's remembered file path outlives the folder
it names, so creating the parent would rebuild a tree the user moved or deleted
and file the document somewhere they would never look. The dialog can only pick
directories it browsed, so the check costs nothing on the normal path.

`FRONT_DIR` resolves relative to `import.meta.dirname`, so cwd doesn't matter.
The service worker never touches `/api/*` — those are live reads and writes.

## Degrading without the server

`file-api.js` probes `/api/home` and disables Open/Save/Reload/Save As if it
doesn't get well-formed JSON back (a static host answering 200 with
`index.html` does not count). The editor still boots from the service-worker
cache; clipboard and all three exports keep working.

The probe is not just a startup check: `checkServerAvailable()` runs again on
`window focus` and `visibilitychange`, the same wake points `checkDiskChanged`
uses, so a server that dies mid-session gets noticed without a click failing
first, and one brought up after a dead start re-enables the buttons without a
reload. `setServerAvailable(bool)` is idempotent both ways, guarded like
`setDirty`/`setDiskChanged` against writing the DOM when nothing changed.
