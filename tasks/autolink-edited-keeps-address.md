# An edited autolink keeps its old address

## Context

Found on 2026-12-07 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md), stage 3), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own. The fuzz (`tests/write-fuzz.test.mjs`) lists it as a known divergence
naming this file, and a run that meets it goes on from the file as written.

An autolink's address is its text, and the tree keeps the address it was read
with however the text changes. Two ways in:

- **Typing inside the address.** `x <http://x.com/ab> y`, `a` typed after
  `x.c`: the screen shows `http://x.caom/ab` and the tree still links to
  `http://x.com/ab`. The save writes `<http://x.caom/ab>`, literally, as
  [autolink-literal-text.md](autolink-literal-text.md) decided, which reads
  back linking to `http://x.caom/ab`: the file and the tree disagree on where
  the link goes. The same with a typed `\`, `>`, `<` or space, and with an
  email autolink.
- **Cutting it.** Recorded as open in that same task, which named it and left
  it; it has a task of its own now that the fuzz lists it. Enter inside an
  autolink, a deletion across part of one or a drag of part of one leaves each
  part a link whose address is still the whole autolink's. `x
  <https://a.com/menu> y`, Enter after `/m`: the tree holds `https://a.com/m`
  linking to `https://a.com/menu`, and `enu` linking there too. The save
  writes `<https://a.com/m>`, whose address is its text, and `<enu>`, which is
  no autolink at all and reads back as text in angle brackets.

Not started. Nothing is planned yet beyond what the fix must do: an autolink,
or a part of one, is written so it reads back as what the tree holds, and the
tree's address follows the text the screen shows, or the edit says otherwise.

- [ ] `x <http://x.com/ab> y`, `a` typed after `x.c` → the tree's address and the address the written file reads back are the same
- [ ] `x <https://a.com/menu> y`, Enter after `/m` → what is written reads back as the screen draws both halves, and the fuzz's known entry naming this file comes off
