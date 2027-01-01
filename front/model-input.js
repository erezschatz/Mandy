// The input layer. TODO 3.1, stage 2, slice 3 — docs/REWRITE.md is the design.
//
// This is the part of the rewrite with no counterpart in the repo and the only
// part that can blow the estimate. Everything under it is data-structure work
// of a kind this codebase already does well; this is the part where the
// browser has opinions.
//
// **The whole idea is one line of it.** `beforeinput` fires on the editable
// root *before* the engine mutates anything, with an `inputType` saying what it
// is about to do — so the handler cancels every one of them, handled or not,
// and the DOM can then only change through `modelRender`. That is D4's
// treatment reversed: contenteditable is an input method whose intentions are
// intercepted, rather than a data structure whose mutations are cleaned up
// afterwards. Stage 0's spike asked exactly one question — will an engine
// announce what it is about to do and let us do it instead — and Blink, Gecko
// and WebKit all answered yes on 2026-09-10.
//
// Its own file rather than more of model.js, because it is an event layer
// rather than the model, and because slices 4 and 5 grow it: structure edits,
// then paste. model.js stays the thing a suite can drive with no browser.
//
// It installs itself on `#editor` at load, wherever there is one: since stage
// 4's slice 4 the model is the only core. input-check.html has no `#editor` of
// the app's and installs it on its own root.

// What this slice handles. Everything else is still cancelled — see the
// handler — so an unhandled type is a keystroke that does nothing rather than
// one the browser gets to act on behind the model's back.
//
// The four delete-word and delete-content types are one implementation: the
// engine has already worked out *what* it means to delete and says so in
// `getTargetRanges()`, so the difference between a character and a word is the
// browser's business and none of ours. That is the same reason the spike gave
// for reading deletions off the target ranges rather than computing them: "a
// deletion whose target range spans two blocks is a merge" then falls out
// instead of being special-cased.
const MODEL_INPUT_TEXT_TYPES = new Set([
  "insertText",
  "insertReplacementText",
]);

const MODEL_INPUT_DELETE_TYPES = new Set([
  "deleteContentBackward",
  "deleteContentForward",
  "deleteWordBackward",
  "deleteWordForward",
  "deleteByCut",
  "deleteContent",
]);

// From compositionstart to compositionend the engine owns one text node and
// nothing may re-render, which is the guard that matters: a render during
// composition takes the node the IME is holding out from under it, and that is
// how CJK input breaks outright rather than subtly.
let modelComposingBlock = null;
// The selection a composition began over, where no one block holds it.
let modelComposingSpan = null;

function modelInputComposing() {
  return modelComposingBlock !== null;
}

/**
 * The span an event is about, in model coordinates, or null.
 *
 * `getTargetRanges()` first, because it is the engine saying what it intends
 * rather than us guessing from the selection — for a collapsed caret and
 * Backspace it is the character about to go, which we would otherwise have to
 * work out ourselves and would get wrong at a mark boundary. The selection is
 * the fallback for the types that carry no target range.
 *
 * **Both ends are named even when they are in different blocks**, which is
 * slice 4's change to this function. Slice 3 returned null there and called it
 * a merge it could not do; the merge is now `modelInputDelete`'s, and "a
 * deletion whose target range spans two blocks is a merge" falls out of the
 * engine's own answer rather than being worked out from a keystroke — which is
 * what the spike said it would.
 */
function modelInputSpan(event, doc) {
  let range = null;
  const targets = typeof event.getTargetRanges === "function" ? event.getTargetRanges() : [];
  if (targets && targets.length) {
    range = targets[0];
  } else {
    const live = window.getSelection();
    if (!live || !live.rangeCount) return null;
    range = live.getRangeAt(0);
  }

  // **Outward at both ends only when there are two ends.** A selection covering
  // an equation hands over a range whose end a browser has normalised to inside
  // the `<span data-math>`, and clamping that inward would collapse the range
  // and leave the equation standing. But a *collapsed* caret inside the same
  // span is one position, and biasing its two ends apart turns it into a range
  // covering the whole atom — so a keystroke replaces the equation instead of
  // inserting beside it. Measured in Gecko on 2026-09-20, which puts the caret
  // in there where Blink does not: typing `d` inside `$x = a*b*c$` reported
  // `12–13` and ate the equation.
  //
  // So a collapsed range stays collapsed, at the atom's front edge, which is
  // also where `modelDomLocate` would have put the caret. The result is a
  // character inserted before the equation rather than one that destroys it.
  const collapsed = range.collapsed === true ||
    (range.startContainer === range.endContainer && range.startOffset === range.endOffset);
  // A range can also end in the editor itself, between two blocks, as a
  // triple-click before a table does in Chromium and WebKit. That is the edge of
  // the block on the range's side. Such an end is after everything in that block,
  // a rule or an empty item included, which no offset says, so the last leaf in it
  // is named as `past`.
  let past = null;
  const at = (node, offset, bias) => {
    const child = !collapsed && node === editor ? node.childNodes[bias < 0 ? offset : offset - 1] : null;
    if (child) {
      if (bias > 0) past = modelInputLeaves({ blocks: doc.blocks.filter((block) => modelElementFor(editor, block) === child) }).pop() || null;
      [node, offset] = [child, bias < 0 ? 0 : child.childNodes.length];
    }
    return modelDomBlockAt(editor, doc, node, offset, bias);
  };
  const from = at(range.startContainer, range.startOffset, -1);
  const to = collapsed ? from : at(range.endContainer, range.endOffset, 1);
  if (!from || !to) return null;
  // Firefox ends Select all inside an empty last item, after its line break, which
  // is past the item as an end in the editor is. An end before it only reaches it.
  if (!past && !collapsed && to.block.kind === "item" && range.endContainer.nodeType === 1 && range.endOffset > 0) past = to.block;
  // Backspace at a bare caret reports a range too, reaching back into the block
  // before, and only a selection somebody made takes part of a code block or a
  // table with what is outside it.
  const live = window.getSelection();
  const selected = !collapsed && !!live && live.rangeCount > 0 && !live.getRangeAt(0).collapsed;
  return { from, to, past, selected, collapsed: collapsed || (from.block === to.block && from.offset === to.offset) };
}

// The blocks text sits in, or that stand for themselves, in document order.
function modelInputLeaves(doc) {
  return modelFlatten(doc).filter((block) => !block.children && block.kind !== "gap");
}

// The same span, when both ends land in one block. Kept because most of this
// file only ever wants that, and a caller reading `{ block, from, to }` says so.
function modelInputRange(event, doc) {
  const span = modelInputSpan(event, doc);
  if (!span || span.from.block !== span.to.block) return null;
  return {
    block: span.from.block,
    from: Math.min(span.from.offset, span.to.offset),
    to: Math.max(span.from.offset, span.to.offset),
  };
}

/**
 * Show what an edit did, and tell the app about it.
 *
 * The order is the design's: change the model, then render from it, and the
 * render applies the selection the edit asked for. Nothing holds a `Range`
 * across that, because every node the old one pointed at has just been thrown
 * away.
 */
function modelInputShow(doc, block, at, inputType) {
  if (!modelRerenderBlock(editor, block, md, at)) {
    // The block owns no element and neither does anything above it, which is
    // the shape an html_block with two roots gets to. Falling back to the whole
    // document is heavy and correct; silently doing nothing is neither.
    modelRender(editor, doc, md, at);
  }
  modelInputAnnounce(inputType);
  return true;
}

/**
 * Show a **structural** edit, which is the whole document.
 *
 * A re-render of one block cannot express a block that was added or taken away,
 * so this rebuilds `#editor`. Named rather than hidden: slice 1 measured a full
 * render at 16.8ms on a 2,399-line document of 1,325 blocks, which is three
 * times the size of anything in this repo, so an Enter there costs about a
 * frame. The obvious optimisation — re-render the nearest container that owns
 * an element, and only fall back to the document at top level — is available
 * and is not taken, because a structural edit is rare next to a keystroke and a
 * second render path is a second thing that can be subtly wrong about the
 * block-to-element map.
 */
function modelInputRestructure(doc, at, inputType) {
  modelEnsureBlock(doc, md);
  modelRender(editor, doc, md, at);
  modelInputAnnounce(inputType);
  return true;
}

/**
 * An empty item has no block to type into until something types into it.
 *
 * 1b records one as a childless leaf holding its own marker, so the caret is
 * inside a block with no inline tree and every edit below would refuse. This is
 * the one place a read turns into a write before the edit it was asked for.
 */
function modelInputRetarget(doc, span) {
  const block = span.from.block;
  if (!span.collapsed || block.kind !== "item" || block.children || block.inlines) return span;
  const paragraph = modelFillItem(doc, block, md);
  if (!paragraph) return span;
  const at = { block: paragraph, offset: 0 };
  return { from: at, to: at, collapsed: true };
}

/**
 * Delete a span, without showing it. Hands back the position it collapsed to.
 *
 * One block is a splice — into the inline tree, or into the block's own source
 * when it is a fence or an indented code block, which is slice 4's second text
 * space. Two blocks is a **merge**: what is left of the first, what is left of
 * the last, and every block strictly between them taken out — with the
 * containers each removal emptied taken out too, which is `modelPruneBlock`'s
 * job and the part that stops an empty `<ul>` being left behind.
 *
 * **A merge needs two blocks with a common text space.** A paragraph and a
 * fence have none, so this refuses rather than approximating — the same refusal
 * slice 3 made in the same place, now with one case fewer behind it.
 *
 * A span that is `whole` takes every block after its first out and merges
 * nothing, so its last can be any kind (`modelInputReplaced`). A table between
 * the two ends goes as one block, since its cells taken one by one would leave
 * the pipes.
 */
function modelInputDelete(doc, span) {
  if (modelInputApart(span)) return modelInputDeleteApart(doc, span);
  const from = span.from;
  const to = span.to;

  if (from.block === to.block) {
    const start = Math.min(from.offset, to.offset);
    const end = Math.max(from.offset, to.offset);
    const offset = modelBearsSource(from.block)
      ? modelSourceSplice(from.block, start, end, "", md)
      : modelInlineSplice(from.block, start, end, "");
    return offset === null ? null : { block: from.block, offset, structural: false };
  }

  // **Across cells, a deletion empties and never merges** (stage 3's slice 4,
  // settled 2026-10-31): what it covers goes out of each cell and the grid
  // stays. Between a cell and anything outside its table it is refused, which
  // is also what Backspace at a cell's start is, since its range reaches into
  // the cell before — and that has no text to lose, so it changes nothing.
  if (!span.whole && (from.block.kind === "cell" || to.block.kind === "cell")) {
    const table = (block) => {
      let node = block;
      while (node && node.kind !== "table") node = node.parent;
      return node;
    };
    if (from.block.kind !== "cell" || to.block.kind !== "cell" || table(from.block) !== table(to.block)) return null;
    const cells = modelFlatten({ blocks: [table(from.block)] }).filter((block) => block.kind === "cell");
    const first = cells.indexOf(from.block);
    const last = cells.indexOf(to.block);
    if (first < 0 || last < first) return null;
    const cuts = [];
    for (let i = first; i <= last; i++) {
      const cell = cells[i];
      const start = i === first ? from.offset : 0;
      const end = i === last ? to.offset : modelInlineText(cell.inlines).length;
      if (end > start) cuts.push({ id: cell.id, start, end });
    }
    // On a fork first, so a cell that refuses its part leaves no other cell
    // already cut.
    const trial = modelForkDocument(doc);
    if (cuts.some((cut) => modelInlineSplice(modelBlockById(trial, cut.id), cut.start, cut.end, "") === null)) return null;
    for (const cut of cuts) modelInlineSplice(modelBlockById(doc, cut.id), cut.start, cut.end, "");
    const covered = cuts.length > 0;
    // Covering nothing — Backspace at a cell's start — leaves the caret where
    // it was rather than moving it into the cell before.
    return covered ? { block: from.block, offset: from.offset, structural: true } : null;
  }

  if (!from.block.inlines || (!span.whole && !to.block.inlines)) return null;
  const flat = modelInputLeaves(doc);
  const first = flat.indexOf(from.block);
  const last = flat.indexOf(to.block);
  if (first < 0 || last < 0 || last < first) return null;
  // Every paragraph the deletion takes away may open an item that holds
  // more, which goes under the item the text joined
  // (tasks/join-leaves-empty-item.md). Where that can go depends on what the
  // steps before it left, so the whole deletion runs on a fork first, and one
  // whose carry is refused at any step cuts nothing. An item whose every
  // block the deletion takes has nothing to carry.
  const ids = [...new Set(flat.slice(first, last + 1).map((block) => (block.kind === "cell" ? modelTableOf(block) : block).id))];
  const remove = (d) => {
    const [head, ...rest] = ids.map((id) => modelBlockById(d, id));
    const tail = span.whole ? null : rest.pop();
    if (modelInlineSplice(head, from.offset, Number.MAX_SAFE_INTEGER, "") === null) return null;
    if (tail && modelInlineSplice(tail, 0, to.offset, "") === null) return null;
    // What the deletion takes whole, its own blocks between the two ends, is
    // pruned rather than carried, and refuses nothing.
    const taken = new Set(modelInputLeaves({ blocks: rest }));
    const moved = [];
    for (const block of rest) {
      const carry = modelJoinCarry(head, block, taken);
      if (!carry) return null;
      // `head` has nothing in it yet where the selection began at its start, and
      // is where the text lands, so no two lists join over it.
      moved.push(...modelCarryRest(d, carry, tail, head));
      // A carry removes the item the paragraph opened, the paragraph with it.
      if (!carry.host) modelPruneJoining(d, block, tail, head);
    }
    const offset = tail ? modelMergeBlocks(d, head, tail) : from.offset;
    if (offset === null) return null;
    modelJoinCarried(d, moved, head);
    return offset;
  };
  if (remove(modelForkDocument(doc)) === null) return null;
  const offset = remove(doc);
  return offset === null ? null : { block: from.block, offset, structural: true };
}

/**
 * Delete a selection between two blocks that cannot join
 * (tasks/selection-out-of-code-or-table.md).
 *
 * Each end keeps what of it was not selected, and what lies between goes. A code
 * block selected to its end goes too, and a table all of whose cells are; part of
 * a table is emptied and its grid stays. A rule or an HTML block, which cannot be
 * selected in part, goes. Where the first block goes an empty paragraph takes its
 * place, for the caret, and that can join a paragraph the selection ends in.
 */
