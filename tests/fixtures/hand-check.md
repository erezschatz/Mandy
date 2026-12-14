# What only a person can check — hand check

This file is the protocol and the document it runs on, in one, the way
`undo-check.md` and `format-check.md` are. It collects every check still owed
by hand as of 2026-12-07: each needs something no Playwright engine has — a
real clipboard, Firefox as shipped, a screen reader, a document in daily use.
Everything a keystroke can show is already run by machine in Chromium,
Firefox and WebKit, and is not repeated here.

**Bold** is what you do; *italics* is what should happen. Each section names
the task file whose open box it closes, so a result can be written there.

## Before you start

**Run the server (`npm run serve`) and open `http://localhost:9130`.**

**Open the browser console and run `modelVerifySetEnabled(true)`.** *It
answers `undefined` and prints nothing else.* Throughout, *the console stays
empty*: a `[model] render diverged from the model` warning is a failure,
whichever section it came in, and so is any red error.

**File → Open… this file (`tests/fixtures/hand-check.md`).** *It opens.*
That is itself a check: the paragraph below holds two autolinks that made
Mandy throw on opening before `573585b`
(tasks/autolink-literal-text.md).

Two addresses: <http://a.com\\> and <https://example.com/caf%C3%A9/menu>.

Never save over this file. Every section that saves uses File → Save As… to a
scratch file outside the repository, such as `~/hand-check-scratch.md`, and
compares it with this one:

```bash
diff tests/fixtures/hand-check.md ~/hand-check-scratch.md
```

To start again, File → Reload from disk, and discard.

"Ctrl/Cmd" means Cmd on a Mac and Ctrl elsewhere.

## 1. The format bar in real Firefox

Closes the open box in tasks/format-bar-click-away.md. Firefox only.

**In Firefox, File → New document, type `Run npm now.`, double-click `npm`,
and press Code in the format bar.** *The word becomes a code span and the bar
stays up over it.*

**Press Code again without reselecting.** *The span is plain text again.*

**Click in the empty margin beside the document.** *The bar goes away.*

## 2. A quote pasted outside a quote

Closes the open box in tasks/1.15-pasted-quote.md. Any browser; say which.

The line before the quote.

> Copy this quote with the line either side of it.

The line after the quote.

A selection that stays inside the quote's own text copies the words and no
quote, on GitHub and in Mandy alike: the quote is on the clipboard only when
the selection reaches past it. So both copies below take all three lines.

**Open this file's page on GitHub
(`https://github.com/erezschatz/Mandy/blob/main/tests/fixtures/hand-check.md`),
drag from before `The line before` to after `after the quote.` so that the
three lines above are selected as they show there, and press Ctrl/Cmd+C.**
Then, back in Mandy: **click at the end of the paragraph below, press Enter,
and press Ctrl/Cmd+V.** *Three blocks land: the line before, the quote as a
quote with its bar beside it, and the line after.*

Paste the three lines from GitHub after this paragraph.

**Now select the same three lines at the top of this section in Mandy itself,
press Ctrl/Cmd+C, click at the end of the paragraph below, press Enter, and
press Ctrl/Cmd+V.** *The same three blocks land, the middle one a quote.*

Paste the three lines copied in Mandy after this paragraph.

**File → Save As… to the scratch file, then File → Open… the scratch file.**
*Both pasted quotes still show as quotes.* **Run the `diff` above.** *The
only lines added are the three lines twice over, with blank lines between
them, and each time the quote's line starts `> `.*

## 3. A quote that opens a list item

Closes the open box in tasks/1.18-quote-opening-an-item.md. Any browser; say
which. Start from a fresh copy: **File → Reload from disk, and discard.**

- > one

Two paragraphs to copy from GitHub, the first of a pair.

The second paragraph of the pair.

**Click at the end of `one` in the item above, press Enter, and type `two`.**
*`two` is a new paragraph inside the same quote, inside the item.*

**On this file's GitHub page, select the two paragraphs just below the item
and press Ctrl/Cmd+C. Back in Mandy, click at the end of `two`, press Enter,
and press Ctrl/Cmd+V.** *Both paragraphs land inside the quote, inside the
item.*

**File → Save As… to the scratch file, then File → Open… it.** *Both pasted
paragraphs are still in the quote.* **Run the `diff`.** *Every added line
under the item starts with `  >`, or is a blank line between two of them.*

## 4. Blank lines through a real clipboard

Closes stage 4's open box in tasks/1.12-blank-lines-kept.md.

**In Firefox, File → New document, and type three short verses, each two
lines, pressing Enter twice between verses.** *A gap shows between verses.*
**Press Ctrl/Cmd+A, then Ctrl/Cmd+C. File → New document again, and press
Ctrl/Cmd+V.** *The verses land with the same gaps between them, and no gap
anywhere else.*

