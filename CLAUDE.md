# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## The editing core

`main` carries TODO 3.1, the editing-core rewrite, built on the `rewrite`
branch and merged back at the end of stage 4. **The rewrite has replaced the
core.** The document is a markdown model ([front/model.js](front/model.js)),
the DOM is rendered from it, and the input layer ([front/model-input.js](front/model-input.js))
cancels every `beforeinput` and makes the edit itself. There is no
`execCommand` editing, no flag and no second core: the old one was deleted in
stage 4's slice 5. The model writes the file, and the autosave holds the
markdown a save would write. The sections below describe that.

[docs/REWRITE.md](docs/REWRITE.md) is the design, the plan, and — in its "Where
each stage stands" section — the running status, one line per stage, updated
as part of each landing. Read it before starting anything on the core. D6 in
[docs/DECISIONS.md](docs/DECISIONS.md) is why this is 1.0 work.

**It went back to `main` twice** — at the end of stage 1 and at the end of
stage 4, per **D8**: the first at `5322693`, 2026-09-18, and the second on
2026-11-19. The second is the irreversible one, because the first load after it
converts a browser's old HTML autosave to markdown
([front/legacy-storage.js](front/legacy-storage.js)). Stage 5, the fallout,
happens on `main`.

**D7 still governs how `main`'s code is treated from here.** A change that
fixes something or makes a workaround unnecessary is the work; what must not
happen is carrying the old core's compromises into the new one.

Two things the rewrite brought are not the editor: [spike/block-model.html](spike/block-model.html),
stage 0's throwaway gate — passed by hand in Blink, Gecko and WebKit on
2026-09-10 and not the first draft of anything in `front/` — and
`front/legacy-storage.js`, which converts the old autosave once and holds the
old core's save path for that alone. It is deleted when stage 5 closes.

## Commands

```bash
npm run serve   # deno task start — server on http://localhost:9130
npm run dev     # same, with --watch auto-restart
npm test        # deno run --allow-read tests/run.mjs
npm run test:browser  # Playwright: the app under Chromium, Firefox and WebKit — see Tests
```

Type-check the server: `cd server && deno task check`.
`MANDY_PORT` overrides the port. `pm2 start ecosystem.config.cjs` runs it supervised.

There is no linter and no build step, and nothing is installed at the root —
`package.json` exists only to hold the scripts (the one `node_modules` in the
tree is [tests/browser/](tests/browser/)'s, with Playwright in it and nothing
else; [docs/architecture/tests.md](docs/architecture/tests.md) says why), and Deno fetches what it needs itself: Hono for
the server, and markdown-it for the model suite, both pinned by `npm:` specifier
(`server/deno.json` and the root `deno.json`). The app loads markdown-it from
the CDN, in `index.html`, `html-export.js` and `input-check.html`, and the
`model` suite fails when any of those tags names another version from the root
`deno.json`'s — so an `ncu` that moves the pin wants the tags moved with it
([tasks/markdown-it-15-app.md](tasks/markdown-it-15-app.md)). The root config also sets
`nodeModulesDir: none`, without which `package.json`'s presence sends Deno
looking for a `node_modules` this project does not have. So `npm test` wants the
network on its first run and nothing after it, since Deno caches what it fetched.
Flag it before adding any dependency, npm or Deno.

### Tests

**[docs/architecture/tests.md](docs/architecture/tests.md) is how the suites
and the browser checks work**, suite by suite and page by page. Read it before
adding a check, a suite or a check page. What every change needs from it:

- **`npm test` runs [tests/](tests/), with no framework.** Each suite loads the
  real `front/` sources into a scope with a hand-rolled DOM stub
  ([tests/dom.mjs](tests/dom.mjs)) and drives them; run one by importing it
  directly. The `model` suite has no stub and parses with a real markdown-it.
- **No suite reads a living project file as test data, and no prose quotes a
  number a suite computes.** Test data goes in [tests/fixtures/](tests/fixtures/);
  a count belongs in the check label that computes it and nowhere else.
- **`npm run test:browser` is Playwright** under Chromium, Firefox and WebKit,
  driving the running app with trusted keys and mouse. Not part of `npm test`;
  first time only, `cd tests/browser && npm install && npm run engines`.
- **Never save over [tests/fixtures/break-test.md](tests/fixtures/break-test.md)**:
  Save As to a scratch name, diff, delete the scratch.
- **When a change's real verification is something no suite reaches** — a real
  IME, a real clipboard, Safari as shipped, a document in daily use — say so
  and give the recipe: what to open, what to do, what to look at afterwards.
  Never report such a change as verified because `npm test` passed. The check
  pages (`front/input-check.html`, `tests/paste-check.html`,
  `tests/tab-shortcut-check.html`, `tests/caret-guard-check.html`) are the
  hand half, and every engine-specific claim in `front/` came from one, a
  spec, or is a guess.

## Making a change

- **Every change lands in [CHANGELOG.md](CHANGELOG.md) as part of the change
  itself.** Add a dated entry in the prose style the file already uses, with no
  commit hash in the header yet. This holds for docs, comments and metafiles
  too — a change with no CHANGELOG entry is unfinished.
- **The hash is backfilled by the *next* commit, as part of that commit's own
  work, and never as an action of its own.** A commit cannot contain its own
  hash, so the header goes in blank and the commit after it fills it to
  `## DATE — HASH — Title`. Not by amending, and **not as a loose edit made
  straight after committing**: an edit sitting in the tree is one an amend
  will sweep into the commit it names, which moves the hash and leaves the
  header pointing at an object that no longer exists. That has happened
  twice — `d604beb` on 2026-08-31 and `90e12c1` on 2026-09-22, both caught
  only by an audit weeks later. So leave the previous entry hashless until
  there is a change to carry it, and fold the backfill into that change.