function modelInputDeleteApart(doc, span) {
  const cut = modelInputReplaced(doc, span);
  const { from, to } = cut;
  // An indented code block with nothing in it has no markdown, so one emptied goes
  // as one the selection runs past does.
  const emptied = from.block === to.block && from.block.kind === "code" && from.offset === 0 &&
    to.offset >= modelSourceText(from.block).replace(/\n$/, "").length;
  if (from.block === to.block && !emptied) return from.offset === to.offset ? null : modelInputDelete(doc, cut);
  const plain = (block) => !!block.inlines && block.kind !== "cell";
  const unit = (block) => (block.kind === "cell" ? modelTableOf(block) : block);
  const cells = (block) => modelInputLeaves({ blocks: [unit(block)] });
  const length = (block) => (modelBearsSource(block)
    ? modelSourceText(block).replace(/\n$/, "") : modelInlineText(block.inlines || [])).length;
  const flat = modelInputLeaves(doc);
  const first = flat.indexOf(from.block);
  const last = flat.indexOf(to.block);
  if (first < 0 || last < first) return null;

  const head = unit(from.block);
  const tail = cut.whole || emptied ? null : unit(to.block);
  const headGone = !plain(head) && head.kind !== "item" && from.offset === 0 && cells(from.block)[0] === from.block;
  if (!headGone && !from.block.inlines && !modelBearsSource(from.block) && head.kind !== "item") return null;
  const join = !!tail && plain(tail) && (headGone || plain(head) || head.kind === "item");
  const tailGone = !!tail && !join && to.offset >= length(to.block) && cells(to.block).pop() === to.block;
  if (tail && !tailGone && !to.block.inlines && !modelBearsSource(to.block)) return null;

  const between = [...new Set(flat.slice(first, last + 1).map((block) => unit(block).id))]
    .filter((id) => id !== head.id && (!tail || id !== tail.id || tailGone));
  const clear = (d, block, start, end) => {
    const at = modelBlockById(d, block.id);
    return start === end || (modelBearsSource(at) ? modelSourceSplice(at, start, end, "", md)
      : modelInlineSplice(at, start, end, "")) !== null;
  };
  const neighbours = new Set(modelInputSeams(doc).map((seam) => seam.key));
  // On a fork first, as every deletion across blocks is, so that a refusal at any
  // step cuts nothing.
  const remove = (d) => {
    let start = modelBlockById(d, head.id);
    let at = from;
    if (headGone) {
      const old = start;
      start = modelParagraphBlock(d, md);
      start.quotePrefixes = old.quotePrefixes ? old.quotePrefixes.slice() : null;
      const hidden = modelListHidesParagraphs(old);
      for (const token of start.tokens) if (/^paragraph_/.test(token.type)) token.hidden = hidden;
      // In its very place, so what parts it from its neighbours stays as written.
      const extra = modelBlockExtra(old);
      const kin = modelSiblings(d, old);
      start.parent = old.parent;
      start.separator = old.separator;
      kin.splice(kin.indexOf(old), 1, start);
      modelSetLeadingAffix(start, extra);
      modelTouch(start);
      at = { block: start, offset: 0 };
    } else if (head.kind === "item") {
      start = modelFillItem(d, start, md);
      if (!start) return null;
      at = { block: start, offset: 0 };
    } else {
      if (!clear(d, from.block, from.offset, length(from.block))) return null;
      if (from.block.kind === "cell") {
        const row = cells(from.block);
        for (const cell of row.slice(row.indexOf(from.block) + 1)) if (!clear(d, cell, 0, length(cell))) return null;
      }
      at = { block: modelBlockById(d, from.block.id), offset: from.offset };
    }
    if (tail && !tailGone) {
      const row = cells(to.block);
      for (const cell of row.slice(0, row.indexOf(to.block))) if (!clear(d, cell, 0, length(cell))) return null;
      if (!clear(d, to.block, 0, to.offset)) return null;
      if (plain(tail) && !join) {
        // It stays a block of its own, which cannot open with a space or a break.
        const kept = modelBlockById(d, tail.id);
        modelInlineTrimEdge(kept.inlines, -1, true);
        if (kept.inline) kept.inline.children = modelInlineTokens(kept.inlines);
        modelTouch(kept);
      }
    }
    const end = tail && !tailGone ? modelBlockById(d, tail.id) : null;
    const rest = between.map((id) => modelBlockById(d, id));
    const taken = new Set(modelInputLeaves({ blocks: rest }));
    const moved = [];
    for (const block of rest) {
      const carry = modelJoinCarry(start, block, taken);
      if (!carry) return null;
      moved.push(...modelCarryRest(d, carry, end, start));
      // `start` holds what lands, or will, though nothing is in it yet.
      if (!carry.host) modelPruneJoining(d, block, end, start);
    }
    const beside = join && start.parent === end.parent;
    if (join && modelMergeBlocks(d, start, end) === null) return null;
    modelJoinCarried(d, moved, start);
    modelInputPart(d, neighbours, join && tail.kind === "paragraph" && beside ? { start: start.id, tail: tail.id } : null);
    return at;
  };
  // Indented code straight after a list or other indented code reads back as part
  // of it, so a deletion that would bring the two together is refused. An empty
  // paragraph between them writes nothing and parts nothing, unless text is about
  // to land in it.
  const touching = (d, landing = null) => modelFlatten(d).filter((block) => {
    if (block.kind !== "code") return false;
    const kin = modelSiblings(d, block);
    let i = kin.indexOf(block) - 1;
    while (i >= 0 && (modelQuoteBlankGap(kin[i]) ||
      (kin[i].kind === "paragraph" && kin[i] !== landing && modelIsEmptyBlock(kin[i])))) i--;
    return i >= 0 && (kin[i].kind === "code" || kin[i].kind === "list");
  }).length;
  const trial = modelForkDocument(doc);
  const tried = remove(trial);
  if (!tried || touching(trial, span.lands ? tried.block : null) > touching(doc)) return null;
  const at = remove(doc);
  return at && { ...at, structural: true };
}

/** Every two siblings, with the leaf that ends the first and the one that opens
 * the second; a table counts as a leaf. */
function modelInputSeams(doc) {
  const seams = [];
  const edge = (block, last) => {
    let at = block;
    while (at.kind !== "table" && at.children && at.children.length) {
      at = at.children[last ? at.children.length - 1 : 0];
    }
    return at;
  };
  const walk = (kin) => kin.forEach((block, i) => {
    if (block.kind !== "table" && block.children) walk(block.children);
    if (i === 0) return;
    const above = edge(kin[i - 1], true);
    const below = edge(block, false);
    seams.push({ upper: kin[i - 1], lower: block, above, below, key: above.id + ">" + block.id });
  });
  walk(doc.blocks);
  return seams;
}

/**
 * Put a blank line between two blocks a deletion brought together, where the file
 * would read them as one.
 *
 * A fence, a rule, a heading or a table may stand straight under a paragraph with
 * no blank line, and a paragraph straight under most of those. Take the block
 * between out, and a line end alone parts two that need more. `neighbours` are the
 * seams there were before, which read apart already and are left as written;
 * `joined` names the block that took the last one's text, and so its place above
 * whatever followed.
 */
function modelInputPart(doc, neighbours, joined) {
  for (const { upper, lower, above, below, key } of modelInputSeams(doc)) {
    if (neighbours.has(key) || /\n[ \t>]*\n/.test(upper.separator)) continue;
    if (joined && above.id === joined.start && neighbours.has(joined.tail + ">" + lower.id)) continue;
    // A quote straight under a quote is more of it, whatever either holds.
    const quotes = upper.kind === "quote" && lower.kind === "quote";
    if (lower.kind === "item" || (!quotes && (modelQuoteBlankGap(above) || modelQuoteBlankGap(below)))) continue;
    // Closed by its own last line, whatever comes next: indented code runs on only
    // into more of it, which the deletion refuses.
    if (!quotes && ["heading", "fence", "hr", "code"].includes(above.kind)) continue;
    // Opens on its own first line, whatever text stands above it.
    if (!quotes && above.kind !== "html" && modelInputOpensAnywhere(lower, below)) continue;
    upper.separator = modelBlankSeparator(upper);
    if (upper.parent) modelTouch(upper.parent);
  }
}

// Whether a block's first line cannot be read as more of a paragraph above it.
// A setext heading's can, and so can a rule of dashes, which makes a heading of
// the text; a list's can unless it is a bullet's, or numbered from 1, with text.
function modelInputOpensAnywhere(lower, below) {
  if (lower.kind === "quote" || lower.kind === "fence") return true;
  if (lower.kind === "hr") return !/^[ \t>]*-/.test(lower.source ?? "-");
  if (lower.kind === "heading") return !!lower.headingShape && /#/.test(lower.headingShape.open || "");
  if (lower.kind !== "list") return false;
  const marker = lower.children[0].marker || "";
  // An empty item may hold no block at all, and is then the edge itself. A marker
  // alone on its line, with the text under it, opens with a gap.
  return /^[ \t>]*([-+*]|1[.)])/.test(marker) && !["item", "gap"].includes(below.kind) && !modelIsEmptyBlock(below);
}

/**
 * What a replacement takes out: the span, or whole blocks where that is what is
 * selected (tasks/typing-over-blocks.md).
 *
 * A span ending at the very start of a block only reaches that block. A
 * triple-click ends there in Chromium and WebKit, and deleting up to it would
 * join the block onto the text that lands. So the blocks before it go and it is
 * left alone. A span that starts partway through a line joins, as Backspace
 * over it does, unless the two cannot join at all. Straight after a hard break
 * or an equation counts as a line's start, since both engines start a
 * triple-click there; a drag begun after an equation looks the same. And a span ending after a
 * block that holds no text to join takes that block too.
 */
function modelInputReplaced(doc, span) {
  const { from, to, past } = span;
  if (span.collapsed || span.whole) return span;
  const inline = (block) => !!block.inlines && block.kind !== "cell";
  const partway = ({ block, offset }) => {
    if (offset === 0) return false;
    // The end of the block's text starts no line, whatever stands before it.
    if (offset >= modelInlineText(block.inlines).length) return true;
    // A boundary belongs to the node that ends there; both kinds are one character.
    const { node } = modelInlineAt(block.inlines, offset);
    return node.kind !== "hardbreak" && node.kind !== "math";
  };
  let last = null;
  if (past && !inline(past)) {
    last = past;
  } else if (!past && from.block !== to.block && to.offset === 0 && !(inline(from.block) && inline(to.block) && partway(from))) {
    const leaves = modelInputLeaves(doc);
    last = leaves[leaves.indexOf(to.block) - 1];
    // Ending at a later cell of a table covers only part of the table.
    if (last && last !== from.block && to.block.kind === "cell" && modelTableOf(last) === modelTableOf(to.block)) last = null;
  }
  if (!last || (last !== from.block && !inline(from.block) && !span.selected)) return span;
  const length = modelBearsSource(last)
    ? modelSourceText(last).replace(/\n$/, "").length
    : modelInlineText(last.inlines || []).length;
  const offset = Math.max(length, last === from.block ? from.offset : 0);
  return { from, to: { block: last, offset }, whole: last !== from.block, selected: span.selected, collapsed: false };
}

/**
 * Text over a selection that spans blocks: out as Backspace takes it, and the
 * text in where it closed, with the marks all of the selection had. Across
 * cells it is refused, as decided for tables, and so is whatever a deletion
 * refuses; nothing has changed then.
 */
function modelInputWriteAcross(doc, span, text, inputType) {
  if (!span.whole && modelInputInCell(span)) return false;
  const inherit = modelInputMarksAcross(doc, span);
  const landed = modelInputDelete(doc, { ...span, lands: true });
  if (!landed) return false;
  const { block, offset: start } = landed;
  const at = { block, offset: start, deleted: true };
  if (/[\r\n]/.test(text)) {
    modelPendingMarks = null;
    return modelInputPlainText(doc, at, text, inputType);
  }
  const source = modelBearsSource(block);
  const offset = source ? modelSourceSplice(block, start, start, text, md) : modelInlineSplice(block, start, start, text);
  if (offset === null) return modelInputNotLanded(doc, at, inputType);
  if (source) modelPendingMarks = null;
  else modelInputMarkTyped(doc, block, start, start, offset, text, inherit);
  modelPendingTyped = { block, from: start, to: offset };
  modelMathNext = { doc, id: block.id, at: offset };
  modelInputRestructure(doc, { block, offset }, inputType);
  modelInputSettleMath(false);
  return true;
}

/**
 * Text typed, or a deletion. One block or two.
 *
 * A deletion spanning two blocks is a merge and changes the shape of the
 * document, so it is shown as a restructure, and so is text that replaces one;
 * anything inside one block is the block.
 */
function modelInputWrite(doc, span, text, inputType = "") {
  if (!span) return false;
  let target = modelInputRetarget(doc, span);

  if (text) {
    target = modelInputReplaced(doc, target);
    const typed = inputType || "insertText";
    if (target.from.block !== target.to.block) return modelInputWriteAcross(doc, target, text, typed);
    const block = target.from.block;
    // **Text with line endings in it lands as Paste without formatting lands
    // it** (tasks/typed-newline-throws.md): spliced as it stands, the newline
    // sat inside a text node, which no markdown can write, and the save threw.
    // Which input sends one — dictation, a text replacement — is unmeasured.
    // A fence's body is source and takes a newline as written, once a CR is
    // made one.
    if (/[\r\n]/.test(text)) {
      if (!modelBearsSource(block)) {
        const start = Math.min(target.from.offset, target.to.offset);
        const end = Math.max(target.from.offset, target.to.offset);
        return modelInputLandLines(doc, block, start, end, text, typed);
      }
      text = text.replace(/\r\n?/g, "\n");
    }
    const start = Math.min(target.from.offset, target.to.offset);
    const end = Math.max(target.from.offset, target.to.offset);
    const revise = modelInputRevises(block, start, end);
    // What the text being replaced was marked with, read before it goes.
    const inherit = modelBearsSource(block) ? null : modelInputMarksOf(block, start, end);
    const offset = modelBearsSource(block)
      ? modelSourceSplice(block, start, end, text, md)
      : modelInlineSplice(block, start, end, text);
    if (offset === null) return false;
    if (!modelBearsSource(block)) modelInputMarkTyped(doc, block, start, end, offset, text, inherit);
    // After the splice, so the join is spent on this edit's own announcement
    // and cannot be left standing for some later one if the splice refused.
    if (revise && typeof undoJoin === "function") undoJoin();
    // A rewrite extends the run it joined rather than starting a new one.
    modelPendingTyped = { block, from: revise ? modelLastTyped.from : start, to: offset };
    modelMathNext = { doc, id: block.id, at: offset };
    modelInputShow(doc, block, { block, offset }, typed);
    modelInputSettleMath(false);
    return true;
  }

  if (modelInputRevealMath(doc, target, inputType)) return true;
  const landed = modelInputDelete(doc, target);
  if (!landed) return false;
  const at = { block: landed.block, offset: landed.offset };
  if (landed.structural) return modelInputRestructure(doc, at, "deleteContentBackward");
  modelMathNext = { doc, id: landed.block.id, at: landed.offset };
  modelInputShow(doc, landed.block, at, "deleteContentBackward");
  modelInputSettleMath(false);
  return true;
}

// ── Marks ────────────────────────────────────────────────────────────────────
//
// Slice 7's step 3: bold, italic and strikethrough under the model core. The
// command itself is `modelToggleMark` in model.js; this is when it runs and
// what the editor shows afterwards.

const MODEL_MARK_INPUT_TYPES = { strong: "formatBold", em: "formatItalic", strike: "formatStrikeThrough" };
const MODEL_INPUT_FORMATS = { formatBold: "strong", formatItalic: "em", formatStrikeThrough: "strike" };

// The spelling a document with none of a mark yet should take: the sniffed
// style app.js keeps, feature-tested because front/input-check.html ships no
// app.js. Strikethrough has only one spelling, so it never asks.
function modelInputMarkFallback(kind) {
  if (typeof markdownStyle !== "object" || !markdownStyle) return undefined;
  if (kind === "strong") return markdownStyle.strongDelimiter;
  if (kind === "em") return markdownStyle.emDelimiter;
  return undefined;
}

/**
 * The marks waiting for the next character typed at a bare caret: `{ doc,
 * block, offset, marks }`, where `marks` maps a kind to whether that text
 * should carry it. Ctrl+B, type, Ctrl+B gives bold text, which is what all
 * three engines do natively and so what people already have — decided
 * 2026-09-28. It is consumed by the next text typed there, and dropped by
 * anything that moves the caret.
 */
let modelPendingMarks = null;

// Whether a mark kind is on at a caret: the marks the next character typed
// there would carry, which is `modelInlineAt`'s boundary rule — a position
// belongs to the node that ends there.
function modelInputCaretHas(block, offset, kind) {
  if (!block.inlines) return false;
  return modelInlineAt(block.inlines, offset).path.some((node) => node.kind === kind);
}

/**
 * Bold, italic or strikethrough, from the format bar or the Format menu.
 *
 * A selection is toggled and stays selected, since marks take no room in the
 * offset space. A bare caret sets the pending mark instead, or clears one that
 * is already set. Either way it is one undo step, announced as the
 * `inputType` the engine itself would use.
 */