**In Chrome, do the same, but paste with Edit → Paste from Mandy's own menu
rather than Ctrl/Cmd+V.** *The gaps are there too.* Chrome reads the
clipboard a different way from that menu, and nothing has measured whether
it keeps the gaps.

**Copy a few paragraphs separated by blank lines out of a Word or Google Docs
document, and paste them into a new document.** *One gap between paragraphs,
never two.*

**Open your own song document in Firefox, File → Save As… a scratch copy,
and `diff` the two.** *No difference.*

## 5. A screen reader hears a repeated message

Closes the three open boxes of the screen-reader item in
tasks/4.15-repeated-error-toasts.md. On a Mac, VoiceOver is Cmd+F5.

**With VoiceOver on, open the scratch file from any section above, then
File → Reload from disk.** *VoiceOver reads "Reloaded hand-check-scratch.md
from disk." once, with no count, and without interrupting what it was
reading.*

**Reload from disk again while that message is still on screen.** *It reads
the whole message again, with its count, still politely.*

**Rename the scratch file in the Finder, then Reload from disk twice in
Mandy.** *The first time VoiceOver reads an error naming the file, at once,
interrupting. The second time it reads the whole error again with its count
— never the count alone, and never nothing.*

## 6. A document in daily use

Closes the second open box in tasks/markdown-it-15-app.md, and is the real
check of the typing fixes landed on 2026-12-07 (tasks/typed-dollar-whole-block.md,
tasks/typed-delimiters-whole-block.md, tasks/autolink-literal-text.md,
tasks/typed-flanking-marks.md, tasks/digit-after-equation.md,
tasks/code-span-typed-over.md, tasks/dragged-block-start.md). Last, since it
is your own file. Any browser; say which.

**Open a document you use daily that holds a reference link (`[text][label]`)
and some bold text. Before editing anything, File → Save As… a scratch copy
and `diff` it against the original.** *No difference.*

**In the scratch copy, edit one paragraph that holds a reference link and
bold text — add a sentence — and Save.** *The `diff` against the original
shows that paragraph alone, with only the sentence added.*

**In the same paragraph, or one like it, type in the middle of ordinary
prose: a price such as `$5`, a backtick, a star, a pair of brackets, and a
space at the end of a bold word followed by another word. Save, and `diff`.**
*The paragraph reads on screen exactly as typed, the bold covers both
words, and the file has a backslash only in front of a character that would
otherwise have changed what the paragraph says. The space after the bold word
is written after its closing `**`.*

**If the document holds an autolink (`<https://…>`), type a character into
the middle of its address, Save, and `diff`.** *The address in the file is
exactly what you typed, with no backslash added, and any `%`-escapes it had
are unchanged.*

**In the scratch copy, make a paragraph of two lines — type `p`, press
Shift+Enter, type `[b]: v` — and a paragraph `q r` below. Select `[b]: v` with the
mouse, drag it by the selection and drop it just after the `q`. Then type
`a # x b` as a new paragraph, select `# x`, and drag it after the `q` the
same way. Save, and `diff`.** *Each dragged piece shows just after the
`q`, as the same text, so the paragraph reads `q# x[b]: v r`. Nothing
vanishes and nothing becomes a heading. The file holds that line with no
backslash in front of the `#` or the `:`, and the `p` line as `p` alone, with
no backslash or spaces after it.*

## 7. An entity in an image's alt text, and an escaped bracket in a label

Closes the hand half of tasks/raw-spelling-alt-and-label.md, whose record
left it to a real browser without a box. Any browser; say which. Opening this
file is the first half: before `f91db21` a file holding either line below
did not open. Start from a fresh copy: **File → Reload from disk, and
discard.**

An image whose alt holds an entity: ![a &amp; b](u), and a link whose label
holds an escaped bracket: [z][a\]b] x.

[a\]b]: /u

*The paragraph above shows a broken-image placeholder, then a link `z`.*
**Hover the link.** *It points at `/u`.*

**Open this file in a text editor, select the paragraph above with its
definition line, and copy it. Back in Mandy, click at the end of this
paragraph, press Enter, and choose Insert → Paste markdown.** *The pasted
paragraph shows the same placeholder and link, and the console stays empty.*

**File → Save As… to the scratch file, and run the `diff`.** *The only added
lines are the pasted paragraph and its definition, spelled as copied, with
`&amp;` and `a\]b` as they were.*

## 8. Dictating a new line

Measures what tasks/typed-newline-throws.md could not: whether a real input
hands Mandy text with a line ending inside it, and that what it hands over
saves. Needs macOS dictation (System Settings → Keyboard → Dictation). Run it
in Chrome and in Firefox; Safari's run waits for tests/fixtures/safari-check.md.

