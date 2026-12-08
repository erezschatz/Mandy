# Edits other than a join leave two lists of a kind touching

## Context

Found on 2026-12-08 by the design reader of
[adjacent-lists-merge.md](adjacent-lists-merge.md)'s change, and not
caused by it: each predates it. That change merges two lists a join or a
deletion across blocks leaves side by side (`modelPruneJoining`); these
edits leave the same shape by other paths, and the file reopens the two as
one list whatever the screen drew.

- An item moved or outdented out of the only place parting two lists:
  `- a`, `  - y`, `  * x`, `  - z`, outdent `x` — two lists under `a` on
  screen, one in the file. `modelMoveItem` removes through `modelPruneBlock`
  and then places the item; the join belongs after the item lands, so it
  cannot swallow the list it lands in.
- An empty paragraph left between two lists, which writes no line: all of
  `p`'s text deleted inside the block, `modelTableDelete` on a table between
  two lists, `modelUnfence` on an empty fence between them.
- Enter or Backspace on the only, empty, item of a list of another bullet
  between two lists (`modelLiftItem`).
- A join between two lists in a quote whose second is written as far in as
  the first's last item and holds a code block with a tab in its indent:
  `modelPruneJoining` does not move it (`modelMoveCodeTabbed`, and
  tasks/code-tab-shifted-by-move.md), so it does not merge, and the two
  read back as one.
- Unquoting `> - x` between `- a` and `- b` (`modelUnwrapQuote`): three
  one-item lists on screen, one list of three in the file.

Not started. One way, the design reader's: a pass after the edit that joins
lists of a kind around the edited block through `modelJoinAdjacentList`,
which already looks past empty paragraphs.

- [ ] `- a`, `  - y`, `  * x`, `  - z`, outdent `x` → reads back as the lists the screen draws
- [ ] `- a`, `p`, `- b` with all of `p`'s text deleted → reads back as the lists the screen draws
- [ ] `- a`, a table, `- b`, the table deleted → reads back as the lists the screen draws
- [ ] `- a`, an empty fence, `- b`, unfenced → reads back as the lists the screen draws
- [ ] `- a`, `* `, `- b`, Enter on the empty item → reads back as the lists the screen draws
- [ ] `- a`, `> - x`, `- b`, unquoted → reads back as the lists the screen draws
- [ ] `> - a`, `>`, `> p`, `>`, `>   - b`, `>`, `>     ```` then a tab-indented line and a closing fence, `p` joined → reads back as the lists the screen draws