function modelInputFormat(kind) {
  const doc = modelCurrentDocument();
  if (!doc || !MODEL_MARK_KINDS.has(kind)) return false;
  const at = modelReadSelection(editor, doc);
  if (!at) return true;

  if (!at.to) {
    const same = modelPendingMarks && modelPendingMarks.doc === doc &&
      modelPendingMarks.block === at.block && modelPendingMarks.offset === at.offset;
    const marks = same ? modelPendingMarks.marks : new Map();
    const now = marks.has(kind) ? marks.get(kind) : modelInputCaretHas(at.block, at.offset, kind);
    if (marks.has(kind)) marks.delete(kind);
    else marks.set(kind, !now);
    modelPendingMarks = marks.size ? { doc, block: at.block, offset: at.offset, marks } : null;
    return true;
  }

  const changed = modelToggleMark(doc, at, kind, md, modelInputMarkFallback(kind));
  if (!changed.length) return true;
  modelPendingMarks = null;
  const inputType = MODEL_MARK_INPUT_TYPES[kind];
  if (changed.length === 1) return modelInputShow(doc, changed[0], at, inputType);
  modelRender(editor, doc, md, at);
  modelInputAnnounce(inputType);
  return true;
}

// The state the Format menu shows for a mark kind: the model's answer, with a
// pending mark at the caret taking precedence, since it is the one thing the
// screen cannot show.
function modelInputMarkState(kind) {
  const doc = modelCurrentDocument();
  if (!doc) return "none";
  const at = modelReadSelection(editor, doc);
  if (!at) return "none";
  const pending = modelPendingMarks;
  if (!at.to && pending && pending.doc === doc && pending.block === at.block &&
      pending.offset === at.offset && pending.marks.has(kind)) {
    return pending.marks.get(kind) ? "all" : "none";
  }
  return modelMarkState(doc, at, kind);
}

/**
 * Code from the format bar or the Format menu: one control, and the selection
 * decides which of markdown's two code constructs it means, as in the old core.
 * A range inside one block becomes a code span, and one inside a code span
 * turns back into text — slice 7's step 4. A whole block, several whole blocks
 * side by side, or a bare caret outside a code span become one fenced code
 * block, and a caret in a code block turns it back into text — step 5.
 */
function modelInputCode() {
  const doc = modelCurrentDocument();
  if (!doc) return false;
  const at = modelReadSelection(editor, doc);
  if (!at) return true;
  const to = at.to || at;
  const refuse = () => {
    if (typeof notify === "function") notify("Select inside a single block to format it as code.", { severity: "info" });
    return true;
  };

  // In a cell Code is always a code span, since a cell cannot hold a fence: a
  // caret or the whole cell spans the cell's whole content, and a selection
  // across cells is refused like any block format there.
  if (at.block.kind === "cell" || to.block.kind === "cell") {
    if (to.block !== at.block) return modelInputCellRefusal(doc, at);
    const cell = at.block;
    let from = Math.min(at.offset, to.offset);
    let end = Math.max(at.offset, to.offset);
    if (from === end) {
      from = 0;
      end = modelInlineText(cell.inlines).length;
    }
    if (from === end) return true;
    const range = modelToggleCode(cell, from, end, md, modelReferenceEnv(doc, md));
    if (!range) return true;
    modelPendingMarks = null;
    return modelInputShow(doc, cell, { block: cell, offset: range.from, to: { block: cell, offset: range.to } }, "formatCode");
  }

  // A caret or selection in a code block turns it back into text.
  if (to.block === at.block && (at.block.kind === "fence" || at.block.kind === "code")) {
    const made = modelUnfence(doc, at.block, md);
    if (!made) return true;
    return modelInputBlockShown(doc, { block: made[0], offset: 0 });
  }

  // Several blocks become one code block, when the selection covers them whole
  // and they sit side by side. Two bullets are two items, so they do not.
  if (to.block !== at.block) {
    const ranges = modelSelectedRanges(doc, at);
    const first = ranges[0];
    const last = ranges[ranges.length - 1];
    if (!first || first.from !== 0 || last.to !== modelBlockText(last.block).length) return refuse();
    const fence = modelMakeFence(doc, ranges.map((range) => range.block), md);
    if (!fence) return refuse();
    return modelInputBlockShown(doc, { block: fence, offset: 0 });
  }

  const block = at.block;
  const from = Math.min(at.offset, to.offset);
  const end = Math.max(at.offset, to.offset);
  if (!block.inlines) return true;
  const length = modelInlineText(block.inlines).length;
  const inSpan = modelInlineLeafSpans(block.inlines).some((span) => span.node.kind === "code-span" &&
    span.start <= from && end <= span.end && (from < end || from > span.start));
  // A bare caret outside a code span, or the whole block, is the code block —
  // slice 7's step 5, and the old core's reading of the same selection.
  if (!inSpan && (from === end || (from === 0 && end === length))) {
    const fence = modelMakeFence(doc, [block], md);
    if (!fence) return refuse();
    return modelInputBlockShown(doc, { block: fence, offset: 0 });
  }
  const range = modelToggleCode(block, from, end, md, modelReferenceEnv(doc, md));
  if (!range) return true;
  modelPendingMarks = null;
  return modelInputShow(doc, block, { block, offset: range.from, to: { block, offset: range.to } }, "formatCode");
}

// The block formats are refused in a table cell, with a notice, the way a
// heading is in a list item: a GFM cell holds one line of inline content, and
// a paragraph, a heading, a list, a quote, a code block, a rule or a table of
// contents is none of that. Stage 3's slice 4.
function modelInputCellRefusal(doc, at) {
  const to = at.to || at;
  const touches = at.block.kind === "cell" || to.block.kind === "cell" ||
    modelSelectedRanges(doc, at).some((range) => range.block.kind === "cell");
  if (!touches) return false;
  if (typeof notify === "function") {
    notify("A table cell holds one line of text, so that cannot go in one.", { severity: "info" });
  }
  return true;
}

// A change to what kind a block is, shown: the whole document re-rendered,
// since an element's tag has changed, and one undo step.
function modelInputBlockShown(doc, at) {
  modelPendingMarks = null;
  modelEnsureBlock(doc, md);
  modelRender(editor, doc, md, at);
  modelInputAnnounce("formatBlock");
  return true;
}

// The sniffed style a list falls back to when the document has none of that
// type yet: app.js keeps it, and front/input-check.html ships no app.js.
function modelInputListFallback() {
  if (typeof markdownStyle !== "object" || !markdownStyle) return {};
  return {
    bullet: (markdownStyle.bulletListMarker || "-") + " ".repeat(markdownStyle.bulletPad || 1),
    delimiter: markdownStyle.orderedDelimiter || ".",
  };
}

/**
 * Bullet list and Numbered list under the model core, slice 7's step 6.
 *
 * What it does is read off the selection. Leaves all inside items of one list
 * **unwrap** those items when the list is already that type, and **switch the
 * whole list** when it is not — markdown cannot mix the two in one list, so
 * converting only the selected items would write three lists where the user
 * saw one. Sibling paragraphs are **wrapped** into a new list. Anything else is
 * refused with a notice.
 *
 * **It runs on a fork first.** Whether a list is tight or loose, and whether
 * two lists merge, is the parser's decision, so `modelSettleLists` asks it; an
 * operation the parser would read as a different shape is refused before the
 * live document is touched.
 */
function modelInputList(ordered) {
  const doc = modelCurrentDocument();
  if (!doc) return false;
  const at = modelReadSelection(editor, doc);
  if (!at) return true;
  if (modelInputCellRefusal(doc, at)) return true;
  const leaves = modelSelectedRanges(doc, at).map((range) => range.block).filter((block) => block.kind !== "gap");
  if (!leaves.length) return true;
  const fallback = modelInputListFallback();
  const refuse = () => {
    if (typeof notify === "function") {
      notify("Select paragraphs, or items of one list, to make a list.", { severity: "info" });
    }
    return true;
  };

  const items = leaves.map((leaf) => modelItemAncestor(leaf));
  const list = items[0] && items[0].parent;
  let run;
  if (items.every((item) => item && item.parent === list)) {
    const chosen = [...new Set(items)];
    run = (d) => {
      const target = modelBlockById(d, list.id);
      if (modelListOrdered(target) === ordered) {
        const moved = modelUnwrapItems(d, target, chosen.map((item) => modelBlockById(d, item.id)), md);
        return moved && moved[0];
      }
      // A switched list beside a list of its new kind is one list to the
      // parser, so it joins it, the way a new list does.
      return modelSwitchList(d, target, ordered, md, fallback) ? modelJoinAdjacentList(d, target, md, true) : null;
    };
  } else if (leaves.every((leaf) => leaf.kind === "paragraph")) {
    run = (d) => modelWrapList(d, leaves.map((leaf) => modelBlockById(d, leaf.id)), ordered, md, fallback);
  } else {
    return refuse();
  }

  const trial = modelForkDocument(doc);
  const tried = run(trial);
  if (!tried || !modelSettleLists(trial, tried, md)) return refuse();
  const done = run(doc);
  if (!done || !modelSettleLists(doc, done, md)) return refuse();
  modelPendingMarks = null;
  modelEnsureBlock(doc, md);
  modelRender(editor, doc, md, at);
  modelInputAnnounce(ordered ? "insertOrderedList" : "insertUnorderedList");
  return true;
}

/**
 * Format → Blockquote under the model core, stage 3's slice 1: a toggle over
 * the leaves the selection touches — `modelToggleQuote` says which way, and
 * what goes into the quote. On a fork first, through the shape check, the
 * way the lists are. The leaves keep their ids through the parse that makes
 * or unmakes a quote, so the selection is carried across by id.
 */
function modelInputQuote() {
  const doc = modelCurrentDocument();
  if (!doc) return false;
  const at = modelReadSelection(editor, doc);
  if (!at) return true;
  if (modelInputCellRefusal(doc, at)) return true;
  const ids = modelSelectedRanges(doc, at).map((range) => range.block.id);
  const run = (d) => modelToggleQuote(d, ids.map((id) => modelBlockById(d, id)).filter(Boolean), md);
  const trial = modelForkDocument(doc);
  const tried = run(trial);
  if (!tried || !modelSettleShape(trial, tried.block, md)) {
    if (typeof notify === "function") notify("A blockquote cannot go there.", { severity: "info" });
    return true;
  }
  const done = run(doc);
  if (!done || !modelSettleShape(doc, done.block, md)) return true;
  modelPendingMarks = null;
  modelEnsureBlock(doc, md);
  modelRender(editor, doc, md, modelResolveSelection(doc, modelRecordSelection(at)));
  modelInputAnnounce("formatBlock");
  return true;
}

/**
 * Enter on an empty paragraph in a quote, and Backspace at the start of a
 * quote's first block: both take the block out of the quote — see
 * `modelQuoteKey`. Asked after the empty-item rules and before the generic
 * edit, on a fork first, and false when neither applies so the key does what
 * it does anywhere else.
 */
function modelInputQuoteKey(doc, backspace) {
  const at = modelReadSelection(editor, doc);
  if (!at || (at.to && (at.to.block !== at.block || at.to.offset !== at.offset))) return false;
  // A quote holding a table is not left by a key pressed in a cell.
  if (at.block.kind === "cell") return false;
  if (backspace && at.offset !== 0) return false;
  const trial = modelForkDocument(doc);
  const tried = modelQuoteKey(trial, modelBlockById(trial, at.block.id), md, backspace);
  if (!tried || !modelSettleShape(trial, tried.block, md)) return false;
  const landed = modelQuoteKey(doc, at.block, md, backspace);
  if (!landed || !modelSettleShape(doc, landed.block, md)) return false;
  return modelInputRestructure(doc, landed, backspace ? "deleteContentBackward" : "insertParagraph");
}

// ── Insert and Clear ─────────────────────────────────────────────────────────
//
// Slice 7's step 7. Each structural insertion runs on a fork first and asks
// the parser through the same shape check the lists use, so what would read
// as something else — a rule under a line of text is a setext underline — is
// refused before the live document is touched. `run(doc)` does the edit on
// the document it is given and hands back `{ block, at }`: a block to check
// around, and where the caret goes.
function modelInputGuarded(run, inputType) {
  const doc = modelCurrentDocument();
  if (!doc) return false;
  const trial = modelForkDocument(doc);
  const tried = run(trial);
  if (!tried || !modelSettleShape(trial, tried.block, md)) return false;
  const done = run(doc);
  if (!done || !modelSettleShape(doc, done.block, md)) return false;
  modelPendingMarks = null;
  modelEnsureBlock(doc, md);
  modelRender(editor, doc, md, done.at);
  modelInputAnnounce(inputType);
  return true;
}

/**
 * Insert → Horizontal rule: a rule at the caret, splitting the block there. A
 * selection is not replaced — the rule goes in at its start — because the
 * deletion that would take the selection out has to happen on the fork as
 * well, and a rule over a selection is rare enough not to earn that.
 */
function modelInputRule() {
  const doc = modelCurrentDocument();
  if (!doc) return false;
  const at = modelReadSelection(editor, doc);
  if (!at || !at.block.inlines) return true;
  if (modelInputCellRefusal(doc, at)) return true;
  const fallback = typeof markdownStyle === "object" && markdownStyle ? markdownStyle.hr : undefined;
  const ok = modelInputGuarded((d) => {
    const block = modelBlockById(d, at.block.id);
    const made = block && modelInsertRule(d, block, at.offset, md, fallback);
    return made && { block: made.rule, at: made.at };
  }, "insertHorizontalRule");
  // The one place it is refused in practice: the start of a bullet, where the
  // bullet would be left empty and the rule read as outside the list.
  if (!ok && typeof notify === "function") {
    const opening = at.offset === 0 && modelItemAffix(at.block);
    notify(opening && opening.first ? "A rule cannot go at the start of a list item." : "A rule cannot go there.",
      { severity: "info" });
  }
  return true;
}

/**
 * Insert → Table, and the table controls in the Format menu. Stage 3's slice 5.
 *
 * Each runs on a fork of the document first and on the real one only if the
 * fork was accepted, the way the lists' commands do: the model's table commands
 * mutate as they go and ask the parser at the end, and a refusal must leave
 * nothing behind. A refusal comes back as a sentence, which is the notice.
 */
function modelInputTableRun(doc, cell, run, inputType) {
  const trial = modelForkDocument(doc);
  const tried = run(trial, modelBlockById(trial, cell.id));
  if (!tried || tried.refused) {
    if (typeof notify === "function") notify(tried ? tried.refused : "That cannot be done there.", { severity: "info" });
    return true;
  }
  const done = run(doc, cell);
  if (!done || done.refused) return true;
  modelPendingMarks = null;
  modelRender(editor, doc, md, done.at);
  modelInputAnnounce(inputType);
  return true;
}

// What each control does to the cell the caret is in. `offset` is where the
// caret was, for the one that does not move it.
const MODEL_TABLE_OPS = {
  "table-row-above": (d, cell) => modelTableInsertRow(d, cell, false, md),
  "table-row-below": (d, cell) => modelTableInsertRow(d, cell, true, md),
  "table-col-left": (d, cell) => modelTableInsertColumn(d, cell, false, md),
  "table-col-right": (d, cell) => modelTableInsertColumn(d, cell, true, md),
  "table-delete-row": (d, cell) => modelTableDeleteRow(d, cell, md),
  "table-delete-column": (d, cell) => modelTableDeleteColumn(d, cell, md),
  "table-delete": (d, cell) => modelTableDelete(d, modelTableOf(cell), md),
};
const MODEL_TABLE_ALIGNS = { "table-align-left": "left", "table-align-center": "center", "table-align-right": "right" };

function modelInputTable(action) {
  const doc = modelCurrentDocument();
  if (!doc) return false;
  const at = modelReadSelection(editor, doc);
  if (!at || at.block.kind !== "cell") {
    if (typeof notify === "function") notify("Put the caret in a table first.", { severity: "info" });
    return true;
  }
  if (action in MODEL_TABLE_ALIGNS) {
    return modelInputTableRun(doc, at.block,
      (d, cell) => modelTableAlign(d, cell, MODEL_TABLE_ALIGNS[action], md, at.offset), "formatTableAlign");
  }
  const op = MODEL_TABLE_OPS[action];
  return op ? modelInputTableRun(doc, at.block, op, "formatTable") : false;
}

