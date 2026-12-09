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

> Copy this quote, both lines of it,
> from the page that shows this file.

**Open this file's page on GitHub
(`https://github.com/erezschatz/Mandy/blob/main/tests/fixtures/hand-check.md`),
select the quote above as it shows there, and press Ctrl/Cmd+C.** Then, back
in Mandy: **click at the end of the paragraph below, press Enter, and press
Ctrl/Cmd+V.** *The quote lands as a quote, with its bar beside both lines.*

Paste the quote from GitHub after this paragraph.

**Now select the same quote in Mandy itself, press Ctrl/Cmd+C, click at the
end of the paragraph below, press Enter, and press Ctrl/Cmd+V.** *It lands as
a quote too.*

Paste the quote copied in Mandy after this paragraph.

**File → Save As… to the scratch file, then File → Open… the scratch file.**
*Both pasted quotes still show as quotes.* **Run the `diff` above.** *The
only lines added are the two quotes, each line starting `> `, with a blank
line before each.*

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
shows whether it stays quiet when nothing is wrong, and only a screen reader
whether it is heard. Any browser; say which. Safari's run waits for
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

**With a screen reader on (VoiceOver: Cmd+F5 on a Mac; NVDA or Narrator
elsewhere), press Ctrl/Cmd+Z until `Next line` is a paragraph of its own,
wait for the message to go, then press Ctrl/Cmd+Shift+Z until they are
joined, and stop.** *The reader announces the message once, after the
pause.*

**Press Ctrl/Cmd+Z until `Next line` is a paragraph of its own, wait until
the message has gone, File → Save, and `diff` the scratch copy against your
original.** *No "will not reopen" message is on screen. The `diff` shows only
the edits you meant to make, and `See Note.` and `Next line` as two
paragraphs.*

**In the console, run `modelVerifySetEnabled(true)`** if another section
follows.

## What to send back

For each section: the browser and its version, and whether every italic line
held. For a failure, which line did not hold, what happened instead, and any
`diff` output or console line — only the part that shows the failure.
