# Text inside an autolink is read and written literally

## Context

Found on 2026-12-07 by the work in
[typed-delimiters-whole-block.md](typed-delimiters-whole-block.md), which
lists both halves as open, and handed to this task the same day. Inside
`<…>` CommonMark reads every byte literally — a backslash escapes nothing —
and markdown-it hands back the address through `normalizeLinkText`, which
also decodes percent-escapes (`%20` reads as a space) and a punycode host.
The model treats that text as ordinary text both ways, which is wrong both
ways:

- **Opening.** `modelLeafInline` recovers a text leaf's raw spelling with
  `modelScanEscaped`, which takes `\\` as an escaped backslash, so
  `pre <http://a.com\\> post` consumes two bytes for the first backslash,
  finds `>` where the second should be, and throws "cannot recover the raw
  spelling of a text node". `modelParse` throwing means the file does not
  open. `<http://a.com/%20x>` throws the same way, the scan finding `%` where
  the text has a space. Both at `2830d25` and at `1f43771`.
- **Writing.** An edited autolink's text goes through `modelEmitFresh`, that
  is `modelEscapeText`, the per-leaf escaping for ordinary text: a typed `\`
  becomes `\\` and a typed `&amp;` becomes `\&amp;`, which inside `<…>` are
  those bytes, a different address. The whole-block pass already leaves
  autolink text alone (the second decision in the task above).

### The plan

One stage.

- **At parse, an autolink's text leaf takes its raw spelling whole**: the
  bytes from the cursor up to the closing `>`, which an autolink cannot hold.
  Its `content` stays the parser's decoded text, the caret's offset space, as
  every leaf's does; `raw` is only ever written back whole, never sliced by
  an offset, so the two need not have the same length.
- **At emit, an edited autolink's text is written literally**, not through
  `modelEscapeText`, except for the characters that would end or break the
  autolink — a space, a control character, `<` and `>` — which are
  percent-encoded, since the parser decodes them back to the same character.
- **Checks** in the `model` suite: opening `<http://a.com\\>` and
  `<http://a.com/%20x>` round-trips byte for byte; typing `\`, `&amp;`, `*`
  and a space into an autolink reads back as typed, by the oracle the
  whole-block checks use. Each is run against `1f43771`'s `model.js` first to
  see it fail.
- **The fuzz** from the task above, with autolink paragraphs added — one
  holding `\\`, one with a percent-escape, an email autolink — is rerun
  against `1f43771`, and its autolink cases are sorted into fixed, still
  wrong, and why.

- [x] The `model` suite's autolink checks pass, and fail against `1f43771`'s `model.js`
- [x] The fuzz over three seeds finds no autolink case right at `1f43771` and wrong after

## Decisions

### 2026-12-07 · An edited autolink is percent-encoded only where it would stop being one

**Decision** — an edited autolink's text is written literally, but for a space, a control character, `<` and `>`, which are written as their percent-escapes; the parser decodes those back to the same character.
**Rejected** — `modelEscapeText`, which wrote backslashes that inside `<…>` are part of the address; writing every character literally, where a typed space ends the autolink; markdown-it's own `normalizeLink`, which would also rewrite characters nobody touched, such as an `é` in the path.
**Why** — inside `<…>` the only way to write a character is the character itself or its percent-escape, and the escape is needed only where the character itself would end the autolink.

### 2026-12-07 · Text leaving an autolink is written afresh

**Decision** — when a link command unlinks an autolink or gives it another address, its text leaf's `raw` is cleared, so the text is escaped as ordinary text in its new place.
**Rejected** — keeping the bytes, which out of `<…>` read differently (`\*` reads as `*`) and which made the command's readback refuse an unlink that `1f43771` could not do.
**Why** — the bytes were spelled for inside `<…>`, where nothing is an escape, and the text is what the person sees and means to keep.

### 2026-12-07 · An edited autolink keeps the bytes of what was not touched

**Decision** — an autolink text leaf records the spelling it was read with, and an edit writes the stretch unchanged at each end from those bytes, found by decoding raw prefixes with the parser's own `normalizeLinkText`, and only the edited middle afresh; the whole is read back by the parser, and written afresh unless it is an autolink holding the text.
**Rejected** — writing the decoded text whole, as the first version did, which respelt `%C3%A9` as `é`, `%41` as `A`, `%7e` as `~` and a punycode host as Unicode, anywhere in an autolink once a character was typed into it — the respelling the first decision rejected `normalizeLink` for; a per-character map from text to bytes, which a punycode host has no answer for.
**Why** — the parser decodes what an autolink holds, so its text alone cannot say how the file spelled it, and the file's spelling is the author's (D1).

## What was done

2026-12-07. **Done and tested by machine.** The plan in Context landed as
written. `modelInlines` takes an autolink's text leaf's `raw` as the bytes up
to the closing `>`, so `<http://a.com\\>` and `<http://a.com/%20x>` open and
come back byte for byte; `modelAutolinkText` writes an edited one, by the
first decision above; and `modelSetLink` clears the leaf's `raw` when its text
leaves the autolink, by the second, which the plan did not name and the
checks found: unlinking `<http://a.com\*>` was refused at `1f43771`. The
`model` suite gains ten checks — opening two files, six kinds of typed text,
unlink and a new address — nine of which fail against `1f43771`'s `model.js`;
the tenth, `*_` typed and written bare, pins what must not change. The fuzz
from the task above, with four autolink paragraphs added (one holding `\\`,
one a percent-escape, an email autolink, a `mailto:` one holding `\*`) and
`>`, `&amp;` and `%` among the pieces, over seeds 1, 3 and 11 at 20,000
each: never worse than `1f43771`, and of the autolink paragraphs, every case
whose typed address can still be an autolink reads back right. `npm test`
passes.