// Whether the caret is in a table, and which way its column is aligned: what
// the menu disables and checks by when it opens.
function modelInputTableState() {
  const doc = modelCurrentDocument();
  const at = doc ? modelReadSelection(editor, doc) : null;
  if (!at || at.block.kind !== "cell") return null;
  return { align: modelTableAlignment(at.block) };
}

function modelInputInsertTable() {
  const doc = modelCurrentDocument();
  if (!doc) return false;
  const at = modelReadSelection(editor, doc);
  if (!at || !at.block.inlines) return true;
  if (modelInputCellRefusal(doc, at)) return true;
  const ok = modelInputGuarded((d) => {
    const block = modelBlockById(d, at.block.id);
    const made = block && modelInsertTable(d, block, at.offset, md);
    return made && { block: made.table, at: made.at };
  }, "insertFromPaste");
  if (!ok && typeof notify === "function") notify("A table cannot go there.", { severity: "info" });
  return true;
}

/**
 * Tab, Shift+Tab and Enter in a cell. The cell they arrive in selects its
 * content, so typing replaces it, which is what a cell is in every editor
 * people come from. Tab goes along the cells in reading order and Enter goes
 * down the column; at the end of the table, Tab adds a row and so does Enter on
 * the last row. Shift+Tab at the first cell does nothing. A selection across
 * cells does nothing: there is no one place it means to go.
 */
function modelInputTableSelect(cell) {
  const length = modelInlineText(cell.inlines || []).length;
  return length ? { block: cell, offset: 0, to: { block: cell, offset: length } } : { block: cell, offset: 0 };
}

function modelInputTableMove(key, backward) {
  const doc = modelCurrentDocument();
  if (!doc) return false;
  const at = modelReadSelection(editor, doc);
  if (!at || at.block.kind !== "cell") return false;
  if (at.to && at.to.block !== at.block) return true;
  const cell = at.block;
  const next = (from) => (key === "tab" ? modelTableCellBeside(from, backward ? -1 : 1) : modelTableCellBelow(from));
  const target = next(cell);
  if (target) {
    modelApplySelection(editor, modelInputTableSelect(target));
    return true;
  }
  if (backward) return true;
  return modelInputTableRun(doc, cell, (d, from) => {
    const added = modelTableInsertRow(d, from, true, md);
    if (!added || added.refused) return added;
    const landed = next(from);
    return { at: landed ? modelInputTableSelect(landed) : added.at };
  }, "formatTable");
}

// Backspace at the start of the paragraph after a table goes into the table's
// last cell instead of merging: cells never merge, and a paragraph cannot go
// into one. Nothing is deleted.
function modelInputAfterTable(doc) {
  const at = modelReadSelection(editor, doc);
  if (!at || at.to || at.offset !== 0 || at.block.kind === "cell") return false;
  const before = modelLeafBeside(doc, at.block, -1);
  if (!before || before.kind !== "cell") return false;
  modelApplySelection(editor, { block: before, offset: modelInlineText(before.inlines || []).length });
  return true;
}

/**
 * Insert → Table of contents: `markdown`, which outline.js builds from its own
 * nested list, goes in after the caret's top-level block, or at the start of
 * the document when the caret is not in it.
 */
function modelInputToc(markdown) {
  const doc = modelCurrentDocument();
  if (!doc) return false;
  const at = modelReadSelection(editor, doc);
  if (at && modelInputCellRefusal(doc, at)) return true;
  return modelInputGuarded((d) => {
    const block = at ? modelBlockById(d, at.block.id) : null;
    const first = modelInsertAfter(d, block, modelParse(markdown, md).blocks);
    const caret = at && block ? { block, offset: at.offset } : null;
    return first && { block: first, at: caret };
  }, "insertFromPaste");
}

// Edit → Clear document: everything gone, one ordinary undo step.
function modelInputClear() {
  const doc = modelCurrentDocument();
  if (!doc) return false;
  const paragraph = modelClearDocument(doc, md);
  modelPendingMarks = null;
  modelRender(editor, doc, md, paragraph ? { block: paragraph, offset: 0 } : null);
  modelInputAnnounce("deleteContent");
  return true;
}

const MODEL_BLOCK_LEVELS = { p: 0, h1: 1, h2: 2, h3: 3, h4: 4, h5: 5, h6: 6 };

/**
 * Paragraph and Heading 1–6 under the model core, slice 7's step 5: every leaf
 * the selection touches, whole, since there is no such thing as half a
 * heading. A selection touching a table cell is refused with a notice, since a
 * cell holds one line (stage 3's slice 4), and a heading inside a list item is
 * refused, TODO 1.1.5's answer.
 */
function modelInputBlockFormat(format) {
  const doc = modelCurrentDocument();
  if (!doc || !(format in MODEL_BLOCK_LEVELS)) return false;
  const at = modelReadSelection(editor, doc);
  if (!at) return true;
  if (modelInputCellRefusal(doc, at)) return true;
  let changed = false;
  for (const range of modelSelectedRanges(doc, at)) {
    if (modelSetHeading(doc, range.block, MODEL_BLOCK_LEVELS[format], md)) changed = true;
  }
  if (!changed) return true;
  return modelInputBlockShown(doc, at);
}

/**
 * Insert → Image…, stage 3's slice 2. One dialog with three fields — the
 * address, the description and an optional title — filled in when the
 * selection is exactly one image, which it then changes; otherwise the image
 * goes in at the caret, or in place of a selection inside one block. The
 * selection is read before the dialog takes focus, the document is checked to
 * be the same one after it closes, and the change runs on a fork first, since
 * replacing a selection deletes before the parser has judged the result.
 */
async function modelInputImage() {
  const doc = modelCurrentDocument();
  if (!doc) return false;
  const at = modelReadSelection(editor, doc);
  if (!at) return true;
  const to = at.to || at;
  const say = (message) => {
    if (typeof notify === "function") notify(message, { severity: "info" });
    return true;
  };
  if (to.block !== at.block || !at.block.inlines) {
    return say("Put the caret in a paragraph, a heading or a list item to insert an image.");
  }
  const block = at.block;
  const from = Math.min(at.offset, to.offset);
  const end = Math.max(at.offset, to.offset);
  const existing = modelImageAt(block, from, end);
  const current = existing ? modelImageFields(existing.node) : { src: "", alt: "", title: "" };
  const answer = typeof askForInput === "function"
    ? await askForInput("", {
      title: existing ? "Edit image" : "Insert image",
      fields: [
        { name: "src", label: "Image address", placeholder: "https://example.com/picture.png", value: current.src },
        { name: "alt", label: "Description", placeholder: "What the image shows", value: current.alt, prose: true },
        { name: "title", label: "Title (optional)", placeholder: "Shown on hover", value: current.title, prose: true },
      ],
      confirmLabel: existing ? "Update" : "Insert",
    })
    : null;
  if (answer === null) return true;
  if (modelCurrentDocument() !== doc) return true;
  if (!answer.src) return say("An image needs an address.");
  editor.focus();
  const env = modelReferenceEnv(doc, md);
  const trial = modelForkDocument(doc);
  const tried = modelSetImage(modelBlockById(trial, block.id), from, end, answer, md, env);
  if (!tried) {
    return say("That address cannot be used for an image.");
  }
  const range = modelSetImage(block, from, end, answer, md, env);
  if (!range) return true;
  modelPendingMarks = null;
  return modelInputShow(doc, block, { block, offset: range.to }, "insertImage");
}

/**
 * Insert → Link…, slice 7's step 4. The same dialog and the same four cases as
 * the old core — wrap a selection, insert the address at a bare caret,
 * retarget the link the caret is in, or unlink it when the address is left
 * empty — with the model doing each. The selection is read in model
 * coordinates **before** the dialog takes focus, and the document is checked
 * to be the same one after it closes.
 */
async function modelInputLink() {
  const doc = modelCurrentDocument();
  if (!doc) return false;
  const at = modelReadSelection(editor, doc);
  if (!at) return true;
  const to = at.to || at;
  if (to.block !== at.block) {
    if (typeof notify === "function") notify("Select inside a single block to make a link.", { severity: "info" });
    return true;
  }
  const block = at.block;
  if (!block.inlines) return true;
  const from = Math.min(at.offset, to.offset);
  const end = Math.max(at.offset, to.offset);
  const existing = modelLinkAt(block, from, end);
  const current = existing ? existing.node.token.attrGet("href") || "" : "";
  const answer = typeof askForInput === "function"
    ? await askForInput("Link address", {
      title: existing ? "Edit link" : "Insert link",
      placeholder: "https://example.com",
      value: current,
      confirmLabel: existing ? "Update" : "Insert",
    })
    : null;
  if (answer === null) return true;
  if (modelCurrentDocument() !== doc) return true;
  const href = typeof normaliseLinkHref === "function" ? normaliseLinkHref(answer) : answer.trim();
  if (!existing && !href) return true;
  editor.focus();
  const range = modelSetLink(block, from, end, href, md, modelReferenceEnv(doc, md));
  if (!range) return true;
  modelPendingMarks = null;
  const selection = from === end && !existing
    ? { block, offset: range.to }
    : { block, offset: range.from, to: { block, offset: range.to } };
  return modelInputShow(doc, block, selection, "insertLink");
}

// The same for Code, which is not a mark: a code span is a leaf, and a code
// block a kind of block.
// The same for the block formats — Heading 1–6, the two lists and Blockquote.
function modelInputBlockState(format) {
  const doc = modelCurrentDocument();
  if (!doc) return "none";
  const at = modelReadSelection(editor, doc);
  return at ? modelBlockState(doc, at, format) : "none";
}

function modelInputCodeState() {
  const doc = modelCurrentDocument();
  if (!doc) return "none";
  const at = modelReadSelection(editor, doc);
  return at ? modelCodeState(doc, at) : "none";
}

// The marks every character of `[start, end)` carries, by kind, or null for an
// empty range: what text typed over that range should carry.
function modelInputMarksOf(block, start, end) {
  if (start === end || !block.inlines) return null;
  const marks = new Map();
  for (const kind of MODEL_MARK_KINDS) {
    const covers = modelMarkCovers(block, start, end, kind);
    if (covers !== null) marks.set(kind, covers);
  }
  return marks.size ? marks : null;
}

// The same for a selection across blocks: a mark holds where every block's part
// of the selection has it.
function modelInputMarksAcross(doc, span) {
  const parts = modelSelectedRanges(doc, { ...span.from, to: span.to })
    .map((part) => modelInputMarksOf(part.block, part.from, part.to)).filter(Boolean);
  if (!parts.length) return null;
  return new Map([...MODEL_MARK_KINDS].map((kind) => [kind, parts.every((marks) => marks.get(kind) === true)]));
}

/**
 * Give text just typed the marks it should have, after the splice.
 *
 * **Typing over a selection keeps what the selection was marked with**, which
 * is stage 0's open finding: a new run inherits from what was deleted when
 * something was, and from the left otherwise — so typing over a fully bold
 * word gives bold, where the boundary rule alone would give whatever sits to
 * the left of the selection. And a bare caret's pending marks are applied
 * here, to the text typed where they were set.
 */
function modelInputMarkTyped(doc, block, start, end, offset, text, inherit) {
  let marks = inherit;
  const pending = modelPendingMarks;
  modelPendingMarks = null;
  if (!marks && start === end && pending && pending.doc === doc &&
      pending.block === block && pending.offset === start) marks = pending.marks;
  if (!marks || offset <= start) return;
  for (const [kind, want] of marks) {
    if (modelInputCaretHas(block, offset, kind) === want) continue;
    modelSetMark(block, start, offset, kind, want, md,
      modelMarkPreference(doc, kind, modelInputMarkFallback(kind)), modelReferenceEnv(doc, md));
  }
  // A mark never starts with a space, so a space typed first leaves the marks
  // waiting for the letter after it.
  if (marks === (pending && pending.marks) && !text.trim()) {
    modelPendingMarks = { doc, block, offset, marks };
  }
}

// Anything that moves the caret away from a pending mark drops it.
function modelInputSelectionMarks() {
  const pending = modelPendingMarks;
  if (!pending) return;
  const doc = modelCurrentDocument();
  const at = doc === pending.doc ? modelReadSelection(editor, doc) : null;
  if (!at || at.to || at.block !== pending.block || at.offset !== pending.offset) modelPendingMarks = null;
}

// ── Equations by typing ──────────────────────────────────────────────────────
//
// Slice 7's step 10, on probation: docs/REWRITE.md has the decisions and the
// tripwire. `model.js` finds, converts and reveals; this decides when. A span
// converts once the caret is outside it and not sitting straight after its
// closing `$` — `mathSpan` says no to a closing `$` followed by a digit, and at
// the end of the text it cannot see one coming, so `$5 and $` must wait to see
// whether `10` follows. That one rule covers every trigger the plan names: the
// next character typed, Enter (the caret goes to the next block), and the caret
// leaving by any other route, which is the `selectionchange` below.

/**
 * The edit a typed equation would come from: `{ doc, id, at }`, the block and
 * the offset the last text edit left the caret at. Only a span touching that
 * offset is considered, so a plain-text paste of `$x$` stays the literal text
 * it was pasted as unless somebody types against it.
 *
 * Set by a text edit or a deletion inside one block, kept across Enter and
 * Shift+Enter — the two edits whose whole point here is that the caret moves
 * on — and dropped by every other announcement. Keyed on the document object,
 * so an undo, which installs a different one, leaves it describing nothing.
 */
let modelMathPending = null;
let modelMathNext = null;
const MODEL_MATH_KEEPS = new Set(["insertParagraph", "insertLineBreak"]);

/**
 * The conversion just made, `{ doc, id, source }`, until anything else
 * happens. If the next thing is a different document — an undo — the user
 * took the conversion back, and it is **declined**: that span in that block
 * is left as text until its text changes, or the very next keystroke would
 * convert it straight back.
 */
let modelMathLast = null;
const modelMathDeclined = new Set();

function modelMathKey(id, source) {
  return id + "\n" + source;
}

/**
 * Convert the pending span if the caret has left it. `leaving` is true when
 * the caret is known to be elsewhere whatever the selection says.
 *
 * Its own undo step, announced as `insertEquation`, so Ctrl+Z straight after
 * gives back exactly the text that was typed.
 */
function modelInputSettleMath(leaving) {
  if (modelInputComposing()) return false;
  const doc = modelCurrentDocument();
  if (modelMathLast && modelMathLast.doc !== doc) {
    modelMathDeclined.add(modelMathKey(modelMathLast.id, modelMathLast.source));
    modelMathLast = null;
  }
  const pending = modelMathPending;
  if (!pending || !doc) return false;
  if (pending.doc !== doc) {
    modelMathPending = null;
    return false;
  }
  const block = modelBlockById(doc, pending.id);
  if (!block || !block.inlines) {
    modelMathPending = null;
    return false;
  }

  const caret = leaving ? null : modelReadSelection(editor, doc);
  if (caret && caret.to) return false; // a selection is being made; wait for it
  const here = caret && caret.block === block ? caret.offset : null;
  const span = modelMathCandidates(block).find((candidate) =>
    candidate.start <= pending.at && pending.at <= candidate.end + 1 &&
    !modelMathDeclined.has(modelMathKey(block.id, candidate.source)) &&
    (here === null || here <= candidate.start || here > candidate.end));
  if (!span) {
    if (here === null) modelMathPending = null;
    return false;
  }

  if (modelMathConvert(block, span.start, span.end, md) === null) {
    modelMathPending = null;
    return false;
  }
  modelMathPending = null;
  // The caret where it was, moved back by the TeX the atom now stands for when
  // it was after it.
  const at = here === null
    ? caret
    : { block, offset: here > span.end ? here - (span.end - span.start) + 1 : here };
  modelInputShow(doc, block, at, "insertEquation");
  modelMathLast = { doc, id: block.id, source: span.source };
  // Said out loud, because text turning into something else as the caret moves
  // on reads as a glitch unless the editor owns up to it — and the toast is
  // where the way back is named. Feature-tested: front/input-check.html ships
  // no notify.js, and toolbar.js is what knows Cmd from Ctrl.
  if (typeof notify === "function") {
    const keys = typeof shortcutLabel === "function" ? shortcutLabel("Ctrl+Z") : "Ctrl/Cmd+Z";
    notify(`Converted to an equation. ${keys} keeps it as text.`);
  }
  return true;
}