- **Dependency bumps in `server/deno.json` and `server/deno.lock` are part of
  the work, not noise to step around.** They arrive from `ncu` runs outside
  any one task; a commit that finds them in the tree takes them along rather
  than leaving them behind.
- **Anything more than trivial is written down before it is built, and again
  as each part lands.** Before: what is about to change, what the stages are,
  and what each one entails — in the item's own task file in
  [tasks/](tasks/) when it has one, or a `docs/` file when it is
  large enough to need one (3.1 has [docs/REWRITE.md](docs/REWRITE.md)). After:
  each stage says where it stands — *done and tested*, *done, untested*, *not
  started* — in the `## What was done` section that lands with it, rather than
  afterwards. **Do not
  start the work before the plan is written.** The failure this prevents is a
  CHANGELOG entry announcing "stage two" of a sequence that exists nowhere a
  reader can find it, which is what the tabbed view's first two stages shipped as.
- **Do not run tests for a change that touches no code.** Nothing in `tests/`
  loads a CHANGELOG entry, a comment, a doc or a `docs/` file, so `npm test`
  proves nothing about one — skip it. When code does change, run only the suite
  that names the file you touched (import it directly, per the Tests section
  above) rather than the whole `npm test`, unless the change reaches across
  enough of `front/` that only the full run covers it.

## The Unities

**Adopted 2026-10-19 as an evaluation, and brought up to the 2026-11-11
procedure on 2026-11-14** — the rules are deliberately lenient where this
project's way of working differs from the procedure's defaults.
[tasks/adopt-unities.md](tasks/adopt-unities.md) records what was installed,
what was left out on purpose, and why; its decisions are D10 onwards.

**Read first, in this order**, for anything beyond a one-line fix:
[docs/SPEC.md](docs/SPEC.md) (what Mandy is and is not),
[docs/DECISIONS.md](docs/DECISIONS.md) (what was decided and why),
[docs/PLAN.md](docs/PLAN.md) (every task and where it stands), and
[tasks/README.md](tasks/README.md) (how a task file is written).

The work, its record and its location are the same thing at the same time.
Every change to `front/` or `server/src/` is one commit that also carries its doc
line — the CHANGELOG entry counts, and is still written by hand as above — and a
`## What was done` section appended to its task file in [tasks/](tasks/). A
small fix that never had a task gets one created in the same commit; see
[tasks/README.md](tasks/README.md) for the format. The task's section can be two
sentences and a pointer, since the CHANGELOG entry carries the prose, and it
ends with a `Reviewed by:` line naming the reader below. A task gathers one
section per landing, so having sections does not make it done: what it still
owes is an open acceptance box, and the plan reads a task with a record and no
open box as done. The `Status: done` line the closing section carries is kept,
but no longer decides anything.
[docs/TODO.md](docs/TODO.md) is retired: its items are task files now, and "TODO
3.1" names `tasks/3.1-*.md`.

**Decisions are written in the task file, never in `docs/DECISIONS.md`.** Any
choice with a rejected alternative gets a dated `### YYYY-MM-DD · title` entry
under `## Decisions` in the task file of the work that made it, with
**Decision** / **Rejected** / **Why** and no number. `deno task record` compiles
it into `docs/DECISIONS.md` below D0–D9, which stay as written, and rebuilds
`docs/PLAN.md` from the task files; the commit carries the compiler's output,
staged. A listed decision is not reopened quietly but by a new entry carrying
`Supersedes: D<n>`. A review item (`## Review · <date>` in the task file) is
done when every *Done when* line holds for the running program, not when its
wording is satisfied; whatever a fix needs beyond its item is recorded as a
decision before it is built.

`.claude/hooks/check-unit.mjs` checks all of this in two places. It and the
two compilers are the plugin's files, copied in unchanged and checked against
`.claude/hooks/unities.manifest.json`; what is Mandy's is
`.claude/hooks/unities.json`. A change to a script is made in the plugin.

- **At commit** — a `PreToolUse` hook on `git commit` and `.githooks/pre-commit`
  (`deno task hooks` once per clone) refuse a staged set with source but no doc
  line or no task record, a record with no `Reviewed by:` line, a compiled
  record that is stale or unstaged or whose hand-written head was edited, an
  acceptance box naming an outcome rather than a check, a review item missing
  its parts, a task file touched without a new `## What was done`, an edited
  planted script, and an edit to the retired TODO. A missing test is not
  checked. **Stage in a separate call from the commit**: the hook reads the
  index before the command runs, so `git add … && git commit` is judged on what
  was staged before the `add`. `deno task hooks:test` is its own suite, and runs under Node.
- **At the end of a turn** — the `Stop` hook says what the uncommitted tree is
  still missing and never refuses the turn. A scene ends at its commit, not at
  the end of a turn: a turn that stops mid-change, to ask a design question or
  hand over a browser recipe, leaves the change uncommitted until it is
  finished, and a change that is abandoned is reverted rather than left for
  later. This is the plugin's behaviour since 0.7.0, which Mandy asked for
  ([tasks/unities-plugin-asks.md](tasks/unities-plugin-asks.md)).

Code, test, document and review are one unit, and the review is part of the
commit, not something after it. Before committing, give the staged diff and the
task file to a reader that has not seen the work — a read-only subagent, never
yourself — to carry out [docs/reviewer.md](docs/reviewer.md), the brief every
reader is given in the same words; write what it finds into the task file and
its name on the record's `Reviewed by:` line. The hooks test presence, not
truth: they can check that a reader was named, never that the reading happened.

### Division of labour

