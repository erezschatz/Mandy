# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## The editing core

The document is a markdown model ([front/model.js](front/model.js)), the DOM
is drawn from it, and the input layer ([front/model-input.js](front/model-input.js))
cancels every `beforeinput` and makes the edit itself. That is TODO 3.1, the
editing-core rewrite, which replaced the old `execCommand` core on `main` on
2026-11-19 (D8); stage 5, the fallout, happens on `main`.
[docs/REWRITE.md](docs/REWRITE.md) is the design, the plan, the history and —
in "Where each stage stands" — the running status, updated as part of each
landing. Read it before starting anything on the core. D6 is why this is 1.0
work.

**D7 governs how `main`'s code is treated**: a change that fixes something or
makes a workaround unnecessary is the work; carrying the old core's compromises
into the new one is not.

[front/legacy-storage.js](front/legacy-storage.js) converts a browser's old
HTML autosave to markdown once, and holds the old core's save path for that
alone; it is deleted when stage 5 closes. [spike/block-model.html](spike/block-model.html)
is stage 0's gate, kept as its record, and not the first draft of anything in
`front/`.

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
- **Try a check in Playwright before asking a person for it.** Its keys and
  mouse are trusted, its clipboard is the engine's own, and it drags a
  selection, downloads a file and opens one from disk. A hand check says what
  was tried and what it could not see.
- **When a change's real verification is something no suite reaches** — an
  operating system's input method, Safari as shipped, how a file looks in the
  application it is for, a clipboard shared with an application outside the
  browser — say so and give the recipe: what to open, what to do, what to look
  at afterwards. A document in daily use is Erez's to name and a spec's to run,
  on a scratch copy; a fixture does not stand in for it.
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
its name on the record's `Reviewed by:` line. Where the commit changes source,
also give the staged diff and the task's `## Context`, and nothing else of the
task file, to a design reader where your agent has one; each of its findings
that is this change's is answered before the commit: by the change, by a
decision that says why it is left, or by a decision the task file already
holds. A fix is a change and is read like one: after answering what a reader
found, give the staged diff to a new reader, and tick a review box only when a
reader that read the fix found it to hold, never on your own reading. Do not
commit, or offer to, before a reading of the scene as it stands comes back
clean, and never with a review box open or ticked unread, unless Erez orders it
after you said what no reader has seen. If the third reading of fixes, the
scene's fourth, is still not clean, stop fixing: tell Erez what each round
found and whether you take what is left for a fault, a case that will not
happen or a matter of wording, and let Erez rule (`docs/UNITIES.md`, Appendix
G, *A fix is read too*). Where a round of fixes changed source, give the design
reader the staged diff and the `## Context` again and wait for it as for the
other reader; what it reports that a decision in the task file answers, or that
was already there, does not keep a reading from being clean. The hooks test presence, not
truth: they can check that a reader was named, never that the reading happened.

**A reader stops**, decided 2026-12-09 in
[tasks/fault-hunt-stop-rule.md](tasks/fault-hunt-stop-rule.md), and its count
of readings raised on 2026-12-19 in
[tasks/adopt-unities.md](tasks/adopt-unities.md):

- **A change is read at most four times**: once as written, and once after
  each of up to three rounds of answers, the paragraph above. When the third
  reading of fixes is still not clean, Erez rules on what is left, and no
  fifth reading is started.
- **A fault the code before the change already had is not the change's.** It
  gets one line in [docs/older-faults.md](docs/older-faults.md), and no task
  file, no fix and no further reader.
- **A reader probes the shapes the change touches** and runs no fuzz or sweep
  of its own. The standing fuzz, `tests/write-fuzz.test.mjs`, is the wide
  search.
- **A run of faults of one kind is reported before the next is fixed.** At
  the third of a family, or as soon as one is rarer than the last, Claude
  stops and tells Erez what happened, the common cause, whether a real
  document reaches them, what each fix costs and where it proposes to stop,
  rather than opening the next task.