/**
 * Backspace into an equation shows its source instead of deleting it, and
 * Delete does the same from the other side. Only from a bare caret: an
 * equation that is selected, or part of a wider selection, is deleted like
 * anything else, which is how a whole one is removed.
 */
function modelInputRevealMath(doc, span, inputType) {
  const backward = inputType === "deleteContentBackward";
  if (!backward && inputType !== "deleteContentForward") return false;
  const live = window.getSelection();
  if (!live || !live.isCollapsed) return false;
  if (span.from.block !== span.to.block) return false;
  const block = span.from.block;
  const start = Math.min(span.from.offset, span.to.offset);
  if (Math.max(span.from.offset, span.to.offset) !== start + 1) return false;
  const offset = modelMathReveal(block, start, backward);
  if (offset === null) return false;
  // Revealed on purpose, so a decline from an earlier undo no longer applies:
  // leaving the source is meant to re-form it.
  const revealed = modelMathCandidates(block).find((candidate) => candidate.start === start);
  if (revealed) modelMathDeclined.delete(modelMathKey(block.id, revealed.source));
  modelMathNext = { doc, id: block.id, at: offset };
  return modelInputShow(doc, block, { block, offset }, "deleteEquation");
}

function modelInputSelectionMath() {
  modelInputSettleMath(false);
}

/**
 * Enter and Backspace on an empty item, which are the two hand-rolled clusters
 * arriving as model rules — see `modelEmptyItemKey`.
 *
 * Asked before the generic handling and answering for itself, because what the
 * engine would report for either is a deletion or a split of a block that holds
 * nothing: the shape is the same and the intent is not.
 */
function modelInputEmptyItem(doc, backspace) {
  const at = modelReadSelection(editor, doc);
  if (!at || at.block.kind === "cell") return false;
  const item = modelItemAncestor(at.block);
  if (!item || !modelIsEmptyBlock(item)) return false;
  if (backspace && at.offset !== 0) return false;
  const landed = modelEmptyItemKey(doc, item, md, backspace);
  return modelInputRestructure(doc, landed, backspace ? "deleteContentBackward" : "insertParagraph");
}

// A cell holds one line, so Shift+Enter there does nothing, and Enter moves
// down a row (modelInputTableMove).
function modelInputInCell(span) {
  return !!span && !modelInputApart(span) && (span.from.block.kind === "cell" || span.to.block.kind === "cell");
}

// The same for Enter and Shift+Enter over a selection. One that runs to a table's
// last cell can end outside the table, as WebKit's triple-click there does and a
// drag to just below it, so it is asked as narrowed. One that takes the whole
// table, or what stands before it, is no cell's.
function modelInputInCells(doc, span) {
  if (modelInputInCell(span)) return true;
  const cut = modelInputReplaced(doc, span);
  if (!cut.whole) return modelInputInCell(cut);
  const table = cut.from.block.kind === "cell" && modelTableOf(cut.from.block);
  if (!table || table !== modelTableOf(cut.to.block)) return false;
  return cut.from.offset > 0 || cut.from.block !== modelInputLeaves({ blocks: [table] })[0];
}

// Whether a selection runs between two blocks that have no text in common to
// join — code, a cell, a rule, an empty item — and are not cells of one table
// (tasks/selection-out-of-code-or-table.md).
function modelInputApart(span) {
  const { from, to, past } = span;
  if (!span.selected) return false;
  const plain = (block) => !!block.inlines && block.kind !== "cell";
  // Whole blocks, up to one that is left alone or past one that holds no text.
  if (span.whole) return !plain(from.block);
  if (past && past !== to.block && !plain(past)) return true;
  if (from.block === to.block || (plain(from.block) && plain(to.block))) return false;
  return !modelTableOf(from.block) || modelTableOf(from.block) !== modelTableOf(to.block);
}

/**
 * Enter. Slice 4's step 2.
 *
 * A selection is deleted first and the split happens where it collapsed, which
 * is what every editor does and what the model already has the pieces for. In a
 * fence there is no split to make — its content is source — so Enter is a
 * newline in the body, which is also what it does today.
 */
function modelInputParagraph(doc, span) {
  if (!span) return false;
  if (modelInputInCells(doc, span)) return modelInputTableMove("enter", false) || true;
  const target = modelInputRetarget(doc, span);

  let block = target.from.block;
  let offset = target.from.offset;
  let structural = false;
  if (!target.collapsed) {
    const landed = modelInputDelete(doc, target);
    if (!landed) return false;
    block = landed.block;
    offset = landed.offset;
    structural = landed.structural;
    // A cell holds one line, so there the deletion is all Enter does.
    if (block.kind === "cell") return modelInputRestructure(doc, landed, "deleteContentBackward");
  }

  if (modelBearsSource(block)) {
    const at = modelSourceSplice(block, offset, offset, "\n", md);
    if (at === null) return false;
    if (structural) return modelInputRestructure(doc, { block, offset: at }, "insertParagraph");
    return modelInputShow(doc, block, { block, offset: at }, "insertParagraph");
  }

  const landed = modelInsertParagraph(doc, block, offset, md);
  if (!landed) return false;
  return modelInputRestructure(doc, landed, "insertParagraph");
}

/**
 * Shift+Enter. Slice 4's step 4.
 *
 * The spelling comes from `sniffMarkdownStyle`'s document-wide answer, read
 * here and handed over rather than reached for in model.js — the same boundary
 * the parser injection draws. `markdownStyle` is app.js's, which is why this
 * file loads after it.
 */
function modelInputLineBreak(doc, span) {
  if (!span) return false;
  if (modelInputInCells(doc, span)) return true;
  const target = modelInputRetarget(doc, span);
  // An ATX heading is one line, as a cell is, so Shift+Enter there does
  // nothing — asked before a selection is deleted for a break never made.
  // The break lands where the selection starts, so that is the block asked.
  if (modelIsAtxHeading(target.from.block)) return true;
  let block = target.from.block;
  let offset = target.from.offset;
  let structural = false;
  if (!target.collapsed) {
    const landed = modelInputDelete(doc, target);
    if (!landed) return false;
    block = landed.block;
    offset = landed.offset;
    // A deletion that took whole blocks can land the caret in a heading
    // before them; the selection is gone, as asked, and the break is not made.
    if (modelIsAtxHeading(block) || block.kind === "cell") return modelInputRestructure(doc, landed, "deleteContentBackward");
    structural = landed.structural;
  }
  // In a fence a line break is a newline in the body, as Enter's is: its
  // content is source and holds no break to make.
  if (modelBearsSource(block)) {
    const at = modelSourceSplice(block, offset, offset, "\n", md);
    if (at === null) return false;
    if (structural) return modelInputRestructure(doc, { block, offset: at }, "insertLineBreak");
    return modelInputShow(doc, block, { block, offset: at }, "insertLineBreak");
  }
  const spelling = typeof markdownStyle === "object" && markdownStyle ? markdownStyle.hardBreak : "  ";
  const at = modelInsertBreak(block, offset, spelling);
  if (at === null) return false;
  // A deletion that took blocks away shows only in the whole document.
  if (structural) return modelInputRestructure(doc, { block, offset: at }, "insertLineBreak");
  return modelInputShow(doc, block, { block, offset: at }, "insertLineBreak");
}

/**
 * Tab and Shift+Tab, and the Format menu's two items, which ask the identical
 * question. Hands back whether it answered.
 */
function modelIndentAtCaret(outdent) {
  const doc = modelCurrentDocument();
  if (!doc) return false;
  const at = modelReadSelection(editor, doc);
  if (!at) return true;
  // Format → Indent and Outdent reach here without Tab's guard: from a cell
  // in a table inside a list item they would move the whole item.
  if (modelInputCellRefusal(doc, at)) return true;
  const item = modelItemAncestor(at.block);
  if (!item) return true;
  const moved = outdent ? modelOutdentItem(doc, item) : modelIndentItem(doc, item);
  if (!moved) return true;
  modelRender(editor, doc, md, at);
  modelInputAnnounce(outdent ? "formatOutdent" : "formatIndent");
  return true;
}

/**
 * Tab is the first thing this layer binds that is not an `inputType`, and it
 * has to be: a keydown is where Tab arrives, and no engine reports it as an
 * editing intention. It is also the shape slice 7's format shortcuts take.
 *
 * **Outside a list, a table and a code block Tab keeps its default job of
 * leaving the editor**, which is a keyboard user's only way out and is today's
 * rule kept rather than re-decided. In a code block it indents, and Shift+Tab
 * leaves once there is no indent to take.
 */
// The last format a key applied: `{ kind, time }`. A `formatBold` or
// `formatItalic` raised by the same keystroke is then ignored, or the two would
// cancel out — the keydown's `preventDefault` should stop the engine raising
// one at all, and this is for an engine that raises it anyway.
let modelKeyFormatted = null;
const MODEL_FORMAT_KEYS = { b: "strong", i: "em" };

function modelInputKeydown(event) {
  // Shift+Enter is taken here, not from the `beforeinput` it raises, because
  // **WebKit raises `insertParagraph` for it** — in a table cell (measured
  // 2026-11-01) and, under Playwright on 2026-12-07, everywhere else too,
  // where Chromium and Firefox send `insertLineBreak`. Read from the
  // `beforeinput`, Shift+Enter in WebKit was Enter: a new paragraph, a new
  // item, a row down. Taken at the key, it is one line break in every engine
  // and every block, and the empty-item and quote rules, which are Enter's,
  // are never asked. Cancelling the keydown means no `beforeinput` follows.
  // `keyCode` 229 is a key an IME took: WebKit raises `compositionend` before
  // the keydown of the key that commits, so that keydown says `isComposing`
  // false, and taking it would put a break after the committed text.
  if (event.key === "Enter" && event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey &&
      !event.isComposing && event.keyCode !== 229) {
    const doc = modelCurrentDocument();
    if (!doc || modelInputComposing()) return;
    event.preventDefault();
    modelInputLineBreak(doc, modelInputSpan(event, doc));
    return;
  }
  // Ctrl/Cmd+B and Ctrl/Cmd+I, slice 7's step 8 and TODO 1.7 for the model
  // core. Matched on a lowercased `key`, CLAUDE.md's rule, so Caps Lock does not
  // hand the key back to the browser. `preventDefault` takes it from the
  // engine, which in Gecko on macOS opens the bookmarks sidebar and in WebKit
  // does nothing at all.
  const key = (event.key || "").toLowerCase();
  if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && !event.isComposing &&
      MODEL_FORMAT_KEYS[key]) {
    event.preventDefault();
    modelKeyFormatted = { kind: MODEL_FORMAT_KEYS[key], time: performance.now() };
    modelInputFormat(MODEL_FORMAT_KEYS[key]);
    return;
  }
  // Backspace at the start of a quote's first block, taken here as well as
  // from `beforeinput`, because **WebKit raises no `beforeinput` for a
  // Backspace at the very start of the document** — measured 2026-10-27 in
  // Playwright's WebKit, where a quote opening the document never heard the
  // key while Chromium sent `deleteContentBackward`. Cancelling the keydown
  // means no `beforeinput` follows, so the rule runs once either way.
  if (event.key === "Backspace" && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey &&
      !event.isComposing && event.keyCode !== 229) {
    const doc = modelCurrentDocument();
    if (doc && modelInputQuoteKey(doc, true)) event.preventDefault();
    return;
  }
  if (event.key !== "Tab" || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
  const doc = modelCurrentDocument();
  if (!doc) return;
  const at = modelReadSelection(editor, doc);
  // Taken in a cell and moves between cells: left to the engine, Tab would
  // take focus out of the editor.
  if (at && at.block.kind === "cell") {
    event.preventDefault();
    modelInputTableMove("tab", event.shiftKey === true);
    return;
  }
  if (at && modelItemAncestor(at.block)) {
    event.preventDefault();
    modelIndentAtCaret(event.shiftKey === true);
    return;
  }
  if (at && modelInputIndentCode(doc, at, event.shiftKey === true)) event.preventDefault();
}

// Tab and Shift+Tab in a code block outside a list. Answers false where the key
// is not the block's — no code block, a selection past its end, or no indent for
// Shift+Tab to take — and it then leaves the editor, so a keyboard user is never
// held in one (tasks/code-block-lines-and-tab.md). Chromium ends a triple-click
// on a block's last line at the start of the block after, which is not past it.
function modelInputIndentCode(doc, at, outdent) {
  if (!modelBearsSource(at.block)) return false;
  let to = at.to || at;
  if (to.block !== at.block && to.offset === 0 && modelLeafBeside(doc, at.block, 1) === to.block) {
    to = { block: at.block, offset: modelSourceText(at.block).length };
  }
  if (to.block !== at.block) return false;
  const range = modelIndentSource(at.block, Math.min(at.offset, to.offset), Math.max(at.offset, to.offset), outdent, md);
  // Tab over blank lines alone indents nothing and is still the block's.
  if (!range) return !outdent;
  modelInputShow(doc, at.block, { block: at.block, offset: range.from, to: { block: at.block, offset: range.to } },
    outdent ? "formatOutdent" : "formatIndent");
  return true;
}

// A code block wider than the page scrolls, and Chromium and Firefox make
// whatever scrolls a stop for Tab, so a Tab leaving the editor landed on the
// next one, and one coming back from below landed on the last. Taken out of the
// order for this one key, wherever on the page it is pressed, and put back once
// the engine has moved the focus: kept, a `tabindex` makes a click on the block
// take the focus from the editor in Firefox, and is markup in the document.
function modelInputPassScrollers(event) {
  if (event.key !== "Tab" || event.defaultPrevented) return;
  const blocks = [...editor.querySelectorAll("pre")];
  for (const block of blocks) block.setAttribute("tabindex", "-1");
  setTimeout(() => { for (const block of blocks) block.removeAttribute("tabindex"); }, 0);
}

/**
 * Tell the rest of the app that the document changed.
 *
 * The repo's convention since long before this: a programmatic edit raises a
 * synthetic `input` event, and autosave, the dirty flag, the outline and the
 * undo stack all hang off exactly that. It matters more here than anywhere,
 * because `preventDefault()` on the `beforeinput` means the engine will not
 * raise one — so an edit that forgot this would be invisible to every one of
 * them, and the toolbar would go on claiming the document matches the file.
 *
 * `inputType` is carried because undo.js coalesces on it.
 */
function modelInputAnnounce(inputType) {
  modelLastTyped = modelPendingTyped;
  modelPendingTyped = null;
  modelMathPending = modelMathNext || (MODEL_MATH_KEEPS.has(inputType) ? modelMathPending : null);
  modelMathNext = null;
  modelMathLast = null;
  const event = typeof InputEvent === "function"
    ? new InputEvent("input", { inputType, bubbles: true })
    : new Event("input", { bubbles: true });
  editor.dispatchEvent(event);
}

/**
 * What the last keystroke typed: `{ block, from, to }`, or null.
 *
 * Set by a text edit through `modelInputWrite` and **replaced on every
 * announcement**, so any other edit — a deletion, an Enter, a paste, a
 * composition — clears it. An undo installs a fresh copy of the document with
 * its own block objects, so a record from before it can never match again.
 */
let modelLastTyped = null;
let modelPendingTyped = null;

