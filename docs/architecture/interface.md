# The menu bar, the format bar, the outline and notifications

The chrome around the document: the menu bar, the format bar, the outline
sidebar and the notifications. How each works and why. Moved out of CLAUDE.md
on 2026-12-07 (tasks/claude-md-split.md); CLAUDE.md keeps the rules every
change needs and points here. Read this before changing `toolbar.js`,
`format-bar.js`, `outline.js`, `notify.js`, a keyboard binding, or a menu item.

## The menu bar

There is no toolbar markup in `index.html` or `html-export.js` — both ship an
empty `<div class="toolbar">` and [toolbar.js](../../front/toolbar.js) fills it from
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
  fires — only the focus change is suppressed. **The tab bar does the same**,
  for the caret rather than for formatting: the tab being left parks the
  caret when the click lands, and a press that had taken the selection
  first would leave it nothing to park (tasks/4.13-tab-switch-position.md).
  The keyboard still reaches the bar by Tab.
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
the two exports section of [documents.md](documents.md).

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

## The format bar

`applyFormat` in [format-bar.js](../../front/format-bar.js) is the one entry point —
the bar's own buttons and the Format menu both go through it for the ten the
bar can show; the menu is a second way to reach those, not a second
implementation of them, and reaches more (Heading 4–6, Blockquote) that only it
has room for — see the menu-bar section below. **It is a router**: each format
is a model command in `model-input.js` — the marks through `modelInputFormat`,
Paragraph and the headings through `modelInputBlockFormat`, the lists through
`modelInputList`, Blockquote through `modelInputQuote` and Code through
`modelInputCode` — feature-tested, so a bundle without the input layer does
nothing rather than editing the DOM behind a model that is not there. What a
format *does* is [model.md](model.md)'s; everything interesting about *when the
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

## The outline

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
is Ctrl+Z, which works: see the Undo section of [model.md](model.md).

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
[docs/ROADMAP.md](../ROADMAP.md).

## Notifications

[notify.js](../../front/notify.js) is the only way `front/` talks to the user outside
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
