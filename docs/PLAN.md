# Plan

What stands between here and a finished 1.0. The steps are the task files, in
file-name order, which here is the `section.item` numbering they kept from the
retired [TODO.md](TODO.md); a task with no number is a fix that never had a
place in it. Milestones and what is not in scope are set by decisions. Everything
below the marker is compiled from `tasks/` by `deno task record`, and a commit
that changes a task file carries its output.

Status is derived from each task file: no `## What was done` is open, a record
with a box still open anywhere in the file is `recorded, N boxes open`, and a
record with no open box is done.

Two things this list does not hold. **3.1, the editing-core rewrite, is the
spine of 1.0** and its stages are tracked in "Where each stage stands" in
[REWRITE.md](REWRITE.md), not here. **What comes after 1.0** is
[ROADMAP.md](ROADMAP.md), whose sections are design essays nobody has picked
up yet rather than tasks.

<!-- Compiled from tasks/ by scripts/compile-record.mjs. Do not edit below this line by hand. -->

## Steps

- [1.1-formats](../tasks/1.1-formats.md) — 1.1 — Formats the UI does not offer yet · recorded, 2 boxes open
- [1.2-links-loose-ends](../tasks/1.2-links-loose-ends.md) — 1.2 — Links: two loose ends
- [1.4-invisible-whitespace](../tasks/1.4-invisible-whitespace.md) — 1.4 — Invisible whitespace the cleanup does not reach
- [1.5-search-and-replace](../tasks/1.5-search-and-replace.md) — 1.5 — No search-and-replace
- [1.6-undo-not-clean](../tasks/1.6-undo-not-clean.md) — 1.6 — Undo does not always come back clean · done
- [1.7-format-shortcuts](../tasks/1.7-format-shortcuts.md) — 1.7 — Format keyboard shortcuts
- [1.8-insert-line-break](../tasks/1.8-insert-line-break.md) — 1.8 — Nothing in Mandy inserts a line break
- [1.12-blank-lines-kept](../tasks/1.12-blank-lines-kept.md) — 1.12 — A blank line typed between paragraphs is lost on save · done
- [1.13-crlf-files](../tasks/1.13-crlf-files.md) — 1.13 — Editing a CRLF file mixes its line endings, and can throw · done
- [1.14-crlf-wrap-width](../tasks/1.14-crlf-wrap-width.md) — 1.14 — A CRLF file's wrap width is sniffed a column wide · done
- [1.15-pasted-quote](../tasks/1.15-pasted-quote.md) — 1.15 — A pasted quote loses its `>` · done
- [1.16-pasted-heading](../tasks/1.16-pasted-heading.md) — 1.16 — A heading pasted into a list item is written outside the list · done
- [1.17-heading-opening-an-item](../tasks/1.17-heading-opening-an-item.md) — 1.17 — A heading that opens a list item cannot be saved once edited · done
- [1.18-quote-opening-an-item](../tasks/1.18-quote-opening-an-item.md) — 1.18 — Editing a quote that opens a list item writes it out of the list · done
- [2.1-table-reemission](../tasks/2.1-table-reemission.md) — 2.1 — An edited table is re-emitted in house style · done
- [2.3-minority-spellings](../tasks/2.3-minority-spellings.md) — 2.3 — Minority break and emphasis spellings · done
- [3.1-editing-core-rewrite](../tasks/3.1-editing-core-rewrite.md) — 3.1 — Replace the editing core · recorded, 3 boxes open
- [4.2-tab-bar-bindings](../tasks/4.2-tab-bar-bindings.md) — 4.2 — Tab bar keyboard bindings are unmeasured
- [4.3-tab-naming](../tasks/4.3-tab-naming.md) — 4.3 — A tab is named by its file's basename
- [4.4-rtl-documents](../tasks/4.4-rtl-documents.md) — 4.4 — Right-to-left documents
- [4.5-pwa-reopen](../tasks/4.5-pwa-reopen.md) — 4.5 — Reopening the installed PWA
- [4.7-open-dialog-start-dir](../tasks/4.7-open-dialog-start-dir.md) — 4.7 — The Open dialog's starting directory
- [4.8-reorder-tabs](../tasks/4.8-reorder-tabs.md) — 4.8 — No way to reorder tabs
- [4.10-browser-scrollbar](../tasks/4.10-browser-scrollbar.md) — 4.10 — The browser's own scrollbar
- [4.11-outline-width](../tasks/4.11-outline-width.md) — 4.11 — The outline sidebar's width
- [4.12-newtab](../tasks/4.12-newtab.md) — 4.12 — newTab() is the only path
- [4.13-tab-switch-position](../tasks/4.13-tab-switch-position.md) — 4.13 — A tab switch always comes back to the top of the document · done
- [4.14-reload-all](../tasks/4.14-reload-all.md) — 4.14 — Reload all from disk · done
- [4.15-repeated-error-toasts](../tasks/4.15-repeated-error-toasts.md) — 4.15 — A repeated error is one toast, and names its file · done
- [6.1-readme-rewrite](../tasks/6.1-readme-rewrite.md) — 6.1 — Rewrite the README
- [6.3-single-executable](../tasks/6.3-single-executable.md) — 6.3 — Ship Mandy as a single executable
- [6.4-open-html](../tasks/6.4-open-html.md) — 6.4 — Open HTML, save markdown
- [6.5-sw-navigations](../tasks/6.5-sw-navigations.md) — 6.5 — The service worker intercepts navigations
- [6.6-test-routes](../tasks/6.6-test-routes.md) — 6.6 — /tests/:name and /report exist in every deployment · done
- [6.7-file-handler](../tasks/6.7-file-handler.md) — 6.7 — Register Mandy as a file handler
- [6.8-check-pages-under-machine](../tasks/6.8-check-pages-under-machine.md) — 6.8 — The check pages run under a machine · recorded, 3 boxes open
- [6.9-the-recorded-firefox-failure](../tasks/6.9-the-recorded-firefox-failure.md) — 6.9 — "The one recorded Firefox failure" names no test
- [6.10-hand-checks-under-machine](../tasks/6.10-hand-checks-under-machine.md) — 6.10 — The hand checks a machine can make · done
- [adjacent-lists-merge](../tasks/adjacent-lists-merge.md) — Two lists parted by a paragraph merge when the paragraph is joined away · done
- [adopt-unities](../tasks/adopt-unities.md) — Adopt the Unities · done
- [autolink-edited-keeps-address](../tasks/autolink-edited-keeps-address.md) — An edited autolink keeps its old address · done
- [autolink-literal-text](../tasks/autolink-literal-text.md) — Text inside an autolink is read and written literally · done
- [backslash-ending-a-cell](../tasks/backslash-ending-a-cell.md) — A backslash at the end of a cell escapes the pipe after it
- [break-made-space-joins-syntax](../tasks/break-made-space-joins-syntax.md) — Text a line break held apart can read as syntax once the break is a space
- [browser-specs-on-a-mac](../tasks/browser-specs-on-a-mac.md) — The browser specs that fail on a Mac pass there · done
- [claude-md-split](../tasks/claude-md-split.md) — CLAUDE.md split into a core and docs/architecture/ · done
- [code-block-lines-and-tab](../tasks/code-block-lines-and-tab.md) — A line typed in a code block leaves it, and Tab leaps to the next one · done
- [code-span-typed-over](../tasks/code-span-typed-over.md) — Text typed over a code span stays code · done
- [code-tab-shifted-by-move](../tasks/code-tab-shifted-by-move.md) — A move outside a quote changes a code line whose indent holds a tab
- [composition-in-code-block](../tasks/composition-in-code-block.md) — A composition in a code block never reaches the file · recorded, 1 box open
- [digit-after-equation](../tasks/digit-after-equation.md) — A digit typed straight after an equation keeps the equation · done
- [dragged-block-start](../tasks/dragged-block-start.md) — A dragged piece of a line lands as the text it was · done
- [emptied-quote-not-written](../tasks/emptied-quote-not-written.md) — A quote whose only paragraph is emptied is not written
- [enter-in-loose-item](../tasks/enter-in-loose-item.md) — Enter in a loose item moves its next paragraph out of the list · recorded, 1 box open
- [entities-open](../tasks/entities-open.md) — A file holding an HTML entity opens · done
- [export-equations](../tasks/export-equations.md) — Equations in the PDF and Word exports · done
- [export-long-documents](../tasks/export-long-documents.md) — A long document's PDF is blank, and Word's inner links go nowhere · done
- [fault-hunt-stop-rule](../tasks/fault-hunt-stop-rule.md) — The fault hunt: a stop rule for readers, and the open tasks sorted · done
- [firefox-composition-undo](../tasks/firefox-composition-undo.md) — Firefox under Playwright does not undo a committed composition
- [firefox-range-ends-at-editor](../tasks/firefox-range-ends-at-editor.md) — In Firefox, a selection ending at the end of a paragraph before a list deletes nothing
- [format-across-mark-end](../tasks/format-across-mark-end.md) — A mark applied from inside a word across another mark's end is not written · done
- [format-bar-click-away](../tasks/format-bar-click-away.md) — Pressing a format button counts as clicking away · done
- [hand-check-accessibility](../tasks/hand-check-accessibility.md) — The hand check's screen-reader and dictation sections wait for the accessibility phase · done
- [item-column-opened-on-line](../tasks/item-column-opened-on-line.md) — Code that reads an item's indent as its column misplaces an item opened on its parent's line
- [item-definition-lost](../tasks/item-definition-lost.md) — An item holding only a link reference definition loses it when renumbered
- [item-opening-item-split](../tasks/item-opening-item-split.md) — A new item made inside an item that opens its parent is written with the parent's marker
- [join-empties-line-opener](../tasks/join-empties-line-opener.md) — A join leaves an outer item with no line when the text opened it too · done
- [join-leaves-empty-item](../tasks/join-leaves-empty-item.md) — An item joined into the one above leaves its nested list behind a missing marker · done
- [joined-literal-delimiters](../tasks/joined-literal-delimiters.md) — Delimiters that were text in two blocks pair when the blocks are joined · recorded, 2 boxes open
- [leading-hard-break-dropped](../tasks/leading-hard-break-dropped.md) — A line break at the very start of a block is not kept by the file
- [list-tightness-after-edit](../tasks/list-tightness-after-edit.md) — A list drawn tight or loose reopens the other way after some edits
- [lists-left-touching](../tasks/lists-left-touching.md) — Edits other than a join leave two lists of a kind touching
- [mark-edge-punctuation](../tasks/mark-edge-punctuation.md) — Punctuation at a mark's edge against a letter outside it loses the mark · recorded, 2 boxes open
- [markdown-it-15-app](../tasks/markdown-it-15-app.md) — The app on markdown-it 15 · recorded, 1 box open
- [markdown-it-15-suite](../tasks/markdown-it-15-suite.md) — The model suite on markdown-it 15 · done
- [marker-alone-item-emptied](../tasks/marker-alone-item-emptied.md) — An item written with its marker alone loses what follows when its first paragraph is emptied
- [model-md-current-state](../tasks/model-md-current-state.md) — docs/architecture/model.md as a description of the running code · done
- [open-leaves-no-caret](../tasks/open-leaves-no-caret.md) — An opened file leaves nowhere to type · done
- [ordered-list-loses-first-item](../tasks/ordered-list-loses-first-item.md) — An ordered list whose first item is joined away reads back starting later · done
- [outdent-followers-left-by-wider-number](../tasks/outdent-followers-left-by-wider-number.md) — An outdent onto a wider number leaves the item's followers outside it
- [outdent-into-other-kind-sublist](../tasks/outdent-into-other-kind-sublist.md) — An outdent puts numbered followers into the item's bullet sublist
- [paragraph-joined-into-heading](../tasks/paragraph-joined-into-heading.md) — A paragraph joined into a heading splits it at its line breaks · done
- [paste-into-code-block](../tasks/paste-into-code-block.md) — Text pasted or dropped into a code block goes in · done
- [paste-into-empty-item](../tasks/paste-into-empty-item.md) — Text pasted or dropped into an empty list item goes in · done
- [pasted-space-in-its-own-tag](../tasks/pasted-space-in-its-own-tag.md) — A space the clipboard wraps in a tag of its own is lost in a paste · done
- [quote-carried-list-not-joined](../tasks/quote-carried-list-not-joined.md) — A list carried by a join inside a quote is not joined to the list beside it
- [quote-lift-doubles-blank-line](../tasks/quote-lift-doubles-blank-line.md) — An item lifted out of a list inside a quote writes its blank `>` line twice
- [quote-opening-item-emptied](../tasks/quote-opening-item-emptied.md) — A quote that opens a list item loses the item once its first paragraph is empty · done
- [quote-under-nested-item](../tasks/quote-under-nested-item.md) — A quote under a nested item cannot be saved once edited, and moves wrong · done
- [raw-spelling-alt-and-label](../tasks/raw-spelling-alt-and-label.md) — An image's alt text with `&amp;`, and a reference label with `\]`, open · done
- [relink-respells-entity-title](../tasks/relink-respells-entity-title.md) — Changing a link's address rewrites an entity in its title as the character
- [removal-leaves-neighbours-touching](../tasks/removal-leaves-neighbours-touching.md) — Removing a list item can leave the blocks either side of it reading as one
- [renumber-faults-before-quote-fix](../tasks/renumber-faults-before-quote-fix.md) — Five ways renumbering a list writes what does not read back
- [safari-check-document](../tasks/safari-check-document.md) — The Safari checks, gathered for the pass before 1.0 · done
- [selection-out-of-code-or-table](../tasks/selection-out-of-code-or-table.md) — A selection from a code block or a table to outside it can be replaced and deleted · done
- [struck-edge-space](../tasks/struck-edge-space.md) — A struck space at a strike's edge is written outside it · recorded, 2 boxes open
- [text-lost-between-lists](../tasks/text-lost-between-lists.md) — Text over a selection between two lists of a kind is not lost · done
- [the-readme-in-one-voice](../tasks/the-readme-in-one-voice.md) — The README is in one voice, and shows the editor
- [touching-code-spans](../tasks/touching-code-spans.md) — Two code spans left touching are written as one
- [typed-delimiters-whole-block](../tasks/typed-delimiters-whole-block.md) — Every typed delimiter is judged against the whole block · done
- [typed-dollar-whole-block](../tasks/typed-dollar-whole-block.md) — A typed `$` is judged against the whole block · done
- [typed-flanking-marks](../tasks/typed-flanking-marks.md) — A mark keeps its delimiters readable when text is typed at its edge · done
- [typed-newline-throws](../tasks/typed-newline-throws.md) — Typed text that holds a newline cannot be saved · done
- [typing-over-blocks](../tasks/typing-over-blocks.md) — Typing over a selection that spans blocks replaces it · done
- [unities-plugin-asks](../tasks/unities-plugin-asks.md) — Unities plugin: three asks from Mandy's 0.6.8 upgrade · done
- [word-export-structure](../tasks/word-export-structure.md) — The Word export flattens the document's structure · recorded, 1 box open
- [wrap-at-a-run-of-spaces](../tasks/wrap-at-a-run-of-spaces.md) — A re-wrapped paragraph loses a run of spaces it breaks at
- [wrap-inside-link-destination](../tasks/wrap-inside-link-destination.md) — A re-wrapped paragraph breaks inside a link's angle-bracket destination
- [write-read-back-check](../tasks/write-read-back-check.md) — What is written reads back as what is on screen · recorded, 5 boxes open

## Not in scope

- before 1.0, the faults of pile three in [fault-hunt-stop-rule.md](../tasks/fault-hunt-stop-rule.md) — fourteen task files that take an unusual document or sequence to reach — until one is met in a real document (D140)