/**
 * Whether a text edit rewrites exactly what the last keystroke typed.
 *
 * The macOS press-and-hold accent. Hold `e` and the engine types it as an
 * ordinary edit; pick `é` from the popup and it replaces that `e` — as an
 * `insertText` whose target range covers it in Firefox, and as an
 * `insertReplacementText` doing the same in Safari, both measured on
 * `front/input-check.html`. The wait on the popup is far past the coalescing
 * window, so without a join one Cmd+Z took back the accent and left a bare
 * vowel nobody typed.
 *
 * **Keyed on the model, not on the selection.** The first version asked
 * whether the selection was collapsed while the range was not, and still
 * failed in Firefox — macOS marks the vowel while the popup is up. What both
 * engines agree on is where the range *is*: inside what was just typed, ending
 * where it ended. Selecting a word typed earlier and typing over it fails that,
 * and stays its own step.
 */
function modelInputRevises(block, start, end) {
  const last = modelLastTyped;
  return !!last && start < end && last.block === block &&
    end === last.to && start >= last.from;
}

/**
 * Every `beforeinput`, cancelled.
 *
 * **Cancelled first and unconditionally**, before anything is looked at, which
 * is the property the whole design rests on: an `inputType` this slice has
 * never heard of is a keystroke that does nothing, rather than one the engine
 * gets to act on behind the model's back. A handler that cancelled only what it
 * understood would leave the DOM and the model to drift apart on exactly the
 * inputs nobody thought of.
 *
 * The one type that cannot be cancelled is `insertCompositionText`, and the
 * spec says so: an IME has to write into the DOM while composing. Calling
 * `preventDefault()` on it is a harmless no-op, and the real handling is the
 * composition pair below.
 */
function modelInputBeforeInput(event) {
  event.preventDefault();

  const doc = modelCurrentDocument();
  if (!doc) return;
  // The engine owns the node under the caret until compositionend. Reading it
  // now would see half a syllable; rendering now would take it away.
  if (modelInputComposing()) return;

  if (MODEL_INPUT_TEXT_TYPES.has(event.inputType)) {
    // **A text edit that carries no text is not a deletion.** Safari sends
    // `insertReplacementText` with `data` null and the text in `dataTransfer`,
    // which is where the specification puts it for that type — and reading
    // `data` alone turned its accent popup into a Backspace that erased the
    // letter. Measured in Safari on 2026-09-28. Anything still empty after both
    // is refused, since writing nothing over a range is a deletion nobody asked
    // for.
    const text = event.data ||
      (event.dataTransfer && event.dataTransfer.getData("text/plain")) || "";
    if (!text) return;
    modelInputWrite(doc, modelInputSpan(event, doc), text);
    return;
  }
  if (MODEL_INPUT_DELETE_TYPES.has(event.inputType)) {
    if (modelInputEmptyItem(doc, true)) return;
    if (event.inputType === "deleteContentBackward" && modelInputQuoteKey(doc, true)) return;
    if (event.inputType === "deleteContentBackward" && modelInputAfterTable(doc)) return;
    modelInputWrite(doc, modelInputSpan(event, doc), "", event.inputType);
    return;
  }
  if (event.inputType === "insertParagraph") {
    if (modelInputEmptyItem(doc, false)) return;
    if (modelInputQuoteKey(doc, false)) return;
    modelInputParagraph(doc, modelInputSpan(event, doc));
    return;
  }
  if (event.inputType === "insertLineBreak") {
    modelInputLineBreak(doc, modelInputSpan(event, doc));
    return;
  }
  // The engine's own undo gesture — the macOS trackpad swipe, a context menu,
  // a mobile keyboard's own button — which means exactly what Ctrl+Z means and
  // so goes to exactly the same place. Cancelled like everything else either
  // way; what this adds is that the intention is now carried out rather than
  // dropped, which is the right default for a type nobody has claimed and the
  // wrong one for this pair.
  //
  // **A bonus entry point rather than the mechanism.** `undo.js` binds the
  // keyboard itself, on `document`, and calls `preventDefault` — which should
  // stop the engine running the default action these types are raised as part
  // of, so a Ctrl+Z should never arrive here as well. *Should*: that is a
  // per-engine fact and it is asked on the check page rather than assumed
  // here, because the shape of any suppression depends on which engine needs
  // one. If a Ctrl+Z ever does raise one of these, the symptom is two steps
  // back for one press — confusing, and recoverable with a redo.
  //
  // Feature-tested because `front/input-check.html` deliberately ships no
  // `undo.js`: it measures this layer against a real engine, not the
  // application around it, so there the event is logged and nothing happens.
  if (event.inputType === "historyUndo") {
    if (typeof undo === "function") undo();
    return;
  }
  // The engine's own format commands, a bonus entry point the way the history
  // pair is: a context menu's Bold, or a keystroke the keydown above did not
  // see. Ignored when the keydown already did the work, or the mark would go
  // on and straight back off.
  const format = MODEL_INPUT_FORMATS[event.inputType];
  if (format) {
    const keyed = modelKeyFormatted;
    if (keyed && keyed.kind === format && performance.now() - keyed.time < 200) return;
    modelInputFormat(format);
    return;
  }
  if (event.inputType === "historyRedo") {
    if (typeof redo === "function") redo();
  }
}

/**
 * Composition, which is decided rather than discovered.
 *
 * `insertCompositionText` cannot be cancelled, so the rule is that from
 * `compositionstart` to `compositionend` the engine owns the one text node
 * under the caret and the model waits. On `compositionend` the block's DOM text
 * is diffed against the model's and the difference applied as a single edit,
 * then rendered — one undo step for one composed word, which is also what the
 * platform's own editors do. Dead keys and the macOS accent popup are
 * compositions and take the same path.
 *
 * The diff is a common prefix and suffix rather than anything cleverer, because
 * a composition replaces one contiguous run: that is what an IME does by
 * construction, and a smarter diff would only be able to disagree with it.
 */
function modelInputCompositionStart() {
  const doc = modelCurrentDocument();
  if (!doc) return;
  const at = modelReadSelection(editor, doc);
  modelComposingBlock = at ? at.block : null;
  // A composition starting somewhere the model cannot name would end by
  // reading a block it never held. Better to know now.
  if (!modelComposingBlock) modelComposingBlock = false;
  const span = modelInputSpan({}, doc);
  // Kept too where the selection's ends are the editor's own and name no block
  // to compose in, as Firefox's Select all does.
  modelComposingSpan = span && !span.collapsed && (!modelComposingBlock || span.from.block !== span.to.block) ? span : null;
}

function modelInputCompositionEnd(event) {
  const block = modelComposingBlock;
  const span = modelComposingSpan;
  modelComposingBlock = null;
  modelComposingSpan = null;
  const doc = modelCurrentDocument();
  // Over a selection that spans blocks the engine has joined their elements in
  // its own way, so no one block's text says what was composed. The document is
  // drawn as the model still holds it, and the text goes in as typed there, or,
  // cancelled, as the deletion the engine made (tasks/typing-over-blocks.md).
  if (doc && span) {
    modelRender(editor, doc, md, { ...span.from, to: span.to });
    const taken = modelInputReplaced(doc, span);
    // Across cells text is refused, so taking it back changes nothing either.
    if (!event.data && !taken.whole && taken.from.block !== taken.to.block && modelInputInCell(taken)) return;
    modelInputWrite(doc, taken, event.data || "", "insertCompositionText");
    return;
  }
  if (!doc || !block) return;

  const el = modelElementFor(editor, block);
  if (!el) return;
  // A code block holds source and no inline tree, so its text is its body,
  // which is what its `<pre>` draws (tasks/composition-in-code-block.md):
  // read as inline text it was "", and the whole block looked composed.
  const source = modelBearsSource(block);
  const was = source ? modelSourceText(block) : modelBlockText(block);
  const now = modelDomText(el);
  if (now === was) return;

  // Compared with U+00A0 read as a space on both sides: the DOM builder draws
  // a space that would collapse as U+00A0 (`modelHoldSpaces`), and comparing
  // that with the model's plain space would rewrite text the composition
  // never touched. Both sides are mapped, not the screen's alone, so a real
  // U+00A0 the model holds — in a code body, which holds no spaces — matches
  // itself rather than ending the common run there. The composed text is
  // taken from the screen as drawn; the splices make a typed U+00A0 a space.
  const nowKey = now.replace(/\u00A0/g, " ");
  const wasKey = was.replace(/\u00A0/g, " ");
  if (nowKey === wasKey) return;
  let head = 0;
  while (head < nowKey.length && head < wasKey.length && nowKey[head] === wasKey[head]) head += 1;
  let tail = 0;
  while (
    tail < nowKey.length - head &&
    tail < wasKey.length - head &&
    nowKey[nowKey.length - 1 - tail] === wasKey[wasKey.length - 1 - tail]
  ) tail += 1;

  const inserted = now.slice(head, now.length - tail);
  const rewrites = was.length - tail > head;
  // A composition that commits a line ending — which is how Firefox hands
  // over a whole string inserted at once — lands as typed text holding one
  // does (tasks/typed-newline-throws.md): what it replaced goes, then the
  // lines land as Paste without formatting lands them.
  if (/[\r\n]/.test(inserted) && !source) {
    modelInputLandLines(doc, block, head, was.length - tail, inserted, "insertCompositionText", rewrites);
    return;
  }
  const offset = source
    ? modelSourceSplice(block, head, was.length - tail, inserted.replace(/\r\n?/g, "\n"), md)
    : modelInlineSplice(block, head, was.length - tail, inserted);
  // Refused: the composition's text is on screen with nothing under it, so the
  // block is drawn again as the model holds it. Nothing changed, so nothing is
  // announced.
  if (offset === null) {
    if (!modelRerenderBlock(editor, block, md, { block, offset: head })) modelRender(editor, doc, md, { block, offset: head });
    return;
  }
  modelRerenderBlock(editor, block, md, { block, offset });
  // A composition that replaced text the model already held is rewriting what
  // was just typed — the press-and-hold accent turning `e` into `é` — so it
  // belongs to that keystroke's undo step rather than being its own. One that
  // only inserted, like a dead key, is an ordinary step. Feature-tested for the
  // reason the history route is: this file's check page ships no undo.js.
  if (rewrites && typeof undoJoin === "function") undoJoin();
  modelInputAnnounce("insertCompositionText");
}

// ── Paste and drop ───────────────────────────────────────────────────────────
//
// Slice 5. Content arriving from outside the document, which is the one thing
// the model cannot produce for itself — so it is also the one place Turndown
// survives into the new core, converting somebody else's HTML on the way in.
// It leaves the save path at stage 4; this is the last thing it does.
//
// **The `paste` and `drop` events rather than `beforeinput`.** Both fire first,
// both carry their data by specification, and cancelling either stops the
// insertion before an `insertFromPaste` or `insertFromDrop` is ever raised.
// `beforeinput` goes on cancelling those types too, which costs nothing and is
// what the design says to do with a type nobody has claimed — so a browser that
// raised one without the event before it still changes nothing behind the
// model's back.

/**
 * HTML from a clipboard or a drag, as blocks.
 *
 * `sanitisePastedHtml` and `normaliseNbsp` exactly as today — a paste should
 * keep its bold, its links and its tables, and only what nobody can see goes —
 * then `htmlFragmentToMarkdown` and `modelParse`. Hands back null when the
 * fragment sanitises to nothing, which is a paste of pure wrappers and is the
 * caller's cue to fall through to the plain text rather than insert an empty
 * string and leave the user wondering where their paste went.
 *
 * **Both converters are app.js's, and both are feature-tested**, which is not
 * defensive coding: `front/input-check.html` deliberately does not load app.js,
 * because what it measures is this layer against a real engine and not the
 * application around it. There the HTML branch falls through to the plain text
 * and the page says so, so the questions that page exists to answer — does the
 * engine hand over `text/html` at all, does cancelling the event stop the
 * insertion, where does a drop land — are still the ones being asked. In both
 * real bundles model-input.js loads after app.js and the test always passes.
 */
function modelPasteBlocks(doc, html) {
  if (!html || !html.trim()) return null;
  if (typeof sanitisePastedHtml !== "function" || typeof htmlFragmentToMarkdown !== "function") return null;
  const clean = sanitisePastedHtml(html);
  if (!clean.trim()) return null;
  const markdown = htmlFragmentToMarkdown(clean);
  if (!markdown.trim()) return null;
  return modelParse(markdown, md).blocks;
}

/**
 * Put a clipboard's two flavours into the document at a model position.
 *
 * HTML first and plain text as the fallback, which is the order the old
 * core's paste always used. **Plain text is never parsed as
 * markdown** — today's behaviour, and the reason Insert → *Paste markdown* is a
 * separate action: that one is this pipeline without the Turndown step.
 *
 * A code block takes the plain text, never parsed. `where` finds the position and
 * deletes the selection there, so it is asked only once there is something to
 * land (tasks/paste-into-code-block.md).
 */
function modelInputPaste(doc, where, html, text, inputType = "insertFromPaste") {
  const blocks = modelPasteBlocks(doc, html) || (text ? modelTextBlocks(doc, md, text) : null);
  if (!blocks || !blocks.length) return false;
  const at = where();
  if (!at) return false;
  if (modelBearsSource(at.block)) {
    // A clipboard with no plain text has only its HTML's markdown to give.
    const plain = text || htmlFragmentToMarkdown(sanitisePastedHtml(html));
    return modelInputPlainText(doc, at, plain, inputType);
  }
  const landed = modelInputInsertBlocks(doc, at, blocks);
  if (!landed) return modelInputNotLanded(doc, at, inputType);
  return modelInputRestructure(doc, landed, inputType);
}

// Content refused where it was to land. The selection it was to replace may be
// gone by then, which is an edit and is shown as one, or the screen would go on
// holding text the document has lost.
function modelInputNotLanded(doc, at, inputType) {
  if (at.deleted) modelInputRestructure(doc, { block: at.block, offset: at.offset }, inputType);
  return false;
}

// Paste, drop, Paste markdown and a drag moving text all land blocks through
// here, and that is where a cell's rule is applied: what lands in a table cell
// is flattened to one line first (stage 3's slice 4). Paste without formatting
// never makes blocks for a cell — it joins its lines with a space where it
// splices — so it does not need to come this way. Anywhere else the blocks
// land as they are.
function modelInputInsertBlocks(doc, at, blocks) {
  const landing = at.block.kind === "cell" ? modelCellBlocks(doc, md, blocks) : blocks;
  if (!landing.length) return null;
  return modelInsertBlocks(doc, at.block, at.offset, landing);
}

// The same place with an empty item given the paragraph typing gives it, so
// content can land there (tasks/paste-into-empty-item.md).
function modelInputFilled(doc, at) {
  const { from } = modelInputRetarget(doc, { from: at, to: at, collapsed: true });
  return from === at ? at : { ...from, deleted: at.deleted };
}

// Where an edit lands: the selection, with any range it covers deleted first.
// Hands back null when the model cannot name the position, which is a refusal
// rather than a guess about where the content should go.
function modelInputCollapsed(doc) {
  const live = window.getSelection();
  if (!live || !live.rangeCount || live.getRangeAt(0).collapsed) {
    const at = modelReadSelection(editor, doc);
    return at && modelInputFilled(doc, at);
  }
  // No event to read a target range off — a menu click and a drop have none —
  // so `modelInputSpan` falls through to the live selection, which is what a
  // paste replaces.
  const span = modelInputSpan({}, doc);
  if (!span) return null;
  if (span.collapsed) return modelInputFilled(doc, span.from);
  const landed = modelInputDelete(doc, { ...modelInputReplaced(doc, span), lands: true });
  return landed ? modelInputFilled(doc, { block: landed.block, offset: landed.offset, deleted: true }) : null;
}

function modelInputPasteEvent(event) {
  const doc = modelCurrentDocument();
  if (!doc || modelInputComposing()) return;
  event.preventDefault();
  const data = event.clipboardData;
  if (!data) return;
  modelInputPaste(doc, () => modelInputCollapsed(doc), data.getData("text/html"), data.getData("text/plain"));
}