Claude writes the code and its record, and runs the automated suites the change
reaches, by the rule in "Making a change" above — the suite that names the
touched file, `npm test` when the change reaches across `front/`, and `npm run
test:browser` under Playwright's Chromium, Firefox and WebKit when only a real
engine can see it. **Erez is who says a change works**
— in a real browser, by hand, for what no engine-driven run can see (a real IME,
a real clipboard, Safari as shipped, a real document in daily use). Claude never
reports a change as working because a suite passed when the suite does not
reach it; it says so and gives the recipe (Tests, above).

## Architecture

Two halves:

- `front/` — the editor. Vanilla JS, no bundler, no modules.
- `server/` — Deno + Hono. Serves `front/` and exposes the local file API.

### Frontend: one shared global scope

Every file in `front/` is a plain `<script>` tag in [index.html](front/index.html),
so all top-level `const`s and functions are globals shared across files. There
are no imports. Consequences that bite:

- **Load order in `index.html` is load-bearing.** `toolbar.js` must come
  **first**: it defines `onToolbarAction`, which every other module calls at
  top level. Toolbar *buttons* no longer need to exist by then — clicks are
  delegated (see below) — but non-toolbar elements are still grabbed at load,
  so `#editor`, `#formatBar` and the file dialog must be in the markup.
  `notify.js` comes next and is depended on the same way: every module below
  reports its failures through `notify` / `ask`, so it must be defined before
  any of their handlers run.
  After that: `markdown-parser.js` defines `configureMarkdownParser`, which
  `app.js` calls at top level on the markdown-it instance it builds — so it must
  be *before* `app.js` in both bundles, and a bundle that gets that backwards
  throws on load and takes the whole editor with it, which is why the `latex`
  suite checks the order in both;
  `markdown-style.js` defines `sniffMarkdownStyle`, `wrapMarkdownLine` and the
  table formatter, which `app.js` and `model.js` call;
  `model.js` calls `wrapMarkdownLine` and `hasMathSpan` rather than carrying a
  second copy of either, so it sits after `markdown-style.js` — at emit time
  rather than at load, so it only has to be *present*, but the dependency is
  real and the model suite loads the two in that order for the same reason;
  `app.js` defines `editor`, `md`, the Turndown service, `documentMarkdown`
  and the two doors a document arrives through, all of which call into
  `model.js` at run time, so it follows it;
  `model-input.js` reads `editor` and `md` at load, so it follows `app.js`;
  `undo.js` binds to `editor` and so must follow `app.js`;
  `legacy-storage.js` converts the old autosave at its own load, with app.js's
  Turndown service, before `tabs.js` and `file-api.js` read storage at theirs,
  so it sits between them;
  `outline.js` defines `outlineIsOpen`, `outlineEntries` and `buildNestedList`,
  which `static-export.js` calls at export time;
  `renderers.js` defines `renderAfterModel`, which the model's render calls, and
  `stampLatexSource`;
  `lazy-load.js` defines the `ensure*` loaders. Later files call these freely.
- **Global-name collisions are real bugs, not hypotheticals.** `file-api.js`
  names its function `saveFileAs` rather than `saveAs` because FileSaver.js
  claims that global. Check for collisions before naming anything at top level.
- `theme-manager.js` and `docx-export.js` are indented as if still inside
  `<script>` blocks — they were extracted from `index.html`. Leave the
  indentation alone unless reformatting the whole file.

### The three registries a new `front/` file must join

Adding a file to `front/` means touching three places, and forgetting one fails
in a way that only shows up later:

1. `<script>` tag in [index.html](front/index.html) — in the right order,
   after `toolbar.js`.
2. `SHELL_ASSETS` in [sw.js](front/sw.js) — or it is missing offline.
3. `ASSETS` in [html-export.js](front/html-export.js) — only if the editable
   export needs it. Adding a script here without adding its menu item to the
   `export` variant in `toolbar.js` ships dead weight; adding the item without
   the script ships a dead control.

Bump `VERSION` in [sw.js](front/sw.js) when the shell changes; `activate` deletes
caches whose names don't match.

**`model.js` joined all three on 2026-09-20**, in stage 2's slice 1: for the
editor to draw from the model the app has to load the model, and an editable
export needs it in `ASSETS` too or it ships a dead editor. Its place in the
load order is load-bearing in one direction: **after `markdown-style.js`**,
whose `wrapMarkdownLine` and `hasMathSpan` it calls rather than carrying a
second copy of either.

[model-input.js](front/model-input.js) joined all three with slice 3, and sits
**after `app.js`**, whose `editor` and `md` it reads at its own load time. It
sits *before* `undo.js` and calls `undo` / `redo` anyway: the call is at event
time, so the function only has to be **present** in the bundle rather than
defined by then — and it is feature-tested besides, because one bundle
(`front/input-check.html`) deliberately lacks it.

Skipping a registry is otherwise a bug, and where it is deliberate the reason is
written down — `tabs.js` is absent from `ASSETS` because an exported document
holds one document and has no file API, and `legacy-storage.js` because an
exported document never reads the autosave.

### The document model

**[docs/architecture/model.md](docs/architecture/model.md) is how the model,
the input layer, the save path and undo work**, decision by decision. Read it
before changing `model.js`, `model-input.js`, `undo.js`, `markdown-style.js`
or `markdown-parser.js`. What every change needs from it:

- **The document is a markdown model, and the DOM is drawn from it.**
  `modelParse` holds it as blocks that tile the file's bytes — every character
  is in exactly one `prefix`, `source` or `separator` — so an untouched block
  is written back as the bytes it was read from (D1).
- **Two doors and one way out.** A document arrives through
  `loadDocumentMarkdown` or `loadBlankDocument` in `app.js` and nothing else
  assigns `editor.innerHTML` (the `undo` suite counts it). It leaves through
  `documentMarkdown()`, which Save, Save As, Download, Copy markdown and the
  autosave all ask.