**In the console, run**
`editor.addEventListener("beforeinput", (e) => console.log(e.inputType, JSON.stringify(e.data)), true)`.
*It prints nothing yet.* The lines it prints from here on are expected, and
are what this section sends back; they are the only console output allowed.

Dictate at the end of this line:

**Click at the end of the line above, start dictation, say "one new line two",
and stop dictation.** *`one` and `two` show on two lines, or in two
paragraphs. The console shows one or more lines such as `insertText "one\ntwo"`
or `insertParagraph null`, and nothing red.*

**File → Save As… to the scratch file, and run the `diff`.** *It saves with no
error, and the only added lines hold `one` and `two`.*

## 9. An input method in a code block

Closes the hand half of tasks/composition-in-code-block.md: Playwright drives
a composition through Chromium's DevTools protocol, not a real input method.
Needs a Japanese input method (System Settings → Keyboard → Input Sources),
or any other that composes. Run it in Chrome and Firefox; Safari's run waits
for tests/fixtures/safari-check.md.

```
code here
```

**Click at the end of `code here` in the block above, switch to the
Japanese input method, type `kana`, press Space to convert, and press Enter
to commit.** *The block shows a converted word after `code here`, and the
console stays empty.*

**Switch back, File → Save As… to the scratch file, and run the `diff`.**
*The only changed line is `code here`, now followed by that word, inside the
fence.*

## 10. The save warning on a document in daily use

Closes the hand half of tasks/write-read-back-check.md's stage 4: the
warning is driven in Chromium, Firefox and WebKit, but only a real document
shows whether it stays quiet when nothing is wrong. Section 5 checks that a
polite toast is heard; how a screen reader reads this one, with a button
inside it and words that change where it stands, waits for the
accessibility phase after 1.0 (docs/ROADMAP.md). Any browser; say which. Safari's run waits for
tests/fixtures/safari-check.md.

**In the console, run `modelVerifySetEnabled(false)`.** *It answers
`undefined`.* The verify logs every difference this section makes on purpose;
with it off, *the console stays empty for the whole section*, and the warning
works the same either way.

**Open a document you use daily, File → Save As… a scratch copy, and edit the
scratch copy for a few minutes as you ordinarily would: add sentences,
delete some, bold a word, add a list item, paste a line from elsewhere.**
*No message saying "will not reopen as it looks" appears.* If one does, it
is wanted either way, as a fault the suites miss or as a false alarm: note
its quoted words, press Show, and send the paragraph it took you to with
what you had just done.

**Make a new paragraph `See Note.`, select `Note.` and press Ctrl/Cmd+I,
press → to leave the selection at its end, press Enter, type `Next line`, put the caret at the start of `Next
line`, press Backspace, and stop typing.** *`Note.` is italic before the
join. About a second after the Backspace one message appears in the corner:
"This will not reopen as it looks:" with "See Note.Next line" and a Show
button. The edit stays as you made it, the italic still drawn.* The join is
a fault still open (tasks/mark-edge-punctuation.md), which is what makes it a
reliable way to raise the message.

**Type a few words at the end of that paragraph and stop.** *Still one
message, not a second.*

**Press Ctrl/Cmd+Z until `Next line` is a paragraph of its own again.** *The
message goes, about a second after the last undo.*

**Press Ctrl/Cmd+Shift+Z until the paragraphs are joined again, wait for the
message, then File → Save.** *Beside the "Saved" toast, the message now
begins "Saved, but this will not reopen as it looks:", and it is the only
such message.*

**Close the message with its ×, type a word in another paragraph, wait a
second, then File → Save again.** *The "Saved, but" message is back, though
you had closed it.*

**Press Ctrl/Cmd+Z until `Next line` is a paragraph of its own, wait until
the message has gone, File → Save, and `diff` the scratch copy against your
original.** *No "will not reopen" message is on screen. The `diff` shows only
the edits you meant to make, and `See Note.` and `Next line` as two
paragraphs.*

**In the console, run `modelVerifySetEnabled(true)`** if another section
follows.

## 11. Every export, made from one document

Closes the export pass in tasks/3.1-editing-core-rewrite.md, due since the
editing core's closing pass: every export made from one document, opened
where it is meant to be read. The machine half is done. Each export is
checked at the hand-over in Chromium, Firefox and WebKit
(tests/browser/exports.spec.mjs), and on 2026-12-09 each was made from
`tests/fixtures/torture.md` with the real libraries in the three engines,
the Word file's text read back, and the editable copy opened from disk. What
is left is what no engine judges: the files in their own apps, a real
clipboard, a real download. Any browser; say which, and which app opened each
file.

Known before you start, and not to report:

- The file's three pictures point at made-up `example.org` addresses, so
  every export lacks them, and the console may print lines, some of them
  red, saying they did not load, at opening and at each export: in Safari
  these can read "due to access control checks" or name a service worker's
  opaque response, or an uncaught `[object Event]` (docs/older-faults.md).
  The Word export asks for each of them again and is refused, which prints
  more red lines for each picture: in Chrome two, "Access to fetch … has been
  blocked by CORS policy" and "Failed to load resource: net::ERR_FAILED"; in
  Safari three, "Origin … is not allowed by Access-Control-Allow-Origin",
  "Failed to load resource: Origin … is not allowed …" and an uncaught
  "… due to access control checks"; in Firefox one, "Cross-Origin Request
  Blocked".
- The PDF export prints its renderer's progress lines, "Starting document
  clone", "Finished rendering" and others like them, about ten.
- The PDF is cut into pages at a fixed height, so a page break can run
  through a line of text, top half on one page and bottom on the next
  (docs/older-faults.md).
- The Word file ends every code block in an empty code line
  (docs/older-faults.md).

**In the console, run `modelVerifySetEnabled(false)`.** *It answers
`undefined`.* The verify misreads this file's fence inside a list item as a
difference (docs/older-faults.md); with it off, *the console prints nothing
in this section but the image lines and the PDF's progress lines above*, and,
in Firefox, if MathJax first loads during the section, one warning that
`mathvariant='double-struck'` is deprecated.

**File → Open… `tests/fixtures/torture.md`.** *It opens on a rule and a
heading reading "title: The Bexley Valley Survey author: M. Ardenne …", the
file's front matter, which Mandy does not parse yet, and then the title; the
three pictures are drawn as broken.* Do not save it.

**Export → Copy markdown, then in a terminal run `pbpaste | diff
tests/fixtures/torture.md -`** (on Windows or Linux, paste into a plain-text
file and `diff` that). *It prints nothing: the clipboard holds the file's
bytes.*

**Export → HTML page…, and open the downloaded `.html` file by
double-clicking it.** *It opens in the browser as a page with no menu bar,
and nothing in it is editable. The headings, the quote nested three deep,
the code in a fixed-width font, the tables' columns aligned as each is
written (in "2. Sites": left, left, right, centred), display maths drawn
centred and inline maths drawn as maths, the struck word struck. The `$` in
`$HOME` and the prices `$40` and `$5` are plain text.*

**Export → PDF…, and open the downloaded `.pdf` in your PDF viewer.** *The
same document as the HTML page, over several pages, the maths drawn. Its
text may not be selectable: the PDF is a picture of the page.*

**Export → Word document…, and open the downloaded `.docx` in Word, Pages or
LibreOffice.** *Headings are the app's headings and the tables are tables,
inside quotes as outside them, each quote's blocks beside its blue bar, a
table in a quote with the bar down its left edge, and a nested quote a step
further in with only its own bar. Beside a list in a quote the bar steps in
with the list's lines and back out after them, since Word draws a
paragraph's bar at its own indent; code is in Courier New; bold, italic, struck text and links are kept, alone
or together, so a word both bold and italic is both and a link holding bold
is a bold link; the equations are pictures, the display one centred. Lists
nest as the file nests them, each item's later paragraphs, fences, quotes,
tables and headings drawn under the item's text rather than run into its
line, and each numbered list counts from its own first number with its own
`.` or `)`: the list of observations from 4 to 9, its `1.` lines going on from the `6.` above them as markdown reads them, and the parenthesis list
`1)` and `2)`. The headings "The fifth level" and "The sixth level, which
only the Format menu reaches" are Word's headings 5 and 6, the tables'
columns are aligned as in the HTML page, and their header rows are bold. The
three pictures, which the export cannot read from `example.org`, are each a
placeholder in italics where it stood: "[Picture: An image]", "[Picture:
with a title]" and "[Picture: by reference]".*

**In the Word file, look at the document's first paragraph ("A deliberately
messy document…") where its first line ends after "and it", and at the
paragraph starting "A line that ends in two spaces".** The file wraps both
lines, and the export keeps each wrap's newline in Word's text. *Note in your
report which of these you see: "it exists" reads with one space, or with none
or two; and the lines after "breaks here" and after "the same thing" start
flush, or with a space.* Either is a finding to report, not a failure of the
step: it settles the question tasks/word-export-structure.md leaves open.

**Export → Editable copy…, and open the downloaded file, whose name ends
`-editable-` and a number, by double-clicking it.** *It opens from disk, with no server, at the same
document; its File menu has Open… and Download markdown, and no Save. Its
console may print a line saying `favicon.svg` was not found, beside the image
lines.*

**In the editable copy, change one word in a paragraph of plain prose, File → Download
markdown, and `diff tests/fixtures/torture.md` against the download.** *Only
that paragraph differs.*

**In the app's console, run `modelVerifySetEnabled(true)`** if another
section follows.

## What to send back

For each section: the browser and its version, and whether every italic line
held. For a failure, which line did not hold, what happened instead, and any
`diff` output or console line — only the part that shows the failure.