/**
 * A drag that started inside the editor is a **move**, not a copy.
 *
 * The engine would raise `deleteByDrag` and `insertFromDrop` as a pair; both
 * are cancelled, so doing only the insert would duplicate the text and leave
 * the original standing — which is the worst of the three possible answers,
 * because it looks like it worked. The source is recorded here, in model
 * coordinates, because by the time `drop` fires the selection has moved.
 */
let modelDragSource = null;

function modelInputDragStart() {
  const doc = modelCurrentDocument();
  if (!doc) return;
  const live = window.getSelection();
  if (!live || !live.rangeCount || live.getRangeAt(0).collapsed) return;
  modelDragSource = modelInputSpan({}, doc);
}

function modelInputDragEnd() {
  modelDragSource = null;
}

/**
 * Say that a drop is welcome here, on every `dragover`.
 *
 * **Without this there is no `drop` event at all**, and that is the spec rather
 * than a quirk: an element accepts a drop only if something cancels `dragover`
 * over it. On the old core nobody had to, because the browser performs the drop
 * *itself* — a `contenteditable` is a drop target the engine handles natively.
 * Under the model core that native drop is exactly what is suppressed, so the
 * editor becomes an ordinary **scripted** drop target and has to say so.
 *
 * Missing from slice 5 and found by hand on 2026-09-21: drag-and-drop did
 * nothing in Blink and WebKit while working in Gecko, which is the engines
 * disagreeing about how much they will do for a `contenteditable` that has
 * stopped behaving like one — not about drag and drop.
 *
 * `dragenter` as well as `dragover`, because the two are one answer: an engine
 * that reads the first as the refusal never sends the second.
 *
 * **`dropEffect` is what the cursor shows**, and it has to match what will
 * actually happen or the pointer promises the wrong thing: a drag that started
 * in this editor is a *move* — see `modelInputDrop` — and anything from outside
 * is a copy, because we cannot remove it from wherever it came from.
 */
function modelInputDragOver(event) {
  if (!modelCurrentDocument()) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = modelDragSource ? "move" : "copy";
}

/**
 * The model position under the pointer.
 *
 * Two spellings, because this is one of the places the engines never agreed:
 * `caretPositionFromPoint` is the standard and Gecko's, `caretRangeFromPoint`
 * is Blink's and WebKit's. Which one answers is a browser fact, so the check
 * page reports it rather than this file assuming it.
 */
function modelInputPointAt(doc, x, y) {
  const owner = editor.ownerDocument;
  let node = null;
  let offset = 0;
  if (typeof owner.caretPositionFromPoint === "function") {
    const position = owner.caretPositionFromPoint(x, y);
    if (position) {
      node = position.offsetNode;
      offset = position.offset;
    }
  }
  if (!node && typeof owner.caretRangeFromPoint === "function") {
    const range = owner.caretRangeFromPoint(x, y);
    if (range) {
      node = range.startContainer;
      offset = range.startOffset;
    }
  }
  return node ? modelDomBlockAt(editor, doc, node, offset, -1) : null;
}

/**
 * Say that a drop was refused, and why.
 *
 * A refusal is correct and indistinguishable from a failure: the text stays
 * where it was either way. So it is announced as a `modeldroprefused` event
 * carrying the reason, which `front/input-check.html` logs — the same lesson
 * as its "no dragstart followed" line, that a page which says nothing reads as
 * having no opinion. The app listens to nothing, so it costs nothing there.
 */
function modelInputRefuseDrop(reason) {
  editor.dispatchEvent(new CustomEvent("modeldroprefused", { detail: { reason } }));
}

function modelInputDrop(event) {
  const doc = modelCurrentDocument();
  if (!doc || modelInputComposing()) return;
  event.preventDefault();
  const data = event.dataTransfer;
  if (!data) return;

  let at = modelInputPointAt(doc, event.clientX, event.clientY);
  const source = modelDragSource;
  modelDragSource = null;
  if (!at) return;

  if (source) {
    // **A drag spanning two blocks is refused rather than approximated**, which
    // is the same refusal the merge made before slice 4 gave it an
    // implementation: the offsets on the far side of a merge are not the
    // offsets the drop was measured against, and getting that wrong moves the
    // user's text somewhere they did not point at.
    if (source.from.block !== source.to.block) return modelInputRefuseDrop("spans two blocks");
    const start = Math.min(source.from.offset, source.to.offset);
    const end = Math.max(source.from.offset, source.to.offset);
    if (at.block === source.from.block && at.offset >= start && at.offset <= end) {
      return modelInputRefuseDrop("dropped onto itself");
    }
    // **What moves is the model's own content, read before it is taken out**,
    // not what the engine put on the drag: measured 2026-10-01, Firefox and
    // Chrome both left an equation out of a dragged selection, so the move
    // deleted it. See modelInlineSourceRange.
    // Written and read back with the document's definitions, so a reference
    // link moves as a link and a typed `[label]` as text.
    const env = modelReferenceEnv(doc, md);
    const moved = modelInlineSourceRange(source.from.block, start, end, md, env);
    if (moved === null || !moved.trim()) return;
    if (modelBearsSource(at.block)) {
      const plain = modelInlinePlainRange(source.from.block, start, end);
      if (modelInlineSplice(source.from.block, start, end, "") === null) return;
      const offset = modelSourceSplice(at.block, at.offset, at.offset, plain ?? moved, md);
      modelFenceOutgrow(at.block);
      modelInputRestructure(doc, { block: at.block, offset }, "insertFromDrop");
      return;
    }
    // Read back as the inline text it was, never as a block its first
    // characters open — a continuation line's `[b]: v`, a line's middle `# x`
    // — and with its edge spaces where they land mid-line, which is the only
    // place the file can hold them. Read before the source is taken out: a
    // drop inside the range is refused above, so the characters either side
    // of the drop are the same before and after.
    const there = at.block.inlines ? modelInlineText(at.block.inlines) : "";
    const edges = {
      lead: at.offset > 0 && there[at.offset - 1] !== "\n",
      trail: at.offset < there.length && there[at.offset] !== "\n",
    };
    const blocks = modelDropBlocks(moved, md, env, edges);
    // A fragment that lands nothing — a break and nothing else — is not taken
    // out of where it was either.
    if (!blocks.length || (blocks.length === 1 && blocks[0].inlines && !modelInlineText(blocks[0].inlines))) return;
    // Asked before the source is taken out, or a refusal would lose it.
    at = modelInputFilled(doc, at);
    if (!at.block.inlines) return modelInputRefuseDrop("cannot hold text");
    if (modelInlineSplice(source.from.block, start, end, "") === null) return;
    // Only when the two are in the same block does taking the source out move
    // the target; anywhere else the offset still names the same place.
    if (at.block === source.from.block && at.offset > end) at = { block: at.block, offset: at.offset - (end - start) };
    const landed = modelInputInsertBlocks(doc, at, blocks);
    if (landed) modelInputRestructure(doc, landed, "insertFromDrop");
    return;
  }

  modelInputPaste(doc, () => modelInputFilled(doc, at), data.getData("text/html"), data.getData("text/plain"), "insertFromDrop");
}

// ── The clipboard, reached from the menu ─────────────────────────────────────
//
// Edit → Paste, Edit → Paste without formatting and Insert → Paste markdown.
// The menu reads the clipboard itself, since execCommand("paste") is refused in
// web content, and hands what it read to these.

function modelPasteInto(html, text) {
  const doc = modelCurrentDocument();
  if (!doc) return false;
  return modelInputPaste(doc, () => modelInputCollapsed(doc), html, text);
}

function modelPastePlain(text) {
  const doc = modelCurrentDocument();
  if (!doc || !text) return false;
  const at = modelInputCollapsed(doc);
  if (!at) return false;
  return modelInputPlainText(doc, at, text, "insertFromPaste");
}

/**
 * Plain text at a model position, never parsed: Paste without formatting's
 * landing, and typed text's when it holds a line ending.
 *
 * One line is an ordinary insertion and must not split anything; several are
 * blocks. `modelInlineSplice` normalises U+00A0 on the way through, which is
 * the same boundary slice 3 put it at. In a cell several lines are one: a
 * cell cannot hold a line break. In a code block they are its lines.
 */
function modelInputPlainText(doc, at, text, inputType) {
  if (modelBearsSource(at.block)) {
    const offset = modelSourceSplice(at.block, at.offset, at.offset, text.replace(/\r\n?/g, "\n"), md);
    modelFenceOutgrow(at.block);
    if (at.deleted) return modelInputRestructure(doc, { block: at.block, offset }, inputType);
    return modelInputShow(doc, at.block, { block: at.block, offset }, inputType);
  }
  if (at.block.kind === "cell") text = text.replace(/\s*[\r\n]+\s*/g, " ").trim();
  if (!/[\r\n]/.test(text)) {
    const offset = modelInlineSplice(at.block, at.offset, at.offset, text);
    if (offset === null) return modelInputNotLanded(doc, at, inputType);
    // A deletion that took blocks away shows only in the whole document.
    if (at.deleted) return modelInputRestructure(doc, { block: at.block, offset }, inputType);
    return modelInputShow(doc, at.block, { block: at.block, offset }, inputType);
  }
  const landed = modelInsertBlocks(doc, at.block, at.offset, modelTextBlocks(doc, md, text));
  if (!landed) return modelInputNotLanded(doc, at, inputType);
  return modelInputRestructure(doc, landed, inputType);
}

/**
 * Text holding a line ending, typed or committed by a composition, over the
 * range `from`–`to` it replaces in one inline block
 * (tasks/typed-newline-throws.md). The range goes first, as a paste's does,
 * then the lines land as Paste without formatting lands them: unmarked, never
 * parsed, so a mark carried at the caret or set with no selection is not
 * applied and is dropped here.
 *
 * **A refusal leaves model and screen agreeing.** The landing can refuse
 * after the range is gone; the block is then shown as the model holds it and
 * the deletion announced, since it is an edit. A refusal that changed nothing
 * is shown without an announcement — a composition's text is still on screen
 * to take away — so a clean document stays clean.
 *
 * `join` makes the edit part of the last keystroke's undo step, which a
 * composition rewriting what was just typed asks for; it is spent only on an
 * announcement.
 */
function modelInputLandLines(doc, block, from, to, text, inputType, join = false) {
  modelPendingMarks = null;
  let at = { block, offset: from };
  let deleted = false;
  if (to > from) {
    const landed = modelInputDelete(doc, { from: at, to: { block, offset: to } });
    if (!landed) {
      if (!modelRerenderBlock(editor, block, md, at)) modelRender(editor, doc, md, at);
      return false;
    }
    at = { block: landed.block, offset: landed.offset };
    deleted = true;
  }
  if (deleted && join && typeof undoJoin === "function") undoJoin();
  if (modelInputPlainText(doc, at, text, inputType)) return true;
  if (deleted) return !modelInputShow(doc, at.block, at, inputType);
  if (!modelRerenderBlock(editor, at.block, md, at)) modelRender(editor, doc, md, at);
  return false;
}

/**
 * Insert → *Paste markdown*: the same pipeline with the Turndown step taken
 * out, because what is on the clipboard is already markdown.
 *
 * It is the one paste that *parses*, which is exactly the distinction the menu
 * draws — and the reason it sits in Insert rather than beside Edit's Paste.
 */
function modelPasteMarkdown(text) {
  const doc = modelCurrentDocument();
  if (!doc || !text || !text.trim()) return false;
  const at = modelInputCollapsed(doc);
  if (!at) return false;
  if (modelBearsSource(at.block)) return modelInputPlainText(doc, at, text, "insertFromPaste");
  const landed = modelInputInsertBlocks(doc, at, modelParse(text, md).blocks);
  if (!landed) return modelInputNotLanded(doc, at, "insertFromPaste");
  return modelInputRestructure(doc, landed, "insertFromPaste");
}

// ── Installation ─────────────────────────────────────────────────────────────
//
// After app.js, which defines `editor` and `md`, and after model.js, which
// defines everything else here. Registered only under the model core: with the
// flag off this file is inert, and the editor is the one
// docs/architecture/model.md describes.

/**
 * A caret that lands *inside* an equation moves to the edge it is nearer.
 *
 * Slice 7's step 2, measured by hand on 2026-10-01: a click just after an
 * equation that ends a line puts the caret on one of MathJax's own glyph
 * elements (`MJX-C`, offset 0) — first in Firefox, until the wrapper was made
 * uneditable, and then in Chrome even with the wrapper and the container both
 * uneditable, where no caret stop on `tests/caret-guard-check.html` helped
 * either. `modelDomOffset` reads any position inside an atom as its front
 * edge, which is right for a range's start and wrong for this, so a letter
 * typed there went in front of the equation the user had clicked after.
 *
 * So the side comes from where the caret actually is on screen, not from the
 * DOM: the glyph it sits on is past the equation's midpoint or it is not. That
 * holds in any engine and for any shape of stop, and a click on an equation
 * mid-line goes to its nearer edge as well. A selection that is not collapsed
 * is left alone — dragging across an equation is a real selection of it — and
 * so is anything during a composition, which owns the text under the caret.
 */
function modelInputLeaveAtom() {
  if (modelInputComposing()) return;
  const selection = window.getSelection();
  if (!selection || !selection.rangeCount || !selection.isCollapsed) return;
  const anchor = selection.anchorNode;
  const element = anchor && (anchor.nodeType === 1 ? anchor : anchor.parentElement);
  const atom = element && element.closest && element.closest("[data-math]");
  if (!atom && element && element.closest) modelInputLeaveFront(selection, element);
  if (!atom || !editor.contains(atom)) return;

  // The glyph the caret sits on, or the element it is inside. A collapsed range
  // there can measure as an empty rectangle at the origin, so the element's own
  // box is the reliable one.
  const at = anchor.nodeType === 1 && anchor.childNodes[selection.anchorOffset]
    ? anchor.childNodes[selection.anchorOffset]
    : element;
  const glyph = (at.nodeType === 1 ? at : element).getBoundingClientRect();
  // A caret at the *end* of an element that has children — Blink puts one at
  // `MJX-MATH` offset 1 for a click after a line-ending equation — names no
  // child to measure, and the element's own centre is never past the
  // equation's midpoint. Its right edge is where the caret is.
  const atEnd = anchor.nodeType === 1 && anchor.childNodes.length > 0 &&
    selection.anchorOffset >= anchor.childNodes.length;
  // When a click has just placed it, though, the click is the answer. An
  // equation of one glyph — `$z$` — *is* its glyph, so the glyph's centre is
  // the equation's centre and a click after it ties with a click before it.
  const press = modelInputFreshPress();
  modelInputCaretBeside(atom, press ? press.x : atEnd ? glyph.right : glyph.left + glyph.width / 2);
}

// The last mouse press in the editor, which `modelInputLeaveAtom` reads: the
// engine places a click's caret on the mousedown, and the `selectionchange` it
// raises follows within a task or two. A caret that lands inside an equation
// later than this did not come from a click, and is measured the old way.
let modelInputPress = null;
const MODEL_PRESS_FRESH_MS = 500;

function modelInputFreshPress() {
  return modelInputPress && performance.now() - modelInputPress.time < MODEL_PRESS_FRESH_MS
    ? modelInputPress : null;
}

/**
 * A click after an equation that WebKit puts in front of it.
 *
 * Measured by hand in Safari on 2026-10-10: the caret does not land inside the
 * equation, as it does in Blink, but in the caret stop in front of it — the
 * zero-width `<span data-filler>` `modelPlaceStops` puts before an equation that
 * starts a line — so `modelInputLeaveAtom` saw nothing to leave and a letter
 * went in front of the equation the user had clicked after. Only an equation
 * that starts its line has a front stop.
 *
 * So a caret that a click has just put in a stop is moved after the equation
 * when the click was on the equation's own line and past its midpoint. A click
 * before it, or on another line, leaves the caret in the stop, where it belongs.
 *
 * **WebKit has a second spelling of the same place**, found by
 * `tests/browser/equation-typing.spec.mjs` on 2026-10-21 in Playwright's WebKit
 * 27.2: an equation that ends its line with text before it — `Also $z$` — has no
 * front stop, and a click anywhere after it puts the caret at the *end of that
 * text*. That is in front of the equation too, in a text node rather than a
 * stop, so the same rule covers it: whatever position directly precedes the
 * equation counts, however the engine spells it.
 */