- **`modelTouch` is the only door to `source = null`**, and it walks up. A
  path that changes a block's content without it leaves the file's old bytes
  on disk under new content, and the screen looks right either way.
- **The input layer cancels every `beforeinput`, handled or not**, and makes
  the edit on the model; the DOM changes only by a render. Nothing edits
  through `execCommand`: it fires no `beforeinput`. The one call left is the
  Edit menu's Copy, and the `notify` suite allows exactly that one.
- **A new block's tokens come from the parser, never hand-built**, and a
  command that creates an image or an equation takes its token from the
  parser. The parser judges a format command's result, and a tree it does not
  read back is fixed at its edges or refused, never written.
- **Every model edit ends by dispatching a synthetic `input`**, because
  `preventDefault()` means the engine will not, and autosave, the dirty flag,
  the outline and the undo stack all hang off it.
- **Nothing re-renders between `compositionstart` and `compositionend`**: the
  IME owns the text node under the caret, and taking it away breaks CJK input.
- **`hasMathSpan` in `markdown-style.js` repeats `mathSpan`'s two rules** for
  telling an equation from a price, so the two change together or the line
  wrapper and the parser disagree about what is an equation.
- **An edited block is composed from what it recorded** — its marker, quote
  chain, heading shape, delimiters — and new content follows the document's
  own conventions (`sniffMarkdownStyle`). Whitespace nobody can see is exempt
  (D3).
- **Turndown converts only what arrives as HTML**: a paste, a drop and the
  table of contents. `legacy-storage.js` holds the old core's save path for the
  one-time conversion of an old HTML autosave, and is deleted when stage 5
  closes.
- **An undo state is a fork of the model** (`modelForkDocument`) that shares
  its contents, so anything that writes to a block's contents goes through
  `modelUnshare` first.

### Links and heading anchors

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
memory there. [tabs.js](front/tabs.js)
scopes them to the active tab when it is loaded; without it — an exported
document, and the test suites that boot the same modules without it — the flat
names are what everything resolves to. One indirection in one place, so the
single-document path stays the fallback rather than becoming a second
implementation.

`tabs.js` owns which documents are open, which one is showing, where each is
persisted, and the bar that draws them; none of the state itself lives there. It joins two of the three
registries below — `index.html` and `SHELL_ASSETS` — and deliberately not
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

### The document versus the file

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

### The unsaved-work guard

`confirmDiscard` in [file-api.js](front/file-api.js) is the single gate in front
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

### Lazy loading

MathJax, html2pdf, docx and FileSaver load on first actual
use via the memoised loaders in [lazy-load.js](front/lazy-load.js). Only
markdown-it and Turndown load eagerly. Never add a top-level `<script>` for a
heavy library — add an `ensure*` loader.

`ensureMathSvg` is the odd one: MathJax's SVG output (`tex-svg.js`, same
package) in a hidden `<iframe>` of its own, for the pictures of equations the
PDF and Word exports carry (`exportEquationImages` in `renderers.js`). It cannot
share the page's MathJax — loaded beside `tex-mml-chtml`, the two outputs' font
data clash and it throws.

### The two HTML exports

There are two, and they are different deliverables:

- **HTML** ([static-export.js](front/static-export.js)) — the document alone as
  a standalone page, the same kind of artifact as PDF or DOCX. Inlines
  `app.css`, copies MathJax's runtime-generated `<style id="MJX…">` so maths
  lays out without MathJax present, strips `contenteditable`, and ships no
  editor JS at all. It is also the one place a
  table of contents is written into the document rather than drawn beside it:
  this file never goes back through Turndown, so nothing added here can reach
  anyone's `.md`. See the outline section below.
