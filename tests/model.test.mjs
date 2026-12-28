// The document model — TODO 3.1's stage 1, and the suite that proves D1
// survives the rewrite before anything is at risk.
//
// This is the first suite with no DOM in it at all. `front/model.js` is pure
// string and token work by construction, so the only things borrowed from
// dom.mjs are its two file helpers — there is no stub here, nothing is
// pretending to be a browser, and a failure means the model is wrong rather
// than that the stub disagreed.
//
// It does need a real parser, which is the one thing the repo has not had
// outside a browser: markdown-it arrives by `npm:` specifier, pinned in the
// root deno.json the way server/deno.json already pins `npm:hono`. Flagged per
// CLAUDE.md and decided on 2026-09-11 — the app keeps its CDN script tag, so
// **that tag and deno.json are two halves of one pin and move together**.
//
// The oracle is real prose, held as fixtures. It drove the living project
// files until 2026-09-16, which was right while this was a fork being hacked
// on and is wrong now, for two reasons that are the same reason. A living file
// cannot be written for the test — nobody is going to put a quote inside a
// list in README.md to cover a construct — so coverage is hostage to what the
// documents happen to need to say. And the documents describe the suite, so
// every count quoted in one moved the moment the other was edited: a
// documentation change became a failing test about list items, and refreshing
// the figures moved them again. See `corpus/` below.

import markdownit from "markdown-it";
import { readFileSync } from "node:fs";
import { loadSource, makeEl, makeText } from "./dom.mjs";

const repoFile = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// The oracle, and it is deliberately two kinds of file.
//
// The first five are **frozen copies**, taken on 2026-09-16, of five documents
// this project maintains by hand. Copies rather than references, and prose
// rather than invention: what makes them worth testing against is that a human
// wrote them to be read, so they carry the conventions real prose carries —
// tight lists, reference links, tables, fences, maths, a wrap width somebody
// chose. A file written to exercise the parser would prove only that the model
// round-trips what the model finds easy.
//
// Being copies is what makes them usable. They can be edited to cover a
// construct, because nothing reads them but this file; and editing the
// originals cannot move a number here, which it did constantly while these
// were references — these files quote the suite's own counts, so the two
// chased each other.
//
// **Anything in `corpus/` is oracle.** There is no README in there and no file
// that is not in the list below, so a new file is a deliberate addition rather
// than something to be discovered. Refreshing one is a deliberate act too: copy
// the living file over it, run the suite, and expect the counts in the labels
// to move.
//
// They are a **biased** sample, and the bias runs one way. Every one was
// written or reformatted in a single voice, so they are uniformly well-formed —
// and between them they contain no blockquote, no hard break, no strikethrough
// and no reference definition at all. A suite driving only these would report
// full marks on constructs it had never once parsed.
//
// `tests/fixtures/torture.md` is the answer to that: one deliberately messy
// document carrying at least one of everything in docs/MARKDOWN.md, nested far
// deeper than any real file here goes, and inconsistent everywhere it is legal
// to be. It does not replace the five — an invented file cannot say what real
// prose does — it covers the half they cannot.
const CORPUS = {
  claude: "tests/fixtures/corpus/claude.md",
  readme: "tests/fixtures/corpus/readme.md",
  welcome: "tests/fixtures/corpus/welcome.md",
  todo: "tests/fixtures/corpus/todo.md",
  rewrite: "tests/fixtures/corpus/rewrite.md",
};

const ORACLE_FILES = [...Object.values(CORPUS), "tests/fixtures/torture.md"];

export default function run(check) {
  const {
    modelParse, modelSerialise, modelTouch, modelSpansAtLevel, modelItemPrefix,
    modelInlineText, modelInlineOffset, modelInlineAt, modelInlineSource, modelEscapeText,
    modelEmitLeaf, modelReferenceLabels, sniffMarkdownStyle,
    modelRenderBlock, modelRenderDocument, modelNeedsFiller,
    modelDomText, modelDomOffset, modelDomLocate, modelBlockText, modelDomBlockAt,
    modelIsAtomNode, configureMarkdownParser, modelPlaceStops, modelInlineSourceRange, modelDropBlocks,
    modelInlineSplice, modelNormaliseTyped, modelInlineTokens,
    modelInsertParagraph, modelMergeBlocks, modelInsertBreak, modelSplitLeaf,
    modelIndentItem, modelOutdentItem, modelEmptyItemKey, modelSourceSplice, modelIndentSource,
    modelSourceText, modelEnsureBlock, modelFlatten, modelIsEmptyBlock,
    modelPruneBlock, modelFillItem, modelItemAncestor, modelBearsSource,
    modelInlineLeaves, modelTrimRendering, modelRendersBare,
    modelInsertBlocks, modelTextBlocks, modelAdoptBlocks,
    modelForkDocument, modelUnshare, modelRecordSelection, modelResolveSelection, modelBlockById,
    modelMathCandidates, modelMathConvert, modelMathReveal, modelHoldSpaces, modelVerifyRender,
    modelSetMark, modelToggleMark, modelMarkCovers, modelMarkPreference, modelReferenceEnv, modelMarkState,
    modelToggleCode, modelSetLink, modelLinkAt, modelCodeSpanFence, modelInlineSignature, modelCodeState,
    modelSetHeading, modelMakeFence, modelUnfence, modelPlainText,
    modelWrapList, modelUnwrapItems, modelSwitchList, modelSettleLists, modelListOrdered,
    modelJoinAdjacentList, modelInsertRule, modelInsertAfter, modelClearDocument, modelSettleShape,
    modelToggleQuote, modelQuoteKey, modelBlockState,
    modelSetImage, modelImageAt, modelImageFields,
    sniffTableConvention, formatMarkdownTable, modelCellBlocks,
    modelInsertTable, modelTableInsertRow, modelTableDeleteRow, modelTableInsertColumn, modelTableDeleteColumn,
    modelTableAlign, modelTableAlignment, modelTableDelete, modelTableRows, modelTableCellBeside, modelTableCellBelow,
    modelDocumentMarkdown, modelGapIds, modelVerifyWrite, modelWriteFirstDifference, modelJoinCarry, modelRemoveBlock,
  } = loadSource(
    // markdown-style.js comes first because model.js calls into it: slice 3's
    // step 5 re-wraps an edited block with `wrapMarkdownLine` and reads
    // `hasMathSpan`, rather than carrying a second copy of either. That is a
    // real load-order dependency the three registries will have to honour when
    // model.js joins them at stage 4 — it has to follow markdown-style.js the
    // way undo.js has to follow app.js.
    ["markdown-parser.js", "markdown-style.js", "model.js"],
    {},
    "; return { modelParse, modelSerialise, modelTouch, modelSpansAtLevel, modelItemPrefix," +
      " modelInlineText, modelInlineOffset, modelInlineAt, modelInlineSource, modelEscapeText," +
      " modelEmitLeaf, modelReferenceLabels, sniffMarkdownStyle," +
      " modelRenderBlock, modelRenderDocument, modelNeedsFiller," +
      " modelDomText, modelDomOffset, modelDomLocate, modelBlockText, modelDomBlockAt," +
      " modelIsAtomNode, configureMarkdownParser, modelPlaceStops, modelInlineSourceRange, modelDropBlocks," +
      " modelInlineSplice, modelNormaliseTyped, modelInlineTokens," +
      " modelInsertParagraph, modelMergeBlocks, modelInsertBreak, modelSplitLeaf," +
      " modelIndentItem, modelOutdentItem, modelEmptyItemKey, modelSourceSplice, modelIndentSource," +
      " modelSourceText, modelEnsureBlock, modelFlatten, modelIsEmptyBlock," +
      " modelPruneBlock, modelFillItem, modelItemAncestor, modelBearsSource," +
      " modelInlineLeaves, modelTrimRendering, modelRendersBare," +
      " modelInsertBlocks, modelTextBlocks, modelAdoptBlocks," +
      " modelForkDocument, modelUnshare, modelRecordSelection, modelResolveSelection," +
      " modelBlockById, modelMathCandidates, modelMathConvert, modelMathReveal," +
      " modelHoldSpaces, modelVerifyRender," +
      " modelSetMark, modelToggleMark, modelMarkCovers, modelMarkPreference, modelReferenceEnv, modelMarkState," +
      " modelToggleCode, modelSetLink, modelLinkAt, modelCodeSpanFence, modelInlineSignature, modelCodeState," +
      " modelSetHeading, modelMakeFence, modelUnfence, modelPlainText," +
      " modelWrapList, modelUnwrapItems, modelSwitchList, modelSettleLists, modelListOrdered," +
      " modelJoinAdjacentList, modelInsertRule, modelInsertAfter, modelClearDocument, modelSettleShape," +
      " modelToggleQuote, modelQuoteKey, modelBlockState," +
      " modelSetImage, modelImageAt, modelImageFields," +
      " sniffTableConvention, formatMarkdownTable, modelCellBlocks," +
      " modelInsertTable, modelTableInsertRow, modelTableDeleteRow, modelTableInsertColumn, modelTableDeleteColumn," +
      " modelTableAlign, modelTableAlignment, modelTableDelete, modelTableRows, modelTableCellBeside, modelTableCellBelow," +
      " modelDocumentMarkdown, modelGapIds, modelVerifyWrite, modelWriteFirstDifference, modelJoinCarry, modelRemoveBlock };",
  );

  // The app's own parser configuration, not a bare one: `math` and
  // referenceAwareLink moved out of app.js into markdown-parser.js on
  // 2026-09-14 (slice 2's step 0) precisely so this line can exist. A suite
  // parsing with a bare markdown-it would see no `math` token and no
  // `data-ref-label` stamp, and those are the two things slice 2's re-emission
  // and link steps are about — it would report full marks on constructs the app
  // never hands it.
  const md = configureMarkdownParser(markdownit());
  const parse = (src) => modelParse(src, md);
  // A row's children are its cells since stage 3's slice 4, and a cell has no
  // source of its own: the row is the floor for bytes and the cell the floor
  // for text. So a walk over the tiling — anything that reads a leaf's bytes —
  // stops at the row, and that is the exemption the plan names, by name.
  const tiles = (b) => (b.kind === "row" ? null : b.children);

  // Every block an edit can re-serialise, in order. A container re-emits as its
  // children (slice 1b's step 3), so what reaches slice 3's emitter is always a
  // block with none — which makes a leaf the unit both the emitter checks and
  // the metric at the bottom of this file count in.
  const leavesOf = (doc) => {
    const out = [];
    const walk = (b) => (tiles(b) ? tiles(b).forEach(walk) : out.push(b));
    doc.blocks.forEach(walk);
    return out;
  };

  // The app loads its parser from a CDN tag and this suite from the root
  // deno.json, and `ncu` moves only the second. The two drifted apart once
  // (tasks/markdown-it-15-suite.md), and a suite on another version from the
  // app's is measuring a parser nobody runs, so a version that moves alone
  // fails here and names the tags to move with it.
  {
    const pin = /"markdown-it":\s*"npm:markdown-it@([^"]+)"/.exec(repoFile("deno.json"));
    check("the root deno.json pins markdown-it by an npm: specifier", Boolean(pin));
    for (const page of ["front/index.html", "front/html-export.js", "front/input-check.html"]) {
      const tags = [...repoFile(page).matchAll(/markdown-it@([^/"]+)\//g)].map((m) => m[1]);
      check(`${page} loads the markdown-it deno.json pins (${tags.join(", ") || "none"} against ${pin?.[1]})`,
        tags.length === 1 && pin !== null && tags[0] === pin[1]);
    }
  }

  // The two rules are why the file was moved, so the suite says out loud that it
  // has them. Both read the token stream rather than the model: what is under
  // test here is only that the parser this suite drives is the app's, which is
  // the whole of step 0 and the precondition for steps 3 and 5.
  {
    const mathTokens = md
      .parse("An equation $x = a*b*c$ and a price $5 and $10.", {})
      .filter((t) => t.type === "inline")
      .flatMap((t) => t.children)
      .filter((t) => t.type === "math");
    check(
      "the suite's parser emits a math token, and reads a price as prose" +
        ` (${mathTokens.length} token: ${JSON.stringify(mathTokens[0]?.content ?? null)})`,
      mathTokens.length === 1 && mathTokens[0].content === "x = a*b*c",
    );

    const linkTokens = md
      .parse("A [reference][label] and an [inline](u).\n\n[label]: https://example.com\n", {})
      .filter((t) => t.type === "inline")
      .flatMap((t) => t.children)
      .filter((t) => t.type === "link_open");
    const stamps = linkTokens.map((t) => t.attrGet("data-ref-label"));
    check(
      `the suite's parser stamps a reference link with its label (${JSON.stringify(stamps)})`,
      stamps.length === 2 && stamps[0] === "label" && stamps[1] === null,
    );
  }

  // ---------------------------------------------------------------- D1 itself

  // Every one of these is a file this project maintains by hand, and the whole
  // point of markdown-style.js is that saving one does not rewrite it. Here
  // that is not a restoration pass getting most of it back — it is the model
  // never having thrown the bytes away.
  for (const path of ORACLE_FILES) {
    const src = repoFile(path);
    const out = modelSerialise(parse(src));
    const at = out === src ? -1 : [...src].findIndex((c, i) => c !== out[i]);
    check(
      `${path} round-trips byte-identical` + (at < 0 ? "" : ` (first difference at ${at}: ${JSON.stringify(src.slice(at, at + 40))} vs ${JSON.stringify(out.slice(at, at + 40))})`),
      out === src,
    );
  }

  // The awkward shapes, which are awkward for the same reason in every parser:
  // they are where a line belongs to no block, or to a block that ends in a
  // place the map does not name.
  const edges = {
    "an empty document": "",
    "a document with no trailing newline": "one\n\ntwo",
    "a document that is only blank lines": "\n\n\n",
    "leading blank lines before the first block": "\n\n# Title\n",
    "trailing blank lines after the last block": "# Title\n\n\n\n",
    "windows line endings": "# Title\r\n\r\nA paragraph.\r\n",
    "two blank lines between paragraphs": "one\n\n\ntwo\n",
    "a tight list against a loose one": "- a\n- b\n\n- c\n\n- d\n",
    "an indented code block with a blank line in it": "    one\n\n    two\n\ntext\n",
    "a fence holding what looks like markdown": "```\n# not a heading\n\n- not a list\n```\n",
    "a table": "| a | b |\n| --- | --- |\n| 1 | 2 |\n",
    "a reference definition between paragraphs": "one [x][a]\n\n[a]: http://example.com\n\ntwo\n",
    "a setext heading": "Title\n=====\n\ntext\n",
    "html between blocks": "one\n\n<div>\n  raw\n</div>\n\ntwo\n",
  };
  for (const [label, src] of Object.entries(edges)) {
    check(`${label} round-trips byte-identical`, modelSerialise(parse(src)) === src);
  }

  // --------------------------------------------------- what the blocks are

  const doc = parse("# Title\n\nA paragraph.\n\n- one\n- two\n\nLast.\n");
  check("a document parses to one block per top-level construct", doc.blocks.length === 4);
  check(
    "the kinds are the constructs, in order",
    doc.blocks.map((b) => b.kind).join(",") === "heading,paragraph,list,paragraph",
  );
  check("a heading carries its level", doc.blocks[0].level === 1);
  check("a block's source is its own bytes and no newline", doc.blocks[1].source === "A paragraph.");
  check("the blank line after it is the separator", doc.blocks[1].separator === "\n\n");
  check("the last block's separator is the file's final newline", doc.blocks[3].separator === "\n");

  // The list's map runs into the blank line after it; the block must not keep
  // it, or an edited list would lose or double that line depending on which
  // side of the seam the emitter believed it was on.
  check("a list block ends at its last item", doc.blocks[2].source === "- one\n- two");
  check("the blank line after a list is the separator", doc.blocks[2].separator === "\n\n");

  // ------------------------------------------------- the tiler, one level down

  // Slice 1b's step 1: the span finder takes a level, so the same code that
  // tiles the file tiles a container. Nothing in `modelParse` asks it for more
  // than level 0 yet — step 2 is what makes children blocks — so this section
  // drives the function directly, which is also the only way to see that the
  // spans it hands back at depth are absolute ranges in the file rather than
  // offsets into the container.
  const nested = "# Title\n\n- one\n- two\n  - deep a\n  - deep b\n\n> quoted\n>\n> again\n\n| a | b |\n| --- | --- |\n| 1 | 2 |\n";
  const span = (s) => `${s.open.type}[${s.start},${s.end}]`;
  const childrenOf = (s) => modelSpansAtLevel(s.tokens, s.open.level + 1);

  const top = modelSpansAtLevel(md.parse(nested, {}), 0);
  check(
    "level 0 is the top-level constructs, exactly as before it took a level",
    top.map((s) => span(s)).join(" ") === "heading_open[0,1] bullet_list_open[2,7] blockquote_open[7,10] table_open[11,14]",
  );

  // The line numbers below are the file's, not the list's. That is the whole
  // reason this generalises for free: startOf and endOf keep working on them.
  const items = childrenOf(top[1]);
  check(
    "a list's items are its children one level down, in absolute file lines",
    items.map((s) => span(s)).join(" ") === "list_item_open[2,3] list_item_open[3,7]",
  );
  check(
    "an item holds the ordinary block kinds, so the recursion has somewhere to go",
    childrenOf(items[1]).map((s) => span(s)).join(" ") === "paragraph_open[3,4] bullet_list_open[4,7]",
  );
  check(
    "and a nested list tiles into items the same way, so depth is not a limit",
    childrenOf(childrenOf(items[1])[1]).map((s) => span(s)).join(" ") === "list_item_open[4,5] list_item_open[5,7]",
  );
  check(
    "a quote's children are the block kinds the file itself has",
    childrenOf(top[2]).map((s) => span(s)).join(" ") === "paragraph_open[7,8] paragraph_open[9,10]",
  );

  // The floor the plan measured: thead/tbody, then the row, and no further.
  // `td_open` carries no map at all, so a cell cannot be made a sub-block from
  // the token stream however much one might want it to be.
  const sections = childrenOf(top[3]);
  check(
    "a table tiles into its head and body",
    sections.map((s) => span(s)).join(" ") === "thead_open[11,12] tbody_open[13,14]",
  );
  check(
    "each of those into a row",
    sections.flatMap((s) => childrenOf(s)).map((s) => span(s)).join(" ") === "tr_open[11,12] tr_open[13,14]",
  );
  check(
    "and a row into nothing: a cell is not a sub-block",
    sections.flatMap((s) => childrenOf(s)).every((row) => childrenOf(row).length === 0),
  );

  // Two lines of that fixture are inside a container and inside none of its
  // children: the table's delimiter row (12) and the quote's bare `>` (8).
  // They are why step 2 reuses takeGap inside a container rather than assuming
  // the children cover it — unclaimed lines exist at depth too, and a line
  // nobody claims is a line that does not come back.
  const claimed = new Set();
  const walk = (s) => {
    for (const child of childrenOf(s)) {
      for (let line = child.start; line < child.end; line++) claimed.add(line);
      walk(child);
    }
  };
  for (const s of top) walk(s);
  check("a line inside a container can belong to none of its children", !claimed.has(12) && !claimed.has(8));

  // The invariant step 2 is about to rest on, asserted here on the spans
  // themselves: children are inside the parent and never overlap each other.
  // Without it two siblings could claim the same bytes, and those bytes would
  // be written into the file twice.
  const nests = (s) => {
    let last = s.start;
    for (const child of childrenOf(s)) {
      if (child.start < last || child.end > s.end || child.end < child.start) return false;
      last = child.end;
      if (!nests(child)) return false;
    }
    return true;
  };
  check("children stay inside their parent's span and never overlap, at every depth", top.every(nests));

  // On the file the slice exists for. One bullet list is a third of
  // corpus/todo.md today; what step 1 buys is that the tiler can see inside it
  // at all, which is the thing nothing could do before.
  const todo = md.parse(repoFile(CORPUS.todo), {});
  const biggest = modelSpansAtLevel(todo, 0).reduce((a, b) => (b.end - b.start > a.end - a.start ? b : a));
  check("the largest block in corpus/todo.md is a container", biggest.open.type.endsWith("list_open"));
  check("and it tiles into many children rather than staying one span", childrenOf(biggest).length > 5);

  // ----------------------------------------------- children, and what tiles what

  // Slice 1b's step 2: those spans are blocks now. The invariant is slice 1's
  // one level down — leading plus every child's source and separator is the
  // parent's own source — and it is asserted first, on real files, because
  // every other claim in this section is only interesting if it holds.
  const mistiled = (block, path) => {
    if (!tiles(block)) return [];
    // A gap inside a quote holds one line end more than the file, as one at
    // the top level does (TODO 1.12's stage 5): an Enter's separator.
    const gapped = (c) => c.kind === "paragraph" && c.source === "";
    const rebuilt = block.leading + block.children.map((c) => c.source + (gapped(c) ? c.separator.slice(1) : c.separator)).join("");
    const here = rebuilt === block.source ? [] : [`${path} (${block.kind})`];
    return here.concat(block.children.flatMap((c, i) => mistiled(c, `${path}/${i}`)));
  };
  for (const path of ORACLE_FILES) {
    const bad = parse(repoFile(path)).blocks.flatMap((b, i) => mistiled(b, String(i)));
    check(
      `${path}: children tile their parent exactly, at every depth` + (bad.length ? ` (${bad.length} do not: ${bad.slice(0, 3).join(", ")})` : ""),
      bad.length === 0,
    );
  }

  // And that the loop above is not passing by finding nothing: a model with no
  // children anywhere tiles vacuously, which is exactly the state slice 1 was
  // in and exactly what step 2 had to change.
  const todoDoc = parse(repoFile(CORPUS.todo));
  const depthOf = (b) => (tiles(b) ? 1 + Math.max(...b.children.map(depthOf)) : 1);
  const containers = (b) => (tiles(b) ? 1 : 0) + (tiles(b) || []).reduce((n, c) => n + containers(c), 0);
  check(
    "corpus/todo.md tiles into containers rather than staying flat",
    todoDoc.blocks.reduce((n, b) => n + containers(b), 0) > 40,
  );
  check(
    "and nests as deep as the document does (list, item, list, item, paragraph)",
    Math.max(...todoDoc.blocks.map(depthOf)) === 5,
  );

  // The shape of it, on the fixture the section above measured the spans of.
  const tree = parse(nested);
  const shape = (block, indent = "") =>
    [`${indent}${block.kind}`].concat((block.children || []).map((c) => shape(c, indent + " "))).join("\n");
  check(
    "a list tiles into items, and an item into the blocks inside it",
    shape(tree.blocks[1]) === ["list", " item", "  paragraph", " item", "  paragraph", "  list", "   item", "    paragraph", "   item", "    paragraph"].join("\n"),
  );
  check(
    "a quote tiles into the blocks inside it",
    shape(tree.blocks[2]) === ["quote", " paragraph", " gap", " paragraph"].join("\n"),
  );
  check(
    "a table tiles into head, body and rows, and a row holds its cells",
    shape(tree.blocks[3]) === ["table", " table-head", "  row", "   cell", "   cell", " gap", " table-body", "  row", "   cell", "   cell"].join("\n"),
  );
  // The floor for bytes is still the row: a cell has no span of its own,
  // because `td_open` carries no `map`.
  {
    const row = tree.blocks[3].children[0].children[0];
    check("a cell has no source, and its row keeps its own",
      row.children.every((cell) => cell.source === null && cell.inlines) && row.source === "| a | b |");
  }

  // The two lines the tiler section found unclaimed are blocks in their own
  // position now, by the same mechanism a reference definition is: a table's
  // delimiter row between head and body, and a blockquote's bare `>` between
  // its paragraphs. Neither is content anyone edits; both are bytes that have
  // to come back.
  check("a table's delimiter row is a gap child between head and body", tree.blocks[3].children[1].source === "| --- | --- |");
  check("a blockquote's bare `>` is a gap child in its place", tree.blocks[2].children[1].source === ">");

  // A child's source is its lines, whole — so it carries its own container's
  // marker. That is what byte-exactness wants, since nothing else claims those
  // characters; step 5 is what records the marker as data for the emitter.
  check("an item's source includes its own marker", tree.blocks[1].children[0].source === "- one");
  check("and so does the paragraph inside it", tree.blocks[1].children[0].children[0].source === "- one");
  check("a paragraph inside a quote carries the `> `", tree.blocks[2].children[0].source === "> quoted");

  // Tight versus loose, which markdownSegments carries today for the same
  // reason: the blank line between two items is the first item's separator, so
  // a list comes back the way the author wrote it whichever it is.
  const loose = parse("- a\n\n- b\n");
  check("a loose list's blank line is the first item's separator", loose.blocks[0].children[0].separator === "\n\n");
  check("a tight list's is a single newline", parse("- a\n- b\n").blocks[0].children[0].separator === "\n");

  // Leaves say so with null rather than with an empty array: "has children" is
  // the test step 3 serialises on, and an empty array would answer yes.
  const leafy = parse("Text.\n\n# Head\n\n```\ncode\n```\n\n---\n");
  check("a paragraph, a heading, a fence and a rule are leaves", leafy.blocks.every((b) => b.children === null));
  check("an empty list item is a leaf holding its marker", parse("- \n").blocks[0].children[0].source === "- ");
  check("an empty blockquote is a leaf too", parse(">\n").blocks[0].children === null);

  // A reference definition inside a list item, which today would be collected
  // at the end of the file by appendReferenceDefinitions regardless of where
  // the author put it. Here it is a gap child of the item it was written in.
  const inItem = parse("1. a\n\n   [x]: http://e.example\n2. b\n");
  check(
    "a reference definition inside an item stays inside that item",
    shape(inItem.blocks[0]) === ["list", " item", "  paragraph", "  gap", " item", "  paragraph"].join("\n"),
  );
  check("with its exact bytes and its indent", inItem.blocks[0].children[0].children[1].source === "   [x]: http://e.example");

  // Extends the top-level check further down: a kind the model does not know is
  // a construct nothing below can render or emit, and it should be found by the
  // suite rather than by a document.
  const everyKind = (block) => [block.kind].concat((block.children || []).flatMap(everyKind));
  const kinds = new Set(parse(repoFile(CORPUS.claude)).blocks.flatMap(everyKind));
  check(`corpus/claude.md holds no unknown kind at any depth (${[...kinds].sort().join(",")})`, !kinds.has("unknown"));

  // ------------------------------------------------- reference definitions

  // markdown-it consumes the definition line and emits no token, which is why
  // today it has no DOM node to survive on and appendReferenceDefinitions has
  // to collect every definition at the end of the file. In the model it is an
  // ordinary block that happens to render to nothing, in the place the author
  // put it.
  const refs = parse("Text [one][a] and [two][b].\n\n[a]: http://a.example\n[b]: http://b.example\n\nMore.\n");
  check("a reference definition becomes a block of its own", refs.blocks.some((b) => b.kind === "gap"));
  check(
    "it keeps its position rather than being collected at the end",
    refs.blocks.map((b) => b.kind).join(",") === "paragraph,gap,paragraph",
  );
  check(
    "it keeps its exact bytes, both lines of it",
    refs.blocks[1].source === "[a]: http://a.example\n[b]: http://b.example",
  );

  // A definition spanning two lines is invisible to scanReferenceDefinitions
  // today, so the link that used it saves as a plain inline link. Here it is
  // just a taller gap, and nothing about it is special.
  const wrapped = parse("Text [one][a].\n\n[a]: http://a.example\n    \"A title\"\n");
  check(
    "a definition wrapped onto a second line is one gap block",
    wrapped.blocks.filter((b) => b.kind === "gap").length === 1,
  );
  check("and round-trips whole", modelSerialise(wrapped) === "Text [one][a].\n\n[a]: http://a.example\n    \"A title\"\n");

  // ------------------------------------------------------- editing a block

  const src = repoFile(CORPUS.claude);
  const claude = parse(src);

  // Without this the round trip above could pass by doing nothing at all: a
  // parse that found no blocks would leave the whole file in `prefix` and
  // hand it back unchanged, which is byte-identical and worthless.
  check("corpus/claude.md parses to blocks rather than one undigested lump", claude.blocks.length > 100);
  check("with nothing left over in the prefix", claude.prefix === "");
  check("and every block is a kind the model knows", claude.blocks.every((b) => b.kind !== "unknown"));
  check("every block arrives carrying its source", claude.blocks.every((b) => typeof b.source === "string"));

  // The property the whole stage is for: one edited paragraph re-serialises,
  // and every other byte in the file is the byte that was read.
  const target = claude.blocks.findIndex((b) => b.kind === "paragraph");
  const before = claude.blocks[target].source;
  check(
    "the paragraph under test appears once, so the check below is unambiguous",
    src.indexOf(before) === src.lastIndexOf(before),
  );

  modelTouch(claude.blocks[target]);
  const out = modelSerialise(claude, () => "ZZZREPLACED");
  const at = src.indexOf(before);
  check(
    "editing one paragraph rewrites exactly that paragraph",
    out === src.slice(0, at) + "ZZZREPLACED" + src.slice(at + before.length),
  );

  // An edited block with nowhere to go must not quietly write something else
  // into the user's file.
  const orphan = parse("A paragraph.\n");
  modelTouch(orphan.blocks[0]);
  let threw = false;
  try {
    modelSerialise(orphan);
  } catch {
    threw = true;
  }
  check("an edited block with no serialiser throws rather than guessing", threw);

  // ---------------------------------------------- editing one thing in a list

  // Slice 1b's step 3, and the payoff of the whole slice: an edited block
  // inside a container re-emits, its siblings are handed back, and nothing
  // above it is re-serialised either.
  //
  // The chain walk is the test's own, for finding a block and naming its depth.
  // Clearing the ancestors is `modelTouch`'s job since step 4, which is what the
  // single touch below relies on.
  const chainTo = (blocks, want) => {
    for (const block of blocks) {
      if (want(block)) return [block];
      const below = block.children ? chainTo(block.children, want) : null;
      if (below) return [block, ...below];
    }
    return null;
  };

  const todoSrc = repoFile(CORPUS.todo);
  // The first bullet in the file, found by its own marker: corpus/todo.md writes
  // them `*   `, which is a convention sniffMarkdownStyle reads off the file and
  // slice 3's emitter will have to put back.
  const inList = (blocks) =>
    chainTo(blocks, (b) =>
      b.kind === "paragraph" &&
      b.source.startsWith("*   ") &&
      b.source.length > 40 &&
      todoSrc.indexOf(b.source) === todoSrc.lastIndexOf(b.source));

  // An item is never the block that emits: it has a paragraph in it, so the
  // item re-emits as that paragraph and the paragraph is what the serialiser
  // is asked for. The bytes it owns start at the marker, which is what step 5
  // hands the emitter as data.
  const edited = parse(todoSrc);
  const chain = inList(edited.blocks);
  check(
    "a bullet unique in corpus/todo.md is what the check below edits",
    chain !== null && chain.map((b) => b.kind).join("/") === "list/item/paragraph",
  );

  const item = chain[chain.length - 1];
  const itemSource = item.source;   // read before touching: that is what clears it
  modelTouch(item);                 // one call, at the leaf: step 4 walks up
  let asked = 0;
  const listOut = modelSerialise(edited, (block) => {
    asked += 1;
    return block === item ? "*   ZZZITEM" : "WRONG BLOCK";
  });
  const itemAt = todoSrc.indexOf(itemSource);
  check(
    `editing one bullet rewrites exactly that bullet, and nothing else in ${todoSrc.split("\n").length} lines`,
    listOut === todoSrc.slice(0, itemAt) + "*   ZZZITEM" + todoSrc.slice(itemAt + itemSource.length),
  );
  // The list this bullet is in is the largest block in corpus/todo.md. Before slice 1b it
  // was one block, so the same edit re-serialised a third of the file.
  check("and the serialiser is asked for that block and nothing else", asked === 1);

  // Step 4, and the reason the single touch above is enough. A container still
  // holding its own `source` is emitted from those bytes and never consulted
  // about its children, so an edited item under an untouched list would re-emit
  // into nothing: the edit lost, the document right on screen, the old bullet in
  // the file. This check and the two after it are that failure's cover.
  check("touching a child clears every container above it", chain.every((b) => b.source === null));
  check(
    "and clears nothing beside it — a sibling item keeps its own bytes",
    typeof chain[0].children.find((b) => b !== chain[1]).source === "string",
  );
  check(
    "a top-level block has no parent to walk to",
    edited.blocks.every((b) => b.parent === null),
  );

  // Every link, on a real file, in the direction that matters: a block's parent
  // is the container whose `children` it is in. A link to the wrong block is a
  // touch that clears the wrong bytes, which is the one failure here that writes
  // into the file.
  const misparented = (block) =>
    (block.children || []).flatMap((child) => (child.parent === block ? misparented(child) : [child.kind]));
  check(
    "every child's parent is the container holding it, throughout corpus/todo.md",
    parse(todoSrc).blocks.flatMap(misparented).length === 0,
  );

  // The cost of those links, named rather than discovered later: the model is
  // cyclic now. Nothing has needed to serialise it as JSON, and the alternative
  // was searching the tree for a parent on every keystroke.
  let cyclic = false;
  try {
    JSON.stringify(parse("- a\n- b\n"));
  } catch {
    cyclic = true;
  }
  check("the model is cyclic and no longer JSON.stringify-able", cyclic);

  // The deepest thing in the file, which is where a missing link or a walk that
  // stopped early would show first: a bullet nested in a bullet, five blocks
  // down. One touch, one emitter call, and the other 700-odd lines are the bytes
  // that were read.
  const deep = parse(todoSrc);
  let deepest = null;
  let deepestAt = 0;
  const findDeepest = (block, depth) => {
    if (tiles(block)) return block.children.forEach((c) => findDeepest(c, depth + 1));
    if (depth > deepestAt) {
      deepestAt = depth;
      deepest = block;
    }
  };
  deep.blocks.forEach((b) => findDeepest(b, 1));
  const deepSource = deepest.source;
  check(
    "the deepest leaf in corpus/todo.md is five blocks down and unique in the file",
    deepestAt === 5 && todoSrc.indexOf(deepSource) === todoSrc.lastIndexOf(deepSource),
  );
  modelTouch(deepest);
  let deepAsked = 0;
  const deepOut = modelSerialise(deep, () => {
    deepAsked += 1;
    return "ZZZDEEP";
  });
  const deepAt = todoSrc.indexOf(deepSource);
  check(
    "one touch five deep rewrites exactly that block",
    deepAsked === 1 && deepOut === todoSrc.slice(0, deepAt) + "ZZZDEEP" + todoSrc.slice(deepAt + deepSource.length),
  );

  // Case 2 needs no emitter at all: a container that is edited but whose
  // children are not is a concatenation of bytes that already exist. Only a
  // leaf can reach stage 1's slice 3, which is the only part of this that has
  // to invent markdown.
  const container = parse("- a\n- b\n");
  modelTouch(container.blocks[0]);
  check("an edited container with untouched children needs no serialiser", modelSerialise(container) === "- a\n- b\n");

  let leafThrew = false;
  try {
    const leaf = parse("- a\n- b\n");
    modelTouch(chainTo(leaf.blocks, (b) => b.kind === "paragraph").pop());
    modelSerialise(leaf);
  } catch {
    leafThrew = true;
  }
  check("an edited leaf inside a container still throws rather than guessing", leafThrew);

  // `leading` is emitted because the invariant includes it, not because any
  // document makes one: a container's first child starts on the container's own
  // first line. Measured rather than assumed, since an emitter that dropped it
  // would be correct on every file here and wrong on the first one that was not.
  const leadings = [];
  const collectLeading = (b) => {
    if (!b.children) return;
    leadings.push(b.leading);
    b.children.forEach(collectLeading);
  };
  for (const path of ORACLE_FILES) {
    parse(repoFile(path)).blocks.forEach(collectLeading);
  }
  check(
    `every container in the oracle files has empty leading text (${leadings.length} of them)`,
    leadings.length > 300 && leadings.every((text) => text === ""),
  );

  // ------------------------------------------- the marker, as data for slice 3

  // Slice 1b's step 5. None of the round trips above need this — an item's
  // source is its lines whole and already carries its marker — so what it is for
  // is slice 3's emitter, which has to write the marker and the continuation
  // indent back when the item is edited. Recorded at parse rather than re-read
  // at emit time, so there is one place that can be wrong instead of two.
  //
  // The pure function first, which is where the rules are: a pad is whatever the
  // author wrote, and a tab in the indent stays a tab instead of being counted
  // as one column.
  const prefixes = {
    "- one": ["- ", "  "],
    "  - deep": ["  - ", "    "],
    "*   padded": ["*   ", "    "],
    "1.  ordered": ["1.  ", "    "],
    "10) other delimiter": ["10) ", "    "],
    "\t- tab indented": ["\t- ", "\t  "],
    "- ": ["- ", "  "],
  };
  for (const [line, [marker, indent]] of Object.entries(prefixes)) {
    const got = modelItemPrefix(line);
    check(
      `${JSON.stringify(line)} has marker ${JSON.stringify(marker)} and indent ${JSON.stringify(indent)}`,
      got !== null && got.marker === marker && got.contentIndent === indent,
    );
  }
  check("a line that is not an item has no prefix at all", modelItemPrefix("ordinary text") === null);

  // On the blocks, and only on items: a paragraph's marker would be a marker
  // nobody wrote.
  const marked = parse("*   one\n*   two\n    - deep\n");
  check("an item carries its own marker", marked.blocks[0].children[0].marker === "*   ");
  check("and the indent its continuation lines use", marked.blocks[0].children[0].contentIndent === "    ");
  check(
    "a nested item carries the whole prefix, its parent's indent included",
    chainTo(marked.blocks, (b) => b.kind === "item" && b.source.trimStart().startsWith("- ")).pop().marker === "    - ",
  );
  check("nothing that is not an item has one", marked.blocks[0].marker === null && marked.blocks[0].children[0].children[0].marker === null);

  // ---- Slice 3, step 1: the blockquote chain, recorded per line ----------
  //
  // The hand-written cases first, because each is a shape the fixture has and
  // the oracle sweep below would only report in aggregate.
  {
    const quotes = parse("> one\n> two\n\n>>> deep\n\n  > indented\n\n> lazy\ncontinuation\n");
    const leafOf = (block) => (block.children ? leafOf(block.children[0]) : block);

    check(
      "a quoted paragraph records the chain on each of its own lines",
      JSON.stringify(leafOf(quotes.blocks[0]).quotePrefixes) === JSON.stringify(["> ", "> "]),
    );
    check(
      "and nests, so a leaf three quotes down records all three levels",
      leafOf(quotes.blocks[1]).quotePrefixes.join("|") === ">>> ",
    );
    check(
      "an indented chain is recorded as written rather than normalised",
      leafOf(quotes.blocks[2]).quotePrefixes[0] === "  > ",
    );
    // The case that decided the unit. A lazy continuation carries no `>` at
    // all, so one prefix for the whole block would put one there.
    check(
      "a lazy continuation records the empty chain it actually has",
      JSON.stringify(leafOf(quotes.blocks[3]).quotePrefixes) === JSON.stringify(["> ", ""]),
    );
    check(
      "a block outside a quote records nothing rather than an array of empties",
      parse("plain\n").blocks[0].quotePrefixes === null,
    );
    // A quote is a container and re-emits from its children, so it needs no
    // chain of its own — what it records is its *parents'*, which at the top
    // is nothing. The child is what carries the level.
    check(
      "a top-level quote records no chain itself; its child carries the level",
      quotes.blocks[0].quotePrefixes === null && quotes.blocks[0].children[0].quotePrefixes !== null,
    );
  }

  // Then the oracle, where the property is the one that says the split is the
  // parser's and not this file's: **strip the recorded chain off a quoted
  // block's source lines and what is left is exactly what markdown-it recorded
  // as its content.** Whatever bytes this claims as prefix, the rest of the
  // line is the remainder, so byte-exactness cannot fail here — what can is the
  // split landing in the wrong place, and only `inline.content` can say.
  {
    const quotedLeaves = [];
    const walk = (block, inQuote) => {
      if (tiles(block)) return block.children.forEach((c) => walk(c, inQuote || block.kind === "quote"));
      // A gap read back from an extra `>` line has no line of its own: it is
      // the one before it, in its separator.
      if (inQuote && block.source !== "") quotedLeaves.push(block);
    };
    for (const path of ORACLE_FILES) parse(repoFile(path)).blocks.forEach((b) => walk(b, false));

    check(
      `every line of a quoted block starts with the chain recorded for it (${quotedLeaves.length} leaves)`,
      quotedLeaves.length > 0 &&
        quotedLeaves.every((b) =>
          b.source.split("\n").every((line, i) => line.startsWith(b.quotePrefixes[i]))),
    );
    check(
      "and a recorded chain is only ever indent and `>`",
      quotedLeaves.every((b) => b.quotePrefixes.every((p) => /^(?: {0,3}>[ \t]?)*$/.test(p))),
    );
    // Restricted to a *paragraph* sitting directly in the quote, and both halves
    // of that are load-bearing. With an item in between, markdown-it has taken
    // the item's marker off the content as well, which is 1b's step 5; and a
    // heading carries its own `### `, which comes off too — the fixture's
    // `> ### A heading inside a quote` has the content `A heading inside a
    // quote`, and it failed this check when it was written wider. That is not a
    // chain that was recorded wrongly, it is the next marker down, and step 2
    // is what records it. A paragraph is the one leaf with nothing of its own
    // in front of the text, so it is the one that isolates the chain.
    const direct = quotedLeaves.filter((b) => b.kind === "paragraph" && b.parent && b.parent.kind === "quote");
    check(
      `stripping it gives back exactly what markdown-it called the content (${direct.length} paragraphs)`,
      direct.length > 0 &&
        direct.every((b) =>
          b.source
            .split("\n")
            .map((line, i) => line.slice(b.quotePrefixes[i].length))
            .join("\n") === b.inline.content),
    );
  }

  // ---- Slice 3, step 2: the heading's shape -----------------------------
  //
  // A heading's `level` says nothing about how it was written, so the spelling
  // is recorded. This is the one affix in the model that is a **suffix** — a
  // closing hash run and a setext underline both sit behind the content — which
  // is why the ten blocks in the oracle whose source is not a per-line prefix
  // plus their inline source are all headings.
  {
    const shapeOf = (src) => {
      const doc = parse(src);
      const find = (b) => (b.kind === "heading" ? b : (b.children || []).map(find).find(Boolean));
      return doc.blocks.map(find).find(Boolean);
    };
    const sh = (src) => shapeOf(src).headingShape;

    check("a plain ATX heading records its opening run", sh("### Title\n").open === "### ");
    check("and nothing to close it", sh("### Title\n").close === "" && sh("### Title\n").underline === null);
    check(
      "a closing hash run is recorded whole, with the space in front of it",
      sh("#### Title ####\n").close === " ####",
    );
    // `### x ###` and `### x #` differ only in bytes the renderer throws away,
    // which is the kind of difference this exists to keep.
    check("a closing run of a different length is a different spelling", sh("### Title #\n").close === " #");
    check(
      "a setext heading records its underline as written, not normalised",
      sh("Title\n====\n").underline === "====" && sh("Title\n----------\n").underline === "----------",
    );
    check("a setext heading has no opening run", sh("Title\n====\n").open === "");
    check(
      "a heading inside a quote records the hashes, not the chain in front of them",
      sh("> ### Quoted\n").open === "### ",
    );
    check("an empty ATX heading is a shape rather than a null", sh("###\n").open === "###");
  }

  // The oracle, and the property is byte-level: **the recorded shape puts the
  // heading back together.** Byte-exactness cannot fail for an untouched
  // heading, which re-emits from `source`; what this asserts is that step 3 has
  // everything it needs to write one that was edited, which is the only reason
  // any of this is recorded.
  {
    const headings = [];
    const walk = (b) => (b.children ? b.children.forEach(walk) : b.kind === "heading" && headings.push(b));
    for (const path of ORACLE_FILES) parse(repoFile(path)).blocks.forEach(walk);

    check(
      `every heading in the oracle has a recorded shape (${headings.length} of them)`,
      headings.length > 50 && headings.every((b) => b.headingShape !== null),
    );

    // A heading directly inside an item is read with the item's prefix taken
    // off (TODO 1.17), so that prefix goes back on here as the emitter puts it:
    // the marker on a line that opens the item, the indent on every other.
    const rebuild = (b) => {
      const item = b.parent && b.parent.kind === "item" && !b.headingShape.absolute ? b.parent : null;
      const opens = item && item.leading === "" && item.children[0] === b;
      const at = (i) => (b.quotePrefixes ? b.quotePrefixes[i] : "") +
        (item ? (i === 0 && opens ? item.marker : item.contentIndent) : "");
      const { open, close, underline } = b.headingShape;
      if (underline === null) return at(0) + open + b.inline.content + close;
      const body = (open + b.inline.content).split("\n");
      return body.map((line, i) => at(i) + line).join("\n") + "\n" + at(body.length) + underline;
    };
    const rebuilt = headings.filter((b) => rebuild(b) === b.source);
    check(
      `and it reassembles the heading's own bytes, chain included (${rebuilt.length}/${headings.length})`,
      rebuilt.length === headings.length,
    );

    const setext = headings.filter((b) => b.headingShape.underline !== null);
    const closed = headings.filter((b) => b.headingShape.close !== "");
    check(
      `the oracle holds all three spellings, so none of this is untested (${setext.length} setext, ${closed.length} with a closing run)`,
      setext.length > 0 && closed.length > 0 && headings.length > setext.length + closed.length,
    );
  }

  // Every item in the five files, cross-checked against the parser rather than
  // against itself: markdown-it reports the marker character on the token
  // (`markup`, plus `info` for an ordered item's number), so a regex that had
  // drifted from what the parser saw would show up here rather than in a file.
  const itemsSeen = [];
  const collectItems = (block) => {
    if (block.kind === "item") itemsSeen.push(block);
    (block.children || []).forEach(collectItems);
  };
  for (const path of ORACLE_FILES) {
    parse(repoFile(path)).blocks.forEach(collectItems);
  }
  // Thresholds and not exact counts, deliberately: a count here turns an edit to
  // an oracle file into a failing test about list items, which it did once, on
  // the REWRITE.md entry describing this very check. Since 2026-09-16 the oracle
  // is a fixture and the counts live in the labels — both halves of the same fix.
  //
  // An item inside a blockquote has `> ` in front of its own marker, because a
  // child's source is its lines whole, so `modelItemPrefix` read the start of a
  // line that began with the chain and found nothing. It returned null rather
  // than inventing a marker, and that was **pinned rather than fixed** through
  // 1b, the way step 3's hazard was pinned for step 4: it was the case for
  // recording the quote prefix at parse rather than stripping it at emit time,
  // since emit cannot reach a marker parse never found.
  //
  // Slice 3's step 1 is that recording, and this is where it shows: the split
  // below is gone, and an item behind a `> ` is an ordinary item. None of the
  // five hand-maintained files can see any of this — they contain no blockquote
  // at all, and it took the fixture.
  const quoted = (b) => (b.parent ? b.parent.kind === "quote" || quoted(b.parent) : false);
  const plainItems = itemsSeen.filter((b) => !quoted(b));
  const quotedItems = itemsSeen.filter(quoted);
  check(
    `every item outside a blockquote has a marker (${plainItems.length} of them)`,
    plainItems.length > 200 && plainItems.every((b) => typeof b.marker === "string"),
  );
  check(
    `and since step 1 claimed the chain, so does every item inside one (${quotedItems.length} of them)`,
    quotedItems.length > 0 && quotedItems.every((b) => typeof b.marker === "string"),
  );
  check(
    "an item behind a `> ` records the marker the author wrote, not the chain in front of it",
    quotedItems.every((b) => {
      const open = b.tokens[0];
      const written = open.info ? open.info + open.markup : open.markup;
      return b.marker.trim() === written && !b.marker.includes(">");
    }),
  );
  check(
    "and the marker matches what markdown-it says the item's markup was",
    plainItems.every((b) => {
      const open = b.tokens[0];
      const written = open.info ? open.info + open.markup : open.markup;
      return b.marker.trim() === written;
    }),
  );

  // The claim `contentIndent` rests on, measured rather than assumed: where an
  // item has a continuation line, the indent recorded from its marker is the
  // indent that line actually carries. A file that disagreed — a tab, a lazy
  // continuation — would be a file slice 3 re-wraps differently from the way it
  // was written, and this is where that shows.
  const continued = plainItems
    .map((b) => [b, b.source.split("\n").slice(1).find((line) => line.trim() !== "")])
    .filter(([, line]) => line !== undefined);
  const indentOf = ([, line]) => /^[ \t]*/.exec(line)[0];
  check(
    `every continued item carries the indent its own lines use (${continued.length} of them)`,
    continued.length > 150 && continued.every((c) => indentOf(c) === c[0].contentIndent),
  );
  // That check read `> 150 && every(...)` before 2026-09-13 too, and passed —
  // because not one of the five hand-maintained files indents a list with a tab.
  // `tests/fixtures/torture.md` does, and it failed: the marker `"-\t"` derived
  // the indent `" \t"` where the file continues under a bare `"\t"`. Same column,
  // different bytes. `modelItemPrefix` now reads the written indent instead of
  // reconstructing it, and believes it only when the two land on the same column
  // — so the case below is the one that used to be wrong and the two after it
  // are the ones that must not become wrong in the fixing.
  const tabItems = continued.filter(([b]) => b.marker.includes("\t"));
  check(
    `including the tab-marked ones, which derived a different spelling before (${tabItems.length} of them)`,
    tabItems.length > 0 && tabItems.every((c) => c[0].contentIndent.includes("\t")),
  );
  check(
    "a lazy continuation is not believed — the marker's own column stands",
    modelItemPrefix("- item", "lazily continued").contentIndent === "  " &&
      modelItemPrefix("-\titem", "lazily continued").contentIndent === " \t",
  );
  check(
    "nor is a continuation indented past the marker's column",
    modelItemPrefix("- item", "      pushed further in").contentIndent === "  ",
  );
  check(
    "an item with no continuation line still derives one",
    modelItemPrefix("*   item").contentIndent === "    " &&
      modelItemPrefix("10) item", "").contentIndent === "    ",
  );
  check(
    "and a tab-indented marker is believed only where the columns agree (tab stops are four)",
    modelItemPrefix("-\titem", "\tcontinued").contentIndent === "\t" &&
      modelItemPrefix("-\titem", "    continued").contentIndent === "    ",
  );

  // ------------------------------------------------ the inline tree (slice 2)

  // Slice 2's step 1. markdown-it hands inline content over flat, with
  // `nesting` on each token; the model folds it back into the tree the markup
  // describes. What is under test here is the fold and what it keeps — the
  // offsets into it are step 2, re-emission is step 3, and neither exists yet.
  const inlinesOf = (src) => parse(src).blocks[0].inlines;
  const kindsOf = (nodes) => (nodes || []).map((n) => n.kind);
  const flatten = (nodes, out = []) => {
    for (const node of nodes || []) {
      out.push(node);
      if (node.children) flatten(node.children, out);
    }
    return out;
  };
  const treeDepth = (nodes, depth = 1) =>
    (nodes || []).reduce(
      (max, node) => Math.max(max, node.children ? treeDepth(node.children, depth + 1) : depth),
      0,
    );

  {
    const plain = inlinesOf("just words");
    check(
      "a paragraph with no markup in it is one text node",
      plain.length === 1 && plain[0].kind === "text" &&
        plain[0].content === "just words" && plain[0].children === null,
    );

    // The fold itself: six tokens in a row become a mark holding a link.
    const nested = inlinesOf("**a [b](c) d**");
    check(
      `a mark holds what it marks (${JSON.stringify(kindsOf(nested))} → ` +
        `${JSON.stringify(kindsOf(nested[0].children))})`,
      nested.length === 1 && nested[0].kind === "strong" &&
        kindsOf(nested[0].children).join(",") === "text,link,text" &&
        kindsOf(nested[0].children[1].children).join(",") === "text" &&
        nested[0].children[1].children[0].content === "b",
    );

    // Per-node, where sniffMarkdownStyle can only guess once for a document.
    check(
      "emphasis keeps the delimiter the author wrote",
      inlinesOf("*a*")[0].markup === "*" && inlinesOf("_a_")[0].markup === "_" &&
        inlinesOf("**a**")[0].markup === "**" && inlinesOf("__a__")[0].markup === "__",
    );

    // The fold's one omission, and the reason `**a**` above is one node rather
    // than three: markdown-it puts a zero-length text token on each side of a
    // mark it converted. They hold no bytes, and a position inside one cannot
    // be told from a position beside it.
    check(
      `an empty text token is the parser's bookkeeping, not a node` +
        ` (${JSON.stringify(kindsOf(inlinesOf("**a**")))})`,
      kindsOf(inlinesOf("**a**")).join(",") === "strong" &&
        md.parse("**a**", {})[1].children.filter((t) => t.type === "text").length === 3,
    );
    check(
      "strikethrough is a mark like any other",
      inlinesOf("~~a~~")[0].kind === "strike" && inlinesOf("~~a~~")[0].markup === "~~",
    );

    const span = inlinesOf("`a`")[0];
    const padded = inlinesOf("`` ` ``")[0];
    check(
      "a code span keeps its backtick run and is a leaf",
      span.kind === "code-span" && span.markup === "`" && span.content === "a" &&
        span.children === null && padded.markup === "``" && padded.content === "`",
    );

    // One atom, not its alt text: the alt is parsed by markdown-it into the
    // token's own children, and those are deliberately not folded in.
    const image = inlinesOf("![alt *em*](i.png)");
    check(
      "an image is one node rather than its alt text",
      image.length === 1 && image[0].kind === "image" &&
        image[0].children === null && image[0].content === "alt *em*" &&
        image[0].token.attrGet("src") === "i.png" &&
        image[0].token.children.length > 1,
    );

    // The two constructs only the app's own parser produces, which is what
    // step 0 was for: a bare markdown-it gives neither.
    const math = inlinesOf("An eq $x = a*b*c$ end");
    check(
      `maths survives as one leaf with its delimiter (${JSON.stringify(kindsOf(math))})`,
      kindsOf(math).join(",") === "text,math,text" && math[1].markup === "$" &&
        math[1].content === "x = a*b*c",
    );
    const ref = parse("A [ref][label] link.\n\n[label]: https://e.com\n").blocks[0].inlines;
    check(
      "a link keeps the stamp and href the tree itself does not name",
      ref[1].kind === "link" && ref[1].token.attrGet("data-ref-label") === "label" &&
        ref[1].token.attrGet("href") === "https://e.com" &&
        kindsOf(ref[1].children).join(",") === "text",
    );

    // Both spellings of a break arrive as the same token — which is step 3's
    // problem, and is pinned here so the shape it has to solve is on record.
    check(
      "both hard-break spellings fold to a hardbreak leaf",
      kindsOf(inlinesOf("a  \nb")).join(",") === "text,hardbreak,text" &&
        kindsOf(inlinesOf("a\\\nb")).join(",") === "text,hardbreak,text",
    );
    check(
      "a wrapped line is a softbreak where the author broke it",
      kindsOf(inlinesOf("one\ntwo")).join(",") === "text,softbreak,text",
    );

    // A tree hangs off the block that owns the text, at whatever depth that
    // block sits at — so a list has none and the paragraph inside its item does.
    const list = parse("- a *b*\n").blocks[0];
    const itemParagraph = list.children[0].children[0];
    check(
      "a container has no tree of its own and its blocks do",
      list.inlines === null && list.children[0].inlines === null &&
        kindsOf(itemParagraph.inlines).join(",") === "text,em",
    );
    check(
      "and a block with no inline content has none either",
      parse("```\ncode\n```\n").blocks[0].inlines === null &&
        parse("---\n").blocks[0].inlines === null,
    );
  }

  // The oracle, and the invariant that matters at this step: the fold moves
  // every token into the tree exactly once, in order. A fold that dropped a
  // token would lose the author's text; one that duplicated it would write the
  // text twice when step 3 emits from the tree.
  {
    let blocksFolded = 0;
    let nodes = 0;
    let dropped = 0;
    let depth = 0;
    const kinds = new Map();
    const markups = new Map();
    const wrong = [];

    for (const path of ORACLE_FILES) {
      const walk = (blocks) => {
        for (const block of blocks) {
          if (block.inline) {
            blocksFolded += 1;
            depth = Math.max(depth, treeDepth(block.inlines));
            const flat = flatten(block.inlines);
            nodes += flat.length;
            for (const node of flat) {
              kinds.set(node.kind, (kinds.get(node.kind) || 0) + 1);
              if (node.kind !== "text") {
                const key = `${node.kind} ${JSON.stringify(node.markup)}`;
                markups.set(key, (markups.get(key) || 0) + 1);
              }
            }
            const carried = new Set(flat.map((node) => node.token));
            const opened = block.inline.children.filter((t) => t.nesting !== -1);
            const same = flat.length === opened.filter((t) => carried.has(t)).length &&
              flat.every((node, i) => node.token === opened.filter((t) => carried.has(t))[i]);
            // Every token left out has to be an empty text token — the fold's
            // one omission — or the tree is missing something the author wrote.
            const droppedHere = opened.filter((t) => !carried.has(t));
            dropped += droppedHere.length;
            if (!same || droppedHere.some((t) => t.type !== "text" || t.content !== "")) {
              wrong.push(`${path}: ${JSON.stringify(block.inline.content.slice(0, 30))}`);
            }
          }
          if (block.children) walk(block.children);
        }
      };
      walk(parse(repoFile(path)).blocks);
    }

    check(
      `every inline token carrying anything is in the tree exactly once, in order` +
        ` (${blocksFolded} blocks, ${nodes} nodes, ${dropped} empty text tokens left out)` +
        (wrong.length ? ` — ${wrong.length} disagreed: ${wrong.slice(0, 3).join(", ")}` : ""),
      wrong.length === 0 && blocksFolded > 800 && nodes > 10000 && dropped > 0,
    );
    // Levels of nodes, leaves included, so a mark holding a link holding text
    // is 3. REWRITE.md's measured "deepest inline nesting: 2" counts only the
    // nodes that hold others, which is the same shape read one way rather than
    // the other — said here because two numbers for one fact invite a bug
    // report about whichever one is met second.
    check(
      `the tree nests as deep as these files do (${depth} levels of nodes, leaves included)`,
      depth >= 3,
    );

    // Nothing in the oracle should land in the fallback bucket: an "unknown"
    // here is a construct the app parses and this file has never been told
    // about, which step 3 would then have to emit blind.
    const named = [...kinds].sort((a, b) => b[1] - a[1]);
    check(
      `every kind in the oracle is named (${named.map(([k, n]) => `${k} ${n}`).join(", ")})`,
      !kinds.has("unknown") &&
        ["text", "softbreak", "code-span", "strong", "em", "link", "image", "math",
          "hardbreak", "strike"].every((k) => (kinds.get(k) || 0) > 0),
    );

    // The claim the delimiter-on-the-node design rests on: these files spell
    // the same mark both ways, and the tree tells them apart rather than
    // handing step 3 one document-wide guess.
    const seen = (key) => markups.get(key) || 0;
    check(
      `both spellings of every mark occur and are distinguished` +
        ` (em ${seen('em "*"')}/${seen('em "_"')},` +
        ` strong ${seen('strong "**"')}/${seen('strong "__"')},` +
        ` code ${seen('code-span "`"')}/${seen('code-span "``"')})`,
      seen('em "*"') > 0 && seen('em "_"') > 0 &&
        seen('strong "**"') > 0 && seen('strong "__"') > 0 &&
        seen('code-span "`"') > 0 && seen('code-span "``"') > 0,
    );
    // markdown-it marks an autolink on the token that opens it, which is the
    // one spelling a link carries in `markup` at all — the rest of a link's
    // shape is on `attrs`, and rebuilding from those is step 5.
    check(
      `an autolink is distinguishable from a written-out link (${seen('link "autolink"')})`,
      seen('link "autolink"') > 0 && seen('link ""') > 0,
    );
  }

  // --------------------------------------------- the text coordinate (slice 2)

  // Slice 2's step 2: the space a model position's offset counts in, and the
  // two functions that map into and out of it. Done here rather than in stage 2
  // because with no renderer in the way it is testable with no DOM, which is
  // the whole reason stage 1 comes first.
  const textOf = (src) => modelInlineText(parse(src).blocks[0].inlines);

  {
    check("a paragraph with no markup is its own text", textOf("plain words") === "plain words");
    check(
      `a mark's delimiters are zero-width (${JSON.stringify(textOf("**a**b"))})`,
      textOf("**a**b") === "ab" && textOf("_x_") === "x" && textOf("~~y~~") === "y",
    );
    check(
      `a code span's content counts and its backticks do not (${JSON.stringify(textOf("`a b`"))})`,
      textOf("`a b`") === "a b" && textOf("`` ` ``") === "`",
    );
    check(
      "a soft break is one character, and it is a newline",
      textOf("one\ntwo") === "one\ntwo",
    );
    check(
      "and so is a hard break, in both spellings",
      textOf("a  \nb") === "a\nb" && textOf("a\\\nb") === "a\nb",
    );
    // The rule the plan named for images, and the same argument for maths: what
    // the reader sees is not the characters the model holds.
    check(
      `an image is one character rather than its alt text (${JSON.stringify(textOf("![alt text](i.png)"))})`,
      textOf("![alt text](i.png)") === "￼",
    );
    check(
      `an equation is one character rather than its TeX (${JSON.stringify(textOf("$x = a*b*c$"))})`,
      textOf("$x = a*b*c$") === "￼" && textOf("a $x$ b") === "a ￼ b",
    );
    check(
      "a block with no inline content has no text",
      modelInlineText(null) === "" && modelInlineText([]) === "",
    );

    // Both directions, on a tree with a mark, an atom and a break in it.
    const doc = parse("**bo**ld ![i](u)\nnext");
    const nodes = doc.blocks[0].inlines;
    const text = modelInlineText(nodes);
    check(
      `the two directions agree on every offset (${JSON.stringify(text)})`,
      text === "bold ￼\nnext" &&
        [...text].every((_, i) => {
          const at = modelInlineAt(nodes, i);
          return modelInlineOffset(nodes, at.node, at.offset) === i;
        }),
    );

    // A boundary belongs to the node that ends there: undoLocateOffset's own
    // rule, kept so stage 2 ports the caret behaviour rather than re-deciding
    // it -- and it is what makes a position after a mark still inside it.
    const bold = modelInlineAt(nodes, 2);
    const after = modelInlineAt(nodes, 3);
    check(
      `a boundary belongs to the node that ends there (${bold.path.map((n) => n.kind).join(",")} / ` +
        `${after.path.map((n) => n.kind).join(",") || "none"})`,
      bold.offset === 2 && bold.path.map((n) => n.kind).join(",") === "strong" &&
        after.path.length === 0 && after.node.content === "ld ",
    );
    check(
      "which is how the tree says what marks a position carries",
      modelInlineAt(nodes, 0).path.map((n) => n.kind).join(",") === "strong" &&
        modelInlineAt(nodes, text.length).path.length === 0,
    );

    // Out of range clamps rather than failing, the way a restore onto text that
    // got shorter needs it to.
    const end = modelInlineAt(nodes, 999);
    check(
      "past the end lands at the end, and before the start at the start",
      end.node.content === "next" && end.offset === 4 &&
        modelInlineAt(nodes, -5).offset === 0,
    );
    check(
      "an empty tree is a position a caret can be in",
      modelInlineAt(null, 0).node === null && modelInlineAt([], 3).offset === 0,
    );
    check(
      "a node from another tree has no offset in this one",
      modelInlineOffset(nodes, parse("elsewhere").blocks[0].inlines[0]) === null,
    );
    // A mark is addressable too: `within` counts into its whole subtree.
    check(
      "a mark's own offset is where what it marks begins",
      modelInlineOffset(nodes, nodes[0]) === 0 &&
        modelInlineOffset(nodes, nodes[0], 2) === 2 &&
        modelInlineOffset(nodes, nodes[0], 99) === 2,
    );
  }

  // The oracle again, and the property is the fixpoint: every leaf, at both its
  // edges and its middle, maps to an offset that maps back to that same place.
  // A space that disagreed with itself would land the caret somewhere else
  // after every render.
  {
    let leaves = 0;
    let characters = 0;
    let atoms = 0;
    const wrong = [];
    let plainBlocks = 0;
    const plainMismatch = [];

    for (const path of ORACLE_FILES) {
      const walk = (blocks) => {
        for (const block of blocks) {
          if (block.inlines) {
            const nodes = block.inlines;
            const text = modelInlineText(nodes);
            characters += text.length;
            atoms += [...text].filter((c) => c === "￼").length;

            // markdown-it's own record of the block, as an independent reading:
            // a block whose tree is a single text node has no markup in it, so
            // the text the model renders is the content the parser recorded.
            if (nodes.length === 1 && nodes[0].kind === "text") {
              plainBlocks += 1;
              if (text !== block.inline.content) {
                plainMismatch.push(`${path}: ${JSON.stringify(text.slice(0, 30))}`);
              }
            }

            const flat = flatten(nodes).filter((n) => !n.children);
            for (const leaf of flat) {
              leaves += 1;
              const length = modelInlineText([leaf]).length;
              for (const within of [0, Math.floor(length / 2), length]) {
                const offset = modelInlineOffset(nodes, leaf, within);
                const back = modelInlineAt(nodes, offset);
                // The left bias makes one disagreement legitimate: offset 0 of
                // a leaf is also the end of the leaf before it, and that is the
                // place the boundary belongs to. Compare the offsets, which is
                // what a caret is, rather than the node.
                if (offset === null || modelInlineOffset(nodes, back.node, back.offset) !== offset) {
                  wrong.push(`${path}: ${JSON.stringify(leaf.content.slice(0, 20))} @${within}`);
                }
              }
            }
          }
          if (block.children) walk(block.children);
        }
      };
      walk(parse(repoFile(path)).blocks);
    }

    check(
      `every leaf maps to an offset that maps back to it` +
        ` (${leaves} leaves, ${characters} characters, ${atoms} of them atoms)` +
        (wrong.length ? ` — ${wrong.length} did not: ${wrong.slice(0, 3).join(", ")}` : ""),
      wrong.length === 0 && leaves > 9000 && characters > 200000 && atoms > 0,
    );
    check(
      `and in a block with no markup the model's text is what markdown-it recorded` +
        ` (${plainBlocks} of them)` +
        (plainMismatch.length ? ` — ${plainMismatch.length} did not` : ""),
      plainMismatch.length === 0 && plainBlocks > 100,
    );
  }

  // ------------------------------------------------ put back what was written
  //                                                             (slice 2, step 3)

  // markdown-it discards four spellings on the way from source to token: a
  // code span's padding, a backslash escape, a link's angle-bracket
  // destination, and which of the two hard-break spellings was used — plus a
  // fifth the plan does not name, the whitespace a soft or hard break's own
  // line surrenders to CommonMark on both sides of it. All five are recorded
  // on the node at parse time, in `raw` (and a link or image's tail in `tail`),
  // rather than re-derived at emit time: the same rule 1b's step 5 follows for
  // a list item's marker, and for the same reason — record first, so there is
  // only one place that can be wrong about it.
  //
  // `modelInlineSource` is the inverse of `modelInlines`: an inline tree back
  // to the raw text it was folded from, for every node that carries one of
  // these fields. `roundTrips` checks it against the block's own
  // `inline.content` rather than the caller's raw `src`, since a reference
  // link's definition line is a `gap` block of its own — this is the check
  // slice 1b's tiling invariant does not reach, because an untouched block
  // never asks its tree anything at all.
  const firstBlock = (src) => parse(src).blocks[0];
  const roundTrips = (src) => {
    const block = firstBlock(src);
    return modelInlineSource(block.inlines, md) === block.inline.content;
  };

  {
    check(
      `a code span with no padding keeps none (${JSON.stringify(modelInlineSource(firstBlock("`a`").inlines, md))})`,
      roundTrips("`a`"),
    );
    check(
      `and one with padding keeps it, rather than the content markdown-it stripped (${JSON.stringify(modelInlineSource(firstBlock("` a `").inlines, md))})`,
      roundTrips("` a `"),
    );
    check(
      "padding forced by a leading or trailing backtick round-trips too",
      roundTrips("`` `a` ``") && roundTrips("`` a` ``"),
    );
    check(
      `an escape is preserved, backslash and all (${JSON.stringify(modelInlineSource(firstBlock("\\*not em\\*").inlines, md))})`,
      roundTrips("\\*not em\\*") &&
        // and a real mark right beside an escaped one is not confused for it
        roundTrips("\\*a\\* and *b*"),
    );
    check(
      `both hard-break spellings keep their own bytes (${JSON.stringify(modelInlineSource(firstBlock("a  \nb").inlines, md))} / ${JSON.stringify(modelInlineSource(firstBlock("a\\\nb").inlines, md))})`,
      roundTrips("a  \nb") && roundTrips("a\\\nb"),
    );
    check(
      "a hard break's exact space count survives, not just its being a break",
      roundTrips("a    \nb"),
    );
    check(
      "a soft break's own trailing space and the next line's stripped indent both survive",
      roundTrips("a \n  b") && roundTrips("a\n  b") && roundTrips("a  \n"),
    );
    check(
      `a bare link destination and an angle-bracket one keep their own spelling (${JSON.stringify(modelInlineSource(firstBlock("[t](<u v>)").inlines, md))})`,
      roundTrips("[t](u)") && roundTrips("[t](<u v>)"),
    );
    check(
      "a title round-trips along with the destination, in both quote styles",
      roundTrips('[t](u "title")') && roundTrips("[t](u 'title')"),
    );
    check(
      "an autolink round-trips, angle brackets and all",
      roundTrips("<https://example.com>"),
    );
    check(
      "a reference link's tail round-trips in each of its three forms",
      roundTrips("[t][label]\n\n[label]: u") &&
        roundTrips("[label][]\n\n[label]: u") &&
        roundTrips("[label]\n\n[label]: u"),
    );
    check(
      "an image's alt text and its tail both round-trip, inline and reference alike",
      roundTrips("![alt text](i.png \"title\")") && roundTrips("![alt][ref]\n\n[ref]: u.png"),
    );
    check(
      "marks nest without losing track of the cursor between them",
      roundTrips("**bo *ld* text** and `code` and ~~gone~~"),
    );
    // Until 2026-12-07 this asserted a throw (tasks/entities-open.md).
    check("an HTML entity's spelling round-trips", (() => {
      try {
        return roundTrips("a &amp; b");
      } catch {
        return false;
      }
    })());
  }

  // The oracle again. Every inline-bearing block, at every depth — a table
  // cell is still 1b's floor and holds no tree of its own — reconstructs its
  // own `inline.content` exactly. `corpus/todo.md`'s own diet has no images or
  // reference links to speak of; the walk still visits every block that does,
  // in `tests/fixtures/torture.md`, the same way the earlier oracle checks in
  // this suite lean on it for the constructs the five hand-maintained files
  // never once use.
  {
    let blocks = 0;
    const wrong = [];
    for (const path of ORACLE_FILES) {
      const walk = (list) => {
        for (const block of list) {
          if (block.inlines) {
            blocks += 1;
            const out = modelInlineSource(block.inlines, md);
            if (out !== block.inline.content) {
              wrong.push(`${path}: ${JSON.stringify(block.inline.content.slice(0, 30))}`);
            }
          }
          if (block.children) walk(block.children);
        }
      };
      walk(parse(repoFile(path)).blocks);
    }
    check(
      `every inline-bearing block in the oracle reconstructs its own source exactly (${blocks} blocks)` +
        (wrong.length ? ` — ${wrong.length} did not: ${wrong.slice(0, 3).join(", ")}` : ""),
      wrong.length === 0 && blocks > 800,
    );
  }

  // ------------------------------------------------------------ escaping
  //                                                          (slice 2, step 4)

  // `modelEscapeText` is what `modelInlineSource` falls back to for a text
  // node with no `raw` recorded — genuinely new content, typed fresh or built
  // by a command — and the property under test is minimal escaping: a
  // backslash only where leaving the character bare would change what it
  // parses as. `escapes` decodes the result back through the real parser
  // rather than trusting the function's own opinion of itself, the same
  // discipline the block-level checks in this suite already hold: a function
  // that escaped everything indiscriminately would pass a bare correctness
  // check and fail this one.
  const escapes = (text) => {
    const escaped = modelEscapeText(md, text);
    const children = md.parseInline(escaped, {})[0]?.children || [];
    const decoded = children.length === 1 && children[0].type === "text" ? children[0].content : null;
    return { escaped, decoded };
  };

  {
    check(
      "plain prose with nothing markdown-active needs no escape at all",
      escapes("plain words").escaped === "plain words",
    );
    check(
      `a single emphasis pair escapes only its opening delimiter (${JSON.stringify(escapes("*a*").escaped)})`,
      escapes("*a*").escaped === "\\*a*" && escapes("_x_").escaped === "\\_x_",
    );
    check(
      "and the same is true with plain text on either side of the pair",
      escapes("a*b*c").decoded === "a*b*c",
    );
    check(
      "two independent pairs in one run are each escaped once, and nothing between them is touched",
      escapes("say *this*, and _that_, plainly").escaped === "say \\*this*, and \\_that_, plainly",
    );
    check(
      "a code span, an autolink, and strikethrough each escape their own opening delimiter",
      escapes("a `code` span").escaped === "a \\`code` span" &&
        escapes("<https://x>").escaped === "\\<https://x>" &&
        escapes("~~gone~~").escaped === "\\~~gone~~",
    );
    check(
      "a link-shaped bracket pair and a bare dollar sign both escape",
      escapes("[text](url)").escaped === "\\[text](url)" && escapes("equation $x$").escaped === "equation \\$x$",
    );
    check(
      "characters with nowhere to pair — a lone bracket, a lone dollar, spaced-out asterisks — stay bare",
      escapes("[text]").escaped === "[text]" &&
        escapes("price is $5 and $10").escaped === "price is $5 and $10" &&
        escapes("5 * 3 * 2 is arithmetic").escaped === "5 * 3 * 2 is arithmetic",
    );
    check(
      "a backslash before a letter is already literal and needs no second one",
      escapes("path\\to\\file").escaped === "path\\to\\file",
    );
    check(
      "an HTML entity and a numeric character reference are both escaped so they stay literal text",
      escapes("a &amp; b").decoded === "a &amp; b" && escapes("a &#65; b").decoded === "a &#65; b",
    );
    check(
      "a bare ampersand with no entity shape after it needs nothing",
      escapes("Q & A").escaped === "Q & A",
    );
    check(
      `a backslash already sitting in front of punctuation is not mistaken for the escape it looks like (${JSON.stringify(escapes("already \\*escaped\\*").escaped)})`,
      escapes("already \\*escaped\\*").decoded === "already \\*escaped\\*",
    );
    check(
      "which is what stops the naive whole-string check from looping forever on it",
      escapes("a\\\\b").decoded === "a\\\\b",
    );
  }

  // A `$` is judged against the whole block rather than its own leaf, because
  // `mathSpan` scans the raw source straight through a mark's delimiters: two
  // fresh dollars either side of `**` each reparse flat alone and pair into an
  // equation together. Each case types into a parsed block and asks the real
  // parser what the emitted bytes mean — no maths beyond what the tree holds —
  // and pins the bytes, which is what shows the untouched leaves kept theirs.
  {
    const emitted = (src, edits) => {
      const doc = parse(src);
      const block = doc.blocks[0];
      for (const [at, text] of edits) modelInlineSplice(block, at, at, text);
      const out = modelEmitLeaf(block, md, doc);
      const tokens = md.parseInline(out, {})[0]?.children || [];
      return {
        out,
        maths: tokens.filter((t) => t.type === "math").map((t) => t.content),
        codes: tokens.filter((t) => t.type === "code_inline").map((t) => t.content),
      };
    };

    const across = emitted("a **b** c\n", [[3, "$"], [6, "$"]]);
    check(
      `two typed dollars either side of a mark's closer do not pair into an equation (${JSON.stringify(across.out)})`,
      across.out === "a **b\\$** c$" && across.maths.length === 0,
    );

    const before = emitted("a $x$ b\n", [[2, "$b "]]);
    check(
      `a typed dollar does not pair with an untouched equation's opener and break it (${JSON.stringify(before.out)})`,
      before.out === "a \\$b $x$ b" && before.maths.length === 1 && before.maths[0] === "x",
    );

    const closer = emitted("costs $5 **and** more\n", [[19, "x$"]]);
    check(
      `an untouched dollar is left alone and the typed one that would close it is escaped (${JSON.stringify(closer.out)})`,
      closer.out === "costs $5 **and** morex\\$" && closer.maths.length === 0,
    );

    const price = emitted("a **b** c\n", [[3, "$"], [6, "$5"]]);
    check(
      `a typed dollar with nothing to pair with stays bare (${JSON.stringify(price.out)})`,
      price.out === "a **b$** c$5" && price.maths.length === 0,
    );

    // A code span pairs through a mark's delimiters the same way, so a typed
    // backtick is judged against the whole block too.
    const ticks = emitted("a **b** c\n", [[3, "`"], [6, "`"]]);
    check(
      `two typed backticks either side of a mark's closer do not pair into a code span (${JSON.stringify(ticks.out)})`,
      ticks.out === "a **b\\`** c`" && ticks.codes.length === 0,
    );

    const opener = emitted("a `x` b\n", [[0, "`"]]);
    check(
      `a typed backtick does not pair with an untouched code span's opener and break it (${JSON.stringify(opener.out)})`,
      opener.out === "\\`a `x` b" && opener.codes.length === 1 && opener.codes[0] === "x",
    );

    // A run of two or more is where "escaping it changes something" is not
    // enough: a backslash does not stop a code span closing on the backtick
    // after it, so escaping the second of a lone `` makes a span holding `\`.
    // The pass stops once the block parses as it would with every typed one
    // escaped, so a run that already pairs with nothing is left bare.
    const lone = emitted("a b\n", [[0, "``"]]);
    check(
      `a typed run of two backticks that pairs with nothing stays bare (${JSON.stringify(lone.out)})`,
      lone.out === "``a b" && lone.codes.length === 0,
    );
    const three = emitted("a `x` b\n", [[0, "```"]]);
    check(
      `a typed run of three before an untouched code span stays bare, and the span is kept (${JSON.stringify(three.out)})`,
      three.out === "```a `x` b" && three.codes.length === 1 && three.codes[0] === "x",
    );
    const after = emitted("a `x` b\n", [[5, "``"]]);
    check(
      `a typed run of two after an untouched code span stays bare (${JSON.stringify(after.out)})`,
      after.out === "a `x` b``" && after.codes.length === 1 && after.codes[0] === "x",
    );
    const runs = emitted("a **b** c\n", [[3, "``"], [7, "`"]]);
    check(
      `typed backticks either side of a mark that pair with nothing take no backslash (${JSON.stringify(runs.out)})`,
      runs.out === "a **b``** c`" && runs.codes.length === 0,
    );

    // A fresh backtick inside a wrongly paired equation changes only what the
    // equation holds when escaped; the `$` that closed it is the one to take.
    const inside = emitted("costs $5 and `y` here\n", [[16, "`"], [18, "$"]]);
    check(
      `a typed backtick inside a wrong pairing is left alone, and the dollar that made it is escaped (${JSON.stringify(inside.out)})`,
      inside.out === "costs $5 and `y` h`e\\$re" && inside.maths.length === 0 && inside.codes.length === 1,
    );

    // A `$` typed inside a code span after an untouched price: no backslash
    // can go into a code span, and the price is untouched, so it is the
    // parser that must not close an equation inside the span.
    const priced = emitted("costs $5 `x` y\n", [[10, "$"]]);
    check(
      `a dollar typed inside a code span does not close an untouched price into an equation (${JSON.stringify(priced.out)})`,
      priced.out === "costs $5 `x$` y" && priced.maths.length === 0 && priced.codes.length === 1 && priced.codes[0] === "x$",
    );

    const inLeaf = emitted("a b\n", [[3, " `x`"]]);
    check(
      `a typed backtick pair inside one leaf is settled by the leaf's own escaping, as before (${JSON.stringify(inLeaf.out)})`,
      inLeaf.out === "a b \\`x`" && inLeaf.codes.length === 0,
    );
  }

  // Every typed delimiter is judged against the whole block
  // (tasks/typed-delimiters-whole-block.md). The oracle is the reviewers'
  // fuzz's own: type into a parsed block, emit it, reparse what was written,
  // and compare the two leaf by leaf — marks, code, maths, links and the text
  // between them. Each case is a shape the fuzz found written wrong.
  {
    const leaves = (nodes, out = []) => {
      for (const n of nodes || []) {
        if (n.children) {
          out.push("<" + n.kind);
          leaves(n.children, out);
          out.push(">");
        } else if (n.kind === "text") {
          if (typeof out.at(-1) === "string" && out.at(-1).startsWith("T:")) out[out.length - 1] += n.content;
          else out.push("T:" + n.content);
        } else out.push(n.kind + ":" + (n.content ?? ""));
      }
      return out;
    };
    const rereads = (src, edits) => {
      const doc = parse(src);
      const block = doc.blocks[0];
      for (const [at, text] of edits) modelInlineSplice(block, at, at, text);
      const out = modelEmitLeaf(block, md, doc);
      const again = parse(out + "\n").blocks[0];
      const same = JSON.stringify(leaves(again.inlines)) === JSON.stringify(leaves(block.inlines));
      return { out, same };
    };
    for (const [label, src, edits] of [
      ["** typed at the start of a bold word", "**bold `code` bold** tail\n", [[0, "**"]]],
      ["** typed inside a bold word before a space", "**bold `code` bold** tail\n", [[4, "**"]]],
      ["* typed at the end of an italic word", "a *em* b\n", [[4, "*"]]],
      ["~~ typed against a strikethrough", "a ~~s~~ b\n", [[3, "~~"]]],
      ["_ typed against an underscore emphasis", "a _e_ b\n", [[2, "_"]]],
      ["a backslash typed at the end of an italic word", "a *em* `c` z\n", [[4, "\\"]]],
      ["a backslash typed straight before an equation", "a $x$ b\n", [[2, "q\\"]]],
      ["a backslash typed straight before a code span", "a `x` b\n", [[2, "q\\"]]],
      ["a backslash typed straight before a bold word", "a **b** c\n", [[2, "\\"]]],
      ["[ and ] typed around a link", "a [l](u) b\n", [[2, "["], [4, "]"]]],
      ["a bracket pair typed before a destination-like text", "see (u) end\n", [[3, " [x]"]]],
    ]) {
      const { out, same } = rereads(src, edits);
      check(`${label} reads back as typed (${JSON.stringify(out)})`, same);
    }

    // The pass parses with the document's reference definitions, so a typed
    // bracket that would make or break a `[text][label]` link is judged too.
    // The written block is read back inside the whole document, definitions
    // and all.
    const inDocument = (src, edits) => {
      const doc = parse(src);
      const block = doc.blocks[0];
      for (const [at, text] of edits) modelInlineSplice(block, at, at, text);
      const out = modelEmitLeaf(block, md, doc);
      const rest = src.slice(src.indexOf("\n\n"));
      const again = parse(out + rest).blocks[0];
      return { out, same: JSON.stringify(leaves(again.inlines)) === JSON.stringify(leaves(block.inlines)) };
    };
    for (const [label, src, edits, want] of [
      ["] typed inside a reference link's text", "see [a][b] here\n\n[b]: u\n", [[5, "]"]], null],
      ["[b] typed as prose where b is defined", "see x\n\n[b]: u\n", [[5, " [b]"]], null],
      ["[z] typed as prose where nothing defines it", "see x\n\n[b]: u\n", [[5, " [z]"]], "see x [z]"],
      ["] typed inside an inline link's text", "see [a](u) here\n\nend\n", [[5, "]"]], "see [a\\]](u) here"],
    ]) {
      const { out, same } = inDocument(src, edits);
      check(`${label} reads back as typed (${JSON.stringify(out)})`, same && (want === null || out === want));
    }

    // The format commands judge their result by reading it back with the
    // document's definitions, and the drag writes and reads back with them:
    // both must hand the pass the same labels the save path does, or a Bold
    // the save path would write is refused, and a dragged `[b]` turns live.
    const boldThenRead = (src, at, typed, from, to) => {
      const doc = parse(src);
      const block = doc.blocks[0];
      modelInlineSplice(block, at, at, typed);
      const applied = (modelToggleMark(doc, { block, offset: from, to: { block, offset: to } }, "strong", md) || []).length;
      const out = modelEmitLeaf(block, md, doc);
      const again = parse(out + src.slice(src.indexOf("\n\n"))).blocks[0];
      return { applied, out, same: JSON.stringify(leaves(again.inlines)) === JSON.stringify(leaves(block.inlines)) };
    };
    for (const [label, src, at, typed, from, to, want] of [
      ["Bold beside a typed [b] where b is defined", "a b c\n\n[b]: u\n", 0, "[b] ", 8, 9, "\\[b] a b **c**"],
      ["Bold beside a ] typed into a reference link's text", "a [l][b] c\n\n[b]: u\n", 3, "]", 5, 6, "a [l\\]][b] **c**"],
      ["Bold beside a typed [z] that nothing defines", "a b c\n\n[b]: u\n", 0, "[z] ", 8, 9, "[z] a b **c**"],
      ["Bold with no typed brackets", "a b c\n\n[b]: u\n", 0, "", 4, 5, "a b **c**"],
    ]) {
      const { applied, out, same } = boldThenRead(src, at, typed, from, to);
      check(`${label} is applied, and reads back (${JSON.stringify(out)})`, applied > 0 && same && out === want);
    }
    {
      const doc = parse("x\n\n[b]: u\n");
      const block = doc.blocks[0];
      modelInlineSplice(block, 1, 1, " [b] y");
      const env = modelReferenceEnv(doc, md);
      const moved = modelInlineSourceRange(block, 2, 5, md, env);
      const landed = modelParse(moved, md, modelReferenceEnv(doc, md)).blocks[0];
      check(`a dragged typed [b] lands as text where b is defined (${JSON.stringify(moved)})`,
        JSON.stringify(leaves(landed.inlines)) === JSON.stringify(["T:[b]"]));
      const linked = parse("a [l][b] c\n\n[b]: u\n");
      const movedLink = modelInlineSourceRange(linked.blocks[0], 2, 3, md, modelReferenceEnv(linked, md));
      const landedLink = modelParse(movedLink, md, modelReferenceEnv(linked, md)).blocks[0];
      check(`a dragged reference link lands as a link (${JSON.stringify(movedLink)})`,
        leaves(landedLink.inlines)[0] === "<link");
    }

    // A dragged piece of a line lands as the text it was, never as a block its
    // first characters open when they start a line, and the backslash that
    // kept them text for the parse is not left in the file mid-line. Each
    // case drags [from, to) of the first block into "q r" at `at`, the way
    // modelInputDrop does, and reads the paragraph it landed in back.
    const dragged = (src, from, to, at, defs = "", into = "q r\n") => {
      const doc = parse(src + "\n" + into + defs);
      const env = modelReferenceEnv(doc, md);
      const block = doc.blocks[0];
      const moved = modelInlineSourceRange(block, from, to, md, env);
      const target = modelFlatten(doc).find((b) => b !== block && b.inlines && /q r/.test(modelInlineText(b.inlines)));
      const there = modelInlineText(target.inlines);
      const edges = { lead: at > 0 && there[at - 1] !== "\n", trail: at < there.length && there[at] !== "\n" };
      const blocks = modelDropBlocks(moved, md, env, edges);
      modelInsertBlocks(doc, target, at, blocks);
      const out = modelEmitLeaf(target, md, doc);
      const whole = modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc));
      const again = modelFlatten(parse(whole)).find((b) => b.inlines && /q/.test(modelInlineText(b.inlines)) && b.kind === target.kind);
      return { moved, blocks, out, same: !!again && JSON.stringify(leaves(again.inlines)) === JSON.stringify(leaves(target.inlines)),
        first: leaves(target.inlines)[1] };
    };
    for (const [label, src, from, to, at, want] of [
      ["a continuation line reading as a definition", "p\n[b]: v\n", 2, 8, 1, "q[b]: v r"],
      ["a heading marker from a line's middle", "a # x b\n", 2, 5, 1, "q# x r"],
      ["a bullet from a line's middle", "a - x\n", 2, 5, 1, "q- x r"],
      ["a quote marker from a line's middle", "a > x\n", 2, 5, 1, "q> x r"],
      ["a rule's stars from a line's middle", "a *** b\n", 2, 5, 1, "q*** r"],
      ["an ordered marker from a continuation line", "a\n2. x\n", 2, 6, 1, "q2. x r"],
      ["two lines, the first opening with a bullet", "a - x\n2. y\n", 2, 10, 1, "q- x\n2. y r"],
      ["a heading marker dropped at a paragraph's start", "a # x b\n", 2, 5, 0, "\\# xq r"],
      ["a heading marker with the space before it", "a # x b\n", 1, 5, 1, "q # x r"],
      ["a bullet with the space before it", "a - x\n", 1, 5, 1, "q - x r"],
      ["a heading marker with two spaces before it", "a  # x b\n", 1, 6, 1, "q  # x r"],
      ["a word with the space before it", "a x b\n", 1, 3, 1, "q x r"],
      ["a word with the space after it", "a x b\n", 2, 4, 1, "qx  r"],
      ["a bold word with a space either side", "a **x** b\n", 1, 4, 1, "q **x**  r"],
      ["a code word with the space before it", "a `x` b\n", 1, 3, 1, "q `x` r"],
      ["a definition whose label holds its own escaped colon", "p\n[a\\:b]: v\n", 2, 11, 1, "q[a\\:b]: v r"],
      ["a space dropped at a paragraph's start", "a x b\n", 1, 3, 0, "xq r"],
      ["a space dropped at a paragraph's end", "a x b\n", 2, 4, 3, "q rx"],
      ["a heading marker and its space dropped at a paragraph's start", "a # x b\n", 1, 5, 0, "\\# xq r"],
      ["a word and the break after it", "a x  \ny b\n", 1, 4, 1, "q x r"],
      ["a word and the backslash break after it", "a x\\\ny b\n", 1, 4, 1, "q x r"],
      ["a break and the word after it", "a x  \ny b\n", 3, 5, 1, "qy r"],
      ["two lines across a two-space break", "a x  \ny b\n", 2, 5, 1, "qx  \ny r"],
      ["an escaped backslash and a softbreak", "a \\\\\ny b\n", 2, 5, 1, "q\\\\\ny r"],
      ["a word and the two backslash breaks after it", "a x\\\n\\\ny b\n", 2, 5, 1, "qx r"],
      ["a word and the one backslash break after it", "a x\\\ny b\n", 2, 4, 1, "qx r"],
      ["a word, an escaped backslash and a softbreak", "a x\\\\\ny b\n", 2, 5, 1, "qx\\\\ r"],
      ["a space, a backslash break and a word", "a \\\nx b\n", 1, 4, 1, "qx r"],
      ["a tab, a backslash break and a word", "a\t\\\nx b\n", 1, 4, 1, "qx r"],
      ["a space, a backslash break and a word dropped at a paragraph's start", "a \\\nx b\n", 1, 4, 0, "xq r"],
    ]) {
      const { moved, blocks, out, same } = dragged(src, from, to, at);
      check(`${label} lands as text (${JSON.stringify(moved)} → ${JSON.stringify(out)})`,
        blocks.length === 1 && blocks[0].kind === "paragraph" && same && out === want);
    }
    {
      const { moved, out, same, first } = dragged("p\n[b]: v\n", 2, 6, 1, "\n[b]: u\n");
      check(`a defined [b] dragged off a line reading as a definition lands as a link (${JSON.stringify(moved)} → ${JSON.stringify(out)})`,
        same && out === "q[b]: v r" && first === "<link");
    }
    for (const [label, fragment] of [
      ["a lone backslash break", "\\\n"],
      ["two backslash breaks", "\\\n\\\n"],
    ]) {
      const blocks = modelDropBlocks(fragment, md, {});
      check(`${label} dragged lands nothing, so the drop takes nothing out`,
        blocks.length === 0 || (blocks.length === 1 && modelInlineText(blocks[0].inlines || []) === ""));
    }
    // A space dropped at the edge of a block inside a container lands nowhere
    // the file cannot hold it: the screen and the file agree.
    for (const [label, into, at, want] of [
      ["at a quote's paragraph's start", "> q r\n", 0, "xq r"],
      ["at an item's start", "- q r\n", 0, "xq r"],
      ["at a heading's start", "# q r\n", 0, "xq r"],
      ["at a heading's end", "# q r\n", 3, "q rx"],
    ]) {
      const { out, same } = dragged("a x b\n", at ? 2 : 1, at ? 4 : 3, at, "", into);
      check(`a word and its space dropped ${label} reads back as shown (${JSON.stringify(out)})`, same && out.endsWith(want));
    }
    // What is left behind: a line dragged off a paragraph's end leaves the
    // break before it, which markdown cannot end a paragraph with, and it is
    // not written — in the backslash spelling it read back as a literal `\`.
    for (const [label, src] of [
      ["a backslash break", "p\\\n[b]: v\n"],
      ["a two-space break", "p  \n[b]: v\n"],
      ["a softbreak", "p\n[b]: v\n"],
    ]) {
      const doc = parse(src + "\nq r\n");
      const env = modelReferenceEnv(doc, md);
      const block = doc.blocks[0];
      const moved = modelInlineSourceRange(block, 2, 8, md, env);
      modelInlineSplice(block, 2, 8, "");
      modelInsertBlocks(doc, doc.blocks.find((b) => b !== block && b.inlines), 1, modelDropBlocks(moved, md, env));
      const out = modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc));
      check(`a line dragged off after ${label} leaves the paragraph written as itself (${JSON.stringify(out)})`,
        out === "p\n\nq[b]: v r\n");
    }
    for (const [label, src, want] of [
      ["inside an emphasis, a backslash break", "*p\\\nx*\n", "*p*"],
      ["inside a bold, a softbreak", "**p\nx**\n", "**p**"],
      ["inside a link, a softbreak", "[p\nx](u)\n", "[p](u)"],
    ]) {
      const doc = parse(src);
      const block = doc.blocks[0];
      modelInlineSplice(block, 2, 3, "");
      const out = modelEmitLeaf(block, md, doc);
      const again = parse(out + "\n").blocks[0];
      check(`a line deleted after a break ${label} leaves it unwritten (${JSON.stringify(out)})`,
        out === want && modelInlineText(again.inlines) === "p");
    }

    // What the whole-block pass costs, counted in parses rather than timed: typed prose
    // that needs a few backslashes among hundreds of harmless candidates
    // costs a few dozen parses, not one per candidate per fix.
    const counting = Object.create(md);
    let parses = 0;
    // Only the pass's own parses: the leaf pass and the rest parse without a
    // `references` environment, and the whole-block pass always with one.
    counting.parseInline = (src, env) => {
      if (env && "references" in env && !("block" in env)) parses++;
      return md.parseInline(src, env);
    };
    const cost = (src, edits) => {
      const doc = parse(src);
      const block = doc.blocks[0];
      for (const [at, text] of edits) modelInlineSplice(block, at, at, text);
      parses = 0;
      const out = modelEmitLeaf(block, counting, doc);
      return { parses, same: JSON.stringify(leaves(parse(out + "\n").blocks[0].inlines)) === JSON.stringify(leaves(block.inlines)) };
    };
    const prose = "AT&T said hi! snake_case and a*b & c! ".repeat(100);
    const twoFixes = cost("a *em* `c` z\n", [[4, "\\"], [11, " " + prose + "q\\"]]);
    check(`a long typed paragraph needing a few backslashes costs dozens of parses (${twoFixes.parses})`,
      twoFixes.same && twoFixes.parses < 100);
    const words = Array.from({ length: 40 }, (_, n) => `**w${n}** x`).join(" ") + "\n";
    const edits = Array.from({ length: 40 }, (_, n) => [n * 6, "**"]).reverse();
    const forty = cost(words, edits);
    check(`forty bold words each with ** typed into them cost hundreds of parses, not thousands (${forty.parses})`,
      forty.same && forty.parses < 400);
    const right = cost("a b\n", [[3, " " + prose.trimEnd()]]);
    check(`typed prose that already reads right costs two parses in the pass (${right.parses})`,
      right.same && right.parses <= 3);

    // Typed text that already reads right takes no backslash it does not need.
    for (const [label, src, edits, want] of [
      ["an intraword underscore", "a b\n", [[3, "c_d"]], "a bc_d"],
      ["a lone star between spaces", "a b\n", [[2, "* "]], "a * b"],
      ["an ampersand that names no entity", "a b\n", [[3, " & c"]], "a b & c"],
      ["an exclamation with no bracket after it", "a b\n", [[3, "!"]], "a b!"],
    ]) {
      const { out, same } = rereads(src, edits);
      check(`${label} is written bare (${JSON.stringify(out)})`, same && out === want);
    }
  }

  // A mark keeps its delimiters readable when text is typed at its edge
  // (tasks/typed-flanking-marks.md). The oracle reparses what was written and
  // compares it with the tree character by character: the same text, and
  // every character that is not whitespace under the same marks. Whitespace
  // at a mark's edge is written outside it on purpose, so where it lands is
  // not compared, and a run of it counts as one space, since a line's
  // leading spaces are not read back either (D3).
  {
    const marked = (nodes) => {
      const chars = [];
      (function walk(list, path) {
        for (const n of list || []) {
          if (n.children) { walk(n.children, n.kind === "link" ? path : path.concat(n.kind)); continue; }
          const text = n.kind === "softbreak" || n.kind === "hardbreak" ? "\n" : modelInlineText([n]);
          for (const c of text) {
            if (!/\s/u.test(c)) chars.push([c, path.slice().sort().join("+")]);
            else if (chars.length && chars.at(-1)[0] !== " ") chars.push([" ", ""]);
          }
        }
      })(nodes, []);
      if (chars.length && chars.at(-1)[0] === " ") chars.pop();
      return JSON.stringify(chars);
    };
    const typed = (src, edits, block = (doc) => doc.blocks[0]) => {
      const doc = parse(src);
      const leaf = block(doc);
      for (const [at, text] of edits) modelInlineSplice(leaf, at, at, text);
      return { doc, leaf };
    };
    const oneBlock = (src, edits) => {
      const { doc, leaf } = typed(src, edits);
      const out = modelEmitLeaf(leaf, md, doc);
      return { out, same: marked(parse(out + "\n").blocks[0].inlines) === marked(leaf.inlines) };
    };
    for (const [label, src, edits, want] of [
      ["a space typed at the end of an italic word", "a *e* b\n", [[3, " "]], "a *e*  b"],
      ["a space typed at the end of a bold word", "a **b** c\n", [[3, " "]], "a **b**  c"],
      ["a space typed at the end of a strikethrough", "a ~~s~~ b\n", [[3, " "]], "a ~~s~~  b"],
      ["a space typed at the end of an underscore emphasis", "a _e_ b\n", [[3, " "]], "a _e_  b"],
      ["a space typed at the end of a mark against a word", "w*e*w\n", [[2, " "]], "w*e* w"],
      ["a space typed at the end of a mark, then a word", "a **b** c\n", [[3, " x"]], "a **b x** c"],
      ["a space typed at the end of bold italics", "a ***e*** b\n", [[3, " "]], "a ***e***  b"],
      ["a space typed at the end of italics nested at a bold's end", "a **b *e*** c\n", [[5, " "]], "a **b *e***  c"],
      ["two spaces typed at the end of an italic word", "a *e* b\n", [[3, "  "]], "a *e*   b"],
      ["a letter typed straight before an underscore emphasis", "a _e_ b\n", [[2, "x"]], "a x*e* b"],
      ["a letter typed straight before an underscore bold", "a __s__ b\n", [[2, "x"]], "a x**s** b"],
    ]) {
      const { out, same } = oneBlock(src, edits);
      check(`${label} reads back with its mark (${JSON.stringify(out)})`, same && (want === null || out === want));
    }
    // Edits no keystroke makes at a mark's edge, made on the tree directly:
    // the splice puts a letter typed at a mark's end inside it, and a space
    // typed at its start outside it.
    const rewritten = (src, path, content) => {
      const doc = parse(src);
      const block = doc.blocks[0];
      const leaf = path.reduce((node, i) => (node.children || node.inlines)[i], block);
      leaf.content = content;
      leaf.raw = null;
      modelTouch(block);
      const out = modelEmitLeaf(block, md, doc);
      return { out, same: marked(parse(out + "\n").blocks[0].inlines) === marked(block.inlines) };
    };
    for (const [label, src, path, content, want] of [
      ["a letter written straight after an underscore emphasis respells it", "a _e_ b\n", [2], "x b", "a *e*x b"],
      ["a space at the start of a mark's contents is written before it", "a **bc** d\n", [1, 0], " bc", "a  **bc** d"],
      ["a mark holding only a space writes the space bare", "a *e* b\n", [1, 0], " ", "a   b"],
    ]) {
      const { out, same } = rewritten(src, path, content);
      check(`${label} (${JSON.stringify(out)})`, same && out === want);
    }
    // Two marks of one kind whose delimiters come to touch are written as one,
    // or the runs join and close neither (found by the review).
    const spliced = (src, edits) => {
      const doc = parse(src);
      const block = doc.blocks[0];
      for (const [from, to, text] of edits) modelInlineSplice(block, from, to, text);
      const out = modelEmitLeaf(block, md, doc);
      return { out, same: marked(parse(out + "\n").blocks[0].inlines) === marked(block.inlines) };
    };
    for (const [label, src, edits, want] of [
      ["a letter typed before an underscore bold beside a star bold", "a __s__**t** b\n", [[2, 2, "a"]], "a a**st** b"],
      ["a letter typed before an underscore italic beside a star italic", "x _e_*c* y\n", [[2, 2, "a"]], "x a*ec* y"],
      ["both spaces deleted around two italics", "*a* _b_ c\n", [[3, 4, ""], [1, 2, ""]], "*ab*c"],
      ["the space deleted between two star italics", "*a* *b* c\n", [[1, 2, ""]], "*ab* c"],
      ["the spaces deleted between three star italics", "*a* *b* *c* d\n", [[3, 4, ""], [1, 2, ""]], "*abc* d"],
      ["the spaces deleted between an underscore italic and a bold", "x _e_ **c**\n", [[3, 4, ""], [1, 2, ""]], "x*e***c**"],
      ["the space deleted between two strikethroughs", "~~a~~ ~~b~~ c\n", [[1, 2, ""]], "~~ab~~ c"],
      // Joining two marks can bring the marks inside them together, which are
      // joined in turn (found by the second reading).
      ["the space deleted between two bold italics", "***a*** ***b*** c\n", [[1, 2, ""]], "***ab*** c"],
      ["the space deleted between two struck italics", "~~*a*~~ ~~*b*~~ c\n", [[1, 2, ""]], "~~*ab*~~ c"],
      ["the space deleted between italics ending one bold and starting another", "**x *a*** ***b* y** c\n", [[3, 4, ""]], "**x *ab* y** c"],
      ["the space deleted between bolds ending one italic and starting another", "*a **b*** ***c** d* e\n", [[3, 4, ""]], "*a **bc** d* e"],
      ["the space deleted between a bold italic and a bold", "***a*** **b** c\n", [[1, 2, ""]], "***a*****b** c"],
      ["the space deleted between a bold and a bold italic", "**a** ***b*** c\n", [[1, 2, ""]], "**a*****b*** c"],
    ]) {
      const { out, same } = spliced(src, edits);
      check(`${label} reads back with both marks (${JSON.stringify(out)})`, same && out === want);
    }
    {
      const { out, same } = rewritten("*a*_b_ c\n", [2], "x c");
      check(`a letter written after an underscore italic beside a star italic joins them (${JSON.stringify(out)})`,
        same && out === "*ab*x c");
    }
    {
      // A break at a mark's edge goes outside it too.
      const doc = parse("a *e\nf* b\n");
      const block = doc.blocks[0];
      modelInlineSplice(block, 4, 5, "");
      const out = modelEmitLeaf(block, md, doc);
      check(`a mark whose last letter is deleted after a line break reads back (${JSON.stringify(out)})`,
        marked(parse(out + "\n").blocks[0].inlines) === marked(block.inlines));
    }
    {
      // A table cell is written by the same emitter.
      const doc = parse("| h |\n| - |\n| a *e* b |\n");
      const cell = modelTableRows(doc.blocks[0])[1].children[0];
      modelInlineSplice(cell, 3, 3, " ");
      const out = modelDocumentMarkdown(doc, md);
      check(`a space typed at the end of a mark in a table cell reads back (${JSON.stringify(out)})`,
        out.includes("*e*  b") && !out.includes("*e *"));
    }
    // Nothing that already reads right is respelt.
    for (const [label, src, edits, want] of [
      ["a letter typed inside an italic word", "a *e* b\n", [[3, "x"]], "a *ex* b"],
      ["a letter typed inside an underscore emphasis", "a _e_ b\n", [[3, "x"]], null],
      ["a word typed after an underscore emphasis and a space", "a _e_ b\n", [[4, "x"]], "a _e_ xb"],
    ]) {
      const { out, same } = oneBlock(src, edits);
      check(`${label} is written as it was (${JSON.stringify(out)})`, same && (want === null || out === want));
    }
  }

  // A file holding an HTML entity or a numeric character reference opens
  // (tasks/entities-open.md). Every one threw as it opened before, since the
  // parser hands back the decoded character and the escape scan could not
  // match it to the source; a space spelt as an entity is the common case.
  {
    const opens = (src) => {
      try {
        const doc = parse(src);
        return modelSerialise(doc) === src &&
          doc.blocks.every((b) => !b.inlines || modelInlineSource(b.inlines, md) === b.inline.content);
      } catch {
        return false;
      }
    };
    for (const [label, src] of [
      ["a no-break space mid-line", "a &nbsp; b\n"],
      ["a space as a decimal reference mid-line", "a e&#32; b\n"],
      ["a no-break space as a decimal reference mid-line", "a e&#160; b\n"],
      ["a no-break space as a hex reference mid-line", "a e&#xA0; b\n"],
      ["a no-break space at an italic's end", "a *e&#160;* b\n"],
      ["a no-break space at a bold's end", "a **e&nbsp;** b\n"],
      ["a space reference at an italic's end", "a *e&#32;* b\n"],
      ["a no-break space at an italic's start", "a *&nbsp;e* b\n"],
      ["a no-break space before a soft break", "a&nbsp;\nb\n"],
      ["a space reference before a soft break", "a&#32;\nb\n"],
      ["a no-break space before a two-space hard break", "a&#160;  \nb\n"],
      ["a space reference before a backslash hard break", "a&#32;\\\nb\n"],
      ["a no-break space after a soft break", "a\n&nbsp;b\n"],
      ["a no-break space at a block's end", "a&nbsp;\n"],
      ["a space reference at a block's end, no newline", "a&#32;"],
      ["a no-break space at a block's start", "&nbsp;a\n"],
      ["a no-break space alone in a paragraph", "&nbsp;\n"],
      ["no-break spaces in a heading, a quote and a list item", "# a&nbsp;\n\n> b&#32;\n\n- c&#160;\n"],
      ["entities that are not whitespace", "a &amp; &copy; &#x41; &ngE; b\n"],
      ["a run the parser leaves literal", "a &foo; b\n"],
      ["a reference to a code point the parser refuses", "a &#0; b\n"],
      ["an entity in a link's text", "[a&nbsp;b](u)\n"],
      ["an entity in an image's alt text", "![a&nbsp;b](i.png)\n"],
      ["an entity beside a backslash escape", "a \\*&nbsp;\\* b\n"],
    ]) check(`${label} opens and round-trips byte-identical`, opens(src));

    // An edit clears a leaf's recorded bytes, and an entity whose character
    // the edit left alone is written as it was rather than as the bare
    // character.
    const edited = (src, edits) => {
      let doc;
      try {
        doc = parse(src);
      } catch (e) {
        return { out: e.message, same: false };
      }
      const block = doc.blocks[0];
      for (const [from, to, text] of edits) modelInlineSplice(block, from, to, text);
      const out = modelEmitLeaf(block, md, doc);
      const back = parse(out + "\n").blocks[0];
      return { out, same: modelInlineText(back.inlines) === modelInlineText(block.inlines) };
    };
    for (const [label, src, edits, want] of [
      ["a letter typed at the start of a leaf holding a no-break space", "a &nbsp; b\n", [[0, 0, "x"]], "xa &nbsp; b"],
      ["a letter typed at the end of a leaf holding a space reference", "a e&#32; b\n", [[6, 6, "c"]], "a e&#32; bc"],
      ["a letter typed straight after a no-break space", "a&nbsp;b\n", [[2, 2, "x"]], "a&nbsp;xb"],
      ["a letter typed straight before a no-break space", "a&nbsp;b\n", [[1, 1, "x"]], "ax&nbsp;b"],
      ["a letter typed between two entities", "a&nbsp;&#160;b\n", [[2, 2, "x"]], "a&nbsp;x&#160;b"],
      ["a letter typed in a leaf holding entities that are not whitespace", "a &amp; &copy; b\n", [[0, 0, "x"]], "xa &amp; &copy; b"],
      ["a letter typed inside a bold ending in a no-break space", "a **e&nbsp;** b\n", [[3, 3, "x"]], "a **ex&nbsp;** b"],
      ["a letter typed inside an italic ending in a space reference", "a *e&#32;* b\n", [[3, 3, "x"]], "a *ex&#32;* b"],
      ["a letter typed beside a bold ending in a no-break space", "a **e&nbsp;** b\n", [[0, 0, "x"]], "xa **e&nbsp;** b"],
      ["an ampersand typed after a no-break space, before a name", "a&nbsp;copy; b\n", [[2, 2, "&"]], "a&nbsp;\\&copy; b"],
      ["a no-break space deleted", "a&nbsp;b\n", [[1, 2, ""]], "ab"],
      ["a no-break space replaced", "a&nbsp;b\n", [[1, 2, "c"]], "acb"],
      // Edits on both sides of one entity, one after the other: each is
      // compared with the text the one before it left (found by the review).
      ["letters typed before and then after a no-break space", "A&nbsp;B and C\n", [[0, 0, "x"], [10, 10, "y"]], "xA&nbsp;B and Cy"],
      ["letters typed after and then before a no-break space", "A&nbsp;B and C\n", [[9, 9, "y"], [0, 0, "x"]], "xA&nbsp;B and Cy"],
      ["letters typed either side of a space reference", "a e&#32; b\n", [[0, 0, "x"], [7, 7, "y"]], "xa e&#32; by"],
      ["letters typed either side of a no-break space reference", "a&#160;b\n", [[0, 0, "x"], [4, 4, "y"]], "xa&#160;by"],
      ["letters typed either side of two entities that are not whitespace", "a &amp; &copy; b\n", [[0, 0, "x"], [8, 8, "y"]], "xa &amp; &copy; by"],
      ["letters typed either side of a no-break space inside a bold", "a **ce&nbsp;d** b\n", [[3, 3, "x"], [6, 6, "y"]], "a **cxe&nbsp;yd** b"],
      ["a letter typed before a no-break space, which is then deleted", "a&nbsp;b c\n", [[0, 0, "x"], [2, 3, ""], [4, 4, "y"]], "xab yc"],
      // Two touching entities for one character: which one an edit deleted
      // is its range's question, not the text's (found by the second reading).
      ["the first of two touching no-break spaces deleted", "a&nbsp;&#160;b\n", [[1, 2, ""]], "a&#160;b"],
      ["the second of two touching no-break spaces deleted", "a&nbsp;&#160;b\n", [[2, 3, ""]], "a&nbsp;b"],
      ["a letter typed between two touching no-break spaces", "a&nbsp;&#160;b\n", [[2, 2, "x"]], "a&nbsp;x&#160;b"],
      ["a letter typed before two touching no-break spaces", "a&nbsp;&#160;b\n", [[1, 1, "x"]], "ax&nbsp;&#160;b"],
      ["a letter typed after two touching no-break spaces", "a&nbsp;&#160;b\n", [[3, 3, "x"]], "a&nbsp;&#160;xb"],
      ["the first of two touching entities for different characters deleted", "a&amp;&copy;b\n", [[1, 2, ""]], "a&copy;b"],
      ["the second of two touching entities for different characters deleted", "a&amp;&copy;b\n", [[2, 3, ""]], "a&amp;b"],
      ["a backslash escape in a leaf edited either side of an entity","\\. a&nbsp;b\n", [[0, 0, "x"], [6, 6, "y"]], "x. a&nbsp;by"],
    ]) {
      const { out, same } = edited(src, edits);
      check(`${label} keeps the entities it left (${JSON.stringify(out)})`, same && out === want);
    }
    {
      // The mark keeps its no-break space inside its delimiters when a
      // neighbour is edited, and reads back with it.
      const { out } = edited("a **e&nbsp;** b\n", [[5, 5, "x"]]);
      let strong = null;
      try {
        strong = parse(out + "\n").blocks[0].inlines.find((n) => n.kind === "strong");
      } catch { /* the check below fails */ }
      check(`a bold ending in a no-break space keeps it inside when its neighbour is edited (${JSON.stringify(out)})`,
        out === "a **e&nbsp;** xb" && strong && modelInlineText(strong.children) === "e\u00a0");
    }
    {
      // A paragraph split by Enter keeps the entity on either side of it, and
      // each half goes on keeping it through its own edits.
      let out = "threw";
      try {
        const doc = parse("a&nbsp;b c&#160;d\n");
        modelInsertParagraph(doc, doc.blocks[0], 4, md);
        const [first, second] = modelFlatten(doc).filter((b) => b.kind === "paragraph");
        modelInlineSplice(first, 0, 0, "x");
        modelInlineSplice(second, 3, 3, "y");
        out = modelDocumentMarkdown(doc, md);
      } catch { /* the check below fails */ }
      check(`a paragraph split between two entities keeps both through later edits (${JSON.stringify(out)})`,
        out.includes("xa&nbsp;b") && out.includes("c&#160;dy"));
    }
  }

  // An image's alt text holding `&amp;`, and a reference label holding an
  // escaped bracket, open (tasks/raw-spelling-alt-and-label.md). Both threw as
  // the file opened: the alt was scanned as if decoded, and the label ended at
  // its first `]`.
  {
    const opens = (src) => {
      try {
        const doc = parse(src);
        return modelSerialise(doc) === src &&
          doc.blocks.every((b) => !b.inlines || modelInlineSource(b.inlines, md) === b.inline.content);
      } catch {
        return false;
      }
    };
    for (const [label, src] of [
      ["an ampersand entity in an image's alt text", "![a &amp; b](u)\n"],
      ["an ampersand entity after emphasis in an image's alt text", "![*e* &amp;](u) x\n"],
      ["an escaped bracket in a full reference link's label", "[z][a\\]b] x\n\n[a\\]b]: /u\n"],
      ["an escaped bracket in a full reference image's label", "![i][a\\]b] x\n\n[a\\]b]: /u\n"],
    ]) check(`${label} opens and round-trips byte-identical`, opens(src));

    // An edit beside the image keeps its alt as written; the description
    // changed through the image command is written as asked.
    let typed = "threw";
    let described = "threw";
    let readBack = null;
    try {
      const doc = parse("![a &amp; b](u)\n");
      modelInlineSplice(doc.blocks[0], 1, 1, "x");
      typed = modelDocumentMarkdown(doc, md);
      const other = parse("![a &amp; b](u)\n");
      modelSetImage(other.blocks[0], 0, 1, { src: "u", alt: "a & c", title: "" }, md, modelReferenceEnv(other, md));
      described = modelDocumentMarkdown(other, md);
      readBack = modelImageFields(parse(described).blocks[0].inlines[0]);
    } catch { /* the checks below fail */ }
    check(`a letter typed after an image whose alt holds &amp; leaves the alt as written (${JSON.stringify(typed)})`,
      typed === "![a &amp; b](u)x\n");
    check(`an image whose alt holds &amp; takes a new description and reads it back (${JSON.stringify(described)})`,
      readBack && readBack.alt === "a & c" && readBack.src === "u");

    // An edit inside the link's text writes the same reference link back.
    let out = "threw";
    let link = null;
    try {
      const doc = parse("[z][a\\]b] x\n\n[a\\]b]: /u\n");
      modelInlineSplice(doc.blocks[0], 1, 1, "y");
      out = modelDocumentMarkdown(doc, md);
      const back = parse(out);
      link = back.blocks[0].inlines.find((n) => n.kind === "link");
    } catch { /* the check below fails */ }
    check(`a letter typed into a link with an escaped bracket in its label writes it back (${JSON.stringify(out)})`,
      out === "[zy][a\\]b] x\n\n[a\\]b]: /u\n" && link && link.token.attrGet("href") === "/u" &&
        modelInlineText(link.children) === "zy");
  }

  // A digit typed straight after an inline equation keeps the equation
  // (tasks/digit-after-equation.md). A closing `$` before a digit is the
  // parser's price rule, so the digit is written as its character reference.
  // The oracle: the written bytes reparsed, leaf by leaf against the tree.
  {
    const leaves = (nodes, out = []) => {
      for (const n of nodes || []) {
        if (n.children) {
          out.push("<" + n.kind);
          leaves(n.children, out);
          out.push(">");
        } else if (n.kind === "text") {
          if (typeof out.at(-1) === "string" && out.at(-1).startsWith("T:")) out[out.length - 1] += n.content;
          else out.push("T:" + n.content);
        } else out.push(n.kind + ":" + (n.content ?? ""));
      }
      return out;
    };
    const typed = (src, edits) => {
      const doc = parse(src);
      const block = doc.blocks[0];
      for (const [from, to, text] of edits) modelInlineSplice(block, from, to, text);
      const out = modelEmitLeaf(block, md, doc);
      return { out, same: JSON.stringify(leaves(parse(out + "\n").blocks[0].inlines)) === JSON.stringify(leaves(block.inlines)) };
    };
    for (const [label, src, edits, want] of [
      ["a digit typed straight after an equation", "a $x$ b\n", [[3, 3, "5"]], "a $x$&#53; b"],
      ["a number typed straight after an equation", "a $x$\n", [[3, 3, "500 apples"]], "a $x$&#53;00 apples"],
      ["a digit typed after an equation in italics", "a *$x$* b\n", [[3, 3, "2"]], "a *$x$&#50;* b"],
      ["a digit typed after an equation, then an equation-like pair", "a $x$ b\n", [[3, 3, "5$y$"]], "a $x$&#53;\\$y$ b"],
      ["the space deleted between an equation and a number", "a $x$ 7 b\n", [[3, 4, ""]], "a $x$&#55; b"],
      ["a digit typed after one equation of two", "$x$ and $y$ end\n", [[1, 1, "9"]], "$x$&#57; and $y$ end"],
      // The reference ends in `;`, so a mark closing straight after it with a
      // letter straight after the mark writes that letter as a reference too
      // (found by the review).
      ["a digit ending an italic, with a word glued after it", "a *$x$ 1* b c\n", [[3, 5, "2"], [4, 5, ""]], "a *$x$&#50;*&#98; c"],
      ["a digit ending a bold, with a word glued after it", "a **$x$ 1** b c\n", [[3, 5, "2"], [4, 5, ""]], "a **$x$&#50;**&#98; c"],
      ["a digit ending an underscore italic, with a word glued after it", "a _$x$ 1_ b c\n", [[3, 5, "2"], [4, 5, ""]], "a *$x$&#50;*&#98; c"],
      ["a number ending an italic, with a word glued after it", "a *$x$ 1* b c\n", [[3, 5, "27"], [5, 6, ""]], "a *$x$&#50;7*b c"],
      ["a digit ending an italic, with a space after it", "a *$x$ 1* b\n", [[3, 5, "2"]], "a *$x$&#50;* b"],
      ["a digit ending an italic, with a combining mark glued after it", "a *$x$ 1* \u0301b c\n", [[3, 5, "2"], [4, 5, ""]], "a *$x$&#50;*&#769;b c"],
      ["a digit ending an italic, with a soft hyphen glued after it", "a *$x$ 1* \u00adb c\n", [[3, 5, "2"], [4, 5, ""]], "a *$x$&#50;*&#173;b c"],
      ["a digit ending an italic, with a CJK character glued after it", "a *$x$ 1* \u5b57 c\n", [[3, 5, "2"], [4, 5, ""]], "a *$x$&#50;*&#23383; c"],
      ["a digit ending an italic, with an emoji glued after it", "a *$x$ 1* \u{1F600} c\n", [[3, 5, "2"], [4, 5, ""]], "a *$x$&#50;*\u{1F600} c"],
    ]) {
      const { out, same } = typed(src, edits);
      check(`${label} reads back with the equation (${JSON.stringify(out)})`, same && out === want);
    }
    for (const [label, src, edits, want] of [
      ["a digit typed after a display equation", "$$x$$ b\n", [[1, 1, "5"]], "$$x$$5 b"],
      ["a letter typed after an equation", "a $x$ b\n", [[3, 3, "q"]], "a $x$q b"],
      ["a digit typed after an equation and a space", "a $x$ b\n", [[4, 4, "5"]], "a $x$ 5b"],
      ["a digit ending an italic with no equation, a word glued after it", "a *y1* b c\n", [[3, 4, "2"], [4, 5, ""]], "a *y2*b c"],
    ]) {
      const { out, same } = typed(src, edits);
      check(`${label} is written as typed (${JSON.stringify(out)})`, same && out === want);
    }
  }

  // Text typed over a selection inside one code span stays code
  // (tasks/code-span-typed-over.md), the way text typed over a bold word
  // stays bold. Each result is also read back from what is written.
  {
    const typedOver = (src, from, to, text) => {
      const doc = parse(src);
      const block = doc.blocks[0];
      modelInlineSplice(block, from, to, text);
      const out = modelEmitLeaf(block, md, doc);
      const again = modelEmitLeaf(parse(out + "\n").blocks[0], md, parse(out + "\n"));
      return { out, same: again === out };
    };
    for (const [label, src, from, to, text, want] of [
      ["a whole code word typed over", "run `npm` now\n", 4, 7, "pnpm", "run `pnpm` now"],
      ["the start of a code word typed over", "run `npm` now\n", 4, 6, "x", "run `xm` now"],
      ["the end of a code word typed over", "run `npm` now\n", 5, 7, "x", "run `nx` now"],
      ["the middle of a code word typed over", "run `npm` now\n", 5, 6, "x", "run `nxm` now"],
      ["a code word opening the paragraph typed over", "`npm` now\n", 0, 3, "yarn", "`yarn` now"],
      ["a code word ending the paragraph typed over", "run `npm`\n", 4, 7, "yarn", "run `yarn`"],
      ["a code word inside bold typed over", "run **`npm`** now\n", 4, 7, "yarn", "run **`yarn`** now"],
      ["a code word and the spaces around it typed over", "run `npm` now\n", 3, 8, "pnpm", "run`pnpm`now"],
      ["a code word typed over with a backtick", "run `npm` now\n", 4, 7, "a`b", "run ``a`b`` now"],
      ["a code word with the space after it typed over", "run `npm` now\n", 4, 8, "pnpm", "run `pnpm`now"],
      ["a code word typed over with spaces around a letter", "run `npm` now\n", 4, 7, " p ", "run `  p  ` now"],
    ]) {
      const { out, same } = typedOver(src, from, to, text);
      check(`${label} stays code (${JSON.stringify(out)})`, same && out === want);
    }
    for (const [label, src, from, to, text, want] of [
      ["a selection from a code word into the text after it", "run `npm` now\n", 4, 9, "y", "run yow"],
      ["a selection across two code words", "run `npm` and `git`\n", 4, 15, "x", "run x"],
      ["a selection from the text before into a code word", "run `npm` now\n", 2, 6, "x", "rux`m` now"],
      // The space outside a mark around the span is not the span's (found by
      // the review): code typed into it would leave the mark's closer against
      // a word. The input layer gives the plain text its bold back.
      ["a bold code word with the space after the bold", "run **`npm`** now\n", 4, 8, "yarn", "run yarnnow"],
      ["an italic code word with the space after the italic", "run *`npm`* now\n", 4, 8, "yarn", "run yarnnow"],
      ["a struck code word with the space after the strikethrough", "run ~~`npm`~~ now\n", 4, 8, "yarn", "run yarnnow"],
      ["a bold code word with the space before the bold", "run **`npm`** now\n", 3, 7, "yarn", "runyarn now"],
      ["a code word typed over with a space", "run `npm` now\n", 4, 7, " ", "run   now"],
    ]) {
      const { out, same } = typedOver(src, from, to, text);
      check(`${label} typed over is plain, as before (${JSON.stringify(out)})`, same && out === want);
    }
  }

  // Text inside an autolink is read and written literally
  // (tasks/autolink-literal-text.md). Inside `<…>` a backslash escapes
  // nothing and the parser's text is the address with its percent-escapes
  // decoded, so neither the escape scan nor `modelEscapeText` applies there.
  {
    const leaves = (nodes, out = []) => {
      for (const n of nodes || []) {
        if (n.children) {
          out.push("<" + n.kind + (n.markup === "autolink" ? " autolink" : ""));
          leaves(n.children, out);
          out.push(">");
        } else if (n.kind === "text" && typeof out.at(-1) === "string" && out.at(-1).startsWith("text:")) {
          out[out.length - 1] += n.content;
        } else out.push(n.kind + ":" + (n.content ?? ""));
      }
      return out;
    };
    const readsAs = (out, block) =>
      JSON.stringify(leaves(parse(out + "\n").blocks[0].inlines)) === JSON.stringify(leaves(block.inlines));

    // Opening: the file comes back byte for byte, and an edit beside the
    // autolink writes its bytes as they were.
    for (const [label, src] of [
      ["two backslashes", "pre <http://a.com\\\\> post\n"],
      ["a percent-escape", "x <http://a.com/%20y> z\n"],
    ]) {
      let opened = false, same = false, out = "";
      try {
        const doc = parse(src);
        opened = modelSerialise(doc) === src;
        const block = doc.blocks[0];
        const at = modelInlineText(block.inlines).length;
        modelInlineSplice(block, at, at, "!");
        out = modelEmitLeaf(block, md, doc);
        same = out === src.slice(0, -1) + "!" && readsAs(out, block);
      } catch { /* the parse threw: the file does not open */ }
      check(`an autolink holding ${label} opens, and an edit beside it keeps its bytes (${JSON.stringify(out)})`,
        opened && same);
    }

    // Typing into the address: written as typed, and read back as typed. A
    // space, `<` and `>` would end the autolink, so they are percent-encoded,
    // which the parser decodes back to the same character.
    for (const [label, typed, want] of [
      ["a backslash before punctuation", "\\.", "pre <http://a.com/\\.x> post"],
      ["an entity-shaped run", "&amp;", "pre <http://a.com/&amp;x> post"],
      ["a star and an underscore", "*_", "pre <http://a.com/*_x> post"],
      ["a backslash before a star", "\\*", "pre <http://a.com/\\*x> post"],
      ["a space", " ", "pre <http://a.com/%20x> post"],
      ["angle brackets", "<>", "pre <http://a.com/%3C%3Ex> post"],
    ]) {
      const doc = parse("pre <http://a.com/x> post\n");
      const block = doc.blocks[0];
      modelInlineSplice(block, 17, 17, typed);
      const out = modelEmitLeaf(block, md, doc);
      check(`${label} typed into an autolink is written as typed (${JSON.stringify(out)})`,
        out === want && readsAs(out, block));
    }

    // The parser hands back an autolink's text decoded, so an edit keeps the
    // bytes of what it did not touch: escapes, their case and a punycode host.
    for (const [src, at, typed, want] of [
      ["<http://a.com/%C3%A9/x>\n", 16, "y", "<http://a.com/%C3%A9/xy>"],
      ["<http://a.com/%41x>\n", 15, "y", "<http://a.com/%41xy>"],
      ["<HTTP://A.COM/%7ex>\n", 15, "y", "<HTTP://A.COM/%7exy>"],
      ["<http://xn--e1afmkfd.xn--p1ai/x>\n", 19, "y", "<http://xn--e1afmkfd.xn--p1ai/xy>"],
      ["<http://a.com/%C3%A9/x>\n", 16, " <", "<http://a.com/%C3%A9/x%20%3C>"],
      ["<a%41b@c.de>\n", 3, "q", "<a%41bq@c.de>"],
      ["<https://a.com/%41%C3%A9%F0%9F%98%80%e2%82%ac%F0%9F%98%80?q=%7e%2F%20>\n", 21, "<",
        "<https://a.com/%41%C3%A9%F0%9F%98%80%e2%82%ac%F0%9F%98%80%3C?q=%7e%2F%20>"],
      ["<http://xn--e1afmkfd.xn--p1ai/abc%7e>\n", 19, "z", "<http://xn--e1afmkfd.xn--p1ai/abzc%7e>"],
      ["<http://xn--e1afmkfd.xn--p1ai/?q=%C3%A9>\n", 18, ".", "<http://xn--e1afmkfd.xn--p1ai/?.q=%C3%A9>"],
      ["<a.%2F%F0%9F%98%80%C3%A9%e2%82%acxn%25%C3@xn--fiqs8s.xn--80akhbyknj4f.xn--wgv71a119e.xn--bcher-kva>\n", 54, ".",
        "<a.%2F%F0%9F%98%80%C3%A9%e2%82%acxn%25%C3@xn--fiqs8s.xn--80akhbyknj4f.xn--wgv71a.119e.xn--bcher-kva>"],
    ]) {
      const doc = parse(src);
      const block = doc.blocks[0];
      modelInlineSplice(block, at, at, typed);
      const out = modelEmitLeaf(block, md, doc);
      check(`${JSON.stringify(typed)} typed into ${src.trim()} keeps the escapes it did not touch (${JSON.stringify(out)})`,
        out === want && readsAs(out, block));
    }

    // What keeping them costs, counted in decodes: a character typed into a
    // long address is a few dozen, not one per byte of it.
    {
      const counting = Object.create(md);
      let decodes = 0;
      counting.normalizeLinkText = (url) => { decodes++; return md.normalizeLinkText(url); };
      const src = "a <data:image/png;base64," + "QUJD%41".repeat(3000) + "> b\n";
      const doc = parse(src);
      const block = doc.blocks[0];
      modelInlineSplice(block, 30, 30, "Z");
      const out = modelEmitLeaf(block, counting, doc);
      check(`a character typed into a ${src.length - 8}-byte autolink costs dozens of decodes (${decodes})`,
        decodes < 100 && out === src.slice(0, 33) + "Z" + src.slice(33, -1));
    }

    // A Link… that changes nothing is refused, and the autolink keeps its bytes.
    for (const src of ["a <http://a.com/%41%C3%A9%20x> b\n", "a <http://xn--e1afmkfd.xn--p1ai/> b\n", "a <HTTP://A.COM/%7e> b\n"]) {
      const doc = parse(src);
      const block = doc.blocks[0];
      const link = block.inlines.find((n) => n.kind === "link");
      const refused = !modelSetLink(block, 3, 4, link.token.attrGet("href"), md, modelReferenceEnv(doc, md));
      const end = modelInlineText(block.inlines).length;
      modelInlineSplice(block, end, end, "!");
      const out = modelEmitLeaf(block, md, doc);
      check(`Link… with its own address on ${src.trim()} changes nothing it writes (${JSON.stringify(out)})`,
        refused && out === src.slice(0, -1) + "!");
    }

    // Unlinking an autolink, or giving it another address, takes its text
    // out of `<…>`, where its bytes no longer mean what they read as.
    for (const [label, href, want] of [
      ["unlinked", "", "a http://a.com\\\\* b"],
      ["given another address", "http://z.com", "a [http://a.com\\\\*](http://z.com) b"],
    ]) {
      const doc = parse("a <http://a.com\\*> b\n");
      const block = doc.blocks[0];
      const applied = !!modelSetLink(block, 4, 6, href, md, modelReferenceEnv(doc, md));
      const out = modelEmitLeaf(block, md, doc);
      check(`an autolink holding a backslash, ${label}, keeps its text (${JSON.stringify(out)})`,
        applied && out === want && readsAs(out, block));
    }
  }

  // The oracle: every text node's own content, run through `modelEscapeText`
  // and decoded back through the real parser, has to reproduce that content
  // exactly — the same fixpoint property step 3's offset space is checked
  // with, applied to the direction step 3 does not reach. Unlike every other
  // check in this file, almost none of these text nodes are expected to need
  // an escape at all: this is the corpus REWRITE.md's own measurement (1.0%
  // of text tokens) was taken against, so the count of how many did is a
  // number worth reporting rather than a threshold worth enforcing.
  {
    let total = 0;
    let escaped = 0;
    const wrong = [];
    for (const path of ORACLE_FILES) {
      const walk = (list) => {
        for (const block of list) {
          if (block.inlines) {
            const flatten = (nodes, out = []) => {
              for (const n of nodes || []) {
                out.push(n);
                if (n.children) flatten(n.children, out);
              }
              return out;
            };
            for (const node of flatten(block.inlines)) {
              if (node.kind !== "text") continue;
              total += 1;
              const { escaped: out, decoded } = escapes(node.content);
              if (out !== node.content) escaped += 1;
              if (decoded !== node.content) {
                wrong.push(`${path}: ${JSON.stringify(node.content.slice(0, 30))}`);
              }
            }
          }
          if (block.children) walk(block.children);
        }
      };
      walk(parse(repoFile(path)).blocks);
    }
    check(
      `every text node in the oracle escapes to something that decodes back to itself` +
        ` (${total} nodes, ${escaped} needed an escape)` +
        (wrong.length ? ` — ${wrong.length} did not: ${wrong.slice(0, 3).join(", ")}` : ""),
      wrong.length === 0 && total > 5000,
    );
  }

  // --------------------------------------------------------------- links
  //                                                          (slice 2, step 5)

  // `node.tail` covers a link or image untouched from a parse (step 3); this
  // is the other half, for one built fresh or whose destination a command
  // changed — nothing in the oracle exercises it on its own, since every
  // parsed link keeps the tail it arrived with, so each case here clears
  // `tail` by hand to stand in for what a future editing command will leave
  // behind: a token with `attrs` and nothing else.
  //
  // The check reparses the *rebuilt* markdown — through the full document,
  // reference definitions included, not the isolated node — and compares its
  // `attrs` against the original token's, which is the only honest way to
  // confirm a rebuilt tail means the same thing rather than merely looking
  // plausible.
  const flattenInlines = (nodes, out = []) => {
    for (const n of nodes || []) {
      out.push(n);
      if (n.children) flattenInlines(n.children, out);
    }
    return out;
  };
  // `suffix` carries a reference definition into the parse when the case
  // needs one — the source has to include it for `referenceAwareLink` to
  // resolve the link at all, the same reason step 3's own reference-link
  // cases parse the definition and the usage together.
  const rebuildsTo = (kind, src, suffix = "") => {
    const block = firstBlock(src + suffix);
    const node = flattenInlines(block.inlines).find((n) => n.kind === kind);
    const before = JSON.stringify(node.token.attrs);
    node.tail = undefined;
    const rebuilt = modelInlineSource(block.inlines, md);
    const reparsedToken = md
      .parse(rebuilt + suffix, {})
      .filter((t) => t.type === "inline")
      .flatMap((t) => t.children)
      .find((t) => t.type === (kind === "image" ? "image" : "link_open"));
    return { rebuilt, matches: JSON.stringify(reparsedToken?.attrs) === before };
  };

  {
    check(
      `a plain inline destination rebuilds bare (${JSON.stringify(rebuildsTo("link", "[t](url)").rebuilt)})`,
      rebuildsTo("link", "[t](url)").matches,
    );
    check(
      "a title rebuilds alongside the destination",
      rebuildsTo("link", '[t](url "my title")').matches,
    );
    check(
      "a title holding a literal quote and a literal backslash both round-trip",
      rebuildsTo("link", '[t](url "a \\"quoted\\" title")').matches &&
        rebuildsTo("link", '[t](url "back\\\\slash")').matches,
    );
    check(
      `a destination normalised to something with no bare-illegal characters stays bare (${JSON.stringify(rebuildsTo("link", "[t](<url with space>)").rebuilt)})`,
      rebuildsTo("link", "[t](<url with space>)").matches,
    );
    check(
      "a reference link rebuilds in its label's explicit form, definition included in the reparse",
      rebuildsTo("link", "[t][label]", "\n\n[label]: https://example.com").matches,
    );
    check(
      "the same is true starting from the collapsed and shortcut forms",
      rebuildsTo("link", "[label][]", "\n\n[label]: https://example.com").matches &&
        rebuildsTo("link", "[label]", "\n\n[label]: https://example.com").matches,
    );
    check(
      "an image rebuilds the same way, inline and with a title",
      rebuildsTo("image", "![alt](i.png)").matches && rebuildsTo("image", '![alt](i.png "cap")').matches,
    );
    check(
      `a destination containing a literal angle bracket or backslash escapes inside the brackets (${JSON.stringify(rebuildsTo("image", "![a](<x\\\\y\\<z>)").rebuilt)})`,
      rebuildsTo("image", "![a](<x\\\\y\\<z>)").matches,
    );
  }

  // ---- Slice 3, step 3: the leaf emitter composes ------------------------

  // The step that finally reads 1b's step 5 marker, step 1's quote chain and
  // step 2's heading shape, and puts an edited leaf back together out of them.
  //
  // What makes it small is the measurement slice 3 was planned from: a block's
  // `source` is `inline.content` with an affix glued to the front of each of
  // its lines, and slice 2's step 3 already reconstructs that content byte for
  // byte. So these checks are about the **affixes**, in the two directions they
  // can be wrong — a prefix the model invents, and one it writes twice.
  {
    const emitted = (src, want) => {
      const doc = parse(src);
      const leaf = want(leavesOf(doc));
      modelTouch(leaf);
      return modelSerialise(doc, (block) => modelEmitLeaf(block, md, doc));
    };
    // The common case, and the only one where nothing at all is glued on.
    const first = (leaves) => leaves[0];
    const nth = (n) => (leaves) => leaves[n];
    const kind = (k) => (leaves) => leaves.find((b) => b.kind === k);
    const quoted = (leaves) => leaves.find((b) => b.quotePrefixes);
    const roundTrips = (src, want = first) => emitted(src, want) === src;

    check(
      "a bare paragraph emits its own bytes back",
      roundTrips("Some *emphatic* prose.\n"),
    );

    // Step 2's three spellings, now read by something. The closing run and the
    // underline are the only bytes in the model that go behind the content, so
    // an emitter that only knew about prefixes would pass the first of these
    // and drop the tail of the other two.
    check(
      "each of markdown's three heading spellings emits back as written",
      roundTrips("# Title\n") &&
        roundTrips("#### Deep ####\n") &&
        roundTrips("Title\n=====\n") &&
        roundTrips("Title\n-\n"),
    );
    check(
      "an indented ATX heading keeps the indent its `open` recorded",
      roundTrips("   ### Three in\n"),
    );

    // 1b's step 5's two fields: the marker on the first line of the item's
    // content, the continuation indent on every other line — and on every line
    // of a block that is not the one opening the item.
    check(
      "an item's marker goes on the first line and its indent on the rest",
      roundTrips("*   One line\n    and its continuation.\n"),
    );
    check(
      "a second block in the same item gets the indent and never the marker",
      roundTrips("- One paragraph.\n\n  And a second one.\n", nth(1)),
    );

    // The rule the measurement decided: the affixes are **absolute**, so only
    // the nearest item contributes. Stacking them indents a nested bullet by
    // the sum of the indents its own marker already carried — which is what 154
    // of the oracle's 861 inline-bearing leaves look like when you get it
    // wrong, every one of them a bullet inside a bullet.
    check(
      "a nested item's marker is absolute, not stacked on its parent's",
      roundTrips("- Outer\n\n  - Inner item\n    wrapped.\n", (leaves) => leaves[1]),
    );
    // 1b's step 5's own bug, one layer along: the derived indent for `-\t` is
    // ` \t`, the same column and different bytes from the bare tab the file
    // continues under. Recorded rather than derived at parse, so read rather
    // than re-derived here.
    check(
      "a tab-marked item's continuation keeps the tab the file wrote",
      roundTrips("-\tTab-marked item, whose continuation\n\tis a bare tab.\n"),
    );

    // Step 1's chain, per line. The third of these is the one a per-block
    // prefix gets wrong: its second line is a lazy continuation carrying no
    // `>` at all.
    check(
      "a quote emits the chain each of its own lines carried, at any depth",
      roundTrips("> Quoted.\n") &&
        roundTrips("> > Twice quoted.\n") &&
        roundTrips("> Quoted, and then\nlazily continued.\n") &&
        roundTrips("  > Indented two columns in.\n"),
    );
    // The chain outside the marker, which is the order the plan named and the
    // measurement confirmed: `> 1. x` has both stripped to reach its content.
    check(
      "an item behind a `> ` emits the chain and then the marker",
      roundTrips("> 1. A list inside a quote.\n") &&
        roundTrips("> - An item\n>   and its continuation.\n"),
    );

    // The two suppressions, and both are cases where an inner affix was
    // recorded from its own column 0 and so already carries the item's indent.
    // Adding it again writes the same columns in different bytes — the exact
    // failure 1b's step 5 had for a day with a tab, and the only two leaves in
    // the oracle that a naive composition gets wrong.
    check(
      "a quote inside an item is not indented twice",
      roundTrips("- Holding a quote:\n\n  > The datum was moved.\n", quoted),
    );
    check(
      "a heading inside an item is not indented twice either",
      roundTrips("- Holding a heading:\n\n  #### A heading inside a list item\n", kind("heading")),
    );

    // The three refusals. Each is a spelling the model recorded as `null`
    // rather than guessing at, so the emitter has nothing to work from — and a
    // throw is what `modelEmitBlock` already does for a leaf with no serialiser
    // at all, for the same reason: writing something else into the user's file
    // is the outcome worth crashing to avoid.
    const throwsOn = (src, want) => {
      try {
        emitted(src, want);
        return false;
      } catch {
        return true;
      }
    };
    check(
      "a leaf with no inline tree refuses rather than emitting — its content is source and is edited as source",
      throwsOn("```sh\nls\n```\n", first) && throwsOn("---\n", first) && throwsOn("[label]: u\n", first),
    );
    check(
      "a heading whose shape did not line up refuses rather than inventing a spelling",
      // One opening an item that opens an item: the inner item's marker is not
      // the first thing on the line, and a paragraph there keeps the other in
      // a leading affix that goes stale. Until 2026-11-28 the case here was
      // `- # Heading`, which TODO 1.17 gave a shape, and until 2026-12-07 it
      // was also `- > # h`, which TODO 1.18 did: refusing either made a file
      // with one unsaveable at a keystroke.
      throwsOn("- - # h\n", kind("heading")),
    );
    // **A heading that opens a list item is written behind the item's marker**
    // (TODO 1.17), and so is every other heading that recorded no shape until
    // then. Each is thrown away and emitted from its tree, and comes back as
    // its own bytes.
    for (const [label, src] of [
      ["a heading that opens an item", "- # Heading on an item's own first line\n"],
      ["with a closing run, in a numbered item", "1. ## h ##\n"],
      ["an empty one", "- #\n"],
      ["behind a tab-padded marker", "-\t# h\n"],
      ["the setext spelling", "- h\n  ===\n"],
      ["in the second item of a list", "- a\n- # h\n  text\n"],
      ["in an indented list", "  - # h\n"],
      ["opening an item inside a quote", "> - # h\n"],
      ["four columns in, under a nested item", "- a\n  - b\n\n    # h\n"],
      ["further down its item", "- a\n\n  ## h ##\n"],
      ["two lines of setext under an item", "- a\n\n  h1\n  h2\n  ---\n"],
      ["two lines of setext opening one, the second indented further", "- h1\n    h2\n  ---\n"],
      ["setext whose underline is indented past its item", "- h\n   ===\n"],
      ["under a tab-marked item", "-\ta\n\n\t# h\n"],
      // A tab under an item that continues with spaces is not that item's
      // prefix: the heading keeps its own bytes, as it did before.
      ["tab-indented under a space-marked item", "- a\n\n\t# h\n"],
      ["and under a numbered one", "1. a\n\n\t# h\n"],
      ["and in an item inside a quote", "> - a\n>\n> \t# h\n"],
      // The shapes the first draft's looser comparison stopped recording,
      // which the reader found: a setext heading with a line indented.
      ["setext with its second line indented, at the margin", "h1\n  h2\n---\n"],
      ["setext indented whole", "  h1\n  h2\n  ---\n"],
      ["setext with a tab on its second line", "h1\n\th2\n---\n"],
      ["setext behind a quote and a space", ">  h1\n>  h2\n>  ---\n"],
      ["setext in a quote, its second line indented", "> h1\n>   h2\n> ---\n"],
    ]) {
      check(`${label} emits its own bytes (${JSON.stringify(src)})`, roundTrips(src, kind("heading")));
    }
    {
      // The marker is the item's and is read from it when the heading is
      // written, so a list switched to numbers takes the heading with it.
      const doc = parse("- # h\n- b\n");
      modelSwitchList(doc, doc.blocks[0], true, md);
      const got = modelSerialise(doc, (block) => modelEmitLeaf(block, md, doc));
      check(`a heading opening an item follows its list to numbers (${JSON.stringify(got)})`, got === "1. # h\n2. b\n");

      // Two spellings the emitter got wrong at the margin too, which a
      // heading in an item can now reach: content typed into `# #`, and a
      // setext heading emptied by Enter at its start.
      for (const [label, src, want] of [
        ["typing into an empty heading with a closing run", "# #\n", "# Z #\n"],
        ["the same opening an item", "- ## ##\n", "- ## Z ##\n"],
        ["an empty heading with no closing run", "- #\n", "- # Z\n"],
      ]) {
        const d = parse(src);
        modelInlineSplice(modelFlatten(d).find((block) => block.kind === "heading"), 0, 0, "Z");
        const wrote = modelSerialise(d, (block) => modelEmitLeaf(block, md, d));
        check(`${label} (${JSON.stringify(wrote)})`, wrote === want);
      }
      for (const [label, src] of [["at the margin", "hh\n===\n"], ["opening an item", "- hh\n  ---\n- b\n"]]) {
        const d = parse(src);
        modelInsertParagraph(d, modelFlatten(d).find((block) => block.kind === "heading"), 0, md);
        const wrote = modelSerialise(d, (block) => modelEmitLeaf(block, md, d));
        const again = modelFlatten(parse(wrote));
        check(`Enter at the start of a setext heading ${label} writes no underline as text (${JSON.stringify(wrote)})`,
          again.filter((block) => block.kind === "heading").length === 2 &&
          !again.some((block) => block.inlines && /^[=-]+$/.test(modelInlineText(block.inlines))));
      }

      // **Whatever moves the item moves the heading**, which is what reading
      // it positionally buys and what the reader found a marker-only version
      // got wrong: a setext underline or a heading further down the item kept
      // an indent nothing moved. Each is checked against a parse of what it
      // wrote, since the bytes are only right if they are the same document.
      const outline = (document) => JSON.stringify(modelFlatten(document).map((block) => {
        let depth = 0;
        for (let node = block.parent; node; node = node.parent) depth += 1;
        return [depth, block.kind, block.inlines ? modelInlineText(block.inlines) : ""];
      }));
      const lists = (document) => modelFlatten(document).filter((block) => block.kind === "list");
      const items = (document) => modelFlatten(document).filter((block) => block.kind === "item");
      const headingOf = (document) => modelFlatten(document).find((block) => block.kind === "heading");
      for (const [label, src, act] of [
        ["a setext heading opening an item, its list switched to numbers", "- hh\n  ===\n- b\n", (d) => modelSwitchList(d, lists(d)[0], true, md)],
        ["one in the second item", "- a\n- hh\n  ===\n", (d) => modelSwitchList(d, lists(d)[0], true, md)],
        ["its item indented", "- a\n- hh\n  ===\n", (d) => modelIndentItem(d, items(d)[1])],
        ["under a list whose outer list is switched", "- a\n  - hh\n    ===\n", (d) => modelSwitchList(d, lists(d)[0], true, md)],
        ["its item outdented", "- a\n  - hh\n    ===\n", (d) => modelOutdentItem(d, items(d)[1])],
        ["a heading further down an item whose list is switched", "- a\n\n  # hh\n", (d) => modelSwitchList(d, lists(d)[0], true, md)],
        ["a deep heading whose outer list is switched", "- a\n  - b\n\n    # hh\n", (d) => modelSwitchList(d, lists(d)[0], true, md)],
        ["a deep heading whose lists are both unwrapped", "- a\n  - b\n\n    # hh\n", (d) => {
          modelUnwrapItems(d, lists(d)[1], items(d).slice(1), md);
          modelUnwrapItems(d, lists(d)[0], items(d), md);
        }],
        ["two headings in one item, switched", "- # hh\n\n  ## ii\n", (d) => modelSwitchList(d, lists(d)[0], true, md)],
        ["a setext heading opening an item, unwrapped", "- hh\n  ===\n", (d) => modelUnwrapItems(d, lists(d)[0], items(d), md)],
        ["Enter in a heading further down its item", "- a\n\n  # one two\n", (d) => modelInsertParagraph(d, headingOf(d), 3, md)],
        ["Enter at the start of one", "- a\n\n  # one two\n", (d) => modelInsertParagraph(d, headingOf(d), 0, md)],
        ["Enter in a deep one", "- a\n  - b\n\n    # hh\n", (d) => modelInsertParagraph(d, headingOf(d), 1, md)],
        ["Enter in one that opens its item", "- # one two\n", (d) => modelInsertParagraph(d, headingOf(d), 3, md)],
        // The second half opens a new item, where an indent of its own would
        // be the marker's pad and leave the underline short of the content.
        ["Enter in a setext heading indented past its item", "- a\n\n   hh hh\n  ===\n", (d) => modelInsertParagraph(d, headingOf(d), 2, md)],
        ["Enter at its start", "- a\n\n   hh hh\n  ===\n", (d) => modelInsertParagraph(d, headingOf(d), 0, md)],
        ["the same with a dashed underline, three past the item", "- a\n\n     hh hh\n  ---\n", (d) => modelInsertParagraph(d, headingOf(d), 2, md)],
        ["Enter in one whose underline alone is indented", "- a\n\n  hh hh\n   ===\n", (d) => modelInsertParagraph(d, headingOf(d), 2, md)],
        ["Enter in an indented ATX heading under an item", "- a\n\n   # hh hh\n", (d) => modelInsertParagraph(d, headingOf(d), 2, md)],
      ]) {
        const d = parse(src);
        act(d);
        const wrote = modelSerialise(d, (block) => modelEmitLeaf(block, md, d));
        const same = outline(parse(wrote)) === outline(d);
        check(`${label}: the file is the document (${JSON.stringify(wrote)})`, same && wrote !== src);
      }

      // Enter in the middle of one makes a second item, as it does for a
      // paragraph, and each half opens its own.
      const split = parse("- # one two\n");
      modelInsertParagraph(split, modelFlatten(split).find((block) => block.kind === "heading"), 3, md);
      const halves = modelSerialise(split, (block) => modelEmitLeaf(block, md, split));
      check(`Enter in a heading that opens an item writes two items, each opening with its half (${JSON.stringify(halves)})`,
        halves === "- # one\n- # two\n");
    }
    check(
      "a block inside an item with no recorded marker refuses the same way",
      (() => {
        const doc = parse("- An item.\n");
        const leaf = leavesOf(doc)[0];
        leaf.parent.marker = null;
        modelTouch(leaf);
        try {
          modelSerialise(doc, (block) => modelEmitLeaf(block, md, doc));
          return false;
        } catch {
          return true;
        }
      })(),
    );

    // And the property the step can state exactly, which is the one worth
    // having: throw away every inline-bearing leaf's `source` and emit it from
    // its tree alone. This is slice 2's step 3 claim with the affixes now
    // included, and it is what makes the emitter testable with no browser
    // anywhere near it.
    let inlineBearing = 0;
    let sourceless = 0;
    const wrong = [];
    for (const path of ORACLE_FILES) {
      const doc = parse(repoFile(path));
      for (const leaf of leavesOf(doc)) {
        if (!leaf.inlines) {
          sourceless += 1;
          continue;
        }
        inlineBearing += 1;
        const own = leaf.source;
        leaf.source = null;
        let out;
        try {
          out = modelEmitLeaf(leaf, md, doc);
        } catch (error) {
          out = `threw: ${error.message}`;
        }
        if (out !== own) wrong.push(`${path}: ${JSON.stringify(own.slice(0, 40))}`);
      }
    }
    check(
      `every inline-bearing leaf in the oracle emits its own bytes from its tree alone (${inlineBearing} of them, ${sourceless} leaves having no tree to emit from)` +
        (wrong.length ? ` — ${wrong.length} did not: ${wrong.slice(0, 3).join(", ")}` : ""),
      inlineBearing > 800 && wrong.length === 0,
    );
  }

  // ---- Slice 3, step 4: the definition a rebuilt reference needs ---------

  // Slice 2's step 5 rebuilds `[text][label]` off the `data-ref-label` stamp and
  // declines to ask whether the label still resolves, because a single node's
  // token cannot answer a question about the whole document. This is the
  // emitter it named as the owner, and the model can answer where the running
  // editor cannot: a definition is an ordinary block in its own position, so
  // the document is a list that can be searched.
  {
    const whole = (src) => {
      const env = {};
      md.parse(src, env);
      return new Set(Object.keys(env.references || {}));
    };
    const same = (a, b) => a.size === b.size && [...a].every((k) => b.has(k));

    // Where a definition can live, against the parser's own answer for the
    // whole file. The five corpus files hold no reference definition at all —
    // the bias `torture.md` exists to cover — so the oracle half of this check
    // is carried by one file, and the hand-written half is what says the rule
    // is a rule rather than a fit to it.
    const files = ORACLE_FILES.map((path) => {
      const src = repoFile(path);
      return { path, want: whole(src), got: modelReferenceLabels(parse(src), md) };
    });
    const torture = files.find((f) => f.path === "tests/fixtures/torture.md");
    check(
      `the labels a document defines are the parser's own, on every oracle file (${torture.want.size} in torture.md, none in the other five)` +
        ` — ${files.filter((f) => !same(f.want, f.got)).length} disagreed`,
      files.every((f) => same(f.want, f.got)) && torture.want.size === 5,
    );

    // Either side of the line, and the two quote cases are why this is not a
    // scan of the gap blocks: `> [b]: u` is a quote whose only content is the
    // definition, so it has no child tokens and is a childless leaf rather than
    // a container holding a gap.
    const CASES = [
      "[a]: u\n",
      "[e]: u1\n[f]: u2\n",
      "[i]:\n  wrapped onto a second line\n",
      "- item\n\n  [a]: u\n",
      "> [b]: u\n",
      "> > [h]: deep\n",
      "```\n[c]: not a definition\n```\n",
      "    [g]: not a definition either\n",
      "text\n[d]: a lazy continuation, not a definition\n",
      "| a | b |\n| - | - |\n| [j]: u | x |\n",
    ];
    const missed = CASES.filter((src) => !same(whole(src), modelReferenceLabels(parse(src), md)));
    check(
      `and in each of the ${CASES.length} places a definition-shaped line either is or is not one` +
        (missed.length ? ` — ${missed.length} disagreed: ${JSON.stringify(missed[0])}` : ""),
      missed.length === 0,
    );
    // The one `main` cannot see at all: `scanReferenceDefinitions`'s regex is
    // single-line, so a wrapped definition is invisible to it and the link that
    // used it saves as a plain inline link. Here it is only a taller block.
    check(
      "including a definition wrapped onto a second line, which the running editor's scanner cannot see",
      modelReferenceLabels(parse("[wrapped]:\n  https://example.org/x\n"), md).has(md.utils.normalizeReference("wrapped")),
    );

    // Now the emitter. To reach the rebuild path at all the recorded tail has
    // to go — step 3 records one for every parsed link, so only a command that
    // built or changed a link leaves none, which is the case step 5 is for.
    const REF = "A [full reference][papers] in a paragraph.\n\n[papers]: https://example.org/papers \"The Bexley Papers\"\n";
    const rebuilt = (src, { drop = false } = {}) => {
      const doc = parse(src);
      const leaf = leavesOf(doc)[0];
      const link = leaf.inlines.find((n) => n.kind === "link");
      link.tail = null;
      if (drop) doc.blocks = doc.blocks.filter((b) => b.kind !== "gap");
      modelTouch(leaf);
      return modelEmitLeaf(leaf, md, doc);
    };

    check(
      "a rebuilt reference whose definition is still in the document keeps the label",
      rebuilt(REF) === "A [full reference][papers] in a paragraph.",
    );
    check(
      `and one whose definition has been deleted falls back to the inline form (${JSON.stringify(rebuilt(REF, { drop: true }))})`,
      rebuilt(REF, { drop: true }) ===
        'A [full reference](https://example.org/papers "The Bexley Papers") in a paragraph.',
    );
    // Handed no document the emitter cannot be told the label is gone, so it
    // keeps the stamp's spelling rather than materialising a possibly stale
    // href on a question it was not given the means to answer.
    check(
      "with no document handed over it keeps the stamp's spelling, which is step 5's behaviour unchanged",
      (() => {
        const doc = parse(REF);
        const leaf = leavesOf(doc)[0];
        leaf.inlines.find((n) => n.kind === "link").tail = null;
        doc.blocks = doc.blocks.filter((b) => b.kind !== "gap");
        modelTouch(leaf);
        return modelEmitLeaf(leaf, md) === "A [full reference][papers] in a paragraph.";
      })(),
    );

    // The definition stays where the author put it, which is the half the model
    // gets for free and `appendReferenceDefinitions` cannot: it has no position
    // to reason about and collects every definition at the end of the file.
    // torture.md says out loud that its definitions sit in the middle.
    check(
      "editing the paragraph that uses a reference leaves the definition where it was",
      (() => {
        const src = "Intro.\n\n[a] and [b].\n\n[a]: u1\n[b]: u2\n\nA trailing paragraph.\n";
        const doc = parse(src);
        const leaf = leavesOf(doc).find((b) => b.source === "[a] and [b].");
        modelTouch(leaf);
        return modelSerialise(doc, (block) => modelEmitLeaf(block, md, doc)) === src;
      })(),
    );

    // Pinned as a limitation rather than asserted as a design: `data-ref-label`
    // is stamped by `referenceAwareLink`, which replaces markdown-it's inline
    // `link` rule and nothing else, so an image resolved through a reference
    // carries no stamp at all and a rebuilt one can only come back inline. An
    // untouched one still round-trips on its recorded tail. Fixing it means
    // copying the `image` rule the way the `link` rule was copied, which is a
    // parser change rather than an emitter one.
    check(
      "a reference image carries no stamp, so a rebuilt one comes back inline — pinned, and it is referenceAwareLink's gap rather than the emitter's",
      (() => {
        const doc = parse("An ![by reference][plate].\n\n[plate]: https://example.org/p.png\n");
        const leaf = leavesOf(doc)[0];
        const image = leaf.inlines.find((n) => n.kind === "image");
        if (image.token.attrGet("data-ref-label") !== null) return false;
        if (image.tail !== "[plate]") return false;
        image.tail = null;
        modelTouch(leaf);
        return modelEmitLeaf(leaf, md, doc) === "An ![by reference](https://example.org/p.png).";
      })(),
    );
  }

  // ---- Slice 3, step 5: re-wrap, and only where the content moved -------

  // The second of the two layers `markdown-style.js` has always had, applied to
  // one block instead of to a whole document that then has most of itself
  // restored. What it does *not* do is most of the value: `inline.content` keeps
  // the author's own breaks, so a line already inside the width is left exactly
  // where it was and only one the edit made too long is touched.
  {
    const emit = (src, width, want = (leaves) => leaves[0]) => {
      const doc = parse(src);
      const leaf = want(leavesOf(doc));
      modelTouch(leaf);
      return modelEmitLeaf(leaf, md, doc, width);
    };

    // The step-3 defect this step found, and it is a defect rather than a gap:
    // a paragraph indented one to three spaces is still a paragraph, its indent
    // is stripped off `inline.content` exactly as a list marker is, and nothing
    // recorded carried it — so an edited one came back flush left, silently.
    // 861 of 861 passed with it missing because not one paragraph in the oracle
    // is indented. `leadingAffix` is the fix: everything markdown-it took off
    // the first line, taken whole, with the emitter subtracting the item prefix
    // it is putting back.
    check(
      "a paragraph's own leading indent survives an edit, which step 3 dropped",
      emit("   indented paragraph\n", 0) === "   indented paragraph" &&
        emit("  two spaces\n  and a second line\n", 0) === "  two spaces\n  and a second line",
    );
    check(
      "including one indented inside a quote, and one indented past its item's own indent",
      emit(">    indented inside a quote\n", 0) === ">    indented inside a quote" &&
        emit("- item\n\n    over-indented second block\n", 0, (leaves) => leaves[1]) ===
          "    over-indented second block",
    );

    // Width 0 is a real answer, not an absence: `sniffWrapWidth` gives it for a
    // file that is not hard-wrapped, and README.md is one. Imposing a width
    // there would be its own damage.
    const RAGGED = "One sentence on its own line.\nA second, also on its own, which runs a good deal longer than eighty columns would allow.\n";
    check(
      "at width 0 nothing is wrapped, however long the line",
      emit(RAGGED, 0) === RAGGED.trimEnd(),
    );

    // The property itself: the long line splits, its neighbours do not move.
    const wrapped = emit(RAGGED, 40).split("\n");
    check(
      `a line over the width is wrapped and the lines beside it are not (${wrapped.length} lines out of 2 in)`,
      wrapped[0] === "One sentence on its own line." && wrapped.length > 2 &&
        wrapped.slice(1).every((line) => line.length <= 40),
    );

    // Never a heading — a wrap turns its tail into a paragraph. reflowMarkdown
    // refuses one by looking for a `#`, which misses setext entirely; the model
    // knows what kind of block it is holding.
    const LONG_HEAD = "# A heading long enough that any width worth sniffing would break it in two\n";
    const LONG_SETEXT = "A setext heading long enough that any width would break it in two\n===\n";
    check(
      "a heading is never wrapped, in either spelling — the setext one being what a `#` scan cannot see",
      emit(LONG_HEAD, 40) === LONG_HEAD.trimEnd() && emit(LONG_SETEXT, 40) === LONG_SETEXT.trimEnd(),
    );

    // The one guard structure cannot replace, since an equation is inline and
    // can sit anywhere in a paragraph.
    const MATHS = "A line carrying $x = a \\times b \\times c \\times d$ and running past the width.\n";
    check(
      "a line holding maths is never wrapped",
      emit(MATHS, 40) === MATHS.trimEnd(),
    );

    // The prefixes are handed over rather than re-derived, and this is the item
    // the difference shows on: derived, the continuation is two spaces of the
    // same width as the tab the file actually used.
    // It has to have a continuation line, because that is what states the
    // indent: 1b's step 5 derives one only when the item has none, and the
    // derived value for `"-\t"` is `" \t"` — right, in the absence of anything
    // better. torture.md's own tab-marked item is this shape.
    const TABBED = "-\tA tab-marked item whose first line runs past any sniffed width at all\n\tand continues under a bare tab.\n";
    check(
      `a wrapped tab-marked item continues under the tab the file wrote, not spaces of the same width (${JSON.stringify(emit(TABBED, 40).split("\n")[1])})`,
      emit(TABBED, 40).split("\n").slice(1).every((line) => line.startsWith("\t")),
    );
    check(
      "and a wrapped item inside a quote keeps both affixes on every line it produces",
      emit("> - An item inside a quote, long enough that it has to be broken somewhere\n", 40)
        .split("\n")
        .slice(1)
        .every((line) => line.startsWith(">   ")),
    );
    // Held back and re-applied to the last line out, which is wrapMarkdownLine's
    // own rule reached through the model rather than through reflowMarkdown.
    check(
      "a hard break survives a wrap, landing on the last line the wrap produced",
      /\S {2}$/.test(emit("A paragraph with a hard break at its end, long enough to have to wrap somewhere  \nand a second line.\n", 40).split("\n").find((l, i, a) => a[i + 1] === "and a second line.")),
    );

    // And the metric. The two numbers are the claim: composition is exact
    // everywhere, and the re-wrap moves only the blocks holding a line the
    // author let run past the width their file sniffs to — where the running
    // editor re-flows every edited paragraph whole.
    let total = 0;
    let exact = 0;
    let unmoved = 0;
    const perFile = [];
    for (const path of ORACLE_FILES) {
      const src = repoFile(path);
      const width = sniffMarkdownStyle(src).wrapWidth;
      const doc = parse(src);
      let n = 0;
      let kept = 0;
      for (const leaf of leavesOf(doc)) {
        if (!leaf.inlines) continue;
        total += 1;
        n += 1;
        if (modelEmitLeaf(leaf, md, doc, 0) === leaf.source) exact += 1;
        if (modelEmitLeaf(leaf, md, doc, width) === leaf.source) {
          unmoved += 1;
          kept += 1;
        }
      }
      perFile.push(`${path.split("/").pop()} ${kept}/${n} at ${width}`);
    }
    check(
      `every inline-bearing leaf composes exactly (${exact} of ${total}), and re-wrapping at each file's own width moves ${total - unmoved} of them` +
        ` (${perFile.join(", ")})`,
      exact === total && unmoved / total > 0.9,
    );
  }

  // ---- Slice 3, step 6: the two claims one level up ---------------------

  // Everything above drives `modelEmitLeaf` directly. These drive
  // `modelSerialise`, so the emitter sits under the whole recursion — a leaf's
  // bytes, then its item, its list, the separators between them, and the
  // document's prefix — which is the arrangement the app will actually use and
  // the one a per-leaf check cannot reach.
  {
    // Counted, because the way all three of these pass by doing nothing is a
    // `modelTouch` that did not clear: an untouched document serialises from
    // its own bytes and comes back identical without the emitter ever running.
    // So each claim below also says how many times the emitter was asked.
    let calls = 0;
    const emitAt = (doc, width) => modelSerialise(doc, (b) => {
      calls += 1;
      return modelEmitLeaf(b, md, doc, width);
    });
    const inlineLeaves = (doc) => leavesOf(doc).filter((b) => b.inlines);

    // Every inline-bearing leaf in a file, edited at once, and the file still
    // comes back. The five source-edited kinds are left alone deliberately:
    // their content *is* source, a command sets it rather than nulling it, and
    // `modelEmitLeaf` refuses them on purpose (step 3).
    let touched = 0;
    const whole = [];
    for (const path of ORACLE_FILES) {
      const src = repoFile(path);
      const doc = parse(src);
      const leaves = inlineLeaves(doc);
      touched += leaves.length;
      leaves.forEach(modelTouch);
      if (emitAt(doc, 0) !== src) whole.push(path);
    }
    check(
      `every inline-bearing leaf in a file edited at once, and the file still serialises byte-identical (${touched} leaves across ${ORACLE_FILES.length} files, ${calls} emitter calls)` +
        (whole.length ? ` — ${whole.length} did not: ${whole.join(", ")}` : ""),
      touched > 800 && whole.length === 0 && calls === touched,
    );

    // The same with each file's own sniffed width on. What moves is a block
    // holding a line the author let run past it, which is a guaranteed
    // population rather than a fault: `sniffWrapWidth` is a 95th percentile, so
    // about one prose line in twenty is longer than the width by construction.
    // The number is here rather than in prose because it is the one figure that
    // says what re-wrapping costs at document scale.
    const perFile = [];
    for (const path of ORACLE_FILES) {
      const src = repoFile(path);
      const width = sniffMarkdownStyle(src).wrapWidth;
      const doc = parse(src);
      const leaves = inlineLeaves(doc);
      let over = 0;
      for (const leaf of leaves) {
        const own = leaf.source;
        modelTouch(leaf);
        if (modelEmitLeaf(leaf, md, doc, width) !== own) over += 1;
      }
      perFile.push(`${path.split("/").pop()} ${over}/${leaves.length} at ${width}`);
      // A file that is not hard-wrapped sniffs to 0, and nothing may move there:
      // imposing a width on a document that never had one is its own damage.
      if (width === 0 && over !== 0) perFile.push("!! moved at width 0");
    }
    check(
      `with each file's own width on, the leaves that move are the ones holding a line the author let run past it (${perFile.join(", ")})`,
      !perFile.some((p) => p.startsWith("!!")),
    );

    // 1b's step 6 sweep, with a real emitter under it instead of a sentinel.
    // Until now that sweep only ever measured containers handing back bytes
    // that already existed; this asks the emitter to reconstruct each block in
    // turn and puts the whole file back together around it. Re-parsed per leaf,
    // because `modelTouch` clears ancestors and a second measurement on the
    // same document would be measuring one that has already been edited.
    let swept = 0;
    let sweptCalls = 0;
    const wrong = [];
    for (const path of ORACLE_FILES) {
      const src = repoFile(path);
      const total = inlineLeaves(parse(src)).length;
      for (let i = 0; i < total; i += 1) {
        const doc = parse(src);
        const leaf = inlineLeaves(doc)[i];
        const own = leaf.source;
        modelTouch(leaf);
        swept += 1;
        calls = 0;
        if (emitAt(doc, 0) !== src) wrong.push(`${path}: ${JSON.stringify(own.slice(0, 30))}`);
        // One touch, one emitter call: no sibling is ever re-serialised, which
        // is 1b's whole result and is invisible to a byte comparison alone.
        sweptCalls += calls;
      }
    }
    check(
      `and each one edited alone rebuilds the file around itself exactly, for exactly one emitter call (${swept} of them, ${sweptCalls} calls, one parse each)` +
        (wrong.length ? ` — ${wrong.length} did not: ${wrong.slice(0, 3).join(", ")}` : ""),
      swept > 800 && wrong.length === 0 && sweptCalls === swept,
    );
  }

  // ---- Stage 1's exit criterion: the save-fidelity cases, on the model ---

  // The estimate table's third clause for this stage, and the only one that is
  // not already asserted above: "the `save-fidelity` suite's cases pass against
  // the model". Those cases are statements about constructs the old core has to
  // work to preserve — a break inside a list item, a quote's prefix on a
  // continuation line, a table's padding, a definition's exact bytes — and the
  // model's claim is that it preserves them by never throwing them away.
  //
  // So each one is driven both ways: the document round-trips untouched, and
  // every inline-bearing leaf in it re-emits its own bytes. The second half is
  // what makes it a real check — the first passes for a model that parsed
  // nothing at all.
  {
    const CASES = {
      "a break inside a list item": "- An item with a break  \n  and its continuation.\n",
      "a break inside a blockquote": "> Quoted with a break  \n> and its continuation.\n",
      "the backslash spelling of a break": "A line with a break\\\nand its continuation.\n",
      "both spellings in one document": "One  \nbreak.\n\nAnother\\\nbreak.\n",
      "a wrapped list item indented to its content": "*   An item whose second line\n    aligns under the content.\n",
      "a nested list at three depths": "- One\n  - Two\n    - Three\n",
      "an ordered list numbered all-ones": "1.  First\n1.  Second\n1.  Third\n",
      "a table with its own padding": "| a | b |\n| --- | --- |\n| 1 | 2 |\n",
      "a table with alignment colons": "| a | b |\n| :-- | --: |\n| 1 | 2 |\n",
      "each rule character": "a\n\n---\n\nb\n\n***\n\nc\n\n___\n\nd\n",
      "a setext heading, which is not a rule": "Heading\n-------\n\nBody.\n",
      "snake_case, which is not emphasis": "A snake_case_identifier here.\n",
      "a fence with a language": "```sh\nls -la\n```\n",
      "a single-line reference definition": "A [link][foo].\n\n[foo]: http://example.com\n",
      "a titled reference definition": 'A [link][foo].\n\n[foo]: http://example.com "Title"\n',
      "a definition inside a fence, which is not one": "```\n[foo]: http://example.com\n```\n",
      "an inline equation": "The value $x = a*b*c$ holds.\n",
      "a display equation": "Before.\n\n$$\nx = y\n$$\n\nAfter.\n",
      "an autolink": "See <https://example.com> for more.\n",
      "a code span holding a delimiter": "Use `a_b` and `a*b` here.\n",
    };
    const failed = [];
    for (const [name, src] of Object.entries(CASES)) {
      if (modelSerialise(parse(src)) !== src) {
        failed.push(`${name} (round trip)`);
        continue;
      }
      const doc = parse(src);
      const leaves = leavesOf(doc).filter((b) => b.inlines);
      leaves.forEach(modelTouch);
      if (modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc, 0)) !== src) failed.push(`${name} (re-emit)`);
    }
    check(
      `the save-fidelity suite's constructs round-trip and re-emit through the model (${Object.keys(CASES).length} of them)` +
        (failed.length ? ` — ${failed.length} did not: ${failed.slice(0, 3).join("; ")}` : ""),
      failed.length === 0,
    );
  }


  // ---- Stage 2, slice 1: the renderer ------------------------------------
  //
  // The half of rendering a suite can see. markdown-it's renderer produces a
  // string, so the property is string equality and needs no DOM at all: every
  // block rendered and concatenated is the whole file rendered. Anything that
  // reaches the DOM — the block-to-element map, the filler, the verify — is
  // unreachable from here, because tests/dom.mjs has no HTML parser and a stub
  // could only agree with whatever it was told. That half is watched in a real
  // browser: the render verify, on under every tests/browser/ spec. (Until
  // stage 2 closed it was an untracked scratch harness.)

  {
    const diverged = [];
    for (const path of ORACLE_FILES) {
      const src = repoFile(path);
      const want = md.render(src);
      // Less the empty paragraphs extra blank lines read back as (TODO 1.12):
      // markdown-it never renders one, and the model draws each as `<p></p>`.
      const got = modelRenderDocument(parse(src), md).replace(/<p><\/p>\n?/g, "");
      if (got === want) continue;
      const at = [...want].findIndex((c, i) => c !== got[i]);
      diverged.push(`${path} at ${at}: ${JSON.stringify(want.slice(at, at + 40))} vs ${JSON.stringify(got.slice(at, at + 40))}`);
    }
    check(
      `every block rendered and concatenated is md.render of the file (${ORACLE_FILES.length} files)` +
        (diverged.length ? ` — ${diverged.join("; ")}` : ""),
      diverged.length === 0,
    );
  }

  // The case that makes the check above worth running, and the one it failed
  // before `hiddenBefore` existed: markdown-it opens a block-level tag on a new
  // line when the token before it is hidden, which is what a tight list item
  // holding a nested list is. A block rendered from its own token slice cannot
  // see that, so this is pinned on its own rather than left to be one
  // character inside a 200KB comparison.
  {
    const src = "- Walk the transect.\n  1. Record at ten metres.\n";
    const doc = parse(src);
    const nested = doc.blocks[0].children[0].children[1];
    check(
      `a nested list inside a tight item carries markdown-it's leading newline (${JSON.stringify(modelRenderBlock(nested, md).slice(0, 5))})`,
      nested.kind === "list" && modelRenderBlock(nested, md).startsWith("\n<ol>"),
    );
    check(
      "and the same list at the top level does not",
      modelRenderBlock(parse("1. Record at ten metres.\n").blocks[0], md).startsWith("<ol>"),
    );
  }

  // A gap renders to nothing and keeps its place in the model, which is why the
  // block-to-element correspondence cannot be a positional index into
  // #editor.children. A reference definition is the ordinary case.
  {
    const doc = parse("A [link][a].\n\n[a]: https://example.com\n");
    const gaps = doc.blocks.filter((b) => b.kind === "gap");
    check(
      `a reference definition is a block that renders to nothing (${gaps.length} gap, ${JSON.stringify(gaps.map((g) => modelRenderBlock(g, md)))})`,
      gaps.length === 1 && gaps.every((g) => modelRenderBlock(g, md) === ""),
    );
  }

  // An edited container is never re-rendered through the emitter and neither is
  // an untouched sibling: a container is its open and close with its children
  // between, so re-rendering one child is exactly that child's string.
  {
    const doc = parse("- one\n- two\n- three\n");
    const items = doc.blocks[0].children;
    const whole = modelRenderBlock(doc.blocks[0], md);
    check(
      `a container renders as its own tags around its children (${items.length} items)`,
      items.length === 3 &&
        whole === "<ul>\n" + items.map((i) => modelRenderBlock(i, md)).join("") + "</ul>\n",
    );
  }

  // Ids are minted, never reused and never a path. The counter is on the
  // document so a block the editor creates can take the next one.
  {
    const doc = parse(repoFile(CORPUS.todo));
    const ids = [];
    const walk = (b) => { ids.push(b.id); if (b.children) b.children.forEach(walk); };
    doc.blocks.forEach(walk);
    check(
      `every block in ${CORPUS.todo} has its own id (${ids.length} blocks, next is ${doc.nextId})`,
      ids.length > 100 && new Set(ids).size === ids.length && doc.nextId > Math.max(...ids),
    );
  }

  // The filler is decided from the model, not sniffed back off the HTML, and
  // it is emitted by the DOM builder rather than by the renderer — which is
  // what keeps the equality check above exact. An empty heading is the proof
  // that an empty block is parseable and not only editable: a renderer that
  // filled one in would diverge from md.render on any file holding a bare `#`.
  {
    const heading = parse("#\n").blocks[0];
    check(
      `an empty heading renders as markdown-it renders it (${JSON.stringify(modelRenderBlock(heading, md))})`,
      modelRenderBlock(heading, md) === "<h1></h1>\n",
    );
    check("and the model says it wants a filler", modelNeedsFiller(heading) === true);

    const paragraph = parse("A paragraph.\n").blocks[0];
    check("an ordinary paragraph does not", modelNeedsFiller(paragraph) === false);

    const broken = parse("foo  \nbar\n").blocks[0];
    check("nor does one with a break in the middle of it", modelNeedsFiller(broken) === false);

    const fence = parse("```\n\n```\n").blocks[0];
    check(
      `nor does a block with no inline tree at all (${fence.kind})`,
      fence.kind === "fence" && modelNeedsFiller(fence) === false,
    );
  }


  // ---- Stage 2, slice 2: the selection mapping ---------------------------
  //
  // These drive a node tree built by hand rather than parsed, which is a
  // different thing from the DOM building in slice 1 and is why they belong
  // here: what is under test is a walk over nodes, and a tree assembled with
  // makeEl/makeText answers nodeType, textContent, childNodes and hasAttribute
  // the way a real one does. There is no HTML parser in the loop to disagree
  // with -- that is the thing tests/dom.mjs cannot supply, and the reason the
  // slice's other half is measured in a real browser instead, under the
  // tests/browser/ specs.
  //
  // The trees below are exactly what markdown-it renders, which was measured in
  // a browser on 2026-09-20 rather than assumed: `<p>foo<br>\nbar</p>` really
  // does carry the newline in the text node *after* the <br>, which is what
  // makes a <br> zero characters here.

  {
    const el = (tag, kids, attrs = {}) => {
      const node = makeEl(tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      for (const kid of kids) node.appendChild(kid);
      return node;
    };
    const t = (text) => makeText(text);

    // <p>foo<br>\nbar</p> -- one hard break, the newline after the <br>.
    const br = el("br", []);
    const hardBreak = el("p", [t("foo"), br, t("\nbar")]);
    check(
      `a <br> counts nothing and the newline after it counts one (${JSON.stringify(modelDomText(hardBreak))})`,
      modelDomText(hardBreak) === "foo\nbar",
    );
    check(
      "and the model agrees with it, which is the whole correspondence",
      modelDomText(hardBreak) === modelInlineText(parse("foo  \nbar\n").blocks[0].inlines),
    );

    // The filler slice 1 renders, and the case the plan worried about: one
    // break and one filler in the same tag. Neither counts, so there is
    // nothing to tell apart and isFillerBreak was never needed.
    const filler = el("br", [], { "data-filler": "" });
    const trailing = el("p", [t("foo"), el("br", []), t("\n"), filler]);
    check(
      `a trailing break and a filler do not add up to two (${JSON.stringify(modelDomText(trailing))})`,
      modelDomText(trailing) === "foo\n",
    );
    const empty = el("p", [el("br", [], { "data-filler": "" })]);
    check("an empty block is zero characters", modelDomText(empty) === "");
    check(
      "and its only position is the element itself, since it holds no text node",
      (() => { const at = modelDomLocate(empty, 0); return at.node === empty && at.offset === 0; })(),
    );

    // Atoms. An image contributes nothing to textContent and one character
    // here; an equation is a span the parser marks, and it is one character
    // whether or not MathJax has replaced its contents.
    const img = el("img", []);
    const mathRaw = el("span", [t("$x = a*b*c$")], { "data-math": "" });
    const mathDone = el("span", [el("mjx-container", [t("x=a∗b∗c")])], { "data-math": "" });
    check("an <img> is one character", modelDomText(el("p", [t("a "), img, t(" b")])) === "a ￼ b");
    check(
      "un-typeset maths is one character, not eleven",
      modelDomText(el("p", [t("a "), mathRaw, t(" b")])) === "a ￼ b",
    );
    check(
      "and typeset maths is the same one character",
      modelDomText(el("p", [t("a "), mathDone, t(" b")])) === "a ￼ b",
    );
    check(
      "which is the point: the two states of the same equation agree",
      modelDomText(el("p", [mathRaw])) === modelDomText(el("p", [mathDone])),
    );
    check("a <br> is not an atom", modelIsAtomNode(br) === false);

    // Both directions, over a tree holding an atom.
    const para = el("p", [t("a "), mathRaw, t(" b")]);
    const roundTrip = [];
    for (let i = 0; i <= 5; i++) {
      const at = modelDomLocate(para, i);
      roundTrip.push(modelDomOffset(para, at.node, at.offset));
    }
    check(
      `every offset maps to a position that maps back (${JSON.stringify(roundTrip)})`,
      JSON.stringify(roundTrip) === JSON.stringify([0, 1, 2, 3, 4, 5]),
    );
    // The boundary rule wins over the atom rule, and that is right: offset 2
    // is the end of "a " as much as it is the front of the atom, and the two
    // are the same place in the DOM. So the parent-relative form only comes up
    // where there is no text node ending there -- an atom opening the block.
    check(
      "a boundary in front of an atom is still the text node that ends there",
      (() => { const at = modelDomLocate(para, 2); return at.node === para.childNodes[0] && at.offset === 2; })(),
    );
    // A fresh span: appendChild re-parents, and `para` is still under test.
    const leading = el("p", [el("span", [t("$y$")], { "data-math": "" }), t(" b")]);
    check(
      "an atom opening the block is addressed from the parent, at its own index",
      (() => { const at = modelDomLocate(leading, 0); return at.node === leading && at.offset === 0; })(),
    );
    check(
      "and the position after an atom is the next index",
      (() => { const at = modelDomLocate(para, 3); return at.node === para && at.offset === 2; })(),
    );
    check(
      "a position inside an atom answers with the atom's own start",
      modelDomOffset(para, mathRaw.childNodes[0], 4) === 2,
    );
    check(
      "a node from another tree is null rather than 0, the way undoTextOffset has it",
      modelDomOffset(para, t("elsewhere"), 0) === null,
    );

    // undo.js's boundary rule, kept on purpose so this ports the caret
    // behaviour rather than re-deciding it: a boundary belongs to the node that
    // *ends* there, and past the end clamps.
    const two = el("p", [t("ab"), el("strong", [t("cd")])]);
    check(
      "a boundary belongs to the node that ends there",
      (() => { const at = modelDomLocate(two, 2); return at.node === two.childNodes[0] && at.offset === 2; })(),
    );
    check(
      "and past the end clamps to the last position",
      (() => { const at = modelDomLocate(two, 99); return at.offset === 2; })(),
    );
    check(
      "which is the same answer modelInlineAt gives, one space over",
      modelInlineAt(parse("ab**cd**\n").blocks[0].inlines, 2).offset === 2,
    );
  }

  // A container's text is its children's, concatenated -- the tiling invariant
  // one more level down, in text rather than in bytes. It is what lets a block
  // with no element of its own be addressed through the one that owns it.
  {
    const doc = parse("- Walk the transect.\n  1. Record at ten metres.\n");
    const item = doc.blocks[0].children[0];
    const paragraph = item.children[0];
    check(
      `a tight item's text is its paragraph's plus its sublist's (${JSON.stringify(modelBlockText(item))})`,
      modelBlockText(item) === "Walk the transect.Record at ten metres.",
    );
    check(
      "and its paragraph's own text is just its own",
      modelBlockText(paragraph) === "Walk the transect.",
    );
    check(
      "a container with no inline tree still has text, through its children",
      modelBlockText(doc.blocks[0]) === modelBlockText(item),
    );
    const fence = parse("```\nbody\n```\n").blocks[0];
    check(
      `a leaf whose content is source has no text in this space (${fence.kind})`,
      fence.kind === "fence" && modelBlockText(fence) === "",
    );
  }

  // The invariant the whole mapping rests on, across the oracle: a container's
  // text is exactly its children's, at every depth. A failure here is an offset
  // that lands in the wrong block.
  {
    let containers = 0;
    const bad = [];
    const walkBlock = (block) => {
      if (block.children) {
        containers += 1;
        const own = modelBlockText(block);
        const kids = block.children.map(modelBlockText).join("");
        if (own !== kids) bad.push(`${block.kind}#${block.id}`);
        block.children.forEach(walkBlock);
      }
    };
    for (const path of ORACLE_FILES) parse(repoFile(path)).blocks.forEach(walkBlock);
    check(
      `every container's text tiles its children's, at every depth (${containers} containers)` +
        (bad.length ? ` — ${bad.length} did not: ${bad.slice(0, 3).join(", ")}` : ""),
      containers > 300 && bad.length === 0,
    );
  }

  // And the wrapper the mapping needs is what the parser actually writes.
  {
    const html = md.render("a $x = a*b*c$ b\n");
    check(
      `the parser wraps an equation so the walk has one node to count (${JSON.stringify(html.trim())})`,
      html.trim() === '<p>a <span data-math>$x = a*b*c$</span> b</p>',
    );
    check(
      "and a price is still prose, outside any wrapper",
      md.render("costs $5 and $10\n").indexOf("data-math") === -1,
    );
  }


  // ---- Stage 2, slice 3: editing the inline tree -------------------------
  //
  // Stage 1 only ever read this tree, so everything below is new ground. The
  // contract a mutation keeps is modelInlineSource's: a leaf emits
  // `raw ?? <rebuilt from content>`, so an edit sets content and clears raw and
  // nothing else has to be kept in step. These checks are the emitter's output
  // rather than the tree's shape wherever they can be, because the tree is a
  // means and the bytes are the product.

  {
    // The whole point, in one line: edit a paragraph, get that paragraph back.
    const doc = parse("a **bold** c\n");
    const block = doc.blocks[0];
    const offset = modelInlineSplice(block, 6, 6, "X");
    check(
      `typing at the end of a mark goes inside it (${JSON.stringify(modelEmitLeaf(block, md, doc))})`,
      modelEmitLeaf(block, md, doc) === "a **boldX** c" && offset === 7,
    );
  }
  {
    const doc = parse("a **bold** c\n");
    const block = doc.blocks[0];
    modelInlineSplice(block, 2, 2, "X");
    check(
      `and typing at its start stays outside (${JSON.stringify(modelEmitLeaf(block, md, doc))})`,
      modelEmitLeaf(block, md, doc) === "a X**bold** c",
    );
  }
  {
    // The rule is stage 1's boundary rule reused rather than restated: a
    // position belongs to the node that *ends* there. Said out loud, because
    // the plan called this the question the read side never asked and it turns
    // out the read side had already answered it.
    const doc = parse("a **bold** c\n");
    const inside = modelInlineAt(doc.blocks[0].inlines, 6);
    const outside = modelInlineAt(doc.blocks[0].inlines, 2);
    check(
      "which is modelInlineAt's boundary rule and not a second decision",
      inside.path.length === 1 && inside.path[0].kind === "strong" && outside.path.length === 0,
    );
  }

  {
    // Deleting inside one leaf, across two, and a whole mark away.
    const one = parse("hello world\n").blocks[0];
    modelInlineSplice(one, 5, 11, "");
    check(`a range inside one leaf (${JSON.stringify(modelEmitLeaf(one, md, null))})`,
      modelEmitLeaf(one, md, null) === "hello");

    const across = parse("a **bold** c\n").blocks[0];
    modelInlineSplice(across, 1, 7, "");
    check(`a range across two leaves and a mark (${JSON.stringify(modelEmitLeaf(across, md, null))})`,
      modelEmitLeaf(across, md, null) === "ac");

    const whole = parse("a **bold** c\n").blocks[0];
    modelInlineSplice(whole, 2, 6, "");
    check(
      `emptying a mark removes it rather than leaving \`****\` (${JSON.stringify(modelEmitLeaf(whole, md, null))})`,
      modelEmitLeaf(whole, md, null) === "a  c",
    );

    const nested = parse("a ***x*** b\n").blocks[0];
    modelInlineSplice(nested, 2, 3, "");
    check(
      `and emptying nested marks removes both (${JSON.stringify(modelEmitLeaf(nested, md, null))})`,
      modelEmitLeaf(nested, md, null) === "a  b",
    );
  }

  {
    // An atom is one character, so a range either covers it whole or not at
    // all. That is the offset space paying for itself: there is no partial
    // overlap to have to define.
    const img = parse("a ![alt](i.png) b\n").blocks[0];
    check("an image is one character to the splice", modelInlineText(img.inlines) === "a ￼ b");
    modelInlineSplice(img, 2, 3, "");
    check(`deleting over an image removes it whole (${JSON.stringify(modelEmitLeaf(img, md, null))})`,
      modelEmitLeaf(img, md, null) === "a  b");

    const eq = parse("a $x = b*c$ d\n").blocks[0];
    modelInlineSplice(eq, 2, 3, "");
    check(`and over an equation, the same (${JSON.stringify(modelEmitLeaf(eq, md, null))})`,
      modelEmitLeaf(eq, md, null) === "a  d");

    const beside = parse("a ![alt](i.png) b\n").blocks[0];
    modelInlineSplice(beside, 3, 3, "X");
    check(
      `typing beside an atom lands beside it, not inside (${JSON.stringify(modelEmitLeaf(beside, md, null))})`,
      modelEmitLeaf(beside, md, null) === "a ![alt](i.png)X b",
    );
  }

  {
    // A code span's content counts and its backticks do not, so typing inside
    // one stays inside it -- and the emitter writes content raw, not escaped.
    const code = parse("a `x*y` b\n").blocks[0];
    modelInlineSplice(code, 4, 4, "*");
    check(`typing inside a code span stays inside it (${JSON.stringify(modelEmitLeaf(code, md, null))})`,
      modelEmitLeaf(code, md, null) === "a `x**y` b");
  }

  {
    // An empty block is the tree the fold leaves behind, and typing into it has
    // to make the leaf the parser never produced.
    const empty = parse("#\n").blocks[0];
    check("an empty heading's tree is empty rather than absent",
      Array.isArray(empty.inlines) && empty.inlines.length === 0);
    const offset = modelInlineSplice(empty, 0, 0, "Title");
    check(`typing into it produces a leaf (${JSON.stringify(modelEmitLeaf(empty, md, null))})`,
      modelEmitLeaf(empty, md, null) === "# Title" && offset === 5);

    // The find behind that space, and the property that actually matters.
    // markdown-it records an empty ATX heading's opener as `#` with nothing
    // after it, because nothing followed it -- so re-emitting with content gave
    // `#Title`, which CommonMark reads as a **paragraph**. Silent: the document
    // looks right on screen and the file has stopped holding a heading. So what
    // is asserted is not the bytes but that they still parse as what they were.
    const reparsed = md.parse(modelEmitLeaf(empty, md, null), {})[0];
    check(
      `and what it writes still parses as the heading it was (${reparsed.type} ${reparsed.tag})`,
      reparsed.type === "heading_open" && reparsed.tag === "h1",
    );

    // Both directions of the same rule: the separator is supplied when content
    // needs one and taken back when the content goes away.
    const emptied = parse("## Title\n").blocks[0];
    modelInlineSplice(emptied, 0, 5, "");
    const back = modelEmitLeaf(emptied, md, null);
    check(
      `emptying a heading does not leave the separator behind (${JSON.stringify(back)})`,
      back === "##" && md.parse(back, {})[0].tag === "h2",
    );

    // A setext heading's marker is underneath, so it never wants one.
    const setext = parse("Title\n=====\n").blocks[0];
    modelInlineSplice(setext, 5, 5, "!");
    check(
      `a setext heading is untouched by the rule (${JSON.stringify(modelEmitLeaf(setext, md, null))})`,
      modelEmitLeaf(setext, md, null) === "Title!\n=====",
    );
  }

  {
    // raw is cleared, so the emitter escapes what the model now holds rather
    // than handing back bytes that no longer describe it. The pair is the
    // point: an untouched neighbour keeps its own bytes.
    const doc = parse("plain text\n");
    const block = doc.blocks[0];
    modelInlineSplice(block, 5, 5, " *not emphasis*");
    const out = modelEmitLeaf(block, md, doc);
    check(
      `an edit re-escapes what it wrote (${JSON.stringify(out)})`,
      out.includes("\\*") && modelSerialise(doc, () => out).includes(out),
    );
  }

  {
    // U+00A0 at the boundary, once. TODO 1.4 closed by construction.
    check("a typed NBSP is normalised", modelNormaliseTyped("a b") === "a b");
    const block = parse("ab\n").blocks[0];
    modelInlineSplice(block, 1, 1, " ");
    check(`and never reaches the tree (${JSON.stringify(modelInlineText(block.inlines))})`,
      modelInlineText(block.inlines) === "a b");
  }

  {
    // A block whose content is source has no inline tree, and the splice says
    // so with a null rather than a 0 -- a caller has to refuse, not carry on.
    const fence = parse("```\nbody\n```\n").blocks[0];
    check(`a fence refuses rather than returning an offset (${fence.kind})`,
      modelInlineSplice(fence, 0, 0, "x") === null);
    const table = parse("| a |\n| --- |\n| 1 |\n").blocks[0];
    const row = table.children[0].children[0];
    check(`and so does a table row (${row.kind})`, modelInlineSplice(row, 0, 0, "x") === null);
  }

  {
    // And the thing every edit owes D1: the block is touched, its ancestors
    // with it, and no sibling is re-serialised.
    const doc = parse("- one\n- two\n- three\n");
    const list = doc.blocks[0];
    const second = list.children[1].children[0];
    modelInlineSplice(second, 3, 3, "!");
    const emitted = [];
    const out = modelSerialise(doc, (b) => { emitted.push(b.kind); return modelEmitLeaf(b, md, doc); });
    check(
      `editing one item rewrites exactly it (${JSON.stringify(out)}, ${emitted.length} emitter call)`,
      out === "- one\n- two!\n- three\n" && emitted.length === 1,
    );
    check("and the chain above it is cleared", list.source === null && list.children[1].source === null);
    check("while its siblings keep their own bytes",
      list.children[0].source === "- one" && list.children[2].source === "- three");
  }


  // The unfold, which is what makes an edited block render at all. Found by the
  // check page's divergence line on the first character ever typed into the
  // model core: modelRenderBlock goes through markdown-it's renderer over the
  // block's *tokens*, an edit changes the *tree*, and nothing put the two back
  // in step -- so the model held the new text and the DOM went on showing the
  // old one. The property is that unfolding an untouched tree gives the parser
  // its own tokens back, which is the fold run backwards.
  {
    let checked = 0;
    const wrong = [];
    for (const path of ORACLE_FILES) {
      for (const block of leavesOf(parse(repoFile(path)))) {
        if (!block.inlines || !block.inline) continue;
        const want = block.inline.children.filter((t) => !(t.type === "text" && t.content === ""));
        const got = modelInlineTokens(block.inlines);
        checked += 1;
        if (got.length !== want.length) { wrong.push(`${path} ${block.kind}#${block.id} ${got.length}≠${want.length}`); continue; }
        for (let i = 0; i < want.length; i++) {
          if (got[i].type !== want[i].type || got[i].content !== want[i].content) {
            wrong.push(`${path} ${block.kind}#${block.id} @${i} ${got[i].type}≠${want[i].type}`);
            break;
          }
        }
      }
    }
    check(
      `unfolding an untouched tree gives back the parser's own tokens (${checked} blocks)` +
        (wrong.length ? ` — ${wrong.length} did not: ${wrong.slice(0, 3).join(", ")}` : ""),
      checked > 400 && wrong.length === 0,
    );

    // And after an edit the token list carries the edit, which is the half the
    // renderer reads.
    const doc = parse("a **bold** c\n");
    const block = doc.blocks[0];
    modelInlineSplice(block, 6, 6, "X");
    const contents = block.inline.children.map((t) => t.content).filter((c) => c);
    check(
      `an edited block's tokens carry the edit (${JSON.stringify(contents)})`,
      contents.includes("boldX") && block.inline.children.some((t) => t.type === "strong_open") &&
        block.inline.children.some((t) => t.type === "strong_close"),
    );
  }

  // A range endpoint a browser normalised into the middle of an atom. Measured
  // on the check page: selecting an equation and typing over it handed the
  // handler a range whose end was inside the span, which clamped to the atom's
  // front edge and collapsed the range -- so the equation was not replaced, and
  // the typing landed beside it instead.
  {
    const el = (tag, kids, attrs = {}) => {
      const node = makeEl(tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      for (const kid of kids) node.appendChild(kid);
      return node;
    };
    const inner = makeText("$x = a*b*c$");
    const math = el("span", [inner], { "data-math": "" });
    const para = el("p", [makeText("a "), math, makeText(" b")]);
    check(
      `an endpoint inside an atom clamps to its start when asked for a start (${modelDomOffset(para, inner, 5, -1)})`,
      modelDomOffset(para, inner, 5, -1) === 2,
    );
    check(
      `and to its end when asked for an end (${modelDomOffset(para, inner, 5, 1)})`,
      modelDomOffset(para, inner, 5, 1) === 3,
    );
    check(
      "so a range over an atom stays a range rather than collapsing",
      modelDomOffset(para, inner, 0, -1) !== modelDomOffset(para, inner, 11, 1),
    );
    check(
      "and the default is the start, which is what a caret wants",
      modelDomOffset(para, inner, 5) === 2,
    );

    // The atom element itself as the range's container. Firefox describes a
    // Backspace after an equation as (span, 0) to (span, 1); both ends used to
    // count as the front edge, so the deletion was zero-wide and the caret
    // jumped before the equation instead of deleting it.
    check(
      `the atom's own offset 0 is its front edge (${modelDomOffset(para, math, 0, -1)})`,
      modelDomOffset(para, math, 0, -1) === 2,
    );
    check(
      `and its last offset its back edge, whichever side is asked (${modelDomOffset(para, math, 1, -1)})`,
      modelDomOffset(para, math, 1, -1) === 3 && modelDomOffset(para, math, 1, 1) === 3,
    );
    check(
      "so Firefox's range over an equation is one character wide, not zero",
      modelDomOffset(para, math, 1, 1) - modelDomOffset(para, math, 0, -1) === 1,
    );
  }

  // A space that would collapse is drawn as U+00A0 (found 2026-10-04). Under
  // `white-space: normal` a plain space at a line's edge or after another has
  // no caret position, and Blink and WebKit moved a caret put after one back
  // in front of it, so ` a b ` typed at a paragraph's end came out `ab   `.
  {
    const doc = { createElement: (tag) => makeEl(tag), createTextNode: makeText };
    const el = (tag, kids, attrs = {}) => {
      const node = makeEl(tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      for (const kid of kids) node.appendChild(kid);
      return node;
    };
    const drawn = (p) => JSON.stringify(modelDomText(p)).replace(/ /g, "_");
    const held = (...kids) => { const p = el("p", kids); modelHoldSpaces([p]); return p; };

    check(`a space ending a line is held (${drawn(held(makeText("a b ")))})`,
      drawn(held(makeText("a b "))) === '"a b_"');
    check(`one starting a line is held (${drawn(held(makeText(" a")))})`,
      drawn(held(makeText(" a"))) === '"_a"');
    check(`a run of spaces alternates, so a line can still wrap at it (${drawn(held(makeText("a   b")))})`,
      drawn(held(makeText("a   b"))) === '"a _ b"');
    check(`a space before a hard break is held (${drawn(held(makeText("a "), el("br", []), makeText("\nb")))})`,
      drawn(held(makeText("a "), el("br", []), makeText("\nb"))) === '"a_\\nb"');
    check(`the rule runs across marks (${drawn(held(makeText("a "), el("strong", [makeText(" b")])))})`,
      drawn(held(makeText("a "), el("strong", [makeText(" b")]))) === '"a _b"');
    const eq = () => el("span", [makeText("$x$")], { "data-math": "" });
    check(`a space after an equation ending the line is held (${drawn(held(makeText("Then "), eq(), makeText(" ")))})`,
      drawn(held(makeText("Then "), eq(), makeText(" "))) === '"Then ￼_"');
    const plain = makeText("an ordinary line of text");
    held(plain);
    check("and an ordinary line is untouched", plain.textContent === "an ordinary line of text");

    // A held space is visible, so an equation with one after it does not end
    // the line and gets no <br> stop between the two.
    const p = el("p", [makeText("Then "), eq(), makeText(" ")]);
    modelHoldSpaces([p]);
    modelPlaceStops([p], doc);
    check("an equation followed by a held space is not a line's end",
      !p.childNodes.some((n) => n.nodeType === 1 && n.tagName === "BR"));

    // And the render verify reads a held space as the space the model holds.
    const parsed = parse("Typed at the end \n");
    const block = parsed.blocks[0];
    modelInlineSplice(block, modelInlineText(block.inlines).length, modelInlineText(block.inlines).length, " ");
    const root = el("div", [el("p", [makeText(modelBlockText(block))], { "data-block": String(block.id) })]);
    root.querySelector = (sel) => root.childNodes.find((n) => sel.includes(`"${n.getAttribute("data-block")}"`)) || null;
    modelHoldSpaces(root.childNodes);
    check("the render verify reads a held space as a space",
      modelVerifyRender(root, parsed).problems.length === 0 && modelVerifyRender(root, parsed).compared === 1);
  }

  // Caret stops beside an equation at a line's edge (slice 7's step 2). Firefox
  // leaves no caret position beside an uneditable inline there, measured on
  // tests/caret-guard-check.html: a <br> behind gives the end back, and a
  // zero-width character in front gives the keyboard the start. Built by the
  // DOM builder and counted as nothing by every walk.
  {
    const doc = { createElement: (tag) => makeEl(tag), createTextNode: makeText };
    const el = (tag, kids, attrs = {}) => {
      const node = makeEl(tag);
      for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
      for (const kid of kids) node.appendChild(kid);
      return node;
    };
    const eq = () => el("span", [makeText("$x$")], { "data-math": "" });
    const shape = (p) => p.childNodes.map((n) =>
      n.nodeType === 3 ? JSON.stringify(n.textContent)
        : n.hasAttribute("data-filler") ? (n.tagName === "BR" ? "<br stop>" : "<stop>")
        : n.hasAttribute("data-math") ? "[eq]" : "<" + n.tagName.toLowerCase() + ">").join(" ");

    let p = el("p", [eq(), makeText(" mid "), eq()]);
    modelPlaceStops([p], doc);
    check(`an equation starting a line gets a stop in front, one ending it a <br> behind (${shape(p)})`,
      shape(p) === '<stop> [eq] " mid " [eq] <br stop>');

    p = el("p", [makeText("a "), eq(), makeText(" b")]);
    modelPlaceStops([p], doc);
    check(`an equation mid-line gets nothing (${shape(p)})`, shape(p) === '"a " [eq] " b"');
    check("but every equation's wrapper is uneditable, so a click beside one cannot land inside it",
      p.childNodes[1].getAttribute("contenteditable") === "false");

    // markdown-it renders a hard break as <br>\n, so an equation after one
    // starts a line, and one right before one already has its <br>.
    p = el("p", [makeText("a "), eq(), el("br", []), makeText("\n"), eq(), makeText(" b")]);
    modelPlaceStops([p], doc);
    check(`a hard break is a line's edge on both sides (${shape(p)})`,
      shape(p) === '"a " [eq] <br> "\\n" <stop> [eq] " b"');

    // Inside a mark, the stop goes beside the equation, inside the mark.
    const em = el("em", [eq()]);
    p = el("p", [em, makeText(" tail")]);
    modelPlaceStops([p], doc);
    check("an equation opening a line inside a mark gets its stop inside the mark",
      em.childNodes[0].hasAttribute("data-filler") && em.childNodes[1].hasAttribute("data-math"));

    // And the walks count a stop as nothing.
    p = el("p", [eq(), makeText(" ab "), eq()]);
    modelPlaceStops([p], doc);
    const stop = p.childNodes[0];
    check(`a stop adds nothing to the text the model compares against (${JSON.stringify(modelDomText(p))})`,
      modelDomText(p) === "\uFFFC ab \uFFFC");
    check("a position inside a stop is the position where it stands",
      modelDomOffset(p, stop.firstChild, 1) === 0 && modelDomOffset(p, stop, 1) === 0);
    check("and positions after it are not pushed along by it",
      modelDomOffset(p, p.childNodes[2], 2) === 3);
    const at0 = modelDomLocate(p, 0);
    check("a caret at a line's first offset goes inside the stop, after its character, where Firefox draws one",
      at0.node === stop.firstChild && at0.offset === 1);
    const at1 = modelDomLocate(p, 1);
    check("and offset 1 is still just after the equation",
      at1.node === p && at1.offset === 2);
  }

  // What a drag inside the document carries (slice 7's step 2): the markdown for
  // a range of one block, cut from the model rather than read off the clipboard,
  // after Firefox and Chrome both dropped an equation from a dragged selection.
  {
    const leaves = [];
    for (const path of ORACLE_FILES) {
      (function walk(b) { if (b.inlines) leaves.push(b); (b.children || []).forEach(walk); })({ children: parse(repoFile(path)).blocks });
    }
    const whole = leaves.filter((b) =>
      modelInlineSourceRange(b, 0, modelInlineText(b.inlines).length, md) === modelInlineSource(b.inlines, md));
    check(`the whole range of every inline-bearing leaf in the oracle is its own source (${whole.length}/${leaves.length})`,
      leaves.length > 0 && whole.length === leaves.length);

    const block = parse("Before $e^{i\\pi} + 1 = 0$ to **bold** after.\n").blocks[0];
    const sourceBefore = modelInlineSource(block.inlines, md);
    const moved = modelInlineSourceRange(block, 3, 11, md);
    check(`a range across an equation carries the equation (${JSON.stringify(moved)})`,
      moved === "ore $e^{i\\pi} + 1 = 0$ to");
    const marked = modelInlineSourceRange(block, 14, 16, md);
    check(`a range ending inside a mark carries the mark round what it took (${JSON.stringify(marked)})`,
      marked === "**ld**");
    check("and the block it was cut from is untouched",
      modelInlineSource(block.inlines, md) === sourceBefore && block.source !== null);
    check("a block with no inline tree carries nothing", modelInlineSourceRange({ inlines: null }, 0, 1, md) === null);
  }

  // Equations by typing (slice 7's step 10, on probation). Typed text is
  // literal, so these start from text spliced in the way a keystroke puts it
  // there, never from a parse — a parse would have made the equation already.
  {
    const typed = (text) => {
      const doc = parse("x\n");
      const block = doc.blocks[0];
      modelInlineSplice(block, 0, 1, text);
      return { doc, block };
    };
    const spans = (text) => modelMathCandidates(typed(text).block).map((c) => c.source);

    // Typed text is literal: a backtick in it is a character, so a typed
    // equation holding one still converts before a later typed backtick.
    check(`a typed equation holding a backtick is found before a later backtick (${JSON.stringify(spans("$a `b$ c`"))})`,
      JSON.stringify(spans("$a `b$ c`")) === JSON.stringify(["$a `b$"]));

    const { doc, block } = typed("Area $x^2$ here");
    check(`typed maths is literal until converted (${JSON.stringify(modelEmitLeaf(block, md, doc))})`,
      modelEmitLeaf(block, md, doc) === "Area \\$x^2$ here");
    const found = modelMathCandidates(block);
    check(`a typed span is found where the parser would find it (${JSON.stringify(found)})`,
      found.length === 1 && found[0].start === 5 && found[0].end === 10 && found[0].source === "$x^2$");
    const after = modelMathConvert(block, 5, 10, md);
    check(`converting it writes the equation (${JSON.stringify(modelEmitLeaf(block, md, doc))})`,
      modelEmitLeaf(block, md, doc) === "Area $x^2$ here" && after === 6);
    check("and it is one atom in the offset space",
      modelInlineText(block.inlines) === "Area ￼ here");
    const atom = block.inlines.find((node) => node.kind === "math");
    check("its token is the parser's, not one built by hand",
      !!atom && atom.token && atom.token.type === "math" && atom.token.content === "x^2" && atom.markup === "$");
    check(`and it renders as an equation (${JSON.stringify(modelRenderBlock(block, md))})`,
      modelRenderBlock(block, md).includes("<span data-math>$x^2$</span>"));
    const reread = parse(modelEmitLeaf(block, md, doc) + "\n").blocks[0].inlines;
    check("the bytes it writes reopen as the same equation",
      reread.some((node) => node.kind === "math" && node.content === "x^2"));

    check(`prices stay prose (${JSON.stringify(spans("it cost $5 and then $10"))})`,
      spans("it cost $5 and then $10").length === 0);
    check("an opening $ before a space is not one", spans("a $ b$ c").length === 0);
    check("an escaped dollar does not open one", spans("a \\$x$ c").length === 0);
    check("an empty $$ is not one", spans("a $$ b").length === 0);
    check("a closing $ followed by a digit is not one", spans("$5 and $1").length === 0);
    check("which is why the end of the text cannot decide: `$5 and $` is one until a digit arrives",
      spans("$5 and $").length === 1);
    check(`display maths is the same rule (${JSON.stringify(spans("$$a+b$$"))})`,
      spans("$$a+b$$").length === 1 && spans("$$a+b$$")[0] === "$$a+b$$");
    {
      const { doc: d, block: b } = typed("$$a+b$$");
      modelMathConvert(b, 0, 7, md);
      check("and converts to a display equation",
        modelEmitLeaf(b, md, d) === "$$a+b$$" && b.inlines[0].kind === "math" && b.inlines[0].markup === "$$");
    }
    check(`two spans in one run are both found (${JSON.stringify(spans("$a$ and $b$."))})`,
      spans("$a$ and $b$.").join("|") === "$a$|$b$");
    {
      const doc2 = parse("a **b** c\n");
      const b = doc2.blocks[0];
      modelInlineSplice(b, 3, 3, "$");
      modelInlineSplice(b, 6, 6, "$");
      check(`a span straddling a mark is not one (${JSON.stringify(modelEmitLeaf(b, md, doc2))})`,
        modelMathCandidates(b).length === 0);
    }
    {
      const { block: b } = typed("plain $x$ text");
      check("converting text that is not one equation refuses", modelMathConvert(b, 0, 9, md) === null);
      check("and leaves the block as it was", modelInlineText(b.inlines) === "plain $x$ text");
    }

    const shown = parse("A $x^2$ b\n");
    const sb = shown.blocks[0];
    check("revealing where there is no equation refuses", modelMathReveal(sb, 0, true) === null);
    const caret = modelMathReveal(sb, 2, true);
    check(`Backspace into an equation shows its source, caret before the closing $ (${caret})`,
      modelInlineText(sb.inlines) === "A $x^2$ b" && caret === 6);
    check("and that source is the same span again",
      modelMathCandidates(sb).map((c) => c.source).join("|") === "$x^2$");
    modelMathConvert(sb, 2, 7, md);
    check(`so leaving it re-forms the equation byte for byte (${JSON.stringify(modelEmitLeaf(sb, md, shown))})`,
      modelEmitLeaf(sb, md, shown) === "A $x^2$ b");
    const forward = modelMathReveal(parse("A $$y$$ b\n").blocks[0], 2, false);
    check(`Delete from the other side puts the caret after the opening delimiter (${forward})`, forward === 4);
  }

  // ------------------------------------------------------------- the metric

  // Slice 1b's step 6: the number the slice exists to move, asserted rather
  // than measured by hand once and quoted in a CHANGELOG entry. The cases above
  // say the mechanism works on the shapes we thought of; this says what it is
  // worth on the files this project is written in.
  //
  // "One block" is the unit an edit re-serialises, which is a leaf — see
  // `leavesOf` at the top of this file.
  const lineCount = (text) => text.split("\n").length;

  const metricFiles = ORACLE_FILES;
  const worst = metricFiles.map((path) => {
    const text = repoFile(path);
    const doc = parse(text);
    return {
      path,
      lines: lineCount(text),
      leaf: Math.max(...leavesOf(doc).map((b) => lineCount(b.source))),
      top: Math.max(...doc.blocks.map((b) => lineCount(b.source))),
    };
  });
  const share = (f) => (f.leaf / f.lines) * 100;
  const worstTodo = worst.find((f) => f.path === CORPUS.todo);

  check(
    `editing the worst block in corpus/todo.md rewrites ${worstTodo.leaf} of its ${worstTodo.lines} lines (${share(worstTodo).toFixed(1)}%)`,
    share(worstTodo) < 5,
  );
  // The guard on that number: it has to have moved because of sub-blocks, not
  // because the file got shorter or its lists got smaller. This is what the same
  // edit cost before slice 1b, and it is still sitting there in the model as a
  // top-level block — the difference is that nothing re-serialises it any more.
  check(
    `and its largest top-level block, which is what that cost before 1b, is still ${worstTodo.top} lines (${((worstTodo.top / worstTodo.lines) * 100).toFixed(0)}%)`,
    worstTodo.top / worstTodo.lines > 0.25,
  );
  check(
    "no file's worst edit is a tenth of it (" + worst.map((f) => `${f.path} ${share(f).toFixed(1)}%`).join(", ") + ")",
    worst.every((f) => share(f) < 10),
  );

  // And the exhaustive version of the single-bullet case above: every leaf in
  // those five files, edited one at a time, rewrites exactly its own bytes and
  // nothing else. It re-parses per leaf rather than reusing one model, because
  // `modelTouch` clears ancestors and a second measurement on the same document
  // would be measuring a document with an edit already in it.
  //
  // The sentinel shares no character with anything in any of the files, at
  // either end. One that did would let the common prefix run into the
  // replacement, so the region measured would be smaller than the block and the
  // check would weaken without failing.
  const SENTINEL = "☃EDITED☃";
  let leavesChecked = 0;
  const notExact = [];
  for (const path of metricFiles) {
    const text = repoFile(path);
    const total = leavesOf(parse(text)).length;
    for (let i = 0; i < total; i++) {
      const doc = parse(text);
      const leaf = leavesOf(doc)[i];
      // A gap read back from extra blank lines holds no bytes of its own to
      // rewrite — they are its separator — and editing one is checked on its
      // own, beside the parse that makes it (TODO 1.12).
      if (leaf.source === "") continue;
      // Nor does the blank `>` line before a gap inside a quote, which no edit
      // reaches — it renders nothing — and whose being blank is what the
      // joiner reads to write the gap after it.
      const after = leaf.parent && leaf.parent.children[leaf.parent.children.indexOf(leaf) + 1];
      if (leaf.kind === "gap" && after && after.kind === "paragraph" && after.source === "") continue;
      // Since stage 3's slice 4 an edit inside a table hands the emitter the
      // whole table, because a cell has no bytes of its own; whether the
      // emitter then writes back only the row is the table sweep's question,
      // at the end of this file, with the real emitter.
      let unit = leaf;
      while (unit.parent && unit.kind !== "table") unit = unit.parent;
      if (unit.kind !== "table") unit = leaf;
      const own = unit.source;
      modelTouch(leaf);
      const out = modelSerialise(doc, () => SENTINEL);
      let at = 0;
      while (at < text.length && text[at] === out[at]) at += 1;
      leavesChecked += 1;
      if (out !== text.slice(0, at) + SENTINEL + text.slice(at + own.length)) {
        notExact.push(`${path}: ${JSON.stringify(own.slice(0, 30))}`);
      }
    }
  }
  check(
    `every block in the oracle files, edited alone, rewrites exactly itself (${leavesChecked} of them)` +
      (notExact.length ? ` — ${notExact.length} did not: ${notExact.slice(0, 3).join(", ")}` : ""),
    leavesChecked > 600 && notExact.length === 0,
  );

  // ── Slice 4: structure ─────────────────────────────────────────────────────
  //
  // The edits that change how many blocks there are. **The property is D1 one
  // step further out**: stage 1 proved an edited block rewrites exactly itself,
  // and a split has to rewrite exactly the two blocks it made while handing
  // back every other line of the file.
  //
  // These drive the model rather than the input layer, which is the same split
  // slices 1 and 2 drew: what a keystroke *means* is model-input.js's and is
  // checked there against a stub, and what the model *does* is here, against
  // the real tree and the real oracle.

  const emit = (doc) => modelSerialise(doc, (block) => modelEmitLeaf(block, md, doc, 0));
  const itemsOf = (doc) => modelFlatten(doc).filter((block) => block.kind === "item");
  const textLeaves = (doc) => modelFlatten(doc).filter((block) => !block.children && block.kind !== "gap");
  const after = (src, act) => {
    const doc = parse(src);
    act(doc, textLeaves(doc), itemsOf(doc));
    return emit(doc);
  };

  {
    // Enter, case by case, and every one of these is a decision written down in
    // docs/REWRITE.md's slice 4 rather than whatever fell out.
    const cases = [
      ["a top-level paragraph splits into two", "one two\n", 3, (d, l) => modelInsertParagraph(d, l[0], 3, md), "one\n\ntwo\n"],
      ["a bullet splits into a bullet, not two paragraphs in one", "- one two\n- three\n", 3, (d, l) => modelInsertParagraph(d, l[0], 3, md), "- one\n- two\n- three\n"],
      ["a loose list stays loose", "- one two\n\n- three\n", 3, (d, l) => modelInsertParagraph(d, l[0], 3, md), "- one\n\n- two\n\n- three\n"],
      ["a quote is not an item, so it splits the paragraph inside it", "> one two\n", 3, (d, l) => modelInsertParagraph(d, l[0], 3, md), "> one\n>\n> two\n"],
      ["the end of a heading opens a paragraph, which is a gap before the next block", "# Title\n\nbody\n", 5, (d, l) => modelInsertParagraph(d, l[0], 5, md), "# Title\n\n\nbody\n"],
      ["the middle of a heading gives two headings of the same level", "## Title here\n", 5, (d, l) => modelInsertParagraph(d, l[0], 5, md), "## Title\n\n## here\n"],
      ["a mark the split landed inside is reopened on the far side", "a **one two** b\n", 6, (d, l) => modelInsertParagraph(d, l[0], 6, md), "a **one**\n\n**two** b\n"],
      ["a nested bullet splits its own list", "- top\n  - one two\n  - next\n", 3, (d, l) => modelInsertParagraph(d, l[1], 3, md), "- top\n  - one\n  - two\n  - next\n"],
      ["an indented paragraph keeps its indent on both halves", "   one two\n", 3, (d, l) => modelInsertParagraph(d, l[0], 3, md), "   one\n\n   two\n"],
      ["an ordered item takes the next number, and no sibling is renumbered", "1. one two\n2. three\n", 3, (d, l) => modelInsertParagraph(d, l[0], 3, md), "1. one\n2. two\n2. three\n"],
      ["a list written all-`1.` stays written all-`1.`", "1. one\n1. two three\n", 3, (d, l) => modelInsertParagraph(d, l[1], 3, md), "1. one\n1. two\n1. three\n"],
    ];
    for (const [label, src, offset, act, want] of cases) {
      const got = after(src, act);
      check(`${label} (${JSON.stringify(got)})`, got === want);
    }
  }

  {
    // **An empty paragraph between two others is a gap, and is written as one
    // more blank line** (TODO 1.12, D20). Until 2026-11-19 every empty block
    // wrote nothing, so a song typed with an extra Enter between its verses
    // was drawn with the gaps and saved without them. At either end of the
    // document it still costs nothing: a block at the very start has nothing
    // in front of it to be a gap after, and one at the end nothing behind.
    const end = after("one\n\ntwo\n", (d, l) => modelInsertParagraph(d, l[0], 3, md));
    const start = after("one\n\ntwo\n", (d, l) => modelInsertParagraph(d, l[0], 0, md));
    const last = after("one\n\ntwo\n", (d, l) => modelInsertParagraph(d, l[1], 3, md));
    check(`Enter at the end of a block, before another, writes a blank line (${JSON.stringify(end)})`, end === "one\n\n\ntwo\n");
    check(`Enter at the start of the document costs nothing (${JSON.stringify(start)})`, start === "one\n\ntwo\n");
    check(`and nor does Enter at the end of it (${JSON.stringify(last)})`, last === "one\n\ntwo\n");
    const two = after("one\n\ntwo\n", (d, l) => {
      const at = modelInsertParagraph(d, l[0], 3, md);
      modelInsertParagraph(d, at.block, 0, md);
    });
    check(`two empty paragraphs are two blank lines (${JSON.stringify(two)})`, two === "one\n\n\n\ntwo\n");
    const tight = after("# H\ntext\n", (d, l) => modelInsertParagraph(d, l[0], 1, md));
    check(`a gap after a block with no blank line under it still reads as one (${JSON.stringify(tight)})`, tight === "# H\n\n\ntext\n");

    // The song: every line ended with Enter, and an extra Enter between verses.
    const song = parse("");
    modelEnsureBlock(song, md);
    let at = { block: song.blocks[0], offset: 0 };
    for (const line of ["a", "b", "", "c", "d"]) {
      if (line) modelInlineSplice(at.block, at.offset, at.offset, line);
      if (line !== "d") at = modelInsertParagraph(song, at.block, line.length, md);
    }
    const sung = emit(song);
    check(`a song typed with an extra Enter between verses keeps the gap (${JSON.stringify(sung)})`,
      sung === "a\n\nb\n\n\nc\n\nd");

    // The typed shape and the shape stage 3's parse will build write the same
    // bytes: an Enter leaves the split block's old separator on the empty
    // paragraph, a parse will leave a single line end on it, and the gap is
    // written from the block before it either way. A gap's own line keeps the
    // whitespace a file gave it.
    const typed = parse("one\n\ntwo\n");
    const gapAt = modelInsertParagraph(typed, textLeaves(typed)[0], 3, md);
    const typedBytes = emit(typed);
    gapAt.block.separator = "\n";
    check("an empty paragraph made by Enter and one a parse would make write the same bytes", emit(typed) === typedBytes);
    gapAt.block.separator = "  \n";
    check("and a gap's line keeps the whitespace it came with", emit(typed) === "one\n\n  \ntwo\n");

    // A separator that already held two blank lines, from a file written that
    // way, comes out the same whichever side of it the Enter was pressed.
    const below = after("one\n\n\ntwo\n", (d, l) => modelInsertParagraph(d, l[0], 3, md));
    // `l[1]` is the empty paragraph the second blank line reads back as.
    const above = after("one\n\n\ntwo\n", (d, l) => modelInsertParagraph(d, l[2], 0, md));
    check(`Enter on either side of two blank lines writes the same bytes (${JSON.stringify([below, above])})`,
      below === above && below === "one\n\n\n\ntwo\n");
    // And a CRLF file gets its gap in CRLF — the whole file, since TODO 1.13.
    const crlf = after("# Title\r\n\r\nA.\r\n", (d, l) => modelInsertParagraph(d, l[1], 0, md));
    check(`a gap in a CRLF file is written with its line endings (${JSON.stringify(crlf)})`, crlf === "# Title\r\n\r\n\r\nA.\r\n");
  }

  {
    // ── A CRLF file (TODO 1.13) ─────────────────────────────────────────────
    //
    // `modelParse` records the file's commonest line ending as the document's
    // and holds the text as LF, and `modelSerialise` writes the document's
    // ending back. Until 2026-11-19 the model kept a CRLF file's bytes as they
    // were and composed every new line with `\n`, so an edit mixed the file's
    // endings — and the affix checks compared a source line ending in `\r`
    // against markdown-it's normalised content, so an edited last paragraph
    // threw and the save refused the document.
    //
    // `crlfOnly` is the property every case asserts: no bare `\n`, no lone `\r`.
    const crlfOnly = (text) => !/(^|[^\r])\n/.test(text) && !/\r(?!\n)/.test(text);
    const lf = (text) => text.replace(/\r\n/g, "\n");
    const cases = [
      ["Enter in the middle of a CRLF file", "# Title\r\n\r\nA B.\r\n\r\nC.\r\n", (d, l) => modelInsertParagraph(d, l[1], 1, md), "# Title\r\n\r\nA\r\n\r\nB.\r\n\r\nC.\r\n"],
      ["Enter at the end of a CRLF file's only paragraph", "A.\r\n", (d, l) => modelInsertParagraph(d, l[0], 2, md), "A.\r\n"],
      ["Enter at the end of a CRLF file's last paragraph", "A.\r\n\r\nB.\r\n", (d, l) => modelInsertParagraph(d, l[1], 2, md), "A.\r\n\r\nB.\r\n"],
      ["Enter in a CRLF bullet", "- one two\r\n- three\r\n", (d, l) => modelInsertParagraph(d, l[0], 3, md), "- one\r\n- two\r\n- three\r\n"],
      ["Backspace merging two CRLF paragraphs", "A.\r\n\r\nB.\r\n\r\nC.\r\n", (d, l) => modelMergeBlocks(d, l[0], l[1]), "A.B.\r\n\r\nC.\r\n"],
      ["an inline edit in a CRLF file's last paragraph", "# T\r\n\r\nA.\r\n", (d, l) => modelInlineSplice(l[1], 1, 1, " b"), "# T\r\n\r\nA b.\r\n"],
      ["a hard break typed into a CRLF paragraph", "one two\r\n", (d, l) => modelInsertBreak(l[0], 3, "  "), "one  \r\ntwo\r\n"],
      ["a fence edited as source in a CRLF file", "```\r\na\r\n```\r\n", (d, l) => modelSourceSplice(l[0], 1, 1, "\nb", md), "```\r\na\r\nb\r\n```\r\n"],
      ["a paste of several blocks into a CRLF file", "A B.\r\n", (d, l) => modelInsertBlocks(d, l[0], 1, parse("x\n\n```\ny\n```\n\nz").blocks), "Ax\r\n\r\n```\r\ny\r\n```\r\n\r\nz B.\r\n"],
      ["a CRLF fragment pasted into an LF file is written LF", "A B.\n", (d, l) => modelInsertBlocks(d, l[0], 1, parse("x\r\n\r\nz").blocks), "Ax\n\nz B.\n"],
      ["plain text pasted into a CRLF file", "A B.\r\n", (d, l) => modelInsertBlocks(d, l[0], 1, modelTextBlocks(d, md, "x\r\n\r\nz")), "Ax\r\n\r\nz B.\r\n"],
    ];
    for (const [label, src, act, want] of cases) {
      let got;
      try {
        got = after(src, act);
      } catch (error) {
        got = `threw: ${error.message}`;
      }
      const lfWant = src.includes("\r") ? crlfOnly(got) : !got.includes("\r");
      check(`${label} writes only its file's line endings (${JSON.stringify(got)})`, got === want && lfWant);
    }

    // The ending is the document's, sniffed once: the commonest wins, a tie
    // and a file with none are LF, and the model itself holds only LF.
    const eolOf = (src) => parse(src).eol;
    check("a CRLF file's line ending is CRLF", eolOf("a\r\n\r\nb\r\n") === "\r\n");
    check("an LF file's is LF, and so is a file with no line ending at all", eolOf("a\n\nb\n") === "\n" && eolOf("a") === "\n");
    check("a mixed file takes its commonest, and a tie is LF", eolOf("a\r\n\r\nb\n") === "\r\n" && eolOf("a\r\nb\n") === "\n");
    const held = parse("# T\r\n\r\n- a\r\n- b\r\n");
    check("a CRLF file is held as LF inside the model", modelFlatten(held).every((b) => !/\r/.test((b.source ?? "") + b.separator + (b.leading ?? ""))) && !/\r/.test(held.prefix));
    // A mixed file is written wholly in its commonest ending, edited or not —
    // the decision's cost, pinned so it is not mistaken for a regression.
    check("a mixed file comes back in its commonest line ending", modelSerialise(parse("a\r\n\r\nb\n")) === "a\r\n\r\nb\r\n");
    check("an old Mac file's lone CR is kept, and edited in it", modelSerialise(parse("a\r\rb\r")) === "a\r\rb\r" &&
      after("a b\r", (d, l) => modelInsertParagraph(d, l[0], 1, md)) === "a\r\rb\r");
    // An undo state is a fork, and a fork that lost the ending would turn the
    // file LF on the first undo.
    check("an undo state keeps the document's line ending", modelForkDocument(parse("a\r\n")).eol === "\r\n");

    // The oracle's sweep, in a CRLF file. `tests/fixtures/crlf.md` round-trips
    // byte for byte, and every text-bearing block in it, edited alone — an
    // inline edit, then Enter in the middle of it — writes the file the same
    // edit writes in that file's LF twin, with every line ending CRLF. The twin
    // is the measure rather than a hand-written answer, so this checks the line
    // endings and nothing else.
    const fixture = repoFile("tests/fixtures/crlf.md");
    check("the CRLF fixture is CRLF throughout, so this section is not vacuous", fixture.includes("\r\n") && crlfOnly(fixture));
    check("the CRLF fixture round-trips byte-identical", modelSerialise(parse(fixture)) === fixture);
    const twin = lf(fixture);
    const editable = textLeaves(parse(twin)).filter((b) => b.inlines);
    let swept = 0;
    const wrong = [];
    for (let i = 0; i < editable.length; i++) {
      for (const [name, act] of [
        ["edit", (d, b) => modelInlineSplice(b, 0, 0, "X")],
        ["Enter", (d, b) => modelInsertParagraph(d, b, Math.floor(modelInlineText(b.inlines).length / 2), md)],
      ]) {
        const run = (src) => {
          try {
            return after(src, (d) => act(d, textLeaves(d).filter((b) => b.inlines)[i]));
          } catch (error) {
            return `threw: ${error.message}`;
          }
        };
        const want = run(twin);
        const got = run(fixture);
        swept += 1;
        if (!(crlfOnly(got) && lf(got) === want)) wrong.push(`${name} ${i}: ${JSON.stringify(got.slice(0, 60))}`);
      }
    }
    check(`every text-bearing block in the CRLF fixture, edited alone and split by Enter, writes only CRLF (${swept} edits)` +
      (wrong.length ? ` — ${wrong.length} did not: ${wrong.slice(0, 3).join(", ")}` : ""),
      editable.length > 15 && wrong.length === 0);
  }

  {
    // **And a file's extra blank lines read back as empty paragraphs** (TODO
    // 1.12's stage 3): a gap saved is a gap shown when the file is reopened.
    const texts = (doc) => doc.blocks.map((b) => (b.inlines ? modelInlineText(b.inlines) : b.kind));
    const song = parse("a\n\nb\n\n\nc\n\nd\n");
    check(`a song reopened has its gap back, as an empty paragraph (${JSON.stringify(texts(song))})`,
      JSON.stringify(texts(song)) === JSON.stringify(["a", "b", "", "c", "d"]) &&
        song.blocks[2].kind === "paragraph" && song.blocks[2].source === "");
    const unused = () => { throw new Error("emitter asked"); };
    for (const src of ["a\n\nb\n\n\nc\n\nd\n", "one\n\n\n\ntwo\n", "one\n\n\n  \ntwo\n", "one\r\n\r\n\r\ntwo\r\n", "# H\n\n\n---\n\n\n- x\n"]) {
      let out;
      try { out = modelSerialise(parse(src), unused); } catch (error) { out = error.message; }
      check(`and the file comes back byte for byte without the emitter being asked (${JSON.stringify(src)})`, out === src);
    }
    const count = (src) => parse(src).blocks.filter((b) => b.kind === "paragraph" && b.source === "").length;
    check("two blank lines more are two empty paragraphs", count("one\n\n\n\ntwo\n") === 2);
    check("a line of spaces is a blank line, and is one of them", count("one\n\n\n  \ntwo\n") === 2);
    check("blank lines before the first block and after the last stay bytes",
      count("\n\n\none\n\n\n") === 0 && parse("\n\n\none\n\n\n").blocks.length === 1);
    check("and so do blank lines inside a list, where the file's rule writes no gap (TODO 1.12's list decision)",
      count("- a\n\n\n- b\n") === 0 &&
        modelFlatten(parse("- a\n\n\n- b\n")).every((b) => !(b.kind === "paragraph" && b.source === "")) &&
        modelFlatten(parse("- a\n\n\n  b\n")).every((b) => !(b.kind === "paragraph" && b.source === "")));

    // Every edit around one: each written as the screen shows it, and read
    // back as that. The gap's separator is an Enter's, so typing into it does
    // not leave the next block to be read as the same paragraph.
    const shape = (src) => texts(parse(src)).join("|");
    const edits = [
      ["typing into it", (d) => modelInlineSplice(d.blocks[1], 0, 0, "x"), "one\n\nx\n\ntwo\n", "one|x|two"],
      ["Enter in it", (d) => modelInsertParagraph(d, d.blocks[1], 0, md), "one\n\n\n\ntwo\n", "one|||two"],
      ["Enter at the end of the block before it", (d) => modelInsertParagraph(d, d.blocks[0], 3, md), "one\n\n\n\ntwo\n", "one|||two"],
      ["Enter at the start of the block after it", (d) => modelInsertParagraph(d, d.blocks[2], 0, md), "one\n\n\n\ntwo\n", "one|||two"],
      ["Backspace in it", (d) => modelPruneBlock(d, d.blocks[1]), "one\n\ntwo\n", "one|two"],
      ["Backspace at the start of the block after it", (d) => modelMergeBlocks(d, d.blocks[1], d.blocks[2]), "one\n\ntwo\n", "one|two"],
      ["Delete at the end of the block before it", (d) => modelMergeBlocks(d, d.blocks[0], d.blocks[1]), "one\n\ntwo\n", "one|two"],
    ];
    for (const [label, act, want, reads] of edits) {
      const d = parse("one\n\n\ntwo\n");
      act(d);
      const got = emit(d);
      check(`${label} writes ${JSON.stringify(want)} and reads back as it shows (${JSON.stringify(got)})`,
        got === want && shape(got) === reads);
    }
    // And in a CRLF file, which since task 1.13 the model holds as LF: every
    // one of those edits writes CRLF throughout and reads back as it shows.
    // Before the two tasks met, five of them did not — typing into the gap,
    // Enter at the start of the block after it and Backspace there mixed
    // endings, and Enter at the end of the block before it and Delete there
    // threw — while Enter in the gap and Backspace in it already held.
    for (const [label, act, want, reads] of edits) {
      const d = parse("one\r\n\r\n\r\ntwo\r\n");
      let got;
      try { act(d); got = emit(d); } catch (error) { got = error.message; }
      const crlf = want.replace(/\n/g, "\r\n");
      check(`${label}, in a CRLF file, writes ${JSON.stringify(crlf)} and reads back as it shows (${JSON.stringify(got)})`,
        got === crlf && shape(got) === reads);
    }
    // **A gap inside a quote is kept too** (stage 5's part a). Its blank line
    // is a `>` line, which the tiler hands back as a block of its own, so the
    // quote reads its extra ones back as empty paragraphs and writes an empty
    // paragraph between two of its blocks as one more. The same seven edits,
    // in a quote, a quote two deep and a quote inside a bullet, each written
    // as it shows and read back as that.
    const quoteTexts = (doc) => modelFlatten(doc).filter((b) => b.kind === "paragraph").map((b) => modelInlineText(b.inlines)).join("|");
    const quotes = [
      ["a quote", "> ", "> ", ">"],
      ["a quote two deep", "> > ", "> > ", "> >"],
      ["a quote inside a bullet", "- > ", "  > ", "  >"],
    ];
    // An Enter in a quote inside a bullet already writes a broken file without
    // any gap, on `main` before this part — `- > one\n\n- > x` for Enter and
    // a letter after `one` — so the edits that press Enter there are not this
    // part's to check. Found 2026-11-21, and recorded in the task file.
    const enterBreaks = new Set(["Enter in it", "Enter at the end of the block before it", "Enter at the start of the block after it"]);
    for (const [where, first, rest, blank] of quotes) {
      // Lines, each a paragraph's text or null for a blank `>` line.
      const file = (...lines) => lines.map((line, i) => (line === null ? blank : (i ? rest : first) + line)).join("\n") + "\n";
      const src = file("one", null, null, "two");
      const paras = (d) => modelFlatten(d).filter((b) => b.kind === "paragraph");
      let untouched;
      try { untouched = modelSerialise(parse(src), unused); } catch (error) { untouched = error.message; }
      check(`in ${where}, a file with an extra blank line comes back byte for byte without the emitter (${JSON.stringify(untouched)})`,
        untouched === src);
      check(`in ${where}, the extra blank line reads back as an empty paragraph (${quoteTexts(parse(src))})`,
        quoteTexts(parse(src)) === "one||two");
      const quoteEdits = [
        ["typing into it", (d) => modelInlineSplice(paras(d)[1], 0, 0, "x"), file("one", null, "x", null, "two"), "one|x|two"],
        ["Enter in it", (d) => modelInsertParagraph(d, paras(d)[1], 0, md), file("one", null, null, null, "two"), "one|||two"],
        ["Enter at the end of the block before it", (d) => modelInsertParagraph(d, paras(d)[0], 3, md), file("one", null, null, null, "two"), "one|||two"],
        ["Enter at the start of the block after it", (d) => modelInsertParagraph(d, paras(d)[2], 0, md), file("one", null, null, null, "two"), "one|||two"],
        ["Backspace in it", (d) => modelPruneBlock(d, paras(d)[1]), file("one", null, "two"), "one|two"],
        ["Backspace at the start of the block after it", (d) => modelMergeBlocks(d, paras(d)[1], paras(d)[2]), file("one", null, "two"), "one|two"],
        ["Delete at the end of the block before it", (d) => modelMergeBlocks(d, paras(d)[0], paras(d)[1]), file("one", null, "two"), "one|two"],
      ];
      for (const [label, act, want, reads] of quoteEdits) {
        if (where === "a quote inside a bullet" && enterBreaks.has(label)) continue;
        const d = parse(src);
        let got;
        try { act(d); got = emit(d); } catch (error) { got = error.message; }
        check(`in ${where}, ${label} writes ${JSON.stringify(want)} and reads back as it shows (${JSON.stringify(got)})`,
          got === want && quoteTexts(parse(got)) === reads);
      }
      // A gap typed with Enter, from a quote with none.
      if (where === "a quote inside a bullet") continue;
      const typed = parse(file("one", null, "two"));
      modelInsertParagraph(typed, paras(typed)[0], 3, md);
      check(`in ${where}, an Enter at the end of a paragraph writes the gap (${JSON.stringify(emit(typed))})`,
        emit(typed) === src && quoteTexts(parse(emit(typed))) === "one||two");
    }
    // In the app Enter on an empty paragraph in a quote leaves the quote (the
    // empty-item rules' twin), so it does that to a gap read from a file too.
    const leave = parse("> one\n>\n>\n> two\n\nafter\n");
    const gapIn = modelFlatten(leave).filter((b) => b.kind === "paragraph")[1];
    const left = modelQuoteKey(leave, gapIn, md, false);
    check(`Enter in a quote's gap read from a file leaves the quote, as in one Enter made (${JSON.stringify(emit(leave))})`,
      !!left && emit(leave) === "> one\n\n\n> two\n\nafter\n");

    // A paste carrying a gap: kept where it lands in a quote or at the top
    // level, and left out where it lands in a list item, which holds none.
    const pasteInto = (src) => {
      const d = parse(src);
      const into = modelFlatten(d).find((b) => b.kind === "paragraph");
      modelInsertBlocks(d, into, 1, parse("x\n\n\ny\n").blocks);
      return { out: emit(d), shown: quoteTexts(d), reopened: quoteTexts(parse(emit(d))) };
    };
    for (const [where, src, want] of [
      ["a quote", "> a\n>\n> b\n", "> ax\n>\n>\n> y\n>\n> b\n"],
      ["the top level", "a\n\nb\n", "ax\n\n\ny\n\nb\n"],
      ["a list item, which drops it", "- a\n- b\n", "- ax\n\n  y\n- b\n"],
    ]) {
      const got = pasteInto(src);
      check(`a pasted gap landing in ${where} writes ${JSON.stringify(want)}, and reopens as it shows (${JSON.stringify(got.out)})`,
        got.out === want && got.shown === got.reopened);
    }

    // The review's cases (2026-11-21), each an edit whose file did not reopen
    // as the screen showed it, or that threw. `holds` runs a sequence and
    // checks the file it writes reopens as the paragraphs on screen.
    const holds = (label, src, steps, want) => {
      const d = parse(src);
      let out;
      try { for (const step of steps) step(d); out = emit(d); } catch (error) { out = error.message; }
      const shown = quoteTexts(d);
      check(`${label}: writes ${JSON.stringify(want ?? "what it shows")}, and reopens as it shows (${JSON.stringify(out)}, shown ${shown})`,
        (want === undefined || out === want) && quoteTexts(parse(out)) === shown);
    };
    const ps = (d) => modelFlatten(d).filter((b) => b.kind === "paragraph");
    const wrapAll = (d) => modelToggleQuote(d, d.blocks.slice(0, 3), md);
    holds("Blockquote over a gap, then Backspace in it", "one\n\n\ntwo\n", [wrapAll, (d) => modelPruneBlock(d, ps(d)[1])], "> one\n>\n> two\n");
    holds("Blockquote over a gap, then Backspace at the start of the block after it", "one\n\n\ntwo\n",
      [wrapAll, (d) => modelMergeBlocks(d, ps(d)[1], ps(d)[2])], "> one\n>\n> two\n");
    holds("Blockquote over a gap, then Delete at the end of the block before it", "one\n\n\ntwo\n",
      [wrapAll, (d) => modelMergeBlocks(d, ps(d)[0], ps(d)[1])], "> one\n>\n> two\n");
    holds("a quote's first paragraph lifted out beside a gap, then Backspace in the gap", "> one\n>\n>\n> two\n",
      [(d) => modelQuoteKey(d, ps(d)[0], md, true), (d) => modelPruneBlock(d, ps(d)[1])]);
    holds("the same, then Delete at the end of the lifted paragraph", "> one\n>\n>\n> two\n",
      [(d) => modelQuoteKey(d, ps(d)[0], md, true), (d) => modelMergeBlocks(d, ps(d)[0], ps(d)[1])]);
    const lazyEnd = (d) => modelInsertParagraph(d, ps(d)[0], modelInlineText(ps(d)[0].inlines).length, md);
    holds("Enter after a lazy line in a quote", "> one\nlazy\n>\n> two\n", [lazyEnd]);
    holds("Enter and typing after a lazy line in a quote", "> one\nlazy\n>\n> two\n",
      [lazyEnd, (d) => modelInlineSplice(ps(d)[1], 0, 0, "x")], "> one\nlazy\n>\n> x\n>\n> two\n");
    holds("Enter at the start of a paragraph after a list in a quote", "> - a\n>\n> two\n",
      [(d) => modelInsertParagraph(d, ps(d)[1], 0, md)], "> - a\n>\n>\n> two\n");
    holds("Enter at the end of a paragraph before a list in a quote", "> one\n>\n> - a\n",
      [(d) => modelInsertParagraph(d, ps(d)[0], 3, md)], "> one\n>\n>\n> - a\n");
    holds("Enter at the end of a paragraph before a definition in a quote", "> one\n>\n> [r]: http://x\n>\n> two\n",
      [(d) => modelInsertParagraph(d, ps(d)[0], 3, md)], "> one\n>\n>\n> [r]: http://x\n>\n> two\n");
    holds("Enter at the start of a paragraph after a definition in a quote", "> one\n>\n> [r]: http://x\n>\n> two\n",
      [(d) => modelInsertParagraph(d, ps(d)[1], 0, md)], "> one\n>\n> [r]: http://x\n>\n>\n> two\n");
    for (const src of ["> - a\n>\n>\n> two\n", "> one\n>\n>\n> - a\n", "> one\n>\n> [r]: http://x\n>\n>\n> two\n",
      "> one\n>\n>\n> [r]: http://x\n>\n> two\n", "> - a\n>   - b\n>\n>\n> two\n", "> ```\n> x\n> ```\n>\n>\n> two\n"]) {
      let out;
      try { out = modelSerialise(parse(src), unused); } catch (error) { out = error.message; }
      const shown = quoteTexts(parse(src));
      check(`${JSON.stringify(src)} comes back byte for byte, and shows its gap (${shown})`, out === src && shown.split("|").includes(""));
    }

    // Enter just after a line break used to leave the first half ending in
    // it, which writes an empty last line: a blank line too many, reopening as
    // a gap. Found by the review's search on 2026-11-21, at the top level too.
    for (const [src, want] of [["start\nq\n", "start\n\nq\n"], ["> start\n> q\n", "> start\n>\n> q\n"], ["start  \nq\n", "start\n\nq\n"]]) {
      const d = parse(src);
      modelInsertParagraph(d, modelFlatten(d).find((b) => b.kind === "paragraph"), 6, md);
      check(`Enter just after a line break in ${JSON.stringify(src)} writes ${JSON.stringify(want)} (${JSON.stringify(emit(d))})`, emit(d) === want);
    }
    holds("taking out a paragraph between two blank lines of a quote", "> one\n>\n> two\n>\n> three\n",
      [(d) => modelMergeBlocks(d, ps(d)[0], ps(d)[1])], "> onetwo\n>\n> three\n");

    // The second review's cases (2026-11-21). A gap with no paragraph beside
    // it takes its chain from its own blank line, so typing into it stays in
    // the quote; a nested quote's trailing blank lines are its own, not a gap
    // of the quote around it.
    for (const [src, want] of [
      ["> [r]: http://x\n>\n>\n> ---\n", "> [r]: http://x\n>\n> z\n>\n> ---\n"],
      ["> ---\n>\n>\n> ---\n", "> ---\n>\n> z\n>\n> ---\n"],
      ["> # H\n>\n>\n> # J\n", "> # H\n>\n> z\n>\n> # J\n"],
      ["> > q\n>\n>\n> - a\n", "> > q\n>\n> z\n>\n> - a\n"],
      ["  > ---\n  >\n  >\n  > ---\n", "  > ---\n  >\n  > z\n  >\n  > ---\n"],
    ]) {
      const d = parse(src);
      const gapAt = ps(d).find((b) => modelInlineText(b.inlines) === "");
      if (gapAt) modelInlineSplice(gapAt, 0, 0, "z");
      check(`typing into a gap between two blocks of ${JSON.stringify(src)} stays in the quote (${JSON.stringify(gapAt ? emit(d) : "no gap read")})`,
        !!gapAt && emit(d) === want);
    }
    const nested = parse("> > q\n> >\n> >\n> ---\n");
    check("a nested quote's trailing blank lines are not read as a gap of the quote around it",
      ps(nested).every((b) => modelInlineText(b.inlines) !== ""));
    // The break at a split's cut: a soft break goes from either half, a hard
    // break from the end of the first and never from the start of the second.
    for (const [label, src, at, want] of [
      ["Enter just before a soft break", "start\nq\n", 5, "start\n\nq\n"],
      ["Enter at the start of a paragraph opening with a hard break", "\\\nb\n", 0, "\\\nb\n"],
      ["Enter between two hard breaks", "a\\\n\\\nb\n", 2, "a\n\n\\\nb\n"],
      ["Enter just after the soft break in a bullet", "- a\n  b\n", 2, "- a\n- b\n"],
    ]) {
      const d = parse(src);
      modelInsertParagraph(d, modelFlatten(d).find((b) => b.kind === "paragraph"), at, md);
      check(`${label} writes ${JSON.stringify(want)} (${JSON.stringify(emit(d))})`, emit(d) === want);
    }

    // **Which empty paragraphs are gaps is the joiner's answer** (part b):
    // `modelGapIds` collects what it writes, so the exports and the copy draw
    // a gap exactly where the file has one.
    const gapTexts = (src, edit) => {
      const d = parse(src);
      if (edit) edit(d);
      const ids = modelGapIds(d, md);
      return modelFlatten(d).filter((b) => b.kind === "paragraph" && modelInlineText(b.inlines) === "")
        .map((b) => (ids.has(b.id) ? "gap" : "none")).join(",");
    };
    check("a gap read from a file at the top level is one", gapTexts("a\n\n\nb\n") === "gap");
    check("and one in an untouched quote, which the joiner is asked about anyway", gapTexts("> a\n>\n>\n> b\n") === "gap");
    check("and one in a quote two deep", gapTexts("> > a\n> >\n> >\n> > b\n") === "gap");
    check("an empty paragraph at the end of the document is not",
      gapTexts("a\n", (d) => modelInsertParagraph(d, d.blocks[0], 1, md)) === "none");
    check("nor one at the start of a quote's end", gapTexts("> a\n\nb\n", (d) => modelInsertParagraph(d, ps(d)[0], 1, md)) === "none");
    check("nor one in a list item, which holds none",
      gapTexts("- a\n\n  b\n", (d) => modelInsertParagraph(d, ps(d)[0], 1, md)).split(",").every((x) => x === "none"));
    check("an Enter's gap between two blocks is one", gapTexts("a\n\nb\n", (d) => modelInsertParagraph(d, d.blocks[0], 1, md)) === "gap");
    check("two gaps are two", gapTexts("a\n\n\n\nb\n") === "gap,gap");
    check("a document with no model has none", modelGapIds(null, md).size === 0);

    // Part b's review (2026-11-21): the gaps `modelGapIds` reports are the
    // gaps a reopen of the written file finds.
    const gapCount = (d) => modelGapIds(d, md).size;
    const agrees = (label, src, steps, want) => {
      const d = parse(src);
      for (const step of steps) step(d);
      const out = emit(d);
      check(`${label}: reports ${gapCount(d)} gap(s) and the reopened file holds ${gapCount(parse(out))} (${JSON.stringify(out)})`,
        gapCount(d) === gapCount(parse(out)) && (want === undefined || out === want));
    };
    agrees("Enter at the end of a heading in a quote, then Enter in the paragraph it opened", "> # h\n>\n> p\n",
      [(d) => modelInsertParagraph(d, modelFlatten(d).find((b) => b.kind === "heading"), 1, md),
        (d) => modelInsertParagraph(d, ps(d)[0], 0, md)]);
    agrees("Enter at the end of a paragraph just before a nested quote", "> a\n> > b\n",
      [(d) => modelInsertParagraph(d, ps(d)[0], 1, md)], "> a\n>\n>\n> > b\n");
    agrees("a quote's list merged up into the paragraph above it", "> a\n>\n> - l\n> - m\n>\n> b\n",
      [(d) => modelMergeBlocks(d, ps(d)[0], ps(d)[1]), (d) => modelMergeBlocks(d, ps(d)[0], ps(d)[1])], "> alm\n>\n> b\n");
    agrees("two items of a quote's list merged", "> a\n>\n> - l\n> - m\n>\n> b\n",
      [(d) => modelMergeBlocks(d, ps(d)[1], ps(d)[2])], "> a\n>\n> - lm\n>\n> b\n");
    const heading = parse("> # h\n>\n> p\n");
    modelInsertParagraph(heading, modelFlatten(heading).find((b) => b.kind === "heading"), 1, md);
    modelInlineSplice(ps(heading)[0], 0, 0, "z");
    check(`and what is typed after a heading in a quote is written inside it (${JSON.stringify(emit(heading))})`,
      emit(heading) === "> # h\n>\n> z\n>\n> p\n");
    const refused = parse("a\n\n\nb\n\nc\n");
    refused.blocks[refused.blocks.length - 1].leadingAffix = null;
    modelTouch(refused.blocks[refused.blocks.length - 1]);
    check("a block the emitter refuses elsewhere does not take the gaps with it", gapCount(refused) === 1);
    {
      // The review's search, bounded: on documents built to put gaps beside
      // headings, lists, nested quotes and definitions inside quotes, every
      // sequence of Enters and merges reports the gaps its file reopens with.
      const sources = ["a\n\n\nb\n", "> a\n>\n>\n> b\n", "> > a\n> >\n> >\n> > b\n", "- x\n\n  > a\n  >\n  >\n  > b\n",
        "> a\n>\n> - l\n> - m\n>\n> b\n\n> c\n", "> a\n> > b\n> >\n> > c\n>\n> d\n", "> # h\n>\n> p\n>\n> ```\n> code\n> ```\n",
        "> one\n>\n> [r]: http://x\n>\n>\n> two\n"];
      let seed = 11;
      const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed % n; };
      let runs = 0;
      const wrong = [];
      for (const src of sources) {
        for (let t = 0; t < 60; t++) {
          const d = parse(src);
          const log = [];
          for (let step = 1 + rnd(4); step > 0; step--) {
            const leaves = modelFlatten(d).filter((b) => !b.children && b.inlines && b.kind !== "cell");
            const b = leaves[rnd(leaves.length)];
            const len = modelInlineText(b.inlines).length;
            const i = leaves.indexOf(b);
            if (rnd(3) < 2) { const at = rnd(2) ? len : rnd(len + 1); modelInsertParagraph(d, b, at, md); log.push(`E${i}@${at}`); }
            else if (i > 0) { modelMergeBlocks(d, leaves[i - 1], b); log.push(`M${i}`); }
          }
          runs++;
          let out;
          try { out = emit(d); } catch (error) { continue; }
          if (gapCount(d) !== gapCount(parse(out))) wrong.push(`${JSON.stringify(src)} ${log.join(" ")}`);
        }
      }
      check(`every one of ${runs} random edit sequences in quotes reports the gaps its file reopens with` +
        (wrong.length ? ` — ${wrong.length} did not: ${wrong.slice(0, 2).join(" | ")}` : ""), wrong.length === 0);
    }

    const spaced = "> one\n>  \n>\t\n> two\n";
    let spacedOut;
    try { spacedOut = modelSerialise(parse(spaced), unused); } catch (error) { spacedOut = error.message; }
    check(`a quote's blank lines keep their own spelling (${JSON.stringify(spacedOut)})`, spacedOut === spaced);
    const spacedTyped = parse(spaced);
    modelInlineSplice(modelFlatten(spacedTyped).filter((b) => b.kind === "paragraph")[1], 0, 0, "x");
    check(`and typing into the gap keeps the first one's (${JSON.stringify(emit(spacedTyped))})`,
      emit(spacedTyped) === "> one\n>  \n> x\n>\t\n> two\n");
    check("a quote's blank lines at its very end are not read as gaps, having nothing after them",
      quoteTexts(parse("> one\n>\n>\n\nafter\n")) === "one|after");
    check("nor are a quote's in a CRLF file read any differently",
      quoteTexts(parse("> one\r\n>\r\n>\r\n> two\r\n")) === "one||two" &&
        modelSerialise(parse("> one\r\n>\r\n>\r\n> two\r\n"), unused) === "> one\r\n>\r\n>\r\n> two\r\n");

    const kept = parse("one\n\n\n  \ntwo\n");
    modelInlineSplice(kept.blocks[1], 0, 0, "x");
    check(`typing into the first of two keeps the second's line as written (${JSON.stringify(emit(kept))})`,
      emit(kept) === "one\n\nx\n\n  \ntwo\n");
    const held = parse("one\n\n\ntwo\n");
    const state = modelForkDocument(held);
    modelInlineSplice(held.blocks[1], 0, 0, "x");
    check("an undo state forked before typing into one still writes the gap", emit(state) === "one\n\n\ntwo\n");

    // The shape check reads what it serialises back through the parse, which
    // now makes a gap's blank line a block: an Enter that leaves a quote, with
    // a block after it, puts an empty paragraph between two others, and the
    // check must still agree. The Playwright quote spec found this one.
    const leaving = parse("> One\n\nAfter\n");
    const split = modelInsertParagraph(leaving, modelFlatten(leaving).find((b) => b.kind === "paragraph"), 3, md);
    const out = modelQuoteKey(leaving, split.block, md, false);
    check(`Enter on an empty last line of a quote leaves it, and the shape check agrees (${JSON.stringify(emit(leaving))})`,
      !!out && modelSettleShape(leaving, out.block, md) && emit(leaving) === "> One\n\n\nAfter\n");

    // A list or a quote made over a selection covering a gap drops the gaps
    // between the blocks it formats and leaves the ones at its edges where
    // they are; and a paragraph made a bullet beside a list across a gap
    // joins that list (TODO 1.12, both decided by the user on 2026-11-19).
    // Markdown can keep neither gap, so either way what is drawn is what the
    // file reopens as.
    const reopen = (d) => {
      const out = emit(d);
      const again = parse(out);
      return { out, same: modelRenderDocument(again, md) === modelRenderDocument(d, md) };
    };
    const formats = [
      ["a bullet list over one, a gap and two", "one\n\n\ntwo\n", (d) => modelWrapList(d, d.blocks.slice(0, 3), false, md), "- one\n- two\n"],
      ["a numbered list over the same", "one\n\n\ntwo\n", (d) => modelWrapList(d, d.blocks.slice(0, 3), true, md), "1. one\n2. two\n"],
      ["a blockquote over the same, which keeps the gap since stage 5", "one\n\n\ntwo\n", (d) => modelToggleQuote(d, d.blocks.slice(0, 3), md), "> one\n>\n>\n> two\n"],
      ["a blockquote over one and the gap after it, which stays", "one\n\n\ntwo\n", (d) => modelToggleQuote(d, d.blocks.slice(0, 2), md), "> one\n\n\ntwo\n"],
      ["a bullet over a paragraph a gap below a bullet list", "- a\n\n\nb\n", (d) => modelWrapList(d, [d.blocks[2]], false, md), "- a\n- b\n"],
      ["a number over a paragraph a gap below a numbered list", "1. a\n2. x\n\n\nb\n", (d) => modelWrapList(d, [d.blocks[2]], true, md), "1. a\n2. x\n3. b\n"],
      ["a bullet over a paragraph a gap above a bullet list", "b\n\n\n- c\n", (d) => modelWrapList(d, [d.blocks[0]], false, md), "- b\n- c\n"],
    ];
    for (const [label, src, act, want] of formats) {
      const d = parse(src);
      const made = act(d);
      const { out, same } = made ? reopen(d) : { out: "refused", same: false };
      check(`${label} writes ${JSON.stringify(want)}, and reopens as drawn (${JSON.stringify(out)})`, out === want && same);
    }
    const typedGap = parse("- a\n\nb\n");
    modelInsertParagraph(typedGap, typedGap.blocks[1], 0, md);
    const typedWrapped = modelWrapList(typedGap, [typedGap.blocks[2]], false, md);
    check(`and the same with the gap made by Enter (${JSON.stringify(typedWrapped && emit(typedGap))})`,
      !!typedWrapped && emit(typedGap) === "- a\n- b\n");
    const lone = parse("one\n\n\ntwo\n");
    check("a gap selected on its own is still refused a list", !modelWrapList(lone, [lone.blocks[1]], false, md) ||
      !modelSettleLists(lone, lone.blocks.find((b) => b.kind === "list"), md));
    const apart = parse("- a\n\n\n* b\n");
    check("two lists with different bullets keep their gap, as the file has it",
      apart.blocks.map((b) => b.kind).join() === "list,paragraph,list");

    // A quote holding two blank lines unwraps into a gap, rather than being
    // refused for handing back a block it did not hold.
    const quote = parse("> a\n>\n>\n> b\n");
    const unwrapped = modelToggleQuote(quote, modelFlatten(quote).filter((b) => b.kind === "paragraph"), md);
    check(`a quote holding two blank lines unwraps into a gap (${JSON.stringify(unwrapped && emit(quote))})`,
      !!unwrapped && emit(quote) === "a\n\n\nb\n" && texts(parse(emit(quote))).join("|") === "a||b");
  }

  {
    // A new break asks the document, an existing one does not -- the two halves
    // of TODO 2.3's residue, answered from opposite directions.
    const spaces = after("one two\n", (d, l) => modelInsertBreak(l[0], 3, "  "));
    const slash = after("one two\n", (d, l) => modelInsertBreak(l[0], 3, "\\"));
    check(`a new hard break takes the two-space spelling when the document does (${JSON.stringify(spaces)})`, spaces === "one  \ntwo\n");
    check(`and the backslash when it does (${JSON.stringify(slash)})`, slash === "one\\\ntwo\n");
  }

  {
    // Merges, and what the unwinding is for: a list holding no items renders to
    // an empty `<ul>` the caret can sit inside, which is a document that looks
    // broken rather than one that is.
    const cases = [
      ["two paragraphs join", "one\n\ntwo\n", "onetwo\n"],
      ["two bullets join into one", "- one\n- two\n", "- onetwo\n"],
      ["a list emptied by the merge goes with it", "para\n\n- one\n", "paraone\n"],
      ["and so does one merged across a container boundary", "- one\n\npara\n", "- onepara\n"],
    ];
    for (const [label, src, want] of cases) {
      const got = after(src, (d, l) => modelMergeBlocks(d, l[0], l[1]));
      check(`${label} (${JSON.stringify(got)})`, got === want);
    }
    const doc = parse("one\n\n```\nx\n```\n");
    const leaves = textLeaves(doc);
    check("a merge into a block with no inline tree refuses", modelMergeBlocks(doc, leaves[0], leaves[1]) === null);
    check("and leaves the document alone", emit(doc) === "one\n\n```\nx\n```\n");
  }

  {
    // Tab and Shift+Tab as model rules, which is what retired the
    // list-indent-check page. The tab case is 1b's step 5
    // one layer along: the same column in different bytes is a file the author
    // did not write.
    const cases = [
      ["Tab nests an item under the one before it", "- one\n- two\n- three\n", (d, l, i) => modelIndentItem(d, i[1]), "- one\n  - two\n- three\n"],
      ["two Tabs in a row give one nested list, not two", "- one\n- two\n- three\n", (d, l, i) => { modelIndentItem(d, i[1]); modelIndentItem(d, itemsOf(d)[2]); }, "- one\n  - two\n  - three\n"],
      ["a first item cannot nest under nothing", "- one\n- two\n", (d, l, i) => modelIndentItem(d, i[0]), "- one\n- two\n"],
      ["Shift+Tab moves an item out one level", "- one\n  - two\n", (d, l, i) => modelOutdentItem(d, i[1]), "- one\n- two\n"],
      ["its followers come with it, nested under it and in order", "- one\n  - two\n  - three\n  - four\n", (d, l, i) => modelOutdentItem(d, i[1]), "- one\n- two\n  - three\n  - four\n"],
      ["a top-level item has nowhere to outdent to", "- one\n- two\n", (d, l, i) => modelOutdentItem(d, i[1]), "- one\n- two\n"],
      ["a tab-indented list outdents in its own bytes", "- one\n\t- two\n", (d, l, i) => modelOutdentItem(d, i[1]), "- one\n- two\n"],
      ["a new nested ordered list starts again at one", "1. one\n2. two\n3. three\n", (d, l, i) => modelIndentItem(d, i[1]), "1. one\n   1. two\n3. three\n"],
    ];
    for (const [label, src, act, want] of cases) {
      const got = after(src, act);
      check(`${label} (${JSON.stringify(got)})`, got === want);
    }
  }

  {
    // The empty-item rules, which are app.js's keydown handler with the engine
    // taken out. That handler is the specification because it is what users
    // have; what changes is that there is no DOM surgery left to watch.
    const cases = [
      ["a nested empty item outdents rather than leaving the list", "- one\n  - two\n  -\n", 2, false, "- one\n  - two\n-\n"],
      ["a top-level empty item leaves the list, splitting it at the caret, and the paragraph it leaves is a gap", "- one\n-\n- three\n", 1, false, "- one\n\n\n- three\n"],
      ["Backspace with a bullet above just removes the item", "- one\n-\n", 1, true, "- one\n"],
      ["Backspace on a first item puts the paragraph before the list", "-\n- two\n", 0, true, "- two\n"],
    ];
    for (const [label, src, index, backspace, want] of cases) {
      const got = after(src, (d, l, i) => modelEmptyItemKey(d, i[index], md, backspace));
      check(`${label} (${JSON.stringify(got)})`, got === want);
    }
  }

  {
    // Slice 4's second text space: a fence and an indented code block are edited
    // as source, and the per-line prefix the file put in front of the body is
    // put back — read off the block's own bytes, since there is nothing
    // recorded for a block with no inline token.
    const cases = [
      ["a fence body is edited in place", "```js\nconst x = 1;\n```\n", (l) => modelSourceSplice(l[0], 6, 7, "y", md), "```js\nconst y = 1;\n```\n"],
      ["a fence inside a quote keeps its chain", "> ```js\n> a\n> ```\n", (l) => modelSourceSplice(l[0], 1, 1, "bc", md), "> ```js\n> abc\n> ```\n"],
      ["a fence inside a bullet keeps its indent", "- text\n\n  ```js\n  a\n  ```\n", (l) => modelSourceSplice(l.find(modelBearsSource), 1, 1, "bc", md), "- text\n\n  ```js\n  abc\n  ```\n"],
      ["an indented code block is the same rule with no fence lines", "    a = 1\n    b = 2\n", (l) => modelSourceSplice(l[0], 0, 1, "z", md), "    z = 1\n    b = 2\n"],
      ["a line the edit added takes the last prefix recorded", "```\na\n```\n", (l) => modelSourceSplice(l[0], 1, 1, "\nb", md), "```\na\nb\n```\n"],
    ];
    for (const [label, src, act, want] of cases) {
      const got = after(src, (d, l) => act(l));
      check(`${label} (${JSON.stringify(got)})`, got === want);
    }
    const doc = parse("one\n");
    check("a paragraph is not edited as source", modelSourceSplice(textLeaves(doc)[0], 0, 0, "x", md) === null);
  }

  {
    // Lines typed into a code block stay in it, whatever holds it
    // (tasks/code-block-lines-and-tab.md): each way of adding one, in each kind
    // of block, is written and read back.
    const blocks = {
      "an indented code block": "p\n\n    a\n    b\n\nq\n",
      "one of a single line": "p\n\n    a\n\nq\n",
      "one indented by a tab": "p\n\n\ta\n\nq\n",
      "one in a quote": "> p\n>\n>     a\n>     b\n>\n> q\n",
      "one in an item": "- p\n\n      a\n\n  q\n",
      "one opening an item": "-     a\n      b\n",
      "one with a blank line": "p\n\n    a\n\n    b\n\nq\n",
      "a fence": "```\na\nb\n```\n",
      "an empty fence in a quote": "> ```\n> ```\n",
      "an empty fence in an item": "- p\n\n  ```\n  ```\n",
      "a fence in a quote with a blank line": "> ```\n> a\n>\n> ```\n",
      "a fence opening an item": "1. ```\n   a\n   ```\n",
      "a fence nobody closed": "- ```\n  a\n",
      "a longer fence with a shorter one in it": "````\n```\n````\n",
      // Code that starts inside a tab, so no line's bytes end in its content.
      "one of two tabs in an item": "- p\n\n\t\t{\n\t\t  x\n\t\t}\n",
      "one of two tabs in a numbered item": "1. p\n\n\t\ta\n\t\tb\n",
      "one of two tabs in a quote": "> p\n>\n>\t\ta\n",
      "one of two tabs opening an item": "-\t\ta\n\t\tb\n",
      "a fence the file ends inside": "```\na",
      "an empty one": "```",
      "one in a quote that ends inside it": "> ```\n> a",
      "a fence nobody closed with blank lines after it": "```\na\n\n\n",
      "one in an item with a paragraph after": "- ```\n  a\n\nq\n",
      "one ending in what looks like a closing line": "```\na\n    ```\n",
      "a closed fence in a file with no last newline": "```\na\n```",
    };
    // Each keystroke is `[offset, text]`, null standing for the caret.
    const ways = {
      "a letter typed": () => [[0, "x"]],
      "Enter and a letter at its start": () => [[0, "\n"], [0, "x"]],
      "Enter twice and a letter after its first line": (body) => [[body.replace(/\n+$/, "").search(/\n|$/), "\n"], [null, "\n"], [null, "x"]],
      "Enter and a letter at its end": (body) => [[body.replace(/\n+$/, "").length, "\n"], [null, "x"]],
      "lines put in": (body) => [[body.replace(/\n+$/, "").length, "\nx\n\ny"]],
    };
    for (const [name, src] of Object.entries(blocks)) {
      for (const [way, keys] of Object.entries(ways)) {
        const doc = parse(src);
        const block = modelFlatten(doc).find(modelBearsSource);
        let caret = 0;
        for (const [at, text] of keys(modelSourceText(block))) {
          const offset = Math.min(at === null ? caret : at, modelSourceText(block).length);
          caret = modelSourceSplice(block, offset, offset, text, md);
        }
        const out = modelDocumentMarkdown(doc, md);
        check(`${way} in ${name} reads back (${JSON.stringify(out)})`, modelVerifyWrite(doc, md, out) === null);
      }
    }
    const typed = (src, ...edits) => after(src, (d) => {
      const block = modelFlatten(d).find(modelBearsSource);
      for (const [from, to, text] of edits) modelSourceSplice(block, from, to, text, md);
    });
    const lines = [
      ["a line keeps its own prefix when one is added above it", "> ```\n> a\n>b\n> ```\n", [[1, 1, "\nx"]], "> ```\n> a\n> x\n>b\n> ```\n"],
      ["and when one above it goes", "> ```\n> a\n> b\n>c\n> ```\n", [[1, 3, ""]], "> ```\n> a\n>c\n> ```\n"],
      ["a code block emptied in a quote and typed in again keeps its place", "> p\n>\n>     a\n", [[0, 1, ""], [0, 0, "x"]], "> p\n>\n>     x\n"],
      ["a blank line at its end is not written", "    a\n\nq\n", [[1, 1, "\n"]], "    a\n\nq\n"],
      ["nor one at its start, and the lines after keep their prefixes", "p\n\n    a\n\tb\n", [[0, 0, "\n"], [2, 2, "x"]], "p\n\n    ax\n\tb\n"],
      ["a short line in two tabs is written once", "- p\n\n\t\tls\n", [[0, 0, "x"]], "- p\n\n      x  ls\n"],
      ["and the lines beside it keep their tabs", "- p\n\n\t\ta\n\t\tb\n", [[2, 2, "x"]], "- p\n\n        xa\n\t\tb\n"],
      ["a marker is kept when its line is emptied and typed in", "> -     a\n", [[0, 1, ""], [0, 0, "x"]], "> -     x\n"],
      ["blank lines after an unclosed fence are not doubled", "- ```\n  a\n\nq\n", [[1, 1, "b"]], "- ```\n  ab\n\nq\n"],
      ["a fence nobody closed holds each line once", "```\na\n", [[1, 1, "b"]], "```\nab\n"],
    ];
    for (const [label, src, edits, want] of lines) {
      const got = typed(src, ...edits);
      check(`${label} (${JSON.stringify(got)})`, got === want);
    }
    const edge = parse("p\n\n    a\n\nq\n");
    modelSourceSplice(modelFlatten(edge).find(modelBearsSource), 1, 1, "\n", md);
    check("a blank line at an indented code block's end raises no save warning",
      modelWriteFirstDifference(edge, md, modelDocumentMarkdown(edge, md)) === null);
    const inner = parse("p\n\n    a\n\n    b\n");
    check("a blank line lost from inside one does",
      modelWriteFirstDifference(inner, md, "p\n\n    a\n    b\n") !== null);

    const indents = [
      ["Tab at a caret goes in there", "```\nab\n```\n", 1, 1, false, "```\na    b\n```\n", { from: 5, to: 5 }],
      ["as a tab where the block has them", "```\na\n\tb\n```\n", 0, 0, false, "```\n\ta\n\tb\n```\n", { from: 1, to: 1 }],
      ["as two spaces where it has those", "```\na\n  b\n    c\n```\n", 0, 0, false, "```\n  a\n  b\n    c\n```\n", { from: 2, to: 2 }],
      ["Tab over lines indents each and passes a blank one", "```\na\n\nb\nc\n```\n", 0, 4, false, "```\n    a\n\n    b\nc\n```\n", { from: 0, to: 12 }],
      ["a line only reached is not indented", "```\na\nb\n```\n", 0, 2, false, "```\n    a\nb\n```\n", { from: 0, to: 6 }],
      ["Shift+Tab takes one off from anywhere in the line", "```\n        ab\n```\n", 9, 9, true, "```\n    ab\n```\n", { from: 5, to: 5 }],
      ["a caret inside the indent stops at the line's start", "```\n    ab\n```\n", 2, 2, true, "```\nab\n```\n", { from: 0, to: 0 }],
      ["a short indent goes whole", "```\n ab\n```\n", 3, 3, true, "```\nab\n```\n", { from: 2, to: 2 }],
      ["Shift+Tab with none to take does nothing", "```\nab\n```\n", 1, 1, true, "```\nab\n```\n", null],
      ["in a quote the prefix stays", "> ```\n> a\n> ```\n", 0, 0, false, "> ```\n>     a\n> ```\n", { from: 4, to: 4 }],
    ];
    for (const [label, src, from, to, outdent, want, sel] of indents) {
      let range;
      const got = after(src, (d) => { range = modelIndentSource(modelFlatten(d).find(modelBearsSource), from, to, outdent, md); });
      check(`${label} (${JSON.stringify([got, range])})`, got === want && JSON.stringify(range) === JSON.stringify(sel));
    }
  }

  {
    // The `contenteditable="false"` trap, closed by construction and for free:
    // an empty block emits nothing and takes the separator before it with it,
    // so the guard costs no bytes at all.
    const table = parse("| a | b |\n| - | - |\n");
    check("a table as the last block gets a paragraph after it", !!modelEnsureBlock(table, md));
    check("and the file is byte for byte what it was", emit(table) === "| a | b |\n| - | - |\n");
    const prose = parse("hello\n");
    check("a document already ending in something editable gets nothing", modelEnsureBlock(prose, md) === null);
    const empty = parse("");
    modelEnsureBlock(empty, md);
    check("and an empty document gets one empty paragraph to type into", empty.blocks.length === 1);
  }

  {
    // **A leaf the model created must survive the trip to the renderer**, and
    // this is the check that was missing. `modelInsertBreak` builds a hardbreak
    // node with `token: null` — correctly, since there is no parse behind it —
    // and `modelInlineTokens` dropped it, so Shift+Enter put a newline in the
    // model and no `<br>` on screen. The *markdown* was right the whole time,
    // because the emitter composes from the tree and the node carries its own
    // `raw`, which is exactly why every check in this suite passed. Found in
    // Gecko on 2026-09-21 by a human at front/input-check.html.
    const doc = parse("one two three\n");
    const block = textLeaves(doc)[0];
    modelInsertBreak(block, 7, "  ");
    const html = modelRenderBlock(block, md);
    check(`a hard break the model inserted renders a <br> (${JSON.stringify(html)})`, html.includes("<br>"));
    check("and the block's rendering still carries the text either side of it",
      html.includes("one two") && html.includes("three"));
    check(`and the markdown spells it the way it was asked to (${JSON.stringify(emit(doc))})`,
      emit(doc) === "one two  \nthree\n");
  }

  {
    // The general form of the same bug, which is what makes it a check rather
    // than a regression test: **no leaf is silently dropped on the way to the
    // renderer**. A node the model builds has no `token`, so the sweep strips
    // every token off first — that is precisely the state `modelInsertBreak`,
    // `modelTextNode` and slice 7's format commands leave a node in.
    let leaves = 0;
    const lost = new Set();
    const loud = new Set();
    for (const path of ORACLE_FILES) {
      for (const leaf of leavesOf(parse(repoFile(path)))) {
        if (!leaf.inlines) continue;
        for (const node of modelInlineLeaves(leaf.inlines)) {
          node.token = null;
          leaves += 1;
          try {
            if (!modelInlineTokens([node]).length) lost.add(node.kind);
          } catch {
            loud.add(node.kind);
          }
        }
      }
    }
    check(
      `no leaf ever vanishes on the way to the renderer (${leaves} leaves, ` +
        `${loud.size ? [...loud].sort().join(" and ") + " refuse loudly" : "none refuse"})` +
        (lost.size ? ` — dropped silently: ${[...lost].join(", ")}` : ""),
      leaves > 1000 && lost.size === 0,
    );
    // The complement, and the reason the sweep above is not simply "every kind
    // renders": an atom's rendering *is* its token — an image's src, alt and
    // title, an equation's delimiters and TeX — so there is no honest way to
    // synthesise one, and a command that creates one has to take its token from
    // the parser. That is a rule for slices 5 and 7, and a throw is how it gets
    // stated rather than discovered.
    check(
      `and the only kinds that refuse are the atoms (${[...loud].sort().join(", ") || "none"})`,
      [...loud].every((kind) => kind === "image" || kind === "math"),
    );
  }

  {
    // **The rendering trim keeps back exactly the block's own edge
    // whitespace.** `trim()` is right only while a block's rendering begins and
    // ends with a tag, and markdown-it hides a tight list item's paragraph, so
    // that block renders as bare text whose edges are its content. Delete the
    // last word of a bullet and the model keeps the space before it — the
    // engine's target range covered the word, not the space — and the trim ate
    // it, in all three engines, found by hand on 2026-09-21.
    //
    // Driven directly, because tests/dom.mjs has no HTML parser and the
    // decision is a pure function over two strings — the same split
    // `isGhostElement` has from its traversal in markdown-style.js.
    const cases = [
      ["a paragraph's own tags lose markdown-it's newline", "<p>x</p>\n", "x", "<p>x</p>"],
      ["a container's opening tag loses the one before it", "\n<ol>", null, "<ol>"],
      ["a hidden item's trailing space is content and stays", "a third, to nest under the one ", "a third, to nest under the one ", "a third, to nest under the one "],
      ["and so is the newline a hard break renders after its <br>", "a<br>\n", "a\n", "a<br>\n"],
      ["a trailing space after a mark stays too", "<em>a</em> ", "a ", "<em>a</em> "],
      ["a leaf with no inline tree is trimmed whole", "<pre><code>x\n</code></pre>\n", null, "<pre><code>x\n</code></pre>"],
    ];
    for (const [label, html, keep, want] of cases) {
      const got = modelTrimRendering(html, keep);
      check(`${label} (${JSON.stringify(got)})`, got === want);
    }

    // **Only a block that renders bare passes its text.** A paragraph being
    // typed ends in a space after every word, and passed as `keep` that space
    // held markdown-it's newline back outside the `</p>`: a text node beside
    // the paragraph that no block owns, one per word, which Firefox copies as
    // blank lines. Found 2026-11-20 by task 1.12's song spec. The comment is
    // a paragraph, since the parser has HTML off; it only parts the lists.
    const typed = modelTrimRendering("<p>Over </p>\n", null);
    check(`a paragraph being typed keeps no newline beside its tags (${JSON.stringify(typed)})`, typed === "<p>Over </p>");
    const doc = parse("Top\n\n# Head\n\n- tight\n- item\n\n<!-- -->\n\n- loose\n\n- one\n\n| a |\n| - |\n| b |\n");
    const bare = Object.fromEntries(textLeaves(doc).map((leaf) => [modelInlineText(leaf.inlines), modelRendersBare(leaf)]));
    check(`only a tight item's paragraph renders bare (${JSON.stringify(bare)})`,
      JSON.stringify(bare) === JSON.stringify({ Top: false, Head: false, tight: true, item: true, "<!-- -->": false, loose: false, one: false, a: false, b: false }));
  }

  {
    // The other half of the same keystroke: the model keeps the space and the
    // **file** does not, because markdown strips it on the next parse and
    // writing it out is bytes in a diff that mean nothing.
    const doc = parse("- one\n- a third, to nest under the one above\n");
    const para = textLeaves(doc)[1];
    const length = modelInlineText(para.inlines).length;
    modelInlineSplice(para, length - 5, length, "");
    check(`the model keeps the space the deletion did not cover (${JSON.stringify(modelInlineText(para.inlines))})`,
      modelInlineText(para.inlines) === "a third, to nest under the one ");
    check(`and the file does not (${JSON.stringify(emit(doc))})`,
      emit(doc) === "- one\n- a third, to nest under the one\n");
  }

  {
    // 1b records an empty item as a childless leaf holding its own marker,
    // which is right for the file and has no block for a caret to be in.
    const doc = parse("- one\n-\n");
    const item = itemsOf(doc)[1];
    check("an empty item is a leaf rather than a container", !item.children && !item.inlines);
    const paragraph = modelFillItem(doc, item, md);
    check("the first keystroke in one turns it into the container it is about to be", !!paragraph && item.children.length === 1);
    check("and until something is typed the bytes are the same", emit(doc) === "- one\n-\n");
    modelInlineSplice(paragraph, 0, 0, "two");
    check(`then it is an ordinary item (${JSON.stringify(emit(doc))})`, emit(doc) === "- one\n- two\n");
  }

  // ── Slice 5: paste ────────────────────────────────────────────────────────
  //
  // A paste parses to a **second document**, and the whole of step 1 is that
  // nothing in it is safe to put into the first as it stands. What can go wrong
  // is a byte question — a pasted block re-emitted without the quote chain it
  // landed in — which is why this half is here and the routing is the
  // `model-input` suite's.

  {
    const pasteInto = (src, index, offset, markdown) => {
      const doc = parse(src);
      const at = modelInsertBlocks(doc, textLeaves(doc)[index], offset, parse(markdown).blocks);
      return { markdown: emit(doc), at, doc };
    };
    const cases = [
      ["a few words merge into the paragraph", "one two\n", 3, "X", "oneX two\n"],
      ["two paragraphs split it, and both ends rejoin", "one two\n", 3, "A\n\nB", "oneA\n\nB two\n"],
      ["whole blocks land between the two ends", "one two\n", 3, "A\n\nB\n\nC", "oneA\n\nB\n\nC two\n"],
      ["pasting into a quote carries the chain onto every line", "> one two\n", 3, "A\n\nB", "> oneA\n>\n> B two\n"],
      ["pasting into a bullet stays inside the item", "- one two\n- next\n", 3, "A\n\nB", "- oneA\n\n  B two\n- next\n"],
      ["a pasted list is reindented to the column it lands at", "- one two\n", 3, "- x\n- y", "- one\n\n  - x\n  - y\n\n  two\n"],
      ["a pasted container joins neither end", "one two\n", 3, "- x\n- y", "one\n\n- x\n- y\n\ntwo\n"],
      ["a pasted fence keeps its own bytes", "one two\n", 3, "```js\nz\n```", "one\n\n```js\nz\n```\n\ntwo\n"],
      ["at the end of a block", "one two\n", 7, "A\n\nB", "one twoA\n\nB\n"],
      ["at the start of one", "one two\n", 0, "A\n\nB", "A\n\nBone two\n"],
    ];
    for (const [label, src, offset, markdown, want] of cases) {
      const got = pasteInto(src, 0, offset, markdown).markdown;
      check(`${label} (${JSON.stringify(got)})`, got === want);
    }
    // The caret lands where the tail rejoins, which is the end of what was
    // pasted rather than the start of what follows it.
    const one = pasteInto("one two\n", 0, 3, "X");
    const many = pasteInto("one two\n", 0, 3, "A\n\nB");
    check(`a one-block paste leaves the caret past it (${one.at.offset})`, one.at.offset === 4);
    check(`and a multi-block one at the join in the last (${many.at.offset})`, many.at.offset === 1);
  }

  {
    // **A pasted quote keeps its `>`** (TODO 1.15). A quote is a container and
    // writes nothing itself, so its `>` is on the chain of the blocks inside
    // it — and until 2026-11-28 the adoption replaced that chain with the
    // landing block's, so the quote was drawn and not written. Each landing is
    // its own case, because what goes in front of the pasted `>` differs:
    // nothing, the landing quote's `>`, or the landing item's indent.
    const paste = (src, markdown, index = 0) => {
      const doc = parse(src);
      modelInsertBlocks(doc, textLeaves(doc)[index], 3, parse(markdown).blocks);
      return { doc, markdown: emit(doc) };
    };
    const cases = [
      ["a pasted quote keeps its `>` at the top level", "one two\n", "x\n\n> A\n> B\n\ny", "onex\n\n> A\n> B\n\ny two\n"],
      ["a quote pasted alone joins neither end and is still a quote", "one two\n", "> A", "one\n\n> A\n\ntwo\n"],
      ["pasted into a quote it is a quote inside that one", "> one two\n", "x\n\n> A\n\ny", "> onex\n>\n> > A\n>\n> y two\n"],
      ["pasted into a bullet it sits under the item's indent", "- one two\n", "x\n\n> A\n> B\n\ny", "- onex\n\n  > A\n  > B\n\n  y two\n"],
      ["a quote two deep keeps both levels", "one two\n", "x\n\n> > deep\n> back\n\ny", "onex\n\n> > deep\n> back\n\ny two\n"],
      ["a lazy line stays lazy", "one two\n", "x\n\n> a\nlazy\n\ny", "onex\n\n> a\nlazy\n\ny two\n"],
      ["and takes the landing quote's `>` and no more", "> one two\n", "x\n\n> a\nlazy\n\ny", "> onex\n>\n> > a\n> lazy\n>\n> y two\n"],
      ["a quote's own indent comes with it", "one two\n", "x\n\n   > in\n   > dent\n\ny", "onex\n\n   > in\n   > dent\n\ny two\n"],
      ["a heading and a fence in one pasted quote both stay in it", "one two\n", "x\n\n> # h\n>\n> ```\n> code\n> ```\n\ny", "onex\n\n> # h\n>\n> ```\n> code\n> ```\n\ny two\n"],
      ["and under a bullet", "- one two\n", "x\n\n> # h\n>\n> ```\n> code\n> ```\n\ny", "- onex\n\n  > # h\n  >\n  > ```\n  > code\n  > ```\n\n  y two\n"],
      ["a list in a pasted quote keeps its markers where they were", "- one two\n", "x\n\n> - a\n>   b\n> - c\n\ny", "- onex\n\n  > - a\n  >   b\n  > - c\n\n  y two\n"],
      ["a table in a pasted quote", "one two\n", "x\n\n> |a|b|\n> |-|-|\n> |1|2|\n\ny", "onex\n\n> |a|b|\n> |-|-|\n> |1|2|\n\ny two\n"],
      ["a quote inside a pasted item, at the top level", "one two\n", "x\n\n- i\n\n  > q\n  > r\n\ny", "onex\n\n- i\n\n  > q\n  > r\n\ny two\n"],
      ["and under a bullet, moved with its item", "- one two\n", "x\n\n- i\n\n  > q\n  > r\n\ny", "- onex\n\n  - i\n\n    > q\n    > r\n\n  y two\n"],
      ["and in a quote, where the blank lines between take the `>`", "> one two\n", "x\n\n- i\n\n  > q\n\n- j\n\ny", "> onex\n>\n> - i\n>\n>   > q\n>\n> - j\n>\n> y two\n"],
      ["a quote opening a pasted item", "- one two\n", "x\n\n- > q\n  > r\n\ny", "- onex\n\n  - > q\n    > r\n\n  y two\n"],
      ["a gap in a pasted quote is kept", "one two\n", "x\n\n> a\n>\n>\n> b\n\ny", "onex\n\n> a\n>\n>\n> b\n\ny two\n"],
      ["and stays inside it when the quote lands in a quote", "> one two\n", "x\n\n> a\n>\n>\n> b\n\ny", "> onex\n>\n> > a\n> >\n> >\n> > b\n>\n> y two\n"],
      ["and under a bullet", "- one two\n", "x\n\n> a\n>\n>\n> b\n\ny", "- onex\n\n  > a\n  >\n  >\n  > b\n\n  y two\n"],
      ["a blank quote line is written with no space after the `>`", "one two\n", "x\n\n> a\n> \n> b\n\ny", "onex\n\n> a\n>\n> b\n\ny two\n"],
      ["a loose list pasted into a quote does not end the quote", "> one two\n", "p\n\n- x\n\n- y\n\nq", "> onep\n>\n> - x\n>\n> - y\n>\n> q two\n"],
      ["a list pasted into a quote inside an item adds no indent after the `>`", "- a\n\n  > one two\n", "A\n\n- x\n- y\n\nC", "- a\n\n  > oneA\n  >\n  > - x\n  > - y\n  >\n  > C two\n", 1],
    ];
    for (const [label, src, markdown, want, index] of cases) {
      const got = paste(src, markdown, index).markdown;
      check(`${label} (${JSON.stringify(got)})`, got === want);
    }

    // A quote four columns in, under a nested item, whose chain went
    // unrecorded until tasks/quote-under-nested-item.md: the list lands in
    // the quote, behind its `>`, as it does in a quote two columns in. The
    // second, a quote opening an item, was pinned the same way until TODO
    // 1.18 recorded its chain: the fence now lands in the quote too.
    const deep = paste("- a\n  - b\n\n    > one two\n", "x\n\n- p\n- q\n\ny", 2).markdown;
    check(`a list pasted into a quote four columns in lands in the quote (${JSON.stringify(deep)})`,
      deep === "- a\n  - b\n\n    > onex\n    >\n    > - p\n    > - q\n    >\n    > y two\n");
    const opening = paste("- > one two\n", "A\n\n```\nf\n```\n\nC").markdown;
    check(`and a fence pasted into a quote opening an item (${JSON.stringify(opening)})`,
      opening === "- > oneA\n  >\n  > ```\n  > f\n  > ```\n  >\n  > C two\n");

    // What is written has to be what is drawn: the pasted blocks are rendered
    // from their tokens, which never lost the quote, so the file is checked
    // against a parse of itself holding the same quote.
    const again = parse(paste("one two\n", "x\n\n> A\n\ny").markdown);
    check("and the file reopens with the quote in it", again.blocks.some((block) => block.kind === "quote"));

    // The chain is what a later edit is written from, so typing into the
    // pasted quote must keep the `>` on every line it writes.
    const typed = paste("- one two\n", "x\n\n> A\n> B\n\ny");
    const inner = modelFlatten(typed.doc).find((block) => block.inlines && block.parent && block.parent.kind === "quote");
    modelInlineSplice(inner, 0, 0, "Z");
    check(`typing into a pasted quote writes it as one (${JSON.stringify(emit(typed.doc))})`,
      emit(typed.doc) === "- onex\n\n  > ZA\n  > B\n\n  y two\n");

    // The sweep: every top-level block of torture.md that holds a quote
    // anywhere, pasted between two paragraphs, comes back as its own bytes —
    // at the top level as they are, and in a quote behind one more `>`. A
    // bullet landing is the hand-written cases' above: a lazy line is written
    // flush left there, which is the same quote in other bytes. One thing is
    // not the fixture's bytes, on purpose: a bare `>` line is written with no
    // space after it, since that is what Turndown puts on every blank line of
    // a quote, and torture.md has one written `>  `.
    const holdsQuote = (block) => block.kind === "quote" || (block.children || []).some(holdsQuote);
    const behind = (text, prefix) => text.split("\n").map((line) => (line === "" ? prefix.trimEnd() : prefix + line)).join("\n");
    const bearing = parse(repoFile("tests/fixtures/torture.md")).blocks.filter(holdsQuote).map((block) => block.source);
    const landings = [["one two\n", ""], ["> one two\n", "> "]];
    const missed = [];
    for (const bytes of bearing) {
      for (const [src, prefix] of landings) {
        const got = paste(src, "x\n\n" + bytes + "\n\ny").markdown;
        const want = behind("onex\n\n" + bytes + "\n\ny two", prefix).replace(/^([ \t>]*>)[ \t]+$/gm, "$1") + "\n";
        if (got !== want) missed.push(JSON.stringify(got));
      }
    }
    check(`every quote-bearing block of torture.md pastes back as its own bytes, bare and in a quote (${bearing.length} blocks, ${bearing.length * landings.length} pastes)` +
      (missed.length ? ` — ${missed[0]}` : ""), bearing.length > 0 && missed.length === 0);
  }

  {
    // **A quote that opens a list item keeps new blocks in it** (TODO 1.18).
    // In `- > one` the item's marker comes before the quote's `>`, so the
    // first line's chain was read as nothing and the marker and the `>` went
    // into the paragraph's leading affix. Every edit that made a block beside
    // it copied both: a paste wrote the new blocks with no `>`, out of the
    // list, and Enter wrote a second item. Each case is also re-parsed, and
    // every paragraph has to be where it should: the kinds it sits in,
    // innermost first.
    const where = (markdown) => textLeaves(parse(markdown)).map((leaf) => {
      const kinds = [];
      for (let up = leaf.parent; up; up = up.parent) kinds.push(up.kind);
      return modelInlineText(leaf.inlines || []) + ":" + kinds.join("<");
    }).join(" | ");
    const paste = (src, markdown, index = 0) => {
      const doc = parse(src);
      modelInsertBlocks(doc, textLeaves(doc)[index], 3, parse(markdown).blocks);
      return emit(doc);
    };
    const pastes = [
      ["two paragraphs pasted into it", "- > one two\n", "A\n\nB", 0,
        "- > oneA\n  >\n  > B two\n", "oneA:quote<item<list | B two:quote<item<list"],
      ["with a second line already there", "- > one two\n  > more\n", "A\n\nB", 0,
        "- > oneA\n  >\n  > B two\n  > more\n", "oneA:quote<item<list | B two\nmore:quote<item<list"],
      ["a numbered item", "1. > one two\n", "A\n\nB", 0,
        "1. > oneA\n   >\n   > B two\n", "oneA:quote<item<list | B two:quote<item<list"],
      ["the second item of three", "- a\n- > one two\n- c\n", "A\n\nB", 1,
        "- a\n- > oneA\n  >\n  > B two\n- c\n", "a:item<list | oneA:quote<item<list | B two:quote<item<list | c:item<list"],
      ["an item nested in another", "- a\n  - > one two\n", "A\n\nB", 1,
        "- a\n  - > oneA\n    >\n    > B two\n", "a:item<list | oneA:quote<item<list<item<list | B two:quote<item<list<item<list"],
      ["under an outer quote", "> - > one two\n", "A\n\nB", 0,
        "> - > oneA\n>   >\n>   > B two\n", "oneA:quote<item<list<quote | B two:quote<item<list<quote"],
      ["a quote two deep", "- > > one two\n", "A\n\nB", 0,
        "- > > oneA\n  > >\n  > > B two\n", "oneA:quote<quote<item<list | B two:quote<quote<item<list"],
      ["a pasted list", "- > one two\n", "A\n\n- x\n- y\n\nC", 0,
        "- > oneA\n  >\n  > - x\n  > - y\n  >\n  > C two\n",
        "oneA:quote<item<list | x:item<list<quote<item<list | y:item<list<quote<item<list | C two:quote<item<list"],
      ["a pasted quote", "- > one two\n", "A\n\n> q\n\nC", 0,
        "- > oneA\n  >\n  > > q\n  >\n  > C two\n",
        "oneA:quote<item<list | q:quote<quote<item<list | C two:quote<item<list"],
    ];
    for (const [label, src, markdown, index, want, shape] of pastes) {
      const got = paste(src, markdown, index);
      check(`${label}, a quote opening an item keeps what is pasted into it (${JSON.stringify(got)})`, got === want);
      check(`and it reopens where it was drawn (${where(got)})`, where(got) === shape);
    }
    const table = paste("- > one two\n", "A\n\n|a|b|\n|-|-|\n|1|2|\n\nC");
    check(`a pasted table goes behind the quote's \`>\` too (${JSON.stringify(table)})`,
      table === "- > oneA\n  >\n  > |a|b|\n  > |-|-|\n  > |1|2|\n  >\n  > C two\n");

    // Enter, which is the same copy: a quote is not an item, so Enter makes a
    // second paragraph in it.
    const enter = (src) => {
      const doc = parse(src);
      modelInsertParagraph(doc, textLeaves(doc)[0], 3, md);
      return emit(doc);
    };
    for (const [src, want] of [
      ["- > one two\n", "- > one\n  >\n  > two\n"],
      ["- > one two\n  > more\n", "- > one\n  >\n  > two\n  > more\n"],
      ["> - > one two\n", "> - > one\n>   >\n>   > two\n"],
    ]) {
      const got = enter(src);
      check(`Enter in a quote opening an item makes a second paragraph in the quote (${JSON.stringify(got)})`, got === want);
    }

    // tasks/quote-opening-item-emptied.md: an empty paragraph writes nothing,
    // so a quote whose first paragraph is empty lost the item's marker with it
    // and read back outside the list. The empty paragraph that opens the item
    // writes its line, the marker's, as an item's own first paragraph does.
    for (const [label, src, act, want] of [
      ["Enter at the start", "- > one\n", (doc) => modelInsertParagraph(doc, textLeaves(doc)[0], 0, md), "- >\n  >\n  > one\n"],
      ["Enter at the start of a quote in a quoted item", "> - > one\n", (doc) => modelInsertParagraph(doc, textLeaves(doc)[0], 0, md), "> - >\n>   >\n>   > one\n"],
      ["Enter at the start of a two-paragraph item", "- > one\n  > two\n\n  more\n", (doc) => modelInsertParagraph(doc, textLeaves(doc)[0], 0, md), "- >\n  >\n  > one\n  > two\n\n  more\n"],
      ["its only text deleted", "- > o\n  >\n  > ne\n", (doc) => modelInlineSplice(textLeaves(doc)[0], 0, 1, ""), "- >\n  >\n  > ne\n"],
    ]) {
      const doc = parse(src);
      act(doc);
      const got = emit(doc);
      const found = modelVerifyWrite(doc, md, got);
      check(`a quote opening an item with its first paragraph emptied by ${label} keeps the item's marker (${JSON.stringify(got)}, ${found ? JSON.stringify(found).slice(0, 200) : "reads back"})`,
        got === want && found === null);
    }
    {
      // Only the paragraph that opens the item: one later in the quote, or in a
      // quote that opens nothing, still writes nothing.
      const later = parse("- > one\n  >\n  > two\n");
      modelInlineSplice(textLeaves(later)[1], 0, 3, "");
      const plain = parse("> one\n");
      modelInsertParagraph(plain, textLeaves(plain)[0], 0, md);
      // The quoted blank line before the emptied paragraph is the gap block
      // it followed, written as before this change.
      check(`an empty paragraph elsewhere still writes nothing (${JSON.stringify(emit(later))}, ${JSON.stringify(emit(plain))})`,
        emit(later) === "- > one\n  >\n" && emit(plain) === "> one\n");
    }

    // What is recorded, and the shape that is left as it was.
    const recorded = textLeaves(parse("- > one\n"))[0];
    check(`the first line records the chain its continuation lines carry (${JSON.stringify(recorded.quotePrefixes)}, ${JSON.stringify(recorded.leadingAffix)})`,
      JSON.stringify(recorded.quotePrefixes) === JSON.stringify(["  > "]) && recorded.leadingAffix === "");
    const nested = textLeaves(parse("- > - > one\n"))[0];
    check(`an item opening inside such a quote keeps what it recorded (${JSON.stringify(nested.quotePrefixes)})`,
      JSON.stringify(nested.quotePrefixes) === JSON.stringify([""]));

    // Whichever block opens the item writes its marker, and the rest write the
    // continuation; and a file nobody edited is its own bytes.
    for (const [index, want] of [[0, "- > Zone\n  >\n  > two\n"], [1, "- > one\n  >\n  > Ztwo\n"]]) {
      const doc = parse("- > one\n  >\n  > two\n");
      modelInlineSplice(textLeaves(doc)[index], 0, 0, "Z");
      check(`typing into either paragraph of it writes the marker once (${JSON.stringify(emit(doc))})`, emit(doc) === want);
    }
    const heading = parse("- > # h\n");
    modelInlineSplice(textLeaves(heading)[0], 0, 0, "Z");
    check(`a heading opening the quote is written behind the marker (${JSON.stringify(emit(heading))})`, emit(heading) === "- > # Zh\n");
    for (const [src, index, want] of [
      ["- > one\n  >\n  > two\n", 0, "- > ```\n  > one\n  > ```\n  >\n  > two\n"],
      ["- > one\n  >\n  > two\n", 1, "- > one\n  >\n  > ```\n  > two\n  > ```\n"],
      ["> - > one\n", 0, "> - > ```\n>   > one\n>   > ```\n"],
    ]) {
      const doc = parse(src);
      modelMakeFence(doc, [textLeaves(doc)[index]], md);
      check(`Format → Code there puts the marker on the fence only when it opens the item (${JSON.stringify(emit(doc))})`, emit(doc) === want);
    }
    const untouched = ["- > one\n", "1. > one\n   > two\n", "> - > a\n>   >\n>   > b\n", "- > # h\n", "- > > x\n", "-\t> x\n", "- > |a|\n  > |-|\n"];
    check("and an untouched file with one is its own bytes", untouched.every((src) => emit(parse(src)) === src));
  }

  {
    // **A heading pasted into a list item is written in the item** (TODO
    // 1.16). The emitter gives a heading no item affix — its `open` holds the
    // indent it was parsed under — so until 2026-11-28 a heading that landed
    // in an item was drawn there and written at column 0, ending the list.
    const paste = (src, markdown, index = 0) => {
      const doc = parse(src);
      modelInsertBlocks(doc, textLeaves(doc)[index], 3, parse(markdown).blocks);
      return { doc, markdown: emit(doc) };
    };
    // Where the heading is when the written file is opened again: the kinds of
    // its containers, innermost first.
    const headingIn = (markdown) => {
      const heading = modelFlatten(parse(markdown)).find((block) => block.kind === "heading");
      if (!heading) return "none";
      const kinds = [];
      for (let node = heading.parent; node; node = node.parent) kinds.push(node.kind);
      return kinds.join("<") || "top";
    };
    const cases = [
      ["an ATX heading pasted into a bullet", "- one two\n", "A\n\n# h\n\nB", "- oneA\n\n  # h\n\n  B two\n", "item<list"],
      ["a setext heading, on both its lines", "- one two\n", "A\n\nh\n===\n\nB", "- oneA\n\n  h\n  ===\n\n  B two\n", "item<list"],
      ["a setext heading of two lines, on all three", "- one two\n", "A\n\nh1\nh2\n---\n\nB", "- oneA\n\n  h1\n  h2\n  ---\n\n  B two\n", "item<list"],
      ["under a tab-marked item it takes the indent the item's other lines get", "-\tone two\n", "A\n\n# h\n\nB", "-\toneA\n\n \t# h\n\n \tB two\n", "item<list"],
      ["a closing run comes with it", "- one two\n", "A\n\n## h ##\n\nB", "- oneA\n\n  ## h ##\n\n  B two\n", "item<list"],
      ["into a nested bullet", "- a\n  - one two\n", "A\n\n# h\n\nB", "- a\n  - oneA\n\n    # h\n\n    B two\n", "item<list<item<list", 1],
      ["into an item inside a quote", "> - one two\n", "A\n\n# h\n\nB", "> - oneA\n>\n>   # h\n>\n>   B two\n", "item<list<quote"],
      ["a heading's own indent is kept on top of the item's", "1. one two\n", "A\n\n   # h\n\nB", "1. oneA\n\n      # h\n\n   B two\n", "item<list"],
      ["a heading inside a pasted item moves with that item", "- one two\n", "A\n\n- i\n\n  #### h\n\nB", "- oneA\n\n  - i\n\n    #### h\n\n  B two\n", "item<list<item<list"],
      ["a heading inside a pasted quote is moved by the chain alone", "- one two\n", "A\n\n> # h\n\nB", "- oneA\n\n  > # h\n\n  B two\n", "quote<item<list"],
      ["at the top level nothing moves", "one two\n", "A\n\n# h\n\nB", "oneA\n\n# h\n\nB two\n", "top"],
      ["nor in a quote", "> one two\n", "A\n\n# h\n\nB", "> oneA\n>\n> # h\n>\n> B two\n", "quote"],
    ];
    for (const [label, src, markdown, want, where, index] of cases) {
      const got = paste(src, markdown, index).markdown;
      check(`${label} (${JSON.stringify(got)})`, got === want);
      check(`and reopens with the heading there (${headingIn(got)})`, headingIn(got) === where);
    }
    // A tab-marked pasted item, which the reader found: its content starts at
    // column 4 wherever a two-column landing puts its marker, so its heading
    // must not move there, and must move by four where the content does.
    for (const [spelling, heading] of [["ATX", "\t# h"], ["setext", "\th\n\t==="]]) {
      const pasted = "A\n\n-\ti\n\n" + heading + "\n\nB";
      for (const src of ["- one two\n", "1. one two\n", "-\tone two\n"]) {
        const got = paste(src, pasted).markdown;
        check(`a tab-indented ${spelling} heading in a pasted tab-marked item, into ${JSON.stringify(src)}, reopens in that item (${JSON.stringify(got)})`,
          headingIn(got) === "item<list<item<list");
      }
      const top = paste("one two\n", pasted).markdown;
      check(`and at the top level its bytes are as pasted (${JSON.stringify(top)})`, top === "oneA\n\n-\ti\n\n" + heading + "\n\nB two\n");
    }

    // An item that itself opens with a heading (TODO 1.17): until that task
    // the heading had no shape and a paste holding one could not be saved.
    for (const [label, src, pasted, want, where] of [
      ["at the top level", "one two\n", "A\n\n- # h\n\nB", "oneA\n\n- # h\n\nB two\n", "item<list"],
      ["into a bullet", "- one two\n", "A\n\n- # h\n\nB", "- oneA\n\n  - # h\n\n  B two\n", "item<list<item<list"],
      ["in the setext spelling, into a bullet", "- one two\n", "A\n\n- h\n  ===\n\nB", "- oneA\n\n  - h\n    ===\n\n  B two\n", "item<list<item<list"],
      ["into a quote", "> one two\n", "A\n\n- # h\n\nB", "> oneA\n>\n> - # h\n>\n> B two\n", "item<list<quote"],
    ]) {
      const got = paste(src, pasted).markdown;
      check(`a pasted item that opens with a heading, ${label} (${JSON.stringify(got)})`, got === want && headingIn(got) === where);
    }
    // A tab-marked item pasted into a bullet inside a quote: the chain moves
    // the tab stops, so what is under the item moves where at the margin it
    // would not. The reader found the first measure of that ignored the chain.
    // Where every block sits and what it says, with a quote's blank `>` lines
    // left out: a parse holds them as blocks and a paste as separators.
    const placed = (document) => JSON.stringify(modelFlatten(document).filter((block) => block.kind !== "gap").map((block) => {
      let depth = 0;
      for (let node = block.parent; node; node = node.parent) depth += 1;
      return [depth, block.kind, block.inlines ? modelInlineText(block.inlines) : ""];
    }));
    for (const landing of ["> - one two\n", "> > - one two\n", "   > - one two\n", "- one two\n", "1. one two\n", "- a\n  - one two\n"]) {
      for (const [what, under] of [["a paragraph", "\n\tp"], ["an item", "\t-\tj"], ["a fence", "\n\t```\n\tc\n\t```"], ["a quote", "\n\t> q"], ["a heading", "\n\t# h"]]) {
        const doc = parse(landing);
        const leaf = textLeaves(doc)[textLeaves(doc).length - 1];
        modelInsertBlocks(doc, leaf, 3, parse("x\n\n-\ti\n" + under + "\n\ny").blocks);
        const got = emit(doc);
        check(`${what} under a tab-marked item pasted into ${JSON.stringify(landing)} stays under it (${JSON.stringify(got)})`, placed(parse(got)) === placed(doc));
      }
    }

    const into = paste("- # one two\n", "X").markdown;
    check(`a paste into a heading that opens an item (${JSON.stringify(into)})`, into === "- # oneX two\n");

    const typed = paste("- one two\n", "A\n\nh\n===\n\nB");
    modelInlineSplice(modelFlatten(typed.doc).find((block) => block.kind === "heading"), 0, 0, "Z");
    check(`typing into a pasted heading writes it in the item still (${JSON.stringify(emit(typed.doc))})`,
      emit(typed.doc) === "- oneA\n\n  Zh\n  ===\n\n  B two\n");
  }

  {
    // **Ids are re-minted, and that is not housekeeping.** `modelParse` mints
    // from 1, so every pasted block wears an id the target is already using,
    // and `modelElementFor` is a `querySelector` — it would answer with
    // whichever element it met first.
    const doc = parse("one\n\ntwo\n\nthree\n");
    const pasted = parse("A\n\nB").blocks;
    const before = pasted.map((b) => b.id);
    modelAdoptBlocks(doc, pasted, doc.blocks[0]);
    const all = modelFlatten(doc).map((b) => b.id).concat(pasted.map((b) => b.id));
    check(`pasted ids are minted afresh (${before.join(",")} → ${pasted.map((b) => b.id).join(",")})`,
      pasted.every((b, i) => b.id !== before[i]));
    check("and collide with nothing in the document", new Set(all).size === all.length);
    check("and every adopted block has lost the bytes it was written with",
      pasted.every((b) => b.source === null || b.inlines === null));
  }

  {
    // Plain text is never parsed, which is stronger in the model than it is
    // today: the text node's `raw` is null, so the emitter escapes it and it
    // stays literal in the file rather than becoming emphasis on the next save.
    const doc = parse("one two\n");
    modelInsertBlocks(doc, textLeaves(doc)[0], 3, modelTextBlocks(doc, md, "*lit*"));
    const got = emit(doc);
    check(`plain text is escaped rather than parsed (${JSON.stringify(got)})`, got === "one\\*lit* two\n");
    check("and re-parses to the characters that were pasted",
      modelInlineText(parse(got).blocks[0].inlines) === "one*lit* two");

    const lines = parse("one two\n");
    modelInsertBlocks(lines, textLeaves(lines)[0], 3, modelTextBlocks(lines, md, "a\nb"));
    check(`a single newline stays a break inside one block (${JSON.stringify(emit(lines))})`,
      emit(lines) === "onea\nb two\n");

    const paras = parse("one two\n");
    modelInsertBlocks(paras, textLeaves(paras)[0], 3, modelTextBlocks(paras, md, "a\n\nb"));
    check(`and a blank line starts a paragraph (${JSON.stringify(emit(paras))})`,
      emit(paras) === "onea\n\nb two\n");
  }

  {
    // **A paste must not trim at the cut the way Enter does.** The two halves
    // are rejoined around what is pasted, so the whitespace there ends up in
    // the middle of a line, where it is ordinary text — and eating it runs two
    // words together. The trim comes back only when the tail is left standing
    // alone, which is the case Enter's rule was written for.
    const joined = parse("one two\n");
    modelInsertBlocks(joined, textLeaves(joined)[0], 3, parse("A\n\nB").blocks);
    check(`the space at the cut survives a rejoin (${JSON.stringify(emit(joined))})`,
      emit(joined) === "oneA\n\nB two\n");
    const alone = parse("one two\n");
    modelInsertBlocks(alone, textLeaves(alone)[0], 3, parse("- x").blocks);
    check(`and goes when the tail is left on its own (${JSON.stringify(emit(alone))})`,
      emit(alone) === "one\n\n- x\n\ntwo\n");
  }

  {
    // **D1 one step further out, over the oracle.** Every inline-bearing leaf in
    // every oracle file, split in the middle, and the file that comes back has
    // to be the file that went in everywhere outside the block that was split.
    // It re-parses per leaf, because `modelTouch` clears ancestors and a second
    // measurement on the same document would be measuring a document with an
    // edit already in it.
    let split = 0;
    let inert = 0;
    const spread = [];
    for (const path of ORACLE_FILES) {
      const text = repoFile(path);
      const total = leavesOf(parse(text)).filter((b) => b.inlines).length;
      for (let i = 0; i < total; i += 1) {
        // **Where the block is, measured rather than searched for.** `indexOf`
        // is the wrong instrument here and quietly weakens the check: both
        // `claude.md` and `corpus/todo.md` carry a paragraph whose bytes occur
        // twice, so a search finds the wrong copy and the containment test is
        // then about a block nobody edited. The sentinel sweep above already
        // has an exact answer — touch the block, serialise, and the common
        // prefix ends where its bytes begin.
        const probe = parse(text);
        modelTouch(leavesOf(probe).filter((b) => b.inlines)[i]);
        const marked = modelSerialise(probe, () => SENTINEL);
        let at = 0;
        while (at < text.length && text[at] === marked[at]) at += 1;

        const doc = parse(text);
        const leaf = leavesOf(doc).filter((b) => b.inlines)[i];
        const own = leaf.source;
        const length = modelInlineText(leaf.inlines).length;
        if (!length) continue;
        modelSplitLeaf(doc, leaf, Math.floor(length / 2));
        const out = emit(doc);
        split += 1;
        // A block whose whole text is one atom — a bare image, a display
        // equation — cannot be split anywhere but its own front edge, so the
        // head is empty, the empty-block fold drops it, and the file is
        // unchanged. That is the right answer rather than a missing one.
        if (out === text) {
          inert += 1;
          continue;
        }
        let head = 0;
        while (head < text.length && text[head] === out[head]) head += 1;
        let tail = 0;
        while (tail < text.length - head && tail < out.length - head &&
               text[text.length - 1 - tail] === out[out.length - 1 - tail]) tail += 1;
        // The bytes that moved must lie inside the block that was split: the
        // region the two files disagree over cannot start before it or end
        // after it, or a sibling was rewritten.
        if (!(head >= at && text.length - tail <= at + own.length)) {
          spread.push(`${path}: ${JSON.stringify(own.slice(0, 30))}`);
        }
      }
    }
    check(
      `every inline-bearing block in the oracle, split in half, rewrites only itself (${split} of them, ${inert} of which are one atom and cannot move)` +
        (spread.length ? ` — ${spread.length} did not: ${spread.slice(0, 3).join(", ")}` : ""),
      split > 600 && spread.length === 0,
    );
  }

  {
    // And the same sweep for a structural edit that *removes* a block: every
    // item in the oracle outdented, then serialised, and the result has to
    // parse back to a document whose own round trip is stable. A byte
    // comparison is the wrong instrument here — an outdent is meant to change
    // the bytes — so what is asserted is that what it wrote is markdown the
    // parser reads back the same way twice.
    let moved = 0;
    const unstable = [];
    for (const path of ORACLE_FILES) {
      const text = repoFile(path);
      const total = modelFlatten(parse(text)).filter((b) => b.kind === "item").length;
      for (let i = 0; i < total; i += 1) {
        const doc = parse(text);
        const item = modelFlatten(doc).filter((b) => b.kind === "item")[i];
        if (!modelOutdentItem(doc, item)) continue;
        moved += 1;
        const out = emit(doc);
        if (emit(parse(out)) !== out) unstable.push(`${path}: ${JSON.stringify((item.marker || "").slice(0, 12))}`);
      }
    }
    check(
      `every nested item in the oracle, outdented, writes markdown that re-parses to itself (${moved} of them)` +
        (unstable.length ? ` — ${unstable.length} did not: ${unstable.slice(0, 3).join(", ")}` : ""),
      moved > 50 && unstable.length === 0,
    );
  }

  {
    // --- slice 6's steps 1 and 7: what a state is ---------------------------
    //
    // A state forks the document: it **copies the outline** -- which blocks
    // exist, nested in what, and every affix each one records -- and **shares
    // the contents**, the inline tree and the parser's tokens. An edit copies
    // the one block it is about to write to, and not before.
    //
    // Step 1 built this as a whole-document copy and step 7 replaced it, after
    // step 6 measured a state at fifteen times the markdown's bytes. Step 1's
    // argument against sharing was correct about sharing with nothing
    // protecting it; the barrier is what it did not have.
    //
    // Every way this is wrong is silent, and one way is silent *and* delayed:
    // a write that escapes the barrier does not corrupt the document on screen,
    // it corrupts a state nobody is looking at, and it surfaces the next time
    // somebody presses Ctrl+Z. So the sweep at the end of this section is the
    // check that matters, and the ones before it only say why.

    let shared = 0, copied = 0, strayParent = 0, aliasOk = 0, aliasBad = 0, metas = 0, labels = 0;

    const tokensOf = (doc) => {
      const out = new Set();
      const token = (t) => { if (!t || out.has(t)) return; out.add(t); for (const c of t.children || []) token(c); };
      const inlines = (ns) => { for (const n of ns || []) { token(n.token); token(n.closeToken); inlines(n.children); } };
      for (const b of modelFlatten(doc)) {
        for (const t of b.tokens) token(t);
        token(b.inline); token(b.hiddenBefore);
        inlines(b.inlines);
      }
      return out;
    };

    for (const path of ORACLE_FILES) {
      const src = repoFile(path);
      const doc = parse(src);
      const fork = modelForkDocument(doc);

      check(`${path}: a fork round-trips byte-identical`, modelSerialise(fork) === src);
      check(`${path}: and renders identically`,
        modelRenderDocument(fork, md) === modelRenderDocument(doc, md));

      // The contents are shared. This is the reverse of what step 1 asserted,
      // and the number is the point: a fork allocates none of this.
      const mine = tokensOf(doc), theirs = tokensOf(fork);
      for (const t of theirs) { if (mine.has(t)) shared += 1; else copied += 1; }

      // The outline is not. Every block is its own object, with its own parent.
      const flat = modelFlatten(doc), flatFork = modelFlatten(fork);
      for (let i = 0; i < flat.length; i += 1) {
        if (flat[i] !== flatFork[i] && flat[i].id === flatFork[i].id) aliasOk += 1; else aliasBad += 1;
      }
      for (const b of flatFork) if (b.parent && !flatFork.includes(b.parent)) strayParent += 1;

      // markdown-it 15 records a reference's label as `{ label }`, a string
      // nothing writes to, so sharing it is harmless. Anything else is not
      // known to be.
      for (const t of mine) {
        if (t.meta === null || t.meta === undefined) continue;
        const keys = Reflect.ownKeys(t.meta);
        const proto = Object.getPrototypeOf(t.meta);
        const plain = proto === null || proto === Object.prototype;
        if (plain && keys.length === 1 && keys[0] === "label" && typeof t.meta.label === "string") labels += 1;
        else metas += 1;
      }
    }

    check(`a fork shares the document's contents rather than copying them (${shared} shared, ${copied} copied)`,
      copied === 0 && shared > 10000);
    check(`while every block in it is its own object with the same id (${aliasOk} of them)`,
      aliasBad === 0 && aliasOk > 800);
    check("and every parent link points inside the fork", strayParent === 0);
    check(`no token in the oracle carries a meta but a reference's label (${metas} do, ${labels} labels)`, metas === 0);

    // --- the barrier -------------------------------------------------------

    {
      const doc = parse(repoFile(CORPUS.todo));
      const fork = modelForkDocument(doc);
      const leaf = modelFlatten(doc).find((b) => b.inlines && b.inlines.length);
      const twin = modelFlatten(fork)[modelFlatten(doc).indexOf(leaf)];

      check("forking marks both documents as sharing", leaf.shared && twin.shared);
      check("and they are the same contents", leaf.inlines === twin.inlines);

      modelUnshare(leaf);
      check("unsharing gives the block its own", leaf.inlines !== twin.inlines);
      check("and clears the mark", !leaf.shared);
      check("while the other document keeps what it had", twin.shared);
      // The alias inside a block, which the whole-document clone also had to
      // keep: `inline` *is* one of `tokens`, and two copies of it can disagree.
      check("with the block's own aliases intact",
        !leaf.inline || leaf.tokens.indexOf(leaf.inline) >= 0);
      // Prototypes, or markdown-it's renderer throws on the first image.
      check("and the tokens still renderable", typeof leaf.tokens[0].attrIndex === "function");
      check("unsharing twice is a no-op", modelUnshare(leaf) === leaf && !leaf.shared);
    }

    // --- the property, which is the one that matters ------------------------
    //
    // Take a state, edit the document, and the state must still be what it was.
    //
    // **Measured by rendering it, not by serialising it**, and the first
    // version of this check got that wrong in a way worth recording: an
    // untouched block emits its `source` bytes and never consults its contents
    // at all, so `modelSerialise` hands back the original file whatever has
    // happened to the shared tree behind it. The check passed with the barrier
    // removed entirely. Rendering goes through the tokens, which is the thing
    // actually being shared, so that is what has to be compared.
    //
    // A write that escapes the barrier changes a state nobody is looking at and
    // surfaces the next time somebody presses Ctrl+Z; nothing else in this repo
    // would notice. Run over the whole oracle, and over every kind of edit
    // slices 3 to 5 built rather than over typing alone.

    {
      const edits = [
        ["typing", (d, b) => modelInlineSplice(b, 0, 0, "EDITED ")],
        ["deleting", (d, b) => modelInlineSplice(b, 0, 1, "")],
        ["a split", (d, b) => modelSplitLeaf(d, b, 1)],
        ["a hard break", (d, b) => modelInsertBreak(b, 1, "  ")],
        ["a paste", (d, b) => modelInsertBlocks(d, b, 1, modelTextBlocks(d, md, "pasted"))],
        // A merge needs a second block, so it takes the next inline-bearing
        // leaf rather than the argument. Without it modelMergeBlocks is a path
        // the sweep never walks, and a barrier nothing exercises is a barrier
        // nothing checks -- which is how three of these looked load-bearing
        // until each was removed on its own.
        ["a merge", (d, b) => {
          const leaves = modelFlatten(d).filter((x) => x.inlines && x.inlines.length);
          const next = leaves[leaves.indexOf(b) + 1];
          return next ? modelMergeBlocks(d, b, next) : null;
        }],
      ];

      const broken = [];
      const idle = [];
      let tried = 0;
      for (const path of ORACLE_FILES) {
        const src = repoFile(path);
        for (const [name, edit] of edits) {
          const doc = parse(src);
          const state = modelForkDocument(doc);
          const before = modelRenderDocument(state, md);
          const leaf = modelFlatten(doc).find((b) => b.inlines && b.inlines.length > 1);
          if (!leaf) continue;
          tried += 1;
          edit(doc, leaf);
          // An edit that did nothing proves nothing, and a run of those is a
          // green sweep that never touched the thing it is about. This check
          // exists because the hard-break case was exactly that until it was
          // asked -- the same reason the oracle checks its own emptiness.
          if (modelRenderDocument(doc, md) === before) idle.push(`${path}/${name}`);
          if (modelRenderDocument(state, md) !== before) broken.push(`${path}/${name}`);
        }
      }
      check(`every edit in the sweep actually changed its document (${tried} runs)` +
        (idle.length ? ` — ${idle.length} did not: ${idle.slice(0, 4).join(", ")}` : ""),
        tried >= 25 && idle.length === 0);
      check(`and a state survives every one of them` +
        (broken.length ? ` — ${broken.length} did not: ${broken.slice(0, 4).join(", ")}` : ""),
        broken.length === 0);

      // The same again one level down: a *source-bearing* leaf, where the edit
      // writes into a token rather than into the inline tree. That is the write
      // step 1 found, and the one a barrier in the wrong place misses.
      const doc = parse(repoFile("tests/fixtures/torture.md"));
      const state = modelForkDocument(doc);
      const before = modelRenderDocument(state, md);
      const fence = modelFlatten(doc).find((b) => b.kind === "fence");
      check("the oracle has a fence to try that on", !!fence && modelBearsSource(fence));
      const body = modelSourceText(modelFlatten(state)[modelFlatten(doc).indexOf(fence)]);
      modelSourceSplice(fence, 0, 0, "EDITED\n", md);
      check("and a state survives a fence being edited as source",
        modelRenderDocument(state, md) === before &&
        modelSourceText(modelFlatten(state)[modelFlatten(doc).indexOf(fence)]) === body &&
        modelSourceText(fence) !== body);

      // And the sweep every block, one at a time, since the barrier is per
      // block and a check on one block proves one block.
      let swept = 0;
      const missed = [];
      for (const path of ORACLE_FILES) {
        const src = repoFile(path);
        const count = modelFlatten(parse(src)).filter((b) => b.inlines && b.inlines.length).length;
        for (let i = 0; i < count; i += 1) {
          const d = parse(src);
          const st = modelForkDocument(d);
          const was = modelRenderDocument(st, md);
          modelInlineSplice(modelFlatten(d).filter((b) => b.inlines && b.inlines.length)[i], 0, 0, "X");
          swept += 1;
          if (modelRenderDocument(st, md) !== was) missed.push(`${path}#${i}`);
        }
      }
      check(`and every inline-bearing block in the oracle, edited on its own, leaves the state alone (${swept} of them)` +
        (missed.length ? ` — ${missed.length} did not: ${missed.slice(0, 4).join(", ")}` : ""),
        swept > 800 && missed.length === 0);
    }

    // --- and the two directions of independence ----------------------------

    // The emitter, because an edited block has no source to hand back: the same
    // call the sweeps above make, and the reason those can use the bare
    // modelSerialise is that an unedited clone still has every byte.
    const write = (d) => modelSerialise(d, (block) => modelEmitLeaf(block, md, d, 0));

    const src = repoFile(CORPUS.todo);
    let doc = parse(src);
    let copy = modelForkDocument(doc);
    let leaf = modelFlatten(doc).find((b) => b.inlines && b.inlines.length);
    modelInlineSplice(leaf, 0, 0, "EDITED ");
    check("editing the document leaves its clone alone", write(copy) === src);
    check("and the edit is in the document", write(doc) !== src);

    doc = parse(src);
    copy = modelForkDocument(doc);
    leaf = modelFlatten(copy).find((b) => b.inlines && b.inlines.length);
    modelInlineSplice(leaf, 0, 0, "EDITED ");
    check("editing the clone leaves the document alone", write(doc) === src);
    check("and the edit is in the clone", write(copy) !== src);

    // The fence is the case the decision to clone every token was made on:
    // modelSourceSplice writes `token.content` in place, so a shared token
    // would leave the clone's own fence rendering the edit it never had, with
    // modelVerifyRender unable to see it -- it skips blocks with no inline
    // tree, which is exactly this one.
    doc = parse(repoFile("tests/fixtures/torture.md"));
    copy = modelForkDocument(doc);
    const fence = modelFlatten(doc).find((b) => b.kind === "fence");
    const twin = modelFlatten(copy)[modelFlatten(doc).indexOf(fence)];
    const beforeText = modelSourceText(twin);
    const beforeHtml = modelRenderBlock(twin, md);
    check("the oracle has a fence to try this on", !!fence && modelBearsSource(fence));
    modelSourceSplice(fence, 0, 0, "EDITED\n", md);
    check("editing a fence as source leaves the clone's own text alone",
      modelSourceText(twin) === beforeText);
    check("and the clone still renders the code it had",
      modelRenderBlock(twin, md) === beforeHtml);
    check("while the document has the edit", modelSourceText(fence) !== beforeText);

    // --- slice 6's step 3: the caret travels as an id --------------------
    //
    // A state cannot hold a block reference: it would point into the document
    // the state is a copy of, which the restore is about to replace. So the
    // caret is recorded as an id and resolved against the document being
    // installed -- and that last clause is the property, because resolving
    // against the state itself would put the caret in a tree nobody renders.

    doc = parse(src);
    const blocks = modelFlatten(doc).filter((b) => b.inlines && b.inlines.length);
    const one = blocks[0], other = blocks[1];

    check("a recorded selection holds an id rather than a block",
      modelRecordSelection({ block: one, offset: 4 }).block === one.id);
    check("and carries the other end when there is one",
      modelRecordSelection({ block: one, offset: 0, to: { block: other, offset: 2 } }).to.block === other.id);
    check("no selection records as none", modelRecordSelection(null) === null);
    check("and so does one with no block", modelRecordSelection({ offset: 3 }) === null);

    copy = modelForkDocument(doc);
    const record = modelRecordSelection({ block: one, offset: 4, to: { block: other, offset: 2 } });
    const back = modelResolveSelection(copy, record);
    check("resolving finds the block with that id", back.block.id === one.id);
    // The one that matters: the same id, and a different object, because it is
    // the clone's block rather than the one the record was taken from.
    check("in the document it was resolved against, not the one it came from",
      back.block !== one && modelFlatten(copy).includes(back.block));
    check("and the same for the other end",
      back.to.block.id === other.id && back.to.block !== other);
    check("with the offsets untouched", back.offset === 4 && back.to.offset === 2);

    check("a record naming a block this document has not got resolves to nothing",
      modelResolveSelection(copy, { block: 999999, offset: 0 }) === null);
    check("and no record resolves to none", modelResolveSelection(copy, null) === null);
    // An end that has gone takes the range down to a caret rather than the
    // whole selection down to nothing: the position that survived is still a
    // place the document has.
    check("an end that has gone leaves the caret that has not",
      modelResolveSelection(copy, { block: one.id, offset: 1, to: { block: 999999, offset: 0 } }).to === undefined);

    // The lookup reaches a nested block, which is most of this repo's prose.
    const nested = modelFlatten(doc).find((b) => b.parent && b.parent.parent);
    check("the lookup reaches a block that is not top level",
      !!nested && modelBlockById(doc, nested.id) === nested);
    check("and finds the clone's copy of it in the clone",
      modelBlockById(copy, nested.id) !== nested && modelBlockById(copy, nested.id).id === nested.id);

    // The counter comes across, so a restored state mints the ids it would have
    // minted the first time rather than colliding with what is on screen.
    doc = parse(src);
    check("the id counter comes across with the clone",
      modelForkDocument(doc).nextId === doc.nextId);
    check("and so does the prefix", modelForkDocument(doc).prefix === doc.prefix);

  }

  // ── Marks: slice 7's step 3 ───────────────────────────────────────────────
  //
  // Bold, italic and strikethrough as commands over a block's inline tree. The
  // instrument is a re-parse fixpoint, because comparing bytes would be
  // vacuous: apply a mark, emit the block, parse what came out, and the tree
  // the parser builds has to carry the mark on exactly the characters it was
  // given and change nothing else. Whitespace is left out of the comparison,
  // since a mark never covers it at its edge and that is a rule, not a loss.
  {
    const KINDS = ["strong", "em", "strike"];
    // Which characters of a block's text carry each kind, as a string per
    // kind: "1" marked, "0" not, " " for whitespace nobody compares.
    const marksOf = (nodes) => {
      const out = { strong: "", em: "", strike: "", whole: "" };
      (function walk(list, path) {
        for (const node of list || []) {
          if (node.children) { walk(node.children, path.concat(node.kind)); continue; }
          const text = modelInlineText([node]);
          // By UTF-16 unit, the way every offset here counts.
          for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            for (const kind of KINDS) out[kind] += /\s/.test(ch) ? " " : path.includes(kind) ? "1" : "0";
            out.whole += node.kind === "text" ? "0" : "1";
          }
        }
      })(nodes, []);
      return out;
    };
    // The top-level block the leaf lives in, emitted and parsed again, with the
    // document's reference definitions after it so `[text][label]` still
    // resolves. Not the leaf alone: a list item's second paragraph carries its
    // continuation indent, and four spaces at the top of a file are code.
    const reparse = (doc, block) => {
      let top = block;
      while (top.parent) top = top.parent;
      const index = leavesOf({ blocks: [top] }).indexOf(block);
      const defs = modelFlatten(doc).filter((b) => !b.children && !b.inlines && b.source && /^\s*\[/.test(b.source))
        .map((b) => b.source.trim());
      const src = modelSerialise({ prefix: "", blocks: [top] }, (b) => modelEmitLeaf(b, md, doc));
      const again = parse(src + (defs.length ? "\n\n" + defs.join("\n") : "") + "\n");
      return leavesOf(again)[index] || null;
    };
    const rangesFor = (block) => {
      const length = modelInlineText(block.inlines).length;
      if (length < 2) return [];
      const third = Math.max(1, Math.floor(length / 3));
      const ranges = [[0, length], [0, third], [length - third, length], [third, Math.max(third + 1, length - third)]];
      const spans = [];
      (function walk(list, offset, inMark) {
        for (const node of list || []) {
          if (node.children) {
            if (node.kind === "link" || node.kind === "strong" || node.kind === "em" || node.kind === "strike") spans.push(offset);
            offset = walk(node.children, offset, true);
            continue;
          }
          offset += modelInlineText([node]).length;
        }
        return offset;
      })(block.inlines, 0, false);
      for (const edge of spans.slice(0, 2)) ranges.push([Math.max(0, edge - 2), Math.min(length, edge + 2)]);
      // A selection never ends inside a surrogate pair, so neither does a range.
      const text = modelInlineText(block.inlines);
      const low = (at) => /[\uDC00-\uDFFF]/.test(text[at] || "");
      return ranges.map(([a, b]) => [low(a) ? a + 1 : a, low(b) ? b + 1 : b]).filter(([a, b]) => b > a);
    };

    // Two questions per range. **Does the file say what the model holds?** —
    // the re-parsed tree carries exactly the marks the edited tree does, and the
    // same text. That is the fixpoint, and it is what stops a mark being written
    // that comes back as literal asterisks. **Did the edit do what was asked,
    // within the rules?** — outside the range nothing moved, and inside it every
    // character carries the mark as asked unless it is punctuation the flanking
    // rule moved to the mark's edge.
    const punct = /[\p{P}\p{S}\uFFFC`$]/u;
    let trials = 0;
    let refusals = 0;
    const unfaithful = [];
    const refusedSample = [];
    const unasked = [];
    for (const file of ORACLE_FILES) {
      const doc = parse(repoFile(file));
      const env = modelReferenceEnv(doc, md);
      for (const leaf of leavesOf(doc).filter((b) => b.inlines)) {
        for (const kind of KINDS) {
          for (const [from, to] of rangesFor(leaf)) {
            for (const on of [true, false]) {
              const copy = modelForkDocument(doc);
              const block = modelBlockById(copy, leaf.id);
              const before = marksOf(block.inlines);
              const text = modelInlineText(block.inlines);
              if (!modelSetMark(block, from, to, kind, on, md, undefined, env)) {
                refusals++;
                if (refusedSample.length < 6) refusedSample.push(`${kind} ${on ? "on" : "off"} ` +
                  JSON.stringify(text.slice(Math.max(0, from - 8), to + 8)) + ` [${from},${to})`);
                continue;
              }
              trials++;
              const held = marksOf(block.inlines);
              const again = reparse(copy, block);
              const said = again ? marksOf(again.inlines) : null;
              const where = `${file} #${leaf.id} ${kind} ${on ? "on" : "off"} [${from},${to}): ` +
                JSON.stringify(modelEmitLeaf(block, md, copy)).slice(0, 140);
              // This includes a line left starting with a block marker —
              // `0. Spike` once the bold that shielded it is gone — which was
              // counted apart until modelEscapeLineStarts closed it.
              if (!again || modelInlineText(again.inlines) !== text || KINDS.some((k) => said[k] !== held[k])) {
                unfaithful.push(where);
              }
              // A code span or an equation is marked whole, and punctuation
              // moves to whichever side of a delimiter the parser can read.
              const asked = [...held[kind]].every((c, i) => {
                if (c === " " || before.whole[i] === "1" || punct.test(text[i])) return true;
                if (i < from || i >= to) return c === before[kind][i];
                return c === (on ? "1" : "0");
              }) && KINDS.filter((k) => k !== kind).every((k) => held[k] === before[k]);
              if (!asked) unasked.push(where);
            }
          }
        }
      }
    }
    check(`a mark given or taken over ${trials} ranges across the oracle is read back by the parser exactly as the model holds it` +
      (unfaithful.length ? `, but ${unfaithful.length} were not: ${unfaithful.slice(0, 4).join(" | ")}` : ""),
      unfaithful.length === 0);
    check(`and each of those ${trials} did what was asked, moving only whitespace and edge punctuation` +
      (unasked.length ? `, but ${unasked.length} did not: ${unasked.slice(0, 4).join(" | ")}` : ""),
      unasked.length === 0);
    check(`and the sweep measured something: ${trials} ranges changed, ${refusals} refused, such as ${refusedSample.join(" | ")}`,
      trials > 1000);

    // One case per rule, each a whole document so the emitted bytes are read.
    const marked = (src, from, to, kind, on, spell) => {
      const doc = parse(src);
      const block = modelFlatten(doc).find((b) => !b.children && b.inlines);
      modelSetMark(block, from, to, kind, on, md, spell ?? modelMarkPreference(doc, kind));
      return modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc));
    };
    check("adjacent marks of one kind merge: bolding b in **a**b**c** gives one mark",
      marked("**a**b**c**\n", 1, 2, "strong", true) === "**abc**\n");
    check("removing a mark from its middle splits it in two",
      marked("**abc** d\n", 1, 2, "strong", false) === "**a**b**c** d\n");
    check("and each half keeps the original spelling",
      marked("__a b c__\n", 2, 3, "strong", false) === "__a__ b __c__\n");
    check("a new mark is spelt the way the document already spells that mark",
      marked("_one_ and two\n", 8, 11, "em", true) === "_one_ and _two_\n");
    check("a document with none of the mark yet takes the fallback it is given",
      marked("plain words\n", 0, 5, "em", true, "_") === "_plain_ words\n");
    check("`_` mid-word is spelt `*`, or it comes back as literal underscores",
      marked("_x_ foobar\n", 5, 8, "em", true) === "_x_ foo*bar*\n");
    check("whitespace at a mark's edge moves outside it",
      marked("a foo b\n", 1, 6, "strong", true) === "a **foo** b\n");
    check("a mark over a whole link goes outside it",
      marked("see [the docs](u) now\n", 4, 12, "strong", true) === "see **[the docs](u)** now\n");
    check("and a mark that sat inside a link stays inside when something else changes",
      marked("[**b**](u) c\n", 2, 3, "em", true) === "[**b**](u) *c*\n");
    check("a mark across a link's edge marks each side where it is",
      marked("a [b c](u)\n", 0, 3, "strong", true) === "**a** [**b** c](u)\n");
    check("strikethrough is `~~`",
      marked("gone now\n", 0, 4, "strike", true) === "~~gone~~ now\n");
    check("a code span is marked whole, never split",
      marked("run `npm test` now\n", 4, 7, "strong", true) === "run **`npm test`** now\n");

    // The toggle: off only when everything selected already has it.
    {
      const doc = parse("one two\n");
      const block = doc.blocks[0];
      const sel = { block, offset: 0, to: { block, offset: 3 } };
      modelToggleMark(doc, sel, "strong", md);
      const once = modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc));
      modelToggleMark(doc, sel, "strong", md);
      const twice = modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc));
      check("toggling bold on a plain word bolds it", once === "**one** two\n");
      check("and toggling it again takes it off", twice === "one two\n");
    }
    {
      const doc = parse("**one** two\n");
      const block = doc.blocks[0];
      check("a range only partly bold is not covered", modelMarkCovers(block, 0, 7, "strong") === false);
      modelToggleMark(doc, { block, offset: 0, to: { block, offset: 7 } }, "strong", md);
      check("so the toggle adds, and the two become one mark",
        modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc)) === "**one two**\n");
    }
    {
      const doc = parse("first para\n\nsecond para\n");
      const [a, b] = doc.blocks;
      const changed = modelToggleMark(doc, { block: a, offset: 6, to: { block: b, offset: 6 } }, "em", md);
      check("a selection across two blocks marks the part of each it covers",
        changed.length === 2 && modelSerialise(doc, (x) => modelEmitLeaf(x, md, doc)) === "first *para*\n\n*second* para\n");
    }
    {
      // What the Format menu's checkmark shows.
      const doc = parse("plain **bold** end\n");
      const block = doc.blocks[0];
      check("a caret inside bold text reads bold", modelMarkState(doc, { block, offset: 8 }, "strong") === "all");
      check("a caret at the end of bold text reads bold, by the boundary rule",
        modelMarkState(doc, { block, offset: 10 }, "strong") === "all");
      check("a caret just before it does not", modelMarkState(doc, { block, offset: 6 }, "strong") === "none");
      check("a selection wholly inside it reads all",
        modelMarkState(doc, { block, offset: 7, to: { block, offset: 9 } }, "strong") === "all");
      check("a selection half in it reads mixed",
        modelMarkState(doc, { block, offset: 3, to: { block, offset: 9 } }, "strong") === "mixed");
      check("and one outside it reads none",
        modelMarkState(doc, { block, offset: 0, to: { block, offset: 4 } }, "strong") === "none");
    }
    check("a selection holding only whitespace has nothing to mark",
      modelMarkCovers(parse("a  b\n").blocks[0], 1, 3, "strong") === null);

    // ── Inline code and links: slice 7's step 4 ─────────────────────────────
    //
    // The same instrument as the marks: wrap a spread of ranges in every
    // inline-bearing block of the oracle in a link, and separately in a code
    // span, and the parser has to read each back with the same text, marks and
    // links the model holds.
    {
      let linked = 0;
      let coded = 0;
      let refusedLink = 0;
      let refusedCode = 0;
      const misread = [];
      for (const file of ORACLE_FILES) {
        const doc = parse(repoFile(file));
        const env = modelReferenceEnv(doc, md);
        for (const leaf of leavesOf(doc).filter((b) => b.inlines)) {
          for (const [from, to] of rangesFor(leaf)) {
            for (const what of ["link", "code"]) {
              const copy = modelForkDocument(doc);
              const block = modelBlockById(copy, leaf.id);
              const result = what === "link"
                ? modelSetLink(block, from, to, "https://x.example/", md, env)
                : modelToggleCode(block, from, to, md, env);
              if (!result) { if (what === "link") refusedLink++; else refusedCode++; continue; }
              if (what === "link") linked++; else coded++;
              const again = reparse(copy, block);
              if (!again || modelInlineSignature(again.inlines) !== modelInlineSignature(block.inlines)) {
                misread.push(`${file} #${leaf.id} ${what} [${from},${to}): ` +
                  JSON.stringify(modelEmitLeaf(block, md, copy)).slice(0, 140));
              }
            }
          }
        }
      }
      check(`a link made over ${linked} ranges and a code span over ${coded} across the oracle are read back ` +
        `by the parser exactly as the model holds them` +
        (misread.length ? `, but ${misread.length} were not: ${misread.slice(0, 4).join(" | ")}` : ""),
        misread.length === 0);
      check(`and the sweep measured something: ${refusedLink} links and ${refusedCode} code spans refused`,
        linked > 1000 && coded > 500);
    }

    const edited = (src, f) => {
      const doc = parse(src);
      const block = modelFlatten(doc).find((b) => !b.children && b.inlines);
      const result = f(block, doc);
      return { result, out: modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc)) };
    };
    // The fence is computed, which closes the latent bug the plan named.
    check("a code span's run is longer than any run inside it", modelCodeSpanFence("a`b").markup === "``");
    check("and padded when its content starts or ends with a backtick", modelCodeSpanFence("`a").raw === " `a ");
    check("and when it starts and ends with a space", modelCodeSpanFence(" a ").raw === "  a  ");
    check("typing a backtick into a code span writes a span that still fences it",
      edited("`a`\n", (b) => modelInlineSplice(b, 1, 1, "`")).out === "`` a` ``\n");
    check("Code over a range makes a code span of its text",
      edited("run npm test now\n", (b) => modelToggleCode(b, 4, 12, md)).out === "run `npm test` now\n");
    check("and drops the marks inside it, which a code span cannot hold",
      edited("a *b* c\n", (b) => modelToggleCode(b, 0, 5, md)).out === "`a b c`\n");
    check("a caret inside a code span turns it back into text",
      edited("run `npm test` now\n", (b) => modelToggleCode(b, 6, 6, md)).out === "run npm test now\n");
    check("a code span is refused over an equation, which it cannot hold",
      edited("a $x$ b\n", (b) => modelToggleCode(b, 0, 3, md)).result === null);
    check("and over a range that is only whitespace",
      edited("a  b\n", (b) => modelToggleCode(b, 1, 3, md)).result === null);
    check("a link over a range wraps it, with tokens from the parser",
      edited("see the docs now\n", (b) => modelSetLink(b, 4, 12, "https://x.example", md)).out ===
        "see [the docs](https://x.example) now\n");
    check("a link inside bold text stays inside the bold",
      edited("**bold words here**\n", (b) => modelSetLink(b, 5, 10, "u", md)).out === "**bold [words](u) here**\n");
    check("a mark the link only partly covers is split at its edge",
      edited("**ab** cd\n", (b) => modelSetLink(b, 1, 5, "u", md)).out === "**a**[**b** cd](u)\n");
    check("a link over a range holding a link replaces it, since links cannot nest",
      edited("x [a](u) y z\n", (b) => modelSetLink(b, 0, 10, "v", md)).out === "[x a y z](v)\n");
    check("a new address retargets the link the caret is in",
      edited("see [docs](a) now\n", (b) => modelSetLink(b, 5, 5, "b", md)).out === "see [docs](b) now\n");
    check("an empty one unwraps it",
      edited("see [docs](a) now\n", (b) => modelSetLink(b, 5, 5, "", md)).out === "see docs now\n");
    check("retargeting a reference link writes it inline and leaves the definition alone",
      edited("see [docs][d] now\n\n[d]: a\n", (b, doc) => modelSetLink(b, 5, 5, "b", md, modelReferenceEnv(doc, md))).out ===
        "see [docs](b) now\n\n[d]: a\n");
    check("the same address leaves a link exactly as it was",
      edited("see [docs][d] now\n\n[d]: a\n", (b, doc) => modelSetLink(b, 5, 5, "a", md, modelReferenceEnv(doc, md))).result === null);
    check("at a bare caret the address is inserted as its own link text",
      edited("go here\n", (b) => modelSetLink(b, 3, 3, "https://e.example", md)).out ===
        "go [https://e.example](https://e.example)here\n");
    check("a paragraph whose line ends in a space can still be edited and written back",
      edited("Go \n", (b) => modelInlineSplice(b, 2, 2, "x")).out === "Gox\n");
    {
      // What the Format menu's check beside Code shows.
      const doc = parse("run `npm test` now\n\n```\nfenced\n```\n");
      const [para, fence] = doc.blocks;
      check("a caret inside a code span reads as code", modelCodeState(doc, { block: para, offset: 6 }) === "all");
      check("and one at its end too, by the boundary rule", modelCodeState(doc, { block: para, offset: 12 }) === "all");
      check("a caret just before it does not", modelCodeState(doc, { block: para, offset: 4 }) === "none");
      check("a selection half in it reads mixed",
        modelCodeState(doc, { block: para, offset: 0, to: { block: para, offset: 8 } }) === "mixed");
      check("a caret in a fenced code block reads as code", modelCodeState(doc, { block: fence, offset: 2 }) === "all");
    }
    // ── Block kinds and the code block: slice 7's step 5 ─────────────────────
    {
      let kinds = 0;
      let fences = 0;
      let refusedKind = 0;
      const wrong = [];
      for (const file of ORACLE_FILES) {
        const doc = parse(repoFile(file));
        for (const leaf of leavesOf(doc).filter((b) => b.inlines && (b.kind === "paragraph" || b.kind === "heading"))) {
          const text = modelInlineText(leaf.inlines).replace(/\n/g, " ");
          for (let level = 0; level <= 6; level++) {
            const copy = modelForkDocument(doc);
            const block = modelBlockById(copy, leaf.id);
            if (!modelSetHeading(copy, block, level, md)) { refusedKind++; continue; }
            kinds++;
            const again = reparse(copy, block);
            const kind = level ? "heading" : "paragraph";
            const back = again ? modelInlineText(again.inlines) : null;
            if (!again || again.kind !== kind || (level && again.level !== level) ||
                (level ? back !== text : back.replace(/\n/g, " ") !== text)) {
              wrong.push(`${file} #${leaf.id} -> ${level ? "h" + level : "p"}: ` + JSON.stringify(modelEmitLeaf(block, md, copy)).slice(0, 120));
            }
          }
          if (leaf.kind !== "paragraph") continue;
          const copy = modelForkDocument(doc);
          const block = modelBlockById(copy, leaf.id);
          const plain = modelPlainText(block.inlines);
          const fence = modelMakeFence(copy, [block], md);
          if (!fence) { wrong.push(`${file} #${leaf.id} -> fence refused`); continue; }
          fences++;
          let top = fence;
          while (top.parent) top = top.parent;
          const src = modelSerialise({ prefix: "", blocks: [top] }, (b) => modelEmitLeaf(b, md, copy));
          // The fence at the leaf's own position: the block may hold others.
          const index = leavesOf({ blocks: [top] }).indexOf(fence);
          const parsedFence = leavesOf(parse(src))[index];
          const fenceToken = parsedFence && parsedFence.kind === "fence" && parsedFence.tokens.find((t) => t.type === "fence");
          const fenceText = fenceToken ? fenceToken.content : null;
          if (fenceText !== plain + "\n") wrong.push(`${file} #${leaf.id} -> fence reads back as ` + JSON.stringify(src).slice(0, 120));
        }
      }
      check(`every paragraph and heading in the oracle made each of the seven kinds, ${kinds} times, and every ` +
        `paragraph made a code block, ${fences} times, is read back by the parser as that kind with its text` +
        (wrong.length ? `, but ${wrong.length} were not: ${wrong.slice(0, 4).join(" | ")}` : ""), wrong.length === 0);
      check(`and the sweep measured something: ${refusedKind} kind changes refused or already that kind`,
        kinds > 1000 && fences > 300);
    }

    // ── Lists: slice 7's step 6 ──────────────────────────────────────────────
    {
      // The top-level block an edit touched and the one either side of it,
      // rendered by the model and by the parser from what the model emits.
      const agrees = (doc, block) => {
        let top = block;
        while (top.parent) top = top.parent;
        const index = doc.blocks.indexOf(top);
        const chunk = doc.blocks.slice(Math.max(0, index - 1), index + 2);
        const src = modelSerialise({ prefix: "", blocks: chunk }, (b) => modelEmitLeaf(b, md, doc));
        // The document's reference definitions go along, as in the marks
        // sweep, or a neighbour's `[text][label]` renders as literal text.
        const env = modelReferenceEnv(doc, md);
        // Less the empty paragraphs, which markdown-it never renders.
        const mine = modelRenderDocument({ blocks: chunk }, md, {}).replace(/<p><\/p>\n?/g, "");
        return mine === md.renderer.render(md.parse(src, env), md.options, env);
      };
      let done = 0;
      let refused = 0;
      const wrong = [];
      for (const file of ORACLE_FILES) {
        const doc = parse(repoFile(file));
        const trials = [];
        // Paragraphs outside a list item: what the input layer wraps. One in an
        // item takes the unwrap-or-switch path instead.
        for (const leaf of leavesOf(doc).filter((b) => b.kind === "paragraph" && b.inlines && !modelItemAncestor(b))) {
          for (const ordered of [false, true]) {
            trials.push([`wrap #${leaf.id} ${ordered ? "ol" : "ul"}`, (d) => modelWrapList(d, [modelBlockById(d, leaf.id)], ordered, md)]);
          }
        }
        for (const list of modelFlatten(doc).filter((b) => b.kind === "list")) {
          trials.push([`switch #${list.id}`, (d) => {
            const target = modelBlockById(d, list.id);
            return modelSwitchList(d, target, !modelListOrdered(target), md) ? target : null;
          }]);
          for (const item of list.children.filter((child) => child.kind === "item")) {
            trials.push([`unwrap #${item.id}`, (d) => {
              const moved = modelUnwrapItems(d, modelBlockById(d, list.id), [modelBlockById(d, item.id)], md);
              return moved && moved[0];
            }]);
          }
        }
        for (const [label, run] of trials) {
          const copy = modelForkDocument(doc);
          let touched = null;
          try { touched = run(copy); } catch (error) { wrong.push(`${file} ${label} threw ${error.message}`); continue; }
          if (!touched || !modelSettleLists(copy, touched, md)) { refused++; continue; }
          done++;
          if (!agrees(copy, touched)) wrong.push(`${file} ${label}`);
        }
      }
      check(`every paragraph outside a list item in the oracle wrapped into each kind of list, every list switched and every item ` +
        `unwrapped, ${done} times, renders as the parser reads it back` +
        (wrong.length ? `, but ${wrong.length} did not: ${wrong.slice(0, 5).join(" | ")}` : ""), wrong.length === 0);
      check(`and the sweep measured something: ${refused} refused by the parser's own reading`, done > 800);
    }

    // ── Insert and Clear: slice 7's step 7 ───────────────────────────────────
    {
      // The model's rendering of the touched blocks, with the empty paragraphs
      // it keeps for a caret left out, against the parser's reading of what it
      // writes — the document's reference definitions included.
      const agrees = (doc, block) => {
        let top = block;
        while (top.parent) top = top.parent;
        const index = doc.blocks.indexOf(top);
        const chunk = doc.blocks.slice(Math.max(0, index - 1), index + 2);
        const src = modelSerialise({ prefix: "", blocks: chunk }, (b) => modelEmitLeaf(b, md, doc));
        const env = modelReferenceEnv(doc, md);
        const mine = modelRenderDocument({ blocks: chunk }, md, {}).replace(/<p><\/p>\n?/g, "");
        return mine === md.renderer.render(md.parse(src, env), md.options, env);
      };
      let rules = 0;
      let tocs = 0;
      let refused = 0;
      const wrong = [];
      const toc = "- [One](#one)\n  - [Two](#two)\n";
      for (const file of ORACLE_FILES) {
        const doc = parse(repoFile(file));
        for (const leaf of leavesOf(doc).filter((b) => b.kind === "paragraph" && b.inlines)) {
          const length = modelInlineText(leaf.inlines).length;
          for (const offset of [0, Math.floor(length / 2), length]) {
            const copy = modelForkDocument(doc);
            const made = modelInsertRule(copy, modelBlockById(copy, leaf.id), offset, md);
            if (!made || !modelSettleShape(copy, made.rule, md)) { refused++; continue; }
            rules++;
            if (!agrees(copy, made.rule)) wrong.push(`${file} rule in #${leaf.id} at ${offset}`);
          }
        }
        for (const top of doc.blocks.filter((b) => b.kind !== "gap")) {
          const copy = modelForkDocument(doc);
          const first = modelInsertAfter(copy, modelBlockById(copy, top.id), parse(toc).blocks);
          if (!first || !modelSettleShape(copy, first, md)) { refused++; continue; }
          tocs++;
          if (!agrees(copy, first)) wrong.push(`${file} toc after #${top.id}`);
        }
      }
      check(`a rule at the start, middle and end of every paragraph in the oracle, ${rules} times, and a table ` +
        `of contents after every top-level block, ${tocs} times, render as the parser reads them back` +
        (wrong.length ? `, but ${wrong.length} did not: ${wrong.slice(0, 5).join(" | ")}` : ""), wrong.length === 0);
      check(`and the sweep measured something: ${refused} refused by the parser's own reading`, rules > 1500 && tocs > 100);
    }

    const blockEdit = (src, f) => {
      const doc = parse(src);
      const result = f(doc, modelFlatten(doc).filter((b) => !b.children));
      return { result, out: modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc)) };
    };
    check("a paragraph becomes a heading, its line breaks spaces",
      blockEdit("Some text\nmore\n", (d, l) => modelSetHeading(d, l[0], 2, md)).out === "## Some text more\n");
    check("an ATX heading keeps its closing run at a new level",
      blockEdit("# Title #\n", (d, l) => modelSetHeading(d, l[0], 3, md)).out === "### Title #\n");
    check("a setext heading keeps its underline between levels 1 and 2",
      blockEdit("Title\n=====\n", (d, l) => modelSetHeading(d, l[0], 2, md)).out === "Title\n-----\n");
    check("and becomes ATX at a level setext has not got",
      blockEdit("Title\n=====\n", (d, l) => modelSetHeading(d, l[0], 4, md)).out === "#### Title\n");
    check("a heading becomes a paragraph",
      blockEdit("## Head\n\nnext\n", (d, l) => modelSetHeading(d, l[0], 0, md)).out === "Head\n\nnext\n");
    check("a heading inside a list item is refused",
      blockEdit("- item\n", (d, l) => modelSetHeading(d, l[0], 1, md)).result === false);
    check("and one inside a quote is fine",
      blockEdit("> quoted\n", (d, l) => modelSetHeading(d, l[0], 1, md)).out === "> # quoted\n");
    check("whole blocks become one code block of their text, an equation as its source",
      blockEdit("a **b**\n\nc $x$\n\nafter\n", (d, l) => modelMakeFence(d, [l[0], l[1]], md)).out ===
        "```\na b\nc $x$\n```\n\nafter\n");
    check("a bullet's paragraph becomes a code block nested in the bullet, marker and all",
      blockEdit("- one\n- two\n", (d, l) => modelMakeFence(d, [l[0]], md)).out === "- ```\n  one\n  ```\n- two\n");
    check("the fence is longer than any run inside the code",
      blockEdit("```inside\n\n", (d, l) => modelMakeFence(d, [l[0]], md)).out.startsWith("````\n") ||
      blockEdit("has ``` inside\n", (d, l) => modelMakeFence(d, [l[0]], md)).out === "```\nhas ``` inside\n```\n");
    check("the fence takes the document's own fence character",
      blockEdit("~~~\nx\n~~~\n\nnew para\n", (d, l) => modelMakeFence(d, [l[1]], md)).out === "~~~\nx\n~~~\n\n~~~\nnew para\n~~~\n");
    check("two bullets are not one code block", blockEdit("- one\n- two\n", (d, l) => modelMakeFence(d, [l[0], l[1]], md)).result === null);
    const listEdit = (src, f) => {
      const doc = parse(src);
      const all = modelFlatten(doc);
      const result = f(doc, all.filter((b) => !b.children && b.kind !== "gap"), all.filter((b) => b.kind === "list"));
      const settled = result ? modelSettleLists(doc, Array.isArray(result) ? result[0] : result.kind ? result : doc.blocks[0], md) : false;
      return { result, settled, out: modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc)) };
    };
    check("paragraphs become one tight list with an item each",
      listEdit("one\n\ntwo\n\nthree\n", (d, l) => modelWrapList(d, l.slice(0, 2), false, md)).out === "- one\n- two\n\nthree\n");
    check("a numbered list is numbered from 1",
      listEdit("one\n\ntwo\n", (d, l) => modelWrapList(d, l, true, md)).out === "1. one\n2. two\n");
    check("a new list takes the bullet the document already uses, and joins one beside it",
      listEdit("* x\n\none\n", (d, l) => modelWrapList(d, [l[1]], false, md)).out === "* x\n* one\n");
    check("and a document with no list of that kind takes the fallback it is given",
      listEdit("one\n", (d, l) => modelWrapList(d, l, false, md, { bullet: "+ " })).out === "+ one\n");
    check("a list inside a quote keeps the quote's chain",
      listEdit("> one\n>\n> two\n", (d, l) => modelWrapList(d, l, false, md)).out === "> - one\n> - two\n");
    check("a paragraph inside an item becomes a nested list at the item's column",
      listEdit("- item\n\n  para\n", (d, l) => modelWrapList(d, [l[1]], false, md)).out === "- item\n\n  - para\n");
    check("a heading cannot go into a list",
      listEdit("# H\n", (d, l) => modelWrapList(d, l, false, md)).result === null);
    check("unwrapping the middle item splits the list around it",
      listEdit("- a\n- b\n- c\n", (d, l, lists) => modelUnwrapItems(d, lists[0], [lists[0].children[1]], md)).out ===
        "- a\n\nb\n\n- c\n");
    check("unwrapping an item takes its fence out with it, lines and all",
      listEdit("- a\n\n  ```\n  code\n  ```\n", (d, l, lists) => modelUnwrapItems(d, lists[0], lists[0].children.slice(), md)).out ===
        "a\n\n```\ncode\n```\n");
    check("unwrapping a nested item leaves its paragraph in the outer item, not run into it",
      listEdit("- a\n  - b\n  - c\n", (d, l, lists) => modelUnwrapItems(d, lists[1], [lists[1].children[0]], md)).out ===
        "- a\n\n  b\n\n  - c\n");
    check("switching a list switches every one of its items, and leaves a nested list alone",
      listEdit("- a\n- b\n  - nested\n", (d, l, lists) => modelSwitchList(d, lists[0], true, md) && lists[0]).out ===
        "1. a\n2. b\n   - nested\n");
    check("a switched list beside a list of its new kind joins it, and the numbers it joined stay as written",
      listEdit("- a\n- b\n\n1. x\n1. y\n", (d, l, lists) => {
        modelSwitchList(d, lists[0], true, md);
        return modelJoinAdjacentList(d, lists[0], md, true);
      }).out === "1. a\n1. b\n\n1. x\n1. y\n");
    check("and a wider marker moves what is under it",
      listEdit("- a\n\n  more\n- b\n", (d, l, lists) => modelSwitchList(d, lists[0], true, md) && lists[0]).out ===
        "1. a\n\n   more\n2. b\n");
    check("a rule at the caret splits the paragraph, trimmed at the cut, with a blank line above",
      blockEdit("Alpha beta\n", (d, l) => modelInsertRule(d, l[0], 6, md)).out === "Alpha\n\n---\n\nbeta\n");
    check("a rule is spelt the way the document already spells one",
      blockEdit("***\n\nAlpha\n", (d, l) => modelInsertRule(d, l[1], 5, md)).out === "***\n\nAlpha\n\n***\n");
    check("and a rule as the last block keeps a paragraph after it for the caret",
      (() => { const d = parse("Alpha\n"); modelInsertRule(d, d.blocks[0], 5, md);
        return d.blocks[d.blocks.length - 1].kind === "paragraph"; })());
    check("a rule at the start of a bullet is refused, since it would empty the bullet",
      (() => { const d = parse("- one\n- two\n"); const leaf = modelFlatten(d).find((b) => b.kind === "paragraph");
        const made = modelInsertRule(d, leaf, 0, md); return !made || !modelSettleShape(d, made.rule, md); })());
    check("but one in the middle of a bullet is fine",
      (() => { const d = parse("- one two\n- three\n"); const leaf = modelFlatten(d).find((b) => b.kind === "paragraph");
        const made = modelInsertRule(d, leaf, 4, md); return !!made && modelSettleShape(d, made.rule, md); })());
    check("a table of contents goes in after the caret's top-level block",
      blockEdit("# A\n\ntext\n", (d, l) => modelInsertAfter(d, l[0], parse("- [A](#a)\n").blocks)).out ===
        "# A\n\n- [A](#a)\n\ntext\n");
    check("and at the start when the caret is not in the document",
      blockEdit("# A\n", (d) => modelInsertAfter(d, null, parse("- [A](#a)\n").blocks)).out === "- [A](#a)\n\n# A\n");
    check("clearing leaves one empty paragraph and writes nothing",
      (() => { const d = parse("# A\n\n| a |\n|---|\n| 1 |\n"); modelClearDocument(d, md);
        return d.blocks.length === 1 && d.blocks[0].kind === "paragraph" &&
          modelSerialise(d, (b) => modelEmitLeaf(b, md, d)) === ""; })());
    check("a code block turns back into literal text, a paragraph per run of lines",
      blockEdit("```\nline **one**\n\nline two\n```\n\nafter\n", (d, l) => modelUnfence(d, l[0], md)).out ===
        "line \\*\\*one**\n\nline two\n\nafter\n");
    check("the link a caret sits in is found", !!modelLinkAt(parse("a [b](u) c\n").blocks[0], 3, 3));
    check("and none is found outside one", modelLinkAt(parse("a [b](u) c\n").blocks[0], 1, 1) === null);

    // ── A block marker at a line's start ──
    //
    // modelEscapeLineStarts: an edited leaf whose content would start a block
    // gets one backslash at the line the parser blames. Each case is a whole
    // document, so the affixes are in the bytes, and each case that expects an
    // escape was confirmed to fail with it disabled; the ones that expect none
    // are controls against escaping too much. `edits` are [from, to, text],
    // applied last first so earlier offsets hold.
    const typed = (src, ...edits) => {
      const doc = parse(src);
      const block = modelFlatten(doc).find((b) => !b.children && b.inlines);
      for (const [from, to, text] of edits.reverse()) modelInlineSplice(block, from, to, text);
      return modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc));
    };
    check("unbolding `**0. Spike**` at an item's start escapes the ordered marker's dot",
      marked("- **0. Spike** done\n", 0, 8, "strong", false) === "- 0\\. Spike done\n");
    check("typing `1. foo` into a paragraph escapes the dot, not the digit",
      typed("x\n", [0, 1, "1. foo"]) === "1\\. foo\n");
    check("and the `)` spelling of an ordered marker escapes the `)`",
      typed("x\n", [0, 1, "1) foo"]) === "1\\) foo\n");
    check("an ATX heading marker is escaped", typed("x\n", [0, 1, "# h"]) === "\\# h\n");
    check("a blockquote marker is escaped", typed("x\n", [0, 1, "> q"]) === "\\> q\n");
    check("a `-` bullet is escaped", typed("x\n", [0, 1, "- a"]) === "\\- a\n");
    check("a `+` bullet is escaped", typed("x\n", [0, 1, "+ a"]) === "\\+ a\n");
    check("a `*` bullet is escaped", typed("x\n", [0, 1, "* a"]) === "\\* a\n");
    check("a bare bullet marker with nothing after it is escaped", typed("x\n", [0, 1, "-"]) === "\\-\n");
    check("a `---` rule is escaped", typed("x\n", [0, 1, "---"]) === "\\---\n");
    check("a `***` rule is escaped", typed("x\n", [0, 1, "***"]) === "\\***\n");
    check("a `___` rule is escaped", typed("x\n", [0, 1, "___"]) === "\\___\n");
    check("a `===` setext underline on a continuation line is escaped",
      typed("foo\nbar\n", [4, 7, "==="]) === "foo\n\\===\n");
    check("and so is a `---` one, which would make a heading rather than a rule",
      typed("foo\nbar\n", [4, 7, "---"]) === "foo\n\\---\n");
    check("a backtick fence is escaped at its first backtick", typed("x\n", [0, 1, "```js"]) === "\\```js\n");
    check("a tilde fence is escaped", typed("x\n", [0, 1, "~~~"]) === "\\~~~\n");
    check("four spaces of indent left at the start are dropped, or the paragraph is code",
      typed("a    code\n", [0, 1, ""]) === "code\n");
    check("a bullet on a continuation line is escaped, which would otherwise interrupt the paragraph",
      typed("foo\nbar\n", [4, 7, "- x"]) === "foo\n\\- x\n");
    check("an ordered marker on a continuation line is escaped when it could interrupt",
      typed("foo\nbar\n", [4, 7, "1. x"]) === "foo\n1\\. x\n");
    check("and left alone when it could not — only `1.` interrupts a paragraph",
      typed("foo\nbar\n", [4, 7, "2. x"]) === "foo\n2. x\n");
    check("a table's delimiter row is escaped, since that is the line that makes it a table",
      typed("a\nb\nc\n", [2, 3, "x | y"], [4, 5, "--|--"]) === "a\nx | y\n\\--|--\n");
    check("a reference definition is escaped at its colon, leaving its label whole",
      typed("x\n", [0, 1, "[a]: /u"]) === "[a]\\: /u\n");
    check("an HTML block start is left alone, because the parser is configured without HTML",
      typed("x\n", [0, 1, "<div>"]) === "<div>\n");
    check("a marker inside a quote is escaped after the chain",
      typed("> q\n", [0, 1, "# h"]) === "> \\# h\n");
    check("a marker opening an item's content is escaped after the item's own marker",
      typed("- a\n", [0, 1, "- b"]) === "- \\- b\n");
    check("a setext heading's content lines are judged as a paragraph's",
      typed("Title\n=====\n", [0, 5, "- x"]) === "\\- x\n=====\n");
    check("an ATX heading's content is not at a line's start and is left alone",
      typed("# T\n", [0, 1, "- x"]) === "# - x\n");
    // An edit clears the text node's `raw`, so the author's backslash is gone
    // from what modelInlineSource writes and this function is what puts it back.
    check("a marker the author escaped stays escaped once its line is edited, and only once",
      typed("\\- a\n", [3, 3, "b"]) === "\\- ab\n");
    check("a marker that is not at a line's start is left alone",
      typed("x\n", [0, 1, "a - b # c"]) === "a - b # c\n");

    // The two neighbours: a closing sequence the content wrote by accident, and
    // a blank line two hard breaks wrote.
    check("an ATX heading's content ending in ` #` escapes the run, or it is a closing sequence",
      typed("# T\n", [1, 1, " #"]) === "# T \\#\n");
    check("and a `#` the parser does not read as one is left alone",
      typed("# C\n", [1, 1, "#"]) === "# C#\n");
    check("and so is one a recorded closing sequence already shields",
      typed("# T #\n", [1, 1, " #"]) === "# T # #\n");
    const broken = (src, ...breaks) => {
      const doc = parse(src);
      const block = doc.blocks[0];
      for (const [at, spelling] of breaks) modelInsertBreak(block, at, spelling);
      return modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc));
    };
    check("two two-space hard breaks in a row respell the second as a backslash, or the line between is blank",
      broken("ab\n", [1, "  "], [2, "  "]) === "a  \n\\\nb\n");
    check("and so does one opening the paragraph, which is not an indent to drop",
      broken("ab\n", [0, "  "]) === "\\\nab\n");
    check("and two backslash breaks are left as they are",
      broken("ab\n", [1, "\\"], [2, "\\"]) === "a\\\n\\\nb\n");
  }

  // ---- Stage 3, slice 1: the blockquote ---------------------------------
  //
  // Making and unmaking a quote is done as text and parsed again, so what is
  // checked is the bytes it writes, that the parser reads them as the shape
  // meant, and that the leaves keep their ids — which is what keeps a caret.
  {
    const emitOf = (doc) => modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc));
    const live = (doc) => modelFlatten(doc).filter((b) => !b.children && b.kind !== "gap");
    const quoted = (block) => { for (let p = block.parent; p; p = p.parent) if (p.kind === "quote") return true; return false; };
    // The toggle over leaves picked by index, then the bytes, the shape check
    // and whether every picked leaf is still in the document by its id.
    const toggle = (src, picks) => {
      const doc = parse(src);
      const leaves = live(doc);
      const chosen = picks.map((i) => leaves[i]);
      const made = modelToggleQuote(doc, chosen, md);
      return {
        out: made ? emitOf(doc) : null,
        settled: !!made && modelSettleShape(doc, made.block, md),
        kept: chosen.every((leaf) => modelBlockById(doc, leaf.id)),
        doc,
      };
    };
    const writes = (label, src, picks, want) => {
      const r = toggle(src, picks);
      check(`${label} (${JSON.stringify(r.out)})`, r.out === want && r.settled && r.kept);
    };

    writes("a paragraph is quoted", "a\n\nb\n", [0], "> a\n\nb\n");
    writes("two paragraphs are one quote, with a quoted blank line between", "a\n\nb\n", [0, 1], "> a\n>\n> b\n");
    writes("a quote is never nested: a selection reaching into one takes it in", "> a\n\nb\n", [0, 1], "> a\n>\n> b\n");
    writes("a quote beside the run joins it", "> a\n\nb\n\n> c\n", [1], "> a\n>\n> b\n>\n> c\n");
    writes("a quoted block comes out of the middle of a quote and splits it", "> a\n>\n> b\n>\n> c\n", [1], "> a\n\nb\n\n> c\n");
    writes("a quote two deep loses one level", "> > deep\n", [0], "> deep\n");
    writes("a lazy line comes out with its quote", "> lazy\nline\n", [0], "lazy\nline\n");
    writes("inside a list item the quote is the item's own: `- > x`", "- x\n- y\n", [0], "- > x\n- y\n");
    writes("across two items it is item by item, never around the list", "- x\n- y\n", [0, 1], "- > x\n- > y\n");
    writes("an item's later block is quoted at the item's indent", "- x\n\n  y\n", [1], "- x\n\n  > y\n");
    writes("and a blank line inside an item keeps the indent that keeps it there", "- x\n\n  y\n", [0, 1], "- > x\n  >\n  > y\n");
    writes("a quote in an item comes out of it", "- > x\n- y\n", [0], "- x\n- y\n");
    writes("a tab after the marker stays a tab", "-\tone\n\ttwo\n", [0], "-\t> one\n\t> two\n");
    writes("a fence is quoted line by line, its blank line included", "```\ncode\n\nmore\n```\n", [0],
      "> ```\n> code\n>\n> more\n> ```\n");
    writes("a setext heading keeps its underline", "Title\n=====\n", [0], "> Title\n> =====\n");
    writes("a whole list is quoted with the paragraph before it", "p\n\n- a\n- b\n", [0, 2], "> p\n>\n> - a\n> - b\n");

    {
      const r = toggle("| a | b |\n| - | - |\n| 1 | 2 |\n", [1]);
      check("a table row refuses: a quote cannot go inside a table", r.out === null);
    }
    {
      const r = toggle("See [x][r] here.\n\n[r]: https://e.com\n", [0]);
      const html = modelRenderDocument(r.doc, md, {});
      check("a reference link still resolves inside the quote it was moved into, since the parse is given the document's definitions",
        r.out === "> See [x][r] here.\n\n[r]: https://e.com\n" && html.includes('href="https://e.com"'));
    }
    {
      const doc = parse("- one\n- two\n  three\n");
      const leaf = live(doc)[1];
      modelInlineSplice(leaf, 0, 0, "X ");
      modelToggleQuote(doc, [leaf], md);
      check("an edited block is quoted with its edit", emitOf(doc) === "- one\n- > X two\n  > three\n");
    }
    {
      const doc = parse("# H\n\n- a\n  b\n\n> q\n\nend\n");
      const before = live(doc).map((leaf) => leaf.id);
      modelToggleQuote(doc, [live(doc)[1]], md);
      const after = new Set(live(doc).map((leaf) => leaf.id));
      check("every leaf in the block that was parsed again keeps its id, and so does every leaf outside it",
        before.every((id) => after.has(id)));
    }

    // Enter and Backspace: the empty-item rules' twins.
    {
      const doc = parse("> a\n>\n> b\n\nafter\n");
      const at = modelInsertParagraph(doc, live(doc)[0], 1, md);
      check("Enter in a quote writes the gap it shows, one more `>` line (TODO 1.12's stage 5; until then it wrote nothing)",
        emitOf(doc) === "> a\n>\n>\n> b\n\nafter\n");
      const left = modelQuoteKey(doc, at.block, md, false);
      check("Enter on an empty paragraph in a quote leaves the quote, splitting it, with the caret in the same block — and the paragraph between the halves is a gap",
        !!left && left.block === at.block && left.offset === 0 && emitOf(doc) === "> a\n\n\n> b\n\nafter\n");
      modelInlineSplice(left.block, 0, 0, "typed");
      check("and what is typed there lands between the two quotes",
        emitOf(doc) === "> a\n\ntyped\n\n> b\n\nafter\n" && modelSettleShape(doc, left.block, md));
    }
    {
      const doc = parse("> a\n> more\n>\n> b\n");
      const leaf = live(doc)[0];
      check("Enter on a quoted paragraph with something in it is an ordinary Enter", modelQuoteKey(doc, leaf, md, false) === null);
      check("Backspace at the start of a quote's second block is an ordinary Backspace",
        modelQuoteKey(doc, live(doc)[1], md, true) === null);
      const out = modelQuoteKey(doc, leaf, md, true);
      check("Backspace at the start of a quote's first block takes it out, and the caret stays in it",
        !!out && out.block.id === leaf.id && out.offset === 0 && emitOf(doc) === "a\nmore\n\n> b\n");
    }
    {
      const doc = parse("a\n");
      const at = modelInsertParagraph(doc, live(doc)[0], 1, md);
      const id = at.block.id;
      const made = modelToggleQuote(doc, [at.block], md);
      const moved = modelBlockById(doc, id);
      const empty = emitOf(doc);
      if (moved) modelInlineSplice(moved, 0, 0, "quoted");
      check("an empty paragraph can be quoted and typed into — it goes through the parse holding a placeholder",
        !!made && !!moved && empty === "a\n" && emitOf(doc) === "a\n\n> quoted\n" && modelSettleShape(doc, moved, md));
    }

    // What the Format menu checks: the block formats the selection is in.
    {
      const doc = parse("## Head\n\n> - quoted bullet\n\n1. one\n   - nested\n\nplain\n");
      const [head, bullet, one, nested, plain] = live(doc);
      const at = (block) => ({ block, offset: 0 });
      const over = (a, b) => ({ block: a, offset: 0, to: { block: b, offset: 1 } });
      check("the menu checks Heading 2 in a level-two heading, and no other level",
        modelBlockState(doc, at(head), "h2") === "all" && modelBlockState(doc, at(head), "h1") === "none");
      check("and Blockquote and Bullet list for a bullet inside a quote",
        modelBlockState(doc, at(bullet), "quote") === "all" && modelBlockState(doc, at(bullet), "ul") === "all" &&
          modelBlockState(doc, at(bullet), "ol") === "none");
      check("a bullet nested in a numbered item is a bullet: the innermost list is the one checked",
        modelBlockState(doc, at(nested), "ul") === "all" && modelBlockState(doc, at(nested), "ol") === "none" &&
          modelBlockState(doc, at(one), "ol") === "all");
      check("a plain paragraph is in none of them",
        ["h1", "h2", "ul", "ol", "quote"].every((f) => modelBlockState(doc, at(plain), f) === "none"));
      check("a selection reaching from a quote into plain text is mixed",
        modelBlockState(doc, over(bullet, one), "quote") === "mixed");
    }

    // D1 one step further out, over the whole oracle: every leaf outside a
    // quote is quoted and then unquoted, and the file that comes back is the
    // file that went in. That covers the untouched quotes in torture.md too,
    // which are in the bytes compared.
    {
      let done = 0;
      let rows = 0;
      let empties = 0;
      const wrong = [];
      for (const file of ORACLE_FILES) {
        const src = repoFile(file);
        const count = live(parse(src)).length;
        for (let i = 0; i < count; i++) {
          const doc = parse(src);
          const leaf = live(doc)[i];
          if (quoted(leaf)) continue;
          // An empty paragraph quoted is a quote of nothing, which the parser
          // cannot see, so the shape check refuses it — one made by Enter as
          // much as one read back from a blank line (TODO 1.12).
          if (leaf.kind === "paragraph" && modelIsEmptyBlock(leaf)) {
            const made = modelToggleQuote(doc, [leaf], md);
            if (made && modelSettleShape(doc, made.block, md)) wrong.push(`${file} #${leaf.id} empty quoted`);
            else empties++;
            continue;
          }
          const made = modelToggleQuote(doc, [leaf], md);
          if (!made) {
            if (leaf.kind === "cell") rows++;
            else wrong.push(`${file} #${leaf.id} refused`);
            continue;
          }
          if (!modelSettleShape(doc, made.block, md)) { wrong.push(`${file} #${leaf.id} shape`); continue; }
          const back = modelToggleQuote(doc, [modelBlockById(doc, leaf.id)], md);
          if (!back || emitOf(doc) !== src) { wrong.push(`${file} #${leaf.id} not back`); continue; }
          done++;
        }
      }
      check(`every leaf outside a quote in the oracle, ${done} of them, quoted and unquoted again gives back its file byte for byte` +
        (wrong.length ? `, but ${wrong.length} did not: ${wrong.slice(0, 5).join(" | ")}` : ""), wrong.length === 0 && done > 800);
      // A cell since stage 3's slice 4, where it was the row before: either
      // way a block format inside a table is refused.
      check(`and the only refusals were table cells, ${rows} of them, and empty paragraphs, ${empties} of them`, rows > 0);
    }

    // And the other way round, on the quotes torture.md holds: out and back in
    // again reads the same, though a lazy line comes back with its marker and a
    // nested quote, being already quoted, loses a second level instead.
    {
      const src = repoFile("tests/fixtures/torture.md");
      const env = () => ({});
      const reads = (text) => md.render(text, env());
      let same = 0;
      let meaning = 0;
      const wrong = [];
      const count = live(parse(src)).length;
      for (let i = 0; i < count; i++) {
        const doc = parse(src);
        const leaf = live(doc)[i];
        if (!quoted(leaf) || !leaf.inlines) continue;
        const quote = leaf.parent;
        if (quote.kind !== "quote" || quoted(quote)) continue;
        if (!modelToggleQuote(doc, [leaf], md)) { wrong.push(`#${leaf.id} out`); continue; }
        if (!modelToggleQuote(doc, [modelBlockById(doc, leaf.id)], md)) { wrong.push(`#${leaf.id} in`); continue; }
        const out = emitOf(doc);
        if (out === src) same++;
        else if (reads(out) === reads(src)) meaning++;
        else wrong.push(`#${leaf.id} reads differently`);
      }
      check(`a block in one of torture.md's quotes taken out and put back reads as it did — ${same} byte for byte, ` +
        `${meaning} with a lazy line given its marker` + (wrong.length ? `, but ${wrong.join(" | ")}` : ""),
        wrong.length === 0 && same > 0);
    }
  }

  // ---- Stage 3, slice 2: the image --------------------------------------
  //
  // An image is made by the parser and the block it lands in is judged by
  // the parser, so what is checked is the bytes, the rendering, and that a
  // refusal leaves the block alone.
  {
    const emitOf = (doc) => modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc));
    const image = (src, from, to, fields) => {
      const doc = parse(src);
      const block = doc.blocks[0];
      const range = modelSetImage(block, from, to, fields, md, modelReferenceEnv(doc, md));
      return { range, out: emitOf(doc), html: modelRenderDocument(doc, md, {}), doc };
    };
    const same = (r) => r.html === md.render(r.out, modelReferenceEnv(r.doc, md));

    let r = image("Hello world\n", 5, 5, { src: "pic.png", alt: "A picture", title: "" });
    check(`an image goes in at the caret, one character wide (${JSON.stringify(r.out)})`,
      r.out === "Hello![A picture](pic.png) world\n" && r.range.from === 5 && r.range.to === 6 && same(r));
    r = image("Hello world\n", 6, 11, { src: "a b.png", alt: "x", title: 'say "hi"' });
    check(`over a selection it replaces it, with the address and the title escaped (${JSON.stringify(r.out)})`,
      r.out === 'Hello ![x](a%20b.png "say \\"hi\\"")\n' && same(r));
    r = image("**bold** text\n", 2, 2, { src: "p.png", alt: "x" });
    check(`inside bold text it stays inside the bold (${JSON.stringify(r.out)})`,
      r.out === "**bo![x](p.png)ld** text\n" && same(r));
    r = image("Hello\n", 0, 0, { src: "p.png", alt: "two *stars* and [brackets]" });
    check(`a description is escaped, so it is never read as markup (${JSON.stringify(r.out)})`,
      r.out === "![two \\*stars* and [brackets]](p.png)Hello\n" && same(r));

    r = image('A ![old](o.png "T") b\n', 2, 3, { src: "n.png", alt: "old", title: "T" });
    check(`a selection that is exactly one image changes that image (${JSON.stringify(r.out)})`,
      r.out === 'A ![old](n.png "T") b\n' && same(r));
    r = image('A ![old](o.png "T") b\n', 2, 3, { src: "o.png", alt: "old", title: "T" });
    check("and the same answer back is no change at all", r.range === null && r.out === 'A ![old](o.png "T") b\n');
    r = image("A ![al *x*][l] b\n\n[l]: q.png\n", 2, 3, { src: "z.png", alt: "al x", title: "" });
    check(`a changed reference image is written inline, and its definition stays (${JSON.stringify(r.out)})`,
      r.out === "A ![al x](z.png) b\n\n[l]: q.png\n");

    r = image("Hello\n", 0, 0, { src: "p.png", alt: "" });
    check(`an image with no description is fine (${JSON.stringify(r.out)})`, r.out === "![](p.png)Hello\n" && same(r));
    r = image("Hello\n", 0, 0, { src: "", alt: "x" });
    check("an image with no address is refused", r.range === null && r.out === "Hello\n");
    r = image("Hello\n", 0, 0, { src: "javascript:alert(1)", alt: "x" });
    check("and so is one the parser will not make, and the block is left alone",
      r.range === null && r.out === "Hello\n");

    {
      const doc = parse('A ![two *x*](p.png "T") b\n');
      const block = doc.blocks[0];
      const at = modelImageAt(block, 2, 3);
      const fields = at && modelImageFields(at.node);
      check("an image is found only by a selection exactly its one character",
        !!at && modelImageAt(block, 2, 2) === null && modelImageAt(block, 1, 3) === null);
      check(`and its fields are what a reader gets: the description flattened (${JSON.stringify(fields)})`,
        !!fields && fields.src === "p.png" && fields.alt === "two x" && fields.title === "T");
    }

    // Over the oracle: an image in the middle of every inline-bearing leaf
    // renders exactly as the parser reads what it wrote.
    let done = 0;
    const wrong = [];
    for (const file of ORACLE_FILES) {
      const src = repoFile(file);
      const doc = parse(src);
      for (const leaf of leavesOf(doc).filter((b) => b.inlines)) {
        const copy = modelForkDocument(doc);
        const block = modelBlockById(copy, leaf.id);
        const middle = Math.floor(modelInlineText(block.inlines).length / 2);
        const made = modelSetImage(block, middle, middle, { src: "pic.png", alt: "x" }, md, modelReferenceEnv(copy, md));
        if (!made) continue;
        const out = emitOf(copy);
        const env = modelReferenceEnv(copy, md);
        if (modelRenderDocument(copy, md, {}).replace(/<p><\/p>\n?/g, "") !== md.renderer.render(md.parse(out, env), md.options, env)) {
          wrong.push(`${file} #${leaf.id}`);
        }
        done++;
      }
    }
    check(`an image put into the middle of each of ${done} leaves in the oracle renders as its file reads back` +
      (wrong.length ? `, but ${wrong.length} did not: ${wrong.slice(0, 5).join(" | ")}` : ""), wrong.length === 0 && done > 800);
  }

  // ── Stage 3's slice 3: the table formatter ────────────────────────────────
  //
  // Every table in the oracle, laid out again from the parser's own cells in
  // the convention its lines keep to, comes back byte for byte. The cells are
  // markdown-it's — its inline content, which has un-escaped `\|`, escaped
  // again the way app.js's tableCellContent does — never this file's own
  // splitting, so the sniff and the formatter cannot mark each other's homework.
  // A table that keeps to no convention cannot pass and is not meant to; it is
  // named in the label rather than excused.
  {
    const conforming = [];
    const kinds = new Set();
    const loose = [];
    const wrong = [];
    for (const file of ORACLE_FILES) {
      const src = repoFile(file);
      const lines = src.split("\n");
      const tokens = md.parse(src, {});
      for (let i = 0; i < tokens.length; i++) {
        if (tokens[i].type !== "table_open") continue;
        const [start, end] = tokens[i].map;
        const where = `${file}:${start + 1}`;
        // Its indent and a quote's `>` chain are where the table sits, not
        // how it is written, so they come off before either half looks.
        const own = lines.slice(start, end).map((line) => line.replace(/^(\s*>)+ ?/, "").trim());
        const rows = [];
        const aligns = [];
        for (i++; tokens[i].type !== "table_close"; i++) {
          const t = tokens[i];
          if (t.type === "tr_open") rows.push([]);
          if (t.type === "th_open") {
            const style = t.attrGet("style") || "";
            aligns.push((style.match(/text-align:(left|right|center)/) || [])[1] || "");
          }
          if (t.type === "inline") rows[rows.length - 1].push(t.content.replace(/\|/g, "\\|"));
        }
        const convention = sniffTableConvention(own);
        if (!convention) {
          loose.push(where);
          continue;
        }
        if (formatMarkdownTable(rows, aligns, convention) !== own.join("\n")) wrong.push(where);
        conforming.push(where);
        if (!convention.pad) kinds.add("compact");
        if (convention.aligned) kinds.add("aligned");
        if (!convention.lead) kinds.add("pipeless");
        if (convention.pad && !convention.aligned && convention.lead) kinds.add("one-space");
      }
    }
    check(`each of the ${conforming.length} tables in the oracle that keeps to a convention comes back byte for byte` +
      ` from the parser's cells (${loose.length} keep to none: ${loose.join(", ") || "none"})` +
      (wrong.length ? `, but ${wrong.length} did not: ${wrong.join(", ")}` : ""),
      wrong.length === 0 && conforming.length >= 6);
    // Not vacuous: a check that only ever met one-space tables would pass a
    // formatter that knew nothing else.
    check(`and between them they keep to all four kinds of convention (${[...kinds].sort().join(", ")})`,
      ["aligned", "compact", "one-space", "pipeless"].every((kind) => kinds.has(kind)));
    // torture.md's first table is hand-padded on purpose, so its being read as
    // keeping to nothing is the sniff refusing to guess, which is the point.
    check("and torture.md's hand-padded table is the one that keeps to none",
      loose.length === 1 && loose[0].startsWith("tests/fixtures/torture.md:"));
  }

  // ── Stage 3's slice 4: cells ──────────────────────────────────────────────
  //
  // Every cell in the oracle, edited one at a time with the real emitter: a
  // letter typed on its end. Three things have to hold for each, and the
  // second is D1 one table further out:
  //   - the file outside the table comes back byte for byte;
  //   - the table re-parses to exactly the edit, every other cell as it was;
  //   - where the edit widened no column, only the edited row's line changes,
  //     which is the row-where-it-can rule measured rather than assumed.
  {
    const emitOf = (doc) => modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc));
    const SENT = "\u2603TABLE\u2603";
    const tablesOf = (doc) => modelFlatten(doc).filter((b) => b.kind === "table");
    const cellsOf = (table) => modelFlatten({ blocks: [table] }).filter((b) => b.kind === "cell");
    const parsedCells = (src) =>
      md.parse(src, {}).filter((t, i, all) => t.type === "inline" && /^t[hd]_open$/.test(all[i - 1].type)).map((t) => t.content);
    let edited = 0;
    let oneLine = 0;
    const wrong = [];
    for (const file of ORACLE_FILES) {
      const src = repoFile(file);
      const doc = parse(src);
      tablesOf(doc).forEach((table, t) => {
        cellsOf(table).forEach((cell, c) => {
          const copy = modelForkDocument(doc);
          const there = cellsOf(tablesOf(copy)[t])[c];
          const before = modelInlineText(there.inlines);
          if (modelInlineSplice(there, before.length, before.length, "x") === null) {
            wrong.push(`${file} table ${t} cell ${c} refused`);
            return;
          }
          // Where the table sits, by the sentinel: the stub writes it for the
          // one block it is handed, which is the table.
          const marked = modelSerialise(copy, () => SENT);
          const at = marked.indexOf(SENT);
          const head = marked.slice(0, at);
          const tail = marked.slice(at + SENT.length);
          const out = emitOf(copy);
          const where = `${file} table ${t} cell ${c}`;
          if (!out.startsWith(head) || !out.endsWith(tail)) return wrong.push(`${where}: bytes outside the table moved`);
          const was = table.source.split("\n");
          const now = out.slice(head.length, out.length - tail.length).split("\n");
          // What the edited cell should read back as is its own tree's source:
          // typed at the end of a cell ending in a code span, the letter goes
          // inside the span, which is the caret's boundary rule and right.
          const want = parsedCells(table.source.split("\n").map((line) => line.replace(/^(\s*>)+ ?/, "").trim()).join("\n"));
          want[c] = modelInlineSource(there.inlines, md, () => true).replace(/\\\|/g, "|").trim();
          // Parsed with each line's prefix off: a table indented under an item
          // is an indented code block on its own.
          const bare = (lines) => lines.map((line) => line.replace(/^(\s*>)+ ?/, "").trim()).join("\n");
          const got = parsedCells(bare(now));
          if (got.join("\u0000") !== want.join("\u0000")) return wrong.push(`${where}: reads back as ${JSON.stringify(got[c])}`);
          const changed = was.filter((line, i) => line !== now[i]).length;
          const widened = table.tableConvention && table.tableConvention.aligned;
          if (now.length !== was.length || (!widened && changed !== 1)) return wrong.push(`${where}: ${changed} lines changed`);
          if (changed === 1) oneLine++;
          edited++;
        });
      });
    }
    check(`every cell in the oracle, ${edited} of them, edited alone leaves the file outside its table untouched` +
      ` and reads back as the edit, with only its own row's line changed in ${oneLine}` +
      (wrong.length ? `, but ${wrong.length} did not: ${wrong.slice(0, 4).join(" | ")}` : ""),
      wrong.length === 0 && edited > 100);
  }

  // The same, by hand, for the decisions the sweep cannot see one at a time.
  {
    const emitOf = (doc) => modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc));
    const cellsOf = (doc) => modelFlatten(doc).filter((b) => b.kind === "cell");
    const edit = (src, index, text) => {
      const doc = parse(src);
      const cell = cellsOf(doc)[index];
      const end = modelInlineText(cell.inlines).length;
      modelInlineSplice(cell, end, end, text);
      return emitOf(doc);
    };
    check("a one-space table rewrites only the edited row when a cell grows",
      edit("| a | b |\n| --- | --- |\n| 1 | 2 |\n", 2, "234") === "| a | b |\n| --- | --- |\n| 1234 | 2 |\n");
    check("a padded table re-pads the whole column when a cell outgrows it",
      edit("| a   | b   |\n| --- | --- |\n| 1   | 2   |\n", 2, "234") ===
        "| a    | b   |\n| ---- | --- |\n| 1234 | 2   |\n");
    check("a pipe typed into a cell is escaped, so it stays in the cell",
      edit("|a|b|\n|-|-|\n|1|2|\n", 2, " | 3") === "|a|b|\n|-|-|\n|1 \\| 3|2|\n");
    check("a table in a quote keeps its `>` on every line",
      edit("> |a|b|\n> |-|-|\n> |1|2|\n", 3, "0") === "> |a|b|\n> |-|-|\n> |1|20|\n");
    check("a table in a list item keeps the item's indent",
      edit("- item\n\n  |a|b|\n  |-|-|\n  |1|2|\n", 2, "0") === "- item\n\n  |a|b|\n  |-|-|\n  |10|2|\n");
    check("a hand-padded table keeps its other lines and writes the edited row in the default",
      edit("| a |  b |\n| --- | --- |\n|c| d |\n", 2, "x") === "| a |  b |\n| --- | --- |\n| cx | d |\n");
    check("a header cell is edited like any other",
      edit("|a|b|\n|-|-|\n|1|2|\n", 0, "z") === "|az|b|\n|-|-|\n|1|2|\n");
    const cells = cellsOf(parse("| a | b |\n| :-- | --: |\n| 1 | |\n"));
    check("a cell records its alignment and whether it is a header",
      cells[0].header && cells[1].align === "right" && !cells[2].header && cells[2].align === "left");
    check("and an empty cell is a cell with an empty tree", cells[3].inlines.length === 0);

    // Found by the review before slice 4's commit. markdown-it takes one
    // backslash off before every pipe in a row, code and maths included, so a
    // cell's source has to put one back before every pipe — and `\\|` in an
    // equation was being treated as already escaped and lost its bars.
    check("an equation's norm bars and a code span's pipe survive their table being rewritten",
      edit("|$\\\\|x\\\\|$|`a\\|b`|\n|-|-|\n|1|2|\n", 2, "0") === "|$\\\\|x\\\\|$|`a\\|b`|\n|-|-|\n|10|2|\n");
    // markdown-it pads a short row and drops a long row's extra cells, so the
    // model holds neither, and laying the table out from its cells changed
    // untouched rows.
    check("a short row and a long row stay as written when another row is edited",
      edit("|a|b|\n|-|-|\n|1|2|3|\n|4|\n", 0, "z") === "| az | b |\n|-|-|\n|1|2|3|\n|4|\n");
    check("and an edited long row keeps its extra cell",
      edit("|a|b|\n|-|-|\n|1|2|3|\n", 2, "0") === "|a|b|\n|-|-|\n| 10 | 2 | 3 |\n");
    check("a table opening a quote inside a list item keeps both markers",
      edit("- > |a|b|\n  > |-|-|\n  > |1|2|\n", 0, "z") === "- > |az|b|\n  > |-|-|\n  > |1|2|\n");
    check("and one opening a list inside a list item keeps both of those",
      edit("- - |a|b|\n    |-|-|\n    |1|2|\n", 0, "z") === "- - |az|b|\n    |-|-|\n    |1|2|\n");

    // Paste into a cell, settled 2026-10-31: one line of inline content.
    const flat = (markdown) => {
      const doc = parse("|a|b|\n|-|-|\n|1|2|\n");
      const blocks = modelCellBlocks(doc, md, parse(markdown).blocks);
      return blocks.length === 1 && blocks[0].kind === "paragraph" ? modelInlineSource(blocks[0].inlines, md, () => true) : null;
    };
    check("pasted blocks become their inline content on one line, marks and links kept",
      flat("# Title\n\nSome **bold** and a [link](u).\n\n- one\n- two\n") === "Title Some **bold** and a [link](u). one two");
    check("a line break becomes a space, in both its spellings",
      flat("a  \nb\\\nc\nd\n") === "a b c d");
    // Escaped as little as stops it reading as markup: one backslash is enough.
    check("a code block's text comes through as plain text",
      flat("```\nx *y*\n```\n") === "x \\*y*");
    check("and a line that would read as a block start stays a paragraph",
      flat("1\\. not a list\n") === "1\\. not a list");
    // And all the way through: the flattened paste lands in the cell, and the
    // table is written back with it on its own line.
    {
      const doc = parse("|a|b|\n|-|-|\n|1|2|\n");
      const cell = modelFlatten(doc).filter((b) => b.kind === "cell")[2];
      const landed = modelInsertBlocks(doc, cell, 1, modelCellBlocks(doc, md, parse("**x**\n\ny\n").blocks));
      check("a flattened paste lands inside the cell, and the table stays one line a row",
        !!landed && modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc)) === "|a|b|\n|-|-|\n|1**x** y|2|\n");
    }
    // A cell is written with the document's definitions, so what shows as
    // text in it is text in the file, and a link a link
    // (tasks/dragged-block-start.md's review).
    {
      const kinds = (nodes, out = []) => {
        for (const n of nodes || []) {
          if (n.children) { out.push("<" + n.kind); kinds(n.children, out); out.push(">"); }
          else if (n.kind === "text") {
            if (typeof out.at(-1) === "string" && out.at(-1).startsWith("T:")) out[out.length - 1] += n.content;
            else out.push("T:" + n.content);
          } else out.push(n.kind);
        }
        return out;
      };
      const intoCell = (defs, blocksOf) => {
        const doc = parse("|a|b|\n|-|-|\n|1|2|\n" + defs);
        const cell = modelFlatten(doc).filter((b) => b.kind === "cell")[2];
        modelInsertBlocks(doc, cell, 1, modelCellBlocks(doc, md, blocksOf(doc)));
        const out = modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc));
        const again = modelFlatten(parse(out)).filter((b) => b.kind === "cell")[2];
        return { out, shown: kinds(cell.inlines), read: kinds(again.inlines) };
      };
      for (const [label, defs, text] of [
        ["[b]: v pasted as text where b is defined", "\n[b]: u\n", "[b]: v"],
        ["[b]: v pasted as text where nothing defines b", "", "[b]: v"],
        ["x [b] y pasted as text where b is defined", "\n[b]: u\n", "x [b] y"],
      ]) {
        const { out, shown, read } = intoCell(defs, (doc) => modelTextBlocks(doc, md, text));
        check(`${label} shows as text in the cell, and reads back as text (${JSON.stringify(out.split("\n")[2])})`,
          JSON.stringify(shown) === JSON.stringify(["T:1" + text]) && JSON.stringify(read) === JSON.stringify(shown));
      }
      {
        const { out, shown, read } = intoCell("\n[b]: u\n", (doc) => {
          const env = modelReferenceEnv(doc, md);
          return modelDropBlocks("[b]: v", md, env);
        });
        check(`a [b] link dragged as [b]: v into a cell shows and reads back as a link (${JSON.stringify(out.split("\n")[2])})`,
          shown.includes("<link") && JSON.stringify(read) === JSON.stringify(shown));
      }
      // A pasted reference link brings its definition as a block, which a cell
      // has nowhere for: it is written inline, to the address it pasted with.
      for (const [label, defs, pasted, kind, attr, want, kept] of [
        ["no definition of its label", "", "[t][zz]", "link", "href", "/u", false],
        ["another definition of its label", "\n[zz]: /other\n", "[t][zz]", "link", "href", "/u", false],
        ["the same definition of its label", "\n[zz]: /u\n", "[t][zz]", "link", "href", "/u", true],
        ["no definition of an image's label", "", "![alt][zz]", "image", "src", "/u", false],
        ["another definition of an image's label", "\n[zz]: /other\n", "![alt][zz]", "image", "src", "/u", false],
        ["the same definition of an image's label", "\n[zz]: /u\n", "![alt][zz]", "image", "src", "/u", true],
      ]) {
        let target = null;
        const { out, read } = intoCell(defs, () => parse(pasted + "\n\n[zz]: /u\n").blocks);
        const again = parse(out);
        (function walk(nodes) { for (const n of nodes || []) { if (n.kind === kind) target = n.token.attrGet(attr); walk(n.children); } })(
          modelFlatten(again).filter((b) => b.kind === "cell")[2].inlines);
        const row = out.split("\n")[2];
        check(`a reference ${kind} pasted into a cell where the document has ${label} points at its own address (${JSON.stringify(row)})`,
          (kind === "link" ? read.includes("<link") : read.includes("image")) && target === want && row.includes("[zz]") === kept);
      }
    }
  }

  // ── Stage 3's slice 5: table structure ────────────────────────────────────
  //
  // Rows, columns, alignment, deleting a table, and Insert → Table. Every
  // command ends by parsing what it would write, so what is asserted here is
  // the bytes it writes and what stays untouched around them.
  {
    const emitOf = (doc) => modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc));
    const cellsOf = (doc) => modelFlatten(doc).filter((b) => b.kind === "cell");
    const run = (src, command) => {
      const doc = parse(src);
      const result = command(doc, cellsOf(doc));
      return { doc, result, out: emitOf(doc) };
    };
    const SRC = "| a | b |\n| :-- | --: |\n| 1 | 2 |\n";

    check("a row goes in below the caret's, aligned like the columns beside it",
      run(SRC, (d, c) => modelTableInsertRow(d, c[2], true, md)).out === "| a | b |\n| :-- | --: |\n| 1 | 2 |\n| | |\n");
    {
      const { doc } = run(SRC, (d, c) => modelTableInsertRow(d, c[2], true, md));
      const fresh = modelTableRows(modelFlatten(doc).find((b) => b.kind === "table"))[2].children;
      check("and draws aligned too, since the alignment is on its cells' tokens",
        fresh[0].align === "left" && /text-align:left/.test(fresh[0].tokens[0].attrGet("style")) &&
          fresh[1].align === "right");
    }
    check("a row above puts it in front of the caret's",
      run(SRC, (d, c) => modelTableInsertRow(d, c[2], false, md)).out === "| a | b |\n| :-- | --: |\n| | |\n| 1 | 2 |\n");
    check("below the header it is the first body row",
      run(SRC, (d, c) => modelTableInsertRow(d, c[0], true, md)).out === "| a | b |\n| :-- | --: |\n| | |\n| 1 | 2 |\n");
    check("in a table with no body it makes the body",
      run("| a | b |\n| --- | --- |\n", (d, c) => modelTableInsertRow(d, c[0], true, md)).out === "| a | b |\n| --- | --- |\n| | |\n");
    {
      const above = run(SRC, (d, c) => modelTableInsertRow(d, c[0], false, md));
      check("nothing goes above the header, and the table is untouched by the asking",
        !!above.result.refused && above.out === SRC);
      const header = run(SRC, (d, c) => modelTableDeleteRow(d, c[0], md));
      check("and the header row cannot be deleted", !!header.result.refused && header.out === SRC);
    }
    check("deleting a row takes it, and the last body row leaves a header-only table",
      run(SRC, (d, c) => modelTableDeleteRow(d, c[2], md)).out === "| a | b |\n| :-- | --: |\n");
    {
      const { result } = run("|a|b|\n|-|-|\n|1|2|\n|3|4|\n", (d, c) => modelTableDeleteRow(d, c[2], md));
      check("and the caret lands in the same column of the row that takes its place",
        result.at.block.parent.children.indexOf(result.at.block) === 0 &&
          modelInlineText(result.at.block.inlines) === "3");
    }
    check("a column goes in to the left or to the right, empty and unaligned",
      run(SRC, (d, c) => modelTableInsertColumn(d, c[0], true, md)).out ===
        "| a | | b |\n| :-- | --- | --: |\n| 1 | | 2 |\n" &&
      run(SRC, (d, c) => modelTableInsertColumn(d, c[0], false, md)).out ===
        "| | a | b |\n| --- | :-- | --: |\n| | 1 | 2 |\n");
    check("deleting a column takes its cell from every row, alignment with it",
      run(SRC, (d, c) => modelTableDeleteColumn(d, c[0], md)).out === "| b |\n| --: |\n| 2 |\n");
    {
      const { out, result } = run("before\n\n|a|\n|-|\n|1|\n\nafter\n", (d, c) => modelTableDeleteColumn(d, c[0], md));
      check("the last column going takes the table, and an empty paragraph keeps its place, written as a gap",
        out === "before\n\n\nafter\n" && result.at.block.kind === "paragraph" && result.at.block.inlines.length === 0);
    }
    check("deleting a table that is an item's only child leaves the item holding an empty paragraph",
      (() => {
        const doc = parse("- |a|b|\n  |-|-|\n  |1|2|\n- next\n");
        modelTableDelete(doc, modelFlatten(doc).find((b) => b.kind === "table"), md);
        return emitOf(doc) === "-\n- next\n" && modelFlatten(doc).filter((b) => b.kind === "item").length === 2;
      })());
    check("deleting the table does the same",
      run("before\n\n|a|b|\n|-|-|\n|1|2|\n\nafter\n", (d, c) => modelTableDelete(d, d.blocks[1], md)).out === "before\n\n\nafter\n");
    check("an alignment is set on the column, header and body",
      run("|a|b|\n|-|-|\n|1|2|\n", (d, c) => modelTableAlign(d, c[1], "center", md)).out === "|a|b|\n|-|:-:|\n|1|2|\n");
    check("and chosen again, it is taken off",
      run(SRC, (d, c) => modelTableAlign(d, c[0], "left", md)).out === "| a | b |\n| --- | --: |\n| 1 | 2 |\n");
    check("alignment is reported by the column's header cell, from any cell in it",
      (() => { const d = parse(SRC); const c = cellsOf(d); return modelTableAlignment(c[2]) === "left" && modelTableAlignment(c[3]) === "right"; })());

    check("a table padded to width is re-padded when a row or a column arrives",
      run("| a   | b   |\n| --- | --- |\n| 1   | 2   |\n", (d, c) => modelTableInsertRow(d, c[2], true, md)).out ===
        "| a   | b   |\n| --- | --- |\n| 1   | 2   |\n|     |     |\n" &&
      run("| a   | b   |\n| --- | --- |\n| 1   | 2   |\n", (d, c) => modelTableInsertColumn(d, c[1], true, md)).out ===
        "| a   | b   |     |\n| --- | --- | --- |\n| 1   | 2   |     |\n");
    check("a hand-padded table, which keeps to no convention, is written whole in the default",
      run("| a |  b |\n| --- | --- |\n|c| d |\n", (d, c) => modelTableInsertRow(d, c[2], true, md)).out ===
        "| a | b |\n| --- | --- |\n| c | d |\n| | |\n");
    check("and one edited in a cell afterwards is still written whole",
      (() => {
        const { doc } = run("| a |  b |\n| --- | --- |\n|c| d |\n", (d, c) => modelTableInsertRow(d, c[2], true, md));
        const cell = cellsOf(doc)[0];
        modelInlineSplice(cell, 1, 1, "x");
        return emitOf(doc) === "| ax | b |\n| --- | --- |\n| c | d |\n| | |\n";
      })());

    // A row longer than its header has cells nobody was shown. Writing the table
    // from the model would drop them from the file.
    {
      const long = "|a|b|\n|-|-|\n|1|2|3|\n";
      for (const [name, command] of [
        ["a row", (d, c) => modelTableInsertRow(d, c[2], true, md)],
        ["a column", (d, c) => modelTableInsertColumn(d, c[0], true, md)],
        ["a deletion", (d, c) => modelTableDeleteRow(d, c[2], md)],
        ["an alignment", (d, c) => modelTableAlign(d, c[0], "left", md)],
      ]) {
        const { result, out } = run(long, command);
        check(`${name} is refused in a table with a row longer than its header, and the file keeps its cell`,
          !!result.refused && out === long);
      }
      check("while a short row is padded, which is only an improvement",
        run("|a|b|\n|-|-|\n|1|\n", (d, c) => modelTableInsertColumn(d, c[0], true, md)).out ===
          "| a | | b |\n| --- | --- | --- |\n| 1 | | |\n");
    }

    // Prefixes: a table in a quote or an item keeps its chain through a
    // structural edit, and one put there takes the chain of where it landed.
    check("a table in a quote keeps its `>` on every line when a row is added",
      run("> |a|b|\n> |-|-|\n> |1|2|\n", (d, c) => modelTableInsertRow(d, c[2], true, md)).out ===
        "> |a|b|\n> |-|-|\n> |1|2|\n> |||\n");
    check("and in an item, the item's indent",
      run("- item\n\n  |a|b|\n  |-|-|\n  |1|2|\n", (d, c) => modelTableInsertColumn(d, c[0], true, md)).out ===
        "- item\n\n  |a||b|\n  |-|-|-|\n  |1||2|\n");
    check("a table that opens its item keeps the marker on the first line",
      run("- |a|b|\n  |-|-|\n  |1|2|\n", (d, c) => modelTableInsertRow(d, c[2], true, md)).out ===
        "- |a|b|\n  |-|-|\n  |1|2|\n  |||\n");
    check("a table pasted into a quote is written with the quote's `>`, which its recorded prefixes were not",
      (() => {
        const doc = parse("> before\n");
        const block = modelFlatten(doc).find((b) => b.kind === "paragraph");
        modelInsertBlocks(doc, block, 6, parse("|a|b|\n|-|-|\n|1|2|\n").blocks);
        return emitOf(doc).split("\n").filter((line) => line.includes("|")).every((line) => line.startsWith(">"));
      })());

    // Insert → Table.
    const insert = (src, offsetIn, which = -1) => {
      const doc = parse(src);
      modelEnsureBlock(doc, md);
      const leaves = modelFlatten(doc).filter((b) => !b.children && b.inlines);
      const leaf = leaves[which < 0 ? leaves.length + which : which];
      const made = modelInsertTable(doc, leaf, offsetIn, md);
      return { doc, made, out: emitOf(doc) };
    };
    check("Insert → Table in an empty document makes three columns, a header and two body rows",
      insert("", 0).out === "| | | |\n| --- | --- | --- |\n| | | |\n| | | |");
    {
      const { made, doc } = insert("", 0);
      check("with the caret in the first header cell, and a paragraph after it for the caret to leave by",
        made.at.block === modelTableRows(made.table)[0].children[0] && made.at.offset === 0 &&
          doc.blocks[doc.blocks.length - 1].kind === "paragraph");
    }
    check("at the end of a paragraph it goes after it with a blank line between",
      insert("text\n", 4).out === "text\n\n| | | |\n| --- | --- | --- |\n| | | |\n| | | |\n");
    check("in the middle it splits the paragraph, as a rule does",
      insert("text here\n", 4).out === "text\n\n| | | |\n| --- | --- | --- |\n| | | |\n| | | |\n\nhere\n");
    check("it takes an empty paragraph's place rather than leaving one either side",
      (() => {
        const doc = parse("one\n\ntwo\n");
        const leaf = modelFlatten(doc).filter((b) => b.kind === "paragraph")[0];
        modelInsertParagraph(doc, leaf, 3, md);
        const empty = modelFlatten(doc).filter((b) => b.kind === "paragraph")[1];
        modelInsertTable(doc, empty, 0, md);
        return doc.blocks.length === 3 && doc.blocks[1].kind === "table" && emitOf(doc).startsWith("one\n\n| | | |");
      })());
    check("it is written the way the document's other tables are",
      insert("| a   | b   |\n| --- | --- |\n| 1   | 2   |\n\ntext\n", 4).out.endsWith(
        "text\n\n|     |     |     |\n| --- | --- | --- |\n|     |     |     |\n|     |     |     |\n"));
    check("in a quote it is quoted, and in an item it is indented",
      insert("> text\n", 4).out === "> text\n>\n> | | | |\n> | --- | --- | --- |\n> | | | |\n> | | | |\n" &&
      insert("- item\n\n  more\n", 6).out.endsWith("  more\n\n  | | | |\n  | --- | --- | --- |\n  | | | |\n  | | | |\n"));
    check("and is refused in a cell or in a block with no text",
      (() => {
        const doc = parse(SRC);
        return modelInsertTable(doc, cellsOf(doc)[0], 0, md) === null;
      })() && insert("```\ncode\n```\n", 0, 0).made === null);

    // Reading order, for Tab and Enter.
    {
      const doc = parse("|a|b|\n|-|-|\n|1|2|\n");
      const c = cellsOf(doc);
      check("Tab's neighbour is the next cell in reading order, across rows, and null off either end",
        modelTableCellBeside(c[1], 1) === c[2] && modelTableCellBeside(c[2], -1) === c[1] &&
          modelTableCellBeside(c[3], 1) === null && modelTableCellBeside(c[0], -1) === null);
      check("and Enter's is the cell below in the same column",
        modelTableCellBelow(c[1]) === c[3] && modelTableCellBelow(c[3]) === null);
    }

    // Undo needs nothing but the barriers: a command run on a fork leaves the
    // document it was forked from as it was, and a state forked before one still
    // reads as it did after.
    {
      const doc = parse(SRC);
      const state = modelForkDocument(doc);
      modelTableInsertRow(doc, cellsOf(doc)[2], true, md);
      modelTableAlign(doc, cellsOf(doc)[1], "center", md);
      modelTableInsertColumn(doc, cellsOf(doc)[0], true, md);
      check("a state taken before the commands still reads as it did",
        emitOf(state) === SRC && emitOf(doc) !== SRC);
      const fork = modelForkDocument(doc);
      modelTableDeleteRow(fork, cellsOf(fork)[3], md);
      check("and a command run on a fork leaves the document alone",
        emitOf(doc).includes("| 1 |") && !emitOf(fork).includes("| 1 |"));
    }
  }

  // Four of the commands on every table in the oracle: the file outside the
  // table comes back untouched, and the grid is the one the command says. A
  // command may refuse only a table with a row longer than its header, and the
  // oracle holds none, so none is refused. (The alignment command's grid is the
  // unchanged one, so its output is checked by the hand-written cases above.)
  {
    const emitOf = (doc) => modelSerialise(doc, (b) => modelEmitLeaf(b, md, doc));
    const SENT = "☃TABLE☃";
    const tablesOf = (doc) => modelFlatten(doc).filter((b) => b.kind === "table");
    const gridOf = (table) => modelTableRows(table).map((row) => row.children.map((cell) => modelInlineText(cell.inlines)));
    const commands = {
      "row below": (d, cell) => modelTableInsertRow(d, cell, true, md),
      "column right": (d, cell) => modelTableInsertColumn(d, cell, true, md),
      "column left": (d, cell) => modelTableInsertColumn(d, cell, false, md),
      "alignment": (d, cell) => modelTableAlign(d, cell, "center", md),
    };
    let done = 0;
    let refused = 0;
    const wrong = [];
    for (const file of ORACLE_FILES) {
      const doc = parse(repoFile(file));
      tablesOf(doc).forEach((table, t) => {
        const ragged = !!table.tableCells && table.tableCells.some((cells, i) => i !== 1 && cells.length > table.tableCells[0].length);
        for (const [name, command] of Object.entries(commands)) {
          const copy = modelForkDocument(doc);
          const there = tablesOf(copy)[t];
          const before = gridOf(there);
          const cell = there.children.flatMap((s) => (s.children || [])).flatMap((r) => r.children || [])[0];
          const where = `${file} table ${t} ${name}`;
          const result = command(copy, cell);
          if (result.refused) {
            if (ragged) refused++;
            else wrong.push(`${where}: refused unexpectedly (${result.refused})`);
            continue;
          }
          const marked = modelSerialise(copy, () => SENT);
          const at = marked.indexOf(SENT);
          const head = marked.slice(0, at);
          const tail = marked.slice(at + SENT.length);
          const out = emitOf(copy);
          if (!out.startsWith(head) || !out.endsWith(tail)) {
            wrong.push(`${where}: bytes outside the table moved`);
            continue;
          }
          const after = gridOf(tablesOf(copy)[t]);
          const want = before.map((row) => row.slice());
          if (name === "row below") want.splice(1, 0, row0(before));
          if (name === "column right") want.forEach((row) => row.splice(1, 0, ""));
          if (name === "column left") want.forEach((row) => row.unshift(""));
          if (JSON.stringify(after) !== JSON.stringify(want)) wrong.push(`${where}: grid is ${JSON.stringify(after)}`);
          done++;
        }
      });
      function row0(grid) { return grid[0].map(() => ""); }
    }
    check(`every structural command on every table in the oracle, ${done} runs, leaves the file outside the table untouched` +
      ` and builds the grid it says` + (wrong.length ? `, but ${wrong.length} did not: ${wrong.slice(0, 4).join(" | ")}` : ""),
      wrong.length === 0 && done > 40);
    check("and none was refused, since no table in the oracle has a row longer than its header", refused === 0);
  }

  // ── Stage 4's slice 1: the model writes the file ──────────────────────────
  //
  // `modelDocumentMarkdown` is what Save, Save As, Download and Copy markdown
  // call under the model core. Most of what it does is proved above, block by
  // block; what is here is the entry point itself, and the one case that is
  // the reason this slice exists: a file the old save path loses data from.
  {
    let same = 0;
    for (const path of ORACLE_FILES) {
      const src = repoFile(path);
      if (modelDocumentMarkdown(parse(src), md, 0) === src && modelDocumentMarkdown(parse(src), md, 40) === src) same++;
    }
    check(`modelDocumentMarkdown hands every unedited oracle file back byte-identical, ${same} of ${ORACLE_FILES.length}, ` +
      "at no wrap width and at a narrow one", same === ORACLE_FILES.length);

    // A table row longer than its header. The extra cell is never rendered, so
    // the DOM never holds it and Turndown cannot write it back: the old save
    // path dropped it from the file, measured in stage 3's hand pass. The model
    // never asked the DOM, so an edit beside it leaves the row as written.
    const long = "Intro text.\n\n| a | b |\n| --- | --- |\n| 1 | 2 | 3 |\n";
    const doc = parse(long);
    modelInlineSplice(doc.blocks[0], 0, 5, "Opening");
    const out = modelDocumentMarkdown(doc, md);
    check("an edit beside a table row longer than its header keeps the extra cell in the file",
      out === "Opening text.\n\n| a | b |\n| --- | --- |\n| 1 | 2 | 3 |\n");

    // The width is handed to the emitter: an edited paragraph is re-wrapped at
    // it, and with 0 it is not.
    const wrapped = parse("Short.\n");
    modelInlineSplice(wrapped.blocks[0], 0, 6, "one two three four five six seven eight nine ten eleven twelve.");
    const at30 = modelDocumentMarkdown(wrapped, md, 30);
    check("an edited paragraph is re-wrapped at the width it is handed",
      at30.split("\n").filter(Boolean).length > 1 && at30.split("\n").every((line) => line.length <= 30));
    check("and a width of 0 leaves it on one line",
      modelDocumentMarkdown(wrapped, md, 0).split("\n").filter(Boolean).length === 1);

    // A blank document — New, or everything deleted — is an empty file, not a
    // file holding the filler paragraph the caret needs.
    const blank = parse("");
    modelEnsureBlock(blank, md);
    check("a blank document saves as an empty file", modelDocumentMarkdown(blank, md) === "");
  }

  // ── What is written reads back as the tree ─────────────────────────────────
  //
  // tasks/write-read-back-check.md, stage 1: `modelVerifyWrite` writes the
  // document, reads it back, and compares the two leaf by leaf. Accepting is
  // shown on the oracle with every inline-bearing leaf touched, since an
  // untouched file is written as its own bytes and could not fail; rejecting
  // is shown by handing it markdown that reads back as another tree, so the
  // check is tested whatever the emitter gets right today (the task's third
  // decision).
  {
    let leaves = 0;
    const refused = [];
    for (const path of ORACLE_FILES) {
      const doc = parse(repoFile(path));
      for (const block of modelFlatten(doc)) {
        if (!block.inlines) continue;
        modelTouch(block);
        leaves += 1;
      }
      let found = "threw";
      try { found = modelVerifyWrite(doc, md); } catch (error) { found = error.message; }
      if (found !== null) refused.push(`${path}: ${JSON.stringify(found).slice(0, 200)}`);
    }
    check(`modelVerifyWrite accepts every oracle file with every inline-bearing leaf touched (${leaves} leaves in ${ORACLE_FILES.length} files)` +
      (refused.length ? ` — refused ${refused.join("; ")}` : ""), refused.length === 0);

    // The same at two wrap widths, where every edited paragraph is re-wrapped
    // and a soft break where a space was is whitespace nobody can see (D3).
    // What the check finds here that is not fixed yet is listed, by file and
    // width, as the first leaf that diverges and the task file that owns it;
    // a file and width not listed must be accepted. The check fails once an
    // entry stops diverging there, so it comes off the list with its fix.
    {
      const known = {
        // tasks/wrap-at-a-run-of-spaces.md: a code span's run of spaces
        "tests/fixtures/corpus/claude.md@30": /^Two Turndown rules in app\.js/,
        // tasks/wrap-at-a-run-of-spaces.md: a run of spaces in text
        "tests/fixtures/corpus/todo.md@30": /^That is the same gap 1\.7 describes/,
        "tests/fixtures/corpus/todo.md@80": /^That is the same gap 1\.7 describes/,
        // tasks/wrap-at-a-run-of-spaces.md: a code span's run of spaces
        "tests/fixtures/corpus/rewrite.md@30": /^modelItemPrefix\(firstLine, continuationLine\)/,
        // tasks/wrap-inside-link-destination.md
        "tests/fixtures/torture.md@30": /^An inline link, one with a title/,
      };
      const wrong = [];
      let runs = 0;
      for (const width of [30, 80]) {
        for (const path of ORACLE_FILES) {
          const doc = parse(repoFile(path));
          for (const block of modelFlatten(doc)) if (block.inlines) modelTouch(block);
          let found = { threw: true };
          try { found = modelVerifyWrite(doc, md, undefined, width); } catch (error) { found = { threw: error.message }; }
          const want = known[`${path}@${width}`];
          runs += 1;
          const ok = want ? !!found && !found.threw && !!found.want && want.test(found.want.text) : found === null;
          if (!ok) wrong.push(`${path}@${width}: ${JSON.stringify(found).slice(0, 160)}`);
        }
      }
      check(`every oracle file re-wrapped at 30 and 80 columns is accepted, or diverges first where its known entry says ` +
        `(${runs} runs, ${Object.keys(known).length} known)` + (wrong.length ? ` — ${wrong.join("; ")}` : ""), wrong.length === 0);
    }

    const verdict = (src, written, edit = null) => {
      const doc = parse(src);
      if (edit) edit(doc);
      try { return modelVerifyWrite(doc, md, written); } catch (error) { return { threw: error.message }; }
    };
    const shown = (found) => JSON.stringify(found);

    // A paragraph typed to start `# ` is escaped by the emitter, so what it
    // writes reads back as the paragraph.
    {
      let out = "";
      const found = verdict("x\n", undefined, (doc) => {
        modelInlineSplice(doc.blocks[0], 0, 1, "# x");
        out = modelDocumentMarkdown(doc, md);
      });
      check(`a paragraph typed to start "# " is accepted, written ${JSON.stringify(out)} (${shown(found)})`, found === null);
    }

    // Each must-reject case names the first leaf that differs, both sides.
    for (const [label, src, written, want] of [
      ["a paragraph's text written unescaped as \"# x\"", "\\# x\n", "# x\n",
        (f) => f.want.kind === "paragraph" && f.got.kind === "heading:h1"],
      ["a typed [b] written bare beside a definition of b", "a \\[b] c\n\n[b]: /u\n", "a [b] c\n\n[b]: /u\n",
        (f) => f.want.text === "a [b] c" && f.got.text === "a b c"],
      ["a paragraph after a quote written as its lazy continuation", "> a\n\nb\n", "> a\nb\n",
        (f) => f.want.text === "a" && f.got.text === "a b"],
      ["a code span written as plain text", "`a` b\n", "a b\n",
        (f) => f.at === 0 && /code-span$/.test(f.want.tag) && /\|text$/.test(f.got.tag)],
      ["a link's address changed", "[a](/u) b\n", "[a](/v) b\n",
        (f) => f.at === 0 && /\/u\|/.test(f.want.tag) && /\/v\|/.test(f.got.tag)],
      ["a strikethrough written away", "~~a~~ b\n", "a b\n",
        (f) => f.at === 0 && f.want.tag !== f.got.tag],
      ["a tight list written loose", "- a\n- b\n", "- a\n\n- b\n",
        (f) => f.want.kind === "paragraph:bare" && f.got.kind === "paragraph"],
      ["an ordered list written as a bullet list", "1. a\n", "- a\n",
        (f) => /ordered/.test(f.want.chain) && /bullet/.test(f.got.chain)],
      ["two items written as one", "- a\n- b\n", "- a\n  b\n",
        (f) => f.want.text === "a" && f.got.text === "a b"],
      ["a gap between two paragraphs written as none", "A\n\n\nB\n", "A\n\nB\n",
        (f) => f.want.kind === "paragraph" && f.want.text === "" && f.got.text === "B"],
      ["a gap between two paragraphs of a quote written as none", "> a\n>\n>\n> b\n", "> a\n>\n> b\n",
        (f) => f.want.text === "" && f.got.text === "b"],
      ["a gap in a quote inside a list item written as none", "- > a\n  >\n  >\n  > b\n", "- > a\n  >\n  > b\n",
        (f) => f.want.text === "" && f.got.text === "b"],
      ["a paragraph written away altogether", "a\n\nb\n", "a\n",
        (f) => f.want.text === "b" && f.got === null && f.written === "a\n"],
      ["a paragraph the model does not have", "a\n", "a\n\nb\n",
        (f) => f.want === null && f.got.text === "b" && f.id !== null],
    ]) {
      const found = verdict(src, written);
      check(`modelVerifyWrite rejects ${label}, naming the leaf (${shown(found)})`,
        !!found && !found.threw && want(found));
    }

    // Marks are a set: italic made first and bold over it writes `***a***`,
    // which reads back nested the other way and draws the same.
    {
      let out = "";
      const found = verdict("abc d\n", undefined, (doc) => {
        modelSetMark(doc.blocks[0], 0, 3, "em", true, md);
        modelSetMark(doc.blocks[0], 0, 3, "strong", true, md);
        out = modelDocumentMarkdown(doc, md);
      });
      check(`italic then bold over the same word is accepted, written ${JSON.stringify(out)} (${shown(found)})`,
        found === null && /\*\*\*abc\*\*\*|___abc___|\*\*_abc_\*\*|_\*\*abc\*\*_/.test(out));
      const nested = verdict("*a *b* c*\n", "*a b c*\n");
      const struck = verdict("~~a~~ b\n", "**a** b\n");
      check(`a strikethrough written as bold is rejected (${shown(struck)})`, !!struck && struck.at === 0);
      let spaced = "";
      const edge = verdict("a beta gamma\n", undefined, (doc) => {
        modelSetMark(doc.blocks[0], 2, 6, "strong", true, md);
        modelInlineSplice(doc.blocks[0], 6, 6, " ");
        spaced = modelDocumentMarkdown(doc, md);
      });
      check(`a space typed at a bold word's end, written outside the mark (D84), is accepted, written ${JSON.stringify(spaced)} (${shown(edge)})`,
        edge === null);
      const crossed = verdict("~~a b~~\n", "~~a~~ ~~b~~\n");
      check(`a strike through a space written away is rejected (${shown(crossed)})`, !!crossed && crossed.at === 1);
      check(`an italic inside an italic written as one is accepted (${shown(nested)})`, nested === null);
    }

    // Every differing leaf is reported, so a harness that knows one of them —
    // a tightness flip, stage 2's known entry — still sees any other: one in
    // the same leaf, where the content is compared whatever the kinds say,
    // and one in a later leaf, in `rest`.
    {
      const same = verdict("- a\n\n- b\n", "- **a**\n- b\n");
      check(`a tightness flip and a mark lost in the same leaf report where the content parts (${shown(same)})`,
        !!same && same.at === 0 && same.want.kind === "paragraph" && same.got.kind === "paragraph:bare");
      const flip = verdict("- a\n- b\n", "- a\n\n- b\n");
      check(`a tightness flip alone reports no place in the content (${shown(flip)})`, !!flip && flip.at === null && flip.rest.length === 1 && flip.rest[0].at === null);
      // Enter at the end of a loose item's first paragraph
      // (tasks/enter-in-loose-item.md): the new item's empty first paragraph
      // is written as its bare marker and what follows in the item joins it
      // on the next line, so every leaf reads back in the item it is drawn in.
      // The list reads back tight, which tasks/list-tightness-after-edit.md
      // owns: every difference left is a paragraph whose tightness alone
      // differs.
      for (const [label, src, written, broken, at] of [
        ["a paragraph", "- a\n\n  b\n", "- a\n-\n  b\n"],
        ["a paragraph, with an item after it", "- a\n\n  b\n- c\n", "- a\n-\n  b\n- c\n"],
        ["a nested list", "- a\n\n  - x\n", "- a\n-\n  - x\n"],
        ["a fence", "- a\n\n  ```\n  f\n  ```\n", "- a\n-\n  ```\n  f\n  ```\n"],
        // Inside a quote the blank `>` line is a block of its own.
        ["a paragraph, in a quote", "> - a\n>\n>   b\n", "> - a\n> -\n>   b\n"],
        ["two paragraphs, in a quote", "> - a\n>\n>   b\n>\n>   c\n", "> - a\n> -\n>   b\n>\n>   c\n"],
        // A Shift+Enter in the new item: its break is dropped when written, so
        // it is still the bare marker.
        ["a paragraph, with a break typed into the new item", "- a\n\n  b\n", "- a\n-\n  b\n", true],
        ["a paragraph, in an ordered list in a quote", "> 1. a\n>\n>    b\n", "> 1. a\n> 2.\n>    b\n"],
        ["a nested list, in a quote", "> - a\n>\n>   - x\n", "> - a\n> -\n>   - x\n"],
        ["a fence, in a quote", "> - a\n>\n>   ```\n>   f\n>   ```\n", "> - a\n> -\n>   ```\n>   f\n>   ```\n"],
        // A nested loose item, the Enter in its first paragraph.
        ["a paragraph, in a nested item", "- x\n  - a\n\n    b\n", "- x\n  - a\n  -\n    b\n", false, 1],
        // A reference definition is a `gap` block like a blank `>` line, and
        // is written, so the link after it still resolves.
        ["a definition and a paragraph", "- a\n\n  [r]: /u\n\n  b [r]\n", "- a\n-\n  [r]: /u\n\n  b [r]\n"],
        ["a definition and a paragraph, in a quote", "> - a\n>\n>   [r]: /u\n>\n>   b [r]\n", "> - a\n> -\n>   [r]: /u\n>\n>   b [r]\n"],
      ]) {
        let out = "";
        const kept = verdict(src, undefined, (doc) => {
          const lead = modelFlatten(doc).filter((b) => b.inlines)[at || 0];
          const landed = modelInsertParagraph(doc, lead, 1, md);
          if (broken) modelInsertBreak(landed.block, landed.offset, "\\");
          out = modelDocumentMarkdown(doc, md);
        });
        const all = kept ? [kept, ...(kept.rest || [])] : [];
        const tightnessOnly = all.every((r) => r.at === null && r.want && r.got && r.want.chain === r.got.chain &&
          r.want.text === r.got.text && r.want.kind.replace(/:bare$/, "") === r.got.kind.replace(/:bare$/, ""));
        check(`Enter in a loose item before ${label}, written ${JSON.stringify(out)}, reads back with every leaf in its item (${shown(kept)})`,
          out === written && tightnessOnly);
      }
      // An item that opens its parent item writes every enclosing marker on
      // its first line, `- -`, `1. -`, `- > -`, and is a bare marker all the
      // same; one holding text is not.
      for (const [label, src, edit, want] of [
        ["`- -` emptied", "- - a\n\n    b\n", (doc, leaves) => modelInlineSplice(leaves[0], 0, 1, ""), "- -\n    b\n"],
        ["`1. -` emptied", "1. - a\n\n     b\n", (doc, leaves) => modelInlineSplice(leaves[0], 0, 1, ""), "1. -\n     b\n"],
        // Emptied rather than split: Enter there writes the new inner item with
        // the outer marker, tasks/item-opening-item-split.md, not this one's.
        ["`- > -` emptied", "- > - a\n  >\n  >   b\n", (doc, leaves) => modelInlineSplice(leaves[0], 0, 1, ""), "- > -\n  >   b\n"],
        ["`- -` holding text, its second paragraph edited", "- - a\n\n    b\n", (doc, leaves) => modelInlineSplice(leaves[1], 0, 0, "z"), "- - a\n\n    zb\n"],
      ]) {
        let out = "";
        const kept = verdict(src, undefined, (doc) => {
          edit(doc, modelFlatten(doc).filter((b) => b.inlines));
          out = modelDocumentMarkdown(doc, md);
        });
        const all = kept ? [kept, ...(kept.rest || [])] : [];
        const tightnessOnly = all.every((r) => r.at === null && r.want && r.got && r.want.chain === r.got.chain &&
          r.want.text === r.got.text && r.want.kind.replace(/:bare$/, "") === r.got.kind.replace(/:bare$/, ""));
        check(`an item opening its parent item, ${label}, written ${JSON.stringify(out)}, reads back with every leaf in its item (${shown(kept)})`,
          out === want && tightnessOnly);
      }

      // An item opening with a link that has no text writes the link, so it
      // is no bare marker, and the blank line after it stays: the item keeps
      // two paragraphs, in a quote or not.
      for (const [src, want] of [["- [](x)\n\n  b\n", "- [](x)\n\n  zb\n"], ["> - [](x)\n>\n>   b\n", "> - [](x)\n>\n>   zb\n"]]) {
        const doc = modelParse(src, md);
        const last = modelFlatten(doc).filter((b) => b.inlines).pop();
        modelInlineSplice(last, 0, 0, "z");
        const out = modelDocumentMarkdown(doc, md);
        check(`an item opening with a link with no text keeps the blank line after it: ${JSON.stringify(out)}`, out === want);
      }
      // A blank `>` line between two paragraphs of a quote, with no list, is
      // still written when the quote is: only a bare marker drops one.
      {
        const doc = modelParse("> a\n>\n> b\n", md);
        const lead = modelFlatten(doc).find((b) => b.inlines);
        modelInlineSplice(lead, 1, 1, "z");
        const out = modelDocumentMarkdown(doc, md);
        check(`a blank quote line between two quoted paragraphs is still written: ${JSON.stringify(out)}`, out === "> az\n>\n> b\n");
      }
      // An ordered list's first item taken out
      // (tasks/ordered-list-loses-first-item.md): the item that heads the list
      // now is written with the list's start, and the ones after it keep their
      // numbers, so the file reads back as the list the tree holds.
      const join = (doc) => {
        const leaves = modelFlatten(doc).filter((b) => b.inlines);
        modelMergeBlocks(doc, leaves[0], leaves[1]);
      };
      // Whether a list is tight after an edit is list-tightness-after-edit.md's.
      const tightnessOnly = (kept) => !kept || [kept, ...(kept.rest || [])].every((r) => r.at === null && r.want && r.got &&
        r.want.chain === r.got.chain && r.want.text === r.got.text && r.want.kind.replace(/:bare$/, "") === r.got.kind.replace(/:bare$/, ""));
      const firstItem = (doc) => modelFlatten(doc).find((b) => b.kind === "item" && modelListOrdered(b.parent));
      for (const [label, src, edit, want] of [
        ["joined into the paragraph above", "p\n\n1. a\n2. b\n", join, "pa\n\n1. b\n"],
        ["joined into a paragraph in an item, the list straight after it", "- p\n  1. a\n  2. b\n", join, "- pa\n  1. b\n"],
        ["joined, the list starting at 3", "p\n\n3. a\n4. b\n5. c\n", join, "pa\n\n3. b\n5. c\n"],
        ["joined, the new head's marker narrower", "p\n\n9. a\n10. b\n\n    c\n", join, "pa\n\n9. b\n\n   c\n"],
        ["joined, every number written 1", "p\n\n1. a\n1. b\n1. c\n", join, "pa\n\n1. b\n1. c\n"],
        ["joined, with `)`", "p\n\n1) a\n2) b\n", join, "pa\n\n1) b\n"],
        ["joined, in a quote", "> p\n>\n> 1. a\n> 2. b\n", join, "> pa\n>\n> 1. b\n"],
        ["joined, the new head's marker alone on its line", "p\n\n1. a\n2.\n   b\n", join, "pa\n\n1.\n   b\n"],
        // A marker alone on its line stays at its column when it widens, and
        // what is under it moves to the new width.
        ["joined, the new head's marker alone on its line and widening", "p\n\n10. a\n2.\n   b\n", join, "pa\n\n10.\n    b\n"],
        ["joined, the new head's marker alone and widening, a list under it", "p\n\n100. a\n2.\n   b\n   - s\n", join, "pa\n\n100.\n     b\n     - s\n"],
        // 0 is a start like any other.
        ["joined, the list starting at 0, every number 0", "p\n\n0. a\n0. b\n", join, "pa\n\n0. b\n"],
        ["joined, the list starting at 0", "p\n\n0. a\n1. b\n", join, "pa\n\n0. b\n"],
        ["taken out whole", "1. a\n2. b\n", (doc) => modelPruneBlock(doc, firstItem(doc)), "1. b\n"],
        // Its followers go under it, into a new sublist straight after its
        // paragraph, which starts at 1 as Tab's does.
        ["outdented out of its list", "- x\n  1. a\n  2. b\n", (doc) => modelOutdentItem(doc, firstItem(doc)), "- x\n- a\n  1. b\n"],
        ["outdented out of a list starting at 3", "- x\n\n  3. a\n  4. b\n", (doc) => modelOutdentItem(doc, firstItem(doc)), "- x\n- a\n  1. b\n"],
        ["taken out of numbering", "p\n\n1. a\n2. b\n3. c\n", (doc) => modelUnwrapItems(doc, firstItem(doc).parent, [firstItem(doc)], md), "p\n\na\n\n1. b\n3. c\n"],
      ]) {
        let out = "";
        const kept = verdict(src, undefined, (doc) => {
          edit(doc);
          out = modelDocumentMarkdown(doc, md);
        });
        check(`an ordered list's first item ${label}, written ${JSON.stringify(out)}, reads back as drawn (${shown(kept)})`,
          out === want && tightnessOnly(kept));
      }
      // An empty item that becomes the head is a line holding its marker alone,
      // written again from it; one that does not keeps its bytes.
      for (const [label, src, edit, want] of [
        ["joined away, an empty item after it", "p\n\n1. a\n2.\n3. c\n", join, "pa\n\n1.\n3. c\n"],
        ["joined away from a list starting at 3, an empty item after it", "p\n\n3. a\n4.\n5. c\n", join, "pa\n\n3.\n5. c\n"],
        ["joined away, an empty item after it already written with the start", "p\n\n1. a\n1.\n3. c\n", join, "pa\n\n1.\n3. c\n"],
        ["joined away in a quote, an empty item after it", "> p\n>\n> 1. a\n> 2.\n> 3. c\n", join, "> pa\n>\n> 1.\n> 3. c\n"],
        ["taken out of numbering, an empty item after it", "1. a\n2.\n3. c\n", (doc) => modelUnwrapItems(doc, firstItem(doc).parent, [firstItem(doc)], md), "a\n\n1.\n3. c\n"],
        ["joined away, an empty item that is not the new head", "p\n\n1. a\n2. b\n3.\n", join, "pa\n\n1. b\n3.\n"],
      ]) {
        let out = "";
        const kept = verdict(src, undefined, (doc) => {
          edit(doc);
          out = modelDocumentMarkdown(doc, md);
        });
        check(`an ordered list's first item ${label}, written ${JSON.stringify(out)}, reads back as drawn (${shown(kept)})`,
          out === want && tightnessOnly(kept));
      }
      // Outdented with an empty item among its followers, the document still
      // saves; that a sublist opening with an empty item cannot follow a
      // paragraph is tasks/marker-alone-item-emptied.md's.
      {
        const doc = parse("- x\n  1. a\n  2.\n  3. c\n");
        modelOutdentItem(doc, firstItem(doc));
        let out = null;
        try { out = modelDocumentMarkdown(doc, md); } catch (error) { out = error.message; }
        check(`an outdent carrying an empty item into a new sublist is written: ${JSON.stringify(out)}`, out === "- x\n- a\n  1.\n  3. c\n");
      }
      // A list switched to numbers and joined to the numbered list above it
      // touches its items through the same door, so an empty one still saves.
      for (const [src, want] of [["1. x\n\n- a\n-\n", "1. x\n\n2. a\n3.\n"], ["1. x\n\n- a\n- b\n", "1. x\n\n2. a\n3. b\n"]]) {
        let out = "";
        const kept = verdict(src, undefined, (doc) => {
          const list = doc.blocks[doc.blocks.length - 1];
          if (modelSwitchList(doc, list, true, md)) modelJoinAdjacentList(doc, list, md, true);
          out = modelDocumentMarkdown(doc, md);
        });
        check(`a bullet list switched to numbers and joined to the one above, written ${JSON.stringify(out)}, reads back as drawn (${shown(kept)})`,
          out === want && tightnessOnly(kept));
      }
      // An item joined into the block above leaves nothing behind
      // (tasks/join-leaves-empty-item.md, decided by the user on 2026-12-08):
      // what it held after its paragraph goes under the item the text joined,
      // which is what the file already said.
      const joinAt = (text) => (doc) => {
        const leaves = modelFlatten(doc).filter((b) => b.inlines);
        const at = leaves.findIndex((b) => modelInlineText(b.inlines) === text);
        modelMergeBlocks(doc, leaves[at - 1], leaves[at]);
      };
      for (const [label, src, want] of [
        ["its nested list, the item above its parent", "- a\n  - b\n    - c\n", "- ab\n  - c\n"],
        ["its nested list, the item above its sibling", "- a\n- b\n  - c\n", "- ab\n  - c\n"],
        ["its nested list, numbered", "1. a\n2. b\n   1. c\n", "1. ab\n   1. c\n"],
        ["its nested list, in a quote", "> - a\n> - b\n>   - c\n", "> - ab\n>   - c\n"],
        ["its nested list, joining the sublist it was in", "- a\n  - b\n    - c\n  - d\n", "- ab\n  - c\n  - d\n"],
        ["its second paragraph", "- a\n- b\n\n  more\n", "- ab\n\n  more\n"],
        ["its nested list, a paragraph above the list", "p\n\n- b\n  - c\n", "pb\n\n- c\n"],
        ["its nested list of another kind", "- a\n- b\n  1. c\n", "- ab\n  1. c\n"],
        ["its nested list, the text above in a nested item", "- a\n  - x\n- b\n  - c\n", "- a\n  - xb\n    - c\n"],
        ["its nested list, an item after it", "- a\n- b\n  - c\n- d\n", "- ab\n  - c\n- d\n"],
        // Under a plain paragraph its list goes one level out, and keeps the
        // tight join to the item after it.
        ["its nested list, a paragraph above and an item after", "p\n\n- b\n  - c\n- d\n", "pb\n\n- c\n- d\n"],
        // An item opening with a quote that holds only the text empties when
        // the quote does.
        ["its text alone in a quote", "- a\n- > b\n  - c\n", "- ab\n  - c\n"],
        // Behind a quote the list above is not in, its list goes one level
        // out, where it stood, since no quote chain can change.
        ["its nested list, a quote above the list", "> q\n\n- b\n  - c\n", "> qb\n\n- c\n"],
        ["its nested list, a quote above the list, inside an item", "- x\n\n  > q\n\n  - b\n    - c\n", "- x\n\n  > qb\n\n  - c\n"],
        // The quote's own blank `>` line is no content of it, so the quote
        // empties with the text and is climbed through.
        ["its text alone in a quote with its blank line", "- a\n- > b\n  >\n  - c\n", "- ab\n  - c\n"],
        // The quote on the other side: the item behind one the text above
        // is not in sends its list one level out the same way.
        ["its nested list, in a quote the item above is not in", "- a\n\n> - b\n>   - c\n", "- ab\n\n> - c\n"],
        // A line that opens more than one container: what each holds besides
        // the line goes under the item the text joined, or one level out of
        // the outermost, and that item goes (tasks/join-empties-line-opener.md).
        ["its nested list, its item opening an item", "- a\n- - b\n    - c\n", "- ab\n  - c\n"],
        ["its nested list, its item opening an item, a paragraph above", "p\n\n- - b\n    - c\n", "pb\n\n- c\n"],
        ["the rest of the list its line opens", "- a\n- - b\n  - c\n", "- ab\n  - c\n"],
        ["the rest of the quote its line opens, holding a list", "- a\n- > b\n  > - c\n", "- ab\n  > - c\n"],
        ["the rest of the quote its line opens, after a blank `>` line", "- a\n- > b\n  >\n  > more\n", "- ab\n  > more\n"],
        ["its nested list and the rest of the list its line opens", "- a\n- - b\n    - c\n  - d\n", "- ab\n  - c\n  - d\n"],
        ["its nested list, its line opening three items", "- a\n- - - b\n    - c\n  - d\n", "- ab\n  - c\n  - d\n"],
        ["the rest of the list its line opens, a paragraph above", "p\n\n- - b\n  - c\n", "pb\n\n- c\n"],
        ["the rest of the list its line opens, an item after it", "- a\n- - b\n  - c\n- d\n", "- ab\n  - c\n- d\n"],
        ["its nested list, its item opening an item, a quote above", "> q\n\n- - b\n    - c\n", "> qb\n\n- c\n"],
        ["its nested list, its item opening an item, in a quote the item above is not in", "- a\n\n> - - b\n>     - c\n", "- ab\n\n> - c\n"],
        ["the rest of the list its line opens, in a quote", "> - a\n> - - b\n>   - c\n", "> - ab\n>   - c\n"],
        // What an item inside a quote its line opens holds goes one level
        // out inside that quote, where the item stood, and the quote carries it.
        ["its nested list, inside a quote its line opens", "- a\n- > - b\n  >   - c\n", "- ab\n  > - c\n"],
        ["the rest of a list in a quote its line opens, nesting kept", "- a\n- > - b\n  > - x\n  >   - y\n", "- ab\n  > - x\n  >   - y\n"],
        ["the same after its nested list", "- a\n- > - b\n  >   - c\n  > - x\n  >   - y\n", "- ab\n  > - c\n  > - x\n  >   - y\n"],
        ["the same in an item opening the quote", "- a\n- - > - b\n    > - x\n    >   - y\n", "- ab\n  > - x\n  >   - y\n"],
        ["the same two quotes in", "- a\n- > > - b\n  > > - x\n  > >   - y\n", "- ab\n  > > - x\n  > >   - y\n"],
        ["code under the rest of that list stays in it", "- a\n- > - b\n  > - x\n  >\n  >       code\n", "- ab\n  > - x\n  >\n  >       code\n"],
        ["a paragraph under the rest of that list stays in it", "- a\n- > - b\n  > - x\n  >\n  >   para\n", "- ab\n  > - x\n  >\n  >   para\n"],
        ["a blank line after a quote the line opens in a quote", "- a\n- > > b\n  > >\n  > > c\n  >\n  > d\n", "- ab\n  > > c\n  >\n  > d\n"],
        ["the same with a list in it", "- a\n- > > - b\n  > >   - c\n  >\n  > d\n", "- ab\n  > > - c\n  >\n  > d\n"],
        ["a paragraph in the inner item, at its own column", "- a\n- - b\n\n      para\n", "- ab\n\n    para\n"],
        ["the same under a number", "- a\n- 1. b\n\n       para\n", "- ab\n\n    para\n"],
        ["its nested list, inside a quote its line opens, a quote above", "> q\n\n- > - b\n  >   - c\n", "> qb\n\n> - c\n"],
        ["its nested list, inside a quote in a quote its line opens", "- a\n- > > - b\n  > >   - c\n", "- ab\n  > > - c\n"],
        ["its nested list and the rest of its list, inside a quote its line opens", "- a\n- > - b\n  >   - c\n  > - x\n  >\n  > p\n", "- ab\n  > - c\n  > - x\n  >\n  > p\n"],
        // What the outer item holds after a carried list or quote is carried
        // too, and nothing is left behind with the outer item.
        ["the rest of its list and a paragraph after", "- a\n- - b\n  - c\n\n  para\n", "- ab\n  - c\n\n  para\n"],
        ["the rest of its quote and a paragraph after", "- a\n- > b\n  >\n  > c\n\n  para\n", "- ab\n  > c\n\n  para\n"],
        ["its nested list and more after it, in a quote the item above is not in", "- a\n\n> - - b\n>   - c\n>\n>   more\n", "- ab\n\n> - c\n>\n> more\n"],
        // An item opened on its parent's line is measured off the line, however
        // deep its parent stands.
        ["its nested list, its item opening an item under a nested item", "- a\n  - x\n  - - b\n      - c\n", "- a\n  - xb\n    - c\n"],
        ["its nested list, joining an item that opens an item", "- a\n  - - x\n  - - b\n    - c\n", "- a\n  - - xb\n      - c\n"],
        ["its nested list, three items on its line under a nested item", "- a\n  - - - x\n  - - - b\n    - c\n", "- a\n  - - - xb\n        - c\n"],
        ["its nested list, its item opening an item under a nested item in a quote", "> - a\n>   - x\n>   - - b\n>       - c\n", "> - a\n>   - xb\n>     - c\n"],
        // A numbered list that loses the line's item is written from its start.
        ["the rest of a numbered list its line opens", "- a\n- 1. b\n   2. c\n", "- ab\n   1. c\n"],
        ["the rest of a numbered list its line opens, loose", "- a\n- 3. b\n\n  4. c\n", "- ab\n\n  3. c\n"],
        // One level out, a blank line keeps it from reading as part of the
        // block above.
        ["a paragraph after, a paragraph above with no blank line", "p\n- - b\n\n  para\n", "pb\n\npara\n"],
        ["the rest of its quote, in a quote the item above is not in", "> - a\n- > - b\n  >\n  > c\n", "> - ab\n\n> c\n"],
      ]) {
        let out = "";
        const kept = verdict(src, undefined, (doc) => {
          joinAt("b")(doc);
          out = modelDocumentMarkdown(doc, md);
        });
        check(`an item joined into the block above, with ${label}, written ${JSON.stringify(out)}, reads back as drawn (${shown(kept)})`,
          out === want && tightnessOnly(kept));
      }
      // Two lists of a kind parted only by the paragraph a join takes away
      // would reopen as one list, so the join merges them in the tree and
      // the screen draws that list (tasks/adjacent-lists-merge.md). The
      // joined list is as loose as either was; lists that would not read as
      // one, or that something else still parts, stay apart.
      for (const [label, src, want, spacing] of [
        ["two bullet lists", "- a\n\np\n\n- b\n", "- ap\n- b\n"],
        ["two bullet lists of two items", "- a\n- x\n\np\n\n- b\n- y\n", "- a\n- xp\n- b\n- y\n"],
        // Both lists are the author's, and markdown reads no number after a
        // list's first, so the second keeps its own.
        ["two numbered lists, the second's numbers kept", "1. a\n2. x\n\np\n\n5. b\n", "1. a\n2. xp\n5. b\n"],
        ["two numbered lists of two items", "1. a\n2. x\n\np\n\n1. b\n2. y\n", "1. a\n2. xp\n1. b\n2. y\n"],
        ["a tight list and one of fences parted by blank lines", "- a\n\np\n\n- ```\n  c\n  ```\n\n- ```\n  d\n  ```\n", "- ap\n\n- ```\n  c\n  ```\n\n- ```\n  d\n  ```\n"],
        ["two numbered lists written all 1", "1. a\n\np\n\n1. b\n", "1. ap\n1. b\n"],
        ["a loose list and a tight one", "- a\n\np\n\n- b\n\n- y\n", "- ap\n\n- b\n\n- y\n"],
        ["a list loose inside its item", "- a\n\n  - x\n\np\n\n- b\n", "- a\n\n  - xp\n\n- b\n"],
        ["two lists in a quote", "> - a\n>\n> p\n>\n> - b\n", "> - ap\n> - b\n"],
        // Whether the item holding them is spaced is list-tightness-after-edit's.
        ["two lists in an item", "- o\n  - a\n\n  p\n\n  - b\n", "- o\n  - ap\n  - b\n", true],
        // An empty paragraph, an extra blank line in the file, parts nothing.
        ["two bullet lists, an extra blank line after", "- a\n\np\n\n\n- b\n", "- ap\n- b\n"],
        ["two lists in a quote, an extra blank line after", "> - a\n>\n> p\n>\n>\n> - b\n", "> - ap\n> - b\n"],
        ["numbered lists not starting at 1, the second's numbers kept", "3. a\n\np\n\n7. b\n8. c\n", "3. ap\n7. b\n8. c\n"],
        // A second list written further in moves out to the first's column,
        // or it would nest under the first's last item.
        ["a second list written further in", "- a\n\np\n\n   - b\n", "- ap\n- b\n"],
        ["a second list written further in, with a paragraph in its item", "- a\n\np\n\n   - b\n\n     more\n", "- ap\n\n- b\n\n  more\n"],
        ["a first list written further in, the second kept", "  - a\n\np\n\n- b\n", "  - ap\n- b\n"],
        ["two lists of another bullet, apart", "- a\n\np\n\n* b\n", "- ap\n\n* b\n"],
        ["two lists parted by one more paragraph, apart", "- a\n\np\n\nq\n\n- b\n", "- ap\n\nq\n\n- b\n"],
        ["a second list as far in as the first list's nested one", "- a\n  - x\n\np\n\n  - b\n", "- a\n  - xp\n- b\n"],
        // Inside a quote the blank `>` line between the lists is the deepest
        // last item's.
        ["two lists in a quote, the first ending in a nested list", "> - a\n>   - x\n>\n> p\n>\n> - b\n", "> - a\n>   - xp\n> - b\n"],
        ["two lists in a quote, the first ending two lists deep", "> - a\n>   - x\n>     - y\n>\n> p\n>\n> - b\n", "> - a\n>   - x\n>     - yp\n> - b\n"],
        ["two lists in a quote, the first's last item holding a paragraph", "> - a\n>\n>   y\n>\n> p\n>\n> - b\n", "> - a\n>\n>   yp\n>\n> - b\n"],
        // Whether the second nests is the first list's last item's business.
        ["a second list as far in as the first's last item", "  - a\n- x\n\np\n\n  - b\n", "  - a\n- xp\n- b\n"],
        ["a second list one column in, beside the first", "- a\n\np\n\n - b\n", "- ap\n - b\n"],
      ]) {
        let out = "";
        const kept = verdict(src, undefined, (doc) => {
          joinAt("p")(doc);
          out = modelDocumentMarkdown(doc, md);
        });
        check(`a paragraph between ${label} joined into the item above, written ${JSON.stringify(out)}, reads back as drawn (${shown(kept)})`,
          out === want && (spacing ? tightnessOnly(kept) : kept === null));
      }
      // Across a quote the carried blocks would change their quote chain, and
      // an item that does not open its list has no place one level out, so
      // the join is refused, and decided before anything is cut.
      {
        const doc = parse("- > a\n- b\n  - c\n");
        const leaves = modelFlatten(doc).filter((b) => b.inlines);
        const refused = modelJoinCarry(leaves[0], leaves[1]) === null;
        const merged = modelMergeBlocks(doc, leaves[0], leaves[1]);
        check(`a join that would carry a nested list out of a quote is refused (${refused}, ${merged}), and the file is unchanged: ${JSON.stringify(modelDocumentMarkdown(doc, md))}`,
          refused && merged === null && modelDocumentMarkdown(doc, md) === "- > a\n- b\n  - c\n");
      }
      // A quote under a nested item stands four or more columns in, and its
      // chain is read all the same (tasks/quote-under-nested-item.md): a
      // character typed in it is written and reads back, where the write
      // threw, and the file untouched is written back byte for byte.
      for (const [label, src, text, want] of [
        ["a list item", "- a\n  - b\n\n    > - x\n    >   - y\n", "y", "- a\n  - b\n\n    > - x\n    >   - yQ\n"],
        ["a numbered item", "- a\n  - b\n\n    > 1. x\n    > 2. z\n", "z", "- a\n  - b\n\n    > 1. x\n    > 2. zQ\n"],
        ["a heading", "- a\n  - b\n\n    > # x\n", "x", "- a\n  - b\n\n    > # xQ\n"],
        ["a quote in it", "- a\n  - b\n\n    > > x\n", "x", "- a\n  - b\n\n    > > xQ\n"],
        ["a paragraph of two lines", "- a\n  - b\n\n    > x\n    > z\n", "x\nz", "- a\n  - b\n\n    > xQ\n    > z\n"],
        ["a list item under a numbered item", "1. a\n   1. b\n\n      > - x\n", "x", "1. a\n   1. b\n\n      > - xQ\n"],
        ["a list item under an item its line opens", "- - b\n\n    > - x\n", "x", "- - b\n\n    > - xQ\n"],
        // markdown-it continues an open quote on any line whose first
        // non-blank is a `>`, however far in, and the chain is read there too.
        ["a list item on a quote line further in than its first", "- a\n  - b\n\n    > - x\n        >   - y\n", "y", "- a\n  - b\n\n    > - x\n        >   - yQ\n"],
        ["a list item on a quote line further in, at the top level", "> - x\n    >   - y\n", "y", "> - x\n    >   - yQ\n"],
        ["a list in a quote in it", "- a\n  - b\n\n    > - x\n    >\n    >   > - y\n    >   >   - z\n", "z", "- a\n  - b\n\n    > - x\n    >\n    >   > - y\n    >   >   - zQ\n"],
      ]) {
        let out = "";
        const untouched = modelDocumentMarkdown(parse(src), md);
        const kept = verdict(src, undefined, (doc) => {
          const leaf = modelFlatten(doc).filter((b) => b.inlines).find((b) => modelInlineText(b.inlines) === text);
          modelInlineSplice(leaf, 1, 1, "Q");
          try { out = modelDocumentMarkdown(doc, md); } catch (error) { out = error.message; }
        });
        check(`a character typed in ${label} in a quote under a nested item, written ${JSON.stringify(out)}, reads back as drawn (${shown(kept)}), and the file untouched is written as read`,
          out === want && kept === null && untouched === src);
      }
      // A move carries a quote by its chain: the indent in front of its `>`
      // moves, and the markers inside it, counted from its own column, stay.
      // A fence under a quote the move is inside moves behind the `>`.
      const moveAt = (fn) => (doc) => {
        const leaf = modelFlatten(doc).filter((b) => b.inlines).find((b) => modelInlineText(b.inlines) === "b");
        fn(doc, leaf.parent, md);
      };
      for (const [label, src, edit, want] of [
        ["Tab on an item holding a quote", "- a\n- b\n\n  > x\n  > z\n", moveAt(modelIndentItem), "- a\n  - b\n\n    > x\n    > z\n"],
        ["Tab on an item holding a quoted list", "- a\n- b\n\n  > - x\n  >   - y\n", moveAt(modelIndentItem), "- a\n  - b\n\n    > - x\n    >   - y\n"],
        ["Shift+Tab on an item holding a quoted list", "- a\n  - b\n\n    > - x\n    >   - y\n", moveAt(modelOutdentItem), "- a\n- b\n\n  > - x\n  >   - y\n"],
        ["Shift+Tab on an item holding a quote in a quote", "- a\n  - b\n\n    > > x\n    > > - y\n", moveAt(modelOutdentItem), "- a\n- b\n\n  > > x\n  > > - y\n"],
        ["Tab on an item holding a quoted fence", "- a\n- b\n\n  > ```\n  > f\n  > ```\n", moveAt(modelIndentItem), "- a\n  - b\n\n    > ```\n    > f\n    > ```\n"],
        ["Tab on an item holding a fence, in a quote", "> - a\n> - b\n>\n>   ```\n>   x\n>   ```\n", moveAt(modelIndentItem), "> - a\n>   - b\n>\n>     ```\n>     x\n>     ```\n"],
        ["Shift+Tab on an item holding a fence, in a quote", "> - a\n>   - b\n>\n>     ```\n>     x\n>     ```\n", moveAt(modelOutdentItem), "> - a\n> - b\n>\n>   ```\n>   x\n>   ```\n"],
        ["a join carrying a quoted list", "- a\n  - b\n\n    > - x\n    >   - y\n", joinAt("b"), "- ab\n  > - x\n  >   - y\n"],
        ["a join carrying a quote out to the top level", "p\n\n- b\n\n  > x\n", joinAt("b"), "pb\n\n> x\n"],
        ["a join carrying a quoted fence", "- a\n  - b\n\n    > ```\n    > f\n    > ```\n", joinAt("b"), "- ab\n  > ```\n  > f\n  > ```\n"],
        // A tab in front of a quote or a marker takes a two-column move in
        // spaces behind it: a whole tab moved it four, and it read as code.
        ["Tab on an item holding a quote indented with a tab", "- a\n- b\n\n\t> x\n", moveAt(modelIndentItem), "- a\n  - b\n\n\t  > x\n"],
        ["Tab on an item holding a quoted list indented with a tab", "- a\n- b\n\n\t> - x\n", moveAt(modelIndentItem), "- a\n  - b\n\n\t  > - x\n"],
        // And back out by the same rule: the tabs that still fit, then
        // spaces, so the quote lands at the item's content column.
        ["Shift+Tab on an item holding a quote indented with a tab", "- a\n  - b\n\n\t> x\n", moveAt(modelOutdentItem), "- a\n- b\n\n  > x\n"],
        ["Shift+Tab on an item holding a quote indented with a tab and spaces", "- a\n  - b\n\n\t  > x\n", moveAt(modelOutdentItem), "- a\n- b\n\n\t> x\n"],
        ["Shift+Tab on an item holding a quoted list indented with a tab and spaces", "- a\n  - b\n\n\t  > - x\n", moveAt(modelOutdentItem), "- a\n- b\n\n\t> - x\n"],
        ["Shift+Tab on a numbered item holding a quote indented with a tab", "1. a\n   1. b\n\n\t   > x\n", moveAt(modelOutdentItem), "1. a\n2. b\n\n\t> x\n"],
        ["a join carrying a quote indented with a tab and spaces", "- a\n  - b\n\n\t  > x\n", joinAt("b"), "- ab\n\t> x\n"],
        ["a join carrying a quote indented with a tab to the top level", "p\n\n- b\n\n\t> x\n", joinAt("b"), "pb\n\n  > x\n"],
        // Behind an outer quote's `>` the stops still count from the line's
        // start, and the same rebuild moves the quote.
        ["in a quote, Shift+Tab on an item holding a tab-indented quote", "> - a\n>   - b\n>\n> \t\t> x\n", moveAt(modelOutdentItem), "> - a\n> - b\n>\n> \t  > x\n"],
        ["in a quote, Shift+Tab on an item holding a tab-indented quoted list", "> - a\n>   - b\n>\n> \t\t> - x\n", moveAt(modelOutdentItem), "> - a\n> - b\n>\n> \t  > - x\n"],
        ["in a quote, Shift+Tab on a numbered item holding a tab-indented quote", "> 1. a\n>    1. b\n>\n> \t\t > x\n", moveAt(modelOutdentItem), "> 1. a\n> 2. b\n>\n> \t  > x\n"],
        ["in a quote, a join carrying a tab-indented quote", "> - a\n>   - b\n>\n> \t\t> x\n", joinAt("b"), "> - ab\n>\n> \t  > x\n"],
        // A table is written from where it stands once moved.
        ["Tab on an item holding a table", "- a\n- b\n\n  | x | y |\n  |---|---|\n  | 1 | 2 |\n", moveAt(modelIndentItem), "- a\n  - b\n\n    | x | y |\n    |---|---|\n    | 1 | 2 |\n"],
        ["Tab on an item holding a quoted table", "- a\n- b\n\n  > | x | y |\n  > |---|---|\n  > | 1 | 2 |\n", moveAt(modelIndentItem), "- a\n  - b\n\n    > | x | y |\n    > |---|---|\n    > | 1 | 2 |\n"],
        ["Shift+Tab on an item holding a table", "- a\n  - b\n\n    | x | y |\n    |---|---|\n    | 1 | 2 |\n", moveAt(modelOutdentItem), "- a\n- b\n\n  | x | y |\n  |---|---|\n  | 1 | 2 |\n"],
        // Switching a list's kind and taking an item out of its list move
        // what it holds through the same shift.
        ["a list holding a quote switched to numbers", "- b\n\n  > x\n  > - y\n", (doc) => modelSwitchList(doc, doc.blocks[0], true, md), "1. b\n\n   > x\n   > - y\n"],
        ["a list in a quote holding a fence switched to numbers", "> - b\n>\n>   ```\n>   f\n>   ```\n", (doc) => modelSwitchList(doc, doc.blocks[0].children[0], true, md), "> 1. b\n>\n>    ```\n>    f\n>    ```\n"],
        ["an item holding a quote taken out of its list", "- b\n\n  > x\n  > - y\n", (doc) => modelUnwrapItems(doc, doc.blocks[0], [doc.blocks[0].children[0]], md), "b\n\n> x\n> - y\n"],
      ]) {
        let out = "";
        const kept = verdict(src, undefined, (doc) => {
          edit(doc);
          try { out = modelDocumentMarkdown(doc, md); } catch (error) { out = error.message; }
        });
        check(`${label}, written ${JSON.stringify(out)}, reads back as drawn (${shown(kept)})`, out === want && tightnessOnly(kept));
      }
      // A move that would carry a code block in a quote whose lines hold a
      // tab in their indent does nothing (modelMoveCodeTabbed, chosen by
      // Erez on 2026-12-08): past its container's column the indent is the
      // code's text, and where the parser puts that column behind a `>` no
      // shift here reproduces in every shape.
      for (const [label, src, edit] of [
        ["Shift+Tab, a fence with a tab in its code", "> - a\n>   - b\n>     ```\n>     \tx\n>     ```\n", moveAt(modelOutdentItem)],
        ["a join, a fence with a tab in its code", "> - a\n>   - b\n>     ```\n>     \tx\n>     ```\n", joinAt("b")],
        ["Tab, a fence with a tab in its code", "> - a\n> - b\n>   ```\n>   \tx\n>   ```\n", moveAt(modelIndentItem)],
        ["Shift+Tab, indented code with a tab in it", "> - a\n>   - b\n>\n>         \tcode\n", moveAt(modelOutdentItem)],
        ["Shift+Tab, a fence whose code starts with a tab and `>`", "> - a\n>   - b\n>     ```\n>     \t> x\n>     ```\n", moveAt(modelOutdentItem)],
        ["a join, a fence whose line's indent starts with a tab", "> - a\n>   - b\n>     ```\n> \t  \tx\n>     ```\n", joinAt("b")],
        ["Tab, a fence whose line's indent is two tabs", "> - a\n> - b\n>   ```\n> \t\tx\n>   ```\n", moveAt(modelIndentItem)],
        ["Shift+Tab, a fence behind a `>` and a tab", "> - a\n>   - b\n>\n>     ```\n>\t  \tx\n>     ```\n", moveAt(modelOutdentItem)],
        ["Shift+Tab, a fence behind two `>`", "> > - a\n> >   - b\n> >\n> >     ```\n> > \t  \tx\n> >     ```\n", moveAt(modelOutdentItem)],
        ["Tab, a fence in a quote indented with a tab", "> - a\n> - b\n>\n> \t> ```\n> \t> f\n> \t> ```\n", moveAt(modelIndentItem)],
        ["a switch to numbers, a fence with a tab in its code", "> - b\n>   ```\n>   \tx\n>   ```\n", (doc) => modelSwitchList(doc, doc.blocks[0].children[0], true, md)],
        ["taking the item out of its list, a fence with a tab in its code", "> - b\n>   ```\n>   \tx\n>   ```\n", (doc) => modelUnwrapItems(doc, doc.blocks[0].children[0], [doc.blocks[0].children[0].children[0]], md)],
      ]) {
        const doc = parse(src);
        edit(doc);
        const out = modelDocumentMarkdown(doc, md);
        check(`in a quote, ${label}, does nothing: ${JSON.stringify(out)}`, out === src);
      }
      // A quoted fence with no tab in its indent still moves.
      {
        const doc = parse("> - a\n> - b\n>   ```\n>   x\n>   ```\n");
        moveAt(modelIndentItem)(doc);
        const out = modelDocumentMarkdown(doc, md);
        check(`in a quote, Tab on an item holding a fence with no tab moves it: ${JSON.stringify(out)}`, out === "> - a\n>   - b\n>     ```\n>     x\n>     ```\n");
      }
      // A list's new head renumbered to a narrower number keeps the old width
      // in its pad when it holds such a code block, so the code does not move
      // (modelRenumberItem); with no tab, the code moves with the number.
      {
        const tabbed = "> > 9.\n> > 10. b\n> >\n> >     ```\n> > \t  \tx\n> >     ```\n";
        for (const [label, src, edit, want] of [
          ["Enter on an empty first item renumbering one holding a tabbed fence", tabbed,
            (doc) => modelEmptyItemKey(doc, modelFlatten(doc).find((b) => b.kind === "item"), md, false),
            "> > 9.  b\n> >\n> >     ```\n> > \t  \tx\n> >     ```\n"],
          ["Backspace on an empty first item renumbering one holding a tabbed fence", tabbed,
            (doc) => modelEmptyItemKey(doc, modelFlatten(doc).find((b) => b.kind === "item"), md, true),
            "> > 9.  b\n> >\n> >     ```\n> > \t  \tx\n> >     ```\n"],
          ["taking the first item out renumbering one holding a tabbed fence", "> > 9. a\n> > 10. b\n> >\n> >     ```\n> > \t  \tx\n> >     ```\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); },
            "> > a\n> >\n> > 9.  b\n> >\n> >     ```\n> > \t  \tx\n> >     ```\n"],
          ["Enter on an empty first item renumbering one holding a fence with no tab", "> 9.\n> 10. b\n>\n>     ```\n>     x\n>     ```\n",
            (doc) => modelEmptyItemKey(doc, modelFlatten(doc).find((b) => b.kind === "item"), md, false),
            "> 9. b\n>\n>    ```\n>    x\n>    ```\n"],
          // A wider number is not written: the list starts at the number
          // kept, so the screen shows what the file reads back. The pad is
          // spaces up to four and leading zeros past them, since five spaces
          // read the item's text as code; a marker alone on its line keeps no
          // pad, so it is zeros only. A list under a paragraph line still
          // starts at 1.
          ["Enter on an empty first item that would widen the number over a tabbed fence", "> > 10.\n> > 9. b\n> >\n> >    ```\n> > \t \tx\n> >    ```\n",
            (doc) => modelEmptyItemKey(doc, modelFlatten(doc).find((b) => b.kind === "item"), md, false), "> > 9. b\n> >\n> >    ```\n> > \t \tx\n> >    ```\n"],
          ["taking the first item out, widening the number over a tabbed fence", "> > 10. a\n> > 9. b\n> >\n> >    ```\n> > \t \tx\n> >    ```\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); }, "> > a\n> >\n> > 9. b\n> >\n> >    ```\n> > \t \tx\n> >    ```\n"],
          ["taking the first item out, the pad reaching five spaces over a tabbed fence, zeros instead", "> > 9. a\n> > 10.    b\n> >\n> >        ```\n> > \t     \tx\n> >        ```\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); }, "> > a\n> >\n> > 09.    b\n> >\n> >        ```\n> > \t     \tx\n> >        ```\n"],
          ["Enter on an empty first item, the pad reaching five spaces over a tabbed fence, zeros instead", "> > 9.\n> > 10.    b\n> >\n> >        ```\n> > \t     \tx\n> >        ```\n",
            (doc) => modelEmptyItemKey(doc, modelFlatten(doc).find((b) => b.kind === "item"), md, false), "> > 09.    b\n> >\n> >        ```\n> > \t     \tx\n> >        ```\n"],
          ["taking the first item out of `1.`, `100.   b` over a tabbed fence", "> > 1. a\n> > 100.   b\n> >\n> >        ```\n> > \t     \tx\n> >        ```\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); }, "> > a\n> >\n> > 01.    b\n> >\n> >        ```\n> > \t     \tx\n> >        ```\n"],
          ["taking the first item out of `1.`, `10000. b` over a tabbed fence", "> > 1. a\n> > 10000. b\n> >\n> >        ```\n> > \t     \tx\n> >        ```\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); }, "> > a\n> >\n> > 01.    b\n> >\n> >        ```\n> > \t     \tx\n> >        ```\n"],
          ["removing the first item of a list under a paragraph line, the pad reaching five spaces over a tabbed fence", "> > p\n> > 1. a\n> > 10.    b\n> >\n> >        ```\n> > \t     \tx\n> >        ```\n",
            (doc) => modelRemoveBlock(doc, modelFlatten(doc).find((b) => b.kind === "item")), "> > p\n> > 01.    b\n> >\n> >        ```\n> > \t     \tx\n> >        ```\n"],
          ["taking the first item out over a marker alone on its line above a tabbed fence", "> > 9. a\n> > 10.\n> >        ```\n> > \t     \tx\n> >        ```\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); }, "> > a\n> >\n> > 09.\n> >        ```\n> > \t     \tx\n> >        ```\n"],
          ["Enter on an empty first item over a marker alone on its line above a tabbed fence", "> > 9.\n> > 10.\n> >        ```\n> > \t     \tx\n> >        ```\n",
            (doc) => modelEmptyItemKey(doc, modelFlatten(doc).find((b) => b.kind === "item"), md, false), "> > 09.\n> >        ```\n> > \t     \tx\n> >        ```\n"],
          ["taking the first item out over a marker alone on its line above a fence with no tab", "> > 9. a\n> > 10.\n> >        ```\n> >        x\n> >        ```\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); }, "> > a\n> >\n> > 9.\n> >       ```\n> >       x\n> >       ```\n"],
          // A pad holding a tab reaches its column by tab stop, so a number
          // narrowed over anything below the item's first line is kept.
          ["taking the first item out over a tab pad above a tabbed fence", "> 1. a\n> 10.\tb\n>\n>       ```\n> \t  \tx\n>       ```\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); }, "> a\n>\n> 10.\tb\n>\n>       ```\n> \t  \tx\n>       ```\n"],
          ["taking the first item out over a tab pad above a fence with no tab", "> 1. a\n> 10.\tb\n>\n>       ```\n>       x\n>       ```\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); }, "> a\n>\n> 10.\tb\n>\n>       ```\n>       x\n>       ```\n"],
          ["taking the first item out over a tab pad above a paragraph, the same with the quote taken away", "1. a\n10.\tb\n\n    c\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); }, "a\n\n10.\tb\n\n    c\n"],
          ["taking the first item out over a tab pad opening a quote of two lines, the same with the quote taken away", "1. a\n10.\t> x\n    > y\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); }, "a\n\n10.\t> x\n    > y\n"],
          ["taking the first item out over a tab pad opening a sublist, the same with the quote taken away", "1. a\n10.\t- x\n    - y\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); }, "a\n\n10.\t- x\n    - y\n"],
          ["taking the first item out over a tab pad opening a fence, the same with the quote taken away", "1. a\n10.\t```\n    x\n    ```\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); }, "a\n\n10.\t```\n    x\n    ```\n"],
          ["taking the first item out over a tab pad opening indented code, the same with the quote taken away", "1. a\n10.\t    x\n        y\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); }, "a\n\n10.\t    x\n        y\n"],
          ["taking the first item out over a tab pad on a code span written over two lines, the same with the quote taken away", "1. a\n10.\tb `x\n    2. y` c\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); }, "a\n\n10.\tb `x\n    2. y` c\n"],
          ["taking the first item out over a tab pad on a link whose destination is on the next line, the same with the quote taken away", "1. a\n10.\t[b](\n    2. \"t\")\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); }, "a\n\n10.\t[b](\n    2. \"t\")\n"],
          ["taking the first item out over a tab pad on a link on one line, the same with the quote taken away", "1. a\n10.\t[b](u)\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); }, "a\n\n1.\t[b](u)\n"],
          ["taking the first item out over a tab pad on a link whose title continues on the next line, its address changed, the same with the quote taken away", "1. a\n10.\t[b](u \"t\n    2. y\")\n",
            (doc) => {
              const items = modelFlatten(doc).filter((b) => b.kind === "item");
              modelSetLink(items[1].children[0], 0, 1, "v", md, {});
              modelUnwrapItems(doc, items[0].parent, [items[0]], md);
            }, "a\n\n10.\t[b](v \"t\n    2. y\")\n"],
          ["Enter on an empty first item widening the number over a fence with no tab", "> > 10.\n> > 9. b\n> >\n> >    ```\n> >    x\n> >    ```\n",
            (doc) => modelEmptyItemKey(doc, modelFlatten(doc).find((b) => b.kind === "item"), md, false), "> > 10. b\n> >\n> >     ```\n> >     x\n> >     ```\n"],
          ["taking the first item out narrowing a padded number over a fence with no tab", "> > 9. a\n> > 10.    b\n> >\n> >        ```\n> >        x\n> >        ```\n",
            (doc) => { const item = modelFlatten(doc).find((b) => b.kind === "item"); modelUnwrapItems(doc, item.parent, [item], md); }, "> > a\n> >\n> > 9.    b\n> >\n> >       ```\n> >       x\n> >       ```\n"],
        ]) {
          const doc = parse(src);
          edit(doc);
          const out = modelDocumentMarkdown(doc, md);
          check(`in a quote, ${label}, written ${JSON.stringify(out)}, keeps the code`, out === want && modelVerifyWrite(doc, md, out) == null);
        }
      }
      // Shift+Tab whose follower heads a new sublist under a paragraph line,
      // its pad reaching five spaces over a tabbed quoted fence: written in
      // zeros, starting at 1, the fence where it was.
      {
        const src = "- a\n  1. x\n  10.    y\n\n         > ```\n         > \tz\n         > ```\n";
        const want = "- a\n- x\n  01.    y\n\n         > ```\n         > \tz\n         > ```\n";
        let out = "";
        const kept = verdict(src, undefined, (doc) => {
          const leaf = modelFlatten(doc).filter((b) => b.inlines).find((b) => modelInlineText(b.inlines) === "x");
          modelOutdentItem(doc, leaf.parent, md);
          out = modelDocumentMarkdown(doc, md);
        });
        check(`Shift+Tab with a follower padded in zeros over a tabbed quoted fence, written ${JSON.stringify(out)}, reads back as drawn (${shown(kept)})`, out === want && tightnessOnly(kept));
      }
      // A join that carries a numbered list into the one beside it renumbers
      // its items in the document's own pad; over a tabbed quoted fence the
      // width is kept in spaces up to four and zeros past them, never past
      // nine digits; with no tab the number narrows and the fence moves.
      {
        const fence = (col, tab) => [0, 1, 2].map((i) => " ".repeat(col) + "> " + (i === 1 ? (tab ? "\tz" : "    z") : "```") + "\n").join("");
        const text = (doc, t) => modelFlatten(doc).filter((b) => b.inlines).find((b) => modelInlineText(b.inlines) === t);
        for (const [label, marker, col, tab, written] of [
          ["eight digits, a pad of three, a tabbed fence", "10000000.   ", 15, true, "0000002.    "],
          ["nine digits, a pad of four, a tabbed fence", "100000000.    ", 17, true, "000000002.    "],
          ["two digits, a pad of four, a tabbed fence", "10.    ", 10, true, "02.    "],
        ]) {
          const src = "1. a\n   1. p\n\n   s\n2. q\n\n   " + marker + "y\n\n" + fence(col, tab);
          const want = "1. a\n   1. p\n   " + written + "y\n\n" + fence(col, tab);
          let out = "";
          const kept = verdict(src, undefined, (doc) => {
            const from = text(doc, "s"), to = text(doc, "q");
            modelInlineSplice(from, 0, 1e9, "");
            modelInlineSplice(to, 0, 1e9, "");
            modelMergeBlocks(doc, from, to);
            out = modelDocumentMarkdown(doc, md);
          });
          check(`a join renumbering a carried item, ${label}, written ${JSON.stringify(out)}, reads back as drawn (${shown(kept)})`, out === want && tightnessOnly(kept));
        }
      }
      // Tab and then Shift+Tab put a tab-indented quote back where it was,
      // inside an outer quote and out; one holding a fence is not moved at
      // all, by the rule above, and so comes back as it was too.
      for (const src of [
        "- a\n- b\n\n\t> x\n",
        "> - a\n> - b\n>\n> \t> x\n",
        "> - a\n> - b\n>\n>  \t> x\n",
        "> - a\n> - b\n>\n> \t> ```\n> \t> f\n> \t> ```\n",
      ]) {
        const doc = parse(src);
        moveAt(modelIndentItem)(doc);
        const doc2 = parse(modelDocumentMarkdown(doc, md));
        moveAt(modelOutdentItem)(doc2);
        const out = modelDocumentMarkdown(doc2, md);
        check(`Tab then Shift+Tab on an item holding a tab-indented quote writes it back: ${JSON.stringify(out)}`, out === src);
      }
      // The write check tells a list drawn from 0 from one the file reads from 1.
      {
        const doc = modelParse("0. a\n", md);
        const found = modelVerifyWrite(doc, md, "1. a\n");
        check(`a list drawn from 0 and written from 1 is a divergence (${shown(found)})`, !!found);
      }
      // Any other edit that gives a list a new head writes it the same way.
      const nth = (doc, n) => modelFlatten(doc).filter((b) => b.kind === "item" && modelListOrdered(b.parent))[n];
      for (const [label, src, edit, want] of [
        ["a middle item taken out of numbering", "1. a\n2. b\n3. c\n", (doc) => modelUnwrapItems(doc, nth(doc, 1).parent, [nth(doc, 1)], md), "1. a\n\nb\n\n1. c\n"],
        ["an item indented into a new sublist, from a list starting at 3", "3. a\n4. b\n5. c\n", (doc) => modelIndentItem(doc, nth(doc, 1)), "3. a\n   1. b\n5. c\n"],
        ["a middle item taken out, the head untouched", "p\n\n1. a\n2. b\n3. c\n", (doc) => modelPruneBlock(doc, nth(doc, 1)), "p\n\n1. a\n3. c\n"],
      ]) {
        let out = "";
        const kept = verdict(src, undefined, (doc) => {
          edit(doc);
          out = modelDocumentMarkdown(doc, md);
        });
        check(`${label}, written ${JSON.stringify(out)}, reads back as drawn (${shown(kept)})`, out === want && tightnessOnly(kept));
      }
    }

    // The empty paragraphs the file cannot hold are not compared (the task's
    // second decision); the ones it writes as gaps are, above.
    const enter = (times) => (doc) => {
      for (let i = 0; i < times; i++) {
        const last = modelFlatten(doc).filter((b) => b.inlines).pop();
        modelInsertParagraph(doc, last, modelInlineText(last.inlines).length, md);
      }
    };
    const first = (doc) => {
      const lead = modelFlatten(doc).find((b) => b.inlines);
      modelInsertParagraph(doc, lead, 0, md);
    };
    for (const [label, src, edit] of [
      ["a document ending on a table, with the paragraph after it", "| a |\n| - |\n| 1 |\n", (doc) => modelEnsureBlock(doc, md)],
      ["a document ending on a rule, with the paragraph after it", "a\n\n---\n", (doc) => modelEnsureBlock(doc, md)],
      ["Enter at the end of a document", "a\n", enter(1)],
      ["two Enters at the end of a document", "a\n", enter(2)],
      ["Enter at the start of a document", "a\n", first],
      ["Enter at the start of a quote", "> a\n> b\n\nc\n", first],
      ["Enter at the end of a quote", "x\n\n> a\n", enter(1)],
      ["Enter at the end of a list item", "- a\n- b\n", enter(1)],
      ["Enter at the end of a list item inside a quote", "> - a\n> - b\n", enter(1)],
      ["a paragraph of spaces at the end of a document", "a\n", (doc) => {
        enter(1)(doc);
        modelInlineSplice(doc.blocks[1], 0, 0, "   ");
      }],
      ["an empty paragraph between two top-level paragraphs", "A\n\n\nB\n", null],
      ["an empty paragraph between two paragraphs of a quote", "> a\n>\n>\n> b\n", null],
      ["an empty paragraph between two paragraphs of a quote in a list item", "- > a\n  >\n  >\n  > b\n", null],
    ]) {
      const found = verdict(src, undefined, edit);
      check(`modelVerifyWrite accepts ${label} as a save writes it (${shown(found)})`, found === null);
    }

    // An empty paragraph in a list item is left out wherever it sits, even
    // between two others, and one in a quote inside an item is not (above):
    // the nearest container decides. Enter in an item makes a new item, so the
    // empty one here is a middle paragraph with its text deleted.
    {
      const doc = parse("- a\n\n  x\n\n  b\n");
      const item = doc.blocks[0].children[0];
      modelInlineSplice(item.children[1], 0, 1, "");
      const out = modelDocumentMarkdown(doc, md);
      const found = modelVerifyWrite(doc, md, out);
      check(`an empty paragraph between two in a list item is not compared, written ${JSON.stringify(out)} (${shown(found)})`,
        item.children.length === 3 && modelIsEmptyBlock(item.children[1]) && found === null);
    }
  }

  // ── An ATX heading stays one line ─────────────────────────────────────────
  //
  // tasks/paragraph-joined-into-heading.md. A break that lands in an ATX
  // heading — from a joined paragraph, a pasted or dropped block, Shift+Enter —
  // ended the written heading at it, and the rest reopened as a paragraph.
  {
    const shown = (found) => found ? JSON.stringify(found).slice(0, 300) : "reads back";
    const written = (src, act) => {
      const doc = parse(src);
      const result = act(doc, modelFlatten(doc).filter((b) => b.inlines));
      const out = modelDocumentMarkdown(doc, md);
      return { doc, result, out, found: modelVerifyWrite(doc, md, out) };
    };
    for (const [label, src, want] of [
      ["a paragraph over two lines", "# h\n\none\ntwo\n", "# hone two\n"],
      ["a paragraph with a two-space hard break", "# h\n\none  \ntwo\n", "# hone two\n"],
      ["a paragraph with a backslash hard break", "# h\n\none\\\ntwo\n", "# hone two\n"],
      ["a code span written over two lines", "# h\n\na `b\nc` d\n", "# ha `b c` d\n"],
      ["a heading with a closing run", "# h #\n\none\ntwo\n", "# hone two #\n"],
      // The quoted blank line left after it is any join's in a quote, as before.
      ["a heading in a quote", "> # h\n>\n> one\n> two\n", "> # hone two\n>\n"],
    ]) {
      const r = written(src, (d, l) => modelMergeBlocks(d, l[0], l[1]));
      check(`${label} joined onto an ATX heading is written on its line: ${JSON.stringify(r.out)}, the caret at the join (${shown(r.found)})`,
        r.out === want && r.found === null && r.result === 1);
    }
    {
      const r = written("h\n===\n\none\ntwo\n", (d, l) => modelMergeBlocks(d, l[0], l[1]));
      check(`a paragraph joined onto a setext heading keeps its lines: ${JSON.stringify(r.out)} (${shown(r.found)})`,
        r.out === "hone\ntwo\n===\n" && r.found === null);
    }
    {
      const r = written("# h x\n", (d, l) => modelInsertBlocks(d, l[0], 1, parse("one  \ntwo\n").blocks));
      check(`a block with a break pasted into an ATX heading lands on its line: ${JSON.stringify(r.out)} (${shown(r.found)})`,
        r.out === "# hone two x\n" && r.found === null && r.result.offset === 8);
    }
    {
      const r = written("# h x\n", (d, l) => modelInsertBlocks(d, l[0], 1, parse("a\nb\n\nc\n").blocks));
      check(`blocks pasted into an ATX heading leave it one line: ${JSON.stringify(r.out)} (${shown(r.found)})`,
        r.out.split("\n")[0] === "# ha b" && r.found === null);
    }
    {
      const r = written("# heading\n", (d, l) => modelInsertBreak(l[0], 4, "  "));
      check(`a hard break is refused in an ATX heading: ${JSON.stringify(r.out)}`, r.result === null && r.out === "# heading\n");
    }
    {
      const r = written("heading\n=======\n", (d, l) => modelInsertBreak(l[0], 4, "  "));
      check(`and made in a setext heading, which reads back: ${JSON.stringify(r.out)} (${shown(r.found)})`,
        r.result === 5 && r.found === null);
    }
    // An image's alt text and a reference label can hold a line break too, in
    // bytes a leaf keeps. Each takes a space for it, and still names the same
    // label, since a label is matched with its whitespace collapsed.
    const def = "\n\n[a b]: u\n";
    for (const [label, para] of [
      ["an image whose alt text runs over two lines", "![a\nb](u) c"],
      ["a shortcut reference image over two lines", "![a\nb] c"],
      ["a full reference link whose label runs over two lines", "[x][a\nb] c"],
      ["a full reference image whose label runs over two lines", "![x][a\nb] c"],
      ["an image whose alt text holds emphasis over two lines", "![*a\nb*](u) c"],
      ["an image whose alt text holds an entity over two lines", "![a &amp;\nb](u) c"],
      ["an image whose alt text holds an escape over two lines", "![a\\*\nb](u) c"],
      ["an image whose alt text holds a code span over two lines", "![a `x\ny`](u) c"],
      ["an image whose alt text holds a hard break", "![a  \nb](u) c"],
      ["a link whose title runs over two lines", "[a](u \"t\nx\") c"],
    ]) {
      const one = (out) => out.split("\n")[0];
      const joined = written("# h\n\n" + para + def, (d, l) => modelMergeBlocks(d, l[0], l[1]));
      check(`${label}, joined onto an ATX heading, is written on its line: ${JSON.stringify(one(joined.out))} (${shown(joined.found)})`,
        !one(joined.out).includes("\n") && joined.out.split("\n")[1] === "" && joined.found === null);
      const made = written(para + def, (d, l) => modelSetHeading(d, l[0], 1, md));
      check(`and made a heading by Format → Heading 1: ${JSON.stringify(one(made.out))} (${shown(made.found)})`,
        made.out.split("\n")[1] === "" && made.found === null);
      const pasted = written("# h x" + def, (d, l) => modelInsertBlocks(d, l[0], 1, parse(para + def).blocks.slice(0, 1)));
      check(`and pasted into an ATX heading: ${JSON.stringify(one(pasted.out))} (${shown(pasted.found)})`,
        pasted.out.split("\n")[1] === "" && pasted.found === null);
    }
    {
      // A label holding markup still names its definition, and a full
      // reference stays a reference.
      const ref = written("# h\n\n![*a\nb*] c\n\n[*a b*]: u\n", (d, l) => modelMergeBlocks(d, l[0], l[1]));
      check(`a shortcut reference image whose label holds markup, joined, still names its definition: ${JSON.stringify(ref.out.split("\n")[0])} (${shown(ref.found)})`,
        ref.out.split("\n")[0] === "# h![*a b*] c" && ref.found === null);
      const full = written("# h\n\n![x][a\nb] c" + def, (d, l) => modelMergeBlocks(d, l[0], l[1]));
      check(`a full reference image joined stays a reference: ${JSON.stringify(full.out.split("\n")[0])}`,
        full.out.split("\n")[0] === "# h![x][a b] c" && full.found === null);
    }
    // Only the line ending becomes a space: a backslash before it and the
    // spaces around it are the bytes' own.
    for (const [label, para, line] of [
      ["an alt whose line ends in a backslash", "![a\\\nb](u) c", "# h![a\\ b](u) c"],
      ["a title whose line ends in a backslash, which keeps it", "[a](u \"t\\\nx\") c", "# h[a](u \"t\\ x\") c"],
      ["a code span in an alt, which keeps its spaces", "![a `x  \n  y`](u) c", "# h![a `x     y`](u) c"],
      ["a title with spaces around its line ending", "[a](u \"t  \n  x\") c", "# h[a](u \"t     x\") c"],
    ]) {
      const r = written("# h\n\n" + para + def, (d, l) => modelMergeBlocks(d, l[0], l[1]));
      check(`${label}, joined onto an ATX heading: ${JSON.stringify(r.out.split("\n")[0])} (${shown(r.found)})`,
        r.out.split("\n")[0] === line && r.found === null);
    }
    // The text either side of a break keeps its bytes, escapes and all: a
    // heading made or joined from it writes them as they were.
    for (const [label, para, line] of [
      ["an escaped underscore", "foo\\_bar\nbaz", "foo\\_bar baz"],
      ["an escaped asterisk", "a \\* b\nc", "a \\* b c"],
      ["an escaped list marker", "x\n1\\. y", "x 1\\. y"],
      ["an escaped hash", "x\n\\# y", "x \\# y"],
      ["an entity", "a &amp;\n&copy; d", "a &amp; &copy; d"],
    ]) {
      const made = written(para + "\n", (d, l) => modelSetHeading(d, l[0], 1, md));
      const joined = written("# h\n\n" + para + "\n", (d, l) => modelMergeBlocks(d, l[0], l[1]));
      check(`${label} beside a break keeps its spelling when made a heading or joined onto one: ${JSON.stringify(made.out)}, ${JSON.stringify(joined.out)}`,
        made.out === "# " + line + "\n" && joined.out === "# h" + line + "\n" && made.found === null && joined.found === null);
    }
    {
      // A title that held a line ending holds the space the file now does.
      const r = written("# h\n\n[a](u \"t\nx\") c\n", (d, l) => modelMergeBlocks(d, l[0], l[1]));
      const link = modelFlatten(r.doc).filter((b) => b.inlines)[0].inlines.find((n) => n.kind === "link");
      const back = parse(r.out);
      const read = modelFlatten(back).filter((b) => b.inlines)[0].inlines.find((n) => n.kind === "link");
      check(`a link's title joined onto a heading is the same in the tree as in the file read back: ${JSON.stringify(link.token.attrGet("title"))}`,
        link.token.attrGet("title") === read.token.attrGet("title") && link.token.attrGet("title") === "t x");
    }
    for (const [label, para, kind] of [
      ["a reference link", "[a][b] c", "link"], ["a reference image", "![a][b] c", "image"],
      ["a shortcut reference", "[b] c", "link"], ["a collapsed reference", "[b][] c", "link"],
    ]) {
      // A reference's title is its definition's, written there unchanged.
      const src = para + "\n\n[b]: u \"t\nx\"\n";
      const titleOf = (d) => modelFlatten(d).filter((b) => b.inlines)[0].inlines.find((n) => n.kind === kind).token.attrGet("title");
      for (const [how, r] of [
        ["joined", written("# h\n\n" + src, (d, l) => modelMergeBlocks(d, l[0], l[1]))],
        ["made a heading", written(src, (d, l) => modelSetHeading(d, l[0], 1, md))],
      ]) {
        check(`${label}'s title from its definition, ${how}, is the same in the tree as in the file read back: ${JSON.stringify(titleOf(r.doc))}`,
          titleOf(r.doc) === titleOf(parse(r.out)) && titleOf(r.doc) === "t\nx");
      }
    }
    for (const para of ["![a b](u) c", "![a b] c", "[x][a b] c", "[x][A  B] c", "![*a* &amp; \\* `x`](u) c"]) {
      const r = written("# h\n\n" + para + def, (d, l) => modelMergeBlocks(d, l[0], l[1]));
      check(`an image or link on one line keeps its bytes when joined onto a heading: ${JSON.stringify(r.out.split("\n")[0])}`,
        r.out.split("\n")[0] === "# h" + para && r.found === null);
    }
    {
      const r = written("one\n\ntwo\nthree\n", (d, l) => modelMergeBlocks(d, l[0], l[1]));
      check(`a paragraph joined onto a paragraph keeps its line break: ${JSON.stringify(r.out)}`, r.out === "onetwo\nthree\n");
    }
  }
}