Open, found by this work and not fixed by it:

- text typed so that the address can no longer be an autolink at all — into
  its scheme, `<ht*tp://a.com>`, or a character an email address cannot hold,
  `<a.b@c[.de>` — which the fuzz finds in about 37 cases in 100 of its
  autolink paragraphs, since it types into the scheme often. Written as it
  is now, the autolink reads back as text, and its bytes can pair with what
  is around them (`` <http`://a.com> `k` `` makes a code span). Undecided:
  writing it as an inline link, `[ht\*tp://a.com](<ht*tp://a.com>)`, keeps
  the link the screen shows but changes how it is spelled for good, even once
  the address is mended; writing it as escaped text keeps nothing that reads
  as a link, which is what the person typed into being, and is closer to the
  file. Enter anywhere inside an autolink then Backspace
  (`a <http://a.com/><%C3%A9x%41> b`, or `a <ht><tp://a.com/x> b` in the
  scheme),
  a deletion across the autolink's start (`a<tp://a.com/%20x> c`) and a drag
  of part of the address (`<a.com>`) reach the same state by other routes.
  Wrong at `1f43771` too;
- a typed `%` followed by two hex digits, `%20`, which the parser decodes to
  the character, and a typed `xn--` host, which it decodes to Unicode: neither
  can be written to read back as typed, since `%25` is not decoded.

Reviewed by: a read-only subagent that had not seen the work, against the staged diff, briefed with docs/reviewer.md. It reran the suites and the fuzz over three seeds, opened about twenty kinds of autolink, and found the four items in the Review below.

## Review · 2026-12-07

### A Link… that changes nothing still marks the autolink as edited

**Found** — `modelSetLink` cleared the text's `raw` before refusing a Link… whose address is the autolink's own, so the next keystroke in the paragraph respelt it: `a <http://a.com/%41%C3%A9%20x> b`, Link… unchanged, then `!` typed, wrote `a <http://a.com/Aé%20x> b!`.

**Done when**

- [x] Link… with the same address on `<http://a.com/%41%C3%A9%20x>`, then a character typed elsewhere in the paragraph → the autolink is written `<http://a.com/%41%C3%A9%20x>`
- [x] the same with `<http://xn--e1afmkfd.xn--p1ai/>` and with `<HTTP://A.COM/%7e>` → each autolink is written as it was
- [x] Link… with an empty address on `<http://a.com\*>` → still unlinks, written `a http://a.com\\* b`
- [x] Link… with a new address on the same autolink → still `[http://a.com\\*](http://z.com)`

**Not asked** — fixing the older in-place change to the tree on a refused unlink or retarget, which `1f43771` already has.

### An edited autolink rewrites escapes nobody typed, and the first decision says the opposite

**Found** — `modelAutolinkText` wrote the leaf's decoded text whenever the autolink was edited, so `%C3%A9` became `é`, `%41` `A`, `%7e` `~`, `%3c` `%3C` and a punycode host Unicode, far from the caret.

**Done when**

- [x] a character typed after `x` in `<http://a.com/%C3%A9/x>` → written `<http://a.com/%C3%A9/xy>`
- [x] the same in `<http://a.com/%41x>`, `<HTTP://A.COM/%7ex>` and `<http://xn--e1afmkfd.xn--p1ai/x>` → each escape and the host are written as they were
- [x] a space, `<` or `>` typed into any of them → written `%20`, `%3C` or `%3E`, and it reads back as typed
- [x] an untouched autolink and an edit beside one → bytes unchanged, as now

**Not asked** — a decision that an edited autolink is respelt as a whole.

### The open item covers only typing; Enter, Backspace, delete and drag reach the same state

**Found** — the first open item names typing alone, but Enter inside the scheme then Backspace (`a <ht><tp://a.com/x> b`), a deletion across the autolink's start (`a<tp://a.com/%20x> c`) and a drag of part of the address (`<a.com>`) leave the same state, each as at `1f43771`.

**Done when**

- [x] the open item names Enter-then-Backspace inside an autolink, a deletion across its scheme and a partial drag, alongside typing → the record names them

**Not asked** — fixing any of them in this change.

### `typed-delimiters-whole-block.md` still lists the autolink problem as open

**Found** — that task's open list still names the leaf pass's backslashes inside an edited autolink and the throw on `<http://a.com\\>`, with no pointer here.

**Done when**

- [x] `tasks/typed-delimiters-whole-block.md` → its open list either drops the autolink item or says it moved to `tasks/autolink-literal-text.md` and was closed there

**Not asked** — any other edit to that task.

## What was done

2026-12-07, the review answered. **Done and tested by machine.**
`modelSetLink` clears an autolink's spelling only once the command goes
ahead. An autolink text leaf now records the spelling it was read with, and
`modelAutolinkText` writes the unchanged stretch at each end from it, by the
third decision above; cuts are found by decoding raw prefixes, since a suffix
decodes out of context. The `model` suite gains nine checks — six typed into
autolinks holding escapes, a punycode host and an email escape, and three
Link… commands with the autolink's own address — none passing against
`1f43771`, where the first of them throws, since its file does not open,
and stops the suite. The fuzz over seeds 1, 3 and 11 is unchanged in what it finds:
never worse than `1f43771`, and every autolink case still wrong is one whose
address can no longer be an autolink. The first open item above now names
Enter then Backspace inside an autolink, a deletion across its scheme and a
partial drag, which reach the same state as typing; and
tasks/typed-delimiters-whole-block.md points here. `npm test` passes.

Reviewed by: the same read-only subagent, rereading the staged diff after the answer.

## Review · 2026-12-07 (second reading)

### The record limits Enter to the scheme, but Enter anywhere in an autolink breaks it

**Found** — the first open item said "Enter inside the scheme then Backspace", but Enter anywhere in the address splits it: `a <http://a.com/%C3%A9x%41> b` split at offset 15 writes `a <http://a.com/>` and `<%C3%A9x%41> b`, the second reading as text.

**Done when**

- [x] the open item → names Enter then Backspace anywhere inside an autolink, not only inside its scheme

**Not asked** — fixing the split.

### "A punycode host stays punycode" fails when the scheme is edited

**Found** — the CHANGELOG entry says a punycode host stays punycode, but the parser decodes one only for `http:`, `https:` and `mailto:`, so `z` typed at the start of `<http://xn--e1afmkfd.xn--p1ai/x>` fails the readback and the whole address is written afresh, `<zhttp://пример.рф/x>`.

**Done when**

- [x] the CHANGELOG entry → says the host keeps its bytes unless the edit is in the host or changes the scheme, or the program writes `<zhttp://xn--e1afmkfd.xn--p1ai/x>` in that case

**Not asked** — any change to the open item on scheme edits.

### Writing an edited long address costs time that grows with the square of its length

**Found** — `modelAutolinkText` decoded every prefix of the old spelling, so a write of an edited autolink cost O(n²): 29 ms at 2,000 characters, 113 ms at 4,000, 431 ms for a 19,822-character `data:` address, on every write of the paragraph.

**Done when**

- [x] typing one character into a 20,000-character autolink → the paragraph is written in a time that grows linearly with the address, or the task records the cost as accepted, with its figure

**Not asked** — any other cost of the whole-block pass.

## What was done

2026-12-07, the second reading answered. **Done and tested by machine.**
`modelAutolinkText` finds each cut by halving over prefix lengths and then
settles it within sixteen bytes either side, so an edit costs a few dozen
decodes of the address rather than one per byte: 31 for a 21,021-byte
`data:` autolink, which the `model` suite counts, against about 21,000
before; about 2 ms where the reading measured 431. Halving takes a prefix's
decoded length as growing with it, which an escape breaks only for its own
few bytes, and a wrong cut is caught by the readback and written afresh. The
CHANGELOG now says when a punycode host is respelt, and the first open item
names Enter anywhere in an autolink. The second answer's record now says how
its checks behave at `1f43771`. The fuzz over seeds 1, 3 and 11 is unchanged
in what it finds, and `npm test` passes.

Reviewed by: the same read-only subagent, rereading the staged diff after the answer.

## Review · 2026-12-07 (third reading)

### The binary cut can keep the wrong bytes, and the readback does not catch it

**Found** — `modelAutolinkText`'s halving assumed a raw prefix decodes to more text the longer it is, which a cut part-way through a multi-byte escape breaks (`%F0%9F` decodes to replacement characters), and a wrong cut that still decoded to the right text passed the readback: `<` typed after the last emoji in `<https://a.com/%41%C3%A9%F0%9F%98%80%e2%82%ac%F0%9F%98%80?q=%7e%2F%20>` wrote `%7e` as `~`, in 109 of 40,000 realistic edits. An email autolink with escapes in its local part and a punycode domain, edited in the domain, was written decoded and read back as text, 16 cases in 30,000 from a pathological generator.

**Done when**

- [x] `<` typed after the last emoji in `<https://a.com/%41%C3%A9%F0%9F%98%80%e2%82%ac%F0%9F%98%80?q=%7e%2F%20>` → written `<https://a.com/%41%C3%A9%F0%9F%98%80%e2%82%ac%F0%9F%98%80%3C?q=%7e%2F%20>`
- [x] `.` typed at offset 54 of the email autolink above → its local-part escapes are written as they were, and it reads back as an autolink
- [x] every case in the first and second readings' boxes → unchanged
- [x] one character typed into a 20,000-byte address → still a few milliseconds per write

The reading's last box, an alternative to the first two lines — the record saying a cut the readback passes can still respell nearby escapes, and the decision accepting it — is removed: since the fourth reading's answer the first two lines hold, and the record does not say it.

**Not asked** — returning to the per-byte scan; any other change to the fallback.

## What was done

2026-12-07, the third reading answered. **Done and tested by machine.**
`modelAutolinkText` now tries a cut only where a character of the address
starts — never inside a `%XX`, nor before an escape of a UTF-8 continuation
byte following another escape — and over those cuts a prefix's decoded
length does grow with it, which is what the halving needs; the window either
side is four cuts. The reading's first example is a `model` suite check and
writes `%7e` as it was. The email example is not fixed: the edit is inside a
punycode label of the domain, which can only be written in Unicode, and an
email address cannot hold Unicode, so it is recorded as open above rather
than answered by re-encoding punycode here, and its box stays open. A character typed into a 20,000-byte address still costs about
2 ms per write. The fuzz over seeds 1, 3 and 11 is unchanged in what it
finds, and `npm test` passes.

Reviewed by: the same read-only subagent, rereading the staged diff after the answer.

## Review · 2026-12-07 (fourth reading)

### 1. Cutting only where a character starts loses bytes on punycode hosts

**Found** — `modelAutolinkText`'s halving assumed a longer raw prefix decodes to longer text, which a prefix ending inside a punycode label breaks, and the four-cut window no longer reached past it; the wrong cut still decoded to the right text, so `z` typed after `ab` in `<http://xn--e1afmkfd.xn--p1ai/abc%7e>` wrote `…/abzc~>`. Against the linear scan over 40,000 realistic edits it lost escapes the linear version kept in 1,315 cases.

**Done when**

- [x] `z` typed after `ab` in `<http://xn--e1afmkfd.xn--p1ai/abc%7e>` → written `<http://xn--e1afmkfd.xn--p1ai/abzc%7e>`
- [x] `.` typed after `?` in `<http://xn--e1afmkfd.xn--p1ai/?q=%C3%A9>` → written `<http://xn--e1afmkfd.xn--p1ai/?.q=%C3%A9>`
- [x] the 40,000-case fuzz against the linear scan → no case where the linear version keeps an escape outside the edit and this one respells it
- [x] `<` typed after the last emoji in the third reading's address → still `…%3C?q=%7e%2F%20>`
- [x] one character typed into a 20,000-byte address → still a few milliseconds per write

**Not asked** — returning to the per-byte scan; cuts inside the host when the edit is in the host.

### 2. The email item's reason is wrong, and its "or" box is ticked without the record saying it

**Found** — the open email item blamed the domain, but the linear version wrote that edit in ASCII and it read back as an autolink: the misread came from the fallback writing the local part's escapes decoded. The "or, instead" box was ticked though no section said what it names.

**Done when**

- [x] the open email item → gives the cause as the fallback decoding the local part's escapes, or the program writes the example with its local-part escapes and it reads back as an autolink
- [x] the "or, instead" box → ticked only if the record says what that line names; otherwise unticked

**Not asked** — fixing the email case in this change.

## What was done

2026-12-07, the fourth reading answered. **Done and tested by machine.**
Halving needs a longer prefix to decode to longer text, and the one place
that fails besides a cut escape is the host, where the parser decodes
punycode a label at a time; so inside the host a cut is tried only at a
label's edge, the escape scan now tells a lone `%` from an escape, and the
window is sixteen cuts again. The readback parses `<…>` and asks for an
autolink holding the text, not only a decode that matches, which is what let
a Unicode host into an email address. Both of the reading's punycode
examples and the email example are `model` suite checks and keep their
bytes; the email item is off the open list, since it is fixed. A
differential fuzz against the linear scan — 15,000 realistic addresses per
seed over seeds 1, 3 and 11, with UTF-8 escapes, `%7e`, `%2F`, `%25`,
punycode hosts, email addresses, typing and deleting — finds no case where
this version misreads or keeps fewer escapes than the linear one; the linear
one misreads about 1,240 per seed, by its decode-only readback, and keeps
fewer in about 410. The third reading's "or" box was never needed and says
so. A character typed into a 20,000-byte address costs about 3 ms per
write. The fuzz from the task above is unchanged in what it finds, and `npm
test` passes.

Reviewed by: the same read-only subagent, rereading the staged diff after the answer.

## Review · 2026-12-07 (fifth reading)

### The "or" box is still ticked though it was not taken

**Found** — the third reading's last box, an alternative to its first two lines, was ticked with a note that it was not taken, so it read as a state that holds while the record it names does not exist.

**Done when**

- [x] the third reading's "or" box → unticked, or removed with a note that the first two lines hold
- [x] the fourth reading's matching box → ticked only once that is true

**Not asked** — any change to the other boxes or to the code.

## What was done

2026-12-07, the fifth reading answered. **Done; record only.** The third
reading's alternative box is removed, with a note under the reading saying
why; the fourth reading's matching box holds by that. The fifth reading
otherwise found every Done-when line holding: no misread and no escape
respelt against the linear scan over 40,000 realistic edits, and edits
inside the host respelt only at a label's edge, which the fourth reading
did not ask about.

Reviewed by: the same read-only subagent, whose fifth reading found this; the fix is the record its Done-when lines name.
