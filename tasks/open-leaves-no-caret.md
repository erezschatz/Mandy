# An opened file leaves nowhere to type

## Context

Reported by Erez on 2026-12-12 during the hand check: opening a document
offered nowhere to type until he switched tabs away and back. Measured under
Playwright the same day, in Chromium, Firefox and WebKit: `openFileBody` in
`file-api.js` puts the file on screen with `loadDocumentMarkdown` and never
focuses the editor. Focus stays where the Open dialog left it, on a row that
has just been hidden, so typing lands nowhere. A tab switch ends in
`focusDocumentStart`, which is why going back and forth fixed it. The scroll
offset is not reset either, so a file opened over a long document can show in
WebKit at the old document's depth.

The plan: a file that is opened ends the way New does, at the top with a caret
in its first block (`showDocumentStart` in `app.js`). This is done where the
Open dialog's row hands its path to `openFile`, once the open reports success
and only if the same tab is still on screen, not in `openFile`, because Reload
calls it too, and a reload has a place in the document worth keeping. What Reload does with the view is not
asked here. A Playwright case in `tabs-model.spec.mjs` opens a file through the
real dialog into a new tab, types, and finds the text in the document, in all
three engines.

- [x] An opened file takes typing at once, in Chromium, Firefox and WebKit, under Playwright
- [x] Erez opens a file from the Open dialog in his own browser and types straight away

## What was done

2026-12-12. **Done and tested, by machine in all three engines and by Erez in
his own browser.** The plan above, with one correction made while building: the
first draft put the caret step in `openFile`, and Reload calls `openFile`
itself, not only the body, so the step went to the Open dialog's file row, the
one place a file is picked. `tabs-model.spec.mjs` gains "a file opened from
the dialog takes typing at once", which clicks the real row and fails on the
code before this in all three engines. Landed with 4.13, whose work shares
`showDocumentStart`. Erez ran it in his own browser the same day and reported
it working, which ticks the last box. The design reader met the same gap in
an exported document's Open, which the code had before this; it is a line in
docs/older-faults.md. CHANGELOG.md has the rest.

Status: done

Reviewed by: a read-only subagent that had not seen the work, against the staged diff by docs/reviewer.md, twice. The first reading found nothing; the second, after the design reader's finding was answered, found this record's opening line still calling Erez's run open, fixed here. A design reader read the source diff against the Context; its finding is the Review in 4.13, and its other, older one is in docs/older-faults.md.

## Decisions

### 2026-12-12 · An opened file ends at its top, from the dialog's row

**Decision** — the Open dialog's file row calls `showDocumentStart` once `openFile` reports success and the same tab is still on screen.
**Rejected** — doing it in `openFile` or `openFileBody`, which Reload shares, and a reload has a place in the document worth keeping; focusing the editor without placing a caret or resetting the scroll, which leaves WebKit showing the old document's depth.
**Why** — a picked file is a document swapped in whole, the case `showDocumentStart` already serves for New.