function modelInputLeaveFront(selection, element) {
  const press = modelInputFreshPress();
  if (!press) return;
  const atom = modelInputAtomAhead(selection, element);
  if (!atom || !editor.contains(atom)) return;
  const box = atom.getBoundingClientRect();
  if (press.y < box.top || press.y > box.bottom) return;
  if (press.x > box.left + box.width / 2) modelInputCaretBeside(atom, press.x);
}

// The equation a collapsed caret sits directly in front of, or null: from
// inside its caret stop, from the end of the text node just before it, or from
// an element offset that names it.
function modelInputAtomAhead(selection, element) {
  const isAtom = (node) => node && node.nodeType === 1 && node.hasAttribute("data-math");
  const stop = element.closest(`[${MODEL_FILLER_ATTR}]`);
  if (stop) return isAtom(stop.nextSibling) ? stop.nextSibling : null;
  const anchor = selection.anchorNode;
  const offset = selection.anchorOffset;
  if (anchor.nodeType === 3) {
    return offset === anchor.data.length && isAtom(anchor.nextSibling) ? anchor.nextSibling : null;
  }
  const next = anchor.childNodes[offset];
  return isAtom(next) ? next : null;
}

// Put the caret at whichever edge of `atom` the screen position `x` is nearer.
function modelInputCaretBeside(atom, x) {
  const box = atom.getBoundingClientRect();
  const after = x > box.left + box.width / 2;
  const selection = window.getSelection();
  const parent = atom.parentNode;
  const index = Array.prototype.indexOf.call(parent.childNodes, atom);
  const range = document.createRange();
  const stop = atom.previousSibling;
  if (after) range.setStart(parent, index + 1);
  // In front of an equation that starts a line, inside the caret stop, the one
  // place there Firefox draws a caret — see modelPlaceStops.
  else if (stop && stop.nodeType === 1 && stop.hasAttribute(MODEL_FILLER_ATTR) && stop.firstChild) {
    range.setStart(stop.firstChild, stop.firstChild.textContent.length);
  } else range.setStart(parent, index);
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

/**
 * A press *on* an equation puts the caret beside it, at the nearer edge.
 *
 * Measured in Blink on 2026-10-01: clicking an uneditable equation does not
 * move the caret at all — no `selectionchange` fires — so the next letter
 * landed wherever the caret already was, somewhere else in the document. The
 * press is cancelled, which also stops a drag selection starting *on* an
 * equation; one starting beside it still works, and a press on an equation
 * already inside the selection is left alone, since that is how a drag of the
 * selection begins. Shift is left to the engine, since it extends a selection
 * rather than placing a caret.
 *
 * **A press on an image selects the image**, stage 3's slice 2, which is what
 * makes Insert → Image… able to edit one. Measured 2026-10-30 in Playwright's
 * engines: Gecko selects a clicked image itself, Blink puts the caret at the
 * start of the line and WebKit leaves no selection at all, so the press is
 * taken here and the image selected the way Gecko already does it.
 */
function modelInputPressAtom(event) {
  if (event.button !== 0 || event.shiftKey) return;
  const image = event.target && event.target.tagName === "IMG" ? event.target : null;
  if (image && editor.contains(image)) {
    const live = window.getSelection();
    if (live && live.rangeCount && !live.isCollapsed && live.getRangeAt(0).intersectsNode(image)) return;
    event.preventDefault();
    editor.focus({ preventScroll: true });
    const range = editor.ownerDocument.createRange();
    range.selectNode(image);
    live.removeAllRanges();
    live.addRange(range);
    return;
  }
  const atom = event.target && event.target.closest && event.target.closest("[data-math]");
  if (!atom || !editor.contains(atom)) return;
  // Pressing on an equation that is part of the current selection is how a
  // drag of that selection starts (slice 5), so it is left to the engine.
  const selection = window.getSelection();
  if (selection && selection.rangeCount && !selection.isCollapsed &&
      selection.getRangeAt(0).intersectsNode(atom)) return;
  event.preventDefault();
  editor.focus({ preventScroll: true });
  modelInputCaretBeside(atom, event.clientX);
}

/**
 * Copy and cut write the clipboard themselves — slice 7's step 2.
 *
 * Measured by hand on 2026-10-01: copying or cutting a selection with an
 * equation in it, in Firefox and in Chrome, left the equation out of what was
 * pasted — and a cut deleted it from the document. The engines serialise the
 * selection themselves and the uneditable equation does not survive that, the
 * same loss a drag had. A copy of the selected DOM does keep it, stamp and all,
 * and the paste path already turns that back into `$…$` (measured in Blink), so
 * that is what goes on the clipboard as HTML: paragraphs and list items keep
 * their structure, which a copy out of the model would have to rebuild. The
 * caret stops go, being nothing. The plain half shows each equation as its
 * `$…$` source rather than MathJax's glyph text, and keeps line breaks by
 * measuring `innerText` on a copy placed off screen.
 *
 * A cut then deletes through the model, the way Backspace over the same
 * selection would, announced as `deleteByCut` so it is its own undo step.
 */
// Set when `modelInputClipboard` has written a copy to the clipboard, so the
// Edit menu's Cut knows its copy landed before it deletes anything.
let modelClipboardWritten = false;

/**
 * The renderer writes a line break as `<br>` and a newline, and `pre-wrap`,
 * which the plain half is measured under, draws both: a line typed with
 * Shift+Enter was pasted into a plain-text field with a blank line above it.
 * The newline goes, in the copy only. A selection that starts between the two
 * leaves the `<br>` behind, so that one is asked of the document.
 */
function modelInputBreaksOnce(holder, range) {
  const drop = (text) => {
    if (text && text.nodeType === 3 && text.data.startsWith("\n")) text.data = text.data.slice(1);
  };
  for (const br of holder.querySelectorAll("br")) drop(br.nextSibling);
  const { startContainer, startOffset } = range;
  const first = startContainer.nodeType === 1 ? startContainer.childNodes[startOffset]
    : startOffset === 0 ? startContainer : null;
  if (!first || first.nodeType !== 3 || !first.previousSibling || first.previousSibling.nodeName !== "BR") return;
  drop(document.createTreeWalker(holder, NodeFilter.SHOW_TEXT).nextNode());
}

function modelInputClipboard(event, cut) {
  const doc = modelCurrentDocument();
  if (!doc || modelInputComposing() || !event.clipboardData) return;
  const live = window.getSelection();
  if (!live || !live.rangeCount || live.isCollapsed) return;
  const range = live.getRangeAt(0);
  if (!editor.contains(range.commonAncestorContainer)) return;

  const holder = document.createElement("div");
  holder.appendChild(range.cloneContents());
  // **The marks around the selection go with it.** A double-click inside a bold
  // word selects only the text inside the `<strong>`, so the range's own
  // contents carry no bold, and pasting gave plain text where every editor
  // people arrive from gives bold. Found by step 8's spec on 2026-10-26; the
  // keyboard's Ctrl/Cmd+C had the same gap, being the same handler. Each mark,
  // code span and link between the selection and its block wraps what was
  // copied, innermost first.
  const wrappers = new Set(["STRONG", "B", "EM", "I", "S", "DEL", "STRIKE", "CODE", "A"]);
  let around = range.commonAncestorContainer;
  if (around.nodeType !== 1) around = around.parentNode;
  while (around && around !== editor && !around.hasAttribute(MODEL_BLOCK_ATTR)) {
    if (wrappers.has(around.tagName)) {
      const wrap = around.cloneNode(false);
      while (holder.firstChild) wrap.appendChild(holder.firstChild);
      holder.appendChild(wrap);
    }
    around = around.parentNode;
  }
  for (const stop of holder.querySelectorAll(`[${MODEL_FILLER_ATTR}]`)) stop.remove();
  // A space the DOM builder drew as U+00A0 is a plain space in the model, and
  // should be one wherever it is pasted — see `modelHoldSpaces`.
  const walker = document.createTreeWalker(holder, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.textContent.includes("\u00A0")) node.textContent = node.textContent.replace(/\u00A0/g, " ");
  }
  // **A gap goes with it** (TODO 1.12, D20 and its copy decision). An empty
  // paragraph between two others at the top level is a blank line in the file,
  // so it is one in the copy too: a `<br>` in the HTML, which is how Word and
  // Docs spell an empty paragraph, and in the plain text a marker swapped for
  // one newline after measuring — `innerText` gives a `<br>` four newlines in
  // WebKit and five elsewhere, and an empty `<p>` none. Only when the copy
  // reaches across top-level blocks, and never at its ends, which is the
  // file's rule — and **the model says what is empty**, as it does for the
  // file: a block is written when it emits bytes, so a rule counts and a
  // paragraph of spaces is not a gap. The first and last blocks may be cut
  // short, so they count only if what was cut still holds something. **A
  // quote's gaps go too** (stage 5's part a), since a quote writes them: the
  // same rule over each quote's children, and over the copy itself when it
  // reaches across the blocks of one quote. **Which paragraphs the file writes
  // as gaps is the model's answer** (`modelGapIds`, part b), the one the
  // exports ask; what is left here is the copy's own edges.
  const gaps = [];
  const fileGaps = modelGapIds(doc, md);
  const emit = (block) => modelEmitLeaf(block, md, doc);
  const modelOf = (el) => {
    const id = el.getAttribute(MODEL_BLOCK_ATTR);
    return id === null ? null : modelBlockById(doc, Number(id)) ?? null;
  };
  const holds = (el) => el.textContent !== "" || el.matches("hr, img, br") || !!el.querySelector("hr, img, br, [data-math]");
  const keepGaps = (container, parentKind) => {
    const blocks = [...container.children];
    const written = blocks.map((el, i) => {
      const block = modelOf(el);
      const emits = block ? modelEmitBlock(block, emit) !== "" : holds(el);
      return emits && (i > 0 && i < blocks.length - 1 ? true : holds(el));
    });
    blocks.forEach((el, i) => {
      const block = modelOf(el);
      if (!block || !fileGaps.has(block.id) || written[i]) return;
      if ((block.parent ? block.parent.kind : null) !== parentKind) return;
      if (!written.slice(0, i).includes(true) || !written.slice(i + 1).includes(true)) return;
      el.replaceChildren(document.createElement("br"));
      // Marked, so a paste back into Mandy keeps it where it drops the blank
      // lines other applications leave (part c); the attribute means nothing
      // to anyone else.
      el.setAttribute("data-mandy-gap", "");
      gaps.push(el);
    });
  };
  let common = range.commonAncestorContainer;
  if (common.nodeType !== 1) common = common.parentNode;
  if (common === editor) keepGaps(holder, null);
  else if (common.tagName === "BLOCKQUOTE" && modelOf(common) && modelOf(common).kind === "quote") keepGaps(holder, "quote");
  for (const quote of holder.querySelectorAll("blockquote")) {
    if (modelOf(quote) && modelOf(quote).kind === "quote") keepGaps(quote, "quote");
  }
  const html = holder.innerHTML;
  for (const equation of holder.querySelectorAll("[data-math]")) {
    const typeset = equation.querySelector("mjx-container[data-tex]");
    const source = !typeset ? equation.textContent
      : typeset.getAttribute("data-display") === "block"
        ? `$$${typeset.getAttribute("data-tex")}$$`
        : `$${typeset.getAttribute("data-tex")}$`;
    equation.replaceWith(document.createTextNode(source));
  }
  modelInputBreaksOnce(holder, range);
  // A marker the copy does not already hold, equations' TeX included, so the
  // swap below can only ever find the ones put there.
  let marker = 0xe000;
  while (holder.textContent.includes(String.fromCharCode(marker))) marker++;
  const gapMark = String.fromCharCode(marker);
  for (const gap of gaps) gap.replaceChildren(document.createTextNode(gapMark));
  holder.style.cssText = "position:fixed;left:-99999px;top:0;white-space:pre-wrap";
  document.body.appendChild(holder);
  const text = gaps.length ? holder.innerText.split(gapMark + "\n\n").join("\n") : holder.innerText;
  holder.remove();

  event.preventDefault();
  event.clipboardData.setData("text/html", html);
  event.clipboardData.setData("text/plain", text);
  modelClipboardWritten = true;
  if (!cut) return;

  const span = modelInputSpan({}, doc);
  if (!span || span.collapsed) return;
  const landed = modelInputDelete(doc, modelInputRetarget(doc, span));
  if (!landed) return;
  const at = { block: landed.block, offset: landed.offset };
  if (landed.structural) modelInputRestructure(doc, at, "deleteByCut");
  else modelInputShow(doc, landed.block, at, "deleteByCut");
}

/**
 * Edit → Copy and Edit → Cut, slice 7's step 8.
 *
 * Copy is `document.execCommand("copy")`, the one `execCommand` left in the
 * app — `execcommand.js` went with the old core in stage 4's slice 5, and this
 * was the one command it still let through. It raises the same `copy` event
 * Ctrl/Cmd+C does, and `modelInputClipboard` answers it, so the menu and the
 * keyboard put the same thing on the clipboard. It edits nothing, which is why
 * it may stay when every other command could not. **Cut is that copy and then the model's own
 * deletion**, run only when the copy reached the handler — a copy the engine
 * refused deletes nothing. `cut` itself is never run here: a cut event the
 * handler did not cancel would edit the page behind the model's back.
 */
function modelInputMenuClipboard(cut) {
  const doc = modelCurrentDocument();
  if (!doc) return false;
  modelClipboardWritten = false;
  document.execCommand("copy");
  if (!modelClipboardWritten || !cut) return modelClipboardWritten;
  const span = modelInputSpan({}, doc);
  if (!span || span.collapsed) return true;
  const landed = modelInputDelete(doc, modelInputRetarget(doc, span));
  if (!landed) return true;
  const at = { block: landed.block, offset: landed.offset };
  if (landed.structural) modelInputRestructure(doc, at, "deleteByCut");
  else modelInputShow(doc, landed.block, at, "deleteByCut");
  return true;
}

function modelInputInstall(root) {
  root.ownerDocument.addEventListener("selectionchange", modelInputLeaveAtom);
  root.ownerDocument.addEventListener("selectionchange", modelInputSelectionMath);
  root.ownerDocument.addEventListener("selectionchange", modelInputSelectionMarks);
  root.addEventListener("mousedown", (event) => {
    modelInputPress = { x: event.clientX, y: event.clientY, time: performance.now() };
  }, true);
  root.addEventListener("mousedown", modelInputPressAtom);
  root.addEventListener("copy", (event) => modelInputClipboard(event, false));
  root.addEventListener("cut", (event) => modelInputClipboard(event, true));
  root.addEventListener("beforeinput", modelInputBeforeInput);
  root.addEventListener("compositionstart", modelInputCompositionStart);
  root.addEventListener("compositionend", modelInputCompositionEnd);
  root.addEventListener("keydown", modelInputKeydown);
  // On the document, so it runs after the editor's own and hears a Tab pressed
  // anywhere.
  root.ownerDocument.addEventListener("keydown", modelInputPassScrollers);
  root.addEventListener("paste", modelInputPasteEvent);
  root.addEventListener("dragstart", modelInputDragStart);
  root.addEventListener("dragend", modelInputDragEnd);
  root.addEventListener("dragenter", modelInputDragOver);
  root.addEventListener("dragover", modelInputDragOver);
  root.addEventListener("drop", modelInputDrop);
}

if (typeof editor !== "undefined" && editor) {
  modelInputInstall(editor);
}