### Division of labour

Claude writes the code and its record, and runs the automated suites the change
reaches, by the rule in "Making a change" above — the suite that names the
touched file, `npm test` when the change reaches across `front/`, and `npm run
test:browser` under Playwright's Chromium, Firefox and WebKit when only a real
engine can see it. **Erez is who says a change works**
— in a real browser, by hand, for what no engine-driven run can see (the list
under Tests, above). A box that asks for a hand run a spec can make is ticked on
the spec, by name (tasks/6.10-hand-checks-under-machine.md). Claude never
reports a change as working because a suite passed when the suite does not
reach it; it says so and gives the recipe (Tests, above). In a task file, a
box, a comment or a commit message, refer to a person by the role they hold in
the case (the developer, the reviewer, a user), as this repository calls that
role: the one who says a change works is Erez, by name. If you cannot tell
which role someone holds here, ask.

## Architecture

Two halves:

- `front/` — the editor. Vanilla JS, no bundler, no modules.
- `server/` — Deno + Hono. Serves `front/` and exposes the local file API.

### Frontend: one shared global scope

Every file in `front/` is a plain `<script>` tag in [index.html](front/index.html),
so all top-level `const`s and functions are globals shared across files. There
are no imports. Consequences that bite:

- **Load order is load-bearing**, in `index.html` and in `html-export.js`'s
  `ASSETS` alike. What depends on what:
  - **`toolbar.js` first**: it defines `onToolbarAction`, which every module
    calls at top level. Non-toolbar elements are grabbed at load, so
    `#editor`, `#formatBar` and the file dialog must be in the markup.
  - **`notify.js` next**: every module reports its failures through `notify` /
    `ask`.
  - **`markdown-parser.js` before `app.js`**, which calls
    `configureMarkdownParser` at top level; a bundle that gets it backwards
    throws on load and takes the editor with it (the `latex` suite checks both
    bundles).
  - **`markdown-style.js` before `model.js`**, which calls `wrapMarkdownLine`
    and `hasMathSpan` at emit time; the `model` suite loads them in that order
    too. **`model.js` before `app.js`**, whose doors and `documentMarkdown`
    call into it.
  - **`app.js` before `model-input.js`**, which reads `editor` and `md` at
    load, **and before `undo.js`**, which binds to `editor`. `model-input.js`
    calls `undo` / `redo` only at event time, feature-tested, so it may sit
    before `undo.js`.
  - **`legacy-storage.js` after `app.js`**, whose Turndown service it uses at
    load, **and before `tabs.js` and `file-api.js`**, which read storage at
    theirs. **`tabs.js` before `file-api.js`**, which reads the open file's
    path at load and must be handed the active tab's key by then.
  - **`static-export.js` after `app.js` and `outline.js`**, whose
    `headingAnchors`, `outlineIsOpen`, `outlineEntries` and `buildNestedList`
    it calls. `renderers.js` defines `renderAfterModel`, which the model's
    render calls, and `lazy-load.js` the `ensure*` loaders; later files call
    these freely.
- **Global-name collisions are real bugs, not hypotheticals.** `file-api.js`
  names its function `saveFileAs` rather than `saveAs` because FileSaver.js
  claims that global, and every model function is prefixed `model`. Check for
  collisions before naming anything at top level, including a `const` in an
  export module (`CLOSE` against `DOC_CLOSE`).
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

Skipping a registry is otherwise a bug, and where it is deliberate the reason is
written down — `tabs.js` is absent from `ASSETS` because an exported document
holds one document and has no file API, `legacy-storage.js` because an
exported document never reads the autosave, and `file-api.js`,
`theme-manager.js`, `pdf-export.js` and `docx-export.js` for the reasons in
[docs/architecture/documents.md](docs/architecture/documents.md)'s exports
section.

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

### Documents, tabs, files and exports

**[docs/architecture/documents.md](docs/architecture/documents.md) is how
links, the autosave, tabs, the file on disk, the unsaved-work guard, lazy
loading, the exports and the server work.** Read it before changing any of
them. What every change needs from it:

- **Every storage key naming part of the open document goes through
  `documentKey(name)` in `app.js`, never a literal**, and every reader goes
  through `storedDocument()`. `tabs.js` scopes the keys to the active tab.
- **`switchToTab`'s order is load-bearing**: flush the autosave while the keys
  still name the outgoing tab, park, flip, put the incoming document on screen,
  then adopt — content before history, history before file state.
- **Two traps that write into the user's file**: `anchorSlug` is not
  `slugifyTitle`, and the Ctrl+click hint is a CSS variable, never a `title`
  attribute.
- **`confirmDiscard` in `file-api.js` is the single gate** in front of every
  action that throws the open document away, and dismissing it cancels.
  **`saveCurrentOrPrompt` and `saveFileAs` return whether they saved**, and
  the guard depends on it: a save backed out of or failed must stop the
  discard too.
- **`closeTab` neither parks nor flushes**: a flush would write the closed
  document straight back under the key the close has just removed.
- **`confirmOverwrite` re-stats before a save over the open file**, and the
  `dirty` and `mtime` keys are restored only together with the content.
- **Moving a document onto tab storage copies, reads each value back, and only
  then deletes the originals**; anything else can destroy the user's work.
- **`beforeunload` also asks `tabsBackgroundDirty()`**: a window shut over an
  unsaved background tab is the same loss.
- **Heavy libraries load through an `ensure*` loader in `lazy-load.js`**, never
  a top-level `<script>`.
- **A new document export starts from `modelExportClone`**, or the renderer's
  view markup reaches the file. Exported documents re-export from their own
  `<style id="app-style">` and `<script id="app-script">`; rename either and
  re-export silently degrades.
- **The server binds `127.0.0.1` only**, since the file API reads and writes
  anywhere the user can; the static handler stays inside `FRONT_DIR`, and the
  file API is gated on extension and writes only into a directory that exists.

### The menu bar, the format bar, the outline and notifications

**[docs/architecture/interface.md](docs/architecture/interface.md) is how the
chrome around the document works.** Read it before changing `toolbar.js`,
`format-bar.js`, `outline.js`, `notify.js`, a binding or a menu item. What
every change needs from it:

- **A menu item is added or changed in `TOOLBAR_MENUS` in `toolbar.js` and
  nowhere else**; both bundles ship an empty `.toolbar`. The format bar's
  buttons are the exception, hand-written in `index.html` and again in
  `html-export.js`, so a change to them is made in both. Any other chrome —
  the outline's nav, dialogs, toasts — is built in JS, never written into
  `index.html`, which would be a copy the export does not have. Clicks are delegated:
  a module registers with `onToolbarAction(action, handler)`, and handlers
  sharing an action run in order, each awaited before the next starts.
- **An item exists only in a variant whose bundle ships the script that binds
  it**, or it renders as a dead control; the `toolbar` suite checks it.
- **`mousedown` is prevented over the bar and the format bar**, or a click
  takes the editor's selection with it and every format does nothing.
- **Every format that is not plain text gets a Format-menu check**, so the
  menu says what the caret is in; a new control gets its check with it.
- **Every letter binding matches a lowercased `key`**, or Caps Lock hands the
  keystroke to the browser — Ctrl+S becomes Save Page As.
- **`applyFormat` in `format-bar.js` is a router to model commands**, and the
  bar's and the menu's formats both go through it.
- **The theme toggle's `title` and `aria-label` are updated together** in
  `updateToggleButton`, or the tooltip claims the opposite of what it does.
- **The outline sidebar lives outside `#editor`**, because everything inside
  the editor is written into the user's file.
- **`notify`, `ask` and `askForInput` are the only way `front/` talks to the
  user**: no `alert()` or `confirm()` (the `notify` suite scans for them).
  Errors do not auto-dismiss, and dismissing a dialog is never agreeing.
