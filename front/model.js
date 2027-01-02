// The document model. TODO 3.1 — docs/REWRITE.md is the design. Stage 1 built
// it; stage 2's slice 1 gave it a renderer and put it in all three registries
// (index.html, sw.js's SHELL_ASSETS, html-export.js's ASSETS), because for the
// editor to draw from the model the app has to load the model.
//
// **It owns the document**, since stage 4's slice 4 removed the flag that
// let the old core draw instead: an ordered list of blocks, each holding the
// exact bytes it arrived with and the exact bytes that followed it.
//
// The one property this stage exists to prove: a file that is opened and saved
// with nothing edited comes back byte for byte. That is D1, and here it is
// structural rather than earned. `modelSerialise` concatenates each block's
// source with the separator that followed it, so a round trip is an identity
// unless a block says it was edited — which is the opposite of the current
// design, where Turndown rewrites everything and `restoreSourceWrapping` puts
// most of it back by matching content.
//
// It also means the block index nothing can key on position is gone. A
// content-keyed index was a way to find a block's source without a source map;
// markdown-it's `map` is the source map, so two identical paragraphs can no
// longer be confused for one another, which `indexMarkdownBlocks` could be.

// There is no export statement: front/ has no modules, and this is a plain
// <script> like every other. It must load **after markdown-style.js**, which is
// a real dependency rather than tidiness: slice 3's step 5 calls
// wrapMarkdownLine and hasMathSpan rather than carrying a second copy of
// either. Every name below is a global, prefixed
// `model` for the reason `saveFileAs` is not `saveAs` — see CLAUDE.md's
// load-order section on collisions in the shared scope.
//
// Everything down to the rendering section is a pure function over a string and
// markdown-it's tokens, which is what lets the model suite drive it with no DOM
// anywhere; the rendering section at the bottom is the half that needs one, and
// says so.
// The parser is passed in rather than reached for, and since slice 2's step 0
// both callers configure it the same way — `configureMarkdownParser` in
// markdown-parser.js, carrying the `math` and `referenceAwareLink` rules — so
// the app hands over its CDN instance, the suite its `npm:` one, and the two
// parse alike. A module that fetched its own parser could not be tested without
// a browser, which is the whole point of doing this stage first.

const MODEL_BLOCK_KINDS = {
  paragraph_open: "paragraph",
  heading_open: "heading",
  bullet_list_open: "list",
  ordered_list_open: "list",
  blockquote_open: "quote",
  table_open: "table",
  fence: "fence",
  code_block: "code",
  hr: "hr",
  html_block: "html",
  front_matter: "front-matter",
  // The kinds only a container's children can be (slice 1b). A table is two
  // levels of them — head or body, then row — and the row is the floor:
  // `td_open` carries no `map`, so a cell is not a sub-block and cannot be
  // made one from the token stream.
  list_item_open: "item",
  thead_open: "table-head",
  tbody_open: "table-body",
  tr_open: "row",
  // A cell is not a sub-block in the tiling sense, since `td_open` carries no
  // `map` and so no source span; stage 3's slice 4 makes it one in every other
  // sense. See modelRowCells.
  th_open: "cell",
  td_open: "cell",
};

// The same table one level down: an inline node's kind, by the token that opens
// it. Slice 2's step 1. Two of the names differ from the token deliberately —
// `code-span` because `code` is already a *block* kind here (an indented code
// block), and `strike` because that is what docs/MARKDOWN.md calls it.
//
// `html_inline` is in the table and never occurs: the app builds its parser
// with markdown-it's defaults, so `html` is off and `<b>x</b>` arrives as text.
// It is listed because the fallback for an unmapped token is `"unknown"`, and a
// construct that turned up later should be named rather than silently sharing a
// bucket with every other surprise.
const MODEL_INLINE_KINDS = {
  text: "text",
  code_inline: "code-span",
  image: "image",
  math: "math",
  softbreak: "softbreak",
  hardbreak: "hardbreak",
  html_inline: "html",
  strong_open: "strong",
  em_open: "em",
  s_open: "strike",
  link_open: "link",
};

// Line index to character offset, so a block's span can be taken out of the
// original string rather than rebuilt by joining lines. Rebuilding would be
// one `\n` away from wrong at the end of a file, in the direction that adds a
// newline nobody wrote.
function modelLineOffsets(markdown) {
  const offsets = [0];
  for (let i = 0; i < markdown.length; i++) {
    if (markdown[i] === "\n") offsets.push(i + 1);
  }
  return offsets;
}

// markdown-it's block tokens at one nesting level, in source order, with the
// line span each covers. At level 0 over the whole stream those are the file's
// top-level blocks, which is what `modelParse` asks for and all this function
// did when it was `modelTopLevelSpans`. At a container's own level plus one,
// over that container's token slice, they are its children — a list's items, a
// quote's blocks, a table's head and body. That is slice 1b, and it is why
// this takes a level rather than hardcoding the outermost one.
//
// One level at a time, because only one level tiles without overlapping: a
// container's `map` covers everything inside it, so a span one level down sits
// *inside* a span at this level rather than beside it. Recursion is the caller's
// business (slice 1b's step 2); what is promised here is the tiling at the
// level asked for.
//
// **A `map` is an absolute line range in the file at every depth**, which is
// what makes that recursion nearly free: `modelLineOffsets`, `startOf` and
// `endOf` read a child's bytes out of the same string the file arrived in, and
// there is no coordinate translation anywhere to get wrong.
function modelSpansAtLevel(tokens, level) {
  const spans = [];
  let i = 0;
  while (i < tokens.length) {
    const token = tokens[i];
    // `inline` is the one mapped token that is not a block, and markdown-it
    // puts it one level below the paragraph or heading carrying it — so a
    // container's children are never inlines and this clause never fires
    // today. It is here because if that ever stopped being true, an inline's
    // span would overlap its own parent's and those bytes would be emitted
    // twice; skipped, the worst case is a `gap` block that still holds them
    // exactly once.
    if (token.level !== level || !token.map || token.type === "inline") {
      i += 1;
      continue;
    }
    if (token.nesting === 1) {
      let j = i + 1;
      while (j < tokens.length && !(tokens[j].level === level && tokens[j].nesting === -1)) j += 1;
      spans.push({ open: token, tokens: tokens.slice(i, j + 1), before: tokens[i - 1] || null, start: token.map[0], end: token.map[1] });
      i = j + 1;
      continue;
    }
    if (token.nesting === 0) {
      spans.push({ open: token, tokens: [token], before: tokens[i - 1] || null, start: token.map[0], end: token.map[1] });
      i += 1;
      continue;
    }
    i += 1;
  }
  return spans;
}

const modelIsBlankLine = (line) => line.trim() === "";

/**
 * Every field a block has, in one place.
 *
 * Three things build blocks — the tiler, the gap, and (since slice 4) the
 * editor itself — and a field one of them forgot is a field that reads
 * `undefined` where the emitter expects a `null`. The list lives here so there
 * is one of it, and so the comments describing what each field means sit beside
 * the field rather than in whichever copy happened to be written first.
 */
function modelBlockShape(id, kind) {
  return {
    id,                  // minted, never reused: see modelParse
    kind,
    level: 0,            // a heading only: 1 to 6
    inline: null,        // the parser's inline token, for a leaf that has one
    tokens: [],          // the parser's own tokens, which the renderer walks
    hiddenBefore: null,  // see modelRenderBlock
    inlines: null,       // the inline tree, folded out of `inline` by modelInlines
    source: null,        // the block's exact bytes, or null once it is edited
    separator: "",       // the bytes between this block and the next
    children: null,      // a container's sub-blocks, tiling its own source
    leading: "",         // the container's bytes before its first child
    parent: null,        // set by the tiler; what makes modelTouch able to walk up
    marker: null,        // an item only: see modelItemPrefix
    contentIndent: null,
    quotePrefixes: null,  // inside a quote only: see modelQuotePrefix
    headingShape: null,   // a heading only: see modelHeadingShape
    leadingAffix: null,   // everything markdown-it took off the first line: see below
    // Whether an undo state also points at this block's contents — its inline
    // tree and its tokens. Set by modelForkDocument, cleared by modelUnshare,
    // and the whole of slice 6's step 7. See the History section.
    shared: false,
  };
}

// A block, before its source, separator and children are attached. `inline` is
// the token a paragraph or heading carries its content in — the editable
// structure once stage 2 converts it. Every other kind keeps its token slice
// and is edited as a whole for now.
function modelBlockFromSpan(span, md, id) {
  const kind = MODEL_BLOCK_KINDS[span.open.type] || "unknown";
  const inline = span.tokens.find((t) => t.type === "inline") || null;
  const block = modelBlockShape(id, kind);
  block.level = kind === "heading" ? Number(span.open.tag.slice(1)) : 0;
  block.inline = kind === "paragraph" || kind === "heading" ? inline : null;
  block.tokens = span.tokens;
  // The token immediately before this block's own in the parser's stream, but
  // only when it is a hidden one — which markdown-it's renderer looks back at,
  // and which a block rendered from its own slice cannot see. See the rendering
  // section at the bottom of this file.
  block.hiddenBefore = span.before && span.before.hidden ? span.before : null;
  // Eagerly rather than on first edit: the fold is a walk over tokens the
  // parser has already produced — 980 blocks and ~11,000 tokens across the
  // files the suite drives — and a field that is filled at exactly one moment
  // cannot be half-filled when the emitter reads it.
  block.inlines = modelInlines(block, md);
  return block;
}

/**
 * A row's cells, as its children. Stage 3's slice 4.
 *
 * **A cell is a node with an inline tree and no `source`.** `td_open` carries
 * no `map`, so a cell has no span of its own, and splitting a row's line on its
 * pipes to give it one was turned down in stage 2's slice 4 for being a second
 * source of spans beside the parser. It does not need one: the row keeps its
 * `source` until a cell in it is touched, and then the table is written again
 * from its cells by `modelEmitTable`. So the tiling invariant stops at the row,
 * for bytes, and the cell is the floor for text — the one place children do not
 * tile their parent, and the reason the emitter never joins a table's children.
 *
 * Children rather than a field of their own, so that everything that walks the
 * tree — forking, the id lookup, the selection mapping, `modelTouch` going up —
 * reaches a cell with no code of its own. Each cell holds the parser's three
 * tokens, `th_open` or `td_open` with its inline and close, which is exactly
 * what renders one `<th>` or `<td>`; the row keeps its own full token list, but
 * a container only ever renders its first and last.
 */
function modelRowCells(row, md, mint) {
  const cells = [];
  const tokens = row.tokens;
  for (let i = 0; i < tokens.length; i++) {
    const open = tokens[i];
    if (open.type !== "th_open" && open.type !== "td_open") continue;
    let close = i + 1;
    while (close < tokens.length && tokens[close].type !== open.type.replace("_open", "_close")) close += 1;
    const cell = modelBlockShape(mint(), "cell");
    cell.tokens = tokens.slice(i, close + 1);
    cell.inline = cell.tokens.find((t) => t.type === "inline") || null;
    cell.inlines = modelInlines(cell, md);
    cell.header = open.type === "th_open";
    const style = open.attrGet("style") || "";
    cell.align = (style.match(/text-align:(left|right|center)/) || [])[1] || "";
    cell.parent = row;
    cells.push(cell);
    i = close;
  }
  row.children = cells;
  row.leading = "";
}

/**
 * What a table's own lines say about how it is written, recorded at parse the
 * way an item's marker is. Stage 3's slice 4.
 *
 * Each line is split into the part that says where the table sits — the quote
 * chain, an item's indent, and on the first line the item's marker when the
 * table opens one — and the table's own text. The prefixes are put back on
 * every line `modelEmitTable` writes; the texts are what
 * `sniffTableConvention` reads, so a table in a quote or a list keeps to a
 * convention exactly when the same table at the margin would. `tableLines` is
 * kept too: a table that keeps to none writes its untouched lines back as they
 * were.
 */
function modelTableShape(table, lines) {
  const prefixes = [];
  const texts = [];
  lines.forEach((line, i) => {
    // Every line can carry a quote chain and an indent. Only the first can
    // carry markers too — of every list and quote the table opens, as in
    // `- > |a|b|` or `- - |a|b|` — so it is stripped until nothing more
    // comes off. No table row starts `>` or `- ` or `1. `, since that line
    // would have been a quote or a list item instead.
    const opener = i === 0 ? /^[ \t]*(?:>[ \t]?|(?:[-*+]|\d{1,9}[.)])[ \t]+)/ : /^[ \t]*>[ \t]?/;
    let cut = 0;
    for (let found = opener.exec(line); found && found[0]; found = opener.exec(line.slice(cut))) {
      cut += found[0].length;
    }
    cut += /^[ \t]*/.exec(line.slice(cut))[0].length;
    prefixes.push(line.slice(0, cut));
    texts.push(line.slice(cut).replace(/[ \t]+$/, ""));
  });
  table.tablePrefixes = prefixes;
  table.tableLines = texts;
  // Each line's cells as written. markdown-it pads a short row and drops a long
  // row's extra cells, so the model holds neither; a table where any row
  // differs from its header in count therefore keeps to no convention — laying
  // it out from the model's cells would add `||` to a short untouched row and
  // lose a long one's extras — and an edited long row keeps its extras from
  // here, since the reader never saw them and the file still has them.
  table.tableCells = texts.map((text) => splitTableRow(text).cells.map((cell) => cell.trim()));
  const width = table.tableCells[0].length;
  const even = table.tableCells.every((cells, i) => i === 1 || cells.length === width);
  table.tableConvention = even ? sniffTableConvention(texts) : null;
}

// A line no token claimed. Same shape as any other block, with nothing to parse
// and nothing to render — see `modelParse` for what lives here and why.
function modelGapBlock(id) {
  return modelBlockShape(id, "gap");
}

/**
 * A block's inline content as a tree. Slice 2's step 1.
 *
 * markdown-it hands inline content over as a **flat** list of tokens with
 * `nesting` on each — `+1` opens, `-1` closes, `0` is a leaf — so `**a [b](c)**`
 * arrives as six tokens in a row rather than as a mark holding a link. This
 * folds that list back into the tree the structure describes, which is what an
 * edited block is re-emitted from (step 3) and what stage 2's format commands
 * act on.
 *
 * **The fold is on `nesting`, never on a list of mark kinds** — the same rule
 * the block tiler follows one level up, and for the same reason: a construct
 * this file has never heard of still nests correctly, and the kinds table only
 * names it. An unmapped token comes back as kind `"unknown"` holding its own
 * markup and content, which is a thing to look at rather than a thing lost.
 *
 * **A mark carries the delimiter as the author wrote it.** `_a_` and `*a*` are
 * both em and are told apart by `markup`; so are `__a__` and `**a**`, and a
 * code span's backtick run. That is per-node fidelity, where
 * `sniffMarkdownStyle` can only make one guess for a whole document — strictly
 * better, and it costs nothing to keep, because the parser already recorded it.
 *
 * **The token stays on the node.** Everything the parser kept that this shape
 * does not name — a link's href, title and `data-ref-label` stamp, an image's
 * `src` — is read off it by steps 3 and 5 rather than re-derived from the
 * source, which would be a second parser free to disagree with the first.
 *
 * **An image is one node, not its alt text.** markdown-it parses the alt into
 * `token.children`, and those are deliberately not folded in: the alt is one
 * atom in step 2's offset space, and its source is already on `token.content`.
 *
 * Leaves carry `children: null` rather than `[]`, the same convention blocks
 * use, because "has children" is the test the emitter switches on.
 *
 * **One kind of token is dropped**, and only one: a zero-length text token, of
 * which markdown-it leaves one on each side of every mark it converts. See the
 * comment in the loop.
 *
 * Returns null for a block with no inline token at all — a fence, a rule, a
 * gap, and every container, whose text lives in its own children. A table row
 * is the one place that is a limit rather than a fact: its cells hold inline
 * tokens, but `td_open` carries no `map`, so a cell is not a block for them to
 * hang off. That is 1b's floor and is unchanged here.
 */
function modelInlines(block, md) {
  if (!block.inline) return null;
  const content = block.inline.content;

  const root = [];
  const stack = [root];
  // The node currently open at each level of `stack`, parallel to it and one
  // longer than deep — `opens[0]` is null, standing for the root, which has no
  // closing delimiter to consume. Needed because a close token carries none of
  // the information consuming its delimiter needs (which mark, which link):
  // that lives on the node the matching open token built, and this is how the
  // loop still has it by the time nesting === -1 arrives.
  const opens = [null];
  // The cursor into `content` — this block's raw markdown, marker and
  // continuation indent already stripped (see the fold's own doc comment) —
  // that step 3's raw-source tracking advances token by token. Token order is
  // source order, so this is a single left-to-right pass, the same shape as
  // `modelTileRange`'s over lines rather than characters.
  let pos = 0;

  for (const token of block.inline.children || []) {
    // markdown-it's emphasis rule leaves a zero-length text token on each side
    // of a mark it converted — `**a**` arrives as text("") strong text("") —
    // and 410 of the 6,303 text tokens in the files the suite drives are these.
    // They are the parser's bookkeeping rather than anything the author wrote:
    // they hold no bytes, so dropping them cannot lose one, and keeping them
    // would put positions in step 2's offset space that no caret can tell from
    // their neighbours. This is the fold's one omission, and it is checked as
    // one — the suite asserts that every token it does not carry is an empty
    // text token.
    if (token.type === "text" && token.content === "") continue;

    if (token.nesting === -1) {
      // A close carries nothing an open did not: same markup, no content. An
      // unmatched one cannot happen from markdown-it, and if it ever did,
      // popping the root would strand everything after it outside the tree —
      // so the guard drops the token rather than the rest of the block.
      const open = opens[opens.length - 1];
      // Kept, not discarded, since slice 3: rendering an edited block means
      // handing markdown-it's renderer a token list built back out of this
      // tree, and a mark needs the close the parser wrote rather than one this
      // file invented. It carries nothing an open did not, which is why it was
      // dropped before there was anything to hand it to.
      if (open) { open.closeToken = token; pos = modelCloseInline(open, content, pos, md); }
      // A link the file wrote over a space at its edge keeps it there, for as
      // long as its text is the one read here (`modelHangs`).
      if (open && modelIsWordedLink(open) && (modelPeelMarkEdge(open.children, -1).peeled.length ||
        modelPeelMarkEdge(open.children, 1).peeled.length)) open.hangs = modelInlineText(open.children);
      if (stack.length > 1) { stack.pop(); opens.pop(); }
      continue;
    }

    const node = {
      kind: MODEL_INLINE_KINDS[token.type] || "unknown",
      markup: token.markup,
      content: token.content,
      token,
      closeToken: null,   // a mark only, filled when its close arrives
      children: null,
    };
    stack[stack.length - 1].push(node);

    if (token.nesting === 1) {
      pos = modelOpenInline(node, pos);
      node.children = [];
      stack.push(node.children);
      opens.push(node);
    } else {
      // Inside `<…>` every byte is literal and the parser's text is the
      // address decoded (`%20` reads as a space), so the raw spelling is
      // the bytes up to the closing `>`, which an autolink cannot hold, and
      // never a scan for escapes, which takes `\\` as one backslash.
      const autolink = opens[opens.length - 1]?.markup === "autolink";
      if (autolink && node.kind === "text") {
        const close = content.indexOf(">", pos);
        node.raw = content.slice(pos, close);
        // Kept past an edit, which clears `raw`, so the escapes nobody
        // touched are written as they were (`modelAutolinkText`).
        node.spelling = { raw: node.raw, content: node.content };
        pos = close;
      } else pos = modelLeafInline(node, content, pos, md);
    }
  }
  return root;
}

// CommonMark's escapable set — the only characters a backslash can neutralise.
// `\q` is not one of these and is not an escape at all: both the backslash and
// the `q` reach the text token, so the plain-character branch below already
// handles it without this table's help.
const MODEL_ESCAPABLE = /[!"#$%&'()*+,\-./:;<=>?@[\]\\^_`{|}~]/;

/**
 * A leaf's rendered text, matched back onto the raw bytes it came from.
 *
 * markdown-it decodes a backslash escape before the text token ever exists —
 * `\*not em\*` arrives as the single token `*not em*`, with no per-character
 * record of which asterisk had a backslash in front of it — so the only way
 * back is to walk `content` and `plain` together and notice where they part
 * company for exactly the two characters an escape costs.
 *
 * An HTML entity or a numeric character reference is decoded too, with no
 * fixed width, so at an `&` the run the parser's own entity rule would take is
 * decoded by the parser's own table (`modelDecodeEntity`) and taken when the
 * decoded text is what `plain` holds next (tasks/entities-open.md). A run the
 * parser leaves literal, `&foo;`, falls through to the plain branch.
 *
 * Returns `{ raw, length, entities }` on a clean match — `raw` is the exact
 * source text, escapes and entities included, `length` is how much of
 * `content` it consumed, which is this block's contribution to keeping every
 * later node's cursor in sync, and `entities` is each entity taken, as
 * `{ start, end, raw }` with `start` and `end` counted in `plain`. Returns
 * `null` when it cannot resolve the next character at all, which a parse of
 * the same `content` should never give.
 */
function modelScanEscaped(content, pos, plain, md) {
  let i = pos;
  let j = 0;
  let raw = "";
  const entities = [];
  while (j < plain.length) {
    if (content[i] === "\\" && MODEL_ESCAPABLE.test(content[i + 1] || "") && content[i + 1] === plain[j]) {
      raw += content.slice(i, i + 2);
      i += 2;
      j += 1;
      continue;
    }
    const entity = content[i] === "&" ? modelDecodeEntity(md, content.slice(i, i + 40)) : null;
    if (entity && plain.startsWith(entity.text, j)) {
      raw += entity.raw;
      entities.push({ start: j, end: j + entity.text.length, raw: entity.raw });
      i += entity.raw.length;
      j += entity.text.length;
      continue;
    }
    if (content[i] === plain[j]) {
      raw += content[i];
      i += 1;
      j += 1;
      continue;
    }
    return null;
  }
  return { raw, length: i - pos, entities };
}

// markdown-it's entity rule, read off its source: a numeric reference of up to
// six hex or seven decimal digits, or a name of a letter and up to 31 letters
// and digits, then `;`. Only the shape: whether a name is an entity is the
// parser's table's question.
const MODEL_ENTITY = /^&(?:#(?:x[0-9a-f]{1,6}|[0-9]{1,7})|[a-z][a-z0-9]{1,31});/i;

// The entity at the start of `text`, as `{ raw, text }` — its spelling and
// what the parser decodes it to — or null where the parser would leave the
// `&` literal. Decoded by the parser's own `unescapeAll`, which shares the
// entity rule's table; a numeric reference to a code point the rule refuses
// (`&#0;`, past U+10FFFF) is left alone by `unescapeAll` but read by the rule
// as U+FFFD, which is what the parser's text holds.
function modelDecodeEntity(md, text) {
  const match = MODEL_ENTITY.exec(text);
  if (!match || typeof md?.utils?.unescapeAll !== "function") return null;
  const decoded = md.utils.unescapeAll(match[0]);
  if (decoded !== match[0]) return { raw: match[0], text: decoded };
  return match[0][1] === "#" ? { raw: match[0], text: "\uFFFD" } : null;
}

// The whitespace CommonMark strips from the start of a paragraph's
// continuation line. Both breaks below read it the same way, immediately
// after their own newline: a hard break's raw span is its spelling plus the
// newline plus this, and a soft break's is the newline plus this, because the
// indent is invisible to rendering but is still bytes the source spent —
// **`raw` is the *inverse* of rendering, not of what CommonMark keeps**, and an
// untouched break sitting next to an edited sibling has to give every one of
// those bytes back or D1 stops being true one line into the next one.
function modelContinuationIndent(content, pos) {
  return /^[ \t]*/.exec(content.slice(pos))[0];
}

// The closing backtick run for a code span opened by `markup` at `pos`: the
// first occurrence of that exact run that is not itself part of a longer one.
// CommonMark's own rule — an opening and closing run must match in length, and
// a run one backtick longer on either side does not count as a delimiter at
// all — so `` ``a` `` ` `` has to skip the lone backtick inside it rather than
// closing there. Returns -1 for an unterminated span, which cannot happen for
// a code-span token markdown-it already committed to; kept as a return value
// rather than an assumption because nothing here re-validates the parser's
// own decision.
function modelCodeSpanClose(content, pos, markup) {
  let search = pos;
  for (;;) {
    const idx = content.indexOf(markup, search);
    if (idx < 0) return -1;
    const before = idx > 0 ? content[idx - 1] : "";
    const after = content[idx + markup.length] || "";
    if (before !== "`" && after !== "`") return idx;
    search = idx + 1;
  }
}

/**
 * The raw text after a link's or image's closing `]`: `(dest "title")`,
 * `[label]`, or nothing at all for a shortcut reference. One function for
 * both constructs because the grammar is one function upstream too — a link
 * and an image differ only in the `!` before the `[`, which the caller has
 * already consumed by the time this runs — and because which of the three
 * forms is in front of the cursor is answered by looking at one character
 * rather than by being told: `(` is inline, `[` is a reference (empty for the
 * collapsed form), anything else is a shortcut with nothing left to read.
 *
 * The inline branch calls `md.helpers.parseLinkDestination` and
 * `parseLinkTitle` rather than re-deriving the grammar by hand — the same
 * reuse `referenceAwareLink` in markdown-parser.js already argues for, and for
 * the same reason: an angle-bracket destination, an escaped paren inside a
 * bare one, and a quoted-versus-parenthesised title all have escaping and
 * nesting rules a hand-rolled version would have to get right a second time.
 * It mirrors that rule's own skip-parse-skip-parse-skip loop exactly, which is
 * what makes the returned raw span include the destination's brackets and the
 * title's quotes verbatim rather than a value already stripped of them.
 *
 * The reference branch ends the label where `md.helpers.parseLinkLabel` ends
 * it, on an inline state over the same string — the call markdown-it's link
 * rule and `referenceAwareLink` make for it — so an escaped bracket, and a
 * nested token the rule skips, stay inside the label. A search for the next
 * `]` ended `[a\]b]` at `\]` until 2026-12-07, and the file threw as it opened
 * (tasks/raw-spelling-alt-and-label.md). Where the rule finds no label the
 * tail is empty, as the parser's is: the link is a shortcut, the `[` text.
 */
function modelLinkOrImageTail(content, pos, md) {
  if (content[pos] === "[") {
    const state = new md.inline.State(content, md, {}, []);
    const end = md.helpers.parseLinkLabel(state, pos);
    if (end < 0) return { raw: "", length: 0 };
    return { raw: content.slice(pos, end + 1), length: end + 1 - pos };
  }
  if (content[pos] === "(") {
    let cursor = pos + 1;
    const skipWs = () => {
      while (cursor < content.length && /[ \t\n]/.test(content[cursor])) cursor += 1;
    };
    skipWs();
    const dest = md.helpers.parseLinkDestination(content, cursor, content.length);
    if (dest.ok) cursor = dest.pos;
    skipWs();
    const title = md.helpers.parseLinkTitle(content, cursor, content.length);
    if (title.ok) cursor = title.pos;
    skipWs();
    if (content[cursor] === ")") cursor += 1;
    return { raw: content.slice(pos, cursor), length: cursor - pos };
  }
  return { raw: "", length: 0 }; // a shortcut: `![alt]` or `[text]`, nothing after it
}

// The raw markup a mark's or a link's *open* token consumes: a mark's own
// delimiter, exactly as written (`markup` already carries it, per-node, which
// is slice 2 step 1's whole point); `[` for a link's opening bracket, whose
// token carries no markup of its own except to say "autolink" instead of the
// text `<` it actually wrote.
function modelOpenInline(node, pos) {
  if (node.kind === "link") return pos + 1; // "<" or "[" — both one character
  return pos + node.markup.length;
}

// The raw markup a mark's or a link's *close* token consumes: a mark's own
// closing delimiter, or a link's `]` (`>` for an autolink) plus whatever
// `modelLinkOrImageTail` finds after it — recorded on the node here rather
// than by the caller, since the close token is the only place in the loop
// that still has the node once its children are done.
function modelCloseInline(node, content, pos, md) {
  if (node.kind === "link") {
    if (node.markup === "autolink") return pos + 1; // ">"
    const cursor = pos + 1; // "]"
    const tail = modelLinkOrImageTail(content, cursor, md);
    node.tail = tail.raw;
    return cursor + tail.length;
  }
  return pos + node.markup.length;
}

/**
 * A leaf token's raw span, and — for the four kinds step 3 exists for — the
 * bytes markdown-it's own token discarded, recorded on the node the way 1b's
 * step 5 records a list item's marker: at parse, where the bytes are in hand,
 * because re-deriving them at emit time would be a second place free to
 * disagree with this one.
 *
 * - **`code-span`** keeps its padding (or the absence of it) in `raw`, the
 *   exact text between the backtick runs — markdown-it's `content` has already
 *   had a required single space stripped from each side when the span opens or
 *   closes on a backtick itself.
 * - **`hardbreak`** keeps which spelling in `raw`: markdown-it hands back a
 *   bare token for both a trailing backslash and two-or-more trailing spaces,
 *   which is the one divergence measured across this repo's own files that
 *   drove TODO 2.3 under the current design and is closed here by construction
 *   instead of by a document-wide sniff.
 * - **`image`** keeps its alt text's raw spelling in `raw` and its destination
 *   tail in `tail` — not one of the plan's four named spellings, but needed for
 *   the same reason a mark needs its delimiters recorded: an image sitting
 *   untouched next to an edited sibling still has to reconstruct exactly, and
 *   nothing else on the node says how.
 * - **`text`** and the `unknown` fallback keep their raw spelling, escapes
 *   and entities included, in `raw` — this is the "an escape" item in the
 *   plan's list of four, folded into the same field text already needed
 *   reconstructed. A text leaf holding an entity also keeps where each one
 *   was in `entities`, which outlives an edit (`modelKeepEntities`).
 * - **`softbreak`** keeps the whole separator CommonMark discards as
 *   insignificant — a trailing run of spaces before the newline, if any, and
 *   the next line's own leading indent — in `raw`. A fifth thing the plan does
 *   not name, and it is not optional the way it might look: this is invisible
 *   to rendering, not to the file, and an untouched break the emitter has to
 *   reproduce next to an edited sibling needs every one of those bytes back or
 *   D1 is only true until the next line.
 * - **`math`** needs nothing recorded: `mathSpan` in markdown-parser.js takes
 *   its content as a verbatim slice with no escaping applied at all, so
 *   `markup + content + markup` already is the raw span.
 */
function modelLeafInline(node, content, pos, md) {
  switch (node.kind) {
    case "code-span": {
      const start = pos + node.markup.length;
      const close = modelCodeSpanClose(content, start, node.markup);
      node.raw = content.slice(start, close);
      return close + node.markup.length;
    }
    case "hardbreak": {
      const spelling = content[pos] === "\\" ? "\\" : /^ {2,}(?=\n)/.exec(content.slice(pos))[0];
      const after = pos + spelling.length + 1; // past the spelling and the newline
      const indent = modelContinuationIndent(content, after);
      node.raw = spelling + "\n" + indent;
      return after + indent.length;
    }
    case "softbreak": {
      // A paragraph's continuation line loses its own leading indentation to
      // CommonMark before inline parsing ever runs — not only a break's own
      // trailing spaces, which is why `raw` carries both: the trailing run (if
      // any), the newline, and the next line's stripped indent. Miss the
      // second half and the cursor lands inside that indent instead of at the
      // line's first real character, and every node after the break reads
      // short by however wide it was.
      const trailing = /^[ \t]*(?=\n)/.exec(content.slice(pos))[0];
      const after = pos + trailing.length + 1; // past the trailing run and the newline
      const indent = modelContinuationIndent(content, after);
      node.raw = trailing + "\n" + indent;
      return after + indent.length;
    }
    case "math":
      return pos + node.markup.length + node.content.length + node.markup.length;
    case "image": {
      // The image token's `content` is the alt as written, the parser's own
      // slice of this same string, so it is the raw spelling already. Scanned
      // as decoded text it misread `&amp;`, which decodes to the `&` it starts
      // with (tasks/raw-spelling-alt-and-label.md).
      let cursor = pos + 2; // "!["
      if (!content.startsWith(node.content, cursor)) throw modelUnresolvedSpelling(node);
      node.raw = node.content;
      cursor += node.content.length + 1; // the alt text, then "]"
      const tail = modelLinkOrImageTail(content, cursor, md);
      node.tail = tail.raw;
      return cursor + tail.length;
    }
    default: {
      const scan = modelScanEscaped(content, pos, node.content, md);
      if (!scan) throw modelUnresolvedSpelling(node);
      node.raw = scan.raw;
      // What an edit keeps of the leaf's spelling: its entities, and the text
      // they were read in (`modelKeepEntities`).
      if (scan.entities.length) node.entities = { content: node.content, spans: scan.entities };
      return pos + scan.length;
    }
  }
}

// `modelScanEscaped` matches escapes and entities, and so gives up only where
// the parser's text disagrees with its own source, which no parse should give.
// Thrown rather than papered over with a guess: a wrong guess here does not
// just misrender this one node, it leaves the cursor short for every sibling
// after it, which is the exact silent-wrong-file failure `modelEmitBlock`'s own
// throw exists to prevent one level up. It threw on every entity until
// 2026-12-07 (tasks/entities-open.md).
function modelUnresolvedSpelling(node) {
  return new Error(`cannot recover the raw spelling of a ${node.kind} node: ${JSON.stringify(node.content)}`);
}

// A literal backslash immediately before a CommonMark-escapable character, or
// an `&` that starts a run shaped like a real HTML entity or numeric
// character reference — the two things markdown-it decodes on its own, with
// no delimiter pair to find and remove the way a mark's or a link's has.
// Fixed here rather than by reparsing and searching, unlike everything else
// `modelEscapeText` handles: a literal backslash before punctuation always
// needs a second one in front of it to stay literal, and an entity-shaped run
// always needs its `&` escaped, regardless of anything else in the string —
// there is no context that changes either answer, which is exactly what makes
// them safe to fix in one static pass before the construct search below ever
// runs. Left alone, both are invisible to that search: a self-decoding run
// still reparses to exactly one flat `text` token, just not the one the
// caller meant, and hunting for *which* backslash to blame by re-parsing
// forwards from the start of the string never converges — escaping the wrong
// one only grows a longer run of backslashes in the same place forever.
function modelEscapeSilentTriggers(text) {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "\\" && MODEL_ESCAPABLE.test(text[i + 1] || "")) {
      out += "\\\\";
    } else if (ch === "&" && /^&(#x[0-9a-f]+|#[0-9]+|[a-z][a-z0-9]*);/i.test(text.slice(i))) {
      out += "\\&";
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Where, in a candidate that has already been through
 * `modelEscapeSilentTriggers` but is *not yet* flat, the first remaining
 * construct begins — the position `modelEscapeText` should slip a backslash
 * in front of.
 *
 * A naive version of this search asks one global question per character —
 * *does everything from here on reparse as plain text?* — and it is wrong:
 * that question is blind to which construct is actually responsible, so one
 * real pair anywhere in the string fails the check for every character to its
 * left, including punctuation with nothing to do with it. Measured against
 * `tests/fixtures/torture.md`'s own deliberately adversarial prose, that
 * version escaped a colon and a comma in front of two unrelated emphasis
 * pairs later in the same sentence — safe, since escaping never adds a
 * meaning, but not minimal, and minimal is the entire point (see
 * `modelEscapeText`).
 *
 * So this asks a narrower question instead, using the same token-consumption
 * arithmetic step 3 already built for `modelLeafInline`: walk the candidate's
 * own reparse in source order, consuming each text token's raw span with
 * `modelScanEscaped` exactly as an unedited leaf would, and stop at the first
 * token that is not a plain top-level `text` — the position where a mark
 * opens, a code span's backticks start, a link's `[`, or wherever a stray `$`
 * paired into maths. That position depends on nothing to its right, which is
 * what makes it safe to escape and move on rather than re-deriving the whole
 * string's flanking rules from scratch. Nothing to its right *within this
 * candidate*, that is: a delimiter can still pair with one in another leaf,
 * which is `modelEscapeStrayDelimiters`'s question rather than this one's.
 *
 * Assumes there is nothing left for `modelScanEscaped` to fail on — no
 * unescaped backslash-before-punctuation, no live entity — which is exactly
 * what the pre-pass guarantees, so a failure here is this function's own bug
 * rather than a case to recover from, and it throws rather than guessing at
 * one.
 *
 * Returns -1 on a candidate that is already flat, which callers use as the
 * stopping condition rather than a special case.
 */
function modelFirstConstruct(md, candidate) {
  const children = md.parseInline(candidate, {})[0]?.children || [];
  if (children.length === 1 && children[0].type === "text") return -1;

  let pos = 0;
  for (const token of children) {
    if (token.nesting === -1) continue; // a closer's position was fixed by its opener
    if (token.type !== "text") return pos;
    const scan = modelScanEscaped(candidate, pos, token.content, md);
    if (!scan) throw new Error(`modelEscapeSilentTriggers left something unresolved: ${JSON.stringify(candidate)}`);
    pos += scan.length;
  }
  return pos; // defensive: children.length > 1 with every token "text" cannot happen (text_collapse merges adjacent text)
}

/**
 * The minimal backslash-escaping of a run of plain text — content with
 * nothing recorded to put back, because it is genuinely new: typed fresh, or
 * built by an editing command rather than folded from a parse. 1.0% of this
 * repo's own text tokens hold a character that would re-parse as something
 * else if handed back plain, which is narrow enough that a rash of escapes
 * nobody wrote would be a worse failure than the one this fixes — MARKDOWN.md's
 * **S3** already settled this as the sniffer's whole argument extended one
 * level down: record first (step 3), sniff second, house style never, and
 * "escape everything that could possibly be markup" is exactly the house
 * style this refuses to have an opinion of its own.
 *
 * **Verified by asking the real parser, not by re-deriving CommonMark's
 * flanking rules by hand** — the same reuse step 3's link-tail parsing already
 * argues for, and for a sharper reason here: whether `*a*` is emphasis depends
 * on what is on both sides of each delimiter, which is exactly the kind of
 * rule a hand-rolled version is most likely to get subtly wrong in a case
 * nobody thought to write down.
 *
 * Two passes. `modelEscapeSilentTriggers` first, for the two things markdown-it
 * decodes with no delimiter of their own — a backslash already in the plain
 * text, an entity-shaped run — because those have no position a reparse can
 * blame; then `modelFirstConstruct`, repeated: find the first real construct
 * left, escape its opening character, reparse, repeat. Each escape can only
 * unblock the parser (never introduce a new pairing that was not already
 * possible from characters already present), so the loop always terminates,
 * and it terminates having touched only the characters that were actually
 * responsible. `*a*` escapes only its opening delimiter, because once it is
 * gone the second `*` has no partner left to pair with and the very next
 * check already comes back flat.
 *
 * The guard bound is generous rather than exact — one escape can, in the
 * pathological case, only ever remove one construct's worth of tokens, so the
 * number of iterations is bounded by how many independent constructs `text`
 * could possibly contain, which is at most its length. Thrown rather than
 * returned if that bound is ever hit, the same call `modelUnresolvedSpelling`
 * makes one level up: silently handing back a candidate that still is not
 * flat would write a file that does not say what the editor thinks it does.
 *
 * What this does not reach: a character that is only ambiguous alongside a
 * *sibling* node's content (two texts either side of an untouched mark, say)
 * is judged on this node's own text alone, and `modelInlineSource` then judges
 * every typed delimiter again against the whole block through
 * `modelEscapeStrayDelimiters`, since markdown pairs delimiters across a
 * paragraph — and a leading block marker (`#`,
 * `>`, a list marker) is not this function's question at all — only the
 * block emitter that places a leaf at a block's true start can answer that,
 * which is `modelEscapeLineStarts`, called from `modelEmitLeaf`.
 */
function modelEscapeText(md, text) {
  // Nothing needs no escaping. Said first because the loop below asks the
  // parser for a construct in the empty string, finds none it can place, and
  // gives up — which an image with no description (stage 3's slice 2) reached.
  if (text === "") return "";
  let candidate = modelEscapeSilentTriggers(text);
  for (let guard = 0; guard <= text.length; guard++) {
    const at = modelFirstConstruct(md, candidate);
    if (at < 0) return candidate;
    candidate = candidate.slice(0, at) + "\\" + candidate.slice(at);
  }
  throw new Error(`could not escape to a flat reparse: ${JSON.stringify(text)}`);
}

// A link destination as CommonMark accepts it plain — no whitespace, no
// unescaped parenthesis, no control character — which the `<...>` form below
// exists precisely to hold whatever this can't: something already normalised
// by `normalizeLink` (a %-encoded space, say) almost always lands here, since
// encoding is what removed the characters that would have forced the other
// form in the first place.
const MODEL_BARE_DESTINATION = /^[^\s()<>\x00-\x1f]*$/;

/**
 * A link or image destination, as markdown rather than as the resolved string
 * `href` on the token — `attrGet("href")` is already what `normalizeLink`
 * made of whatever was typed, not what a fresh command would type, so this is
 * new markdown built from it rather than a spelling put back.
 *
 * Bare whenever nothing forces the alternative — the common case, since a
 * normalised URL rarely still carries a raw space or paren. Wrapped in
 * `<...>` otherwise, with `\` escaped first so the two escapes it adds for
 * `<` and `>` are never themselves mistaken for one the destination already
 * had — order matters here the way it does in `modelEscapeSilentTriggers`.
 */
function modelEscapeLinkDestination(href) {
  if (MODEL_BARE_DESTINATION.test(href)) return href;
  return "<" + href.replace(/\\/g, "\\\\").replace(/</g, "\\<").replace(/>/g, "\\>") + ">";
}

// A link or image title as markdown: double-quoted, with a literal backslash
// or double quote escaped first-then-second for the same reason the
// destination above orders its two escapes — inserting `\"` for an existing
// quote must not itself look like an existing escaped backslash.
function modelEscapeLinkTitle(title) {
  return '"' + title.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
}

/**
 * The `(dest "title")` or `[label]` tail `modelInlineSource` falls back to for
 * a link or an image with no `tail` recorded — one built fresh by a command,
 * or one whose destination a command changed, rather than one carried
 * untouched from a parse. Reference-versus-inline is read off `data-ref-label`
 * exactly as step 3's own tail-parsing does, not re-decided here: a link
 * still stamped with a label re-emits as a reference, in the label's
 * **explicit** form regardless of whatever shortcut or collapsed form the
 * source might once have used — docs/architecture/model.md's accepted loss for an edited
 * reference link, unchanged and needing no new argument here.
 *
 * **Whether that label still resolves is slice 3's step 4**, and `defines` is
 * how the answer gets here: step 5 declined the question because a single
 * node's `token` cannot answer one about the whole document, and named
 * whichever block-level emitter eventually called this as the owner.
 * `modelEmitLeaf` is that emitter. A label the document no longer defines
 * falls through to the inline form instead of writing a reference that renders
 * as literal text — the href on the token being the last thing the label
 * resolved to, which is the best answer available and strictly better than a
 * dangling one.
 *
 * With no resolver it answers yes, which is step 5's behaviour unchanged: a
 * caller emitting one block in isolation has handed over no document and so
 * cannot be told the label is gone, and inventing an inline link out of a
 * possibly stale href on that basis would be worse than leaving the spelling
 * the stamp asked for.
 */
function modelRebuildTail(token, destAttr, defines = () => true) {
  const label = token.attrGet("data-ref-label");
  if (label !== null && defines(label)) return "[" + label + "]";
  const dest = modelEscapeLinkDestination(token.attrGet(destAttr) || "");
  const title = token.attrGet("title");
  return title === null ? "(" + dest + ")" : "(" + dest + " " + modelEscapeLinkTitle(title) + ")";
}

/**
 * An inline tree back to the raw text it was folded from — the inverse of
 * `modelInlines`, for the nodes it recorded a spelling on. On a tree nothing
 * has touched, this reproduces `block.inline.content` exactly, which is what
 * lets an untouched leaf sitting beside an edited one still come back
 * byte-identical once slice 3 gives a container-level emitter something to
 * call this from.
 *
 * `node.raw ?? modelEscapeText(md, node.content)` is the fallback that makes
 * genuinely new content fall through cleanly: a mark or a text run built by an
 * editing command rather than folded from a parse has no `raw` at all, and
 * step 4 is what makes rendering it from plain content safe rather than
 * merely convenient. `node.tail ?? modelRebuildTail(...)` is step 5's version
 * of the same fallback, one level up: a link or image whose destination
 * changed, or one built fresh, has no `tail` either, and is rebuilt from its
 * token's `attrs` instead of the bytes nobody wrote yet.
 *
 * Then one pass over the whole result, because a delimiter cannot be judged
 * inside its own leaf — see `modelEscapeStrayDelimiters`. The pass reaches every
 * caller: the save path, the drag fragment, table cells and the format
 * commands' readback all judge the escaped result. Untouched
 * leaves are never part of it, so on a tree nothing has touched this is the
 * concatenation and nothing more.
 */
function modelInlineSource(nodes, md, defines) {
  // A block whose written marks come to touch is written again from a copy of
  // the tree with each touching pair joined into one mark (`modelJoinMarks`),
  // until none touch; joining two can bring the marks inside them together.
  // Each pass joins at least one pair, so it ends; a pass that can join none
  // writes what it has.
  let tree = nodes;
  for (;;) {
    const emit = { out: "", fresh: [], marks: [], maths: [] };
    modelInlineSourceInto(emit, tree, md, defines);
    const joints = modelRespellMarks(emit);
    modelDigitAfterMath(emit, md);
    const joined = joints.length ? modelJoinMarks(tree, joints) : tree;
    if (joined === tree) return modelEscapeStrayDelimiters(md, emit.out, emit.fresh, defines);
    tree = joined;
  }
}

// The whitespace and line breaks at one edge of a mark's contents — the front
// when `side` is negative, the back when positive — split off without
// touching the tree: `core` is the contents without them, with copies where a
// leaf or a nested mark was cut, and `peeled` is what came off, in document
// order. A nested mark is peeled through, so `***e ***` gives up its space to
// both marks. What counts is the spelling that will be written: a leaf with
// recorded bytes is cut by its `raw`, since only whitespace actually written
// beside a delimiter stops it. A link is peeled through as a mark is, but for one
// that would have no text left, which keeps its whitespace and its address, and
// for one the file itself wrote over a space (`modelHangs`).
function modelPeelMarkEdge(nodes, side) {
  const core = modelKeepEntities(nodes).slice();
  let peeled = [];
  const edge = side < 0 ? /^[\p{Zs}\t]+/u : /[\p{Zs}\t]+$/u;
  const add = (more) => { peeled = side < 0 ? peeled.concat(more) : more.concat(peeled); };
  while (core.length) {
    const index = side < 0 ? 0 : core.length - 1;
    const node = core[index];
    if (node.kind === "softbreak" || node.kind === "hardbreak") {
      core.splice(index, 1);
      add([node]);
      continue;
    }
    if (node.children && (MODEL_MARK_KINDS.has(node.kind) || modelIsWordedLink(node))) {
      if (modelHangs(node)) break;
      const inner = modelPeelMarkEdge(node.children, side);
      if (!inner.core.length && node.kind === "link") break;
      add(inner.peeled);
      if (!inner.core.length) { core.splice(index, 1); continue; }
      if (inner.peeled.length) core[index] = Object.assign({}, node, { children: inner.core, origin: node.origin || node, hangs: null });
      break;
    }
    if (node.kind !== "text") break;
    const spelling = node.raw ?? node.content;
    const space = spelling.match(edge);
    if (!space) break;
    if (space[0] === spelling) {
      core.splice(index, 1);
      add([node]);
      continue;
    }
    const cut = (text, length) => side < 0 ? text.slice(length) : text.slice(0, text.length - length);
    core[index] = Object.assign({}, node, {
      content: cut(node.content, space[0].length),
      raw: node.raw == null ? null : cut(node.raw, space[0].length),
    });
    add([{ kind: "text", content: space[0], raw: node.raw == null ? null : space[0] }]);
    break;
  }
  return { core, peeled };
}

// A link with a text of its own, which a bare address in angle brackets has not.
function modelIsWordedLink(node) {
  return node.kind === "link" && node.markup !== "autolink";
}

// Whether a link stands over a space as the file wrote it: an edit to its text, a
// split included, leaves it none of the file's.
function modelHangs(node) {
  return node.hangs != null && node.hangs === modelInlineText(node.children);
}

// A link once edited is none of the file's for good, also if its text comes back.
// Every edit draws its block, so `modelInlineTokens` is where this is called, on
// the tree itself and before `modelClearEdges` copies out of it.
function modelDropHangs(nodes) {
  for (const node of nodes || []) {
    if (node.hangs != null && !modelHangs(node)) node.hangs = null;
    if (node.children) modelDropHangs(node.children);
  }
}

// A strike or a link as it is drawn and written: what stands before it, itself,
// and what stands after. A line through or under a space hangs over nothing, so
// whitespace at either edge goes outside; the tree keeps it inside, where the
// caret is, and the next word typed goes on in the mark
// (tasks/struck-edge-space.md). A link the file wrote over a space is left as
// written, and any other node is itself.
function modelClearEdges(node) {
  if (!node.children || !(node.kind === "strike" || modelIsWordedLink(node)) || modelHangs(node)) return [node];
  const front = modelPeelMarkEdge(node.children, -1);
  const back = modelPeelMarkEdge(front.core, 1);
  if (!front.peeled.length && !back.peeled.length) return [node];
  if (!back.core.length) return node.kind === "link" ? [node] : front.peeled.concat(back.peeled);
  return [...front.peeled, Object.assign({}, node, { children: back.core, origin: node.origin || node, hangs: null }), ...back.peeled];
}

// An edited text leaf as the leaves it is written as: each entity it was read
// with whose character no edit has touched, a leaf of its own carrying the
// entity's spelling as its `raw`, and the text between them leaves with none,
// written afresh (tasks/entities-open.md). An edit clears `raw`, and written
// afresh `&nbsp;` would come back as a bare U+00A0 and `&#32;` as a space,
// which at a mark's inner edge `modelPeelMarkEdge` would move outside it.
// Only entities: an escape in the same leaf is respelt as it always was, and
// the fresh text is judged by the whole-block pass like any other. Every
// other node is handed back as it is.
function modelKeepEntities(nodes) {
  const kept = (node) => node.kind === "text" && node.raw == null && node.entities;
  if (!nodes.some(kept)) return nodes;
  return nodes.flatMap((node) => {
    if (!kept(node)) return [node];
    const text = node.content;
    const leaves = [];
    let at = 0;
    const fresh = (end) => {
      if (end > at) leaves.push({ kind: "text", content: text.slice(at, end), raw: null });
    };
    for (const span of modelEntitiesLeft(node.entities, text)) {
      fresh(span.start);
      leaves.push({ kind: "text", content: text.slice(span.start, span.end), raw: span.raw });
      at = span.end;
    }
    fresh(text.length);
    return leaves;
  });
}

// Where a text leaf's recorded entities lie in `text`: those inside the
// longest stretch at each end unchanged since the record was last brought up
// to date. Every edit path brings it up to date with the range it changed
// (`modelRebaseEntities`), so the record is current and this finds every
// entity; the comparison is the fallback for a path that does not, and can
// only lose a spelling there, never write a wrong character.
function modelEntitiesLeft(entities, text) {
  if (!entities) return [];
  const was = entities.content;
  if (was === text) return entities.spans;
  let head = 0;
  while (head < text.length && head < was.length && text[head] === was[head]) head++;
  let tail = 0;
  while (tail < text.length - head && tail < was.length - head &&
    text[text.length - 1 - tail] === was[was.length - 1 - tail]) tail++;
  const spans = [];
  for (const span of entities.spans) {
    let start;
    if (span.end <= head) start = span.start;
    else if (span.start >= was.length - tail) start = span.start + text.length - was.length;
    else continue;
    spans.push({ start, end: start + span.end - span.start, raw: span.raw });
  }
  return spans;
}

// Brings a text leaf's entity record up to an edit that replaced `[from, to)`
// of `before`, its text until then, with `length` characters, so the next edit
// is compared with this one's result and not with the text as it was read. By
// the range and not by comparing the two texts, which cannot tell which of two
// touching entities for one character was deleted. An entity the range
// touches is gone; one after it moves with the text. The record is replaced
// rather than changed, since an undo state shares it.
function modelRebaseEntities(node, before, from, to, length) {
  if (!node.entities) return;
  const shift = length - (to - from);
  const spans = modelEntitiesLeft(node.entities, before)
    .filter((span) => span.end <= from || span.start >= to)
    .map((span) => (span.start >= to ? { start: span.start + shift, end: span.end + shift, raw: span.raw } : span));
  node.entities = spans.length ? { content: node.content, spans } : null;
}

// A closing `$` followed by a digit is not a closer — the parser's rule for
// telling `$5 and $10` from an equation — so a digit written straight after
// an inline equation, `$x$5`, would turn it back into prose on reopening, and
// no backslash escapes a digit. It is written as its numeric character
// reference, `$x$&#53;`, which the parser reads back as the digit; the rest
// of a number follows as typed (tasks/digit-after-equation.md).
//
// The reference ends in `;`, which is punctuation, so a mark that closes
// straight after it with a letter or digit straight after the mark,
// `*$x$&#50;*b`, could no longer close. That character is written as its
// reference too, `*$x$&#50;*&#98;`, which closes and reads back as typed —
// any character the parser counts as neither whitespace nor punctuation.
//
// References are not typed text, so they are cut out of the fresh ranges,
// where the whole-block pass would take their `&` for a typed one.
function modelDigitAfterMath(emit, md) {
  const out = emit.out;
  const swaps = new Map();
  const swap = (at) => {
    const ch = String.fromCodePoint(out.codePointAt(at));
    swaps.set(at, { length: ch.length, reference: "&#" + ch.codePointAt(0) + ";" });
  };
  for (const at of emit.maths) {
    if (!/[0-9]/.test(out[at] || "")) continue;
    swap(at);
    let after = at + 1;
    for (let mark; (mark = emit.marks.find((m) => m.close === after)); ) after += mark.markup.length;
    if (after > at + 1 && after < out.length) {
      // What the parser itself asks of a closer's right side: anything that
      // is neither whitespace nor punctuation to it stops the closer — a
      // letter, but also a combining mark, a soft hyphen or a joiner.
      const code = out.codePointAt(after);
      const { isWhiteSpace, isPunctChar, isMdAsciiPunct } = md.utils;
      if (!isWhiteSpace(code) && !isMdAsciiPunct(code) && !isPunctChar(String.fromCodePoint(code))) swap(after);
    }
  }
  if (!swaps.size) return;
  const order = [...swaps.keys()].sort((x, y) => x - y);
  const shift = (pos) => {
    let by = 0;
    for (const at of order) if (at < pos) by += swaps.get(at).reference.length - swaps.get(at).length;
    return pos + by;
  };
  let written = "";
  let from = 0;
  for (const at of order) {
    written += out.slice(from, at) + swaps.get(at).reference;
    from = at + swaps.get(at).length;
  }
  emit.out = written + out.slice(from);
  const fresh = [];
  for (const [start, end] of emit.fresh) {
    let piece = start;
    for (const at of order) {
      if (at < start || at >= end) continue;
      if (at > piece) fresh.push([shift(piece), shift(at)]);
      piece = at + swaps.get(at).length;
    }
    if (end > piece) fresh.push([shift(piece), shift(end)]);
  }
  emit.fresh = fresh;
}

// An `_` mark that a letter or digit reaches on both sides of one of its
// edges cannot open or close there, so it is written with `*`, which can —
// `modelMarkSpelling`'s rule, which `modelSetMark` applies when a mark is
// made, applied here to the whole written block because a letter typed
// outside the mark is only next to it once both are written.
//
// Then it hands back the pairs of marks of one kind whose delimiters now
// touch — the closer of one straight before the opener of the next, in the
// same character — since the runs would join into one that closes neither:
// `*a**b*` reads back as one italic `a**b`. `modelInlineSource` writes each
// pair as one mark, `*ab*`, which reads as the two did. That happens when a
// respelt `_` meets a `*` mark, and when the space between two marks is
// deleted.
function modelRespellMarks(emit) {
  const out = emit.out;
  const marks = emit.marks.map((mark) => {
    const width = mark.markup.length;
    const spelling = modelMarkSpelling(mark.markup, out[mark.open - 1] || "", out[mark.open + width] || "", out[mark.close - 1] || "", out[mark.close + width] || "");
    return Object.assign({ spelling, width }, mark);
  });
  let respelt = out;
  for (const { open, close, spelling, markup, width } of marks) {
    if (spelling === markup) continue;
    respelt = respelt.slice(0, open) + spelling + respelt.slice(open + width, close) + spelling + respelt.slice(close + width);
  }
  emit.out = respelt;
  const joints = [];
  for (const a of marks) {
    const b = marks.find((m) => m.open === a.close + a.width && m.kind === a.kind && m.spelling[0] === a.spelling[0]);
    if (b) joints.push([a.node, b.node]);
  }
  return joints;
}

// A copy of an inline tree with each pair in `joints` — two sibling marks of
// one kind, the first written straight before the second — made one mark,
// spelt as the first, holding both marks' contents and anything between them
// that writes nothing. Nodes off the joined paths are shared, not copied.
function modelJoinMarks(nodes, joints) {
  const next = new Map(joints);
  const join = (list) => {
    const out = [];
    for (let i = 0; i < list.length; i++) {
      let node = list[i];
      if (next.has(node)) {
        let j = i + 1;
        while (j < list.length && list[j] !== next.get(node) && list[j].kind === "text" && (list[j].raw ?? list[j].content) === "") j++;
        if (list[j] === next.get(node)) {
          const merged = Object.assign({}, node, { children: node.children.concat(list.slice(i + 1, j), list[j].children), origin: null });
          if (next.has(list[j])) next.set(merged, next.get(list[j]));
          list = list.slice(0, i).concat([merged], list.slice(j + 1));
          i--;
          continue;
        }
      }
      if (node.children) {
        const children = join(node.children);
        if (children !== node.children) node = Object.assign({}, node, { children });
      }
      out.push(node);
    }
    return out.length === list.length && out.every((node, k) => node === list[k]) ? list : out;
  };
  return join(nodes);
}

// Escaped plain text, with where it landed recorded: these are the only bytes
// `modelEscapeStrayDelimiters` may add a backslash to.
function modelEmitFresh(emit, md, content) {
  const start = emit.out.length;
  emit.out += modelEscapeText(md, content);
  emit.fresh.push([start, emit.out.length]);
}

// An edited autolink's text as it is written between `<` and `>`: literally,
// but for the characters that would end the autolink or stop it being one — a
// space, a control character, `<` and `>` — which are percent-encoded, since
// the parser decodes `%20`, `%3C` and the rest back to the same character.
//
// The parser hands the text back decoded (`%C3%A9` reads as `é`, a punycode
// host as Unicode), so writing the text alone would respell escapes nobody
// touched. What is unchanged at either end since the file was read keeps the
// bytes it was read from: the longest stretch of the old spelling at each end
// that decodes to the unchanged text, with only the edited middle written
// afresh. The whole is read back with the parser's own decoding, and if it
// does not give the text, as when a cut lands inside an escape, the text is
// written afresh whole.
function modelAutolinkText(node, md) {
  const encode = (text) => text.replace(/[\x00-\x20<>\x7f]/g,
    (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase().padStart(2, "0"));
  const text = node.content;
  const was = node.spelling;
  if (!was || !md || typeof md.normalizeLinkText !== "function") return encode(text);
  const raw = was.raw;
  const n = raw.length;
  const email = !/^[a-zA-Z][a-zA-Z0-9+.-]{1,31}:/.test(raw);
  const decode = (bytes) => email ? md.normalizeLinkText("mailto:" + bytes).replace(/^mailto:/, "") : md.normalizeLinkText(bytes);
  // Written back only if the parser reads it as an autolink holding the text.
  const readsBack = (out) => {
    const tokens = md.parseInline("<" + out + ">", {})[0].children;
    return tokens.length === 3 && tokens[0].type === "link_open" && tokens[1].content === text;
  };
  let head = 0;
  while (head < text.length && head < was.content.length && text[head] === was.content[head]) head++;
  let tail = 0;
  while (tail < text.length - head && tail < was.content.length - head &&
    text[text.length - 1 - tail] === was.content[was.content.length - 1 - tail]) tail++;
  // Both cuts are found by decoding raw prefixes, never a suffix alone, which
  // decodes out of context (`mailto:@c.de` reads as `c.de`). A cut is where
  // a raw prefix decodes to a prefix of the old text: the last one inside the
  // unchanged head, and the first after it whose rest lies inside the
  // unchanged tail. Each is searched for by halving, a few dozen decodes
  // rather than one per byte, which on a long `data:` address costs seconds.
  //
  // Halving needs a longer prefix to decode to longer text, so a cut is only
  // tried where that holds: where a character of the address starts — never
  // inside a `%XX`, nor before an escape of a UTF-8 continuation byte
  // (`%80`–`%BF`) that follows another escape, half a character decoding to
  // replacement characters — and inside the host, where the parser decodes
  // punycode a label at a time, only at a label's edge.
  const escape = new Array(n).fill(false); // true inside a `%XX`, past its `%`
  const continues = new Array(n + 1).fill(false); // a continuation escape after another escape
  for (let i = 0, prior = false; i < n; i++) {
    if (raw[i] === "%" && /^[0-9a-f]{2}$/i.test(raw.slice(i + 1, i + 3))) {
      if (prior && /^[89ab]/i.test(raw[i + 1])) continues[i] = true;
      escape[i + 1] = escape[i + 2] = true;
      i += 2;
      prior = true;
    } else prior = false;
  }
  let hostStart = -1, hostEnd = -1;
  const authority = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.exec(raw);
  if (authority) {
    hostStart = authority[0].length;
    const end = raw.slice(hostStart).search(/[/?#]/);
    hostEnd = end < 0 ? n : hostStart + end;
    const at = raw.lastIndexOf("@", hostEnd - 1);
    if (at >= hostStart) hostStart = at + 1;
  } else if (raw.includes("@")) {
    hostStart = raw.lastIndexOf("@") + 1;
    const end = raw.slice(hostStart).search(/[?#]/);
    hostEnd = end < 0 ? n : hostStart + end;
  }
  const cuts = [];
  for (let i = 0; i <= n; i++) {
    if (escape[i] || continues[i]) continue;
    if (i > hostStart && i < hostEnd && raw[i - 1] !== "." && raw[i] !== ".") continue;
    cuts.push(i);
  }
  const decoded = new Map();
  const at = (k) => {
    const i = cuts[k];
    if (!decoded.has(i)) decoded.set(i, decode(raw.slice(0, i)));
    return decoded.get(i);
  };
  const fits = (k) => was.content.startsWith(at(k));
  const first = (test) => { // the first cut passing `test`, taking it as monotone
    let lo = 0, hi = cuts.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (!test(mid)) lo = mid + 1; else hi = mid; }
    return lo;
  };
  const WIDTH = 16;
  const last = cuts.length - 1;
  let rawHead = 0, headLength = 0, headCut = 0;
  const past = first((k) => at(k).length > head);
  for (let k = Math.min(last, past + WIDTH); k >= Math.max(0, past - 1 - WIDTH); k--) {
    if (at(k).length <= head && fits(k)) { rawHead = cuts[k]; headLength = at(k).length; headCut = k; break; }
  }
  let rawTail = n, tailLength = 0;
  const reach = first((k) => was.content.length - at(k).length <= tail);
  for (let k = Math.max(headCut, reach - WIDTH); k <= Math.min(last, reach + WIDTH); k++) {
    const length = at(k).length;
    if (length >= headLength && was.content.length - length <= tail && fits(k)) {
      rawTail = cuts[k]; tailLength = was.content.length - length; break;
    }
  }
  const out = raw.slice(0, rawHead) + encode(text.slice(headLength, text.length - tailLength)) + raw.slice(rawTail);
  return readsBack(out) ? out : encode(text);
}

function modelInlineSourceInto(emit, nodes, md, defines) {
  for (const node of modelKeepEntities(nodes || [])) {
    switch (node.kind) {
      case "text":
        if (node.raw != null) emit.out += node.raw;
        else modelEmitFresh(emit, md, node.content);
        break;
      case "code-span":
        // An edited span has lost its `raw`, and its old run may no longer
        // fence what it holds: typing a backtick into `` `a` `` would write
        // `` `a`b` ``. So the run and the padding are computed afresh.
        if (node.raw == null) {
          const fence = modelCodeSpanFence(node.content);
          emit.out += fence.markup + fence.raw + fence.markup;
        } else emit.out += node.markup + node.raw + node.markup;
        break;
      case "softbreak": {
        // Two spaces before a line end are a hard break, which this is not, and
        // spaces there are not seen, so no more than one is written.
        const end = node.raw ?? "\n";
        const spaces = / *$/.exec(emit.out)[0].length;
        const keep = /^ /.test(end) ? 0 : 1;
        if (spaces > keep) {
          emit.out = emit.out.slice(0, emit.out.length - spaces + keep);
          emit.fresh = emit.fresh.map(([from, to]) => [from, Math.min(to, emit.out.length)]).filter(([from, to]) => to > from);
        }
        emit.out += end;
        break;
      }
      case "hardbreak":
        // Alone on its line, two spaces are no break: the parser skips them.
        emit.out += /\n$/.test(emit.out) && /^ /.test(node.raw ?? " ") ? "\\\n" : node.raw ?? "  \n";
        break;
      case "math":
        emit.out += node.markup + node.content + node.markup;
        if (node.markup === "$") emit.maths.push(emit.out.length);
        break;
      case "image":
        emit.out += "![";
        if (node.raw != null) emit.out += node.raw;
        else modelEmitFresh(emit, md, node.content);
        emit.out += "]" + (node.tail ?? modelRebuildTail(node.token, "src", defines));
        break;
      case "link":
        if (node.markup === "autolink") {
          // Inside an autolink a backslash is literal and escapes nothing, so
          // its text is written as it reads, never through `modelEscapeText`
          // and never the whole-block pass's: an escape there is a different
          // address. An untouched leaf keeps its bytes, percent-escapes and
          // all; an edited one gets `modelAutolinkText`.
          emit.out += "<";
          for (const child of node.children || []) {
            if (child.kind === "text") emit.out += child.raw ?? modelAutolinkText(child, md);
            else {
              const fresh = emit.fresh.length;
              modelInlineSourceInto(emit, [child], md, defines);
              emit.fresh.length = fresh;
            }
          }
          emit.out += ">";
        } else {
          const parts = modelClearEdges(node);
          if (parts.length > 1) {
            modelInlineSourceInto(emit, parts, md, defines);
            break;
          }
          emit.out += "[";
          modelInlineSourceInto(emit, node.children, md, defines);
          emit.out += "]" + (node.tail ?? modelRebuildTail(node.token, "href", defines));
        }
        break;
      default:
        if (node.children && MODEL_MARK_KINDS.has(node.kind)) {
          // A delimiter beside whitespace cannot open or close, so the
          // whitespace at the mark's inner edges is written outside it
          // (tasks/typed-flanking-marks.md); the tree keeps it inside, where
          // the caret is. An `_` mark is respelt, if a word reaches it, in
          // `modelRespellMarks`, once its outside neighbours are written.
          const front = modelPeelMarkEdge(node.children, -1);
          const back = modelPeelMarkEdge(front.core, 1);
          modelInlineSourceInto(emit, front.peeled, md, defines);
          if (back.core.length) {
            const open = emit.out.length;
            emit.out += node.markup;
            modelInlineSourceInto(emit, back.core, md, defines);
            emit.marks.push({ open, close: emit.out.length, markup: node.markup, kind: node.kind, node: node.origin || node });
            emit.out += node.markup;
          }
          modelInlineSourceInto(emit, back.peeled, md, defines);
        } else if (node.children) {
          emit.out += node.markup;
          modelInlineSourceInto(emit, node.children, md, defines);
          emit.out += node.markup;
        } else if (node.raw != null) emit.out += node.raw;
        else modelEmitFresh(emit, md, node.content);
    }
  }
}

/**
 * The second half of `modelEscapeText`, for what it cannot settle inside a
 * single leaf. Markdown pairs and cancels delimiters across a whole
 * paragraph, so a character typed beside a neighbour can change what the
 * neighbour means: `$` inside `**b$**` and another after it make an equation
 * that swallows the `**`; backticks in the same places make a code span; `**`
 * typed at the start of a bold word makes `****bold`; a backslash typed at
 * the end of `*em*` escapes its closer. Each leaf alone reads right.
 *
 * So every unescaped character in fresh text that can be syntax — the
 * emphasis and strikethrough runs, backticks, `$`, a backslash, brackets, `!`,
 * `<` and `&` — is judged against the whole emitted block, by asking the real
 * parser. The target is the block parsed with every candidate escaped, which
 * is what the tree holds: typed text is literal. A block that already parses
 * to the target is written as it stands, for two parses. One that does not
 * starts from every candidate escaped, which is right by construction, and
 * takes back each escape the block does not need: a group of candidates at a
 * time, right to left, kept unescaped when the block still parses to the
 * target and halved when it does not, then each escape left once more with
 * its escaped neighbour, for a pair such as `[x]` that only reads right bare
 * together. Prose that needs a few backslashes
 * among hundreds of harmless candidates costs a few dozen parses, not one per
 * candidate per fix; and it is the leftmost of a pair that keeps its
 * backslash, since the right is tried first.
 *
 * The parse knows the document's reference definitions, through
 * `defines.labels`, so a typed bracket that would make or break a
 * `[text][label]` link is judged too. With no document it parses without
 * them.
 *
 * A candidate is a unit: one character, or a whole run of `*`, `_`, `~` or
 * backticks typed side by side, since each is read as one delimiter run and
 * escaping part of a run frees the rest to pair. A backslash is escaped by
 * doubling it, the same insertion; one already escaping the typed punctuation
 * after it is an escape the leaf's own pass wrote, and is skipped with it.
 *
 * Only fresh bytes are candidates, which is what keeps an untouched leaf's
 * `raw` — and D1 — intact. A leaf that was edited is fresh as a whole, so an
 * older character in it is a candidate too, and may be the one escaped.
 *
 * Not reached: a digit typed straight after an equation, `$x$5`, which no
 * backslash can fix and `modelDigitAfterMath` writes as a character
 * reference; and text inside an autolink, where a backslash is literal and which is
 * never fresh here, since `modelAutolinkText` writes it
 * (tasks/autolink-literal-text.md).
 *
 * Costs nothing when nothing typed can be syntax, and two parses when what
 * was typed already reads right.
 */
const MODEL_STRAY_DELIMITERS = "*_~`$\\[]!<&";
const MODEL_DELIMITER_RUNS = "*_~`";

function modelEscapeStrayDelimiters(md, source, fresh, defines) {
  const isEscaped = (at) => {
    let slashes = 0;
    while (at - slashes - 1 >= 0 && source[at - slashes - 1] === "\\") slashes++;
    return slashes % 2 === 1;
  };
  let candidates = [];
  for (const [start, end] of fresh) {
    for (let i = start; i < end; i++) {
      const ch = source[i];
      if (!MODEL_STRAY_DELIMITERS.includes(ch) || isEscaped(i)) continue;
      if (ch === "\\" && i + 1 < end && /[!-/:-@[-`{-~]/.test(source[i + 1])) {
        i++; // an escape the leaf's own pass wrote: the pair is settled
        continue;
      }
      const unit = [i];
      if (MODEL_DELIMITER_RUNS.includes(ch)) while (i + 1 < end && source[i + 1] === ch) unit.push(++i);
      candidates.push(unit);
    }
  }
  if (!candidates.length) return source;

  const labels = defines && defines.labels ? defines.labels() : null;
  const references = {};
  for (const label of labels || []) references[label] = { href: "", title: "" };

  // A description of what the block means: every token but text, with its
  // markup, its content where that is code or maths, and its destination;
  // text between them joined, so an escaped literal reads as the bare one.
  const describe = (tokens, into) => {
    for (const token of tokens || []) {
      if (token.type === "text" || token.type === "text_special") {
        if (typeof into.at(-1) === "string") into[into.length - 1] += token.content;
        else into.push(token.content);
        continue;
      }
      const entry = [token.type, token.markup];
      if (token.type === "code_inline" || token.type === "math" || token.type === "html_inline") entry.push(token.content);
      if (token.attrs) entry.push(token.attrs.map((a) => a.join("=")).join(" "));
      into.push(entry);
      if (token.children) describe(token.children, into);
    }
    return into;
  };
  const meaning = (text) => JSON.stringify(describe(md.parseInline(text, { references })[0]?.children, []));

  // The source with the escaped units' backslashes put in, in one walk.
  const escaped = candidates.map(() => true);
  const write = () => {
    const at = new Set();
    candidates.forEach((unit, n) => { if (escaped[n]) unit.forEach((pos) => at.add(pos)); });
    let out = "";
    for (let i = 0; i < source.length; i++) out += (at.has(i) ? "\\" : "") + source[i];
    return out;
  };

  const target = meaning(write());
  if (meaning(source) === target) return source;
  const relax = (from, to) => {
    for (let n = from; n < to; n++) escaped[n] = false;
    if (meaning(write()) === target) return;
    for (let n = from; n < to; n++) escaped[n] = true;
    if (to - from === 1) return;
    const mid = (from + to) >> 1;
    relax(mid, to);
    relax(from, mid);
  };
  relax(0, candidates.length);
  // Halving can split a pair that only reads right bare together — `[x]`
  // typed inside a link's text, where either bracket alone breaks the link —
  // so each escape left is tried once more with the next one left after it.
  const left = escaped.flatMap((on, n) => (on ? [n] : []));
  for (let k = left.length - 1; k > 0; k--) {
    const [a, b] = [left[k - 1], left[k]];
    if (!escaped[a] || !escaped[b]) continue;
    escaped[a] = escaped[b] = false;
    if (meaning(write()) !== target) escaped[a] = escaped[b] = true;
  }
  return write();
}

// The one character an atom occupies in the offset space below: U+FFFC OBJECT
// REPLACEMENT CHARACTER, which is what it is for. An image and a rendered
// equation are the two, and they are atoms for the same reason — what the
// reader sees is not the characters the model holds, so counting those
// characters would put the model's offsets and the DOM's out of step by the
// length of some TeX.
const MODEL_ATOM = "\uFFFC";

// What counts as one character rather than as its own content. Named rather
// than spelled out at each test because slice 2's DOM walk has to agree with
// this exactly — the two directions disagreeing by the length of some TeX is
// the failure that list exists to prevent — and the render verify below needs
// the same answer.
const MODEL_ATOM_KINDS = new Set(["image", "math"]);

/**
 * The text a block's inline tree renders to, and the space its offsets count.
 * Slice 2's step 2, along with the two functions below it.
 *
 * *Selection* in docs/REWRITE.md names a model position as
 * `(blockIndex, offset)`, offset counted in characters of the block's rendered
 * text. This is that text. **Characters means UTF-16 code units**, because a
 * DOM `Range` counts those and mapping to one is the whole purpose — an astral
 * character is two, here and there alike, and the two directions agree.
 *
 * Four rules, each a decision rather than a discovery:
 *
 * - **A code span's content counts and its backticks do not.** The delimiters
 *   are markup; the content is text the caret moves through.
 * - **A mark's delimiters are zero-width.** `**a**` is one character. The marks
 *   are carried by the tree, not by the text.
 * - **A break is one character, and that character is a newline** — both
 *   spellings of a hard break and every soft one. Which spelling it was is on
 *   the node for step 3 to put back; here it is one position the caret can be
 *   on either side of.
 * - **An atom is one character.** An image and an equation each occupy exactly
 *   one, so a caret can sit before or against it and a delete over it is one
 *   character wide. Zero would make those two positions the same offset, and
 *   counting the alt text or the TeX would count characters nobody can see.
 *
 * An unknown leaf counts its own content, which is the safe direction: the text
 * is then at least as long as what it renders, rather than a caret position
 * short of it.
 */
function modelInlineText(nodes) {
  let out = "";
  for (const node of nodes || []) {
    if (node.children) {
      out += modelInlineText(node.children);
      continue;
    }
    if (MODEL_ATOM_KINDS.has(node.kind)) out += MODEL_ATOM;
    else if (node.kind === "softbreak" || node.kind === "hardbreak") out += "\n";
    else out += node.content;
  }
  return out;
}

/**
 * A node and a position inside it, as an offset into the block's text.
 *
 * The inverse of `modelInlineAt`. `within` counts characters into the node's
 * own text — into its whole subtree when it is a mark, so `within: 0` on a
 * `strong` is the position just before the first character it marks — and is
 * clamped to that node's length. Returns null when the node is not in this
 * tree, the way `undoTextOffset` does when a node is not under its root, so a
 * caller with a stale node hears about it rather than being handed a 0.
 */
function modelInlineOffset(nodes, node, within = 0) {
  let total = 0;
  let found = null;

  (function walk(list) {
    for (const current of list || []) {
      if (found !== null) return;
      const length = modelInlineText([current]).length;
      if (current === node) {
        found = total + Math.max(0, Math.min(within, length));
        return;
      }
      if (current.children) walk(current.children);
      if (found !== null) return;
      if (!current.children) total += length;
    }
  })(nodes);

  return found;
}

/**
 * The node an offset falls in, how far into it, and the marks around it.
 *
 * The inverse of `modelInlineOffset`. Returns `{ node, offset, path }`, where
 * `path` is the chain of marks and links the position sits inside, outermost
 * first — which is how the tree answers *what marks does this position carry*,
 * the question stage 2's typing-inheritance rule is asked on every keystroke.
 *
 * **A boundary belongs to the node that ends there**, not to the one that
 * starts: in `**a**b`, offset 1 is the end of the text inside the mark rather
 * than the start of the text after it. That is `undoLocateOffset`'s own
 * `remaining <= length`, kept deliberately — the two have to agree for stage
 * 2 to port the caret behaviour rather than re-decide it — and it is the same
 * left bias as "a new run inherits the marks to its left".
 *
 * Out of range clamps: past the end lands at the end of the last leaf, which is
 * what a restore after the text got shorter needs, and a negative offset lands
 * at the start. An empty tree, or none at all, is `{ node: null, offset: 0 }`
 * with an empty path — an empty block is a real place for a caret to be.
 */
function modelInlineAt(nodes, offset) {
  let remaining = Math.max(0, offset);
  let result = null;
  let last = { node: null, offset: 0, path: [] };

  (function walk(list, path) {
    for (const current of list || []) {
      if (result) return;
      if (current.children) {
        walk(current.children, path.concat(current));
        continue;
      }
      const length = modelInlineText([current]).length;
      last = { node: current, offset: length, path };
      if (remaining <= length) {
        result = { node: current, offset: remaining, path };
        return;
      }
      remaining -= length;
    }
  })(nodes, []);

  return result || last;
}

// What a list item writes before its content: the indent it sits at, its marker,
// and the pad after it — `"- "`, `"*   "`, `"  - "`, `"1.  "` — exactly as the
// author wrote it.
// One level of a blockquote's chain: any indent, the `>`, and the one optional
// space or tab after it that CommonMark does not count as content. A chain is
// this applied once per level of nesting, and only to lines the parser placed
// inside the quote, where markdown-it continues it at any indent
// (tasks/quote-under-nested-item.md).
const MODEL_QUOTE_MARKER = /^[ \t]*>[ \t]?/;

/**
 * The blockquote chain each line of a block carries, recorded at parse.
 *
 * Slice 3's step 1, and the same rule as `modelItemPrefix` below it: the
 * parser strips the chain off `inline.content`, the bytes still have it, so
 * the model records what was written rather than reconstructing it at emit
 * time. 1b's step 5 left the choice open between recording and
 * strip-and-re-apply for want of anything to measure — this repo held no
 * blockquote at all — and `tests/fixtures/torture.md` settled it for recording,
 * twice over: `inline.content` has the chain stripped exactly as it has a list
 * marker stripped, so the two are one problem; and an item behind a `> ` gets
 * no marker at all until something claims the chain first, which is a thing
 * parse can do and emit cannot.
 *
 * **The unit is a line, not a block**, which is the part the measurement
 * decided rather than the plan. A quoted paragraph in the fixture carries
 * `["> ", ""]` — its second line is a lazy continuation with no `>` on it at
 * all — and another starts at `"  > "`, two columns in. One prefix for the
 * whole block would rewrite both into something the same width and different
 * bytes, which is exactly the mistake 1b's step 5 made for a day with a tab.
 *
 * `depth` is the number of quote containers a block sits inside, so a block
 * records the chain of the quotes it is *in* and never its own: a quote block
 * is a container and re-emits from its children, which each carry the chain
 * including that quote's level. A line that runs out of chain before `depth`
 * levels is a lazy continuation and keeps what it had.
 *
 * Only the literal bytes matter here — whatever this claims as prefix, the rest
 * of the line is the remainder, and prefix plus remainder is the line — so the
 * split is answerable to one thing: that the remainder is what markdown-it
 * called content. The suite checks exactly that, against `inline.content`.
 */
function modelQuotePrefix(line, depth) {
  let prefix = "";
  let rest = line;
  for (let level = 0; level < depth; level += 1) {
    // Any indent in front of the `>` (tasks/quote-under-nested-item.md): this
    // is asked only of lines markdown-it placed inside `depth` quotes, and it
    // continues an open quote on any line whose first non-blank is a `>`,
    // however far in — behind a nested item's indent above all.
    const match = MODEL_QUOTE_MARKER.exec(rest);
    if (!match) break;
    prefix += match[0];
    rest = rest.slice(match[0].length);
  }
  return prefix;
}

// An ATX heading's opening run: up to three spaces of indent, one to six
// hashes, and the whitespace that separates them from the content.
const MODEL_ATX_OPEN = /^[ \t]{0,3}#{1,6}[ \t]*/;

/**
 * Which of markdown's three heading spellings wrote this heading, recorded at
 * parse. Slice 3's step 2.
 *
 * A heading's `level` has been on the block since slice 1 and says nothing
 * about how it was written: `# Title`, `# Title #` and `Title` over `=====`
 * are all level 1, and `======` and `===` are the same heading in different
 * bytes. So this is recorded rather than derived, for the reason everything in
 * this model is — the file said it, and reconstructing it at emit time would
 * be a second place free to disagree.
 *
 * It is the one affix in the model that is a **suffix**. Every other thing
 * markdown-it strips is in front of the content — a list marker, a quote's
 * chain, an indent — and a closing hash run and a setext underline are both
 * behind it, which is why the ten blocks in the oracle whose source is *not* a
 * per-line prefix plus their inline source are all headings.
 *
 * `markup` is the parser's own statement of which spelling it read — a hash run
 * for ATX, `-` or `=` for setext — so the branch is taken on what markdown-it
 * recorded rather than on a guess about line counts.
 *
 * Returns `{ open, close, underline }`: what precedes the content, what follows
 * it, and the setext underline as written, `null` for ATX. **Verified against
 * `inline.content` rather than trusted**, and `null` when it does not line up,
 * the same safe direction `modelItemPrefix` takes — step 3 then has nothing to
 * emit from rather than the model inventing a spelling the file never had. The
 * case that reaches it is an indented multi-line setext body, which no file
 * here has; a single-line one is handled, and an indented ATX is what `open`
 * already carries.
 */
function modelHeadingShape(lines, content, markup) {
  if (markup === "=" || markup === "-") {
    const body = lines.slice(0, -1).join("\n");
    const open = /^[ \t]*/.exec(body)[0];
    if (body.slice(open.length) !== content) return null;
    return { open, close: "", underline: lines[lines.length - 1] };
  }
  if (lines.length !== 1) return null;
  const match = MODEL_ATX_OPEN.exec(lines[0]);
  if (!match) return null;
  const rest = lines[0].slice(match[0].length);
  if (!rest.startsWith(content)) return null;
  // Whatever is left after the content is the closing run and the whitespace
  // around it, taken whole: `### x ###` and `### x #` differ only in bytes the
  // renderer throws away, which is exactly the kind of difference this records.
  return { open: match[0], close: rest.slice(content.length), underline: null };
}

const MODEL_ITEM_MARKER = /^([ \t]*)([-*+]|\d{1,9}[.)])([ \t]+|$)/;

/**
 * An item's marker and the indent its continuation lines carry, read off the
 * item's first line at parse time.
 *
 * **Byte-exactness needs neither**: an item's `source` is its lines whole and
 * already includes its own marker, so an untouched item comes back without this
 * (slice 1b's steps 1 to 4). It is here for slice 3's emitter, which has to put
 * both back when the item is edited, and reading them off the source at emit
 * time would be a second place that can disagree with this one — about the pad
 * above all, which is a document's own convention (`sniffMarkdownStyle` reads it
 * for exactly that reason) and not something to regenerate.
 *
 * `contentIndent` is **read off the item's own continuation line** when it has
 * one, and only derived from the marker when it does not. Deriving alone was
 * the rule until 2026-09-13, and it was wrong in exactly one place: the marker
 * with every character but a tab replaced by a space turns `"-\t"` into
 * `" \t"`, while a file that indents with tabs continues under a bare `"\t"`.
 * Both land on column 4, so nothing looks wrong on screen — and they are
 * different bytes, which is the only currency this model deals in. An edited
 * item would have been written back under an indent its author never used.
 *
 * The fix is not a cleverer derivation, it is not deriving: an item that has a
 * continuation line has already stated its indent, and reading a fact beats
 * reconstructing it. That is the same rule the rest of the model runs on —
 * a thing goes back into the file the way it came out of it.
 *
 * **Only a column-equivalent line is believed.** If the continuation sits on a
 * different column from the marker's own content column it is not a plainer
 * spelling of the same indent, it is a different indent — a lazy continuation
 * carrying none at all, or a line the author pushed further in — and the
 * derived value stays, because that is the column the item's content actually
 * starts at. So this can only ever swap one indent for another of the same
 * width, which is the whole of the bug it fixes.
 *
 * Tab stops are four columns, per CommonMark.
 */
function modelIndentColumn(indent) {
  let column = 0;
  for (const character of indent) column = character === "\t" ? column + 4 - (column % 4) : column + 1;
  return column;
}

// The column an item's content starts at, counted in the frame of its
// innermost quote — from the quote's own content, or the line start outside
// any. An item's `contentIndent` is that column, except for an item opened on
// the line of a container above it (`- - b`, `1. - b`, `- > - b`): parse
// records such an item with the marker and indent of the line's first item,
// so its column is read instead off the line itself — the opener its first
// leaf recorded (`leadingAffix`), walked one container at a time from the
// highest the line opens, a quote starting a frame of its own.
function modelItemColumn(item) {
  if (!item || item.kind !== "item") return 0;
  const own = modelIndentColumn(item.contentIndent ?? "");
  const list = item.parent;
  const above = list && list.children[0] === item ? list.parent : null;
  if (!above || above.children[0] !== list || (above.kind !== "item" && above.kind !== "quote")) return own;
  let leaf = item;
  while (leaf.children && leaf.children.length) leaf = leaf.children[0];
  if (leaf.kind === "gap" || typeof leaf.leadingAffix !== "string") return own;
  const path = [];
  for (let node = leaf; node.parent && node.parent.children[0] === node; node = node.parent) path.unshift(node.parent);
  const affix = leaf.leadingAffix;
  let at = 0;
  let frame = 0;
  for (const node of path) {
    const rest = affix.slice(at);
    if (node.kind === "quote") {
      // A quote's `>` is in the affix when the quote sits in an item on the
      // line, and in the line's recorded chain otherwise; either way what
      // follows counts from its content.
      const quote = /^[ \t]*>[ \t]?/.exec(rest);
      if (quote) at += quote[0].length;
      frame = at;
    } else if (node.kind === "item") {
      const marker = /^([ \t]*(?:[-+*]|\d{1,9}[.)]))([ \t]*)/.exec(rest);
      if (!marker) return own;
      // Five columns of pad or more read as code: the content starts one
      // column past the marker.
      const pad = modelIndentColumn(affix.slice(0, at + marker[0].length)) - modelIndentColumn(affix.slice(0, at + marker[1].length));
      at += pad >= 5 ? marker[1].length + 1 : marker[0].length;
      if (node === item) return modelIndentColumn(affix.slice(0, at)) - modelIndentColumn(affix.slice(0, frame));
    }
  }
  return own;
}

// A gap holding only blank `>` lines: inside a quote the blank line between
// two blocks is a block of its own, and no content.
function modelQuoteBlankGap(node) {
  return node.kind === "gap" && node.source !== null &&
    node.source.split("\n").every((line) => MODEL_QUOTE_BLANK.test(line));
}

function modelItemPrefix(firstLine, continuationLine) {
  const match = MODEL_ITEM_MARKER.exec(firstLine);
  if (!match) return null;
  const marker = match[1] + match[2] + match[3];
  const derived = marker.replace(/[^\t]/g, " ");
  const written = continuationLine === undefined ? null : /^[ \t]*/.exec(continuationLine)[0];
  const believable = written !== null && modelIndentColumn(written) === modelIndentColumn(derived);
  return { marker, contentIndent: believable ? written : derived };
}

/**
 * A heading directly inside a list item, read the way the item's other
 * children are: with the item's own prefix taken off every line first. TODO
 * 1.17.
 *
 * `modelHeadingShape` reads a heading off its lines from their column 0, which
 * inside an item is the wrong place to start: the first line of a heading that
 * opens its item begins with the item's marker (`- # h`), so it read as no
 * heading at all and recorded `null`, and until 2026-11-28 one keystroke in
 * such a heading left a document the emitter refused to write. A heading
 * further down an item did record a shape, with the item's indent inside its
 * `open` — bytes that nothing moved when the item did, so a list switched to
 * numbers wrote the heading outside it.
 *
 * So the item's prefix comes off, the marker on a line that opens the item and
 * the continuation indent on every other, and the shape is read from what is
 * left. That is what markdown-it did to reach the heading's content, and it
 * makes a heading **positional, as a paragraph is**: `modelEmitLeaf` puts the
 * item's marker or indent back from wherever the heading now sits.
 *
 * A heading whose lines do not carry the prefix keeps the shape it had and is
 * marked `absolute`, which tells the emitter its `open` holds the indent and
 * the item adds nothing — the rule every heading in an item had before this.
 */
function modelItemHeadingShape(item, heading, first) {
  if (heading.kind !== "heading" || !heading.inline || heading.source === null) return;
  const keep = () => {
    if (heading.headingShape) heading.headingShape.absolute = true;
  };
  if (item.marker === null || item.contentIndent === null) return keep();
  const chain = heading.quotePrefixes;
  const lines = heading.source.split("\n").map((line, i) => line.slice((chain && chain[i] ? chain[i] : "").length));
  const stripped = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (i === 0 && first) {
      if (!line.startsWith(item.marker)) return keep();
      stripped.push(line.slice(item.marker.length));
      continue;
    }
    if (line.startsWith(item.contentIndent)) {
      stripped.push(line.slice(item.contentIndent.length));
      continue;
    }
    // The same column in other bytes — a tab under an item that continues
    // with spaces — is not the item's prefix, and reading it as one would
    // write the heading back in the item's bytes and not its own.
    return keep();
  }
  const shape = modelHeadingShape(stripped, heading.inline.content, heading.tokens[0].markup);
  if (!shape) return keep();
  heading.headingShape = shape;
}

/**
 * **A quote that opens its item records its first line's chain as the item's
 * continuation lines carry it** (TODO 1.18). In `- > one` the line the item
 * opens on holds the item's marker before the quote's `>`, so
 * `modelQuotePrefix`, reading from the line's start, finds no chain, and the
 * marker and the `>` both went into `leadingAffix`. The line was written back
 * right, but every edit that makes a block beside it copies its chain and its
 * affix — so a split or a paste wrote the new block with no `>`, or as a new
 * item.
 *
 * So every block on the first-child path through the quotes (and only a leaf
 * at its end: an item opening inside the quote on the same line, `- > - x`, is
 * left as it was, and so is that inner item) records the chain `  > ` the item's other lines carry: the
 * item's own chain, its content indent, then the quote markers as written after
 * its marker. `leadingAffix` keeps what is left, and a heading's shape is read
 * with the whole opening prefix taken off, which is what `- > # h` lacked.
 * `modelOpeningChain` writes the marker back on whichever block opens the item,
 * as an item's own marker is written by its first block.
 *
 * Validated before anything is changed: a line that does not hold the item's
 * chain, its marker and then the quote markers is a shape this does not read,
 * and the blocks keep what they recorded.
 */
function modelItemQuoteOpening(item, quoteDepth) {
  if (item.marker === null || item.contentIndent === null || item.leading !== "" || !item.children) return;
  const base = item.quotePrefixes && item.quotePrefixes.length ? item.quotePrefixes[0] : "";
  // An item whose own first line's chain was not read — one opening inside a
  // quote that opens an item, `- > - x` — has a marker read off the wrong
  // column, and nothing here can be trusted.
  if (modelQuotePrefix(base, quoteDepth) !== base || (base.match(/>/g) || []).length !== quoteDepth) return;
  const path = [];
  let node = item.children[0];
  let depth = 0;
  while (node) {
    if (depth > 0) path.push({ node, depth });
    if (node.kind !== "quote") break;
    if (node.leading !== "" || !node.children || !node.children.length) return;
    depth += 1;
    node = node.children[0];
  }
  if (!path.length || path[path.length - 1].node.children) return;

  const plans = [];
  for (const { node: block, depth: levels } of path) {
    const chain = block.quotePrefixes;
    if (!chain || !chain.length || chain[0] !== base || block.source === null) return;
    const line = block.source.split("\n")[0];
    if (!line.startsWith(base + item.marker)) return;
    let rest = line.slice(base.length + item.marker.length);
    let quotes = "";
    for (let level = 0; level < levels; level += 1) {
      const match = MODEL_QUOTE_MARKER.exec(rest);
      if (!match) return;
      quotes += match[0];
      rest = rest.slice(match[0].length);
    }
    const opening = item.marker + quotes;
    if (block.leadingAffix !== null && block.leadingAffix !== undefined && !block.leadingAffix.startsWith(opening)) return;
    plans.push({ block, chain0: base + item.contentIndent + quotes, opening });
  }

  for (const { block, chain0, opening } of plans) {
    block.quotePrefixes[0] = chain0;
    if (block.leadingAffix !== null && block.leadingAffix !== undefined) {
      block.leadingAffix = block.leadingAffix.slice(opening.length);
    }
    if (block.kind === "heading" && block.inline) {
      const lines = block.source.split("\n");
      const stripped = lines.map((text, i) => (i === 0
        ? text.slice(base.length + opening.length)
        : text.slice((block.quotePrefixes[i] ?? "").length)));
      const shape = modelHeadingShape(stripped, block.inline.content, block.tokens[0].markup);
      if (shape) block.headingShape = shape;
    }
  }
}

/**
 * The chain a block's first line is written with: its recorded one, except on
 * the line its item opens on, through one quote or more, where the item's
 * marker stands in place of the content indent (TODO 1.18). The quote's twin
 * of `modelItemAffix`'s `first`: whichever block opens the item writes the
 * marker, so a block that becomes first by a deletion writes it too.
 */
function modelOpeningChain(block, chain0) {
  let node = block;
  let quoted = false;
  for (let parent = block.parent; parent; node = parent, parent = parent.parent) {
    if (parent.leading !== "" || !parent.children || parent.children[0] !== node) return chain0;
    if (parent.kind === "quote") {
      quoted = true;
      continue;
    }
    if (parent.kind !== "item" || !quoted || parent.marker === null || parent.contentIndent === null) return chain0;
    const base = parent.quotePrefixes && parent.quotePrefixes.length ? parent.quotePrefixes[0] : "";
    const continued = base + parent.contentIndent;
    return chain0.startsWith(continued) ? base + parent.marker + chain0.slice(continued.length) : chain0;
  }
  return chain0;
}

/**
 * Tile one line range with the spans at one level: the blocks in it, each
 * carrying its exact bytes and the exact bytes that followed it, plus the text
 * before the first of them.
 *
 * The invariant, and the only reason any of this reproduces a file: **`leading`
 * plus every block's `source` and `separator`, in order, is the range's own
 * bytes.** At level 0 over the whole file that is `prefix` plus the document;
 * one level down, over a container's span, it is that container's `source` —
 * which is what lets an edited child be re-emitted while its siblings are
 * handed back untouched (slice 1b's step 3).
 *
 * It is one function for both because a `map` is an absolute line range at
 * every depth: `startOf` and `endOf` read a child's bytes out of the same
 * string the file arrived in, so a container is the same problem with a
 * narrower range and no coordinate translation anywhere.
 */
function modelTileRange(ctx, spans, from, to, quoteDepth = 0) {
  const { markdown, lines, startOf, endOf, md } = ctx;
  const pieces = [];
  let line = from;

  const takeGap = (gapFrom, gapTo) => {
    // Blank lines between blocks are separator, not content. Anything else —
    // a reference definition, a table's delimiter row, a blockquote's bare
    // `>`, a stray line markdown-it swallowed — is a block.
    let first = gapFrom;
    while (first < gapTo && modelIsBlankLine(lines[first])) first += 1;
    if (first >= gapTo) return;
    let last = gapTo - 1;
    while (last > first && modelIsBlankLine(lines[last])) last -= 1;
    pieces.push({ block: modelGapBlock(ctx.mint()), start: first, end: last + 1, span: null });
  };

  for (const span of spans) {
    if (span.start > line) takeGap(line, span.start);
    // A container's `map` runs to the blank line after it rather than to its
    // last line of content, so the trailing blanks are handed back to the
    // separator. Without this a list's source carries the blank line that
    // follows it, and re-emitting an edited list would either lose it or
    // double it depending on which side of the seam the emitter thought it was
    // on. CommonMark strips trailing blanks from an indented code block too,
    // so there is no kind here where a blank last line is content.
    let end = span.end;
    while (end > span.start + 1 && modelIsBlankLine(lines[end - 1])) end -= 1;
    const block = modelBlockFromSpan(span, md, ctx.mint());
    if (block.kind === "row") modelRowCells(block, md, ctx.mint);
    pieces.push({ block, start: span.start, end, span });
    line = Math.max(line, span.end);
  }
  if (line < to) takeGap(line, to);

  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i];
    const blockFrom = startOf(piece.start);
    const blockTo = endOf(piece.end);
    piece.block.source = markdown.slice(blockFrom, blockTo);
    // The last block in the range runs to the range's end, not to the file's:
    // at level 0 those are the same place, and inside a container they are not.
    const nextFrom = i + 1 < pieces.length ? startOf(pieces[i + 1].start) : endOf(to);
    piece.block.separator = markdown.slice(blockTo, nextFrom);

    // Here rather than in `modelBlockFromSpan`, because this is where the bytes
    // are: the span alone does not say what the author wrote in front of the
    // content. A `null` means the line markdown-it called a list item does not
    // start with a marker this recognises, which would be a bug in the pattern
    // — so the fields stay null and slice 3 has nothing to emit from, rather
    // than the model inventing a marker the file never had.
    // The chain each of this block's own lines carries (slice 3's step 1),
    // per line rather than per block because a lazy continuation carries none
    // and a quote can start indented. `quoteDepth` is how many quotes this
    // block is inside, so a quote container records its parents' chain and its
    // children record it including this quote's own level.
    const unquote = (line) => line.slice(modelQuotePrefix(line, quoteDepth).length);
    if (quoteDepth > 0) {
      piece.block.quotePrefixes = [];
      for (let line = piece.start; line < piece.end; line += 1) {
        piece.block.quotePrefixes.push(modelQuotePrefix(lines[line], quoteDepth));
      }
    }

    // Everything markdown-it took off the front of the first line, taken whole
    // rather than named: the item marker if there is one, the continuation
    // indent if this block is not the one opening its item, and **a paragraph's
    // own leading indent**, which is the piece none of the recorded affixes
    // carried and which slice 3's step 3 therefore dropped. A paragraph indented
    // one to three spaces is still a paragraph, and `inline.content` has that
    // indent stripped exactly as it has a marker stripped — the oracle happens
    // to hold no such paragraph, which is why 861 of 861 passed with it missing.
    //
    // Whole rather than named because the pieces are already named: the emitter
    // subtracts the item prefix it is putting back and keeps the remainder, so
    // there is one subtraction in one place rather than a second derivation
    // here. Verified against `inline.content` rather than trusted, the same way
    // `modelHeadingShape` is — a first line that does not end with its own
    // content's first line is a shape this does not understand, and a null
    // leaves the emitter with nothing to work from rather than a guess.
    //
    // Not for a heading: `modelHeadingShape`'s `open` already runs from the
    // chain-stripped column 0 and so carries the indent with it.
    //
    // **The line is compared with its trailing whitespace trimmed as well**,
    // because markdown-it trims a paragraph's content and so `Go ` holds `Go`.
    // Until 2026-10-24 such a paragraph recorded no affix at all, and the
    // emitter refused it on the first edit — found by step 4's spec, typing a
    // link at the end of a line that ended in a space. A hard break's two
    // spaces are kept in the content and still match the first way. Nothing is
    // lost by trimming: the trailing space is whitespace nobody can see, which
    // D3 leaves out of fidelity, and an untouched block keeps its bytes anyway.
    if (piece.block.inline && piece.block.kind !== "heading") {
      const first = unquote(lines[piece.start]);
      const content = piece.block.inline.content.split("\n")[0];
      const trimmed = first.replace(/[ \t]+$/, "");
      if (first.endsWith(content)) {
        piece.block.leadingAffix = first.slice(0, first.length - content.length);
      } else if (trimmed.endsWith(content)) {
        piece.block.leadingAffix = trimmed.slice(0, trimmed.length - content.length);
      }
    }

    // The same thing for a heading, and the only affix in the model that is a
    // suffix: a closing hash run and a setext underline both sit behind the
    // content. Read off the chain-stripped lines, since a heading inside a
    // quote has both markers in front of it and step 1 has claimed the outer.
    if (piece.block.kind === "heading" && piece.block.inline) {
      const stripped = [];
      for (let line = piece.start; line < piece.end; line += 1) stripped.push(unquote(lines[line]));
      piece.block.headingShape = modelHeadingShape(
        stripped,
        piece.block.inline.content,
        piece.block.tokens[0].markup,
      );
    }

    if (piece.block.kind === "table") modelTableShape(piece.block, lines.slice(piece.start, piece.end));

    if (piece.block.kind === "item") {
      // The item's own first non-blank continuation line, which is what states
      // the indent rather than leaving it to be reconstructed from the marker.
      let continuation;
      for (let line = piece.start + 1; line < piece.end; line += 1) {
        if (!modelIsBlankLine(lines[line])) {
          continuation = unquote(lines[line]);
          break;
        }
      }
      // Past the chain, which is what makes an item inside a quote an ordinary
      // item: its marker sits behind a `> `, so the scan found nothing and both
      // fields stayed null until step 1 claimed the chain first.
      const prefix = modelItemPrefix(unquote(lines[piece.start]), continuation);
      if (prefix) {
        piece.block.marker = prefix.marker;
        piece.block.contentIndent = prefix.contentIndent;
      }
    }

    // Then the same thing one level down, over the span this block just took.
    // Recursing on whatever has children rather than on a list of container
    // kinds is deliberate: a paragraph's only child token is its `inline`,
    // which `modelSpansAtLevel` skips, so leaves fall out instead of being
    // enumerated — and a kind list would be a second place to update when a
    // construct gains a level.
    if (piece.span) {
      const inner = modelSpansAtLevel(piece.span.tokens, piece.span.open.level + 1);
      if (inner.length) {
        const tiled = modelTileRange(
          ctx,
          inner,
          piece.start,
          piece.end,
          quoteDepth + (piece.block.kind === "quote" ? 1 : 0),
        );
        piece.block.leading = tiled.leading;
        piece.block.children = tiled.blocks;
        if (piece.block.kind === "item") {
          tiled.blocks.forEach((child, at) => modelItemHeadingShape(piece.block, child, at === 0 && tiled.leading === ""));
        }
        // Upwards as well as downwards, which is what `modelTouch` walks. It
        // makes the model cyclic and so not `JSON.stringify`-able — see that
        // function for why that is the cheaper of the two costs.
        for (const child of tiled.blocks) child.parent = piece.block;
        if (piece.block.kind === "item") modelItemQuoteOpening(piece.block, quoteDepth);
      }
    }
  }

  return {
    // With no blocks in it the whole range is leading text, which is how an
    // empty document, a run of blank lines and an empty list item all come
    // back whole without being special cases.
    leading: pieces.length
      ? markdown.slice(startOf(from), startOf(pieces[0].start))
      : markdown.slice(startOf(from), endOf(to)),
    blocks: pieces.map((piece) => piece.block),
  };
}

/**
 * Parse markdown into the block model.
 *
 * Returns `{ prefix, blocks }`, where every character of the input is in
 * exactly one of `prefix`, a block's `source`, or a block's `separator` — so
 * `modelSerialise` of an unedited model is the input, character for character.
 *
 * A container — a list, a blockquote, a table — also gets `children`, which
 * tile its own `source` the same way its blocks tile the file, recursively, to
 * the item or the table row. That is slice 1b, and it is not a refinement: a
 * whole list as one block means editing one item re-serialises the list, and on
 * this repo's own planning documents that is a third of the file at a time,
 * which is the unmergeable diff D1 exists to prevent. The floor is the row —
 * `td_open` carries no `map`, so a cell is not a sub-block.
 *
 * A child's `source` is its lines, whole, which means it carries its own
 * container's marker: a paragraph inside a bullet starts at `- `, and a
 * paragraph inside a quote starts at `> `. Byte-exactness wants exactly that,
 * since the marker is part of the range no one else claims; what the emitter
 * needs instead is the marker and the content indent as data, which is step 5.
 *
 * Lines no token covers become blocks of kind `"gap"`, at any depth. That is
 * where **reference definitions** live: markdown-it consumes a `[label]: url`
 * line and emits no token at all, which is why the old core had no DOM node
 * for them to survive on and `appendReferenceDefinitions` collected them at
 * the end of the file regardless of where the author put them. Here the line
 * simply stays where it is, in its own block, rendered to nothing — and a
 * definition spanning several lines, which `scanReferenceDefinitions` could not
 * see, is just a taller gap. Inside a container the same mechanism catches the two
 * lines that belong to a container and to none of its children: a table's
 * delimiter row, and a blockquote's bare `>`.
 */
function modelParse(markdown, md, env = null) {
  // Line endings are decided here, once (TODO 1.13): the commonest one in the
  // file is the document's, and the text is held as LF from here on — which is
  // what markdown-it does to it anyway, so the model's bytes and the parser's
  // `content` agree. `modelSerialise` writes the document's ending back.
  const eol = modelSniffEol(markdown);
  markdown = markdown.replace(/\r\n?/g, "\n");
  const offsets = modelLineOffsets(markdown);
  const lines = markdown.split("\n");

  // Where a line starts, and where a block ending before `line` ends — the
  // newline that terminates a block's last line belongs to the separator, not
  // to the block, or every block would carry one and the two could not be told
  // apart when a block is re-emitted.
  const startOf = (line) => (line < offsets.length ? offsets[line] : markdown.length);
  const endOf = (line) => (line < offsets.length ? Math.min(offsets[line] - 1, markdown.length) : markdown.length);

  // Identity is a minted id, never an index path. A path goes stale on every
  // splice and stage 2 splices constantly, so inserting a block would mean
  // re-stamping every element after it. Ids are never reused, for modelTouch's
  // reason one level along: a recycled id inherits whatever of the previous
  // block's state the DOM had not finished forgetting.
  let nextId = 1;
  const tiled = modelTileRange(
    { markdown, lines, startOf, endOf, md, mint: () => nextId++ },
    // `env` is for a part of a document parsed on its own, which still has to
    // resolve the document's reference links (stage 3's slice 1). Copied,
    // because markdown-it writes the part's own definitions into it.
    modelSpansAtLevel(md.parse(markdown, env ? { references: { ...env.references } } : {}), 0),
    0,
    lines.length,
  );

  const blocks = modelReadGaps(tiled.blocks, md, () => nextId++);
  return { prefix: tiled.leading, blocks, nextId, eol };
}

/**
 * Extra blank lines between two top-level blocks are empty paragraphs —
 * TODO 1.12's stage 3, and the read half of D20. `modelJoinBlocks` writes an
 * empty paragraph between two blocks as one more blank line, so a file holding
 * one is read back with the paragraph there and the gap the user typed is the
 * gap they see when they reopen it.
 *
 * A separator between two blocks is the line end of the first, then its blank
 * lines, each whole. The first blank line is the ordinary one and stays with
 * the block before; **each line after it becomes an empty paragraph**, whose
 * `source` is `""` — the one block a parse produces that emits nothing, so an
 * untouched file still never asks the emitter about it and comes back byte for
 * byte.
 *
 * **Its separator is an Enter's shape, not the line it stands for**: a line end
 * and then that blank line, whitespace and ending as written. The joiner writes
 * only the part after the first line end while the paragraph is empty, so the
 * bytes are the same either way; the difference is what happens once it is not
 * empty. Holding the blank line alone, the block after it would follow whatever
 * was typed on the very next line and read back as part of the same paragraph,
 * and every edit that takes a block's separator over — a split, a removal, an
 * insertion after it — would have to be taught the difference first. **So the
 * top level does not tile its file at a gap**: the extra line end is the one
 * byte the model holds that the file does not, and nothing reads the top level
 * as a concatenation, only through the joiner. A list's children still tile
 * it exactly, and a gap is never inside one; a quote's do not at a gap, by
 * the same one byte (`modelReadQuoteGaps`).
 *
 * **Not the prefix and not the last block's separator**: blank lines at the
 * start or the end of a file have no block on one side, the joiner writes no
 * gap there, and they stay bytes. **Not inside a list either**, which keeps
 * the joiner's rule: inside a list a second blank line means nothing the reader
 * sees (TODO 1.12's list decision). A quote's blank lines carry its `>` and are
 * blocks of their own, so they are read by `modelReadQuoteGaps` instead.
 *
 * Tokens from the parser, as for every block the editor makes —
 * `modelEmptyParagraph`. The line end is a bare `\n`, as everything the model
 * holds is: `modelParse` holds a CRLF file as LF and `modelSerialise` writes
 * its ending back (TODO 1.13).
 */
function modelReadGaps(blocks, md, mint) {
  const out = [];
  blocks.forEach((block, i) => {
    out.push(block);
    modelReadQuoteGaps(block, md, mint);
    if (i === blocks.length - 1) return;
    const lines = block.separator.split(/(?<=\n)/);
    if (lines.length < 3) return;
    block.separator = lines[0] + lines[1];
    for (const line of lines.slice(2)) {
      const gap = modelEmptyParagraph(md, mint());
      gap.source = "";
      gap.separator = "\n" + line;
      out.push(gap);
    }
  });
  return out;
}

// A blank line inside a quote: nothing but the quote chain and whitespace.
const MODEL_QUOTE_BLANK = /^[ \t]*(?:>[ \t]*)+$/;

/**
 * The quote half of `modelReadGaps` (TODO 1.12's stage 5, part a): every quote
 * in the tree, at any depth and inside an item too, has its extra `>` lines
 * read back as empty paragraphs.
 *
 * **Inside a quote a blank line is a block**, not part of a separator: the
 * tiler hands each run of blank `>` lines back as one block of kind `gap`,
 * since markdown-it makes no token for one. So a run of two or more between two
 * of the quote's blocks keeps its first line as the ordinary blank line, and
 * each line after it becomes an empty paragraph standing after it, with an
 * Enter's shape for its separator — a line end, then the line, then the line
 * end that closed it — exactly as at the top level, so typing into it gives
 * a paragraph with a blank `>` line on each side. The quote's children stop
 * tiling it at a gap by the same one byte, and the joiner writes it back.
 *
 * The paragraph's quote chain is its neighbour's, the way Enter gives a new
 * block its neighbour's, so typed into it is written behind the same `>`.
 */
function modelReadQuoteGaps(block, md, mint) {
  if (!block.children) return;
  for (const child of block.children) modelReadQuoteGaps(child, md, mint);
  if (block.kind !== "quote") return;
  const kids = block.children;
  const blank = (line) => MODEL_QUOTE_BLANK.test(line);
  const like = (i) => {
    for (const k of [i + 1, i - 1]) if (kids[k] && kids[k].kind === "paragraph" && kids[k].quotePrefixes) return kids[k];
    return null;
  };
  const gapParagraph = (line, separator, near) => {
    const gap = modelEmptyParagraph(md, mint());
    gap.source = "";
    gap.parent = block;
    gap.separator = "\n" + line + separator;
    // Its chain is a neighbouring paragraph's, the way Enter gives one; with
    // none beside it — a rule, a heading, a fence, a definition — it is read
    // off the blank line itself, which is the chain with nothing after it.
    gap.quotePrefixes = near && near.quotePrefixes ? near.quotePrefixes.slice(0, 1) : [line.replace(/[ \t]+$/, "") + " "];
    gap.leadingAffix = near && near.leadingAffix !== null ? near.leadingAffix : "";
    return gap;
  };
  for (let i = kids.length - 1; i >= 0; i--) {
    const run = kids[i];
    // **A container ends with the blank lines after it**, since the tiler
    // hands a list's trailing `>` lines to its last item: when there is
    // something after it in the quote, the extra ones are lifted out of every
    // container they sit in and read as gaps after it.
    if (run.kind === "list" && i < kids.length - 1) {
      const chain = [run];
      // Down through the list's last item and any list inside it, but never
      // into a quote, whose own blank lines carry its own `>`.
      while (chain[chain.length - 1].children && chain[chain.length - 1].children.length &&
        chain[chain.length - 1].kind !== "quote") {
        const kin = chain[chain.length - 1].children;
        chain.push(kin[kin.length - 1]);
      }
      // The last node down: a blank-line block in the last item, or the item
      // itself when it is empty, `-` and then the blank lines.
      const tail = chain[chain.length - 1];
      if (tail.source === null || chain.some((node) => node.source === null)) continue;
      const lines = tail.source.split("\n");
      let first = lines.length;
      while (first > 0 && blank(lines[first - 1])) first--;
      const extra = lines.slice(Math.max(first + 1, 1));
      if (!extra.length) continue;
      const cut = extra.reduce((n, line) => n + 1 + line.length, 0);
      for (const node of chain) node.source = node.source.slice(0, node.source.length - cut);
      const near = like(i);
      const papers = extra.map((line, k) => gapParagraph(line, k === extra.length - 1 ? run.separator : "\n", near));
      run.separator = "\n";
      kids.splice(i + 1, 0, ...papers);
      continue;
    }
    // **A run of blank `>` lines is a block of its own**, of kind `gap`, and
    // may hold a reference definition among them: each group of two or more
    // blank lines with something written either side keeps its first as the
    // ordinary blank line and reads the rest as gaps, which split the run.
    if (run.kind !== "gap" || run.source === null) continue;
    const lines = run.source.split("\n");
    // A block before the run that ends in a blank `>` line — an empty item the
    // tiler gave the blank line after its list to — has written the ordinary
    // blank line already, so every line of a run opening the gap is extra.
    const previous = kids[i - 1];
    const ledIn = !!previous && previous.kind === "list" && previous.source !== null &&
      blank(previous.source.slice(previous.source.lastIndexOf("\n") + 1));
    const out = [];
    let held = [];
    for (let k = 0; k < lines.length;) {
      if (!blank(lines[k])) { held.push(lines[k++]); continue; }
      let end = k;
      while (end < lines.length && blank(lines[end])) end++;
      const before = k > 0 || i > 0;
      const after = end < lines.length || i < kids.length - 1;
      if (k === 0 && ledIn && after) {
        for (const line of lines.slice(0, end)) out.push({ line });
      } else if (end - k >= 2 && before && after) {
        held.push(lines[k]);
        out.push({ lines: held });
        for (const line of lines.slice(k + 1, end)) out.push({ line });
        held = [];
      } else {
        held.push(...lines.slice(k, end));
      }
      k = end;
    }
    if (held.length) out.push({ lines: held });
    if (out.length === 1 && out[0].lines) continue;
    const near = like(i);
    const pieces = out.map((piece, k) => {
      const last = k === out.length - 1;
      if (piece.lines) {
        const gap = k === 0 ? run : Object.assign(modelBlockShape(mint(), "gap"), { parent: block, tokens: run.tokens });
        gap.source = piece.lines.join("\n");
        gap.separator = last ? run.separator : "\n";
        return gap;
      }
      return gapParagraph(piece.line, last ? run.separator : "\n", near);
    });
    kids.splice(i, 1, ...pieces);
  }
}

/**
 * The line ending a file is written in: the commonest of `\r\n`, `\n` and a
 * lone `\r`, and `\n` on a tie or in a file with none (TODO 1.13).
 *
 * One per document rather than one per line. A uniformly CRLF file is the case
 * worth keeping exactly, since writing it back LF would rewrite every line of
 * it; a file whose endings are mixed is written wholly in the commonest one,
 * which is D3's narrowing of D1 applied to the one whitespace a line has at its
 * end. Recording each line's own ending would have to follow it through every
 * split, merge and paste, for a file that is almost always an accident.
 */
function modelSniffEol(markdown) {
  const count = { "\r\n": 0, "\n": 0, "\r": 0 };
  for (const ending of markdown.match(/\r\n|\r|\n/g) || []) count[ending]++;
  let eol = "\n";
  if (count["\r\n"] > count[eol]) eol = "\r\n";
  if (count["\r"] > count[eol]) eol = "\r";
  return eol;
}

// The next free id on a document, for a block the editor creates rather than
// the parser. One function rather than `doc.nextId++` at each call site, for
// the reason modelTouch is one function: the counter only works if nothing
// ever hands out an id twice.
function modelMintId(doc) {
  return doc.nextId++;
}

/**
 * The reference labels the document defines **as it now stands**, normalised
 * the way markdown-it normalises them. Slice 3's step 4.
 *
 * The model can answer this where the old core could not, and that is the
 * whole reason the step exists. There a definition had no DOM node to survive
 * on, so `scanReferenceDefinitions` read the markdown the document *arrived*
 * with and `appendReferenceDefinitions` collected every definition at the end
 * of the file (both are legacy-storage.js's now, for the old autosave); here a definition is an ordinary block in its own
 * position (slice 1), so the document is a list that can be searched and one
 * that is still there stays where the author put it.
 *
 * **Where a definition can be, measured rather than assumed**: in a leaf with
 * no inline tree, and nowhere else. markdown-it consumes a definition line and
 * emits no token, so nothing at any depth claims those bytes as content — they
 * end up in a `gap` block, or in a container that turned out to have no
 * children at all and so is a leaf itself. That second case is real and is why
 * this is not simply a scan of the gaps: `> [b]: u` parses to a **quote** whose
 * only content is the definition, so it has no child tokens and never becomes
 * a gap. Scanning gaps alone misses it, and misses `> > [h]: deep` with it.
 *
 * It is the same set step 3 refuses to emit, which is not a coincidence: a leaf
 * with no inline tree is one whose content *is* source, and a definition is
 * content no inline tree ever held.
 *
 * **The parser answers, rather than a regex here.** Each candidate's bytes go
 * back through `md.parse`, whose `env.references` is markdown-it's own record
 * of what it just defined — the same reuse `modelFirstConstruct` and the link
 * tail parsing already argue for, and it costs nothing to keep: label
 * normalisation, the destination and title grammar, and a definition wrapped
 * onto a second line all come for free. That last one is the accepted loss this
 * retires — `scanReferenceDefinitions`'s single-line regex cannot see a wrapped
 * definition at all, and `tests/fixtures/torture.md` carries one for exactly
 * that reason.
 *
 * Measured against the parser's answer for the whole file, on all six oracle
 * files and on hand-written cases either side of the line: a definition inside
 * a list item, one in a quote and one two quotes deep, two in one block, one
 * wrapped, and the four places a definition-shaped line is **not** one — inside
 * a fence, inside indented code, inside a table cell, and lazily continuing a
 * paragraph. Parsing a leaf's bytes on their own gets every one of them right,
 * because the bytes carry their own indent and their own chain.
 */
function modelReferenceLabels(doc, md) {
  const labels = new Set();
  const visit = (block) => {
    if (block.children) {
      block.children.forEach(visit);
      return;
    }
    if (block.inlines) return;
    const env = {};
    md.parse(block.source, env);
    for (const label of Object.keys(env.references || {})) labels.add(label);
  };
  doc.blocks.forEach(visit);
  return labels;
}

/**
 * A `defines` for `modelInlineSource` from a reference `env` such as
 * `modelReferenceEnv` builds, for a caller that holds the env and not the
 * document: the format commands' readback and the drag. It answers what the
 * save path's own `defines` answers, and hands the labels to the whole-block
 * pass the same way, so the two judge a tree alike. Undefined with no env,
 * which leaves every label taken as defined and the pass parsing without
 * definitions, as before.
 */
function modelDefinesFor(env, md) {
  if (!env || !env.references) return undefined;
  const labels = new Set(Object.keys(env.references));
  const defines = (label) => labels.has(md.utils.normalizeReference(label));
  defines.labels = () => labels;
  return defines;
}

/**
 * The document's reference definitions as markdown-it's own `env`, for parsing
 * one block's inline source on its own and still resolving `[text][label]`.
 * The same search as `modelReferenceLabels`, keeping what each definition says
 * rather than only its label.
 */
function modelReferenceEnv(doc, md) {
  const env = { references: {} };
  const visit = (block) => {
    if (block.children) return void block.children.forEach(visit);
    if (block.inlines || !block.source) return;
    const found = {};
    md.parse(block.source, found);
    Object.assign(env.references, found.references || {});
  };
  (doc ? doc.blocks : []).forEach(visit);
  return env;
}

// The line a block-level parse blames for not being one paragraph, or -1 when
// it is one. `count` is how many lines the content has. A setext heading
// blames its underline and a table its delimiter row, because those are the
// lines that made it one; everything else blames the line it starts on. A
// paragraph that stops short blames whatever starts where it stopped — or, when
// nothing does, the blank line it stopped at — and nothing at line 0 at all
// means a reference definition or a blank line took that line.
function modelBlockStartCulprit(md, content, count) {
  const tops = md.parse(content, {}).filter((t) => t.level === 0 && t.nesting !== -1);
  const blame = (t) => {
    if (t.type === "heading_open" && (t.markup === "=" || t.markup === "-")) return t.map[1] - 1;
    if (t.type === "table_open") return t.map[0] + 1;
    return t.map[0];
  };
  if (!tops.length || tops[0].map[0] !== 0) return 0;
  if (tops[0].type !== "paragraph_open") return blame(tops[0]);
  const stop = tops[0].map[1];
  if (stop >= count) return -1;
  return tops.length > 1 && tops[1].map[0] === stop ? blame(tops[1]) : stop;
}

/**
 * An edited leaf's content with every block marker at a line's start escaped —
 * the half of escaping `modelEscapeText` says it cannot answer, because only
 * the emitter knows where a leaf's lines really start. Closed 2026-10-24.
 *
 * Unbolding `**0. Spike**` at the start of a list item leaves `0. Spike`, which
 * the parser reads as a nested list; typing `1. foo` into a new paragraph
 * writes a list. Both look right on screen, and the file stops holding the
 * block the editor shows.
 *
 * **Judged with every affix still off**, which is the same question the
 * container asks: what a quote or an item strips from each line is exactly the
 * chain and indent `modelEmitLeaf` puts back, so the content lines parse in
 * isolation the way they parse inside it. The parser is the judge, as it is for
 * `modelEscapeText`, rather than a list of markers kept here: the content has
 * to come back as exactly one paragraph over all its lines.
 *
 * When it does not, the line the parser blames gets one backslash and the
 * content is judged again, so only the markers that were responsible are
 * touched. **Before the `.` or `)` of an ordered marker** (`0\. Spike`), since
 * the digits are not punctuation and a backslash before a letter or digit is
 * literal; **before the colon of a reference definition** (`[b]\: v`), which
 * leaves the label whole, so a `[b]` the document defines stays a link; and
 * **before the first character of anything else**, all of which is
 * punctuation. A line that does not start with punctuation cannot be escaped
 * that way, and is left as it is.
 *
 * **A line holding only whitespace is a hard break with no text in front of
 * it**, and it is the one blamed line that is not a marker. Two breaks in a row
 * in the two-space spelling write `a  \n  \nb`, and the middle line is blank, so
 * the paragraph splits in two. It is respelt as a backslash break, which carries
 * no trailing whitespace and means the same thing. Only for two or more
 * characters, which is the break's own spelling — anything shorter is not a
 * break and has no spelling that keeps its meaning — and never on the last
 * line, where a backslash is literal and the emitter's trailing-whitespace trim
 * already drops a break markdown cannot end a paragraph with.
 *
 * Leading whitespace on the first line is **dropped** rather than escaped,
 * because a backslash cannot escape a space: a paragraph's first line never
 * holds any — the parser strips it — and four spaces of it would make the
 * paragraph an indented code block. Slice 4's split already trims it at the
 * cut; this is the same rule for every other edit that can leave some there.
 *
 * An unedited leaf never reaches this, and an edited one whose author already
 * escaped a marker parses as one paragraph and is handed back untouched — which
 * the suite's from-the-tree sweep is the proof of.
 */
function modelEscapeLineStarts(md, content) {
  const lines = content.split("\n");
  // A first line that is only a break's spaces is a break, not an indent.
  const breakLine = (i) => i < lines.length - 1 && /^[ \t]{2,}$/.test(lines[i]);
  if (!breakLine(0)) lines[0] = lines[0].replace(/^[ \t]+/, "");
  for (let guard = 0; guard <= content.length; guard++) {
    const at = modelBlockStartCulprit(md, lines.join("\n"), lines.length);
    if (at < 0 || at >= lines.length) break;
    if (breakLine(at)) {
      lines[at] = "\\";
      continue;
    }
    const line = lines[at];
    const lead = line.match(/^[ \t]*/)[0].length;
    const ordered = /^\d{1,9}[.)]/.exec(line.slice(lead));
    // A definition's label is left whole and its colon escaped, so a `[b]`
    // the document defines stays a link and an undefined one stays text.
    const defined = /^\[(?:[^\\\[\]]|\\.)*\]:/.exec(line.slice(lead));
    const where = ordered ? lead + ordered[0].length - 1 : defined ? lead + defined[0].length - 1 : lead;
    if (!/[!-/:-@[-`{-~]/.test(line[where] || "")) break;
    lines[at] = line.slice(0, where) + "\\" + line.slice(where);
  }
  return lines.join("\n");
}

/**
 * The item affix a leaf's lines carry: the marker its first line opens with and
 * the indent the rest sit under, taken off the **nearest** item ancestor.
 *
 * Nearest, and not a stack of every item above it, because a child's `source`
 * is its lines **whole** (slice 1b's step 2): the marker `modelItemPrefix` read
 * off `    *   **1.1.6**` already carries the four columns the item outside it
 * contributed. The affixes in this model are absolute, from the line's own
 * column 0, and stacking them would indent a nested item by the sum of the
 * indents it already had. Measured: doing it that way reproduces 707 of the
 * oracle's 861 inline-bearing leaves, and every one of the 154 it misses is a
 * bullet nested inside another.
 *
 * `first` is whether this block opens the item's content, which is what decides
 * marker-or-indent for line 0. It reads `leading === ""` as well as first-child,
 * because a container's leading bytes are emitted by `modelEmitBlock`'s case 2
 * before any child is reached — every one of the oracle's containers has none,
 * and a shape that grew one would otherwise have its marker written twice.
 *
 * **A quote between the two suppresses it entirely**, which is the one rule here
 * that is not arithmetic. `modelQuotePrefix` matches whatever indent stands in
 * front of the `>` from the raw line's column 0, so for `  > quoted` inside a
 * bullet it claims `"  > "` — the item's own indent included. Adding the indent again on top of that writes
 * `  >   quoted`, the same column count and different bytes, which is the exact
 * failure 1b's step 5 had for a day with a tab. The reverse nesting is not
 * affected and must not be: in `> - item` the item sits at the quote's own
 * depth, `modelItemPrefix` read its marker off the chain-stripped line, and both
 * affixes are needed.
 */
function modelItemAffix(block) {
  let node = block;
  for (let parent = block.parent; parent; node = parent, parent = parent.parent) {
    if (parent.kind === "quote") return null;
    if (parent.kind !== "item") continue;
    return {
      first: parent.leading === "" && parent.children !== null && parent.children[0] === node,
      marker: parent.marker,
      contentIndent: parent.contentIndent,
    };
  }
  return null;
}

/**
 * `nodes` without the breaks they end with, at any depth: the last node's own
 * last children too, so `*p\` + newline inside an emphasis loses its break.
 * Markdown has no spelling for a break at a block's end — a backslash there is
 * a literal backslash, and spaces or a newline are stripped — and one is left
 * there when what followed it goes, a line dragged off or deleted: `p\` in
 * the file read back with a backslash on screen, and a softbreak wrote an
 * empty line. Copies the nodes on the path it changes, never the model's own.
 */
function modelDropTrailingBreaks(nodes) {
  let end = nodes.length;
  while (end && (nodes[end - 1].kind === "softbreak" || nodes[end - 1].kind === "hardbreak")) end--;
  const last = end ? nodes[end - 1] : null;
  if (last && last.children && last.children.length && last.markup !== "autolink") {
    const inner = modelDropTrailingBreaks(last.children);
    if (inner !== last.children) return nodes.slice(0, end - 1).concat(Object.assign({}, last, { children: inner }));
  }
  return end < nodes.length ? nodes.slice(0, end) : nodes;
}

/**
 * One edited leaf back to markdown. Slice 3's step 3, and what
 * `modelEmitBlock`'s `emit` argument has been standing in for since slice 1b's
 * step 3 gave it somewhere to be called from.
 *
 * **This is an affix problem rather than a serialisation problem**, which is
 * what the measurement behind slice 3 found and what makes the step small.
 * Slice 2's `modelInlineSource` already reconstructs `inline.content` byte for
 * byte; a block's `source` is that content with something glued to the front of
 * each of its lines — 851 of the oracle's 861 inline-bearing leaves exactly, the
 * other ten being the headings whose spelling is a **suffix**. So the job here
 * is not *turn a tree into markdown*, which is done, but **put back what
 * markdown-it stripped off `inline.content` on the way in** — the same sentence
 * 1b's step 5 and slice 2's step 3 are each an instance of, arriving a third
 * time one level up.
 *
 * The affixes go back **in the order markdown-it took them off**, measured
 * rather than assumed: the quote chain sits outside the item marker, because
 * `> 1. A list inside a quote.` has the content `A list inside a quote.` and
 * both were stripped to get there. So, per line: the chain, then the marker or
 * the continuation indent, then the content. A line an edit added past the end
 * of the recorded chain takes the last one recorded, which is step 1's own rule.
 *
 * A heading is the exception at both ends. Its `open` was recorded off the
 * chain-stripped line from *that* line's column 0, so it already carries any
 * indent an enclosing item contributed — step 2 pinned exactly this, that the
 * shape plus the chain reassembles the heading's own source — and the item
 * affix is therefore suppressed rather than added on top. Its `close` and its
 * setext `underline` are the only bytes in this model that go *behind* the
 * content.
 *
 * **The document is the third argument, and it is the one piece of new
 * plumbing slice 3 has** (its step 4). Slice 2's step 5 rebuilds `[text][label]`
 * from the `data-ref-label` stamp and explicitly declines to ask whether the
 * label still resolves, because a single node's token cannot answer a question
 * about the whole document; this is the emitter it named as the owner. Handed a
 * document, a label it no longer defines falls back to the inline form rather
 * than writing a reference that renders as literal text. Handed none — emitting
 * one block in isolation — it answers as step 5 did and keeps the stamp's
 * spelling. `modelReferenceLabels` above is where the searching happens, and
 * why the model can do this at all where the running editor cannot.
 *
 * **Three refusals, and every one of them is a spelling the model does not
 * have rather than one it could guess at.** A leaf with no inline tree is a
 * fence, an indented code block, a rule, a gap or a table row: their content
 * *is* source, so a command edits `source` rather than nulling it and this is
 * never reached — five of the seven leaf kinds, right rather than missing. A
 * heading whose shape did not line up against `inline.content` recorded `null`
 * instead of a guess (step 2), and an item whose first line did not start with
 * a marker this model recognises recorded `null` too (1b's step 5). In each
 * case the throw is the same one `modelEmitBlock` already makes for a leaf with
 * no serialiser at all, and for the same reason: writing something else into
 * the user's file is the one outcome here worth crashing to avoid.
 */
function modelEmitLeaf(block, md, doc, width = 0) {
  if (block.kind === "table") return modelEmitTable(block, md, doc);
  if (!block.inlines) {
    throw new Error(`edited ${block.kind} block has no inline tree`);
  }

  // Scanned at most once per emitted block, and not at all unless a link in it
  // actually needs rebuilding — which is the overwhelmingly common case, since
  // step 3 records every parsed link's tail as written and only a command that
  // built or changed one leaves none. Not cached across blocks on purpose: the
  // answer is about the document as it now stands, and an edit to a definition
  // is exactly the thing a cache would go stale on.
  let labels = null;
  const defines = (label) => {
    if (!doc) return true;
    if (labels === null) labels = modelReferenceLabels(doc, md);
    return labels.has(md.utils.normalizeReference(label));
  };
  // The labels themselves, for the whole-block pass to parse with: null when
  // there is no document to ask, where `defines` can only say yes.
  defines.labels = () => {
    if (!doc) return null;
    if (labels === null) labels = modelReferenceLabels(doc, md);
    return labels;
  };

  // **A break at the very end of a block is not written**: see
  // modelDropTrailingBreaks.
  let content = modelInlineSource(modelDropTrailingBreaks(block.inlines), md, defines);
  // An ATX heading is one line that starts after its own `#`, so nothing in it
  // is at a line's start. A setext heading's content lines are a paragraph's.
  if (block.kind !== "heading" || (block.headingShape && block.headingShape.underline !== null)) {
    content = modelEscapeLineStarts(md, content);
  }
  let item = modelItemAffix(block);

  if (block.kind === "heading") {
    if (!block.headingShape) throw new Error("edited heading with no recorded shape");
    const { close, underline } = block.headingShape;
    // **A heading that opens its item writes no indent of its own**: after a
    // marker a space is the item's pad, so it moves the item's content column
    // out from under the underline, and four are an indented code block. A
    // parsed heading never has one there, the marker having taken the pad; one
    // that Enter or a paste has just made the first in an item can.
    const open = item && item.first && !block.headingShape.absolute
      ? block.headingShape.open.replace(/^[ \t]+/, "")
      : block.headingShape.open;
    // **The one place a recorded spelling is not enough on its own.** An ATX
    // heading's `open` is the hashes plus whatever followed them, and an *empty*
    // heading is written `#` with nothing after it — so re-emitting it with
    // content gives `#Title`, which CommonMark reads as a paragraph, not a
    // heading. Found by the suite on 2026-09-20, and it is a silent one: the
    // document looks right on screen and the file has stopped holding a
    // heading. So the separator is supplied when content needs one and the
    // recorded bytes do not have it, and taken back off when the content goes
    // away again, which is the same rule read in both directions. Never for a
    // setext heading, whose `open` is an indent and whose marker is underneath.
    const atx = underline === null && /#$/.test(open);
    const opened = atx && content ? open + " " : open;
    // The same in the other direction: an empty heading with a closing run is
    // `# #`, whose close has no space before it, so content written in front of
    // it ran into the run and `# Z#` is the heading `Z#`.
    const closed = atx && !content ? close.replace(/^[ \t]+/, "")
      : underline === null && content && /^#/.test(close) ? " " + close : close;
    // **Content ending in ` #` is a closing sequence to the parser**, so
    // `# T #` comes back as the heading `T`. Judged by parsing the line as it
    // will be written; when the parser's content is not the model's, the final
    // run of `#` gets a backslash before its first, which no closing sequence
    // can follow. Only the last run, and only when the parser disagrees: a
    // recorded close already shields the content, and `C#` was never one.
    if (underline === null && content) {
      const run = /#+[ \t]*$/.exec(content);
      const parsed = md.parse(opened + content + closed, {})[1];
      if (run && parsed && parsed.type === "inline" && parsed.content !== content.trim()) {
        content = content.slice(0, run.index) + "\\" + content.slice(run.index);
      }
    }
    // **An empty setext heading cannot be written**: an underline with nothing
    // over it is a paragraph holding `===`, or a rule. So a setext heading left
    // empty, by Enter at its start above all, is written as its level's hashes
    // until it has text again.
    content = underline === null
      ? (content ? opened + content + closed : (opened + closed).replace(/[ \t]+$/, ""))
      : content ? open + content + "\n" + underline : open + "#".repeat(block.level || 1);
    // A heading takes its item's marker or indent as a paragraph does (TODO
    // 1.17), since its shape was read with those taken off. The one that does
    // not is marked `absolute`: its `open` holds the indent, and the item
    // adds nothing. See modelItemHeadingShape.
    if (block.headingShape.absolute) item = null;
  }

  if (item && item.marker === null) {
    throw new Error("edited block inside an item with no recorded marker");
  }

  // **An empty paragraph writes nothing**, which `modelJoinBlocks` relies on —
  // it decides there whether one is a gap to be written as a blank line — and
  // every container but a quote already gave it: composed, one inside a
  // quote came out as a bare `>`, so Enter in a quote put a quoted blank line
  // into the file for every paragraph nobody had typed into yet. The two
  // exceptions are an item's first paragraph, whose marker is the item, and
  // the paragraph a quote opens its item on, whose first line carries that
  // marker (tasks/quote-opening-item-emptied.md): written as nothing, it took
  // the marker with it and the quote reopened outside the list.
  const chain = block.quotePrefixes;
  const last = chain && chain.length ? chain[chain.length - 1] : "";
  const recorded = chain ? chain[0] ?? last : null;
  const opening = recorded === null ? null : modelOpeningChain(block, recorded);
  if (block.kind === "paragraph" && content === "" && !(item && item.first) && opening === recorded) return "";

  // What the item puts back on the first line, and what every line after it
  // carries instead.
  const opener = item ? (item.first ? item.marker : item.contentIndent) : "";
  const indent = item ? item.contentIndent : "";

  // A paragraph's own leading indent is whatever markdown-it took off the first
  // line beyond that — see `leadingAffix` in the tiler. One subtraction, here,
  // rather than a second thing recorded at parse: the pieces the model names
  // are named, and this is the rest. A heading never asks, because its `open`
  // carries the indent already.
  let extra = "";
  if (block.kind !== "heading") {
    if (block.leadingAffix === null || !block.leadingAffix.startsWith(opener)) {
      throw new Error(`edited ${block.kind} block whose first line does not start with its own affix`);
    }
    extra = block.leadingAffix.slice(opener.length);
  }

  const lines = content.split("\n");
  const out = [];

  for (let i = 0; i < lines.length; i += 1) {
    // The chain the line continues under, and on the line a quote opens its
    // item on, the one with the item's marker in it (TODO 1.18).
    const quote = chain ? chain[i] ?? last : "";
    const first = (i === 0 && chain ? opening : quote) + (i === 0 ? opener + extra : indent);
    // **An affix with nothing behind it loses its trailing whitespace**, which
    // is the heading rule two paragraphs up read one level out: a spelling is
    // put back when content needs it and taken off when the content goes. An
    // empty item is `-` and not `- `, an empty quoted line is `>` and not
    // `> `, and a continuation indent on an empty line is nothing at all —
    // because the alternative is writing trailing whitespace into the user's
    // file, which is the one thing every rule in markdown-style.js agrees on.
    const composed = lines[i] === "" ? first.replace(/[ \t]+$/, "") : first + lines[i];

    // Slice 3's step 5, and everything it does not do is the point. **A
    // heading is never re-wrapped**, because a wrap turns its tail into a
    // paragraph — `reflowMarkdown` refuses one by looking for a `#`, which
    // misses a setext heading entirely, and the model simply knows. **A line
    // holding maths is never re-wrapped**, the one guard the model cannot
    // replace with structure, since an equation is inline and can be anywhere
    // in a paragraph. And a line already inside the width is left exactly as it
    // is: `inline.content` keeps the author's own breaks, so only a line the
    // edit made too long is touched. That is the whole of "only where the
    // content moved" — the block that moved is the only one re-emitted at all,
    // and inside it only the lines that outgrew the width.
    if (!width || block.kind === "heading" || composed.length <= width || hasMathSpan(composed)) {
      out.push(composed);
      continue;
    }
    // The prefixes are handed over rather than left to be read back off the
    // line. That is this step's change to `markdown-style.js`, and the reason
    // is the tab: `wrapMarkdownPrefixes` computes a continuation indent of
    // spaces, which for the marker `"-\t"` is the same column and different
    // bytes from the file's own bare tab. Measured at 1 item in 343 across the
    // oracle — the same bug 1b's step 5 fixed at parse, sitting unfixed one
    // layer along, and invisible until something read a file's own bytes.
    out.push(...wrapMarkdownLine(composed, width, { first, continuation: quote + indent }));
  }

  // **The last line never goes into the file carrying trailing whitespace.**
  // The model holds it and should — delete a word with Option+Backspace and the
  // space before it is still there, which is what the engine's target range
  // said and what every editor does — but markdown strips it on the next parse,
  // so writing it out puts bytes in the file that mean nothing and show up in
  // a diff. The *last* line only: a hard break's spelling is two trailing
  // spaces, and it never sits on the last line, since a block ending in one
  // leaves an empty line behind it.
  if (out.length) out[out.length - 1] = out[out.length - 1].replace(/[ \t]+$/, "");

  return out.join("\n");
}

/**
 * A touched table back to markdown. Stage 3's slice 4.
 *
 * A table that keeps to a convention is laid out whole by `formatMarkdownTable`
 * in that convention, and that **is** the row-where-it-can rule with nothing
 * to keep track of: the convention was read by reproduction, so laying out the
 * same cells again gives back every untouched row's own bytes — unless a
 * column's width changed in a table padded to width, which is exactly when
 * every row of it has to move. A table that keeps to no convention cannot be
 * reproduced, so its untouched lines are handed back as they were and a
 * touched row is written alone, in the formatter's default.
 *
 * A cell's markdown is its inline source with **a backslash before every
 * pipe**, whatever is in front of it already. That is the exact inverse of
 * markdown-it's row splitter, measured in 13 and again in 15: it takes one backslash off before
 * every `|` in a row — in text, in a code span and in an equation alike, and
 * `\\|` loses one as surely as `\|` does — so an equation's `\|` norm bars
 * have to be written `\\|` to come back, and "already escaped" is not a thing
 * a cell's source can be. And with no newline, which a cell cannot
 * hold; nothing that builds a cell's tree should produce one, so the space is a
 * guard rather than a rule. Each line gets back the prefix it was parsed with —
 * its quote chain, its item's indent or marker — which the table records
 * rather than re-deriving, the way an item records its marker.
 */
function modelEmitTable(table, md, doc) {
  const lines = modelTableLines(table, md, doc);
  const prefix = modelTablePrefixes(table);
  return lines.map((line, i) => prefix(i) + line).join("\n");
}

// A table's rows in reading order, header first, whichever sections hold them.
function modelTableRows(table) {
  const rows = [];
  const walk = (block) => {
    if (block.kind === "row") rows.push(block);
    else if (block.children) block.children.forEach(walk);
  };
  walk(table);
  return rows;
}

/**
 * A table's lines with no prefix on them: the table as it would be written at
 * the margin. Split from `modelEmitTable` for slice 5, whose commands judge a
 * table by parsing exactly this.
 *
 * **`tableLines` null means every line is written from the model.** A parsed
 * table keeps its own lines so an untouched one can be given back, and a
 * touched row's index names its line; after a row or a column has come or gone
 * neither is true any more, and a table made by Insert → Table never had any.
 */
function modelTableLines(table, md, doc) {
  let labels = null;
  const defines = (label) => {
    if (!doc) return true;
    if (labels === null) labels = modelReferenceLabels(doc, md);
    return labels.has(md.utils.normalizeReference(label));
  };
  // The labels themselves, for the whole-block pass to parse with: null when
  // there is no document to ask, where `defines` can only say yes.
  defines.labels = () => {
    if (!doc) return null;
    if (labels === null) labels = modelReferenceLabels(doc, md);
    return labels;
  };
  const rows = modelTableRows(table);
  const cellText = (cell) =>
    modelInlineSource(cell.inlines || [], md, defines)
      .replace(/\n/g, " ")
      .replace(/\|/g, "\\|")
      .trim();
  const cells = rows.map((row) => row.children.map(cellText));
  const aligns = rows.length ? rows[0].children.map((cell) => cell.align) : [];

  if (table.tableConvention) {
    return formatMarkdownTable(cells, aligns, table.tableConvention).split("\n");
  }
  if (!table.tableLines) {
    return formatMarkdownTable(cells, aligns).split("\n");
  }
  // Untouched lines as they were; a touched row alone, in the default. The
  // delimiter is line 1, so a row's line is its index plus one after it.
  const lines = table.tableLines.slice();
  rows.forEach((row, i) => {
    if (row.source !== null) return;
    const line = i === 0 ? 0 : i + 1;
    const extras = ((table.tableCells || [])[line] || []).slice(cells[i].length);
    lines[line] = formatMarkdownTable([cells[i].concat(extras)], aligns).split("\n")[0];
  });
  return lines;
}

/**
 * What goes in front of a table's line `i`: the quote chain, then the item's
 * marker or indent — the order markdown-it took them off, as for a leaf.
 *
 * A parsed table recorded its own at parse. One that was put in afterwards —
 * pasted, or made by Insert → Table — has none, so they are worked out from
 * where it sits now, which is the only answer for it: a pasted table's
 * recorded prefixes were for the document it came from, and written into this
 * one they would drop the `> ` of the quote it landed in.
 */
function modelTablePrefixes(table) {
  const recorded = table.tablePrefixes;
  if (recorded) {
    const last = recorded.length ? recorded[recorded.length - 1] : "";
    return (i) => recorded[i] ?? last;
  }
  const item = modelItemAffix(table);
  if (item && item.marker === null) {
    throw new Error("edited table inside an item with no recorded marker");
  }
  const opener = item ? (item.first ? item.marker : item.contentIndent) : "";
  const indent = item ? item.contentIndent : "";
  const chain = table.quotePrefixes;
  const last = chain && chain.length ? chain[chain.length - 1] : "";
  return (i) => (chain ? (i === 0 ? modelOpeningChain(table, chain[0] ?? last) : chain[i] ?? last) : "") + (i === 0 ? opener : indent);
}

/**
 * One block back to markdown.
 *
 * Three cases, in this order, and the order is the contract:
 *
 * 1. **It still has its `source`** — emit those bytes. An untouched block is
 *    handed back, which is why a file that was opened and saved is the file
 *    that was read.
 * 2. **It is edited and has children** — emit `leading` and then each child,
 *    with the separator that followed it. That is the inverse of the tiling
 *    invariant, so an untouched child is handed back by case 1 on the way
 *    down: **no sibling of an edited block is ever re-serialised**, at any
 *    depth. This is the whole point of slice 1b, and it falls out of the
 *    invariant rather than being arranged on top of it.
 * 3. **It is edited and is a leaf** — `emit` turns it into markdown, which is
 *    `modelEmitLeaf` above. It stays an argument rather than a call: a caller
 *    has to hand over the parser anyway (the escaper reparses), and a
 *    serialiser that reached for its own would be the module-fetches-its-own-
 *    parser mistake the top of this file rules out. A caller that passes none
 *    throws, rather than quietly writing something else into the user's file.
 *
 * `leading` is in case 2 because the invariant includes it, not because any
 * document produces one: a container's first child starts on the container's
 * own first line, so across this repo's seven markdown files all 420
 * containers have `leading === ""`. A shape that did produce one would lose
 * those bytes if the emitter left it out, and that is not a thing to discover
 * from a diff.
 */
function modelEmitBlock(block, emit) {
  if (block.source !== null) return block.source;
  // **A table is the one container emitted whole**, since stage 3's slice 4: a
  // cell has no bytes of its own, so its row cannot be joined from its
  // children, and a table padded to width moves every row when one column
  // widens. `modelEmitTable` decides how much of it actually changes.
  if (block.children && block.kind !== "table") {
    return modelJoinBlocks(block.children, emit, block.leading, block.kind === "quote" ? "quote" : false);
  }
  if (typeof emit !== "function") {
    throw new Error(`edited ${block.kind} block with no serialiser`);
  }
  return emit(block);
}

/**
 * The model back to markdown.
 *
 * The prefix, then every block and the separator that followed it. Everything
 * interesting is one level down in `modelEmitBlock`; what is here is that a
 * document is its blocks in order, and nothing else, in the file's own line
 * ending.
 */
function modelSerialise(doc, emit) {
  const text = modelJoinBlocks(doc.blocks, emit, doc.prefix, true);
  // The one place a file's line ending is written (TODO 1.13). Everything the
  // model holds or composes is LF, so an edit in a CRLF file writes CRLF
  // without any of the places that compose bytes having to know.
  return doc.eol && doc.eol !== "\n" ? text.replace(/\r\n?|\n/g, doc.eol) : text;
}

/**
 * The document as the file it saves to — stage 4's slice 1, and the one call
 * every writer makes: Save and Save As, Download and Copy markdown.
 *
 * `modelSerialise` with the leaf emitter handed the document, so a reference
 * link can ask whether its label still resolves, and the width the document was
 * sniffed at, so an edited paragraph is re-wrapped the way its neighbours are.
 * An untouched block never reaches the emitter: it is handed back as the bytes
 * it was parsed from, which is D1 by construction rather than the restore layer
 * finding it again.
 *
 * It throws where `modelEmitLeaf` throws, on a block whose spelling the model
 * never recorded. That is deliberate and the callers catch it: a save that
 * cannot write the document it was asked for must fail loudly rather than
 * write something else.
 */
function modelDocumentMarkdown(doc, md, width = 0) {
  return modelSerialise(doc, (block) => modelEmitLeaf(block, md, doc, width));
}

// An item's first paragraph written as the item's marker and nothing after
// it: an empty one, or one holding only a Shift+Enter's break, which the
// emitter drops. Judged on what was written, not on the paragraph's text, so
// it cannot disagree with `modelEmitLeaf`: a link with no text, `[](x)`, has
// no text and is not bare. A paragraph whose text is `-` or `1.` is written
// escaped, so a marker alone is only ever a marker. An item that opens its
// parent item carries every enclosing marker and quote on that line: `- -`,
// `1. -`, `- > -`.
const MODEL_BARE_MARKER = /^[ \t]*(?:(?:>|[-+*]|\d{1,9}[.)])[ \t]*)*(?:[-+*]|\d{1,9}[.)])[ \t]*$/;

function modelIsBareMarker(block, bytes) {
  if (block.kind !== "paragraph" || !block.inlines) return false;
  const item = modelItemAffix(block);
  return !!item && item.first && MODEL_BARE_MARKER.test(bytes);
}

/**
 * A run of blocks and the separators between them, which is both what a
 * document is and what a container is — the tiling invariant read backwards, in
 * the one place that does the reading.
 *
 * **A block that emits nothing takes the separator before it with it**, and
 * that is slice 4's, because slice 4 is what first produces one. Markdown has
 * no empty paragraph: the user presses Enter at the end of a line, the model
 * holds a block for the caret to be in, and the file has nothing to say about
 * it. Handing *its* separator on rather than keeping the one before it is what
 * makes an Enter at the end of a document cost nothing at all: the bytes that
 * followed the block it split are the bytes that still follow it. An empty
 * block at the very start keeps no separator, since there is nothing in front
 * of it for one to sit between.
 *
 * **Except an empty paragraph between two others at the top level**, which is
 * a gap the user typed and is written as one more blank line (TODO 1.12, D20).
 * Until 2026-11-19 it fell under the rule above too, so a song typed with an
 * extra Enter between verses was drawn with its gaps and saved without them.
 * `gaps` is true for the document, and `"quote"` for a quote since stage 5's
 * part a; a list holds no gap, since a second blank line inside one means
 * nothing to the reader. **Inside a quote the blank line is a `>` line**, and
 * a blank line between two of its blocks is a block of its own (kind `gap`)
 * rather than part of a separator. So there the joiner counts a blank `>` line
 * just written as the blank line a gap needs; an Enter's empty paragraph, whose
 * separator is the single line end it was handed while the block before it was
 * given a blank `>` line, adds nothing to that; a parsed one adds its own line;
 * and where no blank line was written at all one is made in the quote's chain,
 * read off the block that follows.
 *
 * The gap is the separator after the last block written, made a blank line if
 * it was not one, and then each empty paragraph's own separator **less its
 * first line ending**. What an empty paragraph carries depends on how it was
 * made: an Enter hands it the split block's old separator, which is a blank
 * line already, so the first line ending is the one the block before it has
 * just been given; a parse gives it a line ending and then the gap's own line,
 * whitespace and all, which is the same shape on purpose (`modelReadGaps`); and
 * a separator holding a single line ending is that line whole. So `A`, one
 * empty paragraph and `B` are `A\n\n\nB` however the empty one came to be
 * there, and a separator that already held two blank lines comes out the same
 * whichever side of it the Enter was pressed. Every byte here is LF, a CRLF file's included, since
 * `modelParse` holds the text as LF and `modelSerialise` writes the file's own
 * ending (TODO 1.13).
 *
 * The only block a parse produces that emits empty is the one `modelReadGaps`
 * makes of an extra blank line, and that is written back as the same blank
 * line, so a document opened and saved is still byte for byte the file.
 */
function modelJoinBlocks(blocks, emit, leading, gaps = false, found = null) {
  const quote = gaps === "quote";
  let waiting = [];
  let carried = [];
  let out = leading;
  let separator = "";
  let started = leading !== "";
  let wrote = false;
  let before = "";
  let blankBlock = false;
  let pending = false;
  let loose = false;
  let gap = "";
  let bareMarker = false;
  const blankLines = (bytes) => bytes.split("\n").every((line) => MODEL_QUOTE_BLANK.test(line));
  for (const block of blocks) {
    let bytes = modelEmitBlock(block, emit);
    // Inside a quote the blank `>` lines between an item's blocks are a block
    // of their own, or lead the next one — a reference definition is a `gap`
    // block too — so after a bare marker they are dropped as a blank separator
    // is (below), or they end the item all the same. What else the block
    // holds is written.
    if (bareMarker && block.kind === "gap") {
      const lines = bytes.split("\n");
      let lead = 0;
      while (lead < lines.length && MODEL_QUOTE_BLANK.test(lines[lead])) lead++;
      if (lead === lines.length) continue;
      bytes = lines.slice(lead).join("\n");
    }
    if (bytes === "") {
      if (gaps && wrote && block.kind === "paragraph") {
        const own = block.separator;
        const lines = own.split("\n").length - 1;
        // Inside a quote a separator of one line end is an Enter's handing-on
        // of the block before's own, which `modelBlankSeparator` has already
        // made a blank `>` line: that is the gap, unless what follows is not
        // a blank line either, and then one more is made below.
        const line = lines > 1 ? own.slice(own.indexOf("\n") + 1) : quote ? "" : own;
        gap += quote ? line : line || "\n";
        if (quote && lines <= 1) loose = true;
        pending = true;
        waiting.push(block);
      }
      if (started) separator = block.separator;
      continue;
    }
    // Inside a quote a blank `>` line written after a gap is not yet something
    // for the gap to stand before: if the quote ends there, a parse reads no
    // gap, so the gap is counted only when a block that is not blank follows.
    const blankHere = quote && block.kind === "gap" && blankLines(bytes);
    if (pending || carried.length) {
      if (found && !blankHere) for (const gapBlock of [...carried, ...waiting]) found.add(gapBlock.id);
    }
    if (pending) {
      // Inside a quote the blank line is a `>` line, in a separator or as a
      // block of its own just written.
      const blank = quote ? blankBlock || /\n[ \t]*>[ \t>]*\n/.test(before) : /\n[ \t]*\n/.test(before);
      // The chain is the gap's own, off the empty paragraph it stands for, and
      // only failing that the next block's: a nested quote's `> >` would put
      // the blank line inside the inner quote.
      const own = waiting.find((gapBlock) => gapBlock.quotePrefixes && gapBlock.quotePrefixes[0]);
      const chain = !quote ? "" : own ? own.quotePrefixes[0].replace(/[ \t]+$/, "")
        : (/^[ \t]*(?:>[ \t]?)+/.exec(bytes) || [""])[0].replace(/[ \t]+$/, "");
      // An Enter's empty paragraph before a block that had no blank line above
      // it — a fence, a heading, a list a paragraph ran straight into — needs
      // the blank line after it made, as the one before it was.
      const after = loose && !(block.kind === "gap" && MODEL_QUOTE_BLANK.test(bytes.split("\n")[0])) ? chain + "\n" : "";
      separator = (blank ? before : before + chain + "\n") + gap + after;
    }
    // **A block after an item's empty first paragraph follows it on the next
    // line** (tasks/enter-in-loose-item.md). That paragraph writes the bare
    // marker, and a marker alone on its line followed by a blank line is an
    // item that ends there, so what Enter moved into the item behind it —
    // the rest of a loose item — reopened outside the list. Joined by one
    // line ending, `-` then `  b` is one item holding `b`.
    if (bareMarker) separator = "\n";
    out += separator + bytes;
    bareMarker = modelIsBareMarker(block, bytes);
    separator = block.separator;
    before = block.separator;
    // A block whose last line is a blank `>` line has written the blank line
    // a gap after it needs: a run of them, a definition ending in one, or a
    // list the tiler handed the blank line after it to.
    blankBlock = quote && MODEL_QUOTE_BLANK.test(bytes.slice(bytes.lastIndexOf("\n") + 1));
    pending = false;
    loose = false;
    carried = blankHere ? [...carried, ...waiting] : [];
    waiting = [];
    gap = "";
    started = true;
    // Blank `>` lines at the very start of a quote are not something written
    // for a gap to follow: a parse reads no gap there either.
    if (!(quote && !wrote && block.kind === "gap" && blankLines(bytes))) wrote = true;
  }
  return out + separator;
}

/**
 * The ids of the empty paragraphs the file writes as gaps (TODO 1.12's stage
 * 5, part b): at the top level and in every quote, at any depth.
 *
 * **Asked of the joiner itself**, which is what writes them: each container's
 * children are joined with a set to collect into, whether or not the container
 * still holds its bytes, since a gap in an untouched quote is written all the
 * same. So it says what the save writes; that the save writes what reopens as
 * the screen shows is the joiner's own business, and the model suite's. The exports and
 * the copy ask it; what they draw for a gap is theirs.
 */
function modelGapIds(doc, md) {
  const found = new Set();
  if (!doc) return found;
  // A block the emitter refuses counts as written, as it is on screen, so one
  // refusal elsewhere does not take every gap with it; the save that would
  // refuse it says so where it matters.
  const emit = (block) => {
    try { return modelEmitLeaf(block, md, doc); } catch (error) { return "\uFFFD"; }
  };
  modelJoinBlocks(doc.blocks, emit, "", true, found);
  (function walk(blocks) {
    for (const block of blocks) {
      if (!block.children || block.kind === "table") continue;
      if (block.kind === "quote") modelJoinBlocks(block.children, emit, "", "quote", found);
      walk(block.children);
    }
  })(doc.blocks);
  return found;
}

/**
 * Mark a block edited — it, and every container above it.
 *
 * One function rather than an assignment at each call site, because "source goes
 * to null" is the entire contract between the model and D1: every path that
 * changes a block's content has to pass through here, and one that forgets
 * leaves the old bytes on disk under new content.
 *
 * **The walk up is the same rule one level out** (slice 1b's step 4). A
 * container still holding its own `source` is emitted from those bytes by
 * `modelEmitBlock`'s first case, which never looks at its children — so an
 * edited item under an untouched list re-emits into nothing and the edit is
 * silently lost, with the document looking right on screen and the old bullet in
 * the file. Clearing the ancestors is what makes the recursion in step 3 reach
 * the block that changed.
 *
 * It walks the whole chain rather than stopping at the first ancestor already
 * cleared. Depth is five on this repo's deepest document, and a stop condition
 * is a second rule about when an ancestor may keep its bytes — there is no such
 * case, and inviting one costs the file.
 *
 * **The cost is a cyclic model**: `parent` points back up, so the model is not
 * `JSON.stringify`-able any more. Named rather than hidden, and the cheaper of
 * the two — nothing has ever needed to serialise the model as JSON, and the
 * alternative is searching the tree for a block's parent on every keystroke.
 */
function modelTouch(block) {
  // Slice 6's step 7's barrier, on the door that already exists: this function
  // is where every content change is supposed to pass, so putting it here makes
  // the rule ride on D1's contract rather than on a list of functions somebody
  // had to go and find.
  //
  // **It is the only one of the seven the suite does not need**, because the six
  // sites that write to a block's contents *before* calling this each carry
  // their own — removing any of those six fails the sweep, and removing this
  // one fails nothing. It stays for the path nobody has written yet, the one
  // that touches before it writes and so is covered by the rule rather than by
  // a list. The better fix is to make those six touch first and leave this the
  // only barrier; that reorders six edit paths that were hand-verified in three
  // engines, so it is a separate change with its own argument.
  modelUnshare(block);
  for (let node = block; node; node = node.parent) {
    node.source = null;
  }
  return block;
}

// ── Rendering ────────────────────────────────────────────────────────────────
//
// Stage 2's slice 1. Two halves, and the line between them is the line between
// what a suite can check and what only a browser can.
//
// The first half is a **string**: a block's HTML, out of markdown-it's own
// renderer over the block's own tokens. That half needs no DOM at all, which is
// not luck — markdown-it's renderer produces a string, so "every block rendered
// and concatenated is `md.render(file)`" is string equality over the oracle,
// the same move stage 1's slice 1 made when byte-identical fell out of a
// concatenation.
//
// The second half builds the DOM from those strings and stamps each block's id
// on the element it produced. **Nothing in that half can be checked by the Deno
// suite**: tests/dom.mjs has no HTML parser, so a stub could only agree with
// whatever it was told. It is watched in a real browser instead: the render
// verify, switched on under every tests/browser/ spec. During stage 2 it was an
// untracked scratch harness, deleted when the stage closed — docs/REWRITE.md's
// slice 1 says why that was a harness rather than a check page.
//
// **Never a hand-written HTML emitter.** Everything below goes through
// `md.renderer`, for two reasons and the second is the load-bearing one: the
// output is then identical to what the old core's `markdownToHtml` produced,
// which is what kept outline.js's observer, `headingAnchors`, the format bar's
// geometry, the static export's clone and renderers.js reading a DOM that still
// looks the same — and a second renderer would be a second thing free to
// disagree with the parser, which is the mistake `modelInlines` already refuses
// to make by keeping the token on the node.

// The attribute carrying a block's id. `data-`, never `id`: ids are what
// headingAnchors stamps on the static export's clone, and the two must not
// collide.
const MODEL_BLOCK_ATTR = "data-block";

// The mark on a <br> the parser never produced. On the <br> rather than on the
// block, which is the plan's own spelling corrected: <p>foo<br><br></p> is an
// ordinary shape — type, Shift+Enter, and the model holds four characters while
// the DOM holds one break and one filler for the caret to sit on — so the
// parent cannot say which of the two it means. Slice 2's isFillerBreak(node)
// reads this, and a walk that counted both would report every edit after it in
// that block one character out.
const MODEL_FILLER_ATTR = "data-filler";

/**
 * One token, rendered.
 *
 * This is the body of markdown-it's own `Renderer.prototype.render` loop for a
 * single index, and that duplication is deliberate and bounded: what is copied
 * is the **dispatch** — inline children, a registered rule, or the generic
 * `renderToken` — and never any decision about what HTML to produce. Rendering
 * one token at a time is what a block needs, and markdown-it offers no entry
 * point for it.
 *
 * `tokens` is the array the token sits in, not a bare token, because two of
 * markdown-it's rules look at its neighbours: `renderToken` reads the next one
 * to decide whether to break the line after an opening tag, and the previous
 * one to decide whether to open on a new line at all. Hand it a one-token array
 * and both answers change.
 */
function modelRenderToken(md, tokens, idx, env) {
  const token = tokens[idx];
  if (token.type === "inline") return md.renderer.renderInline(token.children, md.options, env);
  const rule = md.renderer.rules[token.type];
  if (rule) return rule(tokens, idx, md.options, env, md.renderer);
  return md.renderer.renderToken(tokens, idx, md.options, env);
}

/**
 * A block's HTML.
 *
 * Three cases, the same three `modelEmitBlock` has one layer down, and for the
 * same reason: a container is its own open and close with its children between,
 * so **a touched child re-renders alone** and its siblings are never re-built.
 * A `gap` renders to nothing and keeps its place in the model while occupying
 * none in the DOM — which is why the block-to-element correspondence cannot be
 * a positional index into `#editor.children`.
 *
 * **`hiddenBefore` is prepended, and it is the one thing this needs that a
 * block's own tokens do not carry.** markdown-it opens a block-level tag on a
 * new line when the token before it is a hidden one — the tight list item
 * `<li>Walk the transect.\n<ol>` — and a slice starting at its own open token
 * cannot see that. Prepending costs nothing, because a hidden token renders to
 * the empty string by markdown-it's own rule: it supplies the context and emits
 * no output, so no rule of markdown-it's is re-derived here. Without it,
 * tests/fixtures/torture.md is the one oracle file whose blocks do not
 * concatenate to `md.render` of itself.
 *
 * No filler is emitted here, and that is what keeps the check exact rather than
 * approximate: `md.render("#\n")` is `<h1></h1>`, so an empty block is
 * parseable and not only editable, and a renderer that filled one in would
 * diverge from `md.render(file)` on any file holding a bare `#`. The filler is
 * the DOM builder's, below, where its only consumer is.
 */
function modelRenderBlock(block, md, env = {}) {
  if (block.kind === "gap") return "";
  const tokens = block.hiddenBefore ? [block.hiddenBefore, ...block.tokens] : block.tokens;
  const first = block.hiddenBefore ? 1 : 0;

  if (block.children) {
    return modelRenderToken(md, tokens, first, env)
      + block.children.map((child) => modelRenderBlock(child, md, env)).join("")
      + modelRenderToken(md, block.tokens, block.tokens.length - 1, env);
  }

  let out = "";
  for (let i = first; i < tokens.length; i++) out += modelRenderToken(md, tokens, i, env);
  return out;
}

/**
 * The whole document's HTML — the blocks in order, and nothing else.
 *
 * Not `prefix` and not the separators: those are source bytes between blocks,
 * and markdown-it renders neither. This is the function the suite compares
 * against `md.render(file)`, and the comparison is exact.
 */
function modelRenderDocument(doc, md, env = {}) {
  return doc.blocks.map((block) => modelRenderBlock(block, md, env)).join("");
}

// ── Rendering: the DOM half ──────────────────────────────────────────────────

/**
 * Whether a block wants a filler <br>, decided from the model rather than by
 * sniffing the HTML back.
 *
 * Two cases, and both are what a `contenteditable` does with a block holding no
 * text: it has no height, takes no caret, and is not there at all — which is
 * why BLANK_DOCUMENT has always been `<p><br></p>`. An empty block is the first
 * case; a block ending in a hard break is the second, since the line after the
 * break is as empty as an empty block is.
 *
 * Only a block with an inline tree can want one. A fence, a rule, a table row
 * and a gap have none, and their content is source rather than text.
 */
function modelNeedsFiller(block) {
  // An empty item is a childless leaf holding nothing but its own marker
  // (slice 1b), so it renders as a bare `<li></li>` with no height and no
  // caret — the same problem an empty paragraph has, one kind along. Slice 4
  // gives it a filler for the same reason, and `modelFillItem` turns it into a
  // container the moment somebody types in it.
  if (block.kind === "item" && !block.children && !block.inlines) return true;
  if (!block.inlines) return false;
  if (!block.inlines.length) return true;
  return block.inlines[block.inlines.length - 1].kind === "hardbreak";
}

function modelFillerBreak(document) {
  const br = document.createElement("br");
  br.setAttribute(MODEL_FILLER_ATTR, "");
  return br;
}

/**
 * The single element a block's rendering produced, or null when it produced
 * anything else.
 *
 * **A block owns an element only when its rendering is exactly one**, ignoring
 * whitespace either side, and that is not always: markdown-it hides a tight
 * list item's paragraph, so it renders to bare text with no element of its own.
 * Such a block has nothing to stamp and nothing to replace, and re-rendering it
 * goes through the nearest ancestor that does own one — its `<li>`, which is
 * cheap.
 *
 * The rule is not a heuristic, it is the definition of what makes a re-render
 * correct: replacing an element with the block's rendering is right exactly
 * when that rendering *is* the element.
 */
function modelOwnedElement(parent, from) {
  let found = null;
  for (let i = from; i < parent.childNodes.length; i++) {
    const node = parent.childNodes[i];
    if (node.nodeType === 1) {
      if (found) return null;
      found = node;
    } else if (node.nodeType !== 3 || node.textContent.trim() !== "") {
      return null;
    }
  }
  return found;
}

/**
 * Build one block's DOM at the end of `parent`, and hand back the nodes it
 * added there.
 *
 * Built a block at a time, into the real parent, rather than as one string
 * assigned to `#editor`. That is what makes the block-to-element map fall out
 * rather than having to be reconstructed — and it is also what gets the
 * fragment parsing context right everywhere for free: an `<li>` is inserted
 * into its `<ul>` and a `<tr>` into its `<tbody>`, where the same markup
 * assigned to a detached `<div>` would be thrown away by the HTML parser.
 *
 * **The rendering is trimmed, so a block's DOM is exactly its own element.**
 * What goes is markdown-it's pretty-printing — the newline after a closing tag,
 * the one between two siblings, and the one `hiddenBefore` puts in front of an
 * opening one. Whitespace between block elements belongs to no block, so
 * leaving it in would mean a re-render either stranding the old copy or adding
 * a second — and, since slice 2, that a container's DOM text would not be its
 * children's, which is what a child's offset inside its owner is measured
 * against.
 *
 * **It is `modelTrimRendering` rather than `trim()`, and that cost a character
 * of the document.** A `trim()` is right exactly while a block's rendering
 * begins and ends with a tag, which is not always: markdown-it hides a tight
 * list item's paragraph, so that block renders as **bare text** and its edges
 * are its own content. Delete the last word of a bullet with Option+Backspace
 * and the model holds the space before it — correctly, since the engine's
 * target range covered the word and not the space — and the trim ate it, in
 * all three engines. Found by hand on 2026-09-21. So the trim keeps back
 * exactly the edge whitespace the block's own text has, which is not a
 * heuristic: it is the invariant `modelVerifyRender` checks, applied where the
 * markup is built instead of being asserted about afterwards.
 */
// Whether a block with an inline tree renders as bare text, with no tag of its
// own around it: markdown-it's hidden paragraph in a tight list item. Every
// other such block opens with a token that renders a tag. A block with no
// opener to ask is treated as bare, which is the trim's older and more careful
// answer.
function modelRendersBare(block) {
  if (!block.inlines) return false;
  const open = block.tokens && block.tokens[0];
  return !open || open.nesting !== 1 || !!open.hidden;
}

/**
 * Strip markdown-it's own edge whitespace from a rendering, and not a character
 * more.
 *
 * `keep` is the block's text as the model holds it, or null for a block whose
 * rendering is its own tags at both ends. Whatever whitespace that text carries
 * at an edge is content and stays; the rest is the parser's pretty-printing and
 * goes. For a hidden tight-item paragraph, whose rendering is bare text, it is
 * exactly a no-op.
 *
 * **The two cases do need telling apart**, which `modelRendersBare` does. Until
 * 2026-11-20 every block with an inline tree passed its text, on the belief
 * that a block wrapped in tags has no edge whitespace — and a paragraph being
 * typed has one after every word. `<p>Over </p>\n` kept its trailing `\n`
 * against the space, outside the `</p>`, as a text node beside the paragraph
 * that no block owns; one more for every word, until the next whole render
 * cleared them. Firefox writes them into a copy's plain text as blank lines.
 *
 * It also settles a second one nobody had hit: a hidden paragraph ending in a
 * hard break renders `a<br>\n`, and that final newline **is** the break's one
 * character by `modelInlineText`'s own rule, so a `trim()` would have lost it
 * the same way.
 */
function modelTrimRendering(html, keep) {
  if (keep === null) return html.trim();
  const keepLead = /^\s*/.exec(keep)[0].length;
  const keepTail = /\s*$/.exec(keep)[0].length;
  const lead = /^\s*/.exec(html)[0].length;
  let out = html.slice(Math.max(0, lead - keepLead));
  const tail = /\s*$/.exec(out)[0].length;
  const cut = Math.max(0, tail - keepTail);
  return cut ? out.slice(0, out.length - cut) : out;
}

function modelBuildBlock(parent, block, md, env) {
  if (block.kind === "gap") return [];
  const from = parent.childNodes.length;

  if (block.children) {
    const tokens = block.hiddenBefore ? [block.hiddenBefore, ...block.tokens] : block.tokens;
    const open = modelRenderToken(md, tokens, block.hiddenBefore ? 1 : 0, env);
    const close = modelRenderToken(md, block.tokens, block.tokens.length - 1, env);
    // Each half trimmed, not the pair: `<ul>\n</ul>\n` trimmed as one string
    // keeps the newline *inside* the tags, as a text node no block owns. That
    // survived slice 1 because nothing counted characters yet; slice 2 counts,
    // and a container's text has to be exactly its children's or a child's
    // offset inside its owner is out by every stray newline before it.
    parent.insertAdjacentHTML("beforeend", open.trim() + close.trim());
  } else {
    parent.insertAdjacentHTML(
      "beforeend",
      modelTrimRendering(modelRenderBlock(block, md, env), modelRendersBare(block) ? modelInlineText(block.inlines) : null),
    );
  }

  // Before the children go in, so a container's own nodes are the wrapper alone.
  const nodes = Array.prototype.slice.call(parent.childNodes, from);
  const el = modelOwnedElement(parent, from);
  if (el) el.setAttribute(MODEL_BLOCK_ATTR, String(block.id));
  // A table was `contenteditable="false"` from stage 2's slice 4 until stage
  // 3's slice 4, its refusal made visible; it is ordinary editable markup now,
  // and each cell owns its `<th>` or `<td>` like any other leaf.

  if (block.children) {
    for (const child of block.children) modelBuildBlock(el || parent, child, md, env);
  } else if (modelNeedsFiller(block)) {
    (el || parent).appendChild(modelFillerBreak(parent.ownerDocument));
  } else if (block.inlines) {
    modelHoldSpaces(el ? [el] : nodes);
    modelPlaceStops(el ? [el] : nodes, parent.ownerDocument);
  }
  return nodes;
}

const MODEL_HELD_SPACE = " ";

/**
 * Draw every space that would collapse as U+00A0, so it has a caret position.
 *
 * `#editor` is `white-space: normal`, and the browser used to keep a typed
 * space visible by writing an NBSP itself. The model core writes instead, so a
 * plain space at a line's end had no position of its own, and Blink and WebKit
 * moved a caret put after it back in front of it — the next keystroke landed
 * before the space, and ` a b ` typed at a paragraph's end came out `ab   `.
 * Found 2026-10-04; docs/REWRITE.md's slice 3 has the measurement.
 *
 * A space collapses when it starts a line, ends one — the block's end or a
 * hard break — or follows another collapsible space. Only the drawing changes:
 * one character for one, so every offset holds, and the model and the file
 * keep a plain space. A U+00A0 the author wrote is already one and is left
 * alone. Newlines count as whitespace for the rule and are never rewritten.
 */
function modelHoldSpaces(roots) {
  let collapsible = true;
  let pending = null; // the last plain space with nothing visible after it yet
  const hold = (at) => {
    if (!at) return;
    const text = at.node.textContent;
    at.node.textContent = text.slice(0, at.index) + MODEL_HELD_SPACE + text.slice(at.index + 1);
  };

  (function walk(nodes) {
    for (const node of nodes) {
      if (node.nodeType === 3) {
        let text = node.textContent;
        let changed = false;
        for (let i = 0; i < text.length; i++) {
          const c = text[i];
          if (c === " ") {
            if (collapsible) {
              text = text.slice(0, i) + MODEL_HELD_SPACE + text.slice(i + 1);
              changed = true;
              collapsible = false;
              pending = null;
            } else {
              collapsible = true;
              pending = { node, index: i };
            }
          } else if (c === "\n" || c === "\t") {
            collapsible = true;
          } else {
            collapsible = false;
            pending = null;
          }
        }
        if (changed) node.textContent = text;
        continue;
      }
      if (node.nodeType !== 1 || modelIsFiller(node)) continue;
      if (node.tagName === "BR") {
        hold(pending);
        pending = null;
        collapsible = true;
        continue;
      }
      if (modelIsAtomNode(node)) {
        collapsible = false;
        pending = null;
        continue;
      }
      walk(node.childNodes);
    }
  })(roots);
  hold(pending);
}

// The same text with every U+00A0 read as a space: how DOM text is compared
// with the model's, since `modelHoldSpaces` draws spaces as U+00A0 and D3
// treats whitespace nobody can see as no difference at all.
function modelSameText(a, b) {
  return a === b || a.replace(/ /g, " ") === b.replace(/ /g, " ");
}

/**
 * Caret stops beside an equation at the edge of a line — slice 7's step 2,
 * measured on `tests/caret-guard-check.html` in Firefox on 2026-10-01.
 *
 * Every typeset equation is uneditable, and Gecko leaves no caret position
 * beside an uneditable inline at a line's edge: after one that ends a line the
 * caret cannot go at all, and before one that starts a line even the keyboard
 * cannot reach. A `<br>` behind gives the first back; a zero-width character in
 * front gives the keyboard the second (the mouse reaches it with no stop at
 * all). The character is wrapped in a marked `<span>` because a bare text node
 * cannot carry the mark, and the mark is what lets every walk below count the
 * stop as nothing — measured that the wrapping does not cost Firefox the
 * position.
 *
 * Here rather than in the renderer, the way the empty-block filler is, so
 * `md.render`'s output stays exactly slice 1's. "A line" is the block's own
 * start or end, or a hard break: markdown-it renders one as `<br>\n`, so an
 * equation after it — whitespace aside — starts a line, and one right before it
 * already has the `<br>` it needs.
 */
function modelPlaceStops(roots, document) {
  const leaves = [];
  (function collect(node) {
    if (node.nodeType === 3) {
      if (node.textContent !== "") leaves.push(node);
      return;
    }
    if (node.nodeType !== 1 || node.hasAttribute(MODEL_FILLER_ATTR)) return;
    if (modelIsAtomNode(node) || node.tagName === "BR") {
      leaves.push(node);
      return;
    }
    for (const child of node.childNodes) collect(child);
  })({ nodeType: 1, hasAttribute: () => false, childNodes: roots });

  // Only whitespace that collapses is blank. A space `modelHoldSpaces` drew as
  // U+00A0 is visible and has a caret position of its own, so an equation with
  // one after it does not end the line — and `trim()` would say it did, since
  // JavaScript counts U+00A0 as whitespace.
  const blank = (leaf) => leaf && leaf.nodeType === 3 && /^[ \t\n\r]*$/.test(leaf.textContent);
  const breakOrNone = (leaf) => !leaf || leaf.nodeType === 1 && leaf.tagName === "BR";

  leaves.forEach((leaf, i) => {
    if (!(leaf.nodeType === 1 && leaf.hasAttribute(MATH_SPAN_ATTR))) return;
    // **The wrapper is uneditable too, not only MathJax's container inside it.**
    // Measured in Firefox on 2026-10-01: with the wrapper editable, a click after
    // an equation that ends a line put the caret *inside* MathJax's output, on a
    // glyph element (`MJX-C`, offset 0), and the model, which reads any position
    // inside an atom as its front edge, typed the letter before the equation.
    // The check page that measured the stops had no wrapper — the uneditable
    // container sat directly in the line — and there the same click worked. The
    // wrapper is an atom to the model, one character never edited inside, so
    // nothing is lost by telling the engine so.
    leaf.setAttribute("contenteditable", "false");
    let before = i - 1;
    while (blank(leaves[before])) before--;
    let after = i + 1;
    while (blank(leaves[after])) after++;

    if (breakOrNone(leaves[before])) {
      const stop = document.createElement("span");
      stop.setAttribute(MODEL_FILLER_ATTR, "");
      stop.appendChild(document.createTextNode("\u200B"));
      leaf.parentNode.insertBefore(stop, leaf);
    }
    if (!leaves[after]) leaf.parentNode.insertBefore(modelFillerBreak(document), leaf.nextSibling);
  });
}

// A node the DOM builder added and the model knows nothing of: the empty-block
// `<br>` and the caret stops above. Every walk between the DOM and the model
// counts one as nothing.
function modelIsFiller(node) {
  return node.nodeType === 1 && node.hasAttribute(MODEL_FILLER_ATTR);
}

/**
 * Take out of a tree everything the DOM builder added for editing — stage 4's
 * slice 2. Every filler goes (the empty block's `<br>`, the zero-width stop in
 * front of an equation and the `<br>` behind one), and every element loses its
 * block id and its `contenteditable`, which here is the equation wrapper's and
 * MathJax's container's `false`. None of it means anything outside the editor,
 * and in a Word file the stop is a real character and the `<br>` a real break.
 *
 * In place, and over `childNodes` rather than a selector, so a suite can drive
 * it on a stub tree.
 */
function modelStripView(root) {
  for (const child of Array.from(root.childNodes)) {
    if (child.nodeType !== 1) continue;
    if (modelIsFiller(child)) {
      root.removeChild(child);
      continue;
    }
    child.removeAttribute(MODEL_BLOCK_ATTR);
    child.removeAttribute("contenteditable");
    modelStripView(child);
  }
  return root;
}

// The editor as an export should see it: a deep clone, with the root's own
// editing attributes and the view above removed. The static export, PDF and
// Word all start here, so nothing the renderer added for editing reaches a file.
//
// **A gap keeps a `<br>`** (TODO 1.12's stage 5, part b): `gaps` is
// `modelGapIds`'s answer, and each paragraph in it is given a plain break in
// place of its filler, so the HTML and the PDF draw it a line tall. Only a gap:
// an empty paragraph the file writes nothing for loses its filler and draws as
// nothing, as before.
function modelExportClone(editorRoot, gaps = null) {
  const clone = editorRoot.cloneNode(true);
  for (const name of ["contenteditable", "spellcheck", "data-exported"]) clone.removeAttribute(name);
  if (gaps) {
    for (const id of gaps) {
      const el = clone.querySelector(`[${MODEL_BLOCK_ATTR}="${id}"]`);
      if (el) el.replaceChildren(el.ownerDocument.createElement("br"));
    }
  }
  return modelStripView(clone);
}

// The element carrying a block's id, or null when that block owns none.
function modelElementFor(root, block) {
  return root.querySelector(`[${MODEL_BLOCK_ATTR}="${block.id}"]`);
}

/**
 * Give each autolink an edit changed the address its text now has, before it is
 * drawn: its address is its text, and the tree would otherwise keep the one it
 * was read with (tasks/autolink-edited-keeps-address.md).
 *
 * It stays an autolink whatever is typed, since a half-typed address is on its
 * way to another (`ann@b.`); while the parser reads none, the last one holds and
 * the save warning says so. Only a part cut off by Enter (`cut`), which nobody
 * is typing, becomes the text it shows where it is no address.
 */
function modelFollowAutolinks(block, md) {
  if (block.source != null) return;
  for (const child of block.children || []) modelFollowAutolinks(child, md);

  const edited = (node) => node.kind === "link" && node.markup === "autolink" && node.children.length &&
    node.children.every((child) => child.kind === "text") && node.children.some((child) => child.raw == null);
  const any = (nodes) => (nodes || []).some((node) => edited(node) || node.cut || any(node.children));
  if (!any(block.inlines)) return;

  modelUnshare(block);
  const follow = (nodes) => {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const node = nodes[i];
      // For this render alone: a half with a mark in it is left as it is, and
      // must not be taken for one just cut when it is typed into later.
      const cut = node.cut;
      node.cut = false;
      if (!edited(node)) {
        if (node.children) follow(node.children);
        continue;
      }
      const raw = node.children.map((child) => child.raw ?? modelAutolinkText(child, md)).join("");
      const read = md.parseInline("<" + raw + ">", {})[0].children;
      if (read.length === 3 && read[0].markup === "autolink") {
        node.token = modelCloneToken(node.token);
        node.token.attrSet("href", read[0].attrGet("href"));
      } else if (cut) {
        // A `%0A` is held as a line break, which no paragraph's text can.
        nodes.splice(i, 1, ...node.children.map((child) =>
          ({ ...child, content: child.content.replace(/[\n\r]/g, " "), raw: null, spelling: null })));
      }
    }
  };
  follow(block.inlines);
  if (block.inline) block.inline.children = modelInlineTokens(block.inlines);
}

/**
 * Build the whole document under `root`.
 *
 * **It tells the outline rather than letting it infer.** `scheduleOutline`
 * skips its debounce on a `childList` record targeting `#editor`, which is the
 * fingerprint of an `editor.innerHTML` assignment — and from slice 4 onward it
 * is also what every Enter in a top-level paragraph produces, so the commonest
 * structural keystroke there is would rebuild the whole sidebar synchronously.
 * A whole-document signal is not a new kind of thing here; the disk-changed
 * check and the file descriptor are the same shape. The guard is for the two
 * bundles that ship no outline.js: the suites, and nothing else today.
 *
 * A document with no blocks at all gets one filler paragraph belonging to no
 * block, which is the empty editor. Whether deleting everything should instead
 * leave the model holding an empty paragraph block is slice 4's, where there is
 * an edit to decide it from.
 */
function modelRender(root, doc, md, selection = null) {
  const env = {};
  root.innerHTML = "";
  for (const block of doc.blocks) modelFollowAutolinks(block, md);
  for (const block of doc.blocks) modelBuildBlock(root, block, md, env);
  if (!root.firstChild) {
    const paragraph = root.ownerDocument.createElement("p");
    paragraph.appendChild(modelFillerBreak(root.ownerDocument));
    root.appendChild(paragraph);
  }
  modelDecorate(root);
  // Applied here, by the render step, because nothing may hold a Range across
  // one: every node the old selection pointed at has just been thrown away.
  if (selection) modelApplySelection(root, selection);
  if (typeof renderOutline === "function") renderOutline();
  if (modelVerifyEnabled) modelVerifyLog(modelVerifyRender(root, doc));
  return root;
}

/**
 * Re-render one block in place, and hand back the element that now stands for
 * it.
 *
 * Climbs to the nearest ancestor owning an element, per `modelOwnedElement`, so
 * a tight list item's paragraph re-renders through its `<li>`. Returns null
 * when nothing in the chain owns one, which the caller has to handle rather
 * than assume away — an `html_block` whose markup has two roots is the shape
 * that gets there.
 *
 * The rebuild happens at the end of the parent and is then moved into place,
 * rather than being parsed anywhere detached: moving nodes already parsed is
 * context-free, where re-parsing them is exactly the thing that loses a `<tr>`.
 */
function modelRerenderBlock(root, block, md, selection = null, env = {}) {
  let owner = block;
  let el = null;
  while (owner && !(el = modelElementFor(root, owner))) owner = owner.parent;
  if (!el) return null;

  modelFollowAutolinks(owner, md);
  const parent = el.parentNode;
  const anchor = el.nextSibling;
  parent.removeChild(el);
  const nodes = modelBuildBlock(parent, owner, md, env);
  for (const node of nodes) parent.insertBefore(node, anchor);
  for (const node of nodes) modelDecorate(node);
  if (selection) modelApplySelection(root, selection);
  return modelElementFor(root, owner);
}

/**
 * Hand what a render just built to MathJax, which typesets over markdown-it's
 * `<span data-math>` — slice 7's step 2. It handed it to Mermaid too, until
 * diagrams were removed on 2026-10-01.
 *
 * **After the build and before the selection**, so the caret is mapped onto the
 * DOM the reader will see. An equation is one atom whether typeset or not, so a
 * caret beside one maps the same either way.
 *
 * Feature-tested, the way `renderOutline` is: `renderers.js` is the app's, and
 * `front/input-check.html` loads the model without it, as does every suite.
 */
function modelDecorate(node) {
  if (node && node.nodeType === 1 && typeof renderAfterModel === "function") renderAfterModel(node);
}

// ── Rendering: the verify ────────────────────────────────────────────────────
//
// The spike's step 6, kept as a permanent assertion rather than as a thing that
// answered its question and retired. After a render, each block's DOM text is
// compared against the text its tree says it holds; a divergence is the exact
// failure this design can have, so it is reported rather than left to be felt.
//
// Off by default — it walks the document — and on in the harness.

let modelVerifyEnabled = false;

function modelVerifySetEnabled(on) {
  modelVerifyEnabled = !!on;
}

/**
 * Every block whose DOM text disagrees with its model text.
 *
 * **Slice 2 made this exact**, where slice 1 had to skip two kinds of block and
 * count the skips. It compares `modelDomText(el)` — which counts an atom as one
 * character, the same as the model does — against `modelBlockText(block)`, so a
 * block holding an image or an equation is *checked* rather than excused. And
 * it checks at every block that owns an element rather than only at leaves, so
 * a block owning none is covered by the container it is inside rather than
 * skipped: a container's text is its children's concatenated, which is the
 * tiling invariant in text space.
 *
 * What is left unmeasured is a block whose content is source rather than text —
 * a fence, a rule, a table row, a gap. `modelBlockText` is empty for those by
 * definition, and their second text space is slice 4's. **A table is the case
 * where that reaches a container**: 1b's floor is the row, because `td_open`
 * carries no `map`, so a table's whole subtree bears no inline tree and its
 * text here is empty while its cells plainly hold some. Skipping it is the same
 * statement slice 4 makes out loud — a table is not editable as text — rather
 * than an exception carved for the verify.
 *
 * The test is *bears any inline tree at all*, not *has empty text*: an edited
 * paragraph really can be empty, and that one is checked.
 */
function modelBearsInlines(block) {
  if (block.inlines) return true;
  return block.children ? block.children.some(modelBearsInlines) : false;
}

function modelVerifyRender(root, doc) {
  const problems = [];
  let compared = 0;

  const walk = (block) => {
    const el = modelElementFor(root, block);
    if (el && modelBearsInlines(block)) {
      const want = modelBlockText(block);
      const got = modelDomText(el);
      compared += 1;
      if (!modelSameText(got, want)) problems.push({ id: block.id, kind: block.kind, want, got });
    }
    if (block.children) block.children.forEach(walk);
  };

  doc.blocks.forEach(walk);
  return { problems, compared };
}

function modelVerifyLog(report) {
  if (report.problems.length) console.warn("[model] render diverged from the model", report.problems);
}

// ── Writing: the verify ──────────────────────────────────────────────────────
//
// The render verify's other half (tasks/write-read-back-check.md, stage 1).
// The screen is drawn from the tree, so it always looks right; what a save
// writes is read back only when the document is next opened. This writes the
// document, reads it back, and compares the two trees, which is the property
// every escaping guard in the emitter exists to keep, asked once for all of
// them rather than one shape at a time.

/**
 * The first leaf of `doc` that `written` does not read back as, or null.
 *
 * `written` is what a save writes unless given: a suite hands it markdown that
 * diverges, so the comparison can be shown to reject one whatever the emitter
 * does today. **Unless given, it is written at `width`, and a caller in the
 * app passes the save's own** — `markdownStyle.wrapWidth`, or hands in what
 * `currentModelMarkdown()` wrote — since a re-wrap is where a save and a write
 * at no width part. Both trees are walked to a sequence of records, one per
 * leaf a reader sees, and the first pair that differs is handed back with both
 * sides and the bytes that were read, and every later pair that differs in
 * `rest`, up to a handful, so a difference a harness knows about cannot hide
 * one after it; where one side runs out its record is null. What each pair
 * holds is `modelWriteDivergence`'s.
 *
 * **The whole document**, because an edit can change how a neighbour reads: a
 * line that becomes a lazy continuation, a definition that makes a `[b]`
 * elsewhere a link. What a record holds is `modelWriteRecords`'s, and what is
 * left out is `modelWriteExempt`'s and `modelWriteContent`'s.
 *
 * It throws where the save throws, on a block the emitter refuses.
 */
function modelVerifyWrite(doc, md, written = undefined, width = 0) {
  const bytes = written === undefined ? modelDocumentMarkdown(doc, md, width) : written;
  const want = modelWriteRecords(doc);
  const got = modelWriteRecords(modelParse(bytes, md));
  const length = Math.max(want.length, got.length);
  const found = [];
  for (let i = 0; i < length; i++) {
    const a = want[i] || null;
    const b = got[i] || null;
    if (a && b && a.key === b.key) continue;
    found.push(modelWriteDivergence(want, a, b, i));
    if (found.length > MODEL_WRITE_MAX_REPORTED) break;
  }
  if (!found.length) return null;
  return { ...found[0], rest: found.slice(1), written: bytes };
}

// How many differing leaves one check reports past the first. A difference
// that moves the leaves out of step makes every one after it differ, and a
// handful is enough to read.
const MODEL_WRITE_MAX_REPORTED = 8;

/**
 * The first leaf `written` does not read back as, for the app's warning
 * (tasks/write-read-back-check.md, stage 4): `{ index, want, got, records }`,
 * where `want` is the tree's record at `index` or null where the file holds a
 * leaf more, `got` the file's, and `records` the tree's whole sequence, so a
 * caller can tell which leaves came before the difference. Null when nothing
 * differs.
 *
 * **Not `modelVerifyWrite`**, which reports by position, stops after a handful
 * and counts a list's spacing: this walks to the first pair alone, since every
 * leaf before it is known to read back right and nothing after it is known at
 * all, and **a paragraph drawn tight and one drawn loose are the same**, since
 * a difference of list spacing alone raises no message (the decision of
 * 2026-12-09). The harness's check is unchanged and still reports one.
 *
 * `pass(want, got)`, where given, may answer true to walk on past a pair: the
 * warning passes one whose message the user closed. It is asked only where
 * the two sequences are in step — the pair in the same container chain, and
 * either the pair after it reading back whole (or both sequences ending), or
 * the two sequences of one length — since past a merge or a split nothing is
 * known.
 */
function modelWriteFirstDifference(doc, md, written, pass = null) {
  const records = modelWriteRecords(doc);
  const got = modelWriteRecords(modelParse(written, md));
  // The key is chain, kind and content joined; a paragraph's kind is the one
  // that carries `:bare`, so this is the key with the spacing taken out. An
  // indented code block cannot hold a blank line at either edge, and losing one
  // is nothing a reader sees, so those go too.
  const spaced = (record) => {
    if (!record) return record;
    const content = record.key.slice(record.chain.length + record.kind.length + 2);
    return record.chain + "\u0003" + record.kind.replace(/:bare$/, "") + "\u0003" +
      (record.kind === "code" ? content.replace(/^([ \t]*\n)+|(\n[ \t]*)+$/g, "") : content);
  };
  const length = Math.max(records.length, got.length);
  for (let index = 0; index < length; index++) {
    const a = records[index] || null;
    const b = got[index] || null;
    if (a && b && spaced(a) === spaced(b)) continue;
    // Every pair before this one matched, so this one starts aligned; what
    // must be ruled out is that it merged or split. The next pair reading back
    // whole shows it did not, as do both sequences ending here; failing that,
    // two sequences of one length with the pair in one chain.
    const after = records[index + 1] || null;
    const gotAfter = got[index + 1] || null;
    const nextWhole = after && gotAfter ? spaced(after) === spaced(gotAfter) : !after && !gotAfter;
    const inStep = a && b && a.chain === b.chain && (nextWhole || records.length === got.length);
    if (inStep && pass && pass(a, b)) continue;
    return { index, want: a, got: b, records };
  }
  return null;
}

/**
 * One differing pair of leaves, as the check reports it. Where the two have
 * the same chain, `at` is the first character they part at and each side
 * carries that character and its tag — marks, link, node — so a difference
 * the characters alone do not show (code become text, a lost mark, a changed
 * address) can be read; `at` is null where the content agrees, which leaves a
 * difference of kind alone, or where the chains differ. A leaf the file has
 * and the model does not is anchored on the model's last leaf, which is where
 * it was written from.
 */
function modelWriteDivergence(want, a, b, index) {
  let at = null;
  if (a && b && a.chain === b.chain) {
    let i = 0;
    const end = Math.max(a.tags.length, b.tags.length, a.text.length, b.text.length);
    while (i < end && a.text[i] === b.text[i] && a.tags[i] === b.tags[i]) i += 1;
    at = i < end || a.key.split("\u0003")[2] !== b.key.split("\u0003")[2] ? i : null;
  }
  const show = (record) => record && {
    chain: record.chain, kind: record.kind, text: record.text, id: record.id,
    ...(at === null ? {} : { char: record.text[at] === undefined ? null : record.text[at], tag: record.tags[at] || null }),
  };
  const anchor = a ? a.id : want.length ? want[want.length - 1].id : null;
  return { index, at, id: anchor, want: show(a), got: show(b) };
}

// A paragraph with nothing a reader sees in it: empty, or only whitespace,
// which the emitter writes as nothing too.
function modelWriteBlank(block) {
  return block.kind === "paragraph" && !!block.inlines && modelWriteContent(block).text === "";
}

// The kinds that hold other blocks. An item is one even as a leaf, which is
// how the parser records an empty item, so that an item whose only paragraph
// is an exempt empty one and an empty item read back are the same record.
const MODEL_WRITE_CONTAINERS = new Set(["list", "item", "quote", "table", "table-head", "table-body", "row"]);

/**
 * A tree as the sequence a reader sees: one record per leaf, each with its
 * container chain, its kind and its content, and `key` the three joined.
 *
 * **Each container in the chain is numbered** in the order it is entered, so
 * two items holding a paragraph each and one item holding two paragraphs give
 * different chains, and a block that slips into its neighbour shifts every
 * number after it. A container with no record under it gives one of its own,
 * so an empty item or quote is still seen.
 *
 * A list says whether it is ordered and where it starts, a heading its level,
 * a cell whether it is a header and how it is aligned, and a paragraph whether
 * it is drawn bare — the tightness of the list it sits in, which a reader sees
 * as the space between items.
 */
function modelWriteRecords(doc) {
  const records = [];
  let count = 0;
  const attrs = (block) => {
    const open = block.tokens && block.tokens[0];
    if (block.kind === "list") {
      return open && open.type === "ordered_list_open" ? `:ordered@${modelOrderedStart(open)}` : ":bullet";
    }
    if (block.kind === "cell") return (block.header ? ":th" : ":td") + (block.align ? `@${block.align}` : "");
    if (block.kind === "heading") return `:${open ? open.tag : "?"}`;
    if (block.kind === "paragraph") return modelRendersBare(block) ? ":bare" : "";
    return "";
  };
  // The container is passed down rather than read off `parent`, which a
  // top-level block does not have.
  (function walk(blocks, chain, container) {
    for (const block of blocks || []) {
      if (block.kind === "gap" || modelWriteExempt(block, blocks, container)) continue;
      if (MODEL_WRITE_CONTAINERS.has(block.kind)) {
        const link = `${block.kind}#${++count}${attrs(block)}`;
        const before = records.length;
        walk(block.children, chain.concat(link), block);
        if (records.length === before) records.push(modelWriteRecord(block, chain.concat(link), "empty", ""));
        continue;
      }
      const { content, text, tags } = modelWriteContent(block);
      records.push(modelWriteRecord(block, chain, block.kind + attrs(block), content, text, tags));
    }
  })(doc.blocks, [], null);
  return records;
}

function modelWriteRecord(block, chain, kind, content, text = content, tags = []) {
  const joined = chain.join(" > ");
  return { id: block.id, chain: joined, kind, text, tags, key: joined + "\u0003" + kind + "\u0003" + content };
}

/**
 * Whether an empty paragraph is one the file cannot hold, and so not compared
 * (the task's second decision), and one holding only whitespace with it.
 * Judged by position, never by asking the
 * joiner, and the position is read off the nearest enclosing container: in a
 * list item, anywhere; at the top level or in a quote, first or last among
 * what that container shows — gaps and other empty paragraphs not counting.
 * One between two blocks there is a gap a save writes as a blank line (D20),
 * and is compared.
 */
function modelWriteExempt(block, siblings, container) {
  if (!modelWriteBlank(block)) return false;
  if (container && container.kind === "item") return true;
  const shown = (other) => other.kind !== "gap" && !modelWriteBlank(other);
  const at = siblings.indexOf(block);
  return !siblings.slice(0, at).some(shown) || !siblings.slice(at + 1).some(shown);
}

/**
 * What a leaf shows, as one string to compare and one to read.
 *
 * **An inline tree** is read character by character: the character, the marks
 * over it, the address it links to, and the kind of node it is in — so text
 * that stops being code, or an equation that becomes its own `$x$`, differs
 * even where the characters agree. An atom adds what it draws: an equation's
 * TeX, an image's alt and address. The format, link, code, image and equation
 * commands are judged by the same string (`modelInlineSignature`).
 *
 * **Whitespace nobody can see is no difference (D3).** A soft break is a
 * space, the spaces beside one go with it — a re-wrapped paragraph is the same
 * paragraph — and whitespace at a leaf's two edges, which the parser trims, is
 * dropped, as the parser drops it: a space at a block's edge is one the file
 * cannot hold (D91), and every word typed ends in one until the next. A hard
 * break is seen, and kept, but not the spaces beside it; nor is bold or italic
 * over a space. Whitespace inside a code span is kept. A link's or an
 * image's title, drawn only as a tooltip, is not compared.
 *
 * **A leaf whose content is source** — a fence, an indented code block, an
 * HTML block, front matter — is its parser token's content, and a fence its
 * info string too. A rule has no content but its kind.
 */
const MODEL_WRITE_MARK_LETTER = { strong: "b", em: "i", strike: "s" };

function modelWriteContent(block) {
  if (!block.inlines) {
    const token = (block.tokens || []).find((t) => t.nesting === 0 && t.type !== "inline");
    // Without the newline that ends it, which a fence cut off by the end of the
    // file has not got and no one sees.
    const content = token ? (token.info ? token.info + "\u0001" : "") + token.content.replace(/\n$/, "") : "";
    return { content, text: content, tags: [] };
  }
  const chars = [];
  (function walk(list, marks, href) {
    for (const node of (list || []).flatMap(modelClearEdges)) {
      if (node.children) {
        // A set, not a nesting order: `***a***` reads back as em in strong
        // whatever order the tree holds them in, and a mark inside the same
        // mark draws nothing more.
        const own = MODEL_MARK_KINDS.has(node.kind) ? [...new Set(marks + MODEL_WRITE_MARK_LETTER[node.kind])].sort().join("") : marks;
        const to = node.kind === "link" ? (node.token && node.token.attrGet("href")) || "" : href;
        walk(node.children, own, to);
        continue;
      }
      // An atom's whitespace is no one's to see: TeX reads a run of it as one
      // space, and an image's alt text is not drawn.
      const squeeze = (text) => String(text || "").replace(/\s+/g, " ").trim();
      let kind = node.kind;
      if (node.kind === "math") kind += `(${node.markup || ""}${squeeze(node.content)})`;
      if (node.kind === "image") {
        // An image just put in holds its description plain, and one read from a
        // file as it is spelt, with the escapes the plain one is written with.
        const alt = node.raw == null ? node.content : node.content.replace(/\\([!-/:-@[-`{-~])/g, "$1");
        kind += `(${squeeze(alt)}|${(node.token && node.token.attrGet("src")) || ""})`;
      }
      for (const ch of modelInlineText([node])) {
        const c = ch === "\u00A0" ? " " : ch;
        // Bold or italic over a space draws nothing a reader can tell from
        // the plain space beside it, and the emitter writes one at a mark's
        // edge outside the mark on purpose (D84); a strike through it shows.
        const blankChar = node.kind === "softbreak" || (node.kind === "text" && /^[ \t]$/.test(c));
        const seen = blankChar ? marks.replace(/[bi]/g, "") : marks;
        chars.push({ ch: c, tag: `${seen}|${href === null ? "" : href}|${kind}` });
      }
    }
  })(block.inlines, "", null);
  const blank = (c) => c && c.tag.endsWith("|text") && /^[ \t]$/.test(c.ch);
  const kept = [];
  let afterBreak = false;
  for (const c of chars) {
    // Spaces on either side of a line end are not seen, and the parser drops them.
    if (/\|(soft|hard)break$/.test(c.tag)) {
      while (blank(kept[kept.length - 1])) kept.pop();
      kept.push(c.tag.endsWith("|softbreak") ? { ch: " ", tag: c.tag.replace(/softbreak$/, "text") } : c);
      afterBreak = true;
      continue;
    }
    if (afterBreak && blank(c)) continue;
    afterBreak = false;
    kept.push(c);
  }
  const edge = (c) => c && /^[ \t\n]$/.test(c.ch) && /\|(text|hardbreak)$/.test(c.tag);
  while (edge(kept[0])) kept.shift();
  while (edge(kept[kept.length - 1])) kept.pop();
  const text = kept.map((c) => c.ch).join("");
  return { content: kept.map((c) => c.ch + "\u0001" + c.tag).join("\u0002"), text, tags: kept.map((c) => c.tag) };
}

// ── The open document ────────────────────────────────────────────────────────
//
// One document is on screen at a time, held here. Stage 4's slice 3 made the
// rest per-tab: a tab switch parks this pointer's document on the outgoing tab
// (modelParkDocument) and renders the incoming tab's back from its own record,
// with no parse, and a tab restored from a page load parses its stored
// markdown once.

let modelDocument = null;

function modelCurrentDocument() {
  return modelDocument;
}

function modelLoad(root, markdown, md) {
  modelDocument = modelParse(markdown, md);
  // Every document ends somewhere the caret can go — see modelEnsureBlock. It
  // is here rather than in `modelParse` because it is about editing rather than
  // about the file: a document parsed to be serialised has no caret in it, and
  // the `model` suite's oracle must come back exactly as it went in.
  modelEnsureBlock(modelDocument, md);
  modelRender(root, modelDocument, md);
  return modelDocument;
}

// ── Selection ────────────────────────────────────────────────────────────────
//
// Stage 2's slice 2: `(block, offset)` to a DOM position and back. Slice 2 of
// stage 1 built the model half on purpose — `modelInlineText`,
// `modelInlineOffset`, `modelInlineAt` — with `undo.js`'s boundary rule kept
// deliberately so this ports the caret behaviour rather than re-deciding it.
// What is here is the DOM walk, which is `undoTextOffset` / `undoLocateOffset`
// over a smaller root, plus the two things that walk does not have to know
// about: atoms, and a block with no element of its own.
//
// **Nothing holds a `Range` across a render.** Every model edit records the
// selection it means to leave in model coordinates and the render step applies
// it — `modelRender` and `modelRerenderBlock` both take one. A `getSelection()`
// cached across a re-render points at nodes that no longer exist, and it breaks
// silently, which is why the rule is stated rather than left to be inferred.

/**
 * Whether a DOM node stands for one character rather than for its own text.
 *
 * **This is the DOM half of `MODEL_ATOM_KINDS` and the two have to agree**, or
 * the two directions disagree by exactly the length of some TeX. An image is
 * `<img>`, which contributes nothing to `textContent` and one character here.
 * An equation is `<span data-math>`, which markdown-parser.js emits for the
 * mapping's sake — see the comment there. Before MathJax runs it holds the
 * source text; after, it holds an `<mjx-container>` of glyphs; it is one
 * character throughout, which is the whole reason it exists.
 *
 * A `<br>` is deliberately not here. Measured 2026-09-20: markdown-it renders a
 * hard break as `<br>\n`, so the newline is the text node *after* it and the
 * `<br>` itself is zero characters — which is what `undoTextOffset` has always
 * counted. The filler `<br>` slice 1 renders is zero characters for the same
 * reason, so the two cannot be confused and there is nothing to tell apart.
 */
function modelIsAtomNode(node) {
  return node.nodeType === 1 && (node.tagName === "IMG" || node.hasAttribute(MATH_SPAN_ATTR));
}

// A DOM subtree's text in the model's offset space: an atom is one `￼`
// and is never descended into, and everything else is its own characters. This
// is `modelInlineText` read off the DOM instead of off the tree, and the render
// verify is the two of them compared.
function modelDomText(node) {
  if (node.nodeType === 3) return node.textContent;
  if (modelIsFiller(node)) return "";
  if (modelIsAtomNode(node)) return MODEL_ATOM;
  let out = "";
  for (const child of node.childNodes) out += modelDomText(child);
  return out;
}

/**
 * A DOM position inside `root`, as an offset into `modelDomText(root)`.
 *
 * `undoTextOffset` with two additions: an atom counts one and is not descended
 * into, and a position *inside* an atom is not a position the model has, so it
 * clamps to one of the atom's own edges.
 *
 * **Which edge is `bias`, and it is not a detail.** An equation renders as a
 * span with text or MathJax markup inside it, and a browser normalising a
 * selection will happily put an endpoint in there — so a user who selects an
 * equation and types over it hands us a range whose *end* is inside the atom.
 * Clamp that to the atom's start, as the start of a range rightly clamps, and
 * the range comes back collapsed: measured 2026-09-20 on the check page, where
 * typing over a selected equation inserted beside it and left it standing.
 * So a start biases to the atom's start and an end to its end, and a selection
 * covering an atom goes on covering it.
 *
 * Null when the node is not under `root`, the way `undoTextOffset` does it, so
 * a caller holding a stale node hears about it instead of being handed a 0.
 */
function modelDomOffset(root, node, offset, bias = -1) {
  let total = 0;
  let found = false;

  (function walk(current) {
    if (found) return;
    if (current === node) {
      if (current.nodeType === 3) total += offset;
      else if (modelIsFiller(current)) {
        // A stop is nothing to the model: any offset on it is where it stands.
      } else if (modelIsAtomNode(current)) {
        // **The atom itself as the container**: offset 0 is its front edge and
        // its last child offset its back edge, so the two ends of a range that
        // covers it name the two sides. Firefox describes a Backspace after an
        // equation exactly this way, (span, 0) to (span, 1), and while both
        // ends counted as the front the deletion was zero-wide: nothing went
        // and the caret jumped before the equation. Measured by hand on
        // 2026-10-01. Strictly between, the position is inside the atom and
        // clamps the way the case below does.
        const last = current.childNodes.length;
        if (offset >= last && last > 0) total += 1;
        else if (offset > 0 && bias > 0) total += 1;
      } else {
        // An element container: `offset` counts child nodes, not characters.
        const children = current.childNodes;
        for (let i = 0; i < offset && i < children.length; i++) total += modelDomText(children[i]).length;
      }
      found = true;
      return;
    }
    if (current.nodeType === 3) {
      total += current.textContent.length;
      return;
    }
    // A caret stop is nothing to the model, so a position inside one is the
    // position where the stop stands.
    if (modelIsFiller(current)) {
      if (current.contains(node)) found = true;
      return;
    }
    if (modelIsAtomNode(current)) {
      // A position under an atom is not one the model can name — a caret is
      // never half-way through an equation — so it clamps to whichever edge
      // the caller is asking about.
      if (current.contains(node)) {
        if (bias > 0) total += 1;
        found = true;
        return;
      }
      total += 1;
      return;
    }
    for (const child of current.childNodes) {
      walk(child);
      if (found) return;
    }
  })(root);

  return found ? total : null;
}

/**
 * The DOM position an offset into `modelDomText(root)` names.
 *
 * `undoLocateOffset` with the same two additions, and its boundary rule kept
 * exactly: **a position at a boundary belongs to the node that ends there**
 * (`remaining <= length`), and past the end clamps to the last position rather
 * than returning nothing. `modelInlineAt` was written to that rule in stage 1
 * so the two agree without either having to know about the other.
 *
 * An atom is addressed from its parent — `{node: parent, offset: index}` before
 * it and `index + 1` after — because there is no text node to land in. That is
 * the one shape this returns that `undoLocateOffset` never does, and a caller
 * building a `Range` needs no special case for it: both forms are valid
 * container positions.
 *
 * A block holding no text at all — the empty one slice 1 renders as
 * `<p><br data-filler></p>` — has no text node to offer, so this answers with
 * the root itself at offset 0, which is where a caret in an empty paragraph
 * goes.
 */
function modelDomLocate(root, offset) {
  let remaining = Math.max(0, offset);
  let result = null;
  let last = null;

  (function walk(current) {
    if (result) return;
    if (modelIsFiller(current)) {
      // A caret that belongs where a start stop stands goes *inside* it, after
      // its character: that is the one place there Firefox will draw a caret.
      if (remaining === 0 && current.firstChild) result = { node: current.firstChild, offset: current.firstChild.textContent.length };
      return;
    }
    if (current.nodeType === 3) {
      const length = current.textContent.length;
      last = { node: current, offset: length };
      if (remaining <= length) result = { node: current, offset: remaining };
      else remaining -= length;
      return;
    }
    if (modelIsAtomNode(current)) {
      const parent = current.parentNode;
      const index = Array.prototype.indexOf.call(parent.childNodes, current);
      last = { node: parent, offset: index + 1 };
      if (remaining === 0) result = { node: parent, offset: index };
      else if (remaining <= 1) result = last;
      else remaining -= 1;
      return;
    }
    for (const child of current.childNodes) {
      walk(child);
      if (result) return;
    }
  })(root);

  return result || last || { node: root, offset: 0 };
}

/**
 * A block's own text, in the model's offset space.
 *
 * A leaf's is its inline tree's. **A container's is its children's,
 * concatenated** — which is the tiling invariant one more level down, in text
 * rather than in bytes, and it is what makes the next function possible. A leaf
 * with no inline tree at all (a fence, a rule, a table row, a gap) has no text
 * in this space: its content is source and is edited as source, which is slice
 * 4's second text space and not this one.
 */
function modelBlockText(block) {
  if (block.inlines) return modelInlineText(block.inlines);
  if (block.children) return block.children.map(modelBlockText).join("");
  return "";
}

/**
 * The element a block's positions are measured in, and how far into that
 * element the block's own text starts.
 *
 * **Not every block owns an element.** markdown-it hides a tight list item's
 * paragraph, so it renders as bare text inside its `<li>` with nothing to stamp
 * `data-block` on — and since most of this repo's documents are tight lists,
 * "the caret cannot go there" would not be an edge case. So such a block is
 * addressed through the nearest ancestor that does own one, shifted by the text
 * of the siblings in front of it, which is exactly what `modelBlockText` makes
 * available.
 *
 * Returns null when nothing in the chain owns an element — an `html_block`
 * whose markup has two roots gets there — rather than guessing at a root.
 */
function modelBlockAnchor(root, block) {
  let shift = 0;
  for (let node = block; node; node = node.parent) {
    const el = modelElementFor(root, node);
    if (el) return { el, shift };
    const siblings = node.parent && node.parent.children;
    if (!siblings) return null;
    for (const sibling of siblings) {
      if (sibling === node) break;
      shift += modelBlockText(sibling).length;
    }
  }
  return null;
}

// `(block, offset)` to a DOM position. Null when the block is not on screen.
function modelDomPosition(root, block, offset) {
  const anchor = modelBlockAnchor(root, block);
  if (!anchor) return null;
  return modelDomLocate(anchor.el, anchor.shift + Math.max(0, offset));
}

/**
 * A DOM position back to `(block, offset)`.
 *
 * Walks down from the innermost stamped element the position is inside, then
 * down the model with it: a container's text is its children's, so the offset
 * picks a child by subtracting the ones before it. The boundary rule is the
 * same one going down as coming up — a position at a child's end belongs to
 * that child rather than to the start of the next — so a caret at the end of a
 * tight item's paragraph does not report as the start of the nested list
 * underneath it.
 *
 * Null when the position is not inside any block the document owns, which is a
 * caller's problem to handle rather than this one's to paper over.
 */
function modelDomBlockAt(root, doc, node, offset, bias = -1) {
  let el = node.nodeType === 1 ? node : node.parentNode;
  while (el && el !== root && !el.hasAttribute(MODEL_BLOCK_ATTR)) el = el.parentNode;
  if (!el || el === root || !el.hasAttribute(MODEL_BLOCK_ATTR)) return null;

  const id = el.getAttribute(MODEL_BLOCK_ATTR);
  let block = null;
  (function find(list) {
    for (const candidate of list) {
      if (block) return;
      if (String(candidate.id) === id) { block = candidate; return; }
      if (candidate.children) find(candidate.children);
    }
  })(doc.blocks);
  if (!block) return null;

  let remaining = modelDomOffset(el, node, offset, bias);
  if (remaining === null) return null;

  while (block.children) {
    let next = null;
    for (const child of block.children) {
      const length = modelBlockText(child).length;
      if (remaining <= length) { next = child; break; }
      remaining -= length;
    }
    if (!next) return { block, offset: remaining };
    block = next;
  }
  return { block, offset: remaining };
}

// ── Selection: the browser's ─────────────────────────────────────────────────

// Put the caret, or a range, where the model says. A collapsed selection is one
// position; `to` extends it. Returns whether it could be placed.
function modelApplySelection(root, selection) {
  if (!selection || !selection.block) return false;
  const from = modelDomPosition(root, selection.block, selection.offset);
  if (!from) return false;
  const to = selection.to ? modelDomPosition(root, selection.to.block, selection.to.offset) : from;
  if (!to) return false;

  const range = root.ownerDocument.createRange();
  range.setStart(from.node, from.offset);
  range.setEnd(to.node, to.offset);
  const live = root.ownerDocument.defaultView.getSelection();
  live.removeAllRanges();
  live.addRange(range);
  return true;
}

// And the way back: what the browser's selection is, in model coordinates.
// Null when there is none, or when it is not inside this document.
function modelReadSelection(root, doc) {
  const live = root.ownerDocument.defaultView.getSelection();
  if (!live || !live.rangeCount) return null;
  const range = live.getRangeAt(0);
  if (!root.contains(range.startContainer)) return null;
  const from = modelDomBlockAt(root, doc, range.startContainer, range.startOffset, -1);
  if (!from) return null;
  if (range.collapsed) return from;
  const to = modelDomBlockAt(root, doc, range.endContainer, range.endOffset, 1);
  return to ? { ...from, to } : from;
}

// ── Editing the inline tree ──────────────────────────────────────────────────
//
// Stage 2's slice 3, and the plan is right that it is the real work: stage 1
// only ever *read* this tree. It can be walked, measured, located in and
// emitted from, and until now there was no way to change it.
//
// **The contract a mutation has to keep is already written down, in
// `modelInlineSource`**: every leaf emits `node.raw ?? <rebuilt from content>`,
// so `raw` is the author's exact bytes and the fallback is what the model would
// write itself. An edit therefore sets `content` and **clears `raw`** — which is
// `modelTouch`'s rule one level down, and means exactly the same thing: these
// bytes no longer describe this content. Nothing else has to be kept in step,
// because nothing else is read on the way out.

const MODEL_NBSP = /[ ]/g;

/**
 * What the model accepts as typed text.
 *
 * U+00A0 is normalised **here, once, at the boundary**, which is TODO 1.4
 * closed by construction rather than by the caret-preserving text-node rewrite
 * that item describes. The other half of 1.4 goes more quietly still: the
 * browser rewriting a trailing space to an NBSP behind our back cannot happen
 * when the browser is not the one writing. D3 in docs/DECISIONS.md is why
 * whitespace nobody can see is not fidelity worth keeping.
 */
function modelNormaliseTyped(text) {
  return String(text == null ? "" : text).replace(MODEL_NBSP, " ");
}

// Every leaf in an inline tree with the span it occupies and the array holding
// it. The array rather than an index, because an index goes stale the moment
// anything is spliced out and the list is what a splice needs anyway.
function modelInlineLeafSpans(nodes) {
  const spans = [];
  let offset = 0;
  (function walk(list, path) {
    for (const node of list) {
      if (node.children) {
        walk(node.children, path.concat(node));
        continue;
      }
      const length = modelInlineText([node]).length;
      spans.push({ node, list, start: offset, end: offset + length, path });
      offset += length;
    }
  })(nodes || [], []);
  return spans;
}

// A leaf the model wrote rather than the parser. No token and no `raw`: the
// emitter escapes `content` itself, which is the whole point of the `??`.
function modelTextNode(content) {
  return { kind: "text", content, raw: null, markup: "", children: null, token: null, closeToken: null };
}

/**
 * The inline tree back to a token list — `modelInlines`'s fold, run backwards.
 *
 * **This is what makes an edited block render.** `modelRenderBlock` goes
 * through markdown-it's own renderer over the block's tokens, which is the rule
 * that keeps the output identical to what the app produces today; an edit,
 * though, changes the *tree*, and until slice 3 nothing put the two back in
 * step. Found on 2026-09-20 by the check page's own divergence line, on the
 * first character ever typed into the model core: the model held the new text
 * and the DOM still showed the old, because the tokens had not moved.
 *
 * **Re-parsing was the other candidate and it is worse.** Emitting the block's
 * inline source and handing it back to `md.parseInline` would keep one source
 * of truth and needs no code at all — but the source of a reference link is
 * `[text][label]`, and resolving that needs the whole document's definitions in
 * the parser's env. Get it wrong, or hand over an empty env, and the first
 * keystroke in a paragraph turns every reference link in it into literal text.
 * The tokens are already on the nodes, kept there since slice 2 precisely so
 * that a link's href and `data-ref-label` never have to be re-derived, so
 * using them is the cheaper and the safer answer.
 *
 * A token is synthesised for the kinds an edit can change the content of, and
 * for a leaf the model itself created. Everything else is handed back the
 * parser's own token untouched — which is the same rule the tree follows, one
 * layer along.
 *
 * **A break the model created has no token, and dropping it was a real bug.**
 * Found in Gecko on 2026-09-21, by a human at `front/input-check.html` and by
 * nothing else: `modelInsertBreak` builds a `hardbreak` node with `token: null`
 * — correctly, since there is no parse behind it — and the `else if
 * (node.token)` below then left it out of the token list altogether. The
 * *markdown* was right, because `modelEmitLeaf` composes from the tree and the
 * node carries its own `raw`; the **rendering** is what goes through
 * markdown-it, so Shift+Enter put a newline in the model and no `<br>` on
 * screen. That is precisely the divergence `modelVerifyRender` exists to
 * report, and the suite could not see it — it measured the emitted bytes,
 * where the node is fine.
 *
 * markdown-it's own `hardbreak` and `softbreak` rules read nothing off the
 * token but its type, so a bare `{ type }` is the whole of what they need.
 */
function modelInlineTokens(nodes, out = []) {
  modelDropHangs(nodes);
  for (const node of (nodes || []).flatMap(modelClearEdges)) {
    if (node.children) {
      if (node.token) out.push(node.token);
      modelInlineTokens(node.children, out);
      if (node.closeToken) out.push(node.closeToken);
      continue;
    }
    if (node.kind === "text") out.push({ type: "text", content: node.content });
    else if (node.kind === "code-span") out.push({ type: "code_inline", content: node.content, markup: node.markup });
    else if (node.token) out.push(node.token);
    else if (node.kind === "hardbreak" || node.kind === "softbreak") out.push({ type: node.kind, content: "" });
    // **Anything else with no token is a crash rather than a disappearance.**
    // An atom is the case: an image's rendering is its `src`, its alt and its
    // title, and an equation's is its delimiters and its TeX — all of which
    // live on the parser's token, which is why slice 2 kept the token on the
    // node instead of re-deriving them. So there is no honest way to
    // synthesise one here, and a command that wants to *create* an image or an
    // equation has to get its token from the parser (`md.parseInline`) rather
    // than hand-build one. That rule is for slices 5 and 7; until then this is
    // unreachable. It throws because the alternative is what the hard break
    // just did — the model holds a node, the screen does not show it, and the
    // only thing that notices is a divergence line in front of a human.
    else throw new Error(`inline ${node.kind} node with no token to render from`);
  }
  return out;
}

/**
 * Every leaf of an inline tree that stands for something on screen.
 *
 * The companion to `modelInlineTokens`, and it exists so the suite can assert
 * the one thing that check cannot assert about itself: **no leaf is silently
 * dropped on the way to the renderer**. A leaf with no token and no synthesis
 * disappears, the model goes on holding it, and the only thing that notices is
 * `modelVerifyRender` in front of a human.
 *
 * Empty text leaves are excluded, because the fold drops those on purpose and
 * always has — they hold no bytes and no position.
 */
function modelInlineLeaves(nodes, out = []) {
  for (const node of nodes || []) {
    if (node.children) modelInlineLeaves(node.children, out);
    else if (!(node.kind === "text" && node.content === "")) out.push(node);
  }
  return out;
}

// Drop what an edit emptied: a leaf with no text left, and then any mark whose
// children have all gone. Leaves rather than marks first, and repeatedly,
// because emptying the last leaf inside nested marks empties both of them.
function modelInlinePrune(nodes) {
  for (let i = nodes.length - 1; i >= 0; i--) {
    const node = nodes[i];
    if (node.children) {
      modelInlinePrune(node.children);
      if (!node.children.length) nodes.splice(i, 1);
      continue;
    }
    // Only the kinds whose text *is* their content can be emptied. A break and
    // an atom have no content to lose, and an empty one is not a thing.
    if ((node.kind === "text" || node.kind === "code-span") && node.content === "") nodes.splice(i, 1);
  }
}

// The code span a selection `[start, end)` lies in, when the selection holds
// no other content: every other leaf it touches is text in the same list as
// the span, so under the same marks, and only whitespace of that text is
// selected. Null otherwise — whitespace outside a mark around the span is not
// the span's, and deleting it would leave the mark's delimiter against a word.
function modelSpliceCodeTarget(nodes, start, end) {
  let code = null;
  const texts = [];
  for (const span of modelInlineLeafSpans(nodes)) {
    if (span.end <= start || span.start >= end) continue;
    const node = span.node;
    if (node.kind === "code-span") {
      if (code) return null;
      code = span;
      continue;
    }
    if (node.kind !== "text") return null;
    if (node.content.slice(Math.max(0, start - span.start), Math.max(0, end - span.start)).trim()) return null;
    texts.push(span);
  }
  if (!code || texts.some((span) => span.list !== code.list)) return null;
  return code.node;
}

/**
 * Replace `[from, to)` in a block's inline tree with `text`, and hand back the
 * offset the caret lands on.
 *
 * Returns null for a block with no inline tree — a fence, a rule, a table row,
 * a gap — whose content *is* source and whose second text space is slice 4's.
 * A caller that gets null has to refuse rather than fall through, which is why
 * it is a null and not a 0.
 *
 * **An atom is all or nothing.** An image and an equation are one character
 * each, so a range can only cover one whole or not at all — there is no partial
 * overlap to define, which is the offset space paying for itself.
 *
 * **Text typed at a mark's edge goes inside when the caret was inside**, which
 * was decided on 2026-09-19 and needs no code of its own: `modelInlineAt`'s
 * boundary rule already says a position belongs to the node that *ends* there,
 * so the caret after `**bold**` is inside the mark and the one before it is
 * not. Typing continues the bold in the first case and does not in the second,
 * which is what every editor people arrive from does. The rule that ships is
 * the rule stage 1 wrote for the caret, reused rather than restated.
 */
function modelInlineSplice(block, from, to, text) {
  modelUnshare(block);
  if (!block.inlines) return null;
  const typed = modelNormaliseTyped(text);
  const length = modelInlineText(block.inlines).length;
  const start = Math.max(0, Math.min(from, length));
  const end = Math.max(start, Math.min(to, length));

  // Text typed over a selection inside one code span — the whole word, or
  // part of it, with nothing else selected but whitespace — goes into the
  // span, the way text typed over a bold word stays bold. Removed whole and
  // typed beside, it lost its code (tasks/code-span-typed-over.md).
  // Whitespace alone typed over a code word is not code, as a mark never
  // starts with a space: it goes the plain way, as over a bold word.
  const code = start !== end && typed.trim() ? modelSpliceCodeTarget(block.inlines, start, end) : null;

  if (start !== end) {
    // In reverse, so a splice cannot move a span this loop has still to reach.
    for (const span of modelInlineLeafSpans(block.inlines).reverse()) {
      if (span.end <= start || span.start >= end) continue;
      const node = span.node;
      if (node === code) {
        const before = node.content;
        const head = before.slice(0, Math.max(0, start - span.start));
        const tail = before.slice(Math.max(0, end - span.start));
        node.content = head + typed + tail;
        node.raw = null;
        modelRebaseEntities(node, before, head.length, before.length - tail.length, typed.length);
        continue;
      }
      const covered = span.start >= start && span.end <= end;
      if (covered || !(node.kind === "text" || node.kind === "code-span")) {
        const at = span.list.indexOf(node);
        if (at >= 0) span.list.splice(at, 1);
        continue;
      }
      const before = node.content;
      const head = before.slice(0, Math.max(0, start - span.start));
      const tail = before.slice(Math.max(0, end - span.start));
      node.content = head + tail;
      node.raw = null;
      modelRebaseEntities(node, before, head.length, before.length - tail.length, 0);
    }
    modelInlinePrune(block.inlines);
  }

  if (typed && !code) {
    const at = modelInlineAt(block.inlines, start);
    const node = at.node;
    if (node && (node.kind === "text" || node.kind === "code-span")) {
      const before = node.content;
      node.content = before.slice(0, at.offset) + typed + before.slice(at.offset);
      node.raw = null;
      modelRebaseEntities(node, before, at.offset, at.offset, typed.length);
    } else if (node) {
      // A break or an atom: there is no content to land in, so a new leaf goes
      // beside it, in the list that holds it so it carries the same marks.
      const span = modelInlineLeafSpans(block.inlines).find((candidate) => candidate.node === node);
      const list = span ? span.list : block.inlines;
      const index = list.indexOf(node);
      list.splice(index < 0 ? list.length : index + (at.offset > 0 ? 1 : 0), 0, modelTextNode(typed));
    } else {
      // An empty block. The tree is the empty array the fold leaves behind.
      block.inlines.push(modelTextNode(typed));
    }
  }

  // The tokens the renderer walks, rebuilt from the tree it does not. Without
  // this the model changes and the DOM does not, which is the one failure the
  // render verify exists to catch — and did, on the first keystroke.
  //
  // `block.inline.content` is deliberately left alone: it is the parser's
  // record of what it was handed, read at parse time by the fold and by the
  // affix checks and by nothing afterwards. `modelEmitLeaf` composes from the
  // tree, not from it.
  if (block.inline) block.inline.children = modelInlineTokens(block.inlines);

  modelTouch(block);
  return start + typed.length;
}

// ── Equations by typing ──────────────────────────────────────────────────────
//
// Slice 7's step 10, on probation (docs/REWRITE.md says what that means and
// where the tripwire is). Typed text is literal by design, so a typed `$x^2$`
// stays text until something turns it into an equation, and these three are
// that something: find a span the parser would read as maths, convert it, and
// turn an equation back into its source for editing. When to call them is the
// input layer's; what they do is pure model work, so the suite drives them.

/**
 * Every span in a block's literal text that the parser would read as maths,
 * in block offsets: `{ start, end, source }`.
 *
 * **The parser's own function decides**, `mathSpan` in markdown-parser.js, so
 * typing and reopening cannot disagree — `$5 and $10` stays prose by the two
 * rules it always has. It is asked the way the inline parser asks it: at every
 * `$` a scan reaches, with a backslash taking the character after it out of
 * play, and a found span skipped whole.
 *
 * The scan runs over **runs of adjacent text leaves in one list**, never
 * across a mark, a break, a code span or an atom. A span that straddles a mark
 * is not one the author typed as an equation, and the parser would not see one
 * there either, since the emitter escapes a `$` in literal text.
 */
function modelMathCandidates(block) {
  if (!block || !block.inlines) return [];
  const found = [];
  const spans = modelInlineLeafSpans(block.inlines);
  let i = 0;
  while (i < spans.length) {
    if (spans[i].node.kind !== "text") { i++; continue; }
    let j = i;
    let text = spans[i].node.content;
    while (j + 1 < spans.length && spans[j + 1].node.kind === "text" &&
           spans[j + 1].list === spans[i].list && spans[j + 1].start === spans[j].end) {
      j++;
      text += spans[j].node.content;
    }
    const base = spans[i].start;
    for (let pos = 0; pos < text.length;) {
      if (text[pos] === "\\") { pos += 2; continue; }
      // Literal text: a backtick here is a character, not a code delimiter.
      const span = text[pos] === "$" ? mathSpan(text, pos, true) : null;
      if (!span) { pos++; continue; }
      found.push({ start: base + pos, end: base + span.end, source: text.slice(pos, span.end) });
      pos = span.end;
    }
    i = j + 1;
  }
  return found;
}

/**
 * Turn `[start, end)` of a block's literal text into one equation, and hand
 * back the offset just after it — or null when that text is not one equation.
 *
 * **The token comes from the parser**, slice 4's rule for atoms: the span's own
 * source through `md.parseInline`, and anything but a single `math` token
 * there is a refusal rather than a token built by hand. The text either side
 * keeps its leaves; only the leaves the span touches are rebuilt, and a part
 * of one left over loses its `raw`, the way any edited text does.
 */
function modelMathConvert(block, start, end, md) {
  modelUnshare(block);
  if (!block.inlines || end <= start) return null;
  const spans = modelInlineLeafSpans(block.inlines)
    .filter((span) => span.end > start && span.start < end);
  if (!spans.length) return null;
  const list = spans[0].list;
  if (spans.some((span) => span.node.kind !== "text" || span.list !== list)) return null;
  const first = spans[0];
  const last = spans[spans.length - 1];
  if (first.start > start || last.end < end) return null;

  const source = spans.map((span) => span.node.content).join("")
    .slice(start - first.start, end - first.start);
  const tokens = (md.parseInline(source, {})[0]?.children || [])
    .filter((token) => !(token.type === "text" && token.content === ""));
  const token = tokens.length === 1 && tokens[0].type === "math" ? tokens[0] : null;
  if (!token || token.markup + token.content + token.markup !== source) return null;

  const atom = {
    kind: "math", markup: token.markup, content: token.content,
    token, closeToken: null, children: null,
  };
  const head = first.node.content.slice(0, start - first.start);
  const tail = last.node.content.slice(end - last.start);
  const replacement = [];
  if (head) replacement.push(modelTextNode(head));
  replacement.push(atom);
  if (tail) replacement.push(modelTextNode(tail));
  list.splice(list.indexOf(first.node), spans.length, ...replacement);

  if (block.inline) block.inline.children = modelInlineTokens(block.inlines);
  modelTouch(block);
  return start + 1;
}

/**
 * Turn the equation at `offset` back into its source text, and hand back where
 * the caret goes: just inside the closing delimiter when `backward`, just
 * inside the opening one otherwise. Null when there is no equation there.
 *
 * This is Backspace into an equation, which reveals rather than deletes, so a
 * typo is fixed by editing and the equation re-forms when the caret leaves.
 * The text is a plain text leaf, literal like anything typed, and converting it
 * back is `modelMathConvert`'s job like any other.
 */
function modelMathReveal(block, offset, backward) {
  modelUnshare(block);
  if (!block.inlines) return null;
  const span = modelInlineLeafSpans(block.inlines)
    .find((candidate) => candidate.start === offset && candidate.node.kind === "math");
  if (!span) return null;
  const node = span.node;
  const text = node.markup + node.content + node.markup;
  span.list.splice(span.list.indexOf(node), 1, modelTextNode(text));
  if (block.inline) block.inline.children = modelInlineTokens(block.inlines);
  modelTouch(block);
  return offset + (backward ? text.length - node.markup.length : node.markup.length);
}

// ── Marks ────────────────────────────────────────────────────────────────────
//
// Slice 7's step 3: bold, italic and strikethrough as commands over a block's
// inline tree. docs/REWRITE.md has the rules; this is the one primitive they
// are built from, `modelSetMark`, and the toggle over a selection that uses it.

// The three kinds a format command can give or take, and the spelling each
// falls back to when neither the document nor the sniffed style has one.
const MODEL_MARK_KINDS = new Set(["strong", "em", "strike"]);
const MODEL_MARK_FALLBACK = { strong: "**", em: "*", strike: "~~" };

/**
 * A mark's open and close tokens, from the parser.
 *
 * Slice 4's rule for anything the model creates: `md.parseInline` of a
 * template, and anything but exactly that mark around one text token is a
 * refusal rather than a token built by hand. The tokens are clones, so two
 * marks made from one call never share an object the renderer could see twice.
 */
function modelMarkTokens(md, kind, markup) {
  const tokens = (md.parseInline(markup + "x" + markup, {})[0]?.children || [])
    .filter((token) => !(token.type === "text" && token.content === ""));
  if (tokens.length !== 3) return null;
  const [open, text, close] = tokens;
  if (MODEL_INLINE_KINDS[open.type] !== kind || open.markup !== markup || text.type !== "text") return null;
  return { open: modelCloneToken(open), close: modelCloneToken(close) };
}

// `_` cannot open or close inside a word, so a mark spelt with it whose edge
// touches a letter or digit on both sides is spelt with `*` instead —
// otherwise `foo__bar__` is written and comes back as literal underscores.
function modelMarkSpelling(markup, before, first, last, after) {
  if (!markup.startsWith("_")) return markup;
  const word = /[\p{L}\p{N}]/u;
  const inside = (word.test(before) && word.test(first)) || (word.test(last) && word.test(after));
  return inside ? markup.replace(/_/g, "*") : markup;
}

/**
 * The spelling a new mark of `kind` takes in this document: the commonest
 * delimiter among the marks of that kind the document already has, counted off
 * the model's own tree, where each node keeps its delimiter as written. A
 * document with none of that kind yet takes `fallback`, the sniffed style, and
 * then the house default.
 */
function modelMarkPreference(doc, kind, fallback) {
  const counts = new Map();
  (function walk(blocks) {
    for (const block of blocks || []) {
      if (block.children) walk(block.children);
      (function marks(nodes) {
        for (const node of nodes || []) {
          if (!node.children) continue;
          if (node.kind === kind) counts.set(node.markup, (counts.get(node.markup) || 0) + 1);
          marks(node.children);
        }
      })(block.inlines);
    }
  })(doc ? doc.blocks : []);
  let best = null;
  for (const [markup, count] of counts) if (!best || count > counts.get(best)) best = markup;
  return best || fallback || MODEL_MARK_FALLBACK[kind];
}

/**
 * Give (`on`) or take away one mark kind over `[from, to)` of one block, and
 * nothing else. Returns whether the tree changed; false for a block with no
 * inline tree, an empty range, or a spelling the parser would not read back.
 *
 * **It rebuilds the block's tree from its leaves** rather than splicing marks
 * in place. Every leaf keeps its node and its `raw`, and every mark that is not
 * of this kind keeps its node, so what is re-formed is only the marks of this
 * kind — and the rules in docs/REWRITE.md fall out of that rather than each
 * being a case:
 *
 * - **Adjacent marks merge**, because a run of leaves that all want the mark
 *   is wrapped once, wherever its marks came from.
 * - **Removing from the middle splits**, because the leaves either side still
 *   want it and are no longer adjacent.
 * - **A re-formed mark keeps its spelling**: it takes the delimiter of a mark
 *   of this kind that covered any of its leaves before. Only a mark that
 *   covers nothing that was marked takes `spell`, the document's preference.
 * - **Whitespace at a mark's edge moves outside it**, and so does a break,
 *   because `** foo**` is not emphasis.
 * - **A mark goes outside the containers its run spans**, links and other
 *   marks alike, which is what lets bold over `*a*b` be one mark. A run that
 *   is a single container whose old mark sat *inside* it goes back inside,
 *   so `[**b**](u)` stays as it was written.
 *
 * Only a text leaf is split at the range's edges. A code span, a break and an
 * atom are one piece each, so a range that touches one takes it whole.
 *
 * **The parser is the judge of the result**, the same rule as everywhere else
 * the model creates something: the rebuilt tree's source goes back through
 * `md.parseInline`, with `env` holding the document's reference definitions,
 * and it is kept only if the parser reads back exactly the text and the marks
 * that were built. The edge rules below are what is tried when it does not,
 * and a tree they cannot make readable is refused rather than written.
 */
function modelSetMark(block, from, to, kind, on, md, spell, env) {
  modelUnshare(block);
  if (!block.inlines || !MODEL_MARK_KINDS.has(kind)) return false;
  const text = modelInlineText(block.inlines);
  const start = Math.max(0, Math.min(from, text.length));
  const end = Math.max(start, Math.min(to, text.length));
  if (start === end) return false;

  // Every leaf with the containers above it, split at the range's edges. A
  // container of this kind is not kept in `path`: it is recorded as `mark`,
  // with how many other containers sat above it, and re-formed below.
  const leaves = [];
  let offset = 0;
  (function walk(nodes, path, mark, depth) {
    for (const node of nodes) {
      if (node.children) {
        if (node.kind === kind) walk(node.children, path, mark || node, mark ? depth : path.length);
        else walk(node.children, path.concat(node), mark, depth);
        continue;
      }
      const length = modelInlineText([node]).length;
      const pieces = [];
      if (node.kind === "text" && (start > offset && start < offset + length ||
                                   end > offset && end < offset + length)) {
        const cuts = [0, start - offset, end - offset, length]
          .filter((cut, i, all) => cut >= 0 && cut <= length && all.indexOf(cut) === i)
          .sort((a, b) => a - b);
        for (let i = 0; i + 1 < cuts.length; i++) {
          if (cuts[i + 1] > cuts[i]) pieces.push([modelTextNode(node.content.slice(cuts[i], cuts[i + 1])), cuts[i], cuts[i + 1]]);
        }
      } else pieces.push([node, 0, length]);
      for (const [piece, a, b] of pieces) {
        leaves.push({ node: piece, path, mark, markDepth: depth, start: offset + a, end: offset + b });
      }
      offset += length;
    }
  })(block.inlines, [], null, 0);

  for (const leaf of leaves) {
    const inside = leaf.end > leaf.start
      ? leaf.start < end && leaf.end > start
      : leaf.start > start && leaf.start < end;
    leaf.want = inside ? on : !!leaf.mark;
  }

  // Whitespace and breaks at a run's edge go outside it. A text leaf with some
  // at its edge is split there, the same way the range's edges split one.
  const blank = (leaf) => leaf.node.kind === "softbreak" || leaf.node.kind === "hardbreak" ||
    (leaf.node.kind === "text" && !leaf.node.content.trim());
  const trimEdge = (index, leading) => {
    const leaf = leaves[index];
    if (blank(leaf)) { leaf.want = false; return true; }
    if (leaf.node.kind !== "text") return false;
    const content = leaf.node.content;
    const edge = leading ? /^\s+/.exec(content) : /\s+$/.exec(content);
    if (!edge) return false;
    const cut = leading ? edge[0].length : content.length - edge[0].length;
    const head = { ...leaf, node: modelTextNode(content.slice(0, cut)), end: leaf.start + cut, want: !leading };
    const tail = { ...leaf, node: modelTextNode(content.slice(cut)), start: leaf.start + cut, want: leading };
    leaves.splice(index, 1, head, tail);
    return false;
  };
  for (let i = 0; i < leaves.length; i++) {
    if (!leaves[i].want || (i > 0 && leaves[i - 1].want)) continue;
    while (i < leaves.length && leaves[i].want && trimEdge(i, true)) i++;
  }
  for (let i = leaves.length - 1; i >= 0; i--) {
    if (!leaves[i].want || (i + 1 < leaves.length && leaves[i + 1].want)) continue;
    while (i >= 0 && leaves[i].want && trimEdge(i, false)) i--;
  }

  // **The edges are judged on the tree the marks end up in**, not on the flat
  // run of text, because that is where a mark's neighbours are: the character
  // either side of a delimiter in the file is often another mark's delimiter or
  // a link's bracket. Two rules, both CommonMark's:
  //
  // - **A delimiter with a letter outside it and punctuation or a space inside
  //   cannot open or close.** Bolding `.md` in `CLAUDE.md` would write
  //   `CLAUDE**.md**`, which comes back as literal asterisks. The offending
  //   character moves outside the mark, one at a time: `CLAUDE.**md**`.
  // - **Two delimiters of one character side by side are one run.** `*a*`
  //   followed by `**b**` writes `*a***b**`, which the parser does not split
  //   back the way it was built. The mark takes the other spelling instead —
  //   `*` and `_` mean the same — and refuses if neither will do.
  //
  // Build, look for the first bad edge, fix it, build again. Each fix either
  // takes a character out of a mark or settles a spelling, so it ends.
  const punct = /[\p{P}\p{S}]/u;
  const space = (ch) => !ch || /\s/.test(ch);
  const word = (ch) => !space(ch) && !punct.test(ch);
  const leafFirst = (node) => node.kind === "text" ? node.content[0] || "" :
    { "code-span": "`", math: "$", image: "!", softbreak: "\n", hardbreak: " " }[node.kind] || "";
  const leafLast = (node) => node.kind === "text" ? node.content[node.content.length - 1] || "" :
    { "code-span": "`", math: "$", image: ")", softbreak: "\n", hardbreak: "\n" }[node.kind] || "";
  const openOf = (node) => node.kind === "link" ? (node.markup === "autolink" ? "<" : "[") : node.markup;
  const closeOf = (node) => node.kind === "link"
    ? (node.markup === "autolink" ? ">" : "]" + (node.tail ?? ")")) : node.markup;
  const firstOut = (node) => node.children ? openOf(node)[0] : leafFirst(node);
  const lastOut = (node) => node.children ? closeOf(node).slice(-1) : leafLast(node);
  const firstLeaf = (node) => (node.children ? firstLeaf(node.children[0]) : node);
  const lastLeaf = (node) => (node.children ? lastLeaf(node.children[node.children.length - 1]) : node);
  const opens = (c, prev, first) => {
    if (space(first) || prev === c || first === c) return false;
    if (punct.test(first) && word(prev)) return false;
    return !(c === "_" && word(prev));
  };
  const closes = (c, last, next) => {
    if (space(last) || next === c || last === c) return false;
    if (punct.test(last) && word(next)) return false;
    return !(c === "_" && word(next));
  };
  const OTHER = { "*": "_", "**": "__", "_": "*", "__": "**" };

  function badEdge(list, before, after) {
    for (let i = 0; i < list.length; i++) {
      const node = list[i];
      if (!node.children) continue;
      const prev = i > 0 ? lastOut(list[i - 1]) : before;
      const next = i + 1 < list.length ? firstOut(list[i + 1]) : after;
      if (node.kind === kind && node.children.length) {
        const c = node.markup[0];
        const first = firstOut(node.children[0]);
        const last = lastOut(node.children[node.children.length - 1]);
        // In this order: a space at the edge is always moved out, a delimiter
        // touching one of its own character is respelt, and only then does
        // punctuation move. Respelling first would chase the wrong problem.
        if (space(first)) return { shed: firstLeaf(node), leading: true };
        if (space(last)) return { shed: lastLeaf(node), leading: false };
        if (!opens(c, prev, first) || !closes(c, last, next)) {
          const crowded = prev === c || first === c || last === c || next === c || c === "_";
          const other = OTHER[node.markup];
          if (crowded && other && spellings.get(firstLeaf(node)) !== other) {
            return { respell: firstLeaf(node), markup: other };
          }
          const leading = !opens(c, prev, first);
          return { shed: leading ? firstLeaf(node) : lastLeaf(node), leading };
        }
      }
      const inner = badEdge(node.children, openOf(node).slice(-1), closeOf(node)[0]);
      if (inner) return inner;
    }
    return null;
  }

  const spellings = new Map();
  const shed = (index, leading) => {
    const leaf = leaves[index];
    if (leaf.node.kind === "softbreak" || leaf.node.kind === "hardbreak") { leaf.want = false; return true; }
    if (leaf.node.kind !== "text") return false;
    const content = leaf.node.content;
    if (content.length < 2) { leaf.want = false; return true; }
    const cut = leading ? 1 : content.length - 1;
    const head = { ...leaf, node: modelTextNode(content.slice(0, cut)), end: leaf.start + cut, want: !leading };
    const tail = { ...leaf, node: modelTextNode(content.slice(cut)), start: leaf.start + cut, want: leading };
    leaves.splice(index, 1, head, tail);
    return true;
  };

  let refused = false;
  const charAt = (at) => (at >= 0 && at < text.length ? text[at] : "");
  const markFor = (run) => {
    const old = run.find((leaf) => leaf.mark);
    const first = run[0];
    const last = run[run.length - 1];
    const markup = spellings.get(first.node) || modelMarkSpelling(old ? old.mark.markup : spell || MODEL_MARK_FALLBACK[kind],
      charAt(first.start - 1), charAt(first.start), charAt(last.end - 1), charAt(last.end));
    const tokens = modelMarkTokens(md, kind, markup);
    if (!tokens) refused = true;
    return {
      kind, markup, content: "", token: tokens && tokens.open, closeToken: tokens && tokens.close,
      children: null,
    };
  };

  function build(items, depth, covered) {
    const units = [];
    for (let i = 0; i < items.length;) {
      const leaf = items[i];
      if (leaf.path.length === depth) { units.push({ leaves: [leaf], group: null }); i++; continue; }
      const group = leaf.path[depth];
      let j = i;
      while (j < items.length && items[j].path.length > depth && items[j].path[depth] === group) j++;
      units.push({ leaves: items.slice(i, j), group });
      i = j;
    }
    const emit = (unit, cover) => {
      if (!unit.group) return [unit.leaves[0].node];
      unit.group.children = build(unit.leaves, depth + 1, cover);
      return [unit.group];
    };
    const full = (unit) => unit.leaves.every((leaf) => leaf.want);
    const out = [];
    for (let i = 0; i < units.length;) {
      if (covered || !full(units[i])) { out.push(...emit(units[i], covered)); i++; continue; }
      let j = i;
      while (j < units.length && full(units[j])) j++;
      const run = units.slice(i, j);
      i = j;
      const only = run.length === 1 && run[0].group ? run[0] : null;
      if (only && only.leaves.some((leaf) => leaf.mark) &&
          only.leaves.every((leaf) => !leaf.mark || leaf.markDepth > depth)) {
        out.push(...emit(only, false));
        continue;
      }
      const mark = markFor(run.flatMap((unit) => unit.leaves));
      mark.children = run.flatMap((unit) => emit(unit, true));
      out.push(mark);
    }
    return out;
  }

  const readable = (tree) => modelInlineReadable(tree, md, env);

  let rebuilt = null;
  for (let guard = 0; ; guard++) {
    refused = false;
    rebuilt = build(leaves, 0, false);
    if (refused) return false;
    if (readable(rebuilt)) break;
    const bad = badEdge(rebuilt, "", "");
    if (!bad) return false;
    if (guard > leaves.length * 2 + 4) return false;
    if (bad.respell) {
      spellings.set(bad.respell, bad.markup);
      continue;
    }
    const index = leaves.findIndex((leaf) => leaf.node === bad.shed);
    if (index < 0 || !shed(index, bad.leading)) return false;
  }
  block.inlines = rebuilt;
  if (block.inline) block.inline.children = modelInlineTokens(block.inlines);
  modelTouch(block);
  return true;
}

/**
 * Whether every leaf in `[from, to)` of a block already carries `kind`, or
 * null when the range holds nothing a mark could carry. Whitespace and breaks
 * do not count either way, because a mark never covers them at its edge.
 */
function modelMarkCovers(block, from, to, kind) {
  if (!block.inlines) return null;
  let any = false;
  for (const span of modelInlineLeafSpans(block.inlines)) {
    const inside = span.end > span.start ? span.start < to && span.end > from : span.start > from && span.start < to;
    if (!inside) continue;
    const node = span.node;
    if (node.kind === "softbreak" || node.kind === "hardbreak") continue;
    if (node.kind === "text") {
      const piece = node.content.slice(Math.max(0, from - span.start), Math.max(0, to - span.start));
      if (!piece.trim()) continue;
    }
    any = true;
    if (!span.path.some((mark) => mark.kind === kind)) return false;
  }
  return any ? true : null;
}

/**
 * The leaf blocks a selection touches, each with the part of it selected:
 * `[{ block, from, to }]`, in document order. A collapsed or one-block
 * selection is one entry.
 */
function modelSelectedRanges(doc, selection) {
  const from = selection;
  const to = selection.to || selection;
  if (from.block === to.block) {
    return [{ block: from.block, from: Math.min(from.offset, to.offset), to: Math.max(from.offset, to.offset) }];
  }
  const flat = modelFlatten(doc).filter((block) => !block.children && block.kind !== "gap");
  const first = flat.indexOf(from.block);
  const last = flat.indexOf(to.block);
  if (first < 0 || last < first) return [];
  return flat.slice(first, last + 1).map((block, i, all) => ({
    block,
    from: i === 0 ? from.offset : 0,
    to: i === all.length - 1 ? to.offset : modelBlockText(block).length,
  }));
}

/**
 * Whether a selection has a mark kind: "all", "mixed" or "none". What the
 * Format menu's checkmark shows. At a bare caret it is the marks the next
 * character typed there would carry, which is `modelInlineAt`'s boundary rule.
 */
function modelMarkState(doc, selection, kind) {
  if (!selection || !selection.block) return "none";
  if (!selection.to) {
    const block = selection.block;
    if (!block.inlines) return "none";
    return modelInlineAt(block.inlines, selection.offset).path.some((node) => node.kind === kind) ? "all" : "none";
  }
  let counted = false;
  let all = true;
  let any = false;
  for (const range of modelSelectedRanges(doc, selection)) {
    const covers = modelMarkCovers(range.block, range.from, range.to, kind);
    if (covers === null) continue;
    counted = true;
    if (covers) any = true;
    else {
      all = false;
      any = any || modelInlineLeafSpans(range.block.inlines).some((span) =>
        span.start < range.to && span.end > range.from && span.path.some((node) => node.kind === kind));
    }
  }
  return !counted ? "none" : all ? "all" : any ? "mixed" : "none";
}

/**
 * Whether a selection is code: "all", "mixed" or "none". What the Format menu's
 * check beside Code shows. A fence or an indented code block is code
 * throughout; inside a paragraph, a character is code when it is in a code
 * span, and a caret is when it sits inside one.
 */
function modelCodeState(doc, selection) {
  if (!selection || !selection.block) return "none";
  const ranges = modelSelectedRanges(doc, selection);
  let counted = false;
  let all = true;
  let any = false;
  for (const range of ranges) {
    const block = range.block;
    if (block.kind === "fence" || block.kind === "code") { counted = true; any = true; continue; }
    if (!block.inlines) continue;
    const spans = modelInlineLeafSpans(block.inlines);
    if (range.from === range.to) {
      counted = true;
      const inside = spans.some((span) => span.node.kind === "code-span" &&
        span.start < range.from && range.from <= span.end);
      if (inside) any = true;
      else all = false;
      continue;
    }
    for (const span of spans) {
      if (span.end <= range.from || span.start >= range.to) continue;
      if (span.node.kind === "text" &&
          !span.node.content.slice(Math.max(0, range.from - span.start), range.to - span.start).trim()) continue;
      if (span.node.kind === "softbreak" || span.node.kind === "hardbreak") continue;
      counted = true;
      if (span.node.kind === "code-span") any = true;
      else all = false;
    }
  }
  return !counted ? "none" : all && any ? "all" : any ? "mixed" : "none";
}

/**
 * The format command: bold, italic or strikethrough over a selection.
 *
 * Off only when everything the selection holds already carries the mark, and
 * on otherwise, which is what makes pressing twice a toggle. Marks are
 * zero-width in the offset space, so the selection the caller had is still the
 * right one afterwards and needs no remapping. Returns the blocks it changed.
 */
function modelToggleMark(doc, selection, kind, md, fallback) {
  const ranges = modelSelectedRanges(doc, selection).filter((range) => range.block.inlines && range.to > range.from);
  const covered = ranges.map((range) => modelMarkCovers(range.block, range.from, range.to, kind))
    .filter((answer) => answer !== null);
  if (!covered.length) return [];
  const on = !covered.every(Boolean);
  const spell = modelMarkPreference(doc, kind, fallback);
  const env = modelReferenceEnv(doc, md);
  return ranges.filter((range) => modelSetMark(range.block, range.from, range.to, kind, on, md, spell, env))
    .map((range) => range.block);
}

// ── Inline code and links ────────────────────────────────────────────────────
//
// Slice 7's step 4. Both act inside one block, and both are built on one
// primitive: `modelWrapRange` puts a new container around a range of leaves.
// A link is that container; a code span is that container's text, made one
// leaf.

/**
 * The backtick run and padding a code span needs: `{ markup, raw }`, where
 * `raw` is what goes between the runs.
 *
 * The run is one longer than the longest run inside the content, or a backtick
 * there would close the span early. The padding is CommonMark's: a space each
 * side when the content starts or ends with a backtick, which would otherwise
 * join the delimiter, and when it starts *and* ends with a space, which the
 * parser would strip one of from each side.
 */
function modelCodeSpanFence(content) {
  let longest = 0;
  for (const run of content.match(/`+/g) || []) longest = Math.max(longest, run.length);
  const markup = "`".repeat(longest + 1);
  const pad = content.startsWith("`") || content.endsWith("`") ||
    (content.length > 1 && content.startsWith(" ") && content.endsWith(" ") && content.trim() !== "")
    ? " " : "";
  return { markup, raw: pad + content + pad };
}

// What a reader can tell about an inline tree, links included: the write check's
// own answer, so a command is refused over nothing the check would let pass.
function modelInlineSignature(nodes) {
  return modelWriteContent({ inlines: nodes }).content;
}

// Whether the parser reads `tree`'s source back as the same text, marks and
// links. The judge every command here answers to.
function modelInlineReadable(tree, md, env) {
  const parsed = md.parseInline(modelInlineSource(tree, md, modelDefinesFor(env, md)), { references: (env && env.references) || {} });
  const again = parsed[0] ? modelInlines({ inline: parsed[0] }, md) : [];
  return modelInlineSignature(again) === modelInlineSignature(tree);
}

/**
 * Rebuild a block's tree with `container` around `[from, to)`, and hand back
 * the new tree — the block itself is not changed. Null when the range is empty.
 *
 * The container goes just inside the deepest containers that cover the whole
 * range, so a link made inside bold text stays inside the bold rather than
 * splitting it. A container the range covers only part of is split at the
 * edge, its second half a copy carrying the same tokens and spelling.
 * `drop(node)` names containers to take out of the range first: a link may not
 * hold a link, so the link command drops every link it wraps.
 */
function modelWrapRange(block, from, to, container, drop = () => false) {
  const text = modelInlineText(block.inlines);
  const start = Math.max(0, Math.min(from, text.length));
  const end = Math.max(start, Math.min(to, text.length));
  if (start === end) return null;

  const leaves = [];
  let offset = 0;
  (function walk(nodes, path) {
    for (const node of nodes) {
      if (node.children) { walk(node.children, path.concat(node)); continue; }
      const length = modelInlineText([node]).length;
      const cuts = node.kind === "text"
        ? [0, start - offset, end - offset, length].filter((cut, i, all) => cut >= 0 && cut <= length && all.indexOf(cut) === i).sort((a, b) => a - b)
        : [0, length];
      for (let i = 0; i + 1 < cuts.length; i++) {
        if (cuts[i + 1] <= cuts[i]) continue;
        const piece = cuts.length > 2 ? modelTextNode(node.content.slice(cuts[i], cuts[i + 1])) : node;
        leaves.push({ node: piece, path, start: offset + cuts[i], end: offset + cuts[i + 1] });
      }
      offset += length;
    }
  })(block.inlines, []);

  const inside = leaves.filter((leaf) => leaf.start < end && leaf.end > start);
  if (!inside.length) return null;
  for (const leaf of inside) leaf.path = leaf.path.filter((node) => !drop(node));
  let depth = 0;
  while (inside.every((leaf) => leaf.path.length > depth && leaf.path[depth] === inside[0].path[depth])) depth++;
  for (const leaf of inside) leaf.path = [...leaf.path.slice(0, depth), container, ...leaf.path.slice(depth)];

  const used = new Set();
  function build(items, level) {
    const out = [];
    for (let i = 0; i < items.length;) {
      const leaf = items[i];
      if (leaf.path.length === level) { out.push(leaf.node); i++; continue; }
      const group = leaf.path[level];
      let j = i;
      while (j < items.length && items[j].path.length > level && items[j].path[level] === group) j++;
      const node = used.has(group) ? { ...group } : group;
      used.add(group);
      node.children = build(items.slice(i, j), level + 1);
      out.push(node);
      i = j;
    }
    return out;
  }
  return build(leaves, 0);
}

// Put a rebuilt tree in place: the tokens re-derived, the emptied pruned, the
// block touched.
function modelInstallInlines(block, tree) {
  modelInlinePrune(tree);
  block.inlines = tree;
  if (block.inline) block.inline.children = modelInlineTokens(block.inlines);
  modelTouch(block);
}

/**
 * Code over a range of one block: `{ from, to }` for the selection afterwards,
 * or null for a refusal.
 *
 * **Inside a code span it turns it back into text**, and a caret anywhere in
 * one counts as inside. Otherwise the range's rendered text becomes one code
 * span, marks and links dropped, since a code span can hold neither — the old
 * core's behaviour too. A range holding an image, an equation or a hard break
 * is refused, since none of those has a spelling inside a code span; so is one
 * that is only whitespace.
 */
function modelToggleCode(block, from, to, md, env) {
  modelUnshare(block);
  if (!block.inlines) return null;
  const spans = modelInlineLeafSpans(block.inlines);
  const span = spans.find((candidate) => candidate.node.kind === "code-span" &&
    candidate.start <= from && to <= candidate.end && (from < to || from > candidate.start));
  if (span) {
    const tree = block.inlines;
    span.list.splice(span.list.indexOf(span.node), 1, modelTextNode(span.node.content));
    modelInstallInlines(block, tree);
    return { from: span.start, to: span.end };
  }
  if (from >= to) return null;
  for (const candidate of spans) {
    if (candidate.end <= from || candidate.start >= to) continue;
    const kind = candidate.node.kind;
    if (MODEL_ATOM_KINDS.has(kind) || kind === "hardbreak" || kind === "html") return null;
  }

  const holder = { kind: "code-holder", children: null };
  const tree = modelWrapRange(block, from, to, holder);
  if (!tree) return null;
  const replace = (list) => {
    for (let i = 0; i < list.length; i++) {
      const node = list[i];
      if (node === holder) {
        const content = modelInlineText(node.children).replace(/\n/g, " ");
        if (!content.trim()) return false;
        const fence = modelCodeSpanFence(content);
        list[i] = { kind: "code-span", markup: fence.markup, content, raw: fence.raw, token: null, closeToken: null, children: null };
        return true;
      }
      if (node.children && replace(node.children)) return true;
    }
    return null;
  };
  if (!replace(tree)) return null;
  if (!modelInlineReadable(tree, md, env)) return null;
  modelInstallInlines(block, tree);
  // The span's text is the range's, character for character, and marks take no
  // room, so the selection the caller had is still the right one.
  return { from, to };
}

/**
 * The link a selection sits in, or null: a caret anywhere inside one, or a
 * range wholly inside one. `{ node, list, start, end }` in block offsets.
 */
function modelLinkAt(block, from, to) {
  if (!block || !block.inlines) return null;
  let found = null;
  (function walk(nodes, offset) {
    for (const node of nodes) {
      const length = modelInlineText([node]).length;
      if (node.children && node.kind === "link" &&
          offset <= from && to <= offset + length && (from < to || (from > offset && from <= offset + length))) {
        found = { node, list: nodes, start: offset, end: offset + length };
      }
      if (node.children) walk(node.children, offset);
      offset += length;
    }
  })(block.inlines, 0);
  return found;
}

// A link's open and close tokens for `href`, from the parser.
function modelLinkTokens(md, href) {
  const parsed = md.parseInline("[x](" + modelEscapeLinkDestination(href) + ")", {});
  const tokens = (parsed[0]?.children || []).filter((token) => !(token.type === "text" && token.content === ""));
  if (tokens.length !== 3 || tokens[0].type !== "link_open" || tokens[2].type !== "link_close") return null;
  return { open: modelCloneToken(tokens[0]), close: modelCloneToken(tokens[2]) };
}

/**
 * Link… over a selection in one block: `{ from, to }` for the selection after,
 * or null for a refusal or nothing to do.
 *
 * - **Inside a link, a new address retargets it** and an empty one unwraps it.
 *   A changed address drops the `data-ref-label` stamp and the recorded tail,
 *   so this one link is written inline and any other link using the label is
 *   left alone — the decision recorded under the slice.
 * - **Over a range, the range becomes a link**, any link inside it unwrapped
 *   first because links cannot nest.
 * - **At a bare caret the address is inserted as its own link text.**
 *
 * The tokens come from the parser, and the parser judges the result.
 */
function modelSetLink(block, from, to, href, md, env) {
  modelUnshare(block);
  if (!block.inlines) return null;
  const existing = modelLinkAt(block, from, to);
  if (existing) {
    const tree = block.inlines;
    const node = existing.node;
    // An autolink's text leaves `<…>` either way, and its bytes were spelled
    // for there, where a backslash is literal: out here they are written
    // afresh from what they read as. Not before a command that changes
    // nothing has been refused, or the autolink is respelt for no edit.
    const leaveAutolink = () => {
      if (node.markup !== "autolink") return;
      for (const child of node.children) if (child.kind === "text") { child.raw = null; child.spelling = null; }
    };
    if (!href) {
      leaveAutolink();
      existing.list.splice(existing.list.indexOf(node), 1, ...node.children);
    } else {
      if ((node.token.attrGet("href") || "") === href) return null;
      leaveAutolink();
      const token = modelCloneToken(node.token);
      token.attrSet("href", href);
      if (Array.isArray(token.attrs)) token.attrs = token.attrs.filter(([name]) => name !== "data-ref-label");
      node.token = token;
      node.tail = null;
      if (node.markup === "autolink") node.markup = "";
    }
    if (!modelInlineReadable(tree, md, env)) return null;
    modelInstallInlines(block, tree);
    return { from: existing.start, to: existing.start + modelInlineText(node.children).length };
  }
  if (!href) return null;
  const tokens = modelLinkTokens(md, href);
  if (!tokens) return null;
  const link = () => ({ kind: "link", markup: "", content: "", token: tokens.open, closeToken: tokens.close, tail: null, children: null });

  if (from === to) {
    const label = modelTextNode(href);
    const node = link();
    node.children = [label];
    const tree = block.inlines;
    modelInsertInlineAt(tree, from, node);
    if (!modelInlineReadable(tree, md, env)) return null;
    modelInstallInlines(block, tree);
    return { from, to: from + href.length };
  }

  const tree = modelWrapRange(block, from, to, link(), (node) => node.kind === "link");
  if (!tree || !modelInlineReadable(tree, md, env)) return null;
  modelInstallInlines(block, tree);
  return { from, to };
}

// Put one node into an inline tree at an offset, inside whatever marks the
// offset is inside by `modelInlineAt`'s boundary rule — a text leaf is split
// there, and anything else has the node put beside it.
function modelInsertInlineAt(tree, offset, node) {
  const at = modelInlineAt(tree, offset);
  if (!at.node) {
    tree.push(node);
    return;
  }
  const span = modelInlineLeafSpans(tree).find((candidate) => candidate.node === at.node);
  const list = span ? span.list : tree;
  const index = list.indexOf(at.node);
  if (at.node.kind === "text" && at.offset > 0 && at.offset < at.node.content.length) {
    list.splice(index, 1, modelTextNode(at.node.content.slice(0, at.offset)), node,
      modelTextNode(at.node.content.slice(at.offset)));
  } else list.splice(index + (at.offset > 0 ? 1 : 0), 0, node);
}

// ── Images ───────────────────────────────────────────────────────────────────
//
// Stage 3's slice 2, TODO 1.1.7. An image was already an atom — one character,
// one node, its tokens kept — so what is new is making one and changing one.

// The image a selection is exactly, `{ node, list, start }`, or null: a range
// one character long whose one character is an image.
function modelImageAt(block, from, to) {
  if (!block || !block.inlines || to !== from + 1) return null;
  const span = modelInlineLeafSpans(block.inlines)
    .find((candidate) => candidate.start === from && candidate.end === to);
  return span && span.node.kind === "image" ? { node: span.node, list: span.list, start: from } : null;
}

// What an image's address, description and title say, read off its token. The
// description is the text a reader gets — the alt attribute markdown-it
// renders, with any markup in the source flattened — since that is what the
// dialog shows and what an unchanged answer has to compare equal to.
function modelImageFields(node) {
  const alt = (node.token.children || [])
    .map((token) => (/^(text|text_special|code_inline)$/.test(token.type) ? token.content : ""))
    .join("");
  return {
    src: node.token.attrGet("src") || "",
    alt,
    title: node.token.attrGet("title") || "",
  };
}

/**
 * An image node for `{ src, alt, title }`, **its token from the parser**:
 * stage 2's slice 4 rule for an atom, since an image's rendering *is* its
 * `src`, alt and title and there is no honest way to build one by hand. The
 * description is escaped on the way in and kept plain on the node, so it is
 * written escaped and never read as markup; the address and the title are
 * escaped the way a rebuilt link's are. Null when the parser does not read
 * the image back as one image with the address asked for.
 */
function modelImageNode(md, fields) {
  const src = (fields.src || "").trim();
  if (!src) return null;
  const alt = fields.alt || "";
  const title = fields.title || "";
  const source = "![" + modelEscapeText(md, alt) + "](" + modelEscapeLinkDestination(src) +
    (title ? " " + modelEscapeLinkTitle(title) : "") + ")";
  const tokens = (md.parseInline(source, {})[0]?.children || [])
    .filter((token) => !(token.type === "text" && token.content === ""));
  if (tokens.length !== 1 || tokens[0].type !== "image" || tokens[0].attrGet("src") !== md.normalizeLink(src)) {
    return null;
  }
  const token = modelCloneToken(tokens[0]);
  return { kind: "image", markup: "", content: alt, token, closeToken: null, children: null, raw: null, tail: null };
}

/**
 * Insert → Image… in one block: `{ from, to }` around the image afterwards, or
 * null for a refusal or nothing to change.
 *
 * - **A selection that is exactly one image is that image, changed.** Its
 *   recorded spelling goes with the change, so it is written inline — which is
 *   docs/architecture/model.md's reference-image limit, met here rather than added.
 * - **Anything else puts a new image in**: at a bare caret, or in place of the
 *   selection, which is taken out first the way typing over it would be.
 *
 * The parser judges the block afterwards, as it does every inline command.
 */
function modelSetImage(block, from, to, fields, md, env) {
  modelUnshare(block);
  if (!block || !block.inlines) return null;
  const image = modelImageNode(md, fields);
  if (!image) return null;
  const existing = modelImageAt(block, from, to);
  if (existing) {
    const before = modelImageFields(existing.node);
    const after = modelImageFields(image);
    if (before.src === after.src && before.alt === after.alt && before.title === after.title) return null;
    const tree = block.inlines;
    existing.list.splice(existing.list.indexOf(existing.node), 1, image);
    if (!modelInlineReadable(tree, md, env)) return null;
    modelInstallInlines(block, tree);
    return { from, to: from + 1 };
  }
  if (from !== to) modelInlineSplice(block, from, to, "");
  const tree = block.inlines;
  modelInsertInlineAt(tree, from, image);
  if (!modelInlineReadable(tree, md, env)) return null;
  modelInstallInlines(block, tree);
  return { from, to: from + 1 };
}

/**
 * Where a run of blocks sits among its siblings: `{ siblings, at, count }`, or
 * null when they are not one run. Gaps between them are allowed and belong to
 * the run, because inside a quote the blank `>` line between two paragraphs is
 * recorded as a gap block rather than as a separator.
 */
function modelSiblingRun(doc, blocks) {
  if (!blocks.length) return null;
  const siblings = modelSiblings(doc, blocks[0]);
  const at = siblings.indexOf(blocks[0]);
  const end = siblings.indexOf(blocks[blocks.length - 1]);
  if (at < 0 || end < at) return null;
  const wanted = new Set(blocks);
  for (let i = at; i <= end; i++) {
    if (!wanted.has(siblings[i]) && siblings[i].kind !== "gap") return null;
  }
  return { siblings, at, count: end - at + 1 };
}

// ── Block kinds and the code block ───────────────────────────────────────────
//
// Slice 7's step 5: Paragraph, Heading 1–6, and Code over whole blocks.

// The block-level tokens of a one-line document — `# x` for a heading, `x`
// for a paragraph — from the parser, cloned so this block owns them.
function modelBlockTemplate(md, level) {
  return md.parse(level ? "#".repeat(level) + " x" : "x", {}).map((token) => modelCloneToken(token));
}

// Whether paragraphs in the list a block sits in are hidden, which is what
// markdown-it does to every paragraph of a tight list. A block made into a
// paragraph there has to match, or it renders a `<p>` its siblings lack.
function modelListHidesParagraphs(block) {
  const item = modelItemAncestor(block);
  if (!item || !item.parent) return false;
  for (const sibling of modelFlatten({ blocks: item.parent.children })) {
    if (sibling === block || sibling.kind !== "paragraph") continue;
    const open = sibling.tokens.find((token) => token.type === "paragraph_open");
    if (open) return !!open.hidden;
  }
  return false;
}

/**
 * An inline tree with every line break taken out, for a heading that is one
 * line. A soft or hard break becomes a space, one character for one, so an
 * offset into the tree stays where it was.
 *
 * A line break can also sit *inside* a leaf's recorded bytes: an image's alt
 * text, a link's or an image's tail — its reference label or its title. On a
 * heading that newline would end it halfway through, so the bytes are kept
 * with a space for each line ending, which is what the parser reads a line
 * ending inside them as: the alt keeps its markup, escapes and entities, a
 * label still matches its definition, which is matched with its whitespace
 * collapsed, and a reference stays a reference. A title takes the space too,
 * where it held a line ending. A code span is written afresh from its
 * content, where the parser already has the space; an equation's TeX takes a
 * space for its newline, which TeX reads the same. Mutates the nodes, so the
 * caller has unshared the block.
 */
// Recorded bytes on one line: each line ending becomes one space, and nothing
// else changes. A backslash before it and the spaces around it stay, since
// what they mean there — a hard break, a literal backslash in a title, a code
// span's own spaces — is either read the same before a space or is the
// bytes' own.
function modelOneLineBytes(bytes) {
  return bytes.replace(/\r?\n/g, " ");
}

function modelOneLine(nodes) {
  return nodes.map((node) => {
    // A reference label is matched with its whitespace collapsed, so a label
    // written over two lines is the same label on one.
    const label = node.token && node.token.attrGet ? node.token.attrGet("data-ref-label") : null;
    if (typeof label === "string" && label.includes("\n")) {
      node.token = modelCloneToken(node.token);
      node.token.attrSet("data-ref-label", label.replace(/\n/g, " "));
    }
    // A title written in the heading's own bytes — an inline link's or
    // image's, not a reference's, whose title is its definition's and is
    // written there unchanged — holds the space the file now does.
    const title = node.token && node.token.attrGet ? node.token.attrGet("title") : null;
    const inline = (node.kind === "link" || node.kind === "image") && modelReferenceLabelOf(node) === null;
    if (typeof node.tail === "string" && node.tail.includes("\n")) node.tail = modelOneLineBytes(node.tail);
    if (inline && typeof title === "string" && title.includes("\n")) {
      node.token = modelCloneToken(node.token);
      node.token.attrSet("title", modelOneLineBytes(title));
    }
    if (node.children) {
      node.children = modelOneLine(node.children);
      return node;
    }
    if (node.kind === "softbreak" || node.kind === "hardbreak") return modelTextNode(" ");
    if (node.kind === "code-span" && node.raw && node.raw.includes("\n")) node.raw = null;
    // An image's alt text is its label too, when its tail names none.
    if (node.kind === "image" && node.raw && node.raw.includes("\n")) {
      node.raw = modelOneLineBytes(node.raw);
      node.content = node.content.replace(/\n/g, " ");
    }
    if (node.kind === "math" && node.content.includes("\n")) {
      node.content = node.content.replace(/\n/g, " ");
      if (node.token) {
        node.token = modelCloneToken(node.token);
        node.token.content = node.content;
      }
    }
    return node;
  });
}

/**
 * Whether a block is a heading written on one line — an ATX heading, `# h`.
 * A setext heading's content runs over as many lines as it likes, over its
 * underline, and a heading not yet given a shape is ATX when it gets one.
 */
function modelIsAtxHeading(block) {
  return !!block && block.kind === "heading" && !(block.headingShape && block.headingShape.underline !== null);
}

/**
 * Keep an ATX heading to one line after content has landed in it: a paragraph
 * joined on, a block pasted or dropped in. Its breaks become spaces by
 * `modelOneLine`, which is the rule `modelSetHeading` applies when a paragraph
 * becomes one. Any other block is left alone. A written ATX heading ends at its
 * first line ending, so a break left in the tree cut the heading there on the
 * next open, with the rest a paragraph after it; the screen showed it whole.
 */
function modelHeadingOneLine(block) {
  if (!modelIsAtxHeading(block) || !block.inlines) return block;
  modelUnshare(block);
  block.inlines = modelOneLine(block.inlines);
  if (block.inline) block.inline.children = modelInlineTokens(block.inlines);
  return block;
}

/**
 * Make a leaf a heading of `level`, or a paragraph when `level` is 0. Returns
 * whether it changed.
 *
 * The block, its id and its inline tree all stay, so the selection resolves
 * straight back into it; only its block-level tokens are new, from the parser.
 * **A heading is one line**, so a break becomes a space on the way — one
 * character for one, which is why the selection needs no remapping — and that
 * is what the old core's `formatBlock` did too. **A heading inside a list item
 * is refused**, TODO 1.1.5's answer, and a heading inside a quote is fine.
 *
 * The spelling: a setext heading moving between levels 1 and 2 keeps its
 * underline, at its own length, in the new level's character; everything else
 * is ATX, since setext has no level 3, and an ATX heading keeps its closing
 * run.
 */
function modelSetHeading(doc, block, level, md) {
  if (!block || !block.inlines || (block.kind !== "paragraph" && block.kind !== "heading")) return false;
  const target = level ? "heading" : "paragraph";
  if (block.kind === target && (target === "paragraph" || block.level === level)) return false;
  if (level && modelItemAncestor(block)) return false;
  modelUnshare(block);

  const tokens = modelBlockTemplate(md, level);
  const inline = tokens.find((token) => token.type === "inline");
  const old = block.headingShape;
  const extra = block.kind === "paragraph" ? modelBlockExtra(block) : "";

  if (level) {
    block.inlines = modelOneLine(block.inlines);
    if (old && old.underline && level <= 2) {
      const length = old.underline.replace(/\s+$/, "").replace(/^\s+/, "").length;
      const indent = /^\s*/.exec(old.underline)[0];
      block.headingShape = { open: old.open, close: "", underline: indent + (level === 1 ? "=" : "-").repeat(length) };
    } else {
      const indent = old ? /^\s*/.exec(old.open)[0] : extra;
      block.headingShape = { open: indent + "#".repeat(level) + " ", close: old && !old.underline ? old.close : "", underline: null };
    }
    block.kind = "heading";
    block.level = level;
    block.leadingAffix = null;
  } else {
    const hidden = modelListHidesParagraphs(block);
    for (const token of tokens) if (token.type === "paragraph_open" || token.type === "paragraph_close") token.hidden = hidden;
    block.kind = "paragraph";
    block.level = 0;
    block.headingShape = null;
    modelSetLeadingAffix(block, "");
  }
  block.tokens = tokens;
  block.inline = inline;
  inline.children = modelInlineTokens(block.inlines);
  modelTouch(block);
  return true;
}

/**
 * The text a leaf shows, for a code block: what the reader sees, not the
 * markup, the decision recorded under the slice. An equation goes in as its
 * `$…$` source and an image as its alt text, the only readable text either
 * has; a break is a line break.
 */
function modelPlainText(nodes) {
  let out = "";
  for (const node of nodes || []) {
    if (node.children) { out += modelPlainText(node.children); continue; }
    if (node.kind === "math") out += node.markup + node.content + node.markup;
    else if (node.kind === "softbreak" || node.kind === "hardbreak") out += "\n";
    else out += node.content;
  }
  return out;
}

// The fence character this document already uses, backtick otherwise.
function modelFenceChar(doc) {
  for (const block of modelFlatten(doc)) {
    if (block.kind !== "fence") continue;
    const token = block.tokens.find((candidate) => candidate.type === "fence");
    if (token && token.markup) return token.markup[0];
  }
  return "`";
}

/**
 * Turn contiguous sibling leaves into one fenced code block, joined by line
 * breaks, and hand it back — or null when they are not that.
 *
 * The fence is parsed from markdown the model writes, never built: its run is
 * the document's fence character, three or one longer than any run of it at a
 * line's start inside the content. It is adopted where the first block was,
 * through `modelAdoptBlocks`, which gives its lines the indent and the quote
 * chain of where it lands — inside a list item it nests in the item. It keeps
 * the first block's id, and the last one's separator.
 */
function modelMakeFence(doc, blocks, md) {
  if (!blocks.length || blocks.some((block) => !block.inlines)) return null;
  const place = modelSiblingRun(doc, blocks);
  if (!place) return null;
  const { siblings, at } = place;

  const content = blocks.map((block) => modelPlainText(block.inlines)).join("\n");
  const char = modelFenceChar(doc);
  let run = 3;
  for (const match of content.matchAll(new RegExp("^[ \\t]*(\\" + char + "+)", "gm"))) run = Math.max(run, match[1].length + 1);
  const fence = char.repeat(run);
  const parsed = modelParse(fence + "\n" + content + "\n" + fence + "\n", md);
  if (parsed.blocks.length !== 1 || parsed.blocks[0].kind !== "fence") return null;
  const token = parsed.blocks[0].tokens.find((candidate) => candidate.type === "fence");
  if (!token || token.content !== content + "\n") return null;

  // Read before the adoption moves anything: whether the first block opens its
  // item, in which case the fence's first line carries the item's marker where
  // `modelAdoptBlocks` would put the continuation indent.
  // Through a quote it is the chain that carries the marker (TODO 1.18).
  const affix = modelItemAffix(blocks[0]);
  const recorded = blocks[0].quotePrefixes && blocks[0].quotePrefixes.length ? blocks[0].quotePrefixes[0] : null;
  const opening = recorded === null ? null : modelOpeningChain(blocks[0], recorded);
  const [block] = modelAdoptBlocks(doc, parsed.blocks, blocks[0]);
  if (affix && affix.first && affix.marker) {
    const chain = block.quotePrefixes && block.quotePrefixes.length ? block.quotePrefixes[0] : "";
    const lines = block.source.split("\n");
    lines[0] = chain + affix.marker + lines[0].slice(chain.length).replace(/^[ \t]*/, "");
    block.source = lines.join("\n");
  } else if (opening !== null && opening !== recorded && block.source.startsWith(recorded)) {
    block.source = opening + block.source.slice(recorded.length);
  }
  block.id = blocks[0].id;
  block.separator = blocks[blocks.length - 1].separator;
  siblings.splice(at, place.count, block);
  if (block.parent) modelTouch(block.parent);
  return block;
}

/**
 * Turn a fence back into text: one paragraph per run of lines between blank
 * lines, each line a softbreak apart, and every character literal — **never
 * parsed as markdown**, the decision recorded under the slice, so `**x**` in
 * the code stays two asterisks either side of an x. Hands back the paragraphs.
 */
function modelUnfence(doc, block, md) {
  if (!block || (block.kind !== "fence" && block.kind !== "code")) return null;
  const token = block.tokens.find((candidate) => candidate.type === "fence" || candidate.type === "code_block");
  if (!token) return null;
  const siblings = modelSiblings(doc, block);
  const at = siblings.indexOf(block);
  if (at < 0) return null;

  const groups = token.content.replace(/\n$/, "").split(/\n[ \t]*\n/).filter((group) => group.trim());
  if (!groups.length) groups.push("");
  const hidden = modelListHidesParagraphs(block);
  const made = groups.map((group, i) => {
    const paragraph = modelParagraphBlock(doc, md);
    if (i === 0) paragraph.id = block.id;
    for (const t of paragraph.tokens) if (t.type === "paragraph_open" || t.type === "paragraph_close") t.hidden = hidden;
    paragraph.parent = block.parent;
    paragraph.quotePrefixes = block.quotePrefixes ? block.quotePrefixes.slice() : null;
    const lines = group.split("\n");
    paragraph.inlines = [];
    lines.forEach((line, n) => {
      if (n) paragraph.inlines.push({ kind: "softbreak", raw: null, content: "", markup: "", children: null, token: null, closeToken: null });
      if (line) paragraph.inlines.push(modelTextNode(line.replace(/^[ \t]+/, "")));
    });
    modelInlinePrune(paragraph.inlines);
    paragraph.inline.children = modelInlineTokens(paragraph.inlines);
    modelSetLeadingAffix(paragraph, "");
    paragraph.separator = i === groups.length - 1 ? block.separator : modelBlankSeparator(block);
    return paragraph;
  });
  siblings.splice(at, 1, ...made);
  if (block.parent) modelTouch(block.parent);
  for (const paragraph of made) modelTouch(paragraph);
  return made;
}

// ── Lists ────────────────────────────────────────────────────────────────────
//
// Slice 7's step 6: bullet and numbered lists. The paragraphs a list operation
// moves stay the same block objects, so the selection resolves straight back
// and everything untouched keeps its bytes; only the containers are new.

const MODEL_ORDERED_ITEM = /^([ \t]*)(\d{1,9})([.)])([ \t]*)$/;

// Whether a list block is numbered, read off its own open token.
function modelListOrdered(list) {
  return !!list && list.kind === "list" && list.tokens[0] && list.tokens[0].type === "ordered_list_open";
}

/**
 * The marker this document uses for a list of the given type, without its
 * indent: `{ bullet }` or `{ delimiter, pad, ones }`, where `ones` is the
 * document's all-`1.` habit. Read off the document's own lists, then the
 * sniffed style, then the house default.
 */
function modelListStyle(doc, ordered, fallback = {}) {
  for (const list of modelFlatten(doc)) {
    if (list.kind !== "list" || modelListOrdered(list) !== ordered || !list.children) continue;
    const items = list.children.filter((child) => child.kind === "item" && child.marker);
    if (!items.length) continue;
    const marker = items[0].marker.replace(/^[ \t]*/, "");
    if (!ordered) return { bullet: marker };
    const match = MODEL_ORDERED_ITEM.exec(items[0].marker);
    if (!match) continue;
    const ones = items.length > 1 && items.every((item) => /^[ \t]*1[.)]/.test(item.marker));
    return { delimiter: match[3], pad: match[4] || " ", ones };
  }
  if (!ordered) return { bullet: fallback.bullet || "- " };
  return { delimiter: fallback.delimiter || ".", pad: " ", ones: false };
}

// The marker for the item at `index` of a new or switched list.
function modelListMarker(style, ordered, index, start = 1) {
  if (!ordered) return style.bullet;
  return String(style.ones ? start : start + index) + style.delimiter + style.pad;
}

// Set a paragraph's tokens hidden or not — what markdown-it does to every
// paragraph of a tight list — on copies, so a shared token is never written.
function modelSetParagraphHidden(block, hidden) {
  if (block.kind !== "paragraph") return;
  block.tokens = block.tokens.map((token) => {
    if (token.type !== "paragraph_open" && token.type !== "paragraph_close") return token;
    if (!!token.hidden === hidden) return token;
    const copy = modelCloneToken(token);
    copy.hidden = hidden;
    return copy;
  });
  block.inline = block.tokens.find((token) => token.type === "inline") || block.inline;
}

/**
 * The blocks a list or a quote is made of, out of a selection that covers
 * gaps (TODO 1.12, decided by the user on 2026-11-19): **the empty paragraphs
 * between two filled ones are taken out of the document, and the ones at
 * either edge are left where they are.** A gap cannot be a list item, and one
 * inside a list is not written to the file, so formatting around it would draw
 * what the file cannot keep; and a selection is a request to format what it
 * covers. A selection holding nothing but empty paragraphs is handed back as
 * it is, for the command to refuse. **`keep` is a quote's**: since stage 5 a
 * quote writes a gap, so the ones between are kept and only the edges are left
 * out.
 */
function modelFormatBlocks(doc, blocks, keep = false) {
  const filled = (block) => !(block.kind === "paragraph" && !block.children && block.inlines && modelIsEmptyBlock(block));
  const first = blocks.findIndex(filled);
  if (first < 0) return blocks;
  let last = blocks.length - 1;
  while (!filled(blocks[last])) last--;
  if (keep) return blocks.slice(first, last + 1);
  for (const block of blocks.slice(first, last + 1)) if (!filled(block)) modelPruneBlock(doc, block);
  return blocks.filter(filled);
}

/**
 * Contiguous sibling paragraphs become one tight list with an item each, and
 * the list is handed back — or null when they are not that.
 *
 * The list and its items come from `modelParse` of a template carrying the
 * right markers, which is where their tokens and their recorded affixes come
 * from; each paragraph is then moved into its item in place of the template's,
 * hidden the way a tight list hides it. Inside a quote the chain comes along,
 * and inside an item the markers start at that item's content column, since a
 * marker in this model is absolute. A heading cannot go into a list, which is
 * TODO 1.1.5's refusal from the other side, and nothing else but a paragraph is
 * taken either.
 */
function modelWrapList(doc, blocks, ordered, md, fallback) {
  blocks = modelFormatBlocks(doc, blocks);
  if (!blocks.length || blocks.some((block) => block.kind !== "paragraph" || !block.inlines)) return null;
  // An item's first paragraph cannot become a list: the item's first child
  // would be the list, and the model has no way to write the item's own marker
  // in front of the list's. The input layer never asks — a paragraph in an
  // item takes the unwrap-or-switch path — so this is a refusal on purpose
  // rather than a case left out.
  const opening = modelItemAffix(blocks[0]);
  if (opening && opening.first) return null;
  const run = modelSiblingRun(doc, blocks);
  if (!run) return null;
  const { siblings, at } = run;

  const style = modelListStyle(doc, ordered, fallback);
  const markers = blocks.map((_, i) => modelListMarker(style, ordered, i));
  const template = modelParse(markers.map((marker) => marker + "x").join("\n") + "\n", md);
  const list = template.blocks[0];
  if (template.blocks.length !== 1 || !list || list.kind !== "list" || list.children.length !== blocks.length) return null;

  const outer = modelItemAncestor(blocks[0]);
  const indent = outer && outer.contentIndent ? outer.contentIndent : "";
  const chain = blocks[0].quotePrefixes ? blocks[0].quotePrefixes : null;
  const last = blocks[blocks.length - 1];

  list.id = modelMintId(doc);
  list.source = null;
  list.parent = blocks[0].parent;
  list.quotePrefixes = chain ? chain.slice() : null;
  list.separator = last.separator;
  list.children.forEach((item, i) => {
    item.id = modelMintId(doc);
    item.source = null;
    item.quotePrefixes = chain ? chain.slice() : null;
    item.marker = indent + item.marker;
    if (item.contentIndent !== null) item.contentIndent = indent + item.contentIndent;
    else item.contentIndent = indent + " ".repeat(markers[i].length);
    const paragraph = blocks[i];
    paragraph.parent = item;
    paragraph.separator = "";
    modelSetParagraphHidden(paragraph, true);
    item.children = [paragraph];
    item.separator = i === blocks.length - 1 ? "" : "\n";
  });
  siblings.splice(at, run.count, list);
  for (const paragraph of blocks) {
    modelSetLeadingAffix(paragraph, "");
    modelTouch(paragraph);
  }
  // **A list beside a list of the same kind is one list** to the parser,
  // blank line or not, so the new one joins it rather than standing beside it
  // as a second list the file cannot hold.
  return modelJoinAdjacentList(doc, list, md);
}

// Whether two lists would read as one: the same type, and for bullets the same
// bullet character, which is what CommonMark keys a list on.
function modelListsJoin(a, b) {
  if (!a || !b || a.kind !== "list" || b.kind !== "list") return false;
  if (modelListOrdered(a) !== modelListOrdered(b)) return false;
  const key = (list) => {
    const item = list.children.find((child) => child.marker);
    const marker = item ? item.marker.replace(/^[ \t]*/, "") : "";
    return modelListOrdered(list) ? (MODEL_ORDERED_ITEM.exec(item.marker) || [])[3] : marker[0];
  };
  return key(a) === key(b);
}

// Give an item a new marker. Where its content indent was the marker's width,
// it follows the new width, and everything under it moves by the columns the
// width moved: `9.` becoming `10.` takes the continuation lines one column
// right, or they stop continuing it. An indent written wider than its marker
// is the author's and stays, as `modelNextMarker` keeps it, while it is still
// wide enough to continue the item.
//
// What is under it does not move when it holds a code block in a quote with
// a tab in its indent (`modelMoveCodeTabbed`): a narrower number keeps the
// old width in its pad, up to four spaces, and past them in leading zeros,
// which every parser reads as the same number — five spaces would read the
// item's text as code, and a marker written alone on its line keeps no pad,
// so there it is zeros only. A wider number, or one the zeros would take past
// the nine digits a marker may have, is not written, the item keeping the one
// it had, and this returns false so that a list's head can make the list
// start at it (`modelRenumberHead`); so is a number whose pad holds a tab,
// unless the item is one line of text. A list that may start only at 1, under a
// paragraph line, never asks for a wider one.
function modelRenumberItem(item, marker) {
  const was = item.marker || "";
  if (marker === was) return true;
  const widths = (to) => item.contentIndent === null || item.contentIndent.length === was.length ||
    item.contentIndent.length < to.length;
  // An item written with its marker alone on its line holds that line as a
  // gap block, so the marker is in the gap's bytes rather than an affix; that
  // line is rewritten in place, and only what is under it moves.
  const head = item.children && item.children[0];
  const alone = was.trimEnd();
  const markerLine = !!head && head.kind === "gap" && head.source != null && !!alone && head.source.trimEnd().endsWith(alone);
  // A pad holding a tab reaches its content column by tab stop, which a
  // change in the number's width moves or not depending on where the line
  // starts; what is under the item cannot be moved to match by counting
  // characters, so the number is kept, as a wider one is below.
  const kids = item.children || [];
  const oneLine = !kids.length || (kids.length === 1 && kids[0].kind === "paragraph" && !!kids[0].inlines &&
    !modelInlineSpansLines(kids[0].inlines));
  if (/[.)][ \t]*\t/.test(was) && marker.length !== was.length && !oneLine) return false;
  if (widths(marker) && marker.length !== was.length && modelMoveCodeTabbed(item.children || [])) {
    if (marker.length > was.length) return false;
    const parts = MODEL_ORDERED_MARKER.exec(marker);
    const short = was.length - marker.length;
    const pad = parts ? parts[3].length - 1 : 0;
    const spaces = markerLine ? 0 : Math.min(short, Math.max(0, 4 - pad));
    if (spaces < short && (!parts || parts[2].length + short - spaces > 9)) return false;
    marker = spaces === short ? marker + " ".repeat(short)
      : parts[1] + "0".repeat(short - spaces) + parts[2] + parts[3] + " ".repeat(spaces);
  }
  const follows = widths(marker);
  const columns = follows ? marker.length - was.length : 0;
  // The marker is written in the first leaf's affix, so every leaf is
  // re-affixed even when nothing moves.
  const leaves = modelFlatten({ blocks: item.children || [] }).filter((node) => !node.children);
  const extras = new Map(leaves.map((leaf) => [leaf, modelBlockExtra(leaf)]));
  const lead = /^[ \t]*/.exec(was)[0];
  item.marker = marker;
  if (follows) item.contentIndent = lead + " ".repeat(marker.length - lead.length);
  for (const child of item.children || []) {
    if (markerLine && child === head) continue;
    modelShiftUnder(child, columns, extras);
  }
  if (markerLine) {
    const bytes = head.source.trimEnd();
    const source = bytes.slice(0, bytes.length - alone.length) + marker.trimEnd() + head.source.slice(bytes.length);
    modelTouch(head);
    head.source = source;
  }
  return true;
}

// Whether inline nodes are written over more than one line: a break, or a
// line ending anywhere in what a node records of its bytes — a code span's
// content, a link's destination or title — which the text on screen does not
// show (`modelInlineText` reads a code span's line ending as a space and a
// link's destination not at all). A string field holding one says so, or an
// attribute of its token, which a rebuilt link or image writes its title from.
function modelInlineSpansLines(nodes) {
  for (const node of nodes || []) {
    if (node.kind === "softbreak" || node.kind === "hardbreak") return true;
    for (const value of Object.values(node)) if (typeof value === "string" && value.includes("\n")) return true;
    // A link or image whose tail is rebuilt writes its title from its token.
    for (const [, value] of (node.token && node.token.attrs) || []) {
      if (typeof value === "string" && value.includes("\n")) return true;
    }
    if (node.children && modelInlineSpansLines(node.children)) return true;
  }
  return false;
}

// The number an ordered list's open token says it starts at. markdown-it sets
// the attribute only when it is not 1, and 0 is a start like any other.
function modelOrderedStart(open) {
  const start = open.attrGet("start");
  return start === null || start === undefined ? 1 : Number(start);
}

// Touch an item. One with no children is a line holding its marker alone and
// has nothing for the emitter to compose it from, so its line is written
// again from its quote chain and marker.
function modelTouchItem(item) {
  modelTouch(item);
  if (!item.children || !item.children.length) {
    item.source = ((item.quotePrefixes && item.quotePrefixes[0]) || "") + (item.marker || "").replace(/[ \t]+$/, "");
  }
}

// Write `item` with the start of the ordered `list` it now heads, keeping its
// own indent, delimiter and pad. The screen numbers a list from its start and
// the file from its first marker, so every edit that gives a list a new head
// comes through here (tasks/ordered-list-loses-first-item.md).
function modelRenumberHead(list, item) {
  if (!modelListOrdered(list) || !list.children || list.children[0] !== item) return;
  const digits = MODEL_ORDERED_MARKER.exec(item.marker || "");
  const start = modelOrderedStart(list.tokens[0]);
  if (!digits || Number(digits[2]) === start) return;
  if (modelRenumberItem(item, digits[1] + String(start) + digits[3])) {
    modelTouchItem(item);
    return;
  }
  // The number was kept: the list starts at it, so the screen shows the
  // number the file reads back.
  const open = modelCloneToken(list.tokens[0]);
  if (Array.isArray(open.attrs)) open.attrs = open.attrs.filter(([name]) => name !== "start");
  if (Number(digits[2]) !== 1) open.attrs = [...(open.attrs || []), ["start", String(Number(digits[2]))]];
  if (open.attrs && !open.attrs.length) open.attrs = null;
  list.tokens = [open, ...list.tokens.slice(1)];
}

// Make a new ordered list start at 1, on its own copy of the open token. A
// sublist made under an item follows the item's paragraph on the next line,
// and only a list starting at 1 may: any other number reads as that
// paragraph's text.
function modelRestartList(list) {
  if (!modelListOrdered(list)) return;
  const open = modelCloneToken(list.tokens[0]);
  if (Array.isArray(open.attrs)) open.attrs = open.attrs.filter(([name]) => name !== "start");
  if (open.attrs && !open.attrs.length) open.attrs = null;
  list.tokens = [open, ...list.tokens.slice(1)];
}

// Join a list to the list just before it and the one just after it, where they
// would read as one, and hand back the list that holds the items.
//
// `keep` keeps the separator that was between them in the file, blank line and
// all, so a list switched to sit beside another leaves the author's bytes
// alone — the joined list is then loose, which is what the file says. Without
// it the join is tight, which is right for a list just made by wrapping, the
// way a new item joins the list it is added to.
function modelJoinAdjacentList(doc, list, md, keep = false, needed = []) {
  let host = list;
  const moved = list.children.slice();
  let offset = 0;
  const siblings = modelSiblings(doc, list);
  // **A gap between two lists that would read as one is taken out, and the
  // lists join across it** (TODO 1.12, decided by the user on 2026-11-19).
  // Markdown keeps two lists of a kind apart only with something between
  // them that is not a blank line, so the file would reopen as one list and
  // without the gap whatever the screen drew.
  const gapsBeside = (from, step) => {
    const gaps = [];
    for (let i = from; siblings[i] && siblings[i].kind === "paragraph" && !siblings[i].children &&
      siblings[i].inlines && modelIsEmptyBlock(siblings[i]) && !needed.includes(siblings[i]); i += step) gaps.push(siblings[i]);
    return gaps;
  };
  const joinAcross = (gaps, other) => {
    if (!gaps.length || !modelListsJoin(other, list)) return;
    for (const gap of gaps) siblings.splice(siblings.indexOf(gap), 1);
  };
  {
    const at = siblings.indexOf(list);
    const gaps = gapsBeside(at - 1, -1);
    joinAcross(gaps, siblings[at - 1 - gaps.length] || null);
  }
  {
    const at = siblings.indexOf(list);
    const gaps = gapsBeside(at + 1, 1);
    joinAcross(gaps, siblings[at + 1 + gaps.length] || null);
  }
  const at = siblings.indexOf(list);
  const before = at > 0 ? siblings[at - 1] : null;
  if (modelListsJoin(before, list)) {
    offset = before.children.length;
    modelAppendList(doc, before, list, keep ? before.separator : modelSiblingSeparator(doc, before.children[0]) ?? "\n");
    host = before;
  }
  const after = siblings[siblings.indexOf(host) + 1];
  if (modelListsJoin(host, after)) {
    modelAppendList(doc, host, after, keep ? host.separator : modelSiblingSeparator(doc, host.children[0]) ?? "\n");
  }
  if (host !== list || host.children.length !== moved.length) {
    // Numbering carries on from a list this one joined the end of, unless the
    // document writes every number as 1. **Only this list's own items are
    // renumbered**: markdown takes a list's numbering from its first item, so
    // the numbers on the items it joined are left exactly as written.
    if (modelListOrdered(host) && offset) {
      const style = modelListStyle(doc, true);
      moved.forEach((item, i) => {
        const lead = /^[ \t]*/.exec(item.marker || "")[0];
        modelRenumberItem(item, lead + modelListMarker(style, true, offset + i));
      });
    }
    // The items that moved, and the list itself; the ones it joined keep their
    // bytes.
    for (const item of moved) modelTouchItem(item);
    modelTouch(host);
  }
  return host;
}

// Move every item of `after` onto the end of `before`, the list just before
// it, `between` written between the two runs, and take `after` out. The items
// keep their bytes: they stand at the same depth they stood.
function modelAppendList(doc, before, after, between) {
  const siblings = modelSiblings(doc, after);
  before.children[before.children.length - 1].separator = between;
  for (const item of after.children) {
    item.parent = before;
    before.children.push(item);
  }
  before.separator = after.separator;
  siblings.splice(siblings.indexOf(after), 1);
}

/**
 * After a list operation, the parser is asked what the document now says
 * around `block`: its top-level block and the one either side of it, emitted
 * and parsed again. **Whether a list is tight or loose is the parser's
 * decision**, and it decides which paragraphs it hides, so their hidden flags
 * are copied from its answer. If it sees a different shape at all — a list
 * that merged, a paragraph that became a lazy continuation — this says no, and
 * the caller, which ran the operation on a fork, refuses it.
 */
function modelSettleLists(doc, block, md) {
  let top = block;
  while (top && top.parent) top = top.parent;
  const index = doc.blocks.indexOf(top);
  if (index < 0) return false;
  const chunk = doc.blocks.slice(Math.max(0, index - 1), index + 2);
  let src;
  try {
    src = modelSerialise({ prefix: "", blocks: chunk }, (leaf) => modelEmitLeaf(leaf, md, doc));
  } catch (error) {
    return false;
  }
  const parsed = modelParse(src, md);
  // An empty paragraph is the model's place for a caret and writes nothing, so
  // the parser cannot see it; it is left out of the comparison on this side.
  // At the top level between two blocks it writes a blank line (TODO 1.12),
  // which `modelParse` reads back as an empty paragraph of its own — so those
  // are left out on the parser's side, and the two lists still line up.
  // An empty cell is not one of those: `| |` is in the file and parses to a
  // cell.
  const writes = (b) => b.kind === "cell" || !(!b.children && b.inlines && modelIsEmptyBlock(b));
  const shape = (list) => list.map((b) => b.kind + (b.children ? b.children.filter(writes).length : ""));
  const mine = modelFlatten({ blocks: chunk }).filter(writes);
  const theirs = modelFlatten({ blocks: parsed.blocks }).filter((b) => !(b.kind === "paragraph" && b.source === ""));
  if (shape(mine).join() !== shape(theirs).join()) return false;
  mine.forEach((leaf, i) => {
    // The renderer looks one token back, so the hidden token before each block
    // is the parser's answer too.
    leaf.hiddenBefore = theirs[i].hiddenBefore ? modelCloneToken(theirs[i].hiddenBefore) : null;
    // A container renders only its own open and close, and keeps the tokens
    // between for the renderer's look-ahead, which decides whether a newline
    // follows `<li>`. So a container takes the parser's tokens whole.
    if (leaf.children) {
      leaf.tokens = theirs[i].tokens.map((token) => modelCloneToken(token));
      return;
    }
    if (leaf.kind !== "paragraph") return;
    const open = theirs[i].tokens.find((token) => token.type === "paragraph_open");
    if (open) modelSetParagraphHidden(leaf, !!open.hidden);
  });
  return true;
}

// Move every leaf under `block` by `columns`: each nested marker and indent,
// each source leaf's lines, and each inline leaf re-affixed from where it now
// sits. `extras` is each leaf's own indent beyond its opener, read before the
// move, since afterwards its position no longer describes its bytes.
//
// **A quote the move carries moves by its chain** (tasks/quote-under-nested-item.md):
// the indent in front of its `>` is in each line's recorded chain and in each
// source line, and the items inside it count their markers from the quote's
// own column, so those are left alone. A source line under a quote the
// moved block is already inside moves behind that quote's chain.
function modelShiftUnder(block, columns, extras) {
  const all = modelFlatten({ blocks: [block] });
  let outer = 0;
  for (let node = block.parent; node; node = node.parent) if (node.kind === "quote") outer += 1;
  // Under a quote inside the moved block, which moves with its chain.
  const quoted = (node) => {
    for (let at = node.parent; at && node !== block; at = at.parent) {
      if (at.kind === "quote") return true;
      if (at === block) break;
    }
    return false;
  };
  for (const node of all) {
    if (!columns) break;
    // A table writes each line's prefix as recorded until it has none, and
    // then from where it stands, which is what a move needs.
    if (node.kind === "table") node.tablePrefixes = null;
    if (quoted(node)) {
      if (node.quotePrefixes) node.quotePrefixes = node.quotePrefixes.map((prefix) => modelShiftAtLevel(prefix, outer, columns));
      continue;
    }
    if (node.kind !== "item") continue;
    node.marker = modelReindentMarker(node.marker, columns);
    if (node.contentIndent !== null) node.contentIndent = modelShiftIndent(node.contentIndent, columns);
  }
  for (const leaf of all.filter((node) => !node.children)) {
    if (leaf.inlines) {
      modelSetLeadingAffix(leaf, extras.get(leaf) || "");
      modelTouch(leaf);
    } else if (leaf.source != null) {
      const quote = quoted(leaf);
      const bytes = outer || quote
        ? leaf.source.split("\n").map((line) => modelShiftAtLevel(line, outer, columns, quote)).join("\n")
        : modelShiftSource(leaf.source, columns);
      modelTouch(leaf);
      leaf.source = bytes;
    }
  }
}

/**
 * Whether moving these blocks would move a code block inside a quote whose
 * lines hold a tab in their indent, quote chain included.
 *
 * Past its container's column such an indent is the code's own text, and
 * where the parser puts that column behind a `>` — a tab after the marker,
 * a second `>`, a tab-padded marker — is counted in ways no shift here
 * reproduces in every shape, so a move would change what the code says.
 * Erez chose on 2026-12-08 that a move holding one does nothing
 * (tasks/quote-under-nested-item.md); tasks/code-tab-shifted-by-move.md
 * holds moving it properly.
 */
function modelMoveCodeTabbed(blocks) {
  return modelFlatten({ blocks }).some((leaf) => {
    if (!modelBearsSource(leaf) || leaf.source == null) return false;
    let depth = 0;
    for (let at = leaf.parent; at; at = at.parent) if (at.kind === "quote") depth += 1;
    if (!depth) return false;
    return leaf.source.split("\n").some((line) => {
      const chain = modelQuotePrefix(line, depth);
      return /\t/.test(chain + /^[ \t]*/.exec(line.slice(chain.length))[0]);
    });
  });
}

// A line's indent behind its first `level` quote markers moved by `columns`;
// a line with fewer markers than that, a lazy one, and a blank one are left as
// they are. `modelShiftSource`, outside any quote, does move a blank line's
// whitespace, which nobody sees and D3 leaves out of fidelity.
//
// `quote` says the line is a quote's own, one under a quote inside the moved
// block, so the indent in front of that quote's `>` is what moves; otherwise
// it is a code line, and a tab in its indent is never moved here, since no
// move reaches one (`modelMoveCodeTabbed`).
function modelShiftAtLevel(line, level, columns, quote = true) {
  if (!columns || !line) return line;
  let at = 0;
  for (let i = 0; i < level; i += 1) {
    const match = MODEL_QUOTE_MARKER.exec(line.slice(at));
    if (!match) return line;
    at += match[0].length;
  }
  if (!line.slice(at).trim()) return line;
  const lead = /^[ \t]*/.exec(line.slice(at))[0];
  // A tab's stops are counted from the line's start, behind a `>` as well,
  // so the indent in front of a quote's `>` is rebuilt to the column it moves
  // to when it holds one: the tabs that still fit, then spaces. A whole tab
  // added or taken for two columns moved a quote four, past its item's
  // content or short of it, and it read back as code.
  let moved;
  if (quote && lead.includes("\t")) {
    const base = modelIndentColumn(line.slice(0, at));
    const target = Math.max(base, modelIndentColumn(line.slice(0, at) + lead) + columns);
    let column = base;
    moved = "";
    for (const character of lead) {
      const next = character === "\t" ? column + 4 - (column % 4) : column + 1;
      if (next > target) break;
      moved += character;
      column = next;
    }
    moved += " ".repeat(target - column);
  } else {
    moved = modelShiftIndent(lead, columns);
  }
  return line.slice(0, at) + moved + line.slice(at + lead.length);
}

/**
 * The given items' contents move out to their list's own level, splitting the
 * list around them, and the blocks that moved are handed back.
 *
 * `modelLiftItem` generalised past the empty item, with `modelMoveItem`'s
 * shift: everything under a lifted item moves out by the item's content column,
 * since the indent is absolute. A paragraph lifted out of a tight list stops
 * being hidden, unless where it lands is a tight list itself. An empty item
 * becomes an empty paragraph, which emits nothing until something is typed —
 * except at the top level between two blocks, where it is a gap and writes a
 * blank line (TODO 1.12).
 */
function modelUnwrapItems(doc, list, items, md) {
  if (!list || list.kind !== "list" || !items.length) return null;
  if (modelMoveCodeTabbed(items)) return null;
  const indexes = items.map((item) => list.children.indexOf(item)).sort((a, b) => a - b);
  if (indexes[0] < 0 || indexes.some((index, i) => i && index !== indexes[i - 1] + 1)) return null;
  const siblings = modelSiblings(doc, list);
  const at = siblings.indexOf(list);
  if (at < 0) return null;

  const before = list.children.slice(0, indexes[0]);
  const chosen = list.children.slice(indexes[0], indexes[indexes.length - 1] + 1);
  const after = list.children.slice(indexes[indexes.length - 1] + 1);
  const blank = modelBlankSeparator(list);
  const ending = list.separator;

  const lifted = [];
  for (const item of chosen) {
    if (!item.children || !item.children.length) {
      const paragraph = modelParagraphBlock(doc, md);
      paragraph.parent = list.parent;
      paragraph.quotePrefixes = item.quotePrefixes ? item.quotePrefixes.slice() : null;
      lifted.push(paragraph);
      continue;
    }
    const columns = modelMarkerColumn(item.marker) - modelIndentColumn(item.contentIndent || "");
    const leaves = modelFlatten({ blocks: item.children }).filter((node) => !node.children);
    const extras = new Map(leaves.map((leaf) => [leaf, modelBlockExtra(leaf)]));
    for (const child of item.children) {
      child.parent = list.parent;
      lifted.push({ child, columns, extras });
    }
  }

  const made = [];
  if (before.length) {
    list.children = before;
    before[before.length - 1].separator = "";
    list.separator = blank;
    made.push(list);
  }
  const moved = lifted.map((entry) => (entry.child ? entry.child : entry));
  moved.forEach((block, i) => { block.separator = i === moved.length - 1 && !after.length ? ending : blank; });
  made.push(...moved);
  if (after.length) {
    const rest = modelContainerLike(doc, list);
    rest.children = after;
    for (const item of after) item.parent = rest;
    after[after.length - 1].separator = "";
    rest.separator = ending;
    rest.parent = list.parent;
    made.push(rest);
    modelRenumberHead(rest, after[0]);
    modelTouch(rest);
  }
  siblings.splice(at, 1, ...made);
  // A block lifted to sit straight after a paragraph that a single newline
  // joined to the list would read as that paragraph's continuation, so the
  // separator before it becomes a blank line.
  if (!before.length && at > 0 && !/\n[ \t>]*\n/.test(siblings[at - 1].separator)) {
    siblings[at - 1].separator = blank;
  }

  for (const entry of lifted) {
    if (!entry.child) { modelSetLeadingAffix(entry, ""); modelTouch(entry); continue; }
    modelShiftUnder(entry.child, entry.columns, entry.extras);
    for (const leaf of modelFlatten({ blocks: [entry.child] })) {
      if (leaf.kind === "paragraph" && modelItemAncestor(leaf) === modelItemAncestor(entry.child)) {
        modelSetParagraphHidden(leaf, modelListHidesParagraphs(leaf));
      }
    }
  }
  if (made.includes(list)) modelTouch(list);
  if (list.parent) modelTouch(list.parent);
  return moved;
}

/**
 * A list switches between bullets and numbers, every one of its own items
 * taking the new marker. Returns whether it changed.
 *
 * The open and close tokens come from a template of the other type. Where an
 * item's marker changes width, everything under it shifts by the difference,
 * the way an outdent shifts it. **A nested list is left as it is**: it is a
 * list of its own, and may be the other type on purpose.
 */
function modelSwitchList(doc, list, ordered, md, fallback) {
  if (!list || list.kind !== "list" || modelListOrdered(list) === ordered) return false;
  if (modelMoveCodeTabbed([list])) return false;
  const template = modelParse((ordered ? "1. x" : "- x") + "\n", md).blocks[0];
  if (!template || template.kind !== "list") return false;
  const open = modelCloneToken(template.tokens[0]);
  const close = modelCloneToken(template.tokens[template.tokens.length - 1]);
  const itemOpen = template.children[0].tokens[0];
  const itemClose = template.children[0].tokens[template.children[0].tokens.length - 1];
  const style = modelListStyle(doc, ordered, fallback);

  list.tokens = [open, ...list.tokens.slice(1, -1), close];
  list.children.forEach((item, i) => {
    if (item.kind !== "item") return;
    const lead = /^[ \t]*/.exec(item.marker || "")[0];
    const marker = lead + modelListMarker(style, ordered, i);
    const leaves = modelFlatten({ blocks: item.children || [] }).filter((node) => !node.children);
    const extras = new Map(leaves.map((leaf) => [leaf, modelBlockExtra(leaf)]));
    const columns = (marker.length - lead.length) - ((item.marker || "").length - lead.length);
    item.marker = marker;
    item.contentIndent = lead + " ".repeat(marker.length - lead.length);
    item.tokens = [modelCloneToken(itemOpen), ...item.tokens.slice(1, -1), modelCloneToken(itemClose)];
    for (const child of item.children || []) modelShiftUnder(child, columns, extras);
    modelTouchItem(item);
  });
  modelTouch(list);
  return true;
}

// ── Blockquote ───────────────────────────────────────────────────────────────
//
// Stage 3's slice 1, TODO 1.1.6. A quote is already a container in this model
// and every block inside one records its chain; what was missing is a way to
// make one or take one away.
//
// **Both are done as text and then parsed**, because a wrap or an unwrap
// rewrites every line it touches — there are no bytes inside it to keep — and
// a quote inside a list item splits its prefix between `quotePrefixes` and
// `leadingAffix` (`- > a` records the chain `""` and the affix `"- > "`), which
// no hand-written re-chaining gets right first time. So the top-level block
// holding the change is emitted, `> ` is added or taken off each line at the
// column its outer containers end, and the result goes back through
// `modelParse` with the document's reference definitions in its env. Every
// leaf the parse hands back takes the id of the leaf it replaces, in order,
// which is what keeps the caret; a parse that hands back different leaves is a
// refusal.

// What an empty paragraph is written as while it goes through the parser,
// since it otherwise writes nothing and the parser would lose it. A private-use
// character, so no document has one to be confused with.
const MODEL_QUOTE_HOLDER = "";

// The nearest quote a block is inside, or null.
function modelQuoteAncestor(block) {
  for (let node = block && block.parent; node; node = node.parent) {
    if (node.kind === "quote") return node;
  }
  return null;
}

// A block's containers, outermost first, not counting the block itself.
function modelAncestors(block) {
  const out = [];
  for (let node = block.parent; node; node = node.parent) out.unshift(node);
  return out;
}

// The items whose first line is this block's first line: every item above it
// reached by first children alone.
function modelFirstOf(block) {
  const out = new Set();
  for (let node = block; node.parent; node = node.parent) {
    const parent = node.parent;
    if (parent.leading !== "" || parent.children[0] !== node) break;
    if (parent.kind === "item") out.add(parent);
  }
  return out;
}

// One leaf as the quote commands write it: the emitter, except that an empty
// paragraph holds `MODEL_QUOTE_HOLDER` so the parse can see it.
function modelQuoteEmitter(md, doc) {
  return (leaf) => {
    if (leaf.kind === "paragraph" && leaf.inlines && modelIsEmptyBlock(leaf)) {
      return modelEmitLeaf({ ...leaf, inlines: [modelTextNode(MODEL_QUOTE_HOLDER)] }, md, doc);
    }
    return modelEmitLeaf(leaf, md, doc);
  };
}

/**
 * Where the bytes the containers above a run put in front of one of its lines
 * end, and what they would be on a blank line: `{ pos, blank }`. `blank` is
 * untrimmed, since what goes after it decides whether its indent is needed.
 *
 * Read off the line rather than recomputed, a container at a time: a quote
 * takes its marker if the line has one — a lazy line has none — and an item
 * takes its marker on its first line and its continuation indent on every
 * other. **An item's marker is absolute from the end of the chain before it**,
 * which is how 1b records it, so an item is measured from there and not from
 * wherever the item above it ended. A lazy line inside an item has less indent
 * than the item's and is taken as far as its own whitespace goes.
 */
function modelOuterPrefix(line, ancestors, firsts) {
  let pos = 0;
  let base = 0;
  let blank = "";
  let chain = "";
  for (const node of ancestors) {
    if (node.kind === "quote") {
      const match = MODEL_QUOTE_MARKER.exec(line.slice(pos));
      if (match) pos += match[0].length;
      base = pos;
      chain = blank = chain + "> ";
    } else if (node.kind === "item") {
      const rest = line.slice(base);
      const own = firsts.has(node) ? node.marker : node.contentIndent;
      if (own !== null && rest.startsWith(own)) pos = base + own.length;
      else pos = Math.max(pos, base + /^[ \t]*/.exec(rest)[0].length);
      blank = chain + (node.contentIndent || "");
    }
  }
  return { pos, blank };
}

// A run of sibling blocks as lines, each saying which block of the run wrote
// it, or -1 for a blank line between two of them. Joined the way
// `modelJoinBlocks` joins a container's children. The quote commands hand it an
// emitter that writes an empty paragraph as a placeholder, so a gap goes
// through a wrap or an unwrap as a block (TODO 1.12's stage 5).
function modelRunLines(blocks, emit) {
  const lines = [];
  let separator = "";
  let started = false;
  blocks.forEach((block, i) => {
    // A gap read from a file holds `""` as its source, which would answer for
    // it without the emitter, and the quote commands' emitter is what gives an
    // empty paragraph the placeholder the parse needs to see it.
    const bytes = block.source === "" && block.kind === "paragraph" ? emit(block) : modelEmitBlock(block, emit);
    if (bytes === "") {
      if (started) separator = block.separator;
      return;
    }
    if (started) for (const text of separator.split("\n").slice(1, -1)) lines.push({ text, owner: -1 });
    for (const text of bytes.split("\n")) lines.push({ text, owner: i });
    separator = block.separator;
    started = true;
  });
  return lines;
}

/**
 * `parent`'s children `from` to `to` replaced by `bytes`, and the top-level
 * block holding them parsed again. Hands back the new top-level blocks, or null
 * when the parse does not give back the leaves that went in.
 *
 * `parent` null is the document itself, and then only the run is parsed.
 */
function modelQuoteReplace(doc, parent, from, to, bytes, md) {
  const emit = modelQuoteEmitter(md, doc);
  let index;
  let count;
  let text;
  let old;
  if (!parent) {
    index = from;
    count = to - from + 1;
    text = bytes;
    old = doc.blocks.slice(from, to + 1);
  } else {
    let top = parent;
    while (top.parent) top = top.parent;
    index = doc.blocks.indexOf(top);
    if (index < 0) return null;
    count = 1;
    old = [top];
    // A shallow copy of each container from the top down to `parent`, emitted
    // instead of the real ones, so nothing in the document is written to until
    // the parse has said yes.
    const copy = (node) => {
      const kids = node === parent
        ? [...node.children.slice(0, from),
          { kind: "raw", source: bytes, separator: node.children[to].separator, children: null },
          ...node.children.slice(to + 1)]
        : node.children.map((child) => (child === path[path.indexOf(node) + 1] ? copy(child) : child));
      return { ...node, source: null, children: kids };
    };
    const path = [...modelAncestors(parent), parent];
    try {
      text = modelEmitBlock(copy(top), emit);
    } catch (error) {
      return null;
    }
  }

  const parsed = modelParse(text, md, modelReferenceEnv(doc, md));
  if (parsed.prefix !== "" || !parsed.blocks.length) return null;
  const leaves = (blocks) => modelFlatten({ blocks }).filter((block) => !block.children && block.kind !== "gap");
  const before = leaves(old);
  // A gap goes in as a block and comes back as one (TODO 1.12's stage 5): the
  // quote commands write an empty paragraph as a placeholder, and a quote's own
  // gaps are blocks since the parse reads them.
  const after = leaves(parsed.blocks);
  if (before.length !== after.length || before.some((block, i) => block.kind !== after[i].kind)) return null;

  for (const block of modelFlatten(parsed)) block.id = modelMintId(doc);
  before.forEach((block, i) => {
    const fresh = after[i];
    fresh.id = block.id;
    // An empty paragraph went in holding its placeholder, and comes back
    // empty — with the chain and the affix the parse recorded for it, so the
    // first thing typed into it is written where it now sits.
    if (block.kind === "paragraph" && block.inlines && modelIsEmptyBlock(block)) {
      fresh.inlines = [];
      fresh.inline.content = "";
      fresh.inline.children = [];
      modelTouch(fresh);
    }
  });
  // **A gap that went in as a placeholder comes back between two blank `>`
  // lines**, where one read from a file stands after one with the other in
  // its separator: it is put into that shape, so removing it later takes its
  // blank line with it.
  for (const fresh of after) {
    const quote = fresh.parent;
    if (!quote || quote.kind !== "quote" || fresh.kind !== "paragraph" || !modelIsEmptyBlock(fresh)) continue;
    const kids = quote.children;
    const at = kids.indexOf(fresh);
    const next = kids[at + 1];
    const prev = kids[at - 1];
    if (!next || !prev || next.kind !== "gap" || prev.kind !== "gap" || next.source === null) continue;
    if (!next.source.split("\n").every((line) => MODEL_QUOTE_BLANK.test(line)) || next.source.includes("\n")) continue;
    fresh.separator = "\n" + next.source + next.separator;
    kids.splice(at + 1, 1);
  }
  // The top-level container keeps its id too, when one was parsed again; at
  // the top level `old` is the run itself and its leaves already have theirs.
  if (parent && parsed.blocks.length === 1) parsed.blocks[0].id = old[0].id;
  parsed.blocks[parsed.blocks.length - 1].separator = old[old.length - 1].separator;
  doc.blocks.splice(index, count, ...parsed.blocks);
  return parsed.blocks;
}

/**
 * Wrap a run of sibling blocks in one quote. `blocks` are `parent`'s children
 * `from` to `to`; `parent` is null at the top level, or an item.
 *
 * Every line of the run gets `> ` where the containers outside it end, so a
 * paragraph in a bullet becomes `- > text`, and a blank line between two of
 * them becomes `>`, or the quote would end there. **A quote in the run is
 * dissolved into the new one** rather than nested inside it: its lines already
 * carry the marker, so they are left as they are. That includes a quote
 * directly beside the run, which is taken into it.
 */
function modelWrapQuote(doc, parent, from, to, md) {
  const siblings = parent ? parent.children : doc.blocks;
  // A quote straight before or after joins the new one, so quoting the
  // paragraph between two quotes makes one quote of the three — and taking a
  // block out of a quote and putting it back gives back the quote it was in.
  if (from > 0 && siblings[from - 1].kind === "quote") from -= 1;
  if (to + 1 < siblings.length && siblings[to + 1].kind === "quote") to += 1;
  const run = siblings.slice(from, to + 1);
  if (!run.length) return null;
  const ancestors = parent ? [...modelAncestors(parent), parent] : [];
  if (ancestors.some((node) => node.kind === "quote" || (node.kind === "item" && node.marker === null))) return null;
  const firsts = modelFirstOf(run[0]);
  let lines;
  try {
    lines = modelRunLines(run, modelQuoteEmitter(md, doc));
  } catch (error) {
    return null;
  }
  const out = lines.map((line, i) => {
    const outer = modelOuterPrefix(line.text, ancestors, i === 0 ? firsts : new Set());
    // Trimmed after the marker goes on, not before: in an item the indent is
    // what keeps the line inside the item, and `>` at column 0 ends the list.
    if (line.text.trim() === "") return (outer.blank + ">").replace(/[ \t]+$/, "");
    if (line.owner >= 0 && run[line.owner].kind === "quote") return line.text;
    return line.text.slice(0, outer.pos) + "> " + line.text.slice(outer.pos);
  });
  return modelQuoteReplace(doc, parent, from, to, out.join("\n"), md);
}

// Whether a block of a quote is nothing but the quote's own markers: the bare
// `>` lines that sit between two of its paragraphs. Dropped where a quote is
// cut, since at its edge one is a quoted blank line nobody meant to keep.
function modelBareQuoteLine(block) {
  return block.kind === "gap" && /^[ \t>]*$/.test(block.source || "") && !/\n/.test(block.source || "");
}

/**
 * Take a quote's children `from` to `to` out of it, splitting it around them:
 * the ones before stay in the quote, the ones after go into a second one, and
 * a blank line goes between each part. One level of `> ` comes off each line
 * that moves, at the column the containers outside the quote end.
 */
function modelUnwrapQuote(doc, quote, from, to, md) {
  if (!quote || quote.kind !== "quote" || !quote.children || quote.leading !== "") return null;
  const parent = quote.parent;
  const siblings = parent ? parent.children : doc.blocks;
  const at = siblings.indexOf(quote);
  if (at < 0) return null;
  const ancestors = modelAncestors(quote);
  if (ancestors.some((node) => node.kind === "item" && node.marker === null)) return null;
  const firsts = modelFirstOf(quote);

  const kids = quote.children;
  const part = (i) => (i < from ? 0 : i <= to ? 1 : 2);
  // Each part loses the bare marker lines at its own edges.
  const keep = kids.map(() => true);
  for (const which of [0, 1, 2]) {
    const own = kids.map((_, i) => i).filter((i) => part(i) === which);
    for (let k = 0; k < own.length && modelBareQuoteLine(kids[own[k]]); k++) keep[own[k]] = false;
    for (let k = own.length - 1; k >= 0 && keep[own[k]] && modelBareQuoteLine(kids[own[k]]); k--) keep[own[k]] = false;
  }

  let lines;
  try {
    lines = modelRunLines(kids, modelQuoteEmitter(md, doc));
  } catch (error) {
    return null;
  }
  const outerBlank = modelOuterPrefix("", ancestors, new Set()).blank.replace(/[ \t]+$/, "");
  const parts = [[], [], []];
  // A blank line between two children goes with them when they are in one
  // part, and is replaced by the outer blank line when it falls between parts.
  let previous = -1;
  lines.forEach((line, i) => {
    if (line.owner >= 0) previous = line.owner;
    const owner = line.owner >= 0 ? line.owner : previous;
    if (line.owner < 0) {
      const next = lines.slice(i).find((l) => l.owner >= 0);
      if (!next || part(next.owner) !== part(owner) || !keep[next.owner] || !keep[owner]) return;
    }
    if (!keep[owner]) return;
    const which = part(owner);
    if (which !== 1) {
      parts[which].push(line.text);
      return;
    }
    const outer = modelOuterPrefix(line.text, ancestors, i === 0 ? firsts : new Set());
    if (line.text.trim() === "") {
      parts[1].push(outerBlank);
      return;
    }
    let rest = line.text.slice(outer.pos);
    const match = MODEL_QUOTE_MARKER.exec(rest);
    if (match) rest = rest.slice(match[0].length);
    const head = line.text.slice(0, outer.pos);
    parts[1].push(rest.trim() === "" ? head.replace(/[ \t]+$/, "") : head + rest);
  });
  if (!parts[1].length) return null;
  const bytes = parts.filter((lines) => lines.length).map((lines) => lines.join("\n")).join("\n" + outerBlank + "\n");
  return modelQuoteReplace(doc, parent, at, at, bytes, md);
}

/**
 * The quote control, over the leaves a selection touches. Hands back
 * `{ block }`, a block to check the shape around, or null for a refusal.
 *
 * **Every leaf already quoted unwraps one level**, taking each leaf's block out
 * of its innermost quote; anything else wraps. What is wrapped is the run of
 * siblings that holds every leaf, under their nearest common container — but
 * inside a list that is each item's own blocks, item by item, since a quote
 * around part of a list would split the list. A table refuses, and so does a
 * leaf with no container that can hold a quote.
 *
 * It runs one group at a time and finds the next group's blocks again by id,
 * because each step parses its top-level block afresh and only the leaves keep
 * their ids.
 */
function modelToggleQuote(doc, leaves, md) {
  leaves = leaves.filter((leaf) => leaf.kind !== "gap");
  if (!leaves.length) return null;
  // **A quote keeps the gaps inside the selection** (TODO 1.12's stage 5,
  // superseding D32 for a quote): a gap is written inside one now, so wrapping
  // or unwrapping keeps it. The ones at the selection's edges are still left
  // out of it, as a list leaves them.
  leaves = modelFormatBlocks(doc, leaves, true);
  const ids = leaves.map((leaf) => leaf.id);
  const find = (group) => group.map((id) => modelBlockById(doc, id)).filter(Boolean);
  let made = null;

  if (leaves.every((leaf) => modelQuoteAncestor(leaf))) {
    const groups = new Map();
    for (const leaf of leaves) {
      const quote = modelQuoteAncestor(leaf);
      if (!groups.has(quote)) groups.set(quote, []);
      groups.get(quote).push(leaf.id);
    }
    for (const group of groups.values()) {
      const found = find(group);
      if (!found.length) return null;
      const quote = modelQuoteAncestor(found[0]);
      const indexes = found.map((leaf) => {
        let node = leaf;
        while (node.parent !== quote) node = node.parent;
        return quote.children.indexOf(node);
      });
      made = modelUnwrapQuote(doc, quote, Math.min(...indexes), Math.max(...indexes), md);
      if (!made) return null;
    }
    return made && { block: made[0] };
  }

  const chains = leaves.map((leaf) => [...modelAncestors(leaf), leaf]);
  let depth = 0;
  while (chains.every((chain) => depth < chain.length && chain[depth] === chains[0][depth])) depth++;
  // A single leaf is its own common ancestor, and is wrapped by itself.
  if (depth === chains[0].length) depth--;
  const common = depth > 0 ? chains[0][depth - 1] : null;
  if (common && /^(table|table-head|table-body|row)$/.test(common.kind)) return null;

  let groups;
  if (common && common.kind === "list") {
    const byItem = new Map();
    leaves.forEach((leaf, i) => {
      const item = chains[i][depth];
      if (!byItem.has(item)) byItem.set(item, []);
      byItem.get(item).push(ids[i]);
    });
    groups = [...byItem.values()];
  } else {
    groups = [ids];
  }
  for (const group of groups) {
    const found = find(group);
    if (!found.length) return null;
    const paths = found.map((leaf) => [...modelAncestors(leaf), leaf]);
    let level = 0;
    while (paths.every((path) => level < path.length && path[level] === paths[0][level])) level++;
    if (level === paths[0].length) level--;
    const parent = level > 0 ? paths[0][level - 1] : null;
    if (parent && parent.kind !== "item") return null;
    const siblings = parent ? parent.children : doc.blocks;
    const indexes = paths.map((path) => siblings.indexOf(path[level]));
    made = modelWrapQuote(doc, parent, Math.min(...indexes), Math.max(...indexes), md);
    if (!made) return null;
  }
  return made && { block: made[0] };
}

/**
 * Whether the selection is in a block format: "all", "mixed" or "none", over
 * the leaves it touches. What the Format menu's checkmark shows for Heading
 * 1–6, the two lists and Blockquote, the way `modelMarkState` answers for the
 * marks. A list is the innermost one a leaf is in, so a bullet nested in a
 * numbered item is a bullet; a quote is any quote around it.
 */
function modelBlockState(doc, selection, format) {
  const leaves = modelSelectedRanges(doc, selection).map((range) => range.block).filter((block) => block.kind !== "gap");
  if (!leaves.length) return "none";
  const heading = /^h([1-6])$/.exec(format);
  const has = (leaf) => {
    if (heading) return leaf.kind === "heading" && leaf.level === Number(heading[1]);
    if (format === "quote") return !!modelQuoteAncestor(leaf);
    if (format === "ul" || format === "ol") {
      const item = modelItemAncestor(leaf);
      return !!item && !!item.parent && item.parent.kind === "list" && modelListOrdered(item.parent) === (format === "ol");
    }
    return false;
  };
  const count = leaves.filter(has).length;
  return count === leaves.length ? "all" : count ? "mixed" : "none";
}

/**
 * Enter and Backspace at a quote's edge, the empty-item rules' twins. Hands
 * back where the caret goes, or null when neither applies and the key is an
 * ordinary one.
 *
 * **Enter on an empty paragraph in a quote leaves the quote**, splitting it
 * when the paragraph was in the middle. **Backspace at the start of a quote's
 * first block takes that block out of it.** An empty paragraph writes nothing
 * inside a quote, so the parse cannot carry it and it is moved by hand; a block with content
 * goes through `modelUnwrapQuote`. Moving an empty paragraph to the front of a
 * list item would leave the item's marker on nothing, so that one case is left
 * to the ordinary key.
 */
function modelQuoteKey(doc, block, md, backspace) {
  const quote = block && block.parent;
  if (!quote || quote.kind !== "quote" || !block.inlines) return null;
  const index = quote.children.indexOf(block);
  const empty = modelIsEmptyBlock(block);
  if (backspace) {
    if (quote.children.slice(0, index).some((child) => child.kind !== "gap")) return null;
  } else if (!empty) {
    return null;
  }
  if (!empty) {
    const made = modelUnwrapQuote(doc, quote, index, index, md);
    const moved = made && modelBlockById(doc, block.id);
    return moved ? { block: moved, offset: 0 } : null;
  }

  const before = quote.children.slice(0, index);
  const after = quote.children.slice(index + 1);
  while (before.length && modelBareQuoteLine(before[before.length - 1])) before.pop();
  while (after.length && modelBareQuoteLine(after[0])) after.shift();
  if (!before.length && after.length && modelFirstOf(quote).size) return null;
  const siblings = modelSiblings(doc, quote);
  const at = siblings.indexOf(quote);
  if (at < 0) return null;
  const blank = modelBlankSeparator(quote);
  const ending = quote.separator;

  modelUnshare(block);
  const made = [];
  if (before.length) {
    quote.children = before;
    before[before.length - 1].separator = "";
    quote.separator = blank;
    made.push(quote);
  }
  block.parent = quote.parent;
  block.quotePrefixes = quote.quotePrefixes && quote.quotePrefixes.length
    ? [quote.quotePrefixes[quote.quotePrefixes.length - 1]]
    : null;
  block.separator = after.length ? blank : ending;
  made.push(block);
  if (after.length) {
    const rest = modelContainerLike(doc, quote);
    rest.children = after;
    for (const child of after) child.parent = rest;
    after[after.length - 1].separator = "";
    rest.separator = ending;
    rest.parent = quote.parent;
    made.push(rest);
  }
  siblings.splice(at, 1, ...made);
  modelSetLeadingAffix(block, "");
  modelSetParagraphHidden(block, modelListHidesParagraphs(block));
  for (const container of made) if (container.children) modelTouch(container);
  modelTouch(block);
  return { block, offset: 0 };
}

// ── Insert and Clear ─────────────────────────────────────────────────────────
//
// Slice 7's step 7: the horizontal rule, the table of contents, and Clear.

// The parser's shape check, under the general name the step 7 commands use it
// by: the lists' settle step asks nothing about lists in particular.
function modelSettleShape(doc, block, md) {
  return modelSettleLists(doc, block, md);
}

// How this document writes a rule: an existing rule's bytes without the chain
// or indent in front of them, then the sniffed style, then `---`.
function modelRuleSpelling(doc, fallback) {
  for (const block of modelFlatten(doc)) {
    if (block.kind === "hr" && block.source) return block.source.trim().replace(/^[ \t>]*/, "");
  }
  return fallback || "---";
}

/**
 * A rule at the caret: `{ rule, at }`, where `at` is where the caret goes, or
 * null for a refusal.
 *
 * It is parsed from the document's own spelling and put in through
 * `modelInsertBlocks`, which splits the block the way a paste does. **The block
 * above it always gets a blank line**, because `---` straight under a line of
 * text is a setext underline, not a rule. And a rule as the last block gets a
 * paragraph after it, since a caret cannot sit in one — `modelEnsureBlock`.
 */
function modelInsertRule(doc, block, offset, md, fallback) {
  if (!block || !block.inlines) return null;
  const parsed = modelParse(modelRuleSpelling(doc, fallback) + "\n", md).blocks;
  if (parsed.length !== 1 || parsed[0].kind !== "hr") return null;
  const rule = parsed[0];
  const landed = modelInsertStandalone(doc, block, offset, rule, md);
  return landed && { rule, at: landed };
}

/**
 * A block with no text of its own put in at a position inside a leaf: the rule,
 * and since stage 3's slice 5 a table. Splits the block there the way a paste
 * does, and returns where the caret lands after it, or null for a refusal.
 */
function modelInsertStandalone(doc, block, offset, rule, md) {
  const landed = modelInsertBlocks(doc, block, offset, [rule]);
  if (!landed) return null;
  const siblings = modelSiblings(doc, rule);
  const index = siblings.indexOf(rule);
  // **A split that stays split is trimmed at the cut**, slice 4's rule: a
  // paste keeps the whitespace there because both halves rejoin around what it
  // inserts, and a rule leaves them apart, where a markdown block cannot carry
  // whitespace at its own edge.
  // A line break at the cut goes too: it would write a blank line of its own.
  const dropBreaks = (nodes, side) => {
    while (nodes.length) {
      const node = nodes[side < 0 ? 0 : nodes.length - 1];
      if (node.kind !== "softbreak" && node.kind !== "hardbreak") break;
      nodes.splice(side < 0 ? 0 : nodes.length - 1, 1);
    }
  };
  for (const [neighbour, side] of [[siblings[index - 1], 1], [siblings[index + 1], -1]]) {
    if (!neighbour || !neighbour.inlines) continue;
    modelUnshare(neighbour);
    for (let pass = 0; pass < 3; pass++) {
      dropBreaks(neighbour.inlines, side);
      modelInlineTrimEdge(neighbour.inlines, side);
    }
    if (neighbour.inline) neighbour.inline.children = modelInlineTokens(neighbour.inlines);
    modelTouch(neighbour);
  }
  if (index > 0 && !/\n[ \t>]*\n/.test(siblings[index - 1].separator)) {
    siblings[index - 1].separator = modelBlankSeparator(rule);
  }
  if (!/\n[ \t>]*\n/.test(rule.separator) && index + 1 < siblings.length) rule.separator = modelBlankSeparator(rule);
  modelEnsureBlock(doc, md);
  if (rule.parent) modelTouch(rule.parent);
  return landed;
}

/**
 * Blocks put in after a block's top-level ancestor, or at the start of the
 * document when there is no block. Adopted the way a paste adopts them, with
 * a blank line either side. The table of contents' way in.
 */
function modelInsertAfter(doc, block, blocks) {
  if (!blocks.length) return null;
  let top = block;
  while (top && top.parent) top = top.parent;
  const like = top || doc.blocks[0];
  if (like) modelAdoptBlocks(doc, blocks, like);
  for (const inserted of blocks) inserted.parent = null;
  const last = blocks[blocks.length - 1];
  if (top) {
    const index = doc.blocks.indexOf(top);
    last.separator = top.separator && /\n[ \t]*\n/.test(top.separator) ? top.separator : "\n\n";
    if (index === doc.blocks.length - 1) last.separator = top.separator || "\n";
    top.separator = "\n\n";
    doc.blocks.splice(index + 1, 0, ...blocks);
  } else {
    last.separator = doc.blocks.length ? "\n\n" : "\n";
    doc.blocks.unshift(...blocks);
  }
  return blocks[0];
}

/**
 * Clear: every block gone, and the one empty paragraph `modelEnsureBlock`
 * leaves for the caret. The same document Ctrl+A and Delete would leave, by a
 * route that cannot be refused: the merge Backspace runs will not cross a
 * table or a fence, so a deletion over everything could not be relied on to
 * empty a document that holds one.
 */
function modelClearDocument(doc, md) {
  doc.blocks = [];
  doc.prefix = "";
  return modelEnsureBlock(doc, md);
}

// ── Structure ────────────────────────────────────────────────────────────────
//
// Stage 2's slice 4. Stage 1 built the tree and only ever read it; slice 3's
// `modelInlineSplice` changes what is *inside* a block and cannot change how
// many blocks there are. What is here is the other half — put a block in, take
// one out, split one in two, join two into one — with the tiling invariant left
// true on both sides of every one of them.
//
// **Everything here is a pure function over the model**, which is what lets the
// suite drive it against the oracle with no browser anywhere. The input layer
// decides *when*; this decides *what*.

/**
 * The array a block lives in: its container's children, or the document's own
 * list.
 *
 * One function rather than the ternary at each site, because every structural
 * edit needs it and a site that reached for `doc.blocks` on a nested block
 * would splice the wrong list — silently, since both are arrays of blocks.
 */
function modelSiblings(doc, block) {
  return block.parent ? block.parent.children : doc.blocks;
}

/**
 * A blank line in a block's own quote chain: `"\n\n"` at top level and
 * `"\n>\n"` inside a quote.
 *
 * A separator is bytes, and inside a quote those bytes carry the chain or the
 * block after it stops being quoted. The chain's trailing whitespace is
 * trimmed, because `"> "` on an otherwise blank line is a trailing space nobody
 * wrote — the same thing D3's rules already refuse to put into a file.
 */
function modelBlankSeparator(block) {
  const chain = block.quotePrefixes;
  // A lazy line carries no `>` of its own, so a blank line after it takes the
  // chain of the last line that does, or it would end the quote.
  const quoted = chain ? [...chain].reverse().find((prefix) => prefix.includes(">")) : null;
  const last = quoted ?? (chain && chain.length ? chain[chain.length - 1] : "");
  return "\n" + last.replace(/[ \t]+$/, "") + "\n";
}

/**
 * The separator this block's own list already uses between its members, or
 * null when the list has only this one and has therefore said nothing.
 *
 * **This is what keeps a tight list tight.** Two paragraphs inside one item
 * must be separated by a blank line or they are one paragraph; two *items* may
 * be separated by one or not, and which it is decides whether CommonMark calls
 * the list loose. So a split that promotes to the item level cannot reuse the
 * blank line the paragraph split needed — it has to ask the list what the
 * author already does, which is the same per-document convention
 * `sniffMarkdownStyle` reads for markers and this model reads one level finer.
 */
function modelSiblingSeparator(doc, block) {
  const list = modelSiblings(doc, block);
  const at = list.indexOf(block);
  if (at < 0) return null;
  if (at + 1 < list.length) return block.separator;
  if (at > 0) return list[at - 1].separator;
  return null;
}

/**
 * What a block's `leadingAffix` holds beyond the opener its position gives it.
 *
 * `modelEmitLeaf` composes a line as the quote chain, then the item's marker or
 * continuation indent, then the rest of `leadingAffix` — a paragraph's own one-
 * to-three-space indent, usually nothing. For a block the parser produced those
 * two agree by construction. For one the editor moves they cannot: a split's
 * second half is never its item's first child, so it takes the continuation
 * indent where the block it came from took the marker, and copying the affix
 * across would write a second bullet into the file.
 *
 * So the opener is recomputed from where the block now sits and this is the
 * part that travels. It is `modelEmitLeaf`'s one subtraction read backwards, in
 * the one place that needs it — and it must be read **before** the move, since
 * afterwards the block's position no longer describes the bytes it recorded.
 */
function modelBlockExtra(block) {
  if (block.kind === "heading" || block.leadingAffix === null) return "";
  const item = modelItemAffix(block);
  const opener = (item ? (item.first ? item.marker : item.contentIndent) : "") ?? "";
  return block.leadingAffix.startsWith(opener) ? block.leadingAffix.slice(opener.length) : "";
}

// The other end of the same subtraction: the affix a block's *current* position
// gives it, plus whatever `modelBlockExtra` carried across. A heading records
// none — its `open` runs from the chain-stripped column 0 and carries the
// indent already, which is why `modelEmitLeaf` never asks one for a
// `leadingAffix` at all.
function modelSetLeadingAffix(block, extra) {
  if (block.kind === "heading") {
    block.leadingAffix = null;
    return block;
  }
  const item = modelItemAffix(block);
  const opener = (item ? (item.first ? item.marker : item.contentIndent) : "") ?? "";
  block.leadingAffix = opener + extra;
  return block;
}

/**
 * A copy of one of the parser's tokens that this file may write to.
 *
 * Only the `inline` token is ever cloned *here*, and it has to be:
 * `modelInlineSplice` and everything below assign `inline.children`, so two
 * blocks sharing one inline token would each render the other's content. The
 * block-level tokens are shared deliberately — that is what keeps a split's two
 * halves agreeing about their own tag.
 *
 * **Shared, not read-only**, which this comment used to claim and which slice 4
 * stopped being true: `modelSourceSplice` writes `token.content` on a fence.
 * The sharing is still right, because the callers here only ever share between
 * blocks of one live document, where a later write is meant to reach both — and
 * no caller hands a fence to one of them, since a fence is never split. What
 * cannot share those tokens across an edit is a *state*, which is why
 * `modelUnshare` copies every one of them before a write and does not reuse
 * this function alone.
 *
 * The prototype comes across rather than being flattened to a plain object,
 * because markdown-it's own renderer rules call methods on a Token — `attrGet`
 * above all — and a flattened copy would throw inside the renderer, which is
 * the worst place to find out.
 */
function modelCloneToken(token) {
  const copy = Object.assign(Object.create(Object.getPrototypeOf(token)), token);
  if (Array.isArray(token.attrs)) copy.attrs = token.attrs.map((pair) => pair.slice());
  return copy;
}

/**
 * A new leaf of the same kind as `like`, holding `inlines`.
 *
 * Cloned rather than built, because the tokens are already there: a split's two
 * halves are the same kind of block with the same tag, the same heading shape
 * and the same quote chain, and the only thing that differs is the content.
 * **Its `source` is null from birth**, which is the whole point — a block the
 * editor created has no bytes in the file to hand back, so it goes through the
 * emitter and is written in the conventions its affixes record.
 *
 * `inline.content` is left holding the original's, and deliberately: slice 3
 * settled that it is the parser's record of what it was handed, read at parse
 * time and by nothing afterwards, and the emitter composes from the tree. A
 * copy that zeroed it would be inventing a second meaning for the field.
 */
function modelLeafLike(doc, like, inlines) {
  const block = modelBlockShape(modelMintId(doc), like.kind);
  block.level = like.level;
  block.tokens = like.tokens.map((token) => (token.type === "inline" ? modelCloneToken(token) : token));
  block.inline = block.tokens.find((token) => token.type === "inline") || null;
  block.hiddenBefore = like.hiddenBefore;
  block.inlines = inlines;
  block.quotePrefixes = like.quotePrefixes ? like.quotePrefixes.slice() : null;
  block.headingShape = like.headingShape ? Object.assign({}, like.headingShape) : null;
  if (block.inline) block.inline.children = modelInlineTokens(inlines);
  return block;
}

/**
 * A new, empty container of the same kind as `like`.
 *
 * Its tokens are shared, because a container renders only its own open and
 * close and neither is ever written to. Its marker is the next one its list
 * uses — see `modelNextMarker` — and its children start empty for the caller to
 * fill.
 */
function modelContainerLike(doc, like) {
  const block = modelBlockShape(modelMintId(doc), like.kind);
  block.level = like.level;
  block.tokens = like.tokens;
  block.hiddenBefore = like.hiddenBefore;
  block.children = [];
  block.quotePrefixes = like.quotePrefixes ? like.quotePrefixes.slice() : null;
  block.marker = like.marker;
  block.contentIndent = like.contentIndent;
  return block;
}

/**
 * A fresh, empty paragraph, whose tokens come from the parser.
 *
 * **Never hand-built**, which is the exact twin of the rule that keeps
 * `modelRenderBlock` honest: a block renders through markdown-it's own renderer
 * over its own tokens, so a token this file invented would be this file
 * deciding what markdown-it produces — a second renderer wearing a different
 * hat. `md.parse` of a one-character document gives the three tokens a
 * paragraph is, and the content is then emptied.
 *
 * It is the one block kind the editor creates out of nothing. Everything else
 * is cloned off a block that already exists, which is where the tokens are.
 */
function modelParagraphBlock(doc, md) {
  return modelEmptyParagraph(md, modelMintId(doc));
}

// The same paragraph for a caller minting its own ids — `modelReadGaps`, which
// runs inside a parse, before there is a document to mint from.
function modelEmptyParagraph(md, id) {
  const tokens = md.parse("x", {}).map((token) => modelCloneToken(token));
  const block = modelBlockShape(id, "paragraph");
  block.tokens = tokens;
  block.inline = tokens.find((token) => token.type === "inline") || null;
  if (block.inline) {
    block.inline.content = "";
    block.inline.children = [];
  }
  block.inlines = [];
  block.leadingAffix = "";
  return block;
}

const MODEL_ORDERED_MARKER = /^([ \t]*)(\d{1,9})([.)][ \t]*)$/;

/**
 * The marker a new item takes, read off its own list rather than off a
 * document-wide sniff.
 *
 * A bullet is copied outright. An ordered marker asks the item before this one:
 * **two items in a row carrying the same number is a document written all-`1.`**
 * and the new one copies it, and anything else takes the next number. That is
 * the list's own convention, which is strictly better than
 * `sniffMarkdownStyle`'s one answer per document — the same argument slice 2
 * made for recording a mark's delimiter per node.
 *
 * **Siblings are never renumbered**, and that is refused on D1's own grounds
 * rather than left undone: renumbering what follows would re-emit every sibling
 * of an edited block, which is exactly what slice 1b exists to prevent, and
 * CommonMark numbers a rendered list off its first marker regardless. The bytes
 * after an insert are untidy; the document is not wrong, and nobody's diff is
 * the length of the list.
 *
 * The content indent follows the marker's width when it was the marker's width
 * to begin with — `9. ` becoming `10. ` moves the column its continuation lines
 * have to reach, and an indent left one short stops being a continuation at
 * all.
 */
function modelNextMarker(doc, item) {
  if (item.marker === null) return { marker: null, contentIndent: item.contentIndent };
  const digits = MODEL_ORDERED_MARKER.exec(item.marker);
  if (!digits) return { marker: item.marker, contentIndent: item.contentIndent };

  const list = modelSiblings(doc, item);
  const at = list.indexOf(item);
  const before = at > 0 ? list[at - 1] : null;
  const prior = before && before.marker ? MODEL_ORDERED_MARKER.exec(before.marker) : null;
  const marker = prior && prior[2] === digits[2]
    ? item.marker
    : digits[1] + String(Number(digits[2]) + 1) + digits[3];

  let contentIndent = item.contentIndent;
  if (contentIndent !== null && contentIndent.length === item.marker.length && marker.length !== item.marker.length) {
    contentIndent = marker.length > contentIndent.length
      ? contentIndent + " ".repeat(marker.length - contentIndent.length)
      : contentIndent.slice(0, marker.length);
  }
  return { marker, contentIndent };
}

/**
 * Put `fresh` into the tree immediately after `after`, as its sibling.
 *
 * The separator that followed `after` now follows `fresh`, because it is what
 * followed the bytes that are now on the far side of both — and `after` takes a
 * blank line in its own quote chain, which is the only separator two leaves can
 * have and still parse as two.
 *
 * **The parent link is set before the affix**, because `modelItemAffix` walks
 * it, and **the container is touched** rather than the blocks: `after`'s own
 * bytes may not have changed at all (Enter at the end of a heading), but its
 * container's description of its children has, and a container still holding
 * its own `source` re-emits from those bytes and never asks. Whoever changed a
 * block's content touches that block; this touches what the *shape* change
 * invalidated.
 */
function modelInsertBlockAfter(doc, after, fresh, extra = "") {
  const list = modelSiblings(doc, after);
  const at = list.indexOf(after);
  if (at < 0) return null;
  fresh.parent = after.parent;
  fresh.separator = after.separator;
  after.separator = modelBlankSeparator(after);
  list.splice(at + 1, 0, fresh);
  modelSetLeadingAffix(fresh, extra);
  if (after.parent) modelTouch(after.parent);
  return fresh;
}

// Whether a block stands on the line of an item's marker.
function modelOpensItem(block) {
  for (let node = block; node.parent && node.parent.children[0] === node; node = node.parent) {
    if (node.parent.kind === "item") return true;
  }
  return false;
}

/**
 * Take a block out of the tree.
 *
 * Its separator goes to the sibling before it, because those are the bytes that
 * followed the block and something has to carry them or a removal at the end of
 * a container eats the blank line after it. Removing the **first** child is the
 * case with teeth: the next one becomes the container's first, so it now takes
 * the item's marker where it took the continuation indent, and its affix has to
 * be recomputed before it re-emits — which is a byte change, so it is touched.
 */
function modelRemoveBlock(doc, block) {
  const list = modelSiblings(doc, block);
  const at = list.indexOf(block);
  if (at < 0) return false;

  const heir = at === 0 && list.length > 1 ? list[1] : null;
  const extra = heir ? modelBlockExtra(heir) : "";
  list.splice(at, 1);
  if (at > 0) {
    // **A gap inside a quote leaves the plainer of the two separators** (TODO
    // 1.12's stage 5). Its blank `>` line is in its own separator when it was
    // read from a file and in the one before when Enter made it, so handing
    // its own on is right for the second and one blank line too many for the
    // first; the one of the two holding fewer line ends is right for both.
    const lines = (separator) => separator.split("\n").length;
    const keep = block.kind === "paragraph" && block.parent && block.parent.kind === "quote" &&
      modelInlineText(block.inlines || []) === "" && lines(list[at - 1].separator) < lines(block.separator);
    if (!keep) list[at - 1].separator = block.separator;
  }
  // **A container's last child always has an empty separator**, which is the
  // tiler's own shape — a container's `map` runs into the blank line after it,
  // so the trailing blanks were handed back to the container's separator at
  // parse. A removal that left a stale one behind would emit that blank line
  // twice: once inside the container and once after it.
  if (block.parent && list.length) list[list.length - 1].separator = "";
  // **Two blank `>` lines left side by side are one too many.** Inside a
  // quote the blank line between two blocks is a block of its own, so taking
  // out the block between two of them leaves both, which reopens as a gap the
  // screen never had (TODO 1.12's stage 5). At the top level the blank line is
  // in a separator and goes with it.
  const blankLine = (node) => node && node.kind === "gap" && node.source !== null && !node.source.includes("\n") &&
    MODEL_QUOTE_BLANK.test(node.source);
  if (block.parent && block.parent.kind === "quote" && at > 0 && blankLine(list[at - 1]) && blankLine(list[at])) {
    list[at - 1].separator = list[at].separator;
    list.splice(at, 1);
  }
  // A blank `>` line inherits nothing: it has no inline tree to take an
  // affix, and touching one leaves a block the emitter cannot write. (A fence
  // or a rule taking an item's marker is refused by the emitter, as before.)
  if (heir && heir.kind === "item" && !(heir.children && heir.children.length)) {
    modelTouchItem(heir);
  } else if (heir && heir.source !== null && !heir.inlines && !heir.children && !modelOpensItem(heir)) {
    // A rule, a fence or an HTML block that opens no item is written as it was:
    // it has no marker to take, and touching a rule leaves nothing to write.
  } else if (heir && heir.kind !== "gap") {
    modelSetLeadingAffix(heir, extra);
    modelTouch(heir);
  }
  // **An ordered list's new first item is written with the list's start.**
  // The list keeps the start it was read with, and the screen draws it, but
  // the file numbers the list off its first marker, which was the second
  // item's. Only that item changes: CommonMark reads no number after the
  // first, and siblings are never renumbered (`modelNextMarker`).
  if (heir && heir.kind === "item" && block.kind === "item") modelRenumberHead(block.parent, heir);
  if (block.parent) modelTouch(block.parent);
  block.parent = null;
  return true;
}

/**
 * Take a block out, and take every container the removal emptied with it.
 *
 * **The unwinding is the point.** A list holding no items serialises to nothing
 * and renders to an empty `<ul>` the caret can sit inside — a document that
 * looks broken rather than one that is — so an item whose last child left goes,
 * and then the list whose last item left, all the way up. It recurses rather
 * than stopping at one level for `modelTouch`'s reason: there is no case where
 * an empty container should survive, so a stop condition would be a second rule
 * with nothing behind it.
 */
function modelPruneBlock(doc, block) {
  const parent = block.parent;
  if (!modelRemoveBlock(doc, block)) return false;
  // A container left holding only blank `>` lines is empty too: inside a quote
  // the tiler hands a list's trailing blank line to its last item, so the item
  // whose content has gone keeps that line, which would then stand beside the
  // quote's own (TODO 1.12's stage 5).
  if (parent && parent.children && parent.children.length === 0) {
    modelPruneBlock(doc, parent);
  } else if (parent && parent.children && parent.children.every(modelQuoteBlankGap)) {
    // That line is the blank one between the list and what follows it, so it
    // moves to the item before, which now ends the list; with no item before,
    // the list goes and the quote's blank line before it is the one left.
    const kin = modelSiblings(doc, parent);
    const before = parent.kind === "item" ? kin[kin.indexOf(parent) - 1] : null;
    if (before && before.children && before.children.length) {
      const moved = parent.children.splice(0);
      before.children[before.children.length - 1].separator = "\n";
      for (const node of moved) { node.parent = before; before.children.push(node); }
      modelTouch(before);
    } else {
      parent.children.splice(0);
    }
    modelPruneBlock(doc, parent);
  }
  return true;
}

/**
 * `modelPruneBlock` for a removal an edit makes, which then joins two lists
 * the removal left side by side where they would read as one
 * (tasks/adjacent-lists-merge.md).
 *
 * Markdown keeps two lists of a kind apart only with something between them
 * that is not a blank line, so a paragraph joined away from between them
 * leaves a file that reopens as one list whatever the screen drew. The join
 * merges them instead, as a list made beside one joins it
 * (`modelJoinAdjacentList`) — but both lists are the author's, so no item is
 * renumbered or rewritten: markdown reads no number after a list's first.
 * The blocks either side are noted at every level the removal climbs, since
 * it takes the containers it empties with it. The joins, moves and
 * deletions that go through here are the ones this task fixed; other edits
 * that leave two such lists touching are tasks/lists-left-touching.md.
 */
function modelPruneJoining(doc, block, ...keep) {
  // A blank `>` line inside a quote is a block of its own, and an empty
  // paragraph writes a blank line; neither parts two lists. `keep` is the
  // empty blocks the edit still needs — a deletion's last, and the one its text
  // lands in — which part them until that edit removes one in turn.
  const parts = (node) => keep.includes(node) || !(modelQuoteBlankGap(node) ||
    (node.kind === "paragraph" && !node.children && node.inlines && modelIsEmptyBlock(node)));
  const near = (kin, at, step) => {
    for (let i = at + step; i >= 0 && i < kin.length; i += step) if (parts(kin[i])) return kin[i];
    return null;
  };
  // The levels the removal reaches: the block, and each container it empties.
  const sides = [];
  for (let node = block; node; node = node.parent) {
    const kin = modelSiblings(doc, node);
    const at = kin.indexOf(node);
    const pair = [near(kin, at, -1), near(kin, at, 1)];
    if (modelListsJoin(...pair)) sides.push(pair);
    if (!node.parent || !node.parent.children.every((child) => child === node || modelQuoteBlankGap(child))) break;
  }
  if (!modelPruneBlock(doc, block)) return false;
  const blank = (separator) => separator !== null && separator.split("\n").length >= 3;
  // A list is loose when a blank line parts two of its items or two blocks
  // in one, which is what the parser keys on; a paragraph drawn spaced says
  // so too.
  const loose = (list) => list.children.some((item, i) =>
    (i < list.children.length - 1 && blank(item.separator)) ||
    (item.children || []).some((child, j) => (j < item.children.length - 1 && blank(child.separator)) ||
      (child.kind === "paragraph" && child.tokens.some((token) => token.type === "paragraph_open" && !token.hidden))));
  for (const [before, after] of sides) {
    const kin = modelSiblings(doc, after);
    const i = kin.indexOf(before);
    const j = kin.indexOf(after);
    if (i < 0 || j <= i || kin.slice(i + 1, j).some(parts)) continue;
    // A second list written as far in as the first's last item's content
    // would read back nested under it, so it moves out to that item's
    // column; one written less far in reads back beside it, and keeps its
    // bytes. One whose move would shift a tabbed code block in a quote is
    // not moved or joined (`modelMoveCodeTabbed`), and reads back as one
    // list as before (tasks/lists-left-touching.md).
    const tail = before.children[before.children.length - 1];
    const columns = modelMarkerColumn(after.children[0].marker) >= modelItemColumn(tail)
      ? modelMarkerColumn(tail.marker) - modelMarkerColumn(after.children[0].marker) : 0;
    if (columns && modelMoveCodeTabbed([after])) continue;
    kin.splice(i + 1, j - i - 1);
    if (columns) {
      const leaves = modelFlatten({ blocks: [after] }).filter((node) => !node.children);
      const extras = new Map(leaves.map((leaf) => [leaf, modelBlockExtra(leaf)]));
      modelShiftUnder(after, columns, extras);
    }
    // Inside a quote the blank `>` line after a list is its deepest last
    // item's, and it is the one between the two lists: it goes, and the join
    // writes what goes between items.
    const last = before.children[before.children.length - 1];
    for (let item = last; item && item.children; ) {
      while (item.children.length > 1 && modelQuoteBlankGap(item.children[item.children.length - 1])) {
        item.children.pop();
        item.children[item.children.length - 1].separator = "";
        modelTouch(item);
      }
      const end = item.children[item.children.length - 1];
      item = end && end.kind === "list" ? end.children[end.children.length - 1] : null;
    }
    // The joined list is as loose as either was, since one loose item makes
    // the whole list loose: the join then writes a blank line between them,
    // and every item is drawn with its space.
    const spaced = loose(before) || loose(after);
    const mine = modelSiblingSeparator(doc, before.children[0]);
    const theirs = modelSiblingSeparator(doc, after.children[0]);
    modelAppendList(doc, before, after, !spaced ? mine ?? theirs ?? "\n"
      : blank(mine) ? mine : blank(theirs) ? theirs : modelBlankSeparator(last));
    if (spaced) for (const item of before.children) for (const child of item.children || []) modelSetParagraphHidden(child, false);
    modelTouch(before);
  }
  return true;
}

/**
 * Split an inline tree at `offset` into the part before and the part after,
 * with every mark the split landed inside reopened on the far side.
 *
 * `**one two**` cut between the words is `**one **` and `**two**` — the mark is
 * a node, so reopening it is copying the node rather than anything to do with
 * delimiters. The same goes for a link, which keeps its href on both halves,
 * and for a code span.
 *
 * An atom and a break are one character each, so neither can straddle: the
 * offset is an integer and the two branches above catch every case. The third
 * branch is there because a leaf that somehow reached it should go whole to one
 * side rather than be torn in half.
 *
 * `ended` says the two halves are to stand apart, as Enter leaves them: an
 * autolink it cuts is marked, for `modelFollowAutolinks`. A paste splits a tree
 * to put something between, and its halves stay links.
 */
function modelInlineSplit(nodes, offset, ended = false) {
  const head = [];
  const tail = [];
  let seen = 0;
  for (const node of nodes || []) {
    const length = modelInlineText([node]).length;
    if (seen >= offset) {
      tail.push(node);
    } else if (seen + length <= offset) {
      head.push(node);
    } else if (node.children) {
      const inner = modelInlineSplit(node.children, offset - seen, ended);
      node.children = inner.head;
      if (ended && node.markup === "autolink") node.cut = true;
      head.push(node);
      tail.push(Object.assign({}, node, { children: inner.tail }));
    } else if (node.kind === "text" || node.kind === "code-span") {
      const rest = node.content.slice(offset - seen);
      const before = node.content;
      const cut = offset - seen;
      const after = Object.assign({}, node, { content: rest, raw: null });
      node.content = before.slice(0, cut);
      node.raw = null;
      modelRebaseEntities(node, before, cut, before.length, 0);
      modelRebaseEntities(after, before, 0, cut, 0);
      head.push(node);
      tail.push(after);
    } else {
      tail.push(node);
    }
    seen += length;
  }
  return { head, tail };
}

/**
 * Trim the whitespace a markdown block cannot carry off one edge of an inline
 * tree — the front when `side` is negative, the back when it is positive.
 *
 * **This is not tidying, it is the difference between a document and a broken
 * one.** markdown-it strips a block's leading and trailing whitespace before
 * inline parsing ever runs, so a split that left it there would put bytes in
 * the file that the next parse throws away, and the model and the file would
 * disagree the moment the document was reloaded. Three of those disagreements
 * are worse than invisible: four leading spaces make the tail an **indented
 * code block**, a space before a closing `**` stops it being emphasis at all,
 * and a paragraph indented three spaces plus one from the split is the first of
 * those again.
 *
 * It reaches into marks, because that is where the space is — cutting
 * `**one two**` after the space leaves `**one **`, whose closing delimiter is
 * no longer right-flanking. A mark emptied by the trim goes with it.
 *
 * Only `text` leaves are trimmed. A code span's own spaces are content that
 * survives a round trip, and an atom and a break have no whitespace to lose.
 */
function modelInlineTrimEdge(nodes, side, breaks = false) {
  while (nodes && nodes.length) {
    const index = side < 0 ? 0 : nodes.length - 1;
    const node = nodes[index];
    if (node.children) {
      modelInlineTrimEdge(node.children, side, breaks);
      if (node.children.length) return nodes;
      nodes.splice(index, 1);
      continue;
    }
    // A line break at the cut is whitespace a block cannot carry at its edge
    // either: kept, the half ending in one writes an empty last line, which is
    // a blank line in the file and reopens as a gap (found 2026-11-21, older
    // than the gap read-back that made it show). Only for a split, which
    // `breaks` says: a break typed beside another is the break's own business.
    // **A hard break opening the second half stays**: a paragraph may open with
    // one, and it is a blank line the reader sees, where a soft break there or
    // a hard break ending the first half writes nothing anyone can see.
    if (breaks && (node.kind === "softbreak" || (node.kind === "hardbreak" && side > 0))) {
      nodes.splice(index, 1);
      continue;
    }
    if (node.kind !== "text") return nodes;
    const trimmed = side < 0
      ? node.content.replace(/^[ \t]+/, "")
      : node.content.replace(/[ \t]+$/, "");
    if (trimmed === node.content) return nodes;
    const before = node.content;
    node.content = trimmed;
    node.raw = null;
    if (side < 0) modelRebaseEntities(node, before, 0, before.length - trimmed.length, 0);
    else modelRebaseEntities(node, before, trimmed.length, before.length, 0);
    if (trimmed !== "") return nodes;
    nodes.splice(index, 1);
  }
  return nodes;
}

/**
 * Split a leaf in two at `offset`, and hand back the new second half.
 *
 * Both halves are edited by definition — the first lost its tail and the second
 * has no bytes at all — so both are touched, which clears the containers above
 * them on the way. Returns null for a block with no inline tree, the way
 * `modelInlineSplice` does and for the same reason: their content is source,
 * and a caller that gets a null has to refuse rather than fall through.
 *
 * **`trim` is false for a paste, and only for a paste** (slice 5). The trim is
 * there because a markdown block cannot carry whitespace at its own edge, which
 * is true of a split that *stays* split — Enter. A paste splits only to put
 * something in the gap and then rejoins both sides, so the whitespace at the
 * cut ends up in the middle of a line, where it is ordinary text and trimming
 * it eats the space between two words.
 */
function modelSplitLeaf(doc, block, offset, trim = true) {
  modelUnshare(block);
  if (!block.inlines) return null;
  const extra = modelBlockExtra(block);
  const cut = modelInlineSplit(block.inlines, offset, trim);
  block.inlines = trim ? modelInlineTrimEdge(cut.head, 1, true) : cut.head;
  if (block.inline) block.inline.children = modelInlineTokens(block.inlines);
  const fresh = modelLeafLike(doc, block, trim ? modelInlineTrimEdge(cut.tail, -1, true) : cut.tail);
  modelInsertBlockAfter(doc, block, fresh, extra);
  modelTouch(block);
  modelTouch(fresh);
  return fresh;
}

/**
 * Split a container after one of its children: that child and everything before
 * it stay, everything after it moves into a new container beside this one.
 *
 * **The separator between the two halves is the list's own**, not the one the
 * child split needed — `modelSiblingSeparator` above is the whole argument. A
 * tight list stays tight, a loose one loose, and an only-child list with no
 * convention recorded gets `"\n"`, which is the tight spelling and the one a
 * new bullet reads as.
 *
 * The first moved child becomes its new container's first, so it takes the
 * marker where it took the continuation indent — the same recomputation
 * `modelRemoveBlock` does, for the same reason.
 */
function modelSplitContainer(doc, container, after) {
  const kids = container.children;
  if (!kids) return null;
  const at = kids.indexOf(after);
  if (at < 0) return null;

  const list = modelSiblings(doc, container);
  const index = list.indexOf(container);
  if (index < 0) return null;
  const between = modelSiblingSeparator(doc, container) ?? "\n";

  const moved = kids.splice(at + 1);
  const fresh = modelContainerLike(doc, container);
  const next = modelNextMarker(doc, container);
  fresh.marker = next.marker;
  fresh.contentIndent = next.contentIndent;
  fresh.children = moved;

  const extras = moved.map((child) => modelBlockExtra(child));
  for (const child of moved) child.parent = fresh;
  if (moved.length) {
    modelSetLeadingAffix(moved[0], extras[0]);
    modelTouch(moved[0]);
  }

  fresh.parent = container.parent;
  fresh.separator = container.separator;
  container.separator = between;
  after.separator = "";
  list.splice(index + 1, 0, fresh);

  modelTouch(container);
  modelTouch(fresh);
  if (container.parent) modelTouch(container.parent);
  return fresh;
}

/**
 * Enter. Slice 4's step 2.
 *
 * **What splits is the block, and then its container when that container is an
 * item.** Enter in a top-level paragraph makes a paragraph; Enter in a quoted
 * paragraph makes a second quoted paragraph, because a quote is not an item and
 * the walk stops there; Enter in a bullet makes a bullet, because splitting the
 * paragraph alone would put two paragraphs inside one bullet — a thing to be
 * able to do, and not what Enter means.
 *
 * **Enter at the end of a heading opens a paragraph**, which is the one place
 * the new block's kind is not the old one's. Anywhere else in a heading it
 * splits into two headings of the same level: the text after the caret is still
 * heading text, and the alternative silently demotes it.
 *
 * Hands back the model position the caret lands on, or null when the block
 * cannot be split at all.
 */
function modelInsertParagraph(doc, block, offset, md) {
  if (!block.inlines) return null;

  let fresh;
  if (block.kind === "heading" && offset >= modelInlineText(block.inlines).length) {
    fresh = modelParagraphBlock(doc, md);
    // A heading in a quote opens its paragraph behind the same `>`, or what is
    // typed there is written outside the quote.
    fresh.quotePrefixes = block.quotePrefixes ? block.quotePrefixes.slice(0, 1) : null;
    modelInsertBlockAfter(doc, block, fresh);
    if (block.parent) modelTouch(block.parent);
  } else {
    fresh = modelSplitLeaf(doc, block, offset);
  }
  if (!fresh) return null;

  if (fresh.parent && fresh.parent.kind === "item") {
    modelSplitContainer(doc, fresh.parent, block);
  }
  return { block: fresh, offset: 0 };
}

/**
 * Shift+Enter. Slice 4's step 4.
 *
 * **A new break has no recorded spelling**, so it takes the one the caller was
 * handed — `sniffMarkdownStyle`'s `hardBreak`, read in `model-input.js` and
 * passed in rather than reached for here, which is the same boundary the parser
 * injection draws. That is the residue TODO 2.3 left behind, answered from two
 * directions at once: an existing break keeps the spelling its own node
 * recorded, and only a new one asks the document.
 *
 * The node carries `raw`, because for a break `raw` *is* the spelling and the
 * node now has one. It is written rather than left null so the round trip says
 * what the file says, instead of defaulting to two spaces in a document that
 * writes backslashes.
 */
function modelInsertBreak(block, offset, spelling = "  ") {
  // An ATX heading is one line, and a break in it ends it there in the file.
  if (modelIsAtxHeading(block)) return null;
  modelUnshare(block);
  if (!block.inlines) return null;
  const cut = modelInlineSplit(block.inlines, offset, true);
  const node = {
    kind: "hardbreak",
    content: "",
    raw: (spelling === "\\" ? "\\" : "  ") + "\n",
    markup: "",
    children: null,
    token: null,
    closeToken: null,
  };
  block.inlines = modelInlineTrimEdge(cut.head, 1).concat([node], modelInlineTrimEdge(cut.tail, -1));
  if (block.inline) block.inline.children = modelInlineTokens(block.inlines);
  modelTouch(block);
  return offset + 1;
}

/**
 * Join `second` onto the end of `first`, and take `second` out of the tree.
 * Slice 4's step 3.
 *
 * This is what a deletion whose target range spans two blocks means, and it
 * falls out of `getTargetRanges()` rather than being special-cased — slice 3
 * already refuses exactly this case, in exactly this place, so what lands here
 * is the handling behind a refusal that was already correctly located.
 *
 * **Two leaves with no common text space cannot merge.** A paragraph and a
 * fence have none — one is an inline tree, the other is source — so this
 * refuses rather than approximating, the way every other refusal in this file
 * does. Hands back the offset the caret lands on: the join.
 */
function modelMergeBlocks(doc, first, second) {
  modelUnshare(first);
  modelUnshare(second);
  if (!first.inlines || !second.inlines) return null;
  const carry = modelJoinCarry(first, second);
  if (!carry) return null;
  const at = modelInlineText(first.inlines).length;
  for (const node of second.inlines) first.inlines.push(node);
  if (first.inline) first.inline.children = modelInlineTokens(first.inlines);
  modelHeadingOneLine(first);
  modelTouch(first);
  const moved = modelCarryRest(doc, carry, first);
  if (!carry.host) modelPruneJoining(doc, second, first);
  modelJoinCarried(doc, moved, first);
  return at;
}

/**
 * Where a join puts what the items it empties hold besides the text
 * (tasks/join-leaves-empty-item.md, decided by the user on 2026-12-08, and
 * tasks/join-empties-line-opener.md).
 *
 * The paragraph a join takes away may be the first line of more than one
 * container: `- b` opens an item, `- - b` an item and a list and an item in
 * it, `- > b` an item and a quote. Each would be left with no first line of
 * its own, which cannot be written: the markers went with the text, and what
 * they held read back under the item above. So the climb runs from the
 * paragraph through every container it is the first child of, up to the
 * outermost item, and what each level holds besides the line goes **under the
 * item the text joined**, as in most editors, in file order: an item's other
 * children as they are, a quote or a list whole without the line's child, a
 * quote's leading blank `>` lines dropped unless what the line opens in that
 * quote is carried too, which they then part from the rest. A level holding only blank `>`
 * lines carries nothing. The outermost item is then removed, in
 * `modelCarryRest`. The blocks land at the end of the container holding
 * `first`, or, when that container holds the emptied item, ahead of the child
 * that holds it.
 *
 * A quote chain is recorded, not composed, so nothing moves into or out of a
 * quote. What an item inside a quote of the chain holds goes one level out
 * inside that quote, where the item stood, and the quote carries it; a list
 * or quote standing straight in that quote stays at its column. Where
 * the outermost item's quote chain and the text's differ — the text above
 * behind a quote the item is not in, or the reverse — what it holds goes one
 * level out instead, where the item stood (which is where it goes under a
 * plain paragraph above the list too), when the item opens its list;
 * otherwise the join is refused, the way a paragraph and a fence refuse one.
 * So is one that would move a code block in a quote with a tab in its indent
 * (`modelMoveCodeTabbed`). A deletion across blocks runs on a fork first, so
 * a refusal at any of its steps cuts nothing (`modelInputDelete`).
 *
 * A deletion that also takes everything a level holds besides the text
 * passes those leaves as `taken`, and that level has nothing to carry.
 *
 * Hands back `{ host, into, before, groups }` — the outermost item, where
 * the blocks land, and per level the exact blocks that move and by how many
 * columns — `{}` when there is nothing to carry, or null for a refusal.
 */
function modelJoinCarry(first, second, taken = null) {
  // The containers the paragraph's line opens, innermost first, up to the
  // outermost item it opens (tasks/join-empties-line-opener.md). An item
  // whose marker stands alone on its line holds that line first, so the
  // climb stops below it.
  const chain = [];
  let outer = -1;
  for (let node = second; node.parent && node.parent.children && node.parent.children[0] === node; node = node.parent) {
    chain.push(node.parent);
    if (node.parent.kind === "item") outer = chain.length - 1;
  }
  if (outer < 0) return {};
  chain.length = outer + 1;
  const host = chain[outer];
  // Blank `>` lines are no content: a level holding only them carries
  // nothing, and a quote's leading ones are dropped with the line before them.
  const content = (blocks) => !blocks.every(modelQuoteBlankGap) && !(taken && modelFlatten({ blocks })
    .every((node) => node.children || node.kind === "gap" || taken.has(node)));
  // What each level holds besides the line: an item's other children, or a
  // quote or list itself, the child the line opens taken out of it. What an
  // item inside a quote of the chain holds goes one level out inside that
  // quote, where the item stood, since a block cannot leave its quote; the
  // quote then carries it.
  const groups = [];
  const forced = new Set();
  chain.forEach((container, i) => {
    const rest = container.children.slice(1);
    let drop = 0;
    // A quote's leading blank `>` lines follow the line and go with it, unless
    // what the line opens in the quote is carried too, and they then part the
    // two.
    if (container.kind === "quote" && !forced.has(container)) while (drop < rest.length && modelQuoteBlankGap(rest[drop])) drop++;
    const blocks = rest.slice(drop);
    if (!content(blocks) && !forced.has(container)) return;
    const quote = chain.slice(i + 1, outer).find((node) => node.kind === "quote") || null;
    // The item whose column the blocks count from: the level's own, or the
    // next one up — below the quote they go into, if any. A list or quote
    // standing straight in that quote stays where it is.
    const holder = container.kind === "item" ? container
      : chain.slice(i + 1, quote ? chain.indexOf(quote) : chain.length).find((node) => node.kind === "item") || null;
    if (quote) forced.add(quote);
    const child = i ? chain[i - 1] : second;
    groups.push({ container, holder, quote, child, blocks, lead: child.separator });
  });
  if (!groups.length) return {};
  const quotes = (node) => {
    const out = [];
    for (let n = node; n; n = n.parent) if (n.kind === "quote") out.push(n);
    return out;
  };
  const same = (a, b) => a.length === b.length && a.every((quote, i) => quote === b[i]);
  let into = first.parent || null;
  if (!same(quotes(host.parent), quotes(into))) {
    const list = host.parent;
    if (!list || list.children[0] !== host) return null;
    into = list.parent || null;
  }
  let before = null;
  for (let node = host; node; node = node.parent) {
    if ((node.parent || null) === into) { before = node; break; }
  }
  for (const group of groups) {
    group.columns = group.holder ? (group.quote ? 0 : modelItemColumn(into)) - modelItemColumn(group.holder) : 0;
    // A code block in a quote with a tab in its indent is not moved
    // (`modelMoveCodeTabbed`), so a join that would move one does nothing;
    // a quote carries what was moved into it along.
    const moving = group.blocks.concat(...groups.filter((g) => g.quote === group.container).map((g) => g.blocks));
    if ((group.columns || groups.some((g) => g.quote === group.container && g.columns)) && modelMoveCodeTabbed(moving)) return null;
  }
  return { host, into, before, groups };
}

// Move what the line's containers hold besides it to where `modelJoinCarry`
// said, remove the outermost item the line opened, the paragraph with it, and
// hand back the blocks that moved. A caller handed a carry with a `host` has
// no paragraph left to remove. `keep` is `modelPruneJoining`'s.
function modelCarryRest(doc, carry, ...keep) {
  if (!carry || !carry.host) return [];
  const { host, groups } = carry;
  const leaves = modelFlatten({ blocks: groups.flatMap((g) => g.blocks) }).filter((node) => !node.children);
  const extras = new Map(leaves.map((leaf) => [leaf, modelCarryExtra(leaf)]));
  // Into a quote of the chain first, innermost out, each landing right after
  // the line's child of that quote, ahead of what the quote held. Each level
  // gives up exactly the blocks `modelJoinCarry` named, by identity, since an
  // inner level has already taken its own container out of the one above.
  const into = new Map();
  for (const group of groups) {
    const { container } = group;
    const out = new Set(group.blocks);
    container.children = container.children.filter((node) => !out.has(node));
    if (container.kind === "item") {
      group.moved = group.blocks;
    } else {
      const moved = into.get(container) || [];
      if (moved.length) {
        moved[moved.length - 1].separator = group.blocks.length ? group.child.separator : "";
        group.lead = groups.find((g) => g.quote === container).lead;
      }
      container.children = moved.concat(group.blocks);
      for (const block of container.children) block.parent = container;
      // A list that loses the line's item has a new head, written with the
      // list's start, as any removal writes it.
      if (container.kind === "list") modelRenumberHead(container, container.children[0]);
      if (container.parent) container.parent.children = container.parent.children.filter((node) => node !== container);
      group.moved = [container];
    }
    if (group.quote) {
      const list = into.get(group.quote) || [];
      if (list.length) list[list.length - 1].separator = group.lead;
      list.push(...group.moved);
      into.set(group.quote, list);
    }
  }
  for (const group of groups) if (group.quote) for (const block of group.moved) modelShiftUnder(block, group.columns, extras);
  const top = groups.filter((group) => !group.quote);
  const rest = [];
  for (const group of top) {
    if (rest.length) rest[rest.length - 1].separator = group.lead;
    rest.push(...group.moved);
  }
  const lead = top[0].lead;
  const siblings = carry.into ? carry.into.children : doc.blocks;
  // A blank line after `above`, in the quote chain of where the rest lands.
  const blank = (above) => {
    if (above.separator.split("\n").length >= 3) return;
    let depth = 0;
    for (let node = carry.into; node; node = node.parent) if (node.kind === "quote") depth++;
    let leaf = above;
    while (leaf.children && leaf.children.length) leaf = leaf.children[leaf.children.length - 1];
    const chain = depth && leaf.quotePrefixes && leaf.quotePrefixes.length ? leaf.quotePrefixes[leaf.quotePrefixes.length - 1] : "";
    above.separator = "\n" + modelQuotePrefix(chain, depth).replace(/[ \t]+$/, "") + "\n";
  };
  if (carry.before) {
    // What it held lands ahead of that child, its last block taking the
    // separator from inside the emptied item, between its line and the rest.
    const at = siblings.indexOf(carry.before);
    siblings.splice(at, 0, ...rest);
    rest[rest.length - 1].separator = lead;
  } else {
    if (siblings.length) siblings[siblings.length - 1].separator = lead;
    siblings.push(...rest);
  }
  for (const block of rest) block.parent = carry.into;
  // What lands under a block it did not stand under before may read as part
  // of it, and then takes a blank line: a paragraph or indented code under a
  // paragraph, as its lazy continuation (a quote's paragraph included); a
  // quote under a quote, as more of it; and a numbered list that does not
  // start at 1 under a paragraph, as its text.
  const above = siblings[siblings.indexOf(rest[0]) - 1];
  if (above) {
    let leaf = above;
    while (leaf.children && leaf.children.length) leaf = leaf.children[leaf.children.length - 1];
    const prose = leaf.kind === "paragraph";
    const first = rest[0];
    if ((prose && (first.kind === "paragraph" || first.kind === "code_block")) ||
      (above.kind === "quote" && first.kind === "quote")) blank(above);
  }
  for (const block of rest) {
    const prior = siblings[siblings.indexOf(block) - 1];
    if (prior && prior.kind === "paragraph" && modelListOrdered(block) && modelOrderedStart(block.tokens[0]) !== 1) blank(prior);
  }
  for (const group of top) for (const block of group.moved) modelShiftUnder(block, group.columns, extras);
  for (const block of rest) if (block.children) modelTouch(block);
  if (carry.into) modelTouch(carry.into);
  modelPruneJoining(doc, host, ...keep);
  // What landed in a quote of the chain may stand beside a list of its kind
  // there too, so it is handed back with the rest to be joined.
  return rest.concat(groups.filter((group) => group.quote).flatMap((group) => group.moved));
}

// `modelBlockExtra`, for a leaf further down an item opened on a container's
// line (`- - b`), whose recorded indent is the line's first item's: the
// leaf's own indent counts from the item's real column (`modelItemColumn`).
// Other edits still read the recorded one (tasks/item-column-opened-on-line.md).
function modelCarryExtra(leaf) {
  const item = leaf.parent && leaf.parent.kind === "item" ? leaf.parent : null;
  if (!item || leaf.kind === "heading" || typeof leaf.leadingAffix !== "string" || item.children[0] === leaf) return modelBlockExtra(leaf);
  const column = modelItemColumn(item);
  if (column === modelIndentColumn(item.contentIndent ?? "")) return modelBlockExtra(leaf);
  const affix = leaf.leadingAffix;
  let at = 0;
  while (at < affix.length && /[ \t]/.test(affix[at]) && modelIndentColumn(affix.slice(0, at + 1)) <= column) at++;
  return modelIndentColumn(affix.slice(0, at)) === column ? affix.slice(at) : modelBlockExtra(leaf);
}

// A list carried in beside a list it would read as one with joins it, unless an
// empty block the edit still needs, in `keep`, stands between them.
function modelJoinCarried(doc, moved, ...keep) {
  for (const block of moved) {
    if (block.kind === "list" && block.children && block.children.length && modelSiblings(doc, block).includes(block)) {
      modelJoinAdjacentList(doc, block, null, false, keep);
    }
  }
}

/**
 * The document's blocks in reading order, containers and all.
 *
 * The order a caret moves through, which is what a merge needs to know: the
 * block before the one Backspace is at the start of is the one it joins onto,
 * and that block may be three containers away in the tree and next door on the
 * screen.
 */
function modelFlatten(doc) {
  const out = [];
  (function walk(blocks) {
    for (const block of blocks) {
      out.push(block);
      if (block.children) walk(block.children);
    }
  })(doc.blocks);
  return out;
}

// The leaf before or after this one in reading order, skipping the containers
// and the gaps — a gap renders to nothing, so it is not a place a caret can be
// and not a block anything can merge with.
function modelLeafBeside(doc, block, step) {
  const flat = modelFlatten(doc).filter((b) => !b.children && b.kind !== "gap");
  const at = flat.indexOf(block);
  if (at < 0) return null;
  return flat[at + step] || null;
}


// ── Structure: lists ─────────────────────────────────────────────────────────
//
// Slice 4's step 5. The two hand-rolled clusters move here and stop depending
// on an engine: the old core's keydown handler for Enter and Backspace on an
// empty `<li>`, which existed because contenteditable splits the list and
// strands `<p><br></p>` blocks, and `outdentListItem`, which existed because
// Firefox merges a bullet into the item above and that markup is
// indistinguishable from a deliberate hard break. Both went in stage 4.
//
// **As model rules they are one implementation with no engine in it**, which is
// what retired the list-indent-check and list-empty-item-check pages (stage
// 4's slice 6) — what those pages watched was three engines doing our surgery
// to their DOM, and there is no surgery left to watch.

/**
 * Whether a block holds no text at all.
 *
 * A container is empty when all of its children are; a leaf with an inline tree
 * is empty when that tree renders to nothing. **A leaf with no inline tree is
 * never empty**, because its content is source — a fence with an empty body is
 * still three lines of markdown, and deleting it is deleting a block rather
 * than emptying one.
 */
function modelIsEmptyBlock(block) {
  if (block.children) return block.children.every(modelIsEmptyBlock);
  if (!block.inlines) return false;
  return modelInlineText(block.inlines).length === 0;
}

// An indent, moved by a number of columns, in units of whatever it is made of.
// A tab-indented file keeps its tabs, which is 1b's step 5 arriving in the one
// other place that writes an indent: the same column in different bytes is a
// file the author did not write.
function modelShiftIndent(indent, columns) {
  if (!columns) return indent;
  if (columns > 0) {
    const tabbed = indent.includes("\t");
    const unit = tabbed ? "\t" : " ";
    const width = tabbed ? 4 : 1;
    return unit.repeat(Math.max(1, Math.round(columns / width))) + indent;
  }
  let out = indent;
  let left = -columns;
  while (left > 0 && out.length) {
    const width = out[0] === "\t" ? 4 : 1;
    if (width > left) break;
    out = out.slice(1);
    left -= width;
  }
  return out;
}

// An item's marker with its indent replaced, keeping the marker itself and its
// pad exactly as the author wrote them. `"  - "` moved out two columns is
// `"- "`, and the bullet character, the pad and a tab's worth of anything else
// are untouched.
function modelReindentMarker(marker, columns) {
  if (marker === null) return null;
  const lead = /^[ \t]*/.exec(marker)[0];
  return modelShiftIndent(lead, columns) + marker.slice(lead.length);
}

/**
 * Move an item into another list, and take everything under it along.
 *
 * **The indent is absolute in this model**, which is what makes this the whole
 * of an indent or an outdent: `modelItemPrefix` records `"    - "` with its
 * columns in it, and `modelEmitLeaf` notes that only the nearest item ancestor
 * contributes because a nested item's marker already carries every outer one.
 * So moving an item means shifting every marker and continuation indent beneath
 * it by the same number of columns, and there is no relative form to recompute
 * from.
 *
 * Every leaf under the item is re-affixed and touched, because every one of
 * their lines genuinely changes. That is the one operation in this file that
 * re-emits a subtree rather than a block, and it is not a slip: an outdented
 * bullet's bytes all move.
 */
function modelMoveItem(doc, item, list, index, marker, contentIndent) {
  const leaves = modelFlatten({ blocks: [item] }).filter((block) => !block.children);
  const extras = leaves.map((leaf) => modelBlockExtra(leaf));
  const source = new Map(leaves.filter((leaf) => !leaf.inlines).map((leaf) => [leaf, leaf.source]));
  const columns = modelMarkerColumn(marker) - modelMarkerColumn(item.marker);
  const between = (list.children.length ? modelSiblingSeparator(doc, list.children[0]) : null) ?? "\n";

  modelPruneBlock(doc, item);
  item.marker = marker;
  item.contentIndent = contentIndent;

  const before = index > 0 ? list.children[index - 1] : null;
  item.parent = list;
  item.separator = before ? before.separator : (list.children.length ? between : "");
  if (before) before.separator = between;
  list.children.splice(index, 0, item);

  // Before the loop below, not after it: the loop *writes* a source for every
  // leaf that has no inline tree, and a touch afterwards would clear exactly
  // those bytes again.
  modelTouch(item);
  modelTouch(list);

  // **The indent is absolute**, so every marker and line beneath this one
  // moves with it, by `modelShiftUnder`, which also moves a quote inside by
  // its chain. A leaf with no inline tree has its bytes rewritten rather than
  // composed, which is step 6's inversion reaching back into step 5: a fence
  // or an indented code block inside the item, every line of which has just
  // changed column, and an *empty item*, which 1b records as a childless leaf
  // holding nothing but its own marker, written here from its new one.
  if (!item.children) {
    modelTouch(item);
    item.source = (((item.quotePrefixes && item.quotePrefixes[0]) || "") + (marker ?? "")).replace(/[ \t]+$/, "");
    return item;
  }
  const affixes = new Map(leaves.map((leaf, at) => [leaf, extras[at]]));
  for (const [leaf, bytes] of source) if (bytes != null) leaf.source = bytes;
  for (const child of item.children) modelShiftUnder(child, columns, affixes);
  return item;
}

// Every line of a block's source, moved by a number of columns. What an indent
// or an outdent does to a fence: its body is source, so nothing composes it
// back and the bytes have to be moved directly.
function modelShiftSource(text, columns) {
  if (!text || !columns) return text ?? "";
  return text.split("\n").map((line) => {
    const lead = /^[ \t]*/.exec(line)[0];
    return modelShiftIndent(lead, columns) + line.slice(lead.length);
  }).join("\n");
}

// The column an item's own marker starts at, which is the only part of it that
// an indent or an outdent moves.
function modelMarkerColumn(marker) {
  return modelIndentColumn(/^[ \t]*/.exec(marker || "")[0]);
}

/**
 * Shift+Tab, and a nested empty item's Enter. Move an item out one level, to
 * sit after the item it was nested under.
 *
 * **Its followers come with it, nested under it**, which is the shape
 * `outdentListItem` settled on in a real browser: they were below it on screen
 * and they stay below it, and appending them in document order is what that
 * function had to learn the hard way — prepending each in turn reversed the run,
 * which needs two followers to be visible at all and so had no test until an
 * engine showed it.
 *
 * Refuses an item that is not nested inside another item, which is the same
 * guard the old core's `canOutdentListItem` made: markdown has no way to write a first
 * item nested under nothing.
 */
function modelOutdentItem(doc, item) {
  const inner = item.parent;
  if (!inner || inner.kind !== "list") return null;
  if (modelMoveCodeTabbed([item])) return null;
  const owner = inner.parent;
  if (!owner || owner.kind !== "item") return null;
  const outer = owner.parent;
  if (!outer || outer.kind !== "list") return null;

  const at = inner.children.indexOf(item);
  const followers = inner.children.splice(at + 1);

  const next = modelNextMarker(doc, owner);
  modelMoveItem(doc, item, outer, outer.children.indexOf(owner) + 1, next.marker, next.contentIndent);

  // **After the move, never before it.** The followers were the item's
  // siblings at one column and become its children at the column its content
  // now starts at, which on an ordinary outdent is the same column — so they
  // do not move at all. Attached first, `modelMoveItem`'s shift would have
  // caught them in the item's subtree and moved them twice.
  if (followers.length) modelAdoptItems(doc, item, followers);
  return item;
}

/**
 * Take a run of items in under `item`, into its own sublist.
 *
 * They are shifted to the column the item's content starts at rather than by
 * the item's own delta, which is the difference between where they were and
 * where they now are — and on an outdent that difference is zero, because a
 * follower goes out one level and down one level at the same time.
 */
function modelAdoptItems(doc, item, items) {
  if (!items.length) return null;
  let sub = item.children && item.children.length
    ? item.children[item.children.length - 1]
    : null;
  const fresh = !sub || sub.kind !== "list";
  if (fresh) {
    sub = modelContainerLike(doc, items[0].parent || item);
    sub.marker = null;
    sub.contentIndent = null;
    // `"\n"` rather than a blank line: a sublist follows its item's own
    // paragraph on the very next line, and a blank one between them is what
    // makes a tight list loose.
    modelAppendChild(doc, item, sub, "\n");
  }

  const columns = modelIndentColumn(item.contentIndent ?? "") - modelMarkerColumn(items[0].marker);
  const last = sub.children.length ? sub.children[sub.children.length - 1] : null;
  if (last) last.separator = modelSiblingSeparator(doc, last) ?? "\n";
  for (const follower of items) {
    follower.parent = sub;
    sub.children.push(follower);
    if (!columns) continue;
    for (const block of modelFlatten({ blocks: [follower] })) {
      if (block.kind !== "item") continue;
      block.marker = modelReindentMarker(block.marker, columns);
      if (block.contentIndent !== null) block.contentIndent = modelShiftIndent(block.contentIndent, columns);
    }
  }
  sub.children[sub.children.length - 1].separator = "";
  // A new sublist starts at 1, as Tab's does, and its head is written so: an
  // outdented item's followers would otherwise open at the number they were
  // written with, which after the item's paragraph reads as its text unless
  // it is 1.
  if (fresh) {
    modelRestartList(sub);
    modelRenumberHead(sub, items[0]);
  }
  modelTouch(sub);
  return sub;
}

/**
 * Tab. Nest an item under the one before it.
 *
 * **A first item cannot be indented**, and that is markdown's rule rather than
 * a preference: there is nothing for it to nest under, and an indent written
 * anyway reparses as a continuation of whatever came before the list. The same
 * guard the old core's `canIndentListItem` made.
 *
 * It joins the previous item's existing sublist when there is one, so two Tabs
 * on two consecutive items give one nested list rather than two — and it takes
 * that list's own marker, which is the document's convention read from the
 * place it is written.
 */
function modelIndentItem(doc, item) {
  const list = item.parent;
  if (!list || list.kind !== "list") return null;
  if (modelMoveCodeTabbed([item])) return null;
  const at = list.children.indexOf(item);
  if (at <= 0) return null;
  const owner = list.children[at - 1];

  let sub = owner.children && owner.children.length
    ? owner.children[owner.children.length - 1]
    : null;
  if (!sub || sub.kind !== "list") {
    sub = modelContainerLike(doc, list);
    sub.marker = null;
    sub.contentIndent = null;
    modelRestartList(sub);
    modelAppendChild(doc, owner, sub, "\n");
  }

  const model = sub.children.length ? sub.children[sub.children.length - 1] : null;
  let marker = null;
  let contentIndent = null;
  if (model) {
    const next = modelNextMarker(doc, model);
    marker = next.marker;
    contentIndent = next.contentIndent;
  } else {
    // A sublist with nothing in it yet has no convention of its own, so the
    // item's own marker moves right — **except for its number**, which starts
    // again at one. An ordered list opening at `2.` is legal CommonMark and is
    // not what anybody writing one means; the digits belong to the list, and
    // this is a new list.
    const columns = modelIndentColumn(owner.contentIndent ?? "") - modelMarkerColumn(item.marker);
    marker = modelReindentMarker(item.marker, columns);
    const digits = MODEL_ORDERED_MARKER.exec(marker || "");
    if (digits) marker = digits[1] + "1" + digits[3];
    contentIndent = item.contentIndent === null ? null : modelShiftIndent(item.contentIndent, columns);
    if (contentIndent !== null && marker !== null && contentIndent.length !== marker.length &&
        item.contentIndent.length === item.marker.length) {
      contentIndent = marker.length > contentIndent.length
        ? contentIndent + " ".repeat(marker.length - contentIndent.length)
        : contentIndent.slice(0, marker.length);
    }
  }
  return modelMoveItem(doc, item, sub, sub.children.length, marker, contentIndent);
}

/**
 * Append a block as a container's last child.
 *
 * The separator goes on the child it displaces from that position, because a
 * separator describes what follows a block rather than what precedes it, and
 * the new last child has nothing after it.
 */
function modelAppendChild(doc, container, child, separator) {
  if (!container.children) container.children = [];
  const extra = modelBlockExtra(child);
  const kids = container.children;
  if (kids.length) kids[kids.length - 1].separator = separator ?? modelBlankSeparator(container);
  child.parent = container;
  child.separator = "";
  kids.push(child);
  modelSetLeadingAffix(child, extra);
  modelTouch(container);
  return child;
}

/**
 * Lift an item out of its list altogether, as a paragraph after it.
 *
 * The top-level half of the empty-item rules: Enter splits the list at the item
 * — what was above stays, what was below becomes a fresh list after the new
 * paragraph — and Backspace, which only reaches this on a first item, puts the
 * paragraph before the list and leaves the rest of it intact. Both are
 * `app.js`'s handler, which is the specification because it is what users have.
 */
function modelLiftItem(doc, item, md, before = false) {
  const list = item.parent;
  if (!list || list.kind !== "list") return null;
  const at = list.children.indexOf(item);
  const paragraph = modelParagraphBlock(doc, md);
  paragraph.quotePrefixes = item.quotePrefixes ? item.quotePrefixes.slice() : null;

  if (before) {
    modelRemoveBlock(doc, item);
    const outer = modelSiblings(doc, list);
    paragraph.parent = list.parent;
    paragraph.separator = modelBlankSeparator(list);
    outer.splice(outer.indexOf(list), 0, paragraph);
    modelSetLeadingAffix(paragraph, "");
    if (list.parent) modelTouch(list.parent);
    if (!list.children.length) modelPruneBlock(doc, list);
    return paragraph;
  }

  const followers = list.children.slice(at + 1);
  for (const child of followers) list.children.splice(list.children.indexOf(child), 1);
  if (list.children.length) list.children[list.children.length - 1].separator = "";
  const extras = followers.map((child) => modelBlockExtra(child));
  modelRemoveBlock(doc, item);
  modelInsertBlockAfter(doc, list, paragraph);

  if (followers.length) {
    const rest = modelContainerLike(doc, list);
    rest.children = followers;
    for (const child of followers) child.parent = rest;
    followers[followers.length - 1].separator = "";
    modelSetLeadingAffix(followers[0], extras[0]);
    modelTouch(followers[0]);
    modelInsertBlockAfter(doc, paragraph, rest);
    modelRenumberHead(rest, followers[0]);
    modelTouch(rest);
  }
  if (!list.children.length) modelPruneBlock(doc, list);
  return paragraph;
}

/**
 * Enter or Backspace on an empty item. Slice 4's step 5, and it is `app.js`'s
 * keydown handler with the engine taken out.
 *
 * Four behaviours, in the order that handler tests them: Backspace with a
 * bullet directly above removes the item and puts the caret at the end of that
 * bullet — where the user expected it, and where contenteditable would not have
 * put it; a nested empty item outdents one level rather than leaving the list
 * outright, for Enter and a first-item Backspace alike; and a top-level one
 * leaves the list for a paragraph.
 */
function modelEmptyItemKey(doc, item, md, backspace) {
  const list = item.parent;
  if (!list || list.kind !== "list") return null;
  const at = list.children.indexOf(item);

  if (backspace && at > 0) {
    const above = list.children[at - 1];
    const tail = modelLeafBeside(doc, modelFlatten({ blocks: [item] }).find((b) => !b.children), -1);
    modelPruneBlock(doc, item);
    const target = tail && modelFlatten({ blocks: [above] }).includes(tail) ? tail : null;
    return target ? { block: target, offset: modelInlineText(target.inlines || []).length } : null;
  }

  const outdented = modelOutdentItem(doc, item);
  if (outdented) {
    const first = modelFlatten({ blocks: [outdented] }).find((block) => !block.children);
    return first ? { block: first, offset: 0 } : null;
  }

  const paragraph = modelLiftItem(doc, item, md, backspace);
  return paragraph ? { block: paragraph, offset: 0 } : null;
}

// ── Structure: leaves edited as source ───────────────────────────────────────
//
// Slice 4's step 6. A fence and an indented code block are the two leaves whose
// rendering is a `<pre><code>` a caret can enter, so they are the two that need
// a second text space: offsets into the block's own body rather than into an
// inline tree. A gap renders to nothing and has no DOM to be edited through, an
// `html_block`'s text is not its source, and a table row refuses — step 7.

// Whether this block is edited as source rather than as an inline tree.
function modelBearsSource(block) {
  return !block.children && !block.inlines && (block.kind === "fence" || block.kind === "code");
}

// The body a fence or an indented code block renders, which is also what the
// parser recorded. markdown-it's own `content` for both is the body with every
// line's prefix already taken off, which is exactly the text the `<pre>` holds.
function modelSourceText(block) {
  const token = block.tokens.find((candidate) => candidate.type === "fence" || candidate.type === "code_block");
  return token ? token.content : "";
}

// The lines of a source-bearing block's body, without the one its closing
// newline would start.
function modelSourceBodyLines(body) {
  const lines = body.split("\n");
  if (lines[lines.length - 1] === "") lines.pop();
  return lines;
}

/**
 * What the file put in front of each of a source-bearing block's body lines.
 *
 * Read off the block's own bytes rather than recomposed from the affixes it
 * recorded, because for these kinds there is nothing recorded: `leadingAffix`
 * is only ever set for a block with an inline token, and a fence has none. The
 * subtraction is the same one the tiler makes — a source line ends with its own
 * content line, and everything before that is the prefix.
 *
 * **Null for a blank line**, whose bytes stop short of the indent a letter typed
 * there needs. `modelSourceSplice` fills those in.
 */
function modelSourcePrefixes(block, lines) {
  return modelSourceBodyLines(modelSourceText(block)).map((body, i) => {
    const line = lines[i];
    if (body === "" || line === undefined) return null;
    return line.endsWith(body) ? line.slice(0, line.length - body.length) : modelSplitTabPrefix(line, body);
  });
}

// The prefix of a line whose code starts inside a tab: `- p`, blank, then
// `\t\tfoo` is code from column 6, and the second tab runs from 4 to 8. The
// parser gives the rest of that tab to the code as spaces, so no spelling with
// the tab in it is the prefix: its columns are, written as spaces.
function modelSplitTabPrefix(line, body) {
  for (let i = line.indexOf("\t"); i >= 0; i = line.indexOf("\t", i + 1)) {
    const rest = line.slice(i + 1);
    if (!body.endsWith(rest)) continue;
    const left = body.length - rest.length;
    if (left < 1 || left > 3 || body.slice(0, left).trim()) continue;
    let columns = "";
    for (const c of line.slice(0, i + 1)) columns += c === "\t" ? " ".repeat(4 - columns.length % 4) : c;
    return columns.slice(0, columns.length - left);
  }
  return null;
}

// A prefix as a line further down the same block carries it: a list marker
// opens its item once, and stands as spaces after that.
function modelContinuedPrefix(prefix) {
  return prefix.replace(/[^>\t ]/g, " ");
}

// The prefix for a line with no neighbour to take one from: the opening
// fence's, or what the block had when it last held words, or the four spaces
// that make a block code.
function modelSourceDefaultPrefix(block, lines) {
  if (block.kind === "fence") return modelContinuedPrefix(/^[^`~]*/.exec(lines[0] || "")[0]);
  return block.sourcePrefix ?? "    ";
}

/**
 * Replace `[from, to)` in a source-bearing block's body, and hand back the
 * offset the caret lands on.
 *
 * **The block keeps a `source`, and it is the new bytes.** That is `modelTouch`
 * read inverted, and it is the honest shape rather than an exception carved out
 * of it: the contract is that a block whose content changed must not re-emit
 * its old bytes, and for a leaf whose content *is* source the new bytes satisfy
 * it directly. Its ancestors are cleared exactly as any other edit clears them,
 * so the recursion still reaches it — `modelEmitBlock`'s first case then hands
 * back bytes that are true.
 *
 * The parser's own `content` is updated alongside, because that is what
 * markdown-it's fence rule renders from. Updating the token the parser produced
 * is not the same thing as inventing one.
 */
function modelSourceSplice(block, from, to, text, md) {
  modelUnshare(block);
  if (!modelBearsSource(block)) return null;
  const body = modelSourceText(block);
  const start = Math.max(0, Math.min(from, body.length));
  const end = Math.max(start, Math.min(to, body.length));
  const typed = modelNormaliseTyped(text);
  const next = body.slice(0, start) + typed + body.slice(end);

  const token = block.tokens.find((candidate) => candidate.type === "fence" || candidate.type === "code_block");
  const written = block.source === null ? [] : block.source.split("\n");
  const count = (piece) => piece.split("\n").length - 1;
  const old = modelSourceBodyLines(body);
  const bodyLines = modelSourceBodyLines(next);
  const fence = block.kind === "fence";
  // A fence with a line beyond its body is a closed one. One nobody closed runs
  // to the end of what holds it, and the blank lines there are its body's to the
  // parser and the separator's to the file, so they are not written twice.
  const closed = fence && written.length >= old.length + 2;
  const head = fence ? written.slice(0, 1) : [];
  const foot = closed ? written.slice(-1) : [];
  const beyond = fence && !closed ? old.length + 1 - written.length : 0;
  // The file's line for each line of the body, by the body's own numbering.
  const lines = fence ? written.slice(1, written.length - foot.length)
    : Array(block.sourceUnwritten || 0).fill(undefined).concat(written);

  // **A line the edit did not touch is written as the bytes it was**, found by
  // its place from the start above the edit and from the end below it. One it
  // did keeps its prefix, and one it made, or a blank one, takes the nearest
  // line's above, or else below.
  const prefixes = modelSourcePrefixes(block, lines);
  const before = count(body.slice(0, start));
  const made = count(typed);
  const gone = count(body.slice(start, end));
  const was = (i) => (i <= before ? i : i > before + made ? i - made + gone : -1);
  const kept = bodyLines.map((_, i) => prefixes[was(i)] ?? null);
  const known = kept.find((prefix) => prefix !== null) ?? prefixes.find((prefix) => prefix !== null);
  let near = known === undefined ? modelSourceDefaultPrefix(block, written) : modelContinuedPrefix(known);
  // A blank first line may hold the marker of the item the block opens, which
  // is written nowhere else.
  if (!fence && old[0] === "" && bodyLines.length && /[^>\s]/.test(lines[0] || "")) {
    kept[0] = lines[0].trimEnd() + near.slice(lines[0].trimEnd().length);
  }
  const composed = bodyLines.map((line, i) => {
    const prefix = kept[i] ?? near;
    near = modelContinuedPrefix(prefix);
    const same = was(i);
    if ((i < before || i > before + made) && lines[same] !== undefined) return lines[same];
    return line === "" ? prefix.replace(/[ \t]+$/, "") : prefix + line;
  });
  for (let i = 0; i < beyond && composed.length && !bodyLines[composed.length - 1].trim(); i++) composed.pop();
  // A code block emptied of words keeps no indent in its bytes to read back.
  block.sourcePrefix = near;

  // The parser ends a body with a newline, but for a fence the file ends inside.
  if (token) token.content = next === "" || next.endsWith("\n") ? next : next + "\n";
  modelTouch(block);
  // A blank line at an indented code block's edge is one the file cannot hold:
  // written, it is the block's no longer but a gap beside it. So it is left out
  // until a letter makes it a line, unless it is the first and carries the
  // marker of the item the block opens.
  block.sourceUnwritten = 0;
  if (block.kind === "code" && bodyLines.some((line) => line.trim())) {
    while (!bodyLines[composed.length - 1].trim()) composed.pop();
    const lead = /[^>\s]/.test(composed[0]) ? 0 : bodyLines.findIndex((line) => line.trim());
    composed.splice(0, lead);
    block.sourceUnwritten = lead;
  }
  block.source = head.concat(composed, foot).join("\n");
  return start + typed.length;
}

/**
 * Lengthen a fence whose body holds a line that would close it, which text
 * pasted into it can bring: a fence in a document about markdown. The delimiter
 * grows to one longer than the longest such line, both ends of it. Any indent
 * counts, since a tab is worth fewer columns inside an item or a quote: a fence
 * longer than it need be is right too.
 */
function modelFenceOutgrow(block) {
  const token = block.kind === "fence" && block.tokens.find((candidate) => candidate.type === "fence");
  if (!token || !token.markup || block.source === null) return;
  const mark = token.markup[0];
  const body = modelSourceBodyLines(token.content);
  let longest = 0;
  for (const line of body) {
    const run = line.match(/^[ \t]*(`+|~+)[ \t]*$/);
    if (run && run[1][0] === mark) longest = Math.max(longest, run[1].length);
  }
  if (longest < token.markup.length) return;
  const grown = mark.repeat(longest + 1);
  const lines = block.source.split("\n");
  lines[0] = lines[0].replace(token.markup, grown);
  if (lines.length >= body.length + 2) lines.push(lines.pop().replace(/[`~]+/, (run) => (run.length > longest ? run : grown)));
  block.source = lines.join("\n");
  token.markup = grown;
}

// One level of a code block's own indentation: a tab where a line starts with
// one, or its shallowest indent where that is two to four spaces, or four.
function modelSourceIndent(body) {
  if (/^\t/m.test(body)) return "\t";
  const depths = [...body.matchAll(/^( {2,})\S/gm)].map((match) => match[1].length);
  return " ".repeat(Math.min(4, ...depths));
}

/**
 * Tab and Shift+Tab in a source-bearing block: `{ from, to }` for the selection
 * after, or null when there is nothing to do.
 *
 * At a caret, an indent goes in where the caret is. Over a selection, and for
 * Shift+Tab, it is each line the selection holds, one splice a line from the
 * last up, so every line keeps its own prefix and no offset still to be read
 * has moved. A line the selection only reaches the start of is not held.
 */
function modelIndentSource(block, from, to, outdent, md) {
  if (!modelBearsSource(block)) return null;
  const body = modelSourceText(block);
  const unit = modelSourceIndent(body);
  if (from === to && !outdent) {
    const at = modelSourceSplice(block, from, to, unit, md);
    return { from: at, to: at };
  }
  const starts = [body.lastIndexOf("\n", from - 1) + 1];
  if (from === 0) starts[0] = 0;
  for (let i = body.indexOf("\n", starts[0]) + 1; i > 0 && i < to; i = body.indexOf("\n", i) + 1) starts.push(i);
  const strip = new RegExp(`^(\\t| {1,${unit === "\t" ? 4 : unit.length}})`);
  const range = { from, to };
  let changed = false;
  for (const start of starts.reverse()) {
    const end = body.indexOf("\n", start);
    const line = body.slice(start, end < 0 ? body.length : end);
    const cut = outdent ? (strip.exec(line) || [""])[0].length : 0;
    const add = outdent || line === "" ? "" : unit;
    if (!cut && !add) continue;
    modelSourceSplice(block, start, start + cut, add, md);
    changed = true;
    // An end at a line's start stays there, so what was selected stays so.
    for (const key of ["from", "to"]) {
      if (range[key] > start) range[key] += add.length - Math.min(cut, range[key] - start);
    }
  }
  return changed ? range : null;
}

/**
 * The document always has a block the caret can be in, and it is never a table.
 *
 * Two rules in one function because they are one question. `modelRender` draws
 * a filler paragraph belonging to no block when a document has none, which was
 * slice 1's placeholder for the first: deleting everything leaves **one empty
 * paragraph block**, so the caret is always inside something the model knows
 * the name of.
 *
 * The second is a table as the last block. It was a trap while a table
 * refused the caret (stage 2's slice 4 to stage 3's slice 4), and it still is
 * one with the caret welcome in its cells: nothing a key does in a cell leaves
 * the table downwards, so a document ending on one is un-appendable. An empty
 * paragraph after it is the answer, and it is **free**: an empty block emits
 * nothing and takes the separator before it, so the file is byte for byte what
 * it was.
 */
function modelEnsureBlock(doc, md) {
  const last = doc.blocks.length ? doc.blocks[doc.blocks.length - 1] : null;
  // Nothing leaves a table or a rule downwards, so the document must not end
  // on one.
  if (last && last.kind !== "table" && last.kind !== "hr") return null;
  const block = modelParagraphBlock(doc, md);
  if (last) {
    modelInsertBlockAfter(doc, last, block);
    last.separator = modelBlankSeparator(last);
  } else {
    doc.blocks.push(block);
  }
  return block;
}

// The nearest item a block sits in, or null. What Tab, Shift+Tab and the
// empty-item rules all ask first.
function modelItemAncestor(block) {
  for (let node = block; node; node = node.parent) {
    if (node.kind === "item") return node;
  }
  return null;
}

/**
 * Give an empty item somewhere to type.
 *
 * 1b records an empty item as a **leaf** holding nothing but its own marker,
 * which is right for the file — there is no paragraph there for a span to be
 * taken from — and useless for a caret, which has to be inside a block that can
 * hold text. So the first keystroke in one turns it into the container it is
 * about to be.
 *
 * The paragraph's tokens are hidden when a sibling item's are, which is what
 * keeps a tight list tight: markdown-it hides a tight item's paragraph, so a
 * visible one would render `<p>` inside the `<li>` and the list would go loose
 * on screen without a byte of the file changing.
 *
 * The bytes do not change either way — an empty item emitted from an empty
 * paragraph is the same trimmed marker it was — so this costs nothing until
 * something is typed.
 */
function modelFillItem(doc, item, md) {
  if (item.children || item.inlines) return null;
  const paragraph = modelParagraphBlock(doc, md);
  paragraph.quotePrefixes = item.quotePrefixes ? item.quotePrefixes.slice() : null;

  const list = item.parent;
  const sibling = list && list.children
    ? list.children.find((child) => child !== item && child.children && child.children[0])
    : null;
  const model = sibling ? sibling.children[0] : null;
  if (model && model.tokens[0] && model.tokens[0].hidden) {
    paragraph.tokens[0].hidden = true;
    paragraph.tokens[paragraph.tokens.length - 1].hidden = true;
  }

  // **An empty item's marker has no pad**, because there was nothing after it
  // to pad from — `modelItemPrefix` records `-` where a written item records
  // `- `. So an item that has just been given somewhere to type needs the
  // separator its own bytes never had, which is the empty-heading rule in
  // `modelEmitLeaf` one construct along and fails the same way without it: the
  // file stops holding a list and the document looks right on screen.
  if (item.marker !== null && !/[ \t]$/.test(item.marker)) {
    item.marker += " ";
    item.contentIndent = " ".repeat(item.marker.length);
  }

  item.children = [paragraph];
  item.leading = "";
  paragraph.parent = item;
  paragraph.separator = "";
  modelSetLeadingAffix(paragraph, "");
  modelTouch(paragraph);
  return paragraph;
}

// ── Structure: splicing in a second document ─────────────────────────────────
//
// Slice 5's step 1. A paste parses to a **second document**, and nothing in it
// is safe to put into the first as it stands: its ids were minted from 1 and
// collide, and its bytes were written flush left with none of the affixes the
// place it lands needs. Both failures are silent — one hands `modelElementFor`
// the wrong element, the other writes lines into a quote that carry no `> `.

/**
 * Make a second document's blocks fit this one, in place.
 *
 * `like` is the block they land beside, and everything positional is taken from
 * it: the quote chain a block inside a quote has to carry on every line, and
 * the column an item's marker has to start at. Everything identifying is taken
 * from `doc`: a fresh id per block, from the counter that exists so that a
 * block the editor creates can never wear a block the parser created's name.
 *
 * **Every adopted block loses its `source`.** That looks like throwing bytes
 * away and is the opposite: the bytes it has describe a document that no longer
 * exists, written at column 0 with no chain and no indent, so re-emitting them
 * is how a paste into a blockquote stops being quoted. Cleared, the block goes
 * through `modelEmitLeaf`, which is what composes an affix from a position —
 * the one thing the emitter is for.
 *
 * **A block inside a pasted quote keeps the chain it recorded, moved to where
 * it lands** (TODO 1.15). A quote is a container and writes nothing itself, so
 * the `>` of a pasted quote is recorded on the blocks inside it and nowhere
 * else; until 2026-11-28 this gave every block the landing block's chain
 * instead, and a quote pasted outside a quote was drawn as one and written
 * without a `>` on any line. Each line's prefix is the landing quote's, then
 * the block's own with its indent moved to the landing column — the same move
 * a fence's bytes get below. A lazy line recorded none and still has none.
 * Such a block keeps its `leadingAffix` too, since its place inside what was
 * pasted has not changed, and an item inside a pasted quote keeps its marker
 * where it is: the chain in front of it carries the column now.
 *
 * **The column is the emitter's when the landing chain holds a `>`**, read
 * through `modelItemAffix`: a landing block in a quote inside an item has that
 * item's indent in its chain already, and adding it again after the `>` writes
 * the same nesting in other bytes. A landing chain with no `>` in it carries
 * nothing — no quote at all, or a quote opening an item, whose first line's
 * chain is not recorded — and there the nearest item's indent is the only
 * thing keeping what lands inside its list. A quote four columns in, under a
 * nested item, went unrecorded too until tasks/quote-under-nested-item.md.
 */
function modelAdoptBlocks(doc, blocks, like) {
  const chain = like.quotePrefixes;
  const quote = chain && chain.length ? chain[0] : "";
  const item = quote.includes(">") ? modelItemAffix(like) : modelItemAncestor(like);
  const column = item && item.contentIndent !== null ? modelIndentColumn(item.contentIndent) : 0;

  const bare = quote.replace(/[ \t]+$/, "");
  // Whether the landing item is one the emitter will give these blocks as
  // their own. Not across a quote, which is the unrecorded landing above.
  const lands = !!modelItemAffix(like);

  // `shift` is how many columns everything at this depth moves: the landing
  // column at the top of what was pasted, and under a pasted item however far
  // that item's content moved, which is measured off its marker before and
  // after. A tab in the marker can make that nothing: `-\t` pasted two columns
  // in still starts its content at column 4, and what is under it stays put.
  const walk = (list, parent, nested, shift) => {
    const moved = (prefix) => quote + modelShiftSource(prefix, shift);
    for (const block of list) {
      const bytes = block.source;
      let inner = shift;
      // The chain this block recorded where it was parsed: null unless it is
      // inside a quote that was pasted with it.
      const own = block.quotePrefixes;
      block.id = modelMintId(doc);
      block.source = null;
      block.parent = parent;
      block.quotePrefixes = own ? own.map(moved) : chain ? chain.slice() : null;
      // The lines between two blocks of a pasted container move with it. A
      // blank one, a loose list's above all, is inside the landing quote and
      // has to say so, or the quote ends there; a `>` line, which is where a
      // quote's gap keeps its blank line (TODO 1.12), is moved as a prefix is
      // and written with no space after it, as the emitter writes one.
      // The top level's separators are the caller's.
      if (nested && block.separator) {
        block.separator = block.separator.replace(/\n([^\r\n]*)(?=\r?\n)/g,
          (all, line) => "\n" + (line.trim() ? moved(line).replace(/[ \t]+$/, "") : bare));
      }
      // A table's recorded line prefixes were for the document it was parsed in;
      // here they are worked out from where it now sits. See modelTablePrefixes.
      if (block.kind === "table") block.tablePrefixes = null;
      // An item's marker is absolute in this model (slice 4), so a list pasted
      // into an indented context has every marker beneath it moved by the same
      // number of columns — the shift `modelMoveItem` does, arriving at the one
      // other place a block changes container. Its continuation indent moves
      // as far as its content did, which is not always as far as its marker.
      if (block.kind === "item" && shift && !own) {
        const was = block.marker;
        block.marker = modelReindentMarker(block.marker, shift);
        // Measured only at a landing with no quote chain. Behind a `>` the
        // line's tab stops are the parser's to place and it does not place
        // them by this file's column count, so there everything under the
        // item moves by the landing column, which is what it did before this
        // measure existed and is what parses.
        if (was !== null && !quote) inner = modelIndentColumn(block.marker) - modelIndentColumn(was);
        if (block.contentIndent !== null) block.contentIndent = modelShiftIndent(block.contentIndent, inner);
      }
      // **A heading is positional** (TODO 1.17): the emitter gives it its
      // item's marker or indent from where it sits, so one that lands in an
      // item needs nothing done. Two do. One marked `absolute`, whose `open`
      // holds its indent, has the columns put into its shape, as spaces after
      // the indent it had, which a tab there cannot swallow (TODO 1.16). And
      // at a landing whose item the emitter will not give it, the indent is
      // all that keeps it in the list, so it is made absolute and given it.
      // Not inside a pasted quote, where the chain carries the column.
      if (block.kind === "heading" && block.headingShape && shift > 0 && !own &&
          (block.headingShape.absolute || (!nested && !lands))) {
        const indent = (text) => {
          const lead = /^[ \t]*/.exec(text)[0];
          return lead + " ".repeat(shift) + text.slice(lead.length);
        };
        const shape = block.headingShape;
        block.headingShape = Object.assign({}, shape, {
          open: indent(shape.open),
          underline: shape.underline === null ? null : indent(shape.underline),
          absolute: true,
        });
      }
      if (block.children) {
        walk(block.children, block, true, inner);
      } else if (block.inlines && own) {
        // Kept as recorded. The one piece that moves is an affix running from
        // the line's own column 0, which is a quote opening a pasted item:
        // `- > a` records the chain `""` and the affix `"- > "`.
        if (own[0] === "" && block.leadingAffix) block.leadingAffix = modelShiftSource(block.leadingAffix, shift);
      } else if (block.inlines) {
        modelSetLeadingAffix(block, "");
      } else {
        // **A leaf with no inline tree keeps its bytes**, which is slice 4's
        // inversion arriving here: its content *is* source, the emitter refuses
        // it, and clearing the source would leave nothing able to write a fence
        // back at all. So the bytes are moved rather than dropped — every line
        // shifted to its new column and given the quote chain it now sits
        // behind.
        block.source = quote
          ? modelShiftSource(bytes, shift).split("\n").map((line) => (line === "" ? quote.replace(/[ \t]+$/, "") : quote + line)).join("\n")
          : modelShiftSource(bytes, shift);
        // A quote's blank line arrives from Turndown as `> `, and a line that
        // is nothing but a chain is written without the space after it, as the
        // emitter writes one (D3).
        if (block.kind === "gap") block.source = block.source.replace(/^([ \t>]*>)[ \t]+$/gm, "$1");
      }
    }
  };
  walk(blocks, like.parent, false, column);
  return blocks;
}

/**
 * Put a run of blocks into the document at a position inside `block`.
 *
 * **The splice rule is the conventional one**, and it is written here rather
 * than in the caller because it is where pasting feels wrong when it is wrong:
 * the block is split at the offset, the first pasted block merges into the
 * head, the last merges into the tail, and whole blocks land between. A
 * one-block paste is that with nothing in the middle, which is the common case
 * and reduces to an inline splice — so it is taken first, and never reaches the
 * structural path at all.
 *
 * **They land as siblings of the block the caret was in.** Enter promotes to
 * the nearest item; this does not, so pasting three paragraphs into a bullet
 * gives one bullet holding three paragraphs rather than three bullets. Nothing
 * is lifted out of the container the caret was in, which is the direction worth
 * being cowardly in: a paste that moved content *out* of a list would be a
 * structural edit nobody asked for.
 *
 * Returns the model position the caret lands on — the end of what was pasted —
 * or null when the target cannot take it.
 */
function modelInsertBlocks(doc, block, offset, blocks) {
  modelUnshare(block);
  // **A list holds no gap** (TODO 1.12's stage 5): a gap pasted or dropped
  // into an item would be drawn and never written, so it is left out. A quote
  // keeps one, and the top level does; only the container the blocks land in
  // decides, so a quote inside an item keeps its gaps.
  if (block.parent && block.parent.kind === "item") {
    blocks = blocks.filter((pasted, i) => i === 0 || i === blocks.length - 1 ||
      !(pasted.kind === "paragraph" && pasted.inlines && modelInlineText(pasted.inlines) === ""));
  }
  if (!blocks.length) return { block, offset };
  if (!block.inlines) return null;
  modelAdoptBlocks(doc, blocks, block);

  const first = blocks[0];
  const last = blocks[blocks.length - 1];

  // One leaf, merged straight in: the whole of an ordinary paste of a few
  // words, and it must not split anything.
  if (blocks.length === 1 && first.inlines && !first.children) {
    const cut = modelInlineSplit(block.inlines, offset);
    block.inlines = cut.head.concat(first.inlines, cut.tail);
    if (block.inline) block.inline.children = modelInlineTokens(block.inlines);
    modelHeadingOneLine(block);
    modelTouch(block);
    return { block, offset: offset + modelInlineText(first.inlines).length };
  }

  // Never trimmed: the two halves are about to be rejoined around what is
  // pasted, so the whitespace at the cut is in the middle of a line.
  const tail = modelSplitLeaf(doc, block, offset, false);
  if (!tail) return null;

  let after = block;
  for (const pasted of blocks) {
    modelInsertBlockAfter(doc, after, pasted);
    after = pasted;
  }

  // The first and last pasted blocks join the two halves of what was split
  // rather than sitting beside them, which is what makes a paste in the middle
  // of a sentence read as one sentence and not as three paragraphs. A pasted
  // *container* — a whole list — joins neither, and sits between them.
  //
  // The caret goes where the tail rejoins, which is the end of what was
  // pasted. `modelMergeBlocks` hands back exactly that offset.
  let at = { block: tail, offset: 0 };
  if (last.inlines && !last.children && tail.inlines) {
    const join = modelMergeBlocks(doc, last, tail);
    if (join !== null) at = { block: last, offset: join };
  } else {
    // Nothing joined the tail, so it is a block in its own right again and the
    // whitespace at the cut is at its own edge after all — where markdown
    // cannot carry it. This is the one case the untrimmed split above has to
    // hand back, and it is exactly Enter's rule applying because the two halves
    // stayed apart.
    modelInlineTrimEdge(tail.inlines, -1);
    if (tail.inline) tail.inline.children = modelInlineTokens(tail.inlines);
    modelTouch(tail);
  }
  // `first === last` cannot reach here: a single mergeable leaf took the fast
  // path above, and a single container fails this test as it fails the one
  // before it.
  if (first !== last && first.inlines && !first.children && block.inlines) {
    modelMergeBlocks(doc, block, first);
  }
  return at;
}

// The label a reference link or image resolved through, or null for an inline
// one. A link carries the parser's `data-ref-label` stamp; an image has none,
// and is read off the tail it was written with: `(…)` is inline, `[label]` names
// its label, and `[]` or nothing at all is labelled by its own text.
function modelReferenceLabelOf(node) {
  if (!node.token) return null;
  if (node.kind === "link") return node.token.attrGet("data-ref-label") ?? null;
  if (node.kind !== "image" || node.tail == null || node.tail.startsWith("(")) return null;
  const named = /^\[([^]*)\]$/.exec(node.tail);
  return named && named[1] ? named[1] : node.raw ?? node.content ?? null;
}

/**
 * Blocks bound for a table cell, flattened to one paragraph of inline content.
 * Stage 3's slice 4, settled 2026-10-31.
 *
 * A GFM cell holds one line of inline markdown, so whatever is pasted or
 * dropped into one becomes that: each pasted block's inline source in order,
 * joined by a space, every line break a space — a hard break's spelling with
 * it — and a code block's text as plain text. Bold, links and code spans come
 * through, since they are inline; a heading's `#`, a list's markers and the
 * blank lines between paragraphs do not, since a cell has nowhere for them.
 * The line is guarded against reading as a block start and parsed, and if the
 * parser still reads anything but one paragraph the text goes in plain.
 */
function modelCellBlocks(doc, md, blocks) {
  // Written and read with the document's definitions, as the drag is, so a
  // `[b]` that is text here stays text in the file where `b` is defined.
  const env = modelReferenceEnv(doc, md);
  const known = modelDefinesFor(env, md);
  // A pasted reference link whose label the document does not define, or
  // defines as another address, is written inline: the definition that came
  // with it is a block, which a cell has nowhere for.
  const foreign = new Set();
  const visit = (nodes) => {
    for (const node of nodes || []) {
      const label = modelReferenceLabelOf(node);
      if (label !== null) {
        const key = md.utils.normalizeReference(label);
        const there = env.references && env.references[key];
        const dest = node.token.attrGet(node.kind === "image" ? "src" : "href");
        if (!there || there.href !== dest || (there.title || null) !== (node.token.attrGet("title") || null)) {
          foreign.add(key);
          node.tail = null;
        }
      }
      visit(node.children);
    }
  };
  const writes = (label) => !foreign.has(md.utils.normalizeReference(label));
  if (known) writes.labels = known.labels;
  const pieces = [];
  for (const leaf of modelFlatten({ blocks })) {
    if (leaf.children) continue;
    if (leaf.inlines) {
      visit(leaf.inlines);
      pieces.push(modelInlineSource(leaf.inlines, md, writes));
    } else if (leaf.kind === "fence" || leaf.kind === "code") {
      const body = (leaf.tokens.length ? leaf.tokens[0].content : "").replace(/\s*\n\s*/g, " ").trim();
      if (body) pieces.push(modelEscapeText(md, body));
    }
  }
  const line = pieces
    .join(" ")
    .replace(/(?:\\| {2,})\n/g, " ")
    .replace(/\s*\n\s*/g, " ")
    .trim();
  if (!line) return [];
  const parsed = modelParse(modelEscapeLineStarts(md, line) + "\n", md, env).blocks;
  if (parsed.length === 1 && parsed[0].kind === "paragraph") return parsed;
  return modelTextBlocks(doc, md, line);
}

// ── Structure: tables ────────────────────────────────────────────────────────
//
// Stage 3's slice 5, the rest of TODO 1.1.8. Slice 4 made a cell a place to
// type; this makes the grid itself editable — rows, columns, alignment, the
// table as a whole, and a way to make one.
//
// **Everything is index arithmetic on the table's rows, and nothing is
// hand-built.** A row or a cell that does not exist yet is taken from the
// parser, as a one-row or one-column template table, and given fresh ids — the
// stage 2 rule for anything a command creates, and for the same reason: a cell
// has three tokens that render one `<th>` or `<td>`, and a second place that
// knew how to make them would be free to disagree with the parser.
//
// **And the parser judges the result.** Each command writes the whole table out
// the way the emitter will and parses that; a table that does not come back with
// the same grid is a refusal, as the lists' `modelSettleLists` is for lists.
// What a command returns is `{ at }` for where the caret goes, or `{ refused }`
// with the sentence to tell the user, or null for "this is not a table".

const MODEL_TABLE_RAGGED = "This table has a row longer than its header, and changing its rows or columns would drop the extra cells from the file.";

function modelTableOf(block) {
  for (let node = block; node; node = node.parent) {
    if (node.kind === "table") return node;
  }
  return null;
}

// Where a cell sits: its table, the table's rows, and its row and column.
function modelTableContext(cell) {
  if (!cell || cell.kind !== "cell") return null;
  const table = modelTableOf(cell);
  if (!table) return null;
  const rows = modelTableRows(table);
  const r = rows.indexOf(cell.parent);
  const c = cell.parent ? cell.parent.children.indexOf(cell) : -1;
  return r < 0 || c < 0 ? null : { table, rows, r, c };
}

// A row longer than the header has cells nobody was shown, which the parser
// drops and the file still holds. Rewriting the table from the model would lose
// them, so every structural command declines such a table. A short row is padded
// by the parser and is only improved by being written out.
function modelTableRagged(table) {
  const lines = table.tableCells;
  if (!lines || !lines.length) return false;
  return lines.some((cells, i) => i !== 1 && cells.length > lines[0].length);
}

// A table of the right width from the parser, its ids minted into this
// document, for its rows and cells to be taken from.
function modelTableTemplate(doc, md, columns, bodyRows) {
  const line = "|" + " |".repeat(columns);
  const text = [line, "|" + "-|".repeat(columns), ...Array(bodyRows).fill(line)].join("\n") + "\n";
  const parsed = modelParse(text, md).blocks;
  if (parsed.length !== 1 || parsed[0].kind !== "table") return null;
  const mint = (block) => {
    block.id = modelMintId(doc);
    block.source = null;
    if (block.children) block.children.forEach(mint);
  };
  mint(parsed[0]);
  return parsed[0];
}

// A cell's column alignment, in the cell's model and on the token that renders
// it. The token is written, so the cell has to be its own first.
function modelSetCellAlign(cell, align) {
  modelUnshare(cell);
  const open = cell.tokens[0];
  const rest = (open.attrs || []).filter((attr) => attr[0] !== "style");
  open.attrs = align ? rest.concat([["style", "text-align:" + align]]) : rest.length ? rest : null;
  cell.align = align;
}

// The separators between a container's children. A table is emitted whole and
// nothing reads these, but a container's last child ends with none and the rest
// with a newline, and `modelRemoveBlock` and the tiling checks assume it.
function modelTableSettle(block) {
  const children = block.children || [];
  children.forEach((child, i) => {
    child.parent = block;
    child.separator = i < children.length - 1 ? "\n" : "";
  });
}

/**
 * Whether the table, written out as the emitter will write it, parses back to
 * the grid the model holds: the same rows, the same cells in each, the same
 * text and the same alignment.
 */
function modelTableJudge(table, md, doc) {
  const lines = modelTableLines(table, md, doc);
  const parsed = modelParse(lines.join("\n") + "\n", md).blocks;
  if (parsed.length !== 1 || parsed[0].kind !== "table") return false;
  const back = modelTableRows(parsed[0]);
  const rows = modelTableRows(table);
  if (back.length !== rows.length) return false;
  const text = (cell) => modelInlineSource(cell.inlines || [], md, () => true);
  return back.every((row, i) =>
    row.children.length === rows[i].children.length &&
    row.children.every((cell, c) => {
      const mine = rows[i].children[c];
      return cell.align === mine.align && text(cell) === text(mine);
    }));
}

// A structural edit ends here: the table is touched, its remembered lines are
// let go (a row's index no longer names its line), and the parser has its say.
function modelTableSeal(doc, table, md) {
  modelTouch(table);
  modelTableSettle(table);
  table.tableLines = null;
  table.tableCells = null;
  return modelTableJudge(table, md, doc);
}

const MODEL_TABLE_REFUSED = "That cannot be done to this table.";

function modelTableInsertRow(doc, cell, below, md) {
  const ctx = modelTableContext(cell);
  if (!ctx) return null;
  const { table, rows, r, c } = ctx;
  if (modelTableRagged(table)) return { refused: MODEL_TABLE_RAGGED };
  if (!below && r === 0) return { refused: "A table starts with its header row, so nothing can go above it." };
  const template = modelTableTemplate(doc, md, rows[0].children.length, 1);
  if (!template) return { refused: MODEL_TABLE_REFUSED };
  const body = template.children.find((child) => child.kind === "table-body");
  const fresh = body.children[0];
  rows[0].children.forEach((head, i) => modelSetCellAlign(fresh.children[i], head.align));

  // A row goes into the section its neighbour is in — except below the header,
  // where it is the first body row, in a body a header-only table may not have.
  const section = rows[r].parent;
  let host = section;
  let index = section.children.indexOf(rows[r]) + (below ? 1 : 0);
  if (section.kind === "table-head") {
    host = table.children.find((child) => child.kind === "table-body") || null;
    index = 0;
  }
  if (host) {
    fresh.parent = host;
    host.children.splice(index, 0, fresh);
    modelTableSettle(host);
  } else {
    body.parent = table;
    table.children.push(body);
  }
  if (!modelTableSeal(doc, table, md)) return { refused: MODEL_TABLE_REFUSED };
  return { at: { block: fresh.children[c], offset: 0 } };
}

function modelTableDeleteRow(doc, cell, md) {
  const ctx = modelTableContext(cell);
  if (!ctx) return null;
  const { table, rows, r, c } = ctx;
  if (modelTableRagged(table)) return { refused: MODEL_TABLE_RAGGED };
  if (r === 0) return { refused: "A table needs its header row, so that row cannot be deleted." };
  const section = rows[r].parent;
  section.children.splice(section.children.indexOf(rows[r]), 1);
  if (section.children.length) modelTableSettle(section);
  else table.children.splice(table.children.indexOf(section), 1);
  if (!modelTableSeal(doc, table, md)) return { refused: MODEL_TABLE_REFUSED };
  const left = modelTableRows(table);
  return { at: { block: left[Math.min(r, left.length - 1)].children[c], offset: 0 } };
}

function modelTableInsertColumn(doc, cell, right, md) {
  const ctx = modelTableContext(cell);
  if (!ctx) return null;
  const { table, rows, r, c } = ctx;
  if (modelTableRagged(table)) return { refused: MODEL_TABLE_RAGGED };
  const template = modelTableTemplate(doc, md, 1, rows.length - 1);
  if (!template) return { refused: MODEL_TABLE_REFUSED };
  const fresh = modelTableRows(template);
  const at = c + (right ? 1 : 0);
  rows.forEach((row, i) => {
    const added = fresh[i].children[0];
    added.parent = row;
    row.children.splice(at, 0, added);
  });
  if (!modelTableSeal(doc, table, md)) return { refused: MODEL_TABLE_REFUSED };
  return { at: { block: rows[r].children[at], offset: 0 } };
}

function modelTableDeleteColumn(doc, cell, md) {
  const ctx = modelTableContext(cell);
  if (!ctx) return null;
  const { table, rows, r, c } = ctx;
  if (modelTableRagged(table)) return { refused: MODEL_TABLE_RAGGED };
  const width = rows[0].children.length;
  // The last column going is the table going.
  if (width === 1) return modelTableDelete(doc, table, md);
  rows.forEach((row) => row.children.splice(c, 1));
  if (!modelTableSeal(doc, table, md)) return { refused: MODEL_TABLE_REFUSED };
  return { at: { block: rows[r].children[Math.min(c, width - 2)], offset: 0 } };
}

/**
 * The table goes and an empty paragraph stays where it was, which is a shape
 * the item and quote machinery already knows — a bare removal would leave an
 * item with no children, or a quote with none. It emits nothing, so the file
 * simply loses the table.
 */
function modelTableDelete(doc, table, md) {
  const paragraph = modelParagraphBlock(doc, md);
  paragraph.quotePrefixes = table.quotePrefixes ? table.quotePrefixes.slice() : null;
  if (!modelInsertBlockAfter(doc, table, paragraph)) return { refused: MODEL_TABLE_REFUSED };
  modelRemoveBlock(doc, table);
  modelTouch(paragraph);
  modelEnsureBlock(doc, md);
  return { at: { block: paragraph, offset: 0 } };
}

/**
 * A column's alignment. Choosing the one it already has takes it off, which is
 * how every toggle in the Format menu reads; the header cell is the column's
 * record of it. The caret stays where it was, at `offset`.
 */
function modelTableAlign(doc, cell, align, md, offset = 0) {
  const ctx = modelTableContext(cell);
  if (!ctx) return null;
  const { table, rows, c } = ctx;
  if (modelTableRagged(table)) return { refused: MODEL_TABLE_RAGGED };
  const target = rows[0].children[c].align === align ? "" : align;
  rows.forEach((row) => modelSetCellAlign(row.children[c], target));
  if (!modelTableSeal(doc, table, md)) return { refused: MODEL_TABLE_REFUSED };
  return { at: { block: cell, offset } };
}

// The caret's column alignment, or null outside a table.
function modelTableAlignment(cell) {
  const ctx = modelTableContext(cell);
  return ctx ? ctx.rows[0].children[ctx.c].align : null;
}

// Cells in reading order, and the one a step from this one — the cell Tab and
// Shift+Tab go to. Null off either end.
function modelTableCellBeside(cell, step) {
  const ctx = modelTableContext(cell);
  if (!ctx) return null;
  const cells = ctx.rows.flatMap((row) => row.children);
  return cells[cells.indexOf(cell) + step] || null;
}

// The cell in the same column one row down, or null on the last row.
function modelTableCellBelow(cell) {
  const ctx = modelTableContext(cell);
  return ctx && ctx.rows[ctx.r + 1] ? ctx.rows[ctx.r + 1].children[ctx.c] : null;
}

/**
 * How this document writes tables: the commonest convention among the tables in
 * it that keep to one, else the formatter's default. A new table is written the
 * way its neighbours are, for the reason a rule is — the author's spelling over
 * a house style.
 */
function modelTableConvention(doc) {
  const seen = new Map();
  for (const block of modelFlatten(doc)) {
    if (block.kind !== "table" || !block.tableConvention) continue;
    const key = JSON.stringify(block.tableConvention);
    const entry = seen.get(key) || { convention: block.tableConvention, count: 0 };
    entry.count += 1;
    seen.set(key, entry);
  }
  let best = null;
  for (const entry of seen.values()) if (!best || entry.count > best.count) best = entry;
  return best ? best.convention : TABLE_CONVENTION_DEFAULT;
}

/**
 * Insert → Table: three columns, a header and two body rows, every cell empty,
 * written the way the document writes tables, with the caret in the first
 * header cell. At an empty paragraph it takes the paragraph's place; anywhere
 * else it splits the block at the caret the way a rule does.
 */
function modelInsertTable(doc, block, offset, md) {
  if (!block || !block.inlines || block.kind === "cell") return null;
  const convention = modelTableConvention(doc);
  const blank = ["", "", ""];
  const text = formatMarkdownTable([blank, blank, blank], ["", "", ""], convention);
  const parsed = modelParse(text + "\n", md).blocks;
  if (parsed.length !== 1 || parsed[0].kind !== "table") return null;
  const table = parsed[0];
  // Written from the model in the convention chosen, at the prefixes of
  // wherever it lands.
  table.tableConvention = convention;
  table.tableLines = null;
  table.tableCells = null;
  table.tablePrefixes = null;

  if (block.kind === "paragraph" && modelIsEmptyBlock(block)) {
    modelAdoptBlocks(doc, [table], block);
    if (!modelInsertBlockAfter(doc, block, table)) return null;
    modelRemoveBlock(doc, block);
    modelTouch(table);
    modelEnsureBlock(doc, md);
  } else if (!modelInsertStandalone(doc, block, offset, table, md)) {
    return null;
  }
  if (!modelTableJudge(table, md, doc)) return null;
  return { table, at: { block: modelTableRows(table)[0].children[0], offset: 0 } };
}

/**
 * Plain text as blocks, with nothing parsed.
 *
 * **Never markdown**, which is today's behaviour and the reason Insert →
 * *Paste markdown* is a separate action. In the model that is stronger than it
 * is today: a pasted `*foo*` becomes a text node whose `raw` is null, so
 * `modelEmitLeaf` escapes it on the way out and it stays literal in the file
 * rather than becoming emphasis the moment it is saved.
 *
 * A blank line starts a paragraph and a single newline is a softbreak inside
 * one, which is what the text itself says and what markdown means by the same
 * two shapes. U+00A0 is normalised here for the reason slice 3 gives: this is
 * the boundary, and it is the only place the character can be caught before it
 * is in the document.
 */
function modelTextBlocks(doc, md, text) {
  const out = [];
  for (const chunk of String(text).replace(/\r\n?/g, "\n").split(/\n[ \t]*\n+/)) {
    if (!chunk.length) continue;
    const block = modelParagraphBlock(doc, md);
    const lines = chunk.split("\n");
    for (let i = 0; i < lines.length; i += 1) {
      if (i) block.inlines.push({ kind: "softbreak", content: "", raw: null, markup: "", children: null, token: null, closeToken: null });
      if (lines[i]) block.inlines.push(modelTextNode(modelNormaliseTyped(lines[i])));
    }
    if (block.inline) block.inline.children = modelInlineTokens(block.inlines);
    out.push(block);
  }
  return out;
}

// ── History ──────────────────────────────────────────────────────────────────
//
// Stage 2's slice 6, step 1. An undo state is a **clone of the document**,
// decided against copy-on-write on 2026-09-19: blocks are mutable and the tree
// is cyclic through `parent`, so a state had to be either a clone or a sharing
// scheme, and the clone leaves `modelTouch` and the `parent` link it walks up
// exactly as they are. It is also strictly cheaper than what ships, which
// snapshots the entire document as an HTML string on the same cadence and has
// never been complained about.
//
// **Not `structuredClone`, and the cycle was never why.** It handles the cycle
// perfectly well, and then hands back markdown-it's `Token` as a bare object —
// which is what the structured clone algorithm does with a class instance — so
// the renderer throws `token.attrIndex is not a function` on the first image or
// fence in the document. Measured against the pinned markdown-it 13.0.1 rather
// than assumed, which is how the decision came to be written down wrong.
//
// **Every token is cloned and none is shared. Settled 2026-09-21, measured.**
// The inline tokens were never in question — `modelInlineTokens` reassigns
// `inline.children` after every edit, so two states sharing one inline token
// share one edit. The block-level ones look shareable and are not:
// `modelSourceSplice` writes `token.content` on a fence, so a shared fence
// token would give back an undo whose `source` holds the old bytes and whose
// token holds the new ones — the screen rendering the code the undo was meant
// to take back while a save files the code it did. **And nothing would report
// it**: `modelVerifyRender` skips exactly the blocks with no inline tree. The
// saving was 0.19ms on `docs/TODO.md` and 0.23ms on `CLAUDE.md` per step,
// against a full render at 16.8ms — so what sharing bought was a rule ("no
// command may mutate a token in place") that every future command would have to
// remember and that the shipped code has already broken once.
//
// **Aliases are preserved rather than flattened**, which is what `seen` is for.
// A block's `inline` *is* one of its own `tokens` — all 861 inline-bearing
// leaves in the oracle — and a `hiddenBefore` is a token out of the block
// before it, all 12 of them. Copy those twice and the two copies can disagree:
// `modelFillItem` sets `hidden` on a token one block reads through `tokens` and
// another through `hiddenBefore`. A map keyed on the original token makes the
// clone's token graph isomorphic to the original's instead of merely
// equivalent, which is a stronger property and costs one `Map`.

/**
 * One token, and everything under it, copied once per clone.
 *
 * `children` is followed because the `inline` token's are the block's inline
 * tokens, and a state that shared that array would share every edit made
 * through it. `map` is copied for the same reason nothing else here is shared:
 * a state has no business holding a reference into a document that is still
 * being edited, and it is two numbers.
 *
 * `meta` is the one thing carried by reference. markdown-it leaves it null,
 * except that 15 records a reference's label on a link or image as `{ label }`,
 * a string nothing writes to, and no rule this project configures writes one —
 * asserted in the `model` suite across every token of the oracle, so a parser
 * that puts anything else there fails a check rather than quietly sharing
 * whatever it holds.
 */
function modelCloneTokenInto(token, seen) {
  const already = seen.get(token);
  if (already) return already;
  const copy = modelCloneToken(token);
  seen.set(token, copy);
  if (Array.isArray(token.map)) copy.map = token.map.slice();
  if (Array.isArray(token.children)) {
    copy.children = token.children.map((child) => modelCloneTokenInto(child, seen));
  }
  return copy;
}

// An inline node holds two token references, its children, and otherwise
// strings — `kind`, `markup`, `content`, `raw`, `tail`. So the copy is the
// object plus those three fields, and modelUnshare below is its only caller:
// it is what gives one block its contents back before an edit writes to them.
function modelCloneInlinesInto(nodes, seen) {
  return nodes.map((node) => {
    const copy = Object.assign({}, node);
    if (node.token) copy.token = modelCloneTokenInto(node.token, seen);
    if (node.closeToken) copy.closeToken = modelCloneTokenInto(node.closeToken, seen);
    if (node.children) copy.children = modelCloneInlinesInto(node.children, seen);
    return copy;
  });
}

/**
 * The markdown for `[from, to)` of a block's inline tree — what a drag inside
 * the document carries, slice 7's step 2.
 *
 * A drag that starts inside the editor knows exactly what it moves, in model
 * coordinates, so it moves the model's own content rather than re-reading the
 * clipboard: Firefox and Chrome both dropped an equation from a dragged
 * selection on 2026-10-01, measured by hand, and as a move that deleted it from
 * the document. Markdown rather than the nodes themselves, because the drop
 * then goes through the same parse every paste does — the tokens come from the
 * parser, slice 4's rule — and an inline tree's source re-parses to itself,
 * which the oracle sweep already proves. Works on a clone, since splitting
 * mutates the nodes it splits. Null for a block with no inline tree. Given the
 * document's reference `env`, it writes what the drop will read back with
 * the same definitions.
 */
function modelInlineSourceRange(block, from, to, md, env) {
  if (!block.inlines) return null;
  const nodes = modelCloneInlinesInto(block.inlines, new Map());
  const before = modelInlineSplit(nodes, to).head;
  return modelInlineSource(modelInlineSplit(before, from).tail, md, modelDefinesFor(env, md));
}

// The same range as the text on screen, or null where that would lose
// something: a mark, a link's address, an equation. What a code block takes,
// since it would show the escapes and references the source needs.
function modelInlinePlainRange(block, from, to) {
  const nodes = modelInlineSplit(modelCloneInlinesInto(block.inlines, new Map()), to).head;
  const range = modelInlineSplit(nodes, from).tail;
  return range.every((node) => ["text", "softbreak", "hardbreak"].includes(node.kind)) ? modelInlineText(range) : null;
}

/**
 * The blocks a drag inside the document lands: `fragment`, which
 * `modelInlineSourceRange` wrote, read back as the inline text it was.
 *
 * A range of one block's inline text can start a line with what opens a block
 * there — `[b]: v` off a continuation line, `# x` or `***` out of a line's
 * middle — and parsed on its own it is a definition that shows nothing, a
 * heading, a rule. So its line starts are guarded the way a paragraph's own
 * emitter guards them, `modelEscapeLineStarts`, and the parse is one paragraph.
 *
 * **Its edge spaces land with it where they land mid-line**, which `edges`
 * says — the input layer knows where the drop is, and a space at a line's
 * start or end is one the file cannot hold. They go into the parse as
 * character references, ` # x` as `&#32;# x`, which also keeps a first line
 * from opening anything. **A break at either end is not carried**: there is
 * nothing after it in the fragment, and markdown cannot end a paragraph with
 * one, so it would land as a literal backslash or not at all.
 *
 * **The guard is taken back out of what landed.** The paragraph lands in
 * another one, whose emitter guards its own line starts, so a backslash or a
 * reference left in a text's raw spelling would sit in the file mid-line,
 * `q\# x r`, for no reason. The references are put back as the spaces they
 * were, and each backslash is taken out of the text holding the one the guard
 * put in, counted along its line; the landed tree must then write what was
 * dragged back exactly. When it does not, the drop tries again without the
 * edge spaces, and then keeps the guard, which reads the same. A fragment the
 * guard cannot make one paragraph is parsed as it is, as before.
 */
function modelDropBlocks(fragment, md, env, edges = { lead: true, trail: true }) {
  let text = fragment.replace(/^(?:[ \t]*\\?\n[ \t]*)+/, "");
  for (let end = /\n[ \t]*$/.exec(text); end; end = /\n[ \t]*$/.exec(text)) {
    const head = text.slice(0, end.index);
    const slashes = /\\+$/.exec(head);
    text = slashes && slashes[0].length % 2 ? head.slice(0, -1) : head.replace(/[ \t]+$/, "");
  }
  const lead = /^[ \t]*/.exec(text)[0];
  const body = text.slice(lead.length).replace(/[ \t]+$/, "");
  const trail = text.slice(lead.length + body.length);
  if (!body) return modelParse(text, md, env).blocks;
  return modelDropLanding(body, edges.lead ? lead : "", edges.trail ? trail : "", md, env, true)
    || modelDropLanding(body, "", "", md, env, false)
    || modelParse(text, md, env).blocks;
}

// One try at `modelDropBlocks`'s landing: `body` with `lead` and `trail` at its
// edges, as one paragraph that writes exactly that back. Null when the parse is
// not one paragraph, and, when `strict`, when it does not write it back; not
// strict, the guard's backslashes stay rather than fail.
function modelDropLanding(body, lead, trail, md, env, strict) {
  const want = lead + body + trail;
  const refer = (space) => space.replace(/[ \t]/g, (c) => (c === " " ? "&#32;" : "&#9;"));
  const guarded = modelEscapeLineStarts(md, refer(lead) + body + refer(trail));
  const blocks = modelParse(guarded, md, env).blocks;
  if (blocks.length !== 1 || blocks[0].kind !== "paragraph" || !blocks[0].inlines) return null;
  if (guarded === want) return blocks;

  // Every text leaf with a raw spelling, by the line it is on.
  const lines = guarded.split("\n").map(() => []);
  let line = 0;
  (function walk(nodes) {
    for (const node of nodes) {
      if (node.kind === "softbreak" || node.kind === "hardbreak") line++;
      else if (node.kind === "text" && node.raw != null && lines[line]) lines[line].push(node);
      if (node.children) walk(node.children);
    }
  })(blocks[0].inlines);
  const undo = new Map();
  const respell = (node, raw) => {
    if (!undo.has(node)) undo.set(node, node.raw);
    node.raw = raw;
  };
  const fail = () => {
    for (const [node, raw] of undo) node.raw = raw;
    return strict ? null : blocks;
  };

  // The edge spaces, back as themselves.
  let have = guarded;
  if (lead) {
    const first = lines[0][0];
    if (!first || !first.raw.startsWith(refer(lead))) return fail();
    respell(first, lead + first.raw.slice(refer(lead).length));
    have = lead + have.slice(refer(lead).length);
  }
  if (trail) {
    const last = lines[lines.length - 1].at(-1);
    if (!last || !last.raw.endsWith(refer(trail))) return fail();
    respell(last, last.raw.slice(0, last.raw.length - refer(trail).length) + trail);
    have = have.slice(0, have.length - refer(trail).length) + trail;
  }

  // The guard's backslashes, one per line at most, each taken out of the text
  // holding it: the k-th of its kind along the line is the k-th in the line's
  // texts, in order.
  const wanted = want.split("\n");
  const got = have.split("\n");
  if (wanted.length !== got.length) return fail();
  for (let i = 0; i < got.length; i++) {
    if (got[i] === wanted[i]) continue;
    let at = 0;
    while (got[i][at] === wanted[i][at]) at++;
    if (got[i][at] !== "\\" || got[i].slice(0, at) + got[i].slice(at + 1) !== wanted[i]) return fail();
    const escaped = "\\" + got[i][at + 1];
    let skip = got[i].slice(0, at).split(escaped).length - 1;
    let done = false;
    for (const node of lines[i]) {
      for (let cut = node.raw.indexOf(escaped); cut >= 0 && !done; cut = node.raw.indexOf(escaped, cut + 1)) {
        if (skip-- > 0) continue;
        respell(node, node.raw.slice(0, cut) + node.raw.slice(cut + 1));
        done = true;
      }
      if (done) break;
    }
    if (!done) return fail();
  }
  if (modelInlineSource(blocks[0].inlines, md, modelDefinesFor(env, md)) !== want) return fail();
  return blocks;
}

function modelForkBlock(block, parent) {
  block.shared = true;
  const copy = Object.assign({}, block);
  copy.parent = parent;
  copy.quotePrefixes = block.quotePrefixes ? block.quotePrefixes.slice() : null;
  copy.headingShape = block.headingShape ? Object.assign({}, block.headingShape) : null;
  copy.children = block.children
    ? block.children.map((child) => modelForkBlock(child, copy))
    : null;
  return copy;
}

function modelForkDocument(doc) {
  return { ...doc, blocks: doc.blocks.map((block) => modelForkBlock(block, null)) };
}

/**
 * Give a block its own contents back, before anything writes to them.
 *
 * The write half of copy-on-write, and the reason sharing is safe here where
 * step 1 refused it: step 1 weighed sharing with *nothing protecting it*, where
 * an edit reaches backwards into a state nobody is looking at — and
 * `modelVerifyRender` skips exactly the blocks where that shows. A copy before
 * the write removes the hazard rather than accepting it.
 *
 * Idempotent, and cheap when it is a no-op, because it is called on paths that
 * run per keystroke. The deep copy is the one the whole-document clone used to
 * do, over one block instead of the document: prototypes preserved, and the
 * aliases inside the block kept, since `inline` *is* one of `tokens`.
 */
function modelUnshare(block) {
  if (!block || !block.shared) return block;
  const seen = new Map();
  block.tokens = block.tokens.map((token) => modelCloneTokenInto(token, seen));
  block.inline = block.inline ? modelCloneTokenInto(block.inline, seen) : null;
  block.hiddenBefore = block.hiddenBefore ? modelCloneTokenInto(block.hiddenBefore, seen) : null;
  block.inlines = block.inlines ? modelCloneInlinesInto(block.inlines, seen) : null;
  block.shared = false;
  return block;
}

/**
 * Put a state back: install a document and draw it.
 *
 * The other half of `modelForkDocument`, and it is here rather than in
 * `undo.js` because `modelDocument` is this file's variable and reaching into
 * it from outside would make "which document is open" a question with two
 * answers. What `undo.js` owns is the stack; what it asks for is this.
 *
 * `modelEnsureBlock` is deliberately **not** called. Every state was taken from
 * a document that had already been through it — `modelLoad` ensures before it
 * renders and `undoReset` runs after that — so calling it again could only
 * append a block the state never had, which is a document the user never saw
 * and cannot undo back out of.
 *
 * The caller passes a clone rather than the state it is holding, for the
 * reason the whole slice exists: the next keystroke mutates what this installs,
 * and a history entry that can be edited in place is not a history entry.
 */
function modelRestoreDocument(root, doc, md, selection = null) {
  modelDocument = doc;
  modelRender(root, doc, md, selection);
  return doc;
}

/**
 * The swap's half of the pair, the other being modelRestoreDocument: take the
 * document on screen off the pointer so a tab can carry it (stage 4's slice 3).
 *
 * The pointer is cleared rather than left alone. Between a park and the adopt
 * that follows it, nothing may reach a document the outgoing tab now owns, and
 * a stale pointer would let it.
 */
function modelParkDocument() {
  const doc = modelDocument;
  modelDocument = null;
  return doc;
}

/**
 * A selection with block *ids* where the block references were.
 *
 * A state holds one of these rather than what `modelReadSelection` hands back,
 * because that carries references into the live document — the very document
 * the state exists to be independent of. Keep them and the caret is pinned to
 * blocks the restore is about to throw away, so the render would put it
 * nowhere; and the state would hold the live tree alive besides.
 *
 * Ids survive the clone, so the way back is a lookup rather than a search for
 * something that looks the same.
 */
function modelRecordSelection(selection) {
  if (!selection || !selection.block) return null;
  const at = { block: selection.block.id, offset: selection.offset };
  if (selection.to && selection.to.block) {
    at.to = { block: selection.to.block.id, offset: selection.to.offset };
  }
  return at;
}

// One block by id. A walk rather than `modelFlatten`, because this wants one
// block and that builds an array of every block in the document to find it.
function modelBlockById(doc, id) {
  let found = null;
  (function walk(blocks) {
    for (const block of blocks) {
      if (found) return;
      if (block.id === id) { found = block; return; }
      if (block.children) walk(block.children);
    }
  })(doc.blocks);
  return found;
}

/**
 * And the way back, **against the document being installed** rather than
 * against the one the state was taken from. That is the whole point of the
 * detour through ids: `undoApplyState` clones the stored state and resolves
 * into the clone, so the caret lands in the tree that is about to be rendered.
 *
 * A block this document does not have gives null rather than a guess — better
 * no caret than one in a place the document never had. It cannot normally
 * happen, since a state's selection is read at the same moment its clone is
 * taken, and it is answered rather than thrown because "cannot normally" is not
 * "cannot". An offset past the end of a block needs no such care:
 * `modelDomLocate` has clamped to the end since stage 1, which is `undo.js`'s
 * own rule kept on purpose.
 */
function modelResolveSelection(doc, at) {
  if (!at) return null;
  const block = modelBlockById(doc, at.block);
  if (!block) return null;
  const out = { block, offset: at.offset };
  if (at.to) {
    const to = modelBlockById(doc, at.to.block);
    if (to) out.to = { block: to, offset: at.to.offset };
  }
  return out;
}