- **Editable** ([html-export.js](front/html-export.js)) — bundles the editor
  *with* the document so recipients can edit in-browser and send it back.
  **The document travels as markdown** (stage 4's slice 2): escaped in
  `<script type="text/markdown" id="app-document">`, with an empty editor, and
  the boot loads it through `loadDocumentMarkdown`. A file exported before then
  carries HTML in its editor instead and runs the bundle it was exported with;
  should this code ever meet one, the HTML goes into the model through the paste
  converter.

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
the shared global scope — see the load-order section above.

### The menu bar

There is no toolbar markup in `index.html` or `html-export.js` — both ship an
empty `<div class="toolbar">` and [toolbar.js](front/toolbar.js) fills it from
`TOOLBAR_MENUS`. **Add or change an item there and nowhere else.**

It was a row of sixteen buttons until it stopped fitting: four groups plus the
theme toggle, wrapping onto a second line below about 900px, with split buttons
bolted on where two actions had to share one slot. Six words — File, Edit,
Insert, Format, View, Export — hold 40 items and fit one line at 375px.

**Edit is the selection's menu, and that is what decides where the two markdown
clipboard actions live.** Once Edit gained an ordinary Cut / Copy / Paste /
Paste without formatting, *Copy markdown* and *Paste markdown* sitting beside
them made two pairs of near-identical names meaning entirely different things —
one pair acting on the selection, the other on the whole document. So *Copy
markdown* moved to **Export**, where copying the document as markdown is an
export to the clipboard rather than to a file, and *Paste markdown* moved to
**Insert**, which is what it does: it inserts at the caret, and has done since
it stopped replacing the document. Nothing was renamed — the menu each one sits
in is what tells them apart.

Cut and Copy go through the model's own clipboard handler: Copy runs
`execCommand("copy")`, which raises the same `copy` event Ctrl/Cmd+C does and
which the model answers, and Cut is that copy and then the model's own
deletion. `mousedown` is prevented over the bar, so the selection survives the
click. **Paste is the exception, and it is a browser restriction rather than a
choice:** `execCommand("paste")` is refused in web content, so the two Paste
items read `navigator.clipboard` themselves and hand what they read to
`modelPasteInto` / `modelPastePlain`, the same pipeline the editor's own
`paste` event reaches. Reading the clipboard is a permission the app may not
have, so both report failure by pointing at the keyboard, which never needed
it.

**The menus never give way to the path.** `.toolbar-left` does not shrink and
`.toolbar-right` may shrink below its content, which between them decide who
loses width when the open file's directory is long. Before 2026-09-21 both
groups shrank and a 60-character path clipped the menubar until *Insert* read
*Inser* — measured at 1024px. The menus are controls and the directory is
information, and `.toolbar-path` already knows how to ellipsise; it could not,
because its parent was not allowed to. Six words plus the theme toggle fit
375px, which is what makes the left group's refusal safe.

**`.toolbar` is one row now, in both the app and an exported document** — it
was two rows in the app until the chrome redesign (`docs/redesign/`, closed
out in CHANGELOG.md) moved the tab strip out to a sibling appended right
after `.toolbar`, on the page rather than inside the teal row. It is sticky
in its own right, pinned just below `.toolbar`: it briefly scrolled away
with the document instead, which read as the strip vanishing on any
downward scroll rather than as the feature the design doc called it.
`.toolbar` itself holds two
groups kept apart by its own `space-between`: `.toolbar-left` (the app mark
and the menus) always, and `.toolbar-right` (the open file's directory, then
the theme toggle) in the app only — an exported document has no file on disk
and no theme toggle, so it gets no right group at all rather than an empty
one. `toolbar.js` ships `#tabBar` empty and `tabs.js` fills it — the same
arrangement `.toolbar` itself has, and for the same reason.

There is no GitHub link. It pointed away from the app from a bar that should be
about the document, and it was the tallest thing in that bar.

**There is no app title.** It was an `<h1>` reading "Mandy Markdown Editor", it
cost a third of the bar's width to repeat what the tab already says, and it was
the page's only `<h1>` — which belongs to the document, not to the chrome.

Clicks are **delegated**: one listener on `.toolbar` dispatches by
`data-action`. Modules call `onToolbarAction("export-pdf", handler)` rather than
reaching for an element, so an item a variant does not render is an unused
registration instead of a listener bound to `null`. The handler receives the
item, and several handlers may share an action and run in registration order,
**each awaited before the next starts** — that is how `file-api.js` hooks
`"new"` on top of `app.js`'s own reset, and the await is what keeps that
working now that `app.js`'s handler stops on an `ask()` dialog. Drop it and
`file-api.js` runs while the question is still on screen, sees a document that
is not blank yet, and leaves the file association behind — pointing Ctrl+S at a
filename with nothing under it. Use `toolbarButton(action)` to find an item on
demand and `runToolbarAction(action)` to drive one from a keyboard shortcut.

Six things that are decisions rather than details:

- **The trigger carries `data-menu`, not `data-action`.** It is not an action:
  it belongs to the mechanism in `toolbar.js` rather than to any module. Give it
  an action and "every rendered action has a handler in this variant's bundle"
  stops being true — the trigger's handler lives in `toolbar.js`, which that
  check deliberately excludes. Same rule the old split caret followed.
- **`mousedown` is prevented over the bar.** Formatting acts on the editor's
  live selection, and a click that moved focus would take the selection with it,
  so every Format item would return having done nothing. The format bar's own
  buttons have always done this; the menu bar had to learn it. The click still
  fires — only the focus change is suppressed.
- **A `separator: true` entry is filtered by variant like any other**, and
  `visibleItems` collapses the leading, trailing and doubled rules left behind.
  Today's spec happens to filter cleanly in both variants, so nothing rendered
  exercises it — the toolbar suite drives the function directly instead, because
  the next app-only item added at the top of a menu strands a rule in the export
  variant and nobody would see it until they opened that file.
- **In-button feedback does not survive a menu.** "Saved!", "Reloaded!",
  "Copied!" and the two export spinners all used to live on the button that was
  clicked, and a menu closes on the click — so they are `notify` toasts now, and
  `flashButton` is gone. Anything new that wants to report on a click has the
  same problem and the same answer.
- **`--toolbar-height` is a plain fixed value, not a formula**, since the
  chrome redesign (`docs/redesign/`, closed out in CHANGELOG.md) moved the
  tab strip out of `.toolbar` to a sibling appended right after it — the row
  is the mark and the menus, and in the app the open file's directory and
  the theme toggle, none of which can make it taller than the `40px` both
  variants now share. It used to be a sum of two rows' worth of padding and
  font-size custom properties, and before that a per-variant
  `:root[data-variant="export"]` override shortened it for the export's
  one-row bar — neither is left to repoint now that both variants only ever
  had one row to begin with. The toolbar still ships empty and the two
  render-blocking CDN scripts still sit above `toolbar.js`, so the
  reservation is still what stops everything below jumping once the script
  runs; it is a literal now rather than a chain of variables, which is
  safer, not more fragile — there is nothing left for it to go stale
  against. The tab strip, being a sibling rather than part of `.toolbar`,
  reserves its own height separately through `--tab-bar-height`
  (`.tab-bar`'s `min-height`) — and is sticky in its own right rather than
  scrolling away, so `.outline`'s sticky offset reads both variables
  together (`calc(var(--toolbar-height) + var(--tab-bar-height))`). That
  brought the per-variant override back, just for a different value: an
  exported document has no tab bar at all, so `[data-variant="export"]`
  redefines `--tab-bar-height` to `0px` rather than the app's `36px`.
- **The theme toggle carries a `title`, and `theme-manager.js` moves it.** It
  is a two-segment sun/moon switch with no label of its own — CSS alone
  decides which segment is lit, off the same `data-theme` attribute
  `theme-manager.js` always wrote — and it is the only control left in the bar
  that is not a word. The title and the `aria-label` say the same sentence and
  are updated together in `updateToggleButton`; stamp one and not the other
  and the tooltip ends up claiming the opposite of what the switch will do.
- **`tocBtn` is the only stateful item.** `outline.js` writes `aria-pressed` on
  it by action, exactly as it did to the old toggle button, and `app.css` draws
  the checkmark from that attribute. Every item reserves the checkmark's gutter
  so the labels line up in a column.

Each item declares `variants`. There are three splits. The file group: the app
talks to the file server (`open-file` / `open-file-tab` / `save-file` /
`reload-file` / `save-as-file`), while an exported document has none and falls
back to `upload-md` / `download-md`. The theme toggle, since exported documents
follow the reader's OS preference rather than inheriting the author's stored
one. And PDF / DOCX, which are app-only because the formats are terminal — see
the two exports section above.

The variant is read from `#editor[data-exported]`, which only exported documents
carry. `app.js` strips that attribute on `window load`, long after `toolbar.js`
has run.

The rule to preserve: **an item must only exist in a variant whose bundle
includes the script that binds it**, or it renders as a dead control. The
editable export's `ASSETS` decide that, and `toolbar.js` must stay first in that
list for the same reason it is first in `index.html`.

Keyboard: arrows move along the bar and within a panel, both wrapping; Escape
closes and hands focus back to the trigger, and is a no-op when no menu is open
so a `notify.js` dialog still gets it. Hovering switches menus only while one is
already open — hovering a closed bar must not spring menus at you.

### The format bar

`applyFormat` in [format-bar.js](front/format-bar.js) is the one entry point —
the bar's own buttons and the Format menu both go through it for the ten the
bar can show; the menu is a second way to reach those, not a second
implementation of them, and reaches more (Heading 4–6, Blockquote) that only it
has room for — see the menu-bar section below. **It is a router**: each format
is a model command in `model-input.js` — the marks through `modelInputFormat`,
Paragraph and the headings through `modelInputBlockFormat`, the lists through
`modelInputList`, Blockquote through `modelInputQuote` and Code through
`modelInputCode` — feature-tested, so a bundle without the input layer does
nothing rather than editing the DOM behind a model that is not there. What a
format *does* is [docs/architecture/model.md](docs/architecture/model.md)'s; everything interesting about *when the
bar is there at all* is the caret bar below.

**Ctrl/Cmd+B and Ctrl/Cmd+I are bound** (TODO 1.7, slice 7's step 8), with
`preventDefault`, because the engines disagreed about the key entirely:
measured 2026-09-10, Blink bolded, **Gecko on macOS opened its bookmarks
sidebar** and the page never saw the key, and WebKit did nothing. Taking the
key is what makes the shortcut work in all three, and `front/input-check.html`
carries the hand check that Firefox's sidebar stays shut.

**Every letter binding in `front/` matches a lowercased `key`, and that is a
rule rather than a style.** Caps Lock moves `event.key` and leaves `shiftKey`
alone, so a bare `=== "s"` stops matching the moment it is on and the keystroke
goes to the browser — which for Ctrl+S means Save Page As over a document Mandy
never wrote, with nothing on screen to say so. `undo.js` has lowercased since it
was written; `app.js` and `file-api.js` did not until 2026-09-22. It is `key`
rather than `code` on purpose: matching the physical key would also fix a
non-Latin layout, and would also give a Dvorak user Save on the key that types
`o`, which is a measurement nobody has made.

The Format menu also carries **Indent**/**Outdent list item** (TODO 1.1.3),
which do not go through `applyFormat`: they call `modelIndentAtCaret`, the same
model rule Tab and Shift+Tab reach.

**A heading targeting a list item is refused, not attempted.** `applyFormat`
checks for it before the model is asked (TODO 1.1.5's settled answer): a
heading nested in a bullet is expressible in both HTML and markdown, but not
something the editor should offer a way to make by accident.

**The bar appears at a bare caret too, and it is a different bar there.**
`showFormatBar` used to bail on `selection.isCollapsed`, so "make this line an
H3" with nothing selected had no route but the Format menu — a discoverability
gap rather than a functional one, since `applyFormat` never required a
selection. Three decisions settle what it does instead:

- **It appears only at the start of a row.** `atBlockStart` asks whether any of
  the block's text precedes the caret. Whitespace does not count, because
  nothing on screen tells it apart from nothing at all; and the question is
  about text rather than nodes, so a caret inside a `<strong>` that opens the
  line is still at the start. A caret dropped mid-line raises nothing — a bar
  that trailed the caret around the document would have no way to be dismissed,
  and it would be offering the same block formats the Format menu already
  reaches from exactly there.
- **It offers block formats only** — `CARET_FORMATS`: p, h1, h2, h3, ul, ol and
  code. Bold, italic, strikethrough and an inline code span have nothing to act
  on but selected text; at a caret they could only toggle *typing state*, which
  is a different affordance wearing the same button. `p` is in the list because
  it is the only way back out of a heading, and a bar that could make one but
  not unmake it would send the user to the menu for the return trip — which is
  the gap this variant exists to close.
- **So `code` means the block at a caret**: `modelInputCode` reads a bare caret
  outside a code span as the whole block. One button still, with the selection
  deciding which of markdown's two code constructs it means.

Three mechanics behind it, each wrong in a way that shows:

- **Buttons are hidden rather than removed**, and `collapseSeparators` takes
  the rules that no longer divide anything with them — the same problem
  `visibleItems` solves for the menu bar and the same answer. Dropping the
  inline group strands *both* of the bar's separators, which then render as a
  double gap instead of as a divider. Hidden rather than removed because the
  bar's markup is hand-written in `index.html` and again in `html-export.js`,
  so rebuilding it here would make this a third copy to keep in step. The
  `.format-bar [hidden]` rule is spelled out in `app.css` because
  `.format-btn`'s own `display: flex` beats the browser's
  `[hidden] { display: none }` — the property alone sets an attribute and
  changes nothing on screen.
- **The mode is set inside the measure-after-showing window.** Hiding three
  buttons changes the width every positioning line below reads, so `setBarMode`
  runs between `classList.add("visible")` and `offsetWidth` — for the same
  reason the class is added before the measurement at all.
- **An empty row has no geometry.** A collapsed range is zero-width by
  definition, and in the `<p><br></p>` a browser leaves after Enter it measures
  0×0 at the document origin — measured in Chrome, not assumed. `barRect` falls
  back to the block's own rect there, which is exact rather than approximate:
  the caret is at its start, so the block's left edge is the caret's. The caret
  bar is left-aligned to the row for the related reason — centring on a
  zero-width rect would clamp it to the window edge and leave it in the same
  place whichever row the caret was in.

`updateActiveButtons` needed the same split. A collapsed range touches no text
node — `intersectsNode` asks a boundary question there and the engines do not
agree on it — so `caretNodes` hands it the node the caret is in, or the block
itself when the row is empty and there is no text node to be in. That is the
whole answer rather than an approximation, since every format the caret bar
offers is an ancestor test.

**The caret bar stays up after a format; the selection bar still does not.** Its
formats compose — h2, then a bullet — and the caret has not moved, so the
condition that raised it still holds. It is re-shown rather than merely left
alone, because the row it points at has just changed height and its active
states have changed with it. If the command left the caret somewhere that is no
longer a row start, `showFormatBar` hides the bar itself, so there is one rule
about when it is up rather than two.

**A scroll takes the bar away, and the clearance it measures is the whole
chrome.** The bar is `position: absolute` with a `top` in document coordinates,
so a scroll carried it along with the text it points at — off the top of the
window, over the sticky toolbar and tab strip on the way, since it wins on
`z-index`. A `scroll` listener on `window` hides it, and the next
`selectionchange` puts it back where the selection now is: one rule about when
the bar is up, the same one the caret variant follows. Registered on `window`
without capture so the outline's and the tab strip's own overflow scrolling is
not read as the page's. The band it refuses to enter is `chromeClearance`,
which measures `.toolbar` **and** `.tab-bar` — it measured the toolbar alone
until 2026-09-22, which was right while the tab bar was a row inside it and
wrong the moment the redesign made it a sticky sibling, leaving the band 36px
short and the bar sitting on the tabs with no scrolling involved. An exported
document has no tab bar, so the `querySelector` misses and it contributes
nothing. **`scrollToAnchor` in `app.js` calls it too**, having had the same
one-element copy and parked Ctrl/Cmd+clicked headings under the tab strip for
the same reason. That is a cross-file call in the direction the load order does
not allow at load time, and it is fine because a click is long past load, so
the function only has to be *present* in the bundle.

**Code is the only format with both a block and an inline spelling**, and
markdown draws that line as sharply as HTML does: ` ``` ` fences a block, single
backticks span text inside a line. The choice is made from the selection rather
than from a second button, in `modelInputCode`: a range inside one block makes
a code span, and one inside a code span turns it back into text; a whole block,
several whole blocks side by side, or a bare caret make one fenced code block,
and a caret in a code block turns it back. Selecting two words used to fence the
whole paragraph, under the old core, before that split existed.

**The block formats act on the whole block from a partial selection, by
design.** There is no such thing as half a heading. Disabling them unless the
selection covered a whole line would read as a broken button, and every editor
people arrive from behaves this way. Code is the only one that reads the
extent, because it is the only one with somewhere else to go.

**`updateActiveButtons` reads the whole selection, not just where it started.**
It used to walk up from `selection.anchorNode` alone, so a selection spanning
both bold and plain text lit the Bold button up or left it dark purely on which
end of the drag the browser calls the anchor — never mind that neither answer
described the selection. It now collects every non-blank text node the range
touches (`textNodesInRange`) and asks the `FORMAT_PREDICATES` entry for each
button
whether *all*, *some*, or *none* of them carry that format — a text node's own
formatting cannot be partial, so per-node is the right granularity to fake a
selection at without a real editing engine, which is also why the test suite
drives it that way. All lights the button `.active`, same as before; none
leaves it dark; some is new, and lights it `.mixed` — outlined rather than
filled, so it cannot be mistaken for `.active` at a glance.

### The outline

The sidebar is chrome and lives **outside `#editor`**, and that is the whole
design. Everything inside the editor is the document — the model writes it on
every save — so a self-updating table of contents in there would rewrite a
block of the user's file every time any heading changed. A live TOC inside the
document would be a feature whose only output is the diff noise D1 exists to
eliminate. It would
also sit inside a `contenteditable`, where regeneration fights the caret.

**Insert TOC** is the honest version of the same idea, and it is a different
feature: it writes a nested markdown list once, and that list is then ordinary
content the author owns. It builds the list as HTML and converts it through
Turndown (`htmlFragmentToMarkdown`) into the model, after the caret's block. It
does not recognise a list it inserted before — nothing in markdown could mark
one — so a second invocation inserts a second list rather than guessing. Taking one back
is Ctrl+Z, which works: see the Undo section of [docs/architecture/model.md](docs/architecture/model.md).

**Depth comes from nesting, not from the heading level.** People use headings as
a type scale, so a document may put three H6s under an H1 and follow them with
an H2; indenting by the number in the tag draws that as a five-deep staircase
with four empty rungs. `outlineDepths` runs a monotonic stack of the open
levels instead: a heading closes every heading open at its own level or deeper
and nests inside what is left. The stack is strictly increasing, so depth is
bounded by the number of *distinct* levels in play rather than by 6 — that
document maxes out at 2 — and nothing is invented, so one that opens on an H3
starts at 0. Equal levels are siblings; treating a repeat as a child would nest
a flat run of H2s forever. The outline reports structure and cannot divine
intent.

The two visual channels are deliberately independent: **indent is the relative
depth, type scale is the absolute level**. A stray H6 one rung under an H1
renders small beside a large one, so an inconsistent document reads as texture
rather than earning a warning nobody asked for.

`copyInline` decides what survives from a heading into an entry, by
**allowlist** — `em`/`strong`/`code`/`del`/`sub`/`sup` pass through, everything
else flattens to its text. The exclusions are the reason it exists: an `<a>`
inside a heading would nest anchors, which is invalid, and the browser unnests
them until the entry stops being a link at all. Maths in a heading flattens to
MathJax's rendered glyphs, which reads correctly and whose slug will not
resolve — a known limit, left alone.

Three more things worth knowing:

- **The nav element is built in JS, not written into markup.**
  `html-export.js` hand-writes the whole `.container` block too, so markup added
  to `index.html` would be a fourth registry that drifts silently. Same
  reasoning as the toolbar.
- **The open/closed state is stamped before the stylesheet loads**, in the same
  inline `<script>` in `index.html` that sets the theme, and the grid column is
  sized from `--outline-width` rather than from the nav's content. Both exist so
  the editor does not render full-width and then shift once `outline.js` runs —
  the same problem `.toolbar`'s `min-height` solves.
- **Rebuilds hang off a `MutationObserver` on `#editor`**, not an `input`
  listener, because the document also changes from Open, Reload, New, paste
  and the welcome fetch. It is debounced by a second for typing and **not for
  a document swap**, and that second is not a preference: a sidebar lagging the
  document reads as the app being unable to parse what is in front of it.
  **The property is immediacy, and the model says so**: `modelRender` calls
  `renderOutline` itself when a whole document is drawn, so every mutation
  record the observer sees is someone editing and waits its second. Reading a
  swap off the record shape, as the old core did, cannot work here — a
  top-level Enter produces the identical record. The click
  handler captures the heading *element* rather than looking it up by slug,
  since a slug goes stale the moment its heading is edited and the rebuild can
  be a second behind.

The static export's TOC is gated on `outlineIsOpen()`. That is a placeholder for
a Settings pane, not a design — the sidebar is chrome for the author and the
export's TOC is content for the reader, and they should not be one switch. The
pane that would hold the real control is in
[docs/ROADMAP.md](docs/ROADMAP.md).

### Notifications

[notify.js](front/notify.js) is the only way `front/` talks to the user outside
the document. There is no `alert()` and no `confirm()` left, and the `notify`
test suite scans the sources to keep it that way.

- `notify(message, { severity, actions, timeout })` — a toast in the bottom
  right. Non-blocking, returns a function that dismisses it.
- `ask(message, { title, severity, actions, dismiss })` — a modal, resolving to
  the chosen action's `value` or to `dismiss` (default `null`).
- `askForInput(message, { title, placeholder, value, confirmLabel, dismiss })` —
  a modal with one text field, resolving to the trimmed string on confirm (which
  may be `""`) or to `dismiss` (default `null`) when backed out. Given
  `fields` — a list of `{ name, label, placeholder, value, prose }` — it asks
  for several and resolves to an object keyed by name, which Insert → Image…
  uses for its address, description and title. A deliberate
  second copy of the modal scaffold rather than an option on `ask()`: the return
  contracts differ, and this file is already where the dialogs are built. Insert
  → Link… and Insert → Image… are its callers.

Why it exists at all is worth keeping: `alert()` blocks the page, ignores the
theme, and can say nothing but OK. The one that forced the issue is that Chrome
and Firefox both let a user tick "prevent this page from creating additional
dialogs", after which every `alert()` in the app silently does nothing — so a
save failure could reach nobody.

Four things about it that are decisions rather than details:

- **Errors do not auto-dismiss; everything else does.** A toast that vanishes is
  right for "Saved!" and wrong for "Failed to save file". Having just argued
  that a suppressible dialog is unacceptable, a four-second one the user was
  looking away from would be the same bug wearing a nicer hat. Hovering also
  holds a toast open, since a message worth reading can outlast its own timer.
- **`ask()` takes an arbitrary action list, not a yes/no.** That is the whole
  reason it is not a `confirm()` wrapper, and the unsaved-work guards are what
  it was built for: Save / Discard / Cancel, and Cancel / Overwrite / Save as….
  Actions render in array order; the one marked `default: true` takes focus, so
  the destructive dialogs mark Cancel and Enter does the safe thing.
- **Dismissing is not agreeing.** Escape, the backdrop and the close button all
  resolve to `dismiss`, which defaults to `null` so a two-way caller testing the
  result for truthiness reads it as no. Get this backwards and Escape overwrites
  the user's file.
- **It returns a Promise, which made toolbar dispatch asynchronous.** See the
  toolbar section: handlers sharing an action are now awaited in turn, because
  `app.js`'s New stops mid-handler and `file-api.js`'s hook must not run until
  it resumes.

The DOM is built in JS, like the toolbar and the outline nav, because
`html-export.js` hand-writes its own copy of the page shell — markup in
`index.html` would be a second copy to keep in step. Escape is bound to the
backdrop rather than the document, so with two dialogs open only the one holding
focus answers it, and there is no stack to maintain.

`notify.js` is in `ASSETS`: exported documents raise most of the same failures
the app does, since every export path can fail in one.

### Server

[server/src/server.ts](server/src/server.ts) is the whole thing. Routes:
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

### Degrading without the server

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
