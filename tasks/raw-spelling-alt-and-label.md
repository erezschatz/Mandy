# An image's alt text with `&amp;`, and a reference label with `\]`, open

## Context

Found on 2026-12-07 by the reader of tasks/dragged-block-start.md, probing
`61e09b7`, and recorded there as outside that change: two shapes on which
`modelParse` in `front/model.js` throws "cannot recover the raw spelling", so
a file holding either does not open and a paste of either is refused. Both
throw at `439455f` and at `61e09b7`; both predate the drag fix.

- **`![a &amp; b](u)`** — an entity in an image's alt text. markdown-it's
  image token carries the alt as written, `token.content` being the label's
  source slice, and `modelLeafInline` matched it back to the source with
  `modelScanEscaped`, which expects decoded text. Since tasks/entities-open.md
  the scan decodes an entity, so at `&amp;` it decodes `&` — which the raw alt
  also starts with — and takes five source bytes for one, misaligning the rest.
  An entity decoding to anything but `&` (`&nbsp;`) fell through and passed by
  accident, which is why the entities suite's alt-text check holds. So does
  `![*e* &amp;](u)`.
- **`[z][a\]b] x`**, with `[a\]b]: /u` defined — an escaped bracket in a full
  reference link's label. `modelLinkOrImageTail` took the label to the first
  `]`, escaped or not, so the tail was `[a\]` and the text after the link
  started at `b] x`, which the parser's ` x` does not match. An image's
  reference tail, `![i][a\]b] x`, goes through the same function and throws
  the same way.

### The plan

One stage, in `front/model.js`.

- **An image's alt text is taken as written.** The cursor runs over the same
  string the inline parser read (`block.inline.content`), so the alt is
  exactly `node.content` at the cursor: `raw` is that, and the cursor moves
  by its length. If the source there is not that text, it throws as now,
  since that would mean the cursor is already wrong. No scan, so nothing to
  misread.
- **A reference label ends where the parser's own rule ends it.** The `[`
  branch of `modelLinkOrImageTail` calls `md.helpers.parseLinkLabel` on an
  inline state over the same string, the call markdown-it's link rule and
  `referenceAwareLink` make for the reference label, so an escaped bracket,
  and anything the rule skips as a nested token, is inside the label. Where
  the rule finds no label, the tail is empty as now, which is what the
  parser does too: the link is a shortcut and the `[` is text.
- **Checks**, in the `model` suite, each run against `61e09b7`'s `model.js`
  first to see it fail: each shape, and `![*e* &amp;](u)` and `![i][a\]b] x`,
  opens and writes back byte for byte; a letter typed after the image keeps
  the alt as written, and the image's description changed through
  `modelSetImage` writes and reads back as asked; a letter typed into the
  link's text writes and reads back as the same reference link to `/u`.

Not in this stage: the image dialog writes an alt text afresh whole, as it
did before (tasks/entities-open.md).

- [x] The `model` suite's new checks pass, and fail against `61e09b7`'s `model.js`

## Decisions

### 2026-12-07 · A reference label is measured by the parser's own label rule

**Decision** — `modelLinkOrImageTail` ends a `[label]` tail where `md.helpers.parseLinkLabel`, run on an inline state over the block's inline source, ends it.
**Rejected** — Keeping the hand-written search for the next `]` and teaching it to skip a backslash-escaped character, which would fix this shape but still disagree with the parser wherever its rule skips a nested token.
**Why** — The tail's length moves the cursor for every node after the link, so any disagreement with the parser throws as the file opens; the rule the parser used is the only measure that cannot disagree with it.

## What was done

**Done and tested**, in one stage as planned. `modelLeafInline` takes an
image's alt text as the token's own `content`, checked against the source at
the cursor, and `modelLinkOrImageTail` ends a `[label]` tail with
`md.helpers.parseLinkLabel` on an inline state over the block's inline
source. The `model` suite's seven new checks failed, all seven, against
`61e09b7`'s `model.js` and pass now; `npm test` passes. Opening such a file
and pasting either shape in a real browser is Erez's to check. The CHANGELOG
entry has the prose.

The reader found the record matches the diff and nothing further; it
fuzzed label and alt shapes against the parser and found no disagreement.

Reviewed by: a fresh read-only Explore subagent, by docs/reviewer.md
