// The write check's fuzz — tasks/write-read-back-check.md, stage 3.
//
// A seeded, deterministic run of random edits over the fixture documents,
// each raised as the event a person's edit raises and handled by the real
// `model-input.js` against the real model, with `makeDocument()` from
// tests/dom.mjs as the page. After every edit the document is written the way
// a save writes it and `modelVerifyWrite` reads it back. That is the property
// every escaping guard in the emitter exists to keep, asked of edits nobody
// thought to write a check for.
//
// **Which path.** Typing and deletion are a `beforeinput` whose target range
// is made from a model position through `modelDomPosition`; Enter is an
// `insertParagraph`; Backspace at a block's start is a deletion whose target
// range runs from the end of the block before, which is what an engine hands
// over; a format command is `modelInputFormat` over a selection, the route the
// menu and the format bar both take; a drag is `dragstart` over a selection
// and a `drop` whose position under the pointer is the one being dropped at.
// What this cannot reach is the engine itself — what a real keyboard, IME or
// mouse would have raised — which is what the Playwright specs and the check
// pages are for.
//
// **A failure** is reported as the seed, the fixture and the edits, cut down
// to the shortest run of them that still fails. Each edit names its place by
// fractions of what is there when it runs, so a shortened run replays
// meaningfully. A divergence already owned by a task file is on the known list
// below and is not a failure: the run goes on from the file as written, and an
// entry comes off when its fix lands. `page`, `apply`, `replay` and `fuzz` are
// exported so a reported case can be replayed by hand.

import markdownit from "markdown-it";
import { readFileSync } from "node:fs";
import { loadSource, makeDocument } from "./dom.mjs";

// The fixtures under a dozen kilobytes. Every edit writes and reads back the
// whole document, so a run's time grows with the file; `format-check.md`, at
// three times the next, takes the run from seconds to most of half a minute.
// `fuzz-hand-check.md` is `hand-check.md` as it stood on 2026-12-08, frozen:
// the protocol is edited whenever a hand check is added, and each edit moved
// where the run's edits land, so a change to its wording turned up faults
// that had nothing to do with it (tasks/typed-newline-throws.md's decisions).
// The copy is never brought up to date with the protocol.
const FIXTURES = [
  "tests/fixtures/torture.md",
  "tests/fixtures/fuzz-hand-check.md",
  "tests/fixtures/undo-check.md",
  "tests/fixtures/break-test.md",
  "tests/fixtures/crlf.md",
];
const SEEDS = [1, 2, 3, 4, 5, 6];
const EDITS = 60;

// Divergences owned by a task file and not fixed yet, each told by the shape
// of one differing leaf's report — `want` the tree, `got` what the written
// file reads back as. An entry comes off when its task's fix lands, and the
// shapes are kept as narrow as the cause allows, since a shape too wide hides
// the next fault that looks like it: an entry whose cause is one kind of edit
// matches only after that kind, and a fault seen from two sides is two
// entries naming one task, each with its own reproduction. `pin` (or `pins`) is
// the reproduction in the task file, which the suite checks the entry still matches. `shifts` marks a fault that changes how
// many leaves or containers the file reads back: every report after it pairs
// leaves the fault has moved, and says nothing of its own, so none after it is
// judged.
const href = (leaf) => (leaf.tag || "").split("|")[1] || "";
const sameAt = (report) => report.want.char === report.got.char;
const marksOf = (leaf) => (leaf.tag || "").split("|")[0].replace(/s/g, "");
const depth = (leaf) => (leaf.chain.match(/item#/g) || []).length;
const KNOWN = [
  {
    // The last cell of a table written with no pipes at its edges, emptied: its
    // line has one cell fewer, and the table reads as text (docs/older-faults.md).
    task: "tasks/selection-out-of-code-or-table.md",
    pin: ["G | O\n--- | ---\nS | T\n", [{ kind: "delete", leaf: 0.3, from: 0, span: 1 }]],
    match: (r) => r.at === null && r.want.kind === "cell:th" && r.got.kind === "paragraph" && / \| -{3}/.test(r.got.text),
    shifts: true,
  },
  {
    // The only item left of a list in a quote, emptied: the blank line after it
    // is written without its `>` and ends the quote (docs/older-faults.md).
    task: "tasks/selection-out-of-code-or-table.md",
    pin: ["> 1. aa\n>\n> para\n", [{ kind: "delete", leaf: 0, from: 0, span: 1 }]],
    match: (r, edit, written) => r.at === null && r.want.kind === r.got.kind && r.want.text === r.got.text &&
      /^quote#/.test(r.want.chain) && /^quote#/.test(r.got.chain) && />[ \t]*(?:\d+[.)]|[-*+])\n\n>/.test(written || ""),
    shifts: true,
  },
  {
    // A run of spaces the re-wrap breaks at is written as one.
    task: "tasks/wrap-at-a-run-of-spaces.md",
    match: (r) => r.at !== null && r.want.char === " " && r.want.text[r.at - 1] === " " &&
      r.want.text.slice(0, r.at) + r.want.text.slice(r.at + 1) === r.got.text,
  },
  {
    // A link destination the re-wrap breaks inside, so the link reads as text.
    task: "tasks/wrap-inside-link-destination.md",
    match: (r) => r.at !== null && href(r.want) !== "" && r.got.char === "[",
  },
  {
    // Punctuation at a mark's inner edge against a letter or digit outside it:
    // no delimiter can close there, so the mark reads as text — a literal run
    // of delimiters with punctuation on one side and a letter on the other, or
    // against a code span, whose backtick is the punctuation.
    task: "tasks/mark-edge-punctuation.md",
    pin: ["a *b.*\n\nc\n", [{ kind: "join", leaf: 0.6 }]],
    match: (r) => r.at !== null && (
      /^[bis]+\|/.test(r.want.tag || "") && "*_~".includes(r.got.char || "x") &&
        (/[^\s*_~\p{L}\p{N}][*_~]+[\p{L}\p{N}]|[\p{L}\p{N}][*_~]+[^\s*_~\p{L}\p{N}]/u.test(r.got.text) ||
          (r.want.tag || "").endsWith("|code-span"))),
  },
  {
    // The same fault seen from the other side, which only a drop has made:
    // text dropped between the halves of a code span inside a mark is written
    // with the mark closed and reopened against the backticks, where neither
    // run can act, so the dropped text reads back marked.
    task: "tasks/mark-edge-punctuation.md",
    pin: ["x yy\n\n**a `bc` d**\n", [{ kind: "drag", leaf: 0, from: 0.6, span: 0.3, toLeaf: 0.9, toAt: 0.5 }]],
    match: (r, edit, written) => edit.kind === "drag" && r.at !== null && sameAt(r) &&
      marksOf(r.want) !== marksOf(r.got) && [...marksOf(r.want)].every((m) => marksOf(r.got).includes(m)) &&
      /`[*_~]+[^\s*_~`]|[^\s*_~`][*_~]+`/.test(written || ""),
  },
  {
    // The same fault reached by a join, with a mark later in the paragraph
    // for the stranded delimiter to pair with: the closer after punctuation
    // against a digit cannot close, and the text after it reads back marked.
    // Seen first by this change's task file, tasks/typed-newline-throws.md.
    task: "tasks/mark-edge-punctuation.md",
    pin: ["*b.*\n\n5 x*y*\n", [{ kind: "join", leaf: 0.9 }]],
    match: (r, edit, written) => edit.kind === "join" && r.at !== null && sameAt(r) &&
      marksOf(r.got).length > marksOf(r.want).length &&
      /[^\s*_~\p{L}\p{N}][*_~]+[\p{L}\p{N}]/u.test(written || ""),
  },
  {
    // An autolink whose text is no address, by a character taken out or put in,
    // a part dropped or pasted into, or a mark over part of it: it stays one on
    // screen, and the file reads the angle brackets as text.
    task: "tasks/autolink-edited-keeps-address.md",
    pins: [
      ["x <http://x.com/ab> y\n", [{ kind: "delete", leaf: 0, from: 0.34, span: 0.05 }]],
      ["x <ann@b.org> y\n", [{ kind: "type", leaf: 0, from: 0.5, text: " " }]],
    ],
    match: (r) => r.at !== null && href(r.want) !== "" && r.got.char === "<",
  },
  {
    // An escape typed into an autolink is written as typed, goes where it says,
    // and reads back showing the character it stands for.
    task: "tasks/autolink-edited-keeps-address.md",
    pin: ["x <http://x.com/ab> y\n", [{ kind: "type", leaf: 0, from: 0.8, text: "%20" }]],
    match: (r) => r.at !== null && r.want.char === "%" && href(r.want) !== "" && href(r.want) === href(r.got),
  },
  {
    // Two code spans left touching are written as one run of backticks.
    task: "tasks/touching-code-spans.md",
    pin: ["a `xx` b `yy` c\n", [{ kind: "delete", leaf: 0, from: 0.26, span: 0.45 }]],
    match: (r) => r.at !== null && (r.want.tag || "").endsWith("|code-span") && r.got.char === "`",
  },
  {
    // A delimiter that was text in each of two blocks, joined into one, pairs.
    task: "tasks/joined-literal-delimiters.md",
    pin: ["a *b\n\nc* d\n", [{ kind: "join", leaf: 0.6 }]],
    match: (r, edit) => edit.kind === "join" && r.at !== null &&
      "*_~".includes(r.want.char || "x") && /^[bis]+\|/.test(r.got.tag || ""),
  },
  {
    // The same pairing seen from the mark's side: a mark's closing delimiter
    // that a join leaves unable to close — punctuation inside it, a letter or
    // digit after — pairs with a delimiter that was text in the joined block,
    // and the mark's opening run reads as text.
    task: "tasks/joined-literal-delimiters.md",
    pin: ["*a b.*\n\n6 x*c\n", [{ kind: "join", leaf: 0.9 }]],
    match: (r, edit) => edit.kind === "join" && r.at !== null &&
      /^[bis]+\|/.test(r.want.tag || "") && "*_~".includes(r.got.char || "x") && /[*_~]/.test(r.want.text) &&
      r.want.text.replace(/[*_~]/g, "") === r.got.text.replace(/[*_~]/g, ""),
  },
  {
    // The same raw spelling made unsafe by typing rather than a join: text
    // typed between two marks leaves them touching, and the run of
    // delimiters that writes pairs with a delimiter that was text further
    // back in the same paragraph. Seen first by tasks/typed-newline-throws.md.
    task: "tasks/joined-literal-delimiters.md",
    pin: ["*b.*c **d e** *f g*\n", [{ kind: "type", leaf: 0, from: 7.001 / 14, span: 2.999 / 13, text: "x" }]],
    match: (r, edit) => edit.kind === "type" && r.at !== null &&
      "*_~".includes(r.want.char || "x") && /^[bis]+\|/.test(r.got.tag || ""),
  },
  {
    // A backslash typed at the end of a cell in a table written without
    // padding escapes the pipe after it, and the table reads as a paragraph.
    task: "tasks/backslash-ending-a-cell.md",
    shifts: true,
    pin: ["|Unit|Mass|\n|:--|--:|\n|A|4|\n", [{ kind: "type", leaf: 0, from: 0.99, text: "b\\" }]],
    match: (r, edit) => edit.kind === "type" && r.want.kind.startsWith("cell") && r.got.kind === "paragraph" && r.want.text.endsWith("\\"),
  },
  {
    // A paragraph whose tightness alone differs.
    task: "tasks/list-tightness-after-edit.md",
    match: (r) => r.at === null && r.want.chain === r.got.chain && r.want.text === r.got.text &&
      r.want.kind.replace(/:bare$/, "") === "paragraph" && r.got.kind.replace(/:bare$/, "") === "paragraph",
  },
];

const repoFile = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

// mulberry32: small, seeded, and the same on every machine.
function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// What is typed: markdown's punctuation, which is where the reading changes,
// and ordinary text, which is what it changes beside.
const PUNCTUATION = "*_`[]()#>-+!|$\\~<&:.=1 ";
const ORDINARY = "abcxyz ";

function makeEdit(next) {
  const pick = (list) => list[Math.floor(next() * list.length)];
  const text = () => {
    let out = "";
    const length = 1 + Math.floor(next() * 3);
    for (let i = 0; i < length; i++) out += pick(next() < 0.6 ? PUNCTUATION : ORDINARY);
    return out;
  };
  const roll = next();
  const place = { leaf: next(), from: next(), span: next() < 0.5 ? 0 : next() * 0.4 };
  if (roll < 0.40) return { kind: "type", ...place, text: text() };
  if (roll < 0.55) return { kind: "delete", ...place, span: Math.max(place.span, 0.01) };
  if (roll < 0.68) return { kind: "enter", ...place, span: 0 };
  if (roll < 0.78) return { kind: "join", leaf: place.leaf };
  if (roll < 0.90) return { kind: "format", ...place, span: Math.max(place.span, 0.05), mark: pick(["strong", "em", "strike"]) };
  return { kind: "drag", ...place, span: Math.max(place.span, 0.05), toLeaf: next(), toAt: next() };
}

class Event {
  constructor(type, init = {}) {
    this.type = type;
    this.defaultPrevented = false;
    Object.assign(this, init);
  }
  preventDefault() { this.defaultPrevented = true; }
}
class InputEvent extends Event {}
class CustomEvent extends Event {}

// A fresh page, parser and app scope, with the fixture loaded through the
// door the app uses for a document.
export function page(markdown) {
  const document = makeDocument();
  const editor = document.createElement("div");
  document.body.appendChild(editor);
  const scope = loadSource(
    ["markdown-parser.js", "markdown-style.js", "model.js", "model-input.js"],
    {
      window: document.defaultView, document, editor, NodeFilter: { SHOW_TEXT: 4, SHOW_ELEMENT: 1 },
      Event, InputEvent, CustomEvent, performance: { now: () => 0 },
      notify: () => {}, ask: async () => false, askForInput: async () => null,
      md: null, markdownStyle: null,
    },
    "; return { configureMarkdownParser, modelLoad, modelDomPosition, modelCurrentDocument," +
      " modelDocumentMarkdown, modelVerifyWrite, sniffMarkdownStyle, modelFlatten, modelInlineText," +
      " modelInputFormat, modelSetLink, modelSetImage, setParser: (parser, style) => { md = parser; markdownStyle = style; } };",
  );
  const md = scope.configureMarkdownParser(markdownit());
  const style = scope.sniffMarkdownStyle(markdown);
  scope.setParser(md, style);
  scope.modelLoad(editor, markdown, md);
  return { document, editor, scope, md, width: style.wrapWidth || 0 };
}

// Carry out one edit on the page. Returns false when there was nowhere to
// carry it out, which is not a failure.
export function apply(p, edit) {
  const { document, editor, scope } = p;
  const doc = scope.modelCurrentDocument();
  const leaves = scope.modelFlatten(doc).filter((block) => block.inlines && scope.modelDomPosition(editor, block, 0));
  if (!leaves.length) return false;
  const leafAt = (fraction) => leaves[Math.min(leaves.length - 1, Math.floor(fraction * leaves.length))];
  const lengthOf = (block) => scope.modelInlineText(block.inlines).length;
  const range = (block, from, to, toBlock = block) => {
    const start = scope.modelDomPosition(editor, block, from);
    const end = scope.modelDomPosition(editor, toBlock, to);
    if (!start || !end) return null;
    const r = document.createRange();
    r.setStart(start.node, start.offset);
    r.setEnd(end.node, end.offset);
    return r;
  };
  // Moving the selection raises `selectionchange`, as an engine does: the
  // input layer settles typed maths, carried marks and atoms on it.
  const select = (r) => {
    document.selection.removeAllRanges();
    document.selection.addRange(r);
    document.dispatchEvent(new Event("selectionchange", {}));
  };
  // A keystroke is its `keydown`, then, unless that took the key, its
  // `beforeinput`. A typed string is one of each, as autocorrect's is.
  const press = (key) => {
    const down = new Event("keydown", { key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, isComposing: false });
    editor.dispatchEvent(down);
    return !down.defaultPrevented;
  };
  const input = (inputType, r, data, key) => {
    select(r.cloneRange());
    if (!press(key)) return;
    editor.dispatchEvent(new InputEvent("beforeinput", { inputType, data, getTargetRanges: () => [r] }));
  };

  const block = leafAt(edit.leaf ?? 0);
  const length = lengthOf(block);
  const from = Math.min(length, Math.floor((edit.from ?? 0) * (length + 1)));
  const to = Math.min(length, from + Math.ceil((edit.span ?? 0) * length));

  if (edit.kind === "type") {
    const r = range(block, from, to);
    if (!r) return false;
    input("insertText", r, edit.text, edit.text[0]);
    return true;
  }
  if (edit.kind === "apart") {
    // From or into a code block as well as text and cells, typed over or deleted.
    const text = (b) => b.inlines ? scope.modelInlineText(b.inlines)
      : b.tokens.find((token) => token.type === "fence" || token.type === "code_block").content.replace(/\n$/, "");
    const all = scope.modelFlatten(doc).filter((b) => (b.inlines || b.kind === "fence" || b.kind === "code") &&
      scope.modelDomPosition(editor, b, 0));
    // One end in code or a cell: that one is picked, and the other is near it.
    const ends = all.filter((b) => !b.inlines || b.kind === "cell");
    if (!ends.length) return false;
    const picked = all.indexOf(ends[Math.min(ends.length - 1, Math.floor(edit.leaf * ends.length))]);
    const other = picked + [-2, -1, 1, 2, 5][Math.floor(edit.on * 5)];
    if (!all[other]) return false;
    const [a, b] = [all[Math.min(picked, other)], all[Math.max(picked, other)]];
    const r = range(a, Math.floor(edit.from * (text(a).length + 1)), Math.floor(edit.toAt * (text(b).length + 1)), b);
    if (!r) return false;
    if (edit.text) input("insertText", r, edit.text, edit.text[0]);
    else input("deleteContentBackward", r, null, "Backspace");
    return true;
  }
  if (edit.kind === "across") {
    // Typed over a selection from this block into one of the two after it.
    const index = leaves.indexOf(block);
    const end = leaves[Math.min(leaves.length - 1, index + 1 + Math.floor(edit.on * 2))];
    if (end === block) return false;
    const r = range(block, from, Math.floor(edit.toAt * (lengthOf(end) + 1)), end);
    if (!r) return false;
    input("insertText", r, edit.text, edit.text[0]);
    return true;
  }
  if (edit.kind === "delete") {
    // A collapsed Backspace targets the character before the caret.
    const start = to > from ? from : Math.max(0, from - 1);
    if (start === to && to === from) return false;
    const r = range(block, start, Math.max(to, from));
    if (!r) return false;
    input("deleteContentBackward", r, null, "Backspace");
    return true;
  }
  if (edit.kind === "enter") {
    const r = range(block, from, from);
    if (!r) return false;
    input("insertParagraph", r, null, "Enter");
    return true;
  }
  if (edit.kind === "join") {
    // Backspace at a block's start: the engine's target range runs from the
    // end of the block before to the start of this one.
    const index = leaves.indexOf(block);
    if (index < 1) return false;
    const before = leaves[index - 1];
    const r = range(before, lengthOf(before), 0, block);
    if (!r) return false;
    select(range(block, 0, 0));
    if (!press("Backspace")) return true;
    editor.dispatchEvent(new InputEvent("beforeinput", { inputType: "deleteContentBackward", data: null, getTargetRanges: () => [r] }));
    return true;
  }
  if (edit.kind === "format") {
    if (to <= from) return false;
    const r = range(block, from, to);
    if (!r) return false;
    select(r);
    scope.modelInputFormat(edit.mark);
    return true;
  }
  if (edit.kind === "drag") {
    if (to <= from) return false;
    const r = range(block, from, to);
    const target = leafAt(edit.toLeaf);
    const at = scope.modelDomPosition(editor, target, Math.floor(edit.toAt * (lengthOf(target) + 1)));
    if (!r || !at) return false;
    select(r);
    editor.dispatchEvent(new Event("dragstart", {}));
    document.pointAt = { offsetNode: at.node, offset: at.offset };
    editor.dispatchEvent(new Event("drop", { clientX: 0, clientY: 0, dataTransfer: { getData: () => "", dropEffect: "" } }));
    editor.dispatchEvent(new Event("dragend", {}));
    document.pointAt = null;
    return true;
  }
  throw new Error(`unknown edit ${edit.kind}`);
}

// What is wrong after an edit, or null: a throw, or a divergence not on the
// known list. A divergence wholly on the known list is `{ known, written }`,
// with the entries that own it. An entry is asked with the edit that was just
// made and the file as written, since after a known divergence the run reopens the file as written,
// so whatever diverges now, this edit made it.
function judge(p, edit) {
  const doc = p.scope.modelCurrentDocument();
  let found;
  try {
    found = p.scope.modelVerifyWrite(doc, p.md, p.scope.modelDocumentMarkdown(doc, p.md, p.width));
  } catch (error) {
    return { threw: `write: ${error.message}` };
  }
  if (!found) return null;
  const { written, rest, ...first } = found;
  const known = [];
  for (const report of [first, ...(rest || [])]) {
    const entry = report.want && report.got && KNOWN.find((k) => k.match(report, edit, written));
    if (!entry) return { divergence: report, written };
    known.push(KNOWN.indexOf(entry));
    if (entry.shifts) break;
  }
  return { known, written };
}

// Replay `edits` on a fresh page: the first failure and the edit it
// followed, or null. After a known divergence the run goes on from the file as
// written, opened again — what a person who saved there and reopened would
// have in front of them — since an edit made to a tree the file no longer
// matches would turn up the known fault again under another shape. `known`
// counts the divergences each entry of the known list matched, by its index.
export function replay(markdown, edits, known = {}) {
  let p = page(markdown);
  for (let i = 0; i < edits.length; i++) {
    try {
      apply(p, edits[i]);
    } catch (error) {
      return { after: i, failure: { threw: `edit: ${error.message}` }, page: p };
    }
    const verdict = judge(p, edits[i]);
    if (verdict?.known) {
      for (const index of new Set(verdict.known)) known[index] = (known[index] || 0) + 1;
      p = page(verdict.written);
      continue;
    }
    if (verdict) return { after: i, failure: verdict, page: p };
  }
  return null;
}

// The shortest run of edits that still fails, one edit taken out at a time
// until none can be.
function shrink(markdown, edits) {
  let current = edits;
  for (let changed = true; changed;) {
    changed = false;
    for (let i = 0; i < current.length; i++) {
      const fewer = [...current.slice(0, i), ...current.slice(i + 1)];
      const result = replay(markdown, fewer);
      if (result) {
        current = fewer.slice(0, result.after + 1);
        changed = true;
        break;
      }
    }
  }
  return current;
}

export function fuzz() {
  let edits = 0;
  const failures = [];
  const known = {};
  for (const path of FIXTURES) {
    const markdown = repoFile(path);
    for (const seed of SEEDS) {
      const next = random(seed);
      const planned = Array.from({ length: EDITS }, () => makeEdit(next));
      const result = replay(markdown, planned, known);
      edits += result ? result.after + 1 : planned.length;
      if (!result) continue;
      const shortest = shrink(markdown, planned.slice(0, result.after + 1));
      const final = replay(markdown, shortest);
      failures.push({ seed, path, edits: shortest, failure: final ? final.failure : result.failure });
    }
  }
  return { edits, failures, known };
}

// Text typed over a selection from one block into another, each on a fresh copy
// (tasks/typing-over-blocks.md). A run of its own, since a kind added to
// `makeEdit` would move every edit after it. A space alone is not typed: over a
// whole sub-item it leaves the item empty, whose `-` reads as a heading's
// underline, as deleting the item's text does (docs/older-faults.md).
export function fuzzAcross() {
  const failures = [];
  let edits = 0;
  for (const path of FIXTURES) {
    const markdown = repoFile(path);
    const next = random(SEEDS[0]);
    for (let i = 0; i < EDITS; i++) {
      const edit = {
        kind: "across", leaf: next(), from: next() < 0.3 ? 0 : next(), on: next(),
        toAt: next() < 0.3 ? 0 : next(), text: ["x", "ab", "a b", "1. ", "- ", "# ", "`", "é"][Math.floor(next() * 8)],
      };
      edits++;
      const result = replay(markdown, [edit]);
      if (result) failures.push({ path, edit, failure: result.failure });
    }
  }
  return { edits, failures };
}

// The same with an end in a code block or a table, typed over and deleted
// (tasks/selection-out-of-code-or-table.md).
export function fuzzApart() {
  const failures = [];
  let edits = 0;
  for (const path of FIXTURES) {
    const markdown = repoFile(path);
    const next = random(SEEDS[0]);
    for (let i = 0; i < EDITS; i++) {
      const edge = () => { const n = next(); return n < 0.3 ? 0 : n > 0.8 ? 0.999 : next(); };
      const edit = { kind: "apart", leaf: next(), from: edge(), on: next(), toAt: edge(), text: ["x", "a b", "", ""][Math.floor(next() * 4)] };
      edits++;
      const result = replay(markdown, [edit]);
      if (result) failures.push({ path, edit, failure: result.failure });
    }
  }
  return { edits, failures };
}

export default function run(check) {
  const apart = fuzzApart();
  check(`a selection with an end in code or a table, typed over or deleted, reads back as the tree (${apart.edits} edits)` +
    apart.failures.map((f) => `\n    ${f.path} ${JSON.stringify(f.edit)}: ${JSON.stringify(f.failure).slice(0, 700)}`).join(""),
  apart.failures.length === 0);
  const across = fuzzAcross();
  check(`text typed over a selection across blocks reads back as the tree (${across.edits} edits)` +
    across.failures.map((f) => `\n    ${f.path} ${JSON.stringify(f.edit)}: ${JSON.stringify(f.failure).slice(0, 700)}`).join(""),
  across.failures.length === 0);
  const { edits, failures, known } = fuzz();
  const shown = failures.map((f) =>
    `\n    seed ${f.seed}, ${f.path}, ${f.edits.length} edit(s) ${JSON.stringify(f.edits)}:\n      ` +
    JSON.stringify(f.failure).slice(0, 700)).join("");
  const reached = Object.values(known).reduce((sum, n) => sum + n, 0);
  check(`random edits through the input layer read back as the tree after every one ` +
    `(${edits} edits over ${FIXTURES.length} fixtures and ${SEEDS.length} seeds, ` +
    `${reached} known divergences reopened from the file as written)` +
    (failures.length ? ` — ${failures.length} failed:${shown}` : ""), failures.length === 0);
  // The fuzz raises what an engine raises around an edit, not only the edit:
  // a `$x$` typed is text until the caret leaves it, and an equation after.
  const typed = page("hello world\n\nnext\n");
  apply(typed, { kind: "type", leaf: 0, from: 5 / 12 + 0.001, text: " $x$" });
  const before = typed.scope.modelDocumentMarkdown(typed.scope.modelCurrentDocument(), typed.md, 0);
  apply(typed, { kind: "type", leaf: 0.9, from: 0.99, text: "z" });
  const after = typed.scope.modelDocumentMarkdown(typed.scope.modelCurrentDocument(), typed.md, 0);
  check("a `$x$` typed becomes an equation when the next edit moves the caret, through `selectionchange`",
    before === "hello \\$x$ world\n\nnext\n" && after === "hello $x$ world\n\nnextz\n");
  // An edited autolink's address follows its text, and it stays a link whatever
  // is typed (tasks/autolink-edited-keeps-address.md), one key at a time: what
  // is drawn and written after the last, and after which keys the file does not
  // read back as the tree, counted from 0. `at` is the caret's place in the
  // first block, `<` a Backspace and `\n` Enter.
  for (const [label, src, at, keys, drawn, want, warned = []] of [
    ["typed into", "x <http://x.com/ab> y\n", 12, "a", ["http://x.caom/ab"], "x <http://x.caom/ab> y\n"],
    ["with a space typed in it", "x <http://x.com/ab> y\n", 16, " ", ["http://x.com/a%20b"], "x <http://x.com/a%20b> y\n"],
    ["holding a space, a letter beside it replaced", "x <http://x.com/a%20b> y\n", 18, "<c", ["http://x.com/a%20c"], "x <http://x.com/a%20c> y\n"],
    ["with an escape typed, which `<…>` shows decoded", "x <http://x.com/ab> y\n", 16, "%20", ["http://x.com/a%20b"], "x <http://x.com/a%20b> y\n", [1, 2]],
    ["with an escape typed and taken out", "x <http://x.com/ab> y\n", 16, "%20<<<", ["http://x.com/ab"], "x <http://x.com/ab> y\n", [1, 2, 3]],
    ["to an email, its ending typed over", "x <ann@b.org> y\n", 11, "<<<com", ["mailto:ann@b.com"], "x <ann@b.com> y\n", [2]],
    ["to an email, its `@` taken out and typed again", "x <ann@b.org> y\n", 6, "<@", ["mailto:ann@b.org"], "x <ann@b.org> y\n", [0]],
    ["with its scheme typed over", "x <http://x.com/ab> y\n", 6, "<<<ttp", ["http://x.com/ab"], "x <http://x.com/ab> y\n", [2]],
    ["cut by Enter, whose second half is no address", "x <https://a.com/menu> y\n", 17, "\n",
      ["https://a.com/m"], "x <https://a.com/m>\n\nenu y\n"],
    ["cut by Enter before a line break it holds", "x <mailto:a@b.org?body=one%0Atwo> y\n", 11, "\n",
      ["mailto:a@"], "x <mailto:a@>\n\nb.org?body=one two y\n"],
    ["never, a link whose text is an address", "x [http://a.com](http://b.com) y\n", 14, "q", ["http://b.com"], "x [http://a.comq](http://b.com) y\n"],
  ]) {
    const p = page(src);
    let caret = at;
    const apart = [];
    for (const [i, key] of [...keys].entries()) {
      const now = p.scope.modelInlineText(p.scope.modelFlatten(p.scope.modelCurrentDocument()).find((b) => b.inlines).inlines).length;
      const edit = key === "<" ? { kind: "delete", leaf: 0 } : key === "\n" ? { kind: "enter", leaf: 0 } : { kind: "type", leaf: 0, text: key };
      edit.from = (caret + 0.5) / (now + 1);
      apply(p, edit);
      caret += key === "<" ? -1 : 1;
      if (judge(p, edit)) apart.push(i);
    }
    const out = p.scope.modelDocumentMarkdown(p.scope.modelCurrentDocument(), p.md, 0);
    const links = [...p.editor.querySelectorAll("a")].map((a) => a.getAttribute("href"));
    check(`an autolink ${label}, is written as it is drawn: ${JSON.stringify(links)} ${JSON.stringify(out)}`,
      JSON.stringify(apart) === JSON.stringify(warned) && JSON.stringify(links) === JSON.stringify(drawn) && out === want);
  }
  // A word pasted into one splits it to go between, and is not Enter: neither
  // half is quietly made text, so the save warning comes.
  for (const [src, from, to, text] of [
    ["x <http://x.com/my-file> y\n", 19, 19, "new"],
    ["x <http://x.com/my-file> y\n", 19, 21, "new"],
    ["x <ann@b.org> y\n", 5, 5, "q"],
  ]) {
    const p = page(src);
    const block = p.scope.modelFlatten(p.scope.modelCurrentDocument()).find((b) => b.inlines);
    const [a, b] = [from, to].map((at) => p.scope.modelDomPosition(p.editor, block, at));
    const r = p.document.createRange();
    r.setStart(a.node, a.offset);
    r.setEnd(b.node, b.offset);
    p.document.selection.removeAllRanges();
    p.document.selection.addRange(r);
    p.document.dispatchEvent(new Event("selectionchange", {}));
    p.editor.dispatchEvent(new Event("paste", { clipboardData: { getData: (type) => type === "text/plain" ? text : "" } }));
    const links = [...p.editor.querySelectorAll("a")].map((a) => a.textContent);
    const found = p.scope.modelVerifyWrite(p.scope.modelCurrentDocument(), p.md, p.scope.modelDocumentMarkdown(p.scope.modelCurrentDocument(), p.md, 0));
    check(`${JSON.stringify(text)} pasted into ${src.trim()} leaves both halves links and warns: ${JSON.stringify(links)}`,
      links.length === 2 && !!found);
  }
  // What Enter leaves on a half is for that render alone, also where a mark in
  // the half has it passed over: typing later never makes it text.
  {
    const p = page("x <ann@bcd.org> y\n");
    const length = () => p.scope.modelInlineText(p.scope.modelFlatten(p.scope.modelCurrentDocument()).find((b) => b.inlines).inlines).length;
    const does = (kind, at, more = {}) => apply(p, { kind, leaf: 0, from: (at + 0.5) / (length() + 1), ...more });
    const bold = () => does("format", 2, { span: 0.1 / length(), mark: "strong" });
    bold();
    does("enter", 9);
    does("delete", 6);
    bold();
    does("type", 5, { text: "x" });
    does("type", 6, { text: "@" });
    const out = p.scope.modelDocumentMarkdown(p.scope.modelCurrentDocument(), p.md, 0);
    check(`a half cut by Enter with bold in it is a link after the bold is gone: ${JSON.stringify(out)}`,
      out === "x <annx@bcd>\n\n.org y\n" && p.editor.querySelectorAll("a").length === 1);
  }
  // Shift+Enter over a selection whose deletion lands the caret in an ATX
  // heading deletes it and makes no break (tasks/paragraph-joined-into-heading.md).
  {
    const shifted = page("# h\n\npara\n\nnext\n");
    const { document, editor, scope } = shifted;
    const leaves = scope.modelFlatten(scope.modelCurrentDocument()).filter((b) => b.inlines);
    const a = scope.modelDomPosition(editor, leaves[1], 0);
    const b = scope.modelDomPosition(editor, leaves[2], 4);
    const r = document.createRange();
    r.setStart(a.node, a.offset);
    r.setEnd(b.node, b.offset);
    document.selection.removeAllRanges();
    document.selection.addRange(r);
    const down = new Event("keydown", { key: "Enter", shiftKey: true, ctrlKey: false, metaKey: false, altKey: false, isComposing: false });
    editor.dispatchEvent(down);
    const out = scope.modelDocumentMarkdown(scope.modelCurrentDocument(), shifted.md, 0);
    check(`Shift+Enter over two paragraphs after a heading deletes them and makes no break: ${JSON.stringify(out)}`,
      down.defaultPrevented && out === "# h\n");
  }
  // A selection deleted across list items, through the input layer: every
  // item whose paragraph goes and that holds more has what it holds carried
  // under the item the text joined (tasks/join-leaves-empty-item.md), so no
  // bullet is left holding only a nested list; one that would cross a quote
  // is refused, and nothing is cut.
  for (const [label, src, fromText, fromAt, toText, toAt, want] of [
    ["into the next item's text", "- ax\n- by\n  - c\n", "ax", 1, "by", 1, "- ay\n  - c\n"],
    ["into the next item's nested list", "- a\n- b\n  - c\n  - d\n", "a", 1, "c", 1, "- a\n  - d\n"],
    ["into a nested list whose item holds one of its own", "- a\n- b\n  - c\n    - e\n  - d\n", "a", 1, "c", 1, "- a\n  - e\n  - d\n"],
    ["into a numbered nested list", "- a\n- b\n  1. c\n  2. d\n", "a", 1, "c", 0, "- ac\n  1. d\n"],
    ["over an item to a later one", "- a\n- b\n  - c\n- d\n  - e\n", "a", 1, "d", 0, "- ad\n  - e\n"],
    ["from behind a quote, refused", "- > a\n- b\n  - c\n- d\n", "a", 1, "b", 0, "- > a\n- b\n  - c\n- d\n"],
    // The item the deletion ends in opens its list only once the one before
    // it has gone, which the fork finds before anything is cut; the blank
    // line before the list is the file's own.
    ["from a quote over a whole item, to a later one", "> q\n\n- b\n  - c\n- d\n  - e\n", "q", 1, "d", 0, "> qd\n\n- e\n"],
    // An item the deletion takes whole, its nested list too, has nothing to
    // carry, so where that list could not have gone refuses nothing.
    ["from behind a quote over a whole item and its list", "- > a\n- b\n  - c\n- d\n", "a", 1, "d", 0, "- > ad\n"],
    ["over a whole item whose quote opens a list", "- a\n- > - d\n  >   - e\n- f\n", "a", 1, "f", 0, "- af\n"],
    ["from a quote over a whole item its list opens", "> q\n\n- - b\n    - c\n- f\n", "q", 1, "f", 0, "> qf\n"],
  ]) {
    const p = page(src);
    const { document, editor, scope } = p;
    const leaves = scope.modelFlatten(scope.modelCurrentDocument()).filter((b) => b.inlines);
    const find = (text) => leaves.find((b) => scope.modelInlineText(b.inlines) === text);
    const a = scope.modelDomPosition(editor, find(fromText), fromAt);
    const b = scope.modelDomPosition(editor, find(toText), toAt);
    const r = document.createRange();
    r.setStart(a.node, a.offset);
    r.setEnd(b.node, b.offset);
    document.selection.removeAllRanges();
    document.selection.addRange(r.cloneRange());
    document.dispatchEvent(new Event("selectionchange", {}));
    editor.dispatchEvent(new InputEvent("beforeinput", { inputType: "deleteContentBackward", data: null, getTargetRanges: () => [r] }));
    const doc = scope.modelCurrentDocument();
    const out = scope.modelDocumentMarkdown(doc, p.md, 0);
    const found = scope.modelVerifyWrite(doc, p.md, out);
    check(`a selection deleted across list items, ${label}, written ${JSON.stringify(out)}, reads back as drawn (${JSON.stringify(found)})`,
      out === want && found === null);
  }
  // Text typed over a selection across blocks takes the selection's place
  // (tasks/typing-over-blocks.md). The screen is asked as well as the file, since
  // a block that has gone has to leave both.
  const ITEMS = { "last li": -1, "second li": 1 };
  for (const [label, src, [fromText, fromAt], [toText, toAt], text, want, drawn] of [
    ["two paragraphs", "one two\n\nthree four\n", ["one two", 3], ["three four", 5], "X", "oneX four\n", ["oneX four"]],
    ["three paragraphs", "ab\n\nmid\n\ncd\n", ["ab", 1], ["cd", 1], "X", "aXd\n", ["aXd"]],
    ["two list items", "- ab\n- cd\n", ["ab", 1], ["cd", 1], "X", "- aXd\n", ["aXd"]],
    ["a heading and a paragraph", "# ab\n\ncd\n", ["ab", 1], ["cd", 1], "X", "# aXd\n", ["aXd"]],
    ["a paragraph and a code block after it, whole", "ab\n\n```\nq\n```\n\ncd\n", ["ab", 1], ["cd", 1], "X", "aXd\n", ["aXd"]],
    ["all bold", "a **bc**\n\n**de** f\n", ["a bc", 2], ["de f", 2], "X", "a **X** f\n", ["a X f"]],
    ["bold in one block alone", "a **bc**\n\nde f\n", ["a bc", 2], ["de f", 2], "X", "a X f\n", ["a X f"]],
    ["a line ending in the text", "ab\n\ncd\n", ["ab", 1], ["cd", 1], "x\n\ny", "ax\n\nyd\n", ["ax", "yd"]],
    ["a whole paragraph, up to the next", "ab\n\ncd\n", ["ab", 0], ["cd", 0], "X", "X\n\ncd\n", ["X", "cd"]],
    ["two whole paragraphs, up to the next", "ab\n\nmid\n\ncd\n", ["ab", 0], ["cd", 0], "X", "X\n\ncd\n", ["X", "cd"]],
    ["a whole item, up to the next", "- ab\n- cd\n", ["ab", 0], ["cd", 0], "X", "- X\n- cd\n", ["X", "cd"]],
    ["a paragraph's end, up to the next, which joins", "ab\n\ncd\n", ["ab", 1], ["cd", 0], "X", "aXcd\n", ["aXcd"]],
    ["a paragraph's end, up to a table", "ab\n\n| p | q |\n| - | - |\n", ["ab", 1], ["p", 0], "X", "aX\n\n| p | q |\n| - | - |\n", ["aX", "p", "q"]],
    ["a paragraph and a rule, up to the next", "ab\n\n***\n\ncd\n", ["ab", 0], ["cd", 0], "X", "X\n\ncd\n", ["X", "cd"]],
    ["a paragraph and a code block, up to the next", "ab\n\n```\nq\n```\n\ncd\n", ["ab", 0], ["cd", 0], "X", "X\n\ncd\n", ["X", "cd"]],
    ["a paragraph and a table, up to the next", "ab\n\n| p | q |\n| - | - |\n\ncd\n", ["ab", 0], ["cd", 0], "X", "X\n\ncd\n", ["X", "cd"]],
    ["a paragraph and a rule, up to a list", "ab\n\n***\n\n- cd\n", ["ab", 0], ["cd", 0], "X", "X\n\n- cd\n", ["X", "cd"]],
    ["an item and an empty one, up to the next", "- ab\n-\n- cd\n", ["ab", 0], ["cd", 0], "X", "- X\n- cd\n", ["X", "cd"]],
    ["part of a paragraph, across code, up to the next, which joins", "ab\n\n```\nq\n```\n\ncd\n", ["ab", 1], ["cd", 0], "X", "aXcd\n", ["aXcd"]],
    ["part of a paragraph, across a table, into the next", "ab\n\n| p | q |\n| - | - |\n\ncd\n", ["ab", 1], ["cd", 1], "X", "aXd\n", ["aXd"]],
    // Ends in the editor itself, `null`, before and after a child of it.
    ["a paragraph and the rule after it", "ab\n\n***\n\ncd\n", [null, 0], [null, 2], "X", "X\n\ncd\n", ["X", "cd"]],
    ["a paragraph, up to the rule after it", "ab\n\n***\n\ncd\n", [null, 0], [null, 1], "X", "X\n\n***\n\ncd\n", ["X", "cd"]],
    ["a whole document ending in code", "ab\n\n```\nq\n```\n", [null, 0], [null, 2], "X", "X\n", ["X"]],
    ["a whole document ending in a table", "ab\n\n| p | q |\n| - | - |\n", [null, 0], [null, 2], "X", "X\n", ["X"]],
    ["a whole list ending in an empty item", "- ab\n-\n\ncd\n", [null, 0], [null, 1], "X", "- X\n\ncd\n", ["X", "cd"]],
    ["a whole list ending in an empty item, as Firefox ends it", "- ab\n- cd\n-\n", ["ab", 0], ["last li", 1], "X", "- X\n", ["X"]],
    ["an item, up to an empty one", "- ab\n-\n- cd\n", ["ab", 0], ["second li", 0], "X", "- X\n-\n- cd\n", ["X", "cd"]],
    ["a paragraph and a table, up to a second table", "ab\n\n| p | q |\n| - | - |\n\n| r | s |\n| - | - |\n", ["ab", 0], ["r", 0], "X", "X\n\n| r | s |\n| - | - |\n", ["X", "r", "s"]],
    ["the line after a hard break, up to the next", "ab  \ncd\n\nef\n", ["ab\ncd", 3], ["ef", 0], "X", "ab  \nX\n\nef\n", ["ab\nX", "ef"]],
    ["partway through the line after a hard break, which joins", "ab  \ncd\n\nef\n", ["ab\ncd", 4], ["ef", 0], "X", "ab  \ncXef\n", ["ab\ncXef"]],
    ["the text after an equation, up to the next item", "- $x$ ab\n- cd\n", ["\uFFFC ab", 1], ["cd", 0], "X", "- $x$X\n- cd\n", ["\u200B$x$X", "cd"]],
    ["the end of a block after an equation, which joins", "ab $x$\n\ncd\n", ["ab \uFFFC", 4], ["cd", 0], "X", "ab $x$Xcd\n", ["ab $x$Xcd"]],
    ["a cell, up to the next", "| p | q |\n| - | - |\n", ["p", 0], ["q", 0], "X", "| X | q |\n| - | - |\n", ["X", "q"]],
    ["a table's last cell, up to a second table", "| p | q |\n| - | - |\n\n| r | s |\n| - | - |\n", ["q", 0], ["r", 0], "X", "| p | X |\n| - | - |\n\n| r | s |\n| - | - |\n", ["p", "X", "r", "s"]],
    ["a paragraph, up to a later cell", "ab\n\n| p | q |\n| - | - |\n", ["ab", 0], ["q", 0], "X", "X\n\n| | q |\n| - | - |\n", ["X", "q"]],
    ["a whole document of one paragraph", "ab\n", [null, 0], [null, 1], "X", "X\n", ["X"]],
    ["a paragraph to a table's end", "ab\n\n| p | q |\n| - | - |\n", ["ab", 1], ["q", 1], "X", "aX\n", ["aX"]],
    ["two cells, refused", "| pp | qq |\n| - | - |\n", ["pp", 1], ["qq", 1], "X", "| pp | qq |\n| - | - |\n", ["pp", "qq"]],
  ]) {
    for (const how of ["typed", "composed", ...(/refused|bold|line ending/.test(label) ? [] : ["pasted"])]) {
      const p = page(src);
      const { document, editor, scope } = p;
      const leaves = scope.modelFlatten(scope.modelCurrentDocument()).filter((b) => b.inlines);
      const place = (t, at) => t === null ? { node: editor, offset: at }
        : t in ITEMS ? { node: [...editor.querySelectorAll("li")].at(ITEMS[t]), offset: at }
        : scope.modelDomPosition(editor, leaves.find((b) => scope.modelInlineText(b.inlines) === t), at);
      const [a, b] = [place(fromText, fromAt), place(toText, toAt)];
      const r = document.createRange();
      r.setStart(a.node, a.offset);
      r.setEnd(b.node, b.offset);
      document.selection.removeAllRanges();
      document.selection.addRange(r.cloneRange());
      document.dispatchEvent(new Event("selectionchange", {}));
      if (how === "typed") {
        editor.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data: text, getTargetRanges: () => [r] }));
      } else if (how === "pasted") {
        editor.dispatchEvent(new Event("paste", { clipboardData: { getData: (type) => type === "text/plain" ? text : "" } }));
      } else {
        // The engine's own hand on the page, which is no block's.
        editor.dispatchEvent(new Event("compositionstart", {}));
        editor.innerHTML = "<p>what the engine made of it</p>";
        editor.dispatchEvent(new Event("compositionend", { data: text }));
      }
      const doc = scope.modelCurrentDocument();
      const out = scope.modelDocumentMarkdown(doc, p.md, 0);
      const found = scope.modelVerifyWrite(doc, p.md, out);
      const shown = [...editor.querySelectorAll("p, li, h1, th")].map((el) => el.textContent).filter(Boolean);
      check(`${how} over ${label}: ${JSON.stringify(out)}, drawn ${JSON.stringify(shown)}`,
        out === want && found === null && JSON.stringify(shown) === JSON.stringify(drawn));
    }
  }
  // A composition taken back over a whole block leaves the block after it alone.
  for (const [src, to, want, at = 0] of [
    ["# ab\n\ncd\n", "cd", "#\n\ncd\n"],
    ["ab\n\n- cd\n- ef\n", "cd", "- cd\n- ef\n"],
    ["ab\n\n```\nq\n```\n", null, "```\nq\n```\n"],
    ["| ab | cd |\n| -- | -- |\n", "cd", "| ab | cd |\n| -- | -- |\n", 1],
  ]) {
    const p = page(src);
    const { document, editor, scope } = p;
    const leaves = scope.modelFlatten(scope.modelCurrentDocument()).filter((b) => b.inlines);
    const a = scope.modelDomPosition(editor, leaves[0], at);
    const b = to ? scope.modelDomPosition(editor, leaves[1], at) : { node: editor.querySelector("pre"), offset: 0 };
    const r = document.createRange();
    r.setStart(a.node, a.offset);
    r.setEnd(b.node, b.offset);
    document.selection.removeAllRanges();
    document.selection.addRange(r);
    editor.dispatchEvent(new Event("compositionstart", {}));
    editor.innerHTML = "";
    editor.dispatchEvent(new Event("compositionend", { data: "" }));
    const out = scope.modelDocumentMarkdown(scope.modelCurrentDocument(), p.md, 0);
    check(`a composition taken back over the first block of ${JSON.stringify(src)}: ${JSON.stringify(out)}`,
      out === want && editor.textContent.trim() === scope.modelFlatten(scope.modelCurrentDocument())
        .map((x) => x.inlines ? scope.modelInlineText(x.inlines) : x.kind === "fence" ? "q" : "").join(""));
  }
  // A deletion across a whole table takes the table, not its cells' text alone,
  // which left the pipes in the file.
  for (const inputType of ["deleteContentBackward", "insertParagraph"]) {
    const p = page("ab\n\n| p | q |\n| - | - |\n\ncd\n");
    const { document, editor, scope } = p;
    const leaves = scope.modelFlatten(scope.modelCurrentDocument()).filter((b) => b.inlines);
    const [a, b] = [scope.modelDomPosition(editor, leaves[0], 1), scope.modelDomPosition(editor, leaves[3], 1)];
    const r = document.createRange();
    r.setStart(a.node, a.offset);
    r.setEnd(b.node, b.offset);
    document.selection.removeAllRanges();
    document.selection.addRange(r.cloneRange());
    editor.dispatchEvent(new InputEvent("beforeinput", { inputType, data: null, getTargetRanges: () => [r] }));
    const out = scope.modelDocumentMarkdown(scope.modelCurrentDocument(), p.md, 0);
    check(`${inputType} over a whole table between two paragraphs takes the table: ${JSON.stringify(out)}`,
      out === (inputType === "insertParagraph" ? "a\n\nd\n" : "ad\n"));
  }
  // A selection from or into a code block or a table, by every key
  // (tasks/selection-out-of-code-or-table.md): each end keeps what was not
  // selected, and the text lands where the selection began. An end is the nth
  // leaf and an offset in it. Wanted: a letter's file, Backspace's, Enter's and
  // Shift+Enter's, where the last two differ.
  const CODE = "```\nab\ncd\n```\n", TABLE = "| p | q |\n| - | - |\n| r | s |\n";
  for (const [label, src, from, to, typed, gone, enter = null, shift = enter, emptied = false] of [
    ["text into code", `one\n\n${CODE}`, [0, 1], [1, 4], "oX\n\n```\nd\n```\n", "o\n\n```\nd\n```\n"],
    ["code into text", `${CODE}\ntwo\n`, [0, 4], [1, 1], "```\nab\ncX\n```\n\nwo\n", "```\nab\nc\n```\n\nwo\n", "```\nab\nc\n\n```\n\nwo\n"],
    ["all of the code into text, which joins", `${CODE}\ntwo\n`, [0, 0], [1, 1], "Xwo\n", "wo\n"],
    ["part of the code and all of the text", `${CODE}\ntwo\n\nend\n`, [0, 1], [1, 3], "```\naX\n```\n\nend\n", "```\na\n```\n\nend\n"],
    ["text to the end of code", `one\n\n${CODE}\nend\n`, [0, 1], [1, 5], "oX\n\nend\n", "o\n\nend\n"],
    ["code into code", `${CODE}\nmid\n\n${CODE}`, [0, 4], [2, 1], "```\nab\ncX\n```\n\n```\nb\ncd\n```\n", "```\nab\nc\n```\n\n```\nb\ncd\n```\n"],
    ["a line of code, up to the next block", "```\nab\n```\n\ntwo\n", [0, 0], [1, 0], "```\nX\n```\n\ntwo\n", "```\n\n```\n\ntwo\n"],
    ["text into a table", `one\n\n${TABLE}`, [0, 1], [3, 0], "oX\n\n| | |\n| - | - |\n| r | s |\n", "o\n\n| | |\n| - | - |\n| r | s |\n"],
    ["a table into text", `${TABLE}\ntwo\n`, [1, 0], [4, 1], "| p | X |\n| - | - |\n| | |\n\nwo\n", "| p | |\n| - | - |\n| | |\n\nwo\n",
      "| p | |\n| - | - |\n| | |\n\nwo\n"],
    ["all of a table into text, which joins", `${TABLE}\ntwo\n`, [0, 0], [4, 1], "Xwo\n", "wo\n"],
    ["a table into another", `${TABLE}\n${TABLE}`, [3, 0], [4, 1], "| p | q |\n| - | - |\n| r | X |\n\n| | q |\n| - | - |\n| r | s |\n",
      "| p | q |\n| - | - |\n| r | |\n\n| | q |\n| - | - |\n| r | s |\n"],
    ["a rule and the text after it", "***\n\ntwo\n", [0, 0], [1, 1], "Xwo\n", "wo\n"],
    ["code in a quote into text", "> ```\n> qc\n> ```\n> two\n", [0, 0], [1, 1], "> Xwo\n", "> wo\n"],
    ["code in a quote, after a paragraph, into text", "> a\n>\n> ```\n> qc\n> ```\n>\n> two\n>\n> z\n", [1, 0], [2, 1], "> a\n>\n> Xwo\n>\n> z\n", "> a\n>\n> wo\n>\n> z\n"],
    ["a table in a quote, after a list, into text outside it", "> - a\n>\n> | p | q |\n> | - | - |\n\ntwo\n", [1, 0], [3, 1], "> - a\n>\n> Xwo\n", "> - a\n>\n> wo\n"],
    ["a rule in a quote, after a paragraph, up to the next", "> a\n>\n> ***\n>\n> b\n>\n> c\n", [1, 0], [2, 1], "> a\n>\n> X\n>\n> c\n", null],
    ["a paragraph between a list and indented code, into the code", "- a\n\npara\n\n    ind\n", [1, 0], [2, 1], "- a\n\nX\n\n    nd\n", "- a\n\npara\n\n    ind\n"],
    ["code between two indented blocks, into the second", "    one\n\n```\nq\n```\n\n    ind\n", [1, 0], [2, 1], "    one\n\nX\n\n    nd\n", "    one\n\n```\nq\n```\n\n    ind\n"],
    ["code and text between two lists of a kind", "1. one\n\n```\nnpm\n```\n\nThen\n\n2. two\n", [1, 0], [2, 4], "1. one\n\nX\n\n2. two\n", null],
    ["code and text between two lists, into the second", "- a\n\n```\nnpm\n```\n\nmid\n\n- two\n- c\n", [1, 0], [3, 1], "- a\n\nXwo\n\n- c\n", "- a\n\nwo\n\n- c\n"],
    ["a rule and code between two lists of a kind", "- a\n\n***\n\n```\nnpm\n```\n\n- b\n", [1, 0], [2, 3], "- a\n\nX\n\n- b\n", null],
    ["a paragraph over a table up to the next", "one\n\n| p | q |\n| - | - |\n\ntwo\n", [0, 0], [3, 0], "X\n\ntwo\n", null],
    ["a paragraph over a table up to a rule", "one\n\n| p | q |\n| - | - |\n\n***\n", [0, 0], [3, 0], "X\n\n***\n", null],
    ["a rule straight under indented code, into the next", "    ind\n***\ntwo\n", [1, 0], [2, 1], "    ind\nXwo\n", "    ind\nwo\n"],
    ["code between two paragraphs, no blank lines", "one\n```\nzz\n```\ntwo\n", [1, 0], [2, 1], "one\n\nXwo\n", "one\n\nwo\n"],
    ["a rule between two paragraphs in a quote, no blank lines", "> one\n> ***\n> two\n", [1, 0], [2, 1], "> one\n>\n> Xwo\n", "> one\n>\n> wo\n"],
    ["part of a table over a rule into another, no blank lines", "| p | q |\n| - | - |\n| r | s |\n***\n| t | u |\n| - | - |\n", [2, 0], [5, 1], "| p | q |\n| - | - |\n| X | |\n\n| | u |\n| - | - |\n", "| p | q |\n| - | - |\n| | |\n\n| | u |\n| - | - |\n"],
    ["a paragraph over a heading into indented code, no blank lines", "para\n# hh\n    ind\n", [0, 1], [2, 1], "pX\n\n    nd\n", "p\n\n    nd\n"],
    ["part of a fence into the paragraph straight under it", "~~~js\nab\n~~~\ntwo\n", [0, 1], [1, 1], "~~~js\naX\n~~~\nwo\n", "~~~js\na\n~~~\nwo\n"],
    ["a quote into code, a second quote straight under it", "> text\n```\nab\n```\n> next\n", [0, 2], [1, 2], "> teX\n\n> next\n", "> te\n\n> next\n"],
    ["a quote's heading into code, a second quote straight under it", "> # hh\n```\nab\n```\n> next\n", [0, 1], [1, 2], "> # hX\n\n> next\n", "> # h\n\n> next\n", "> # h\n\n> next\n", null],
    ["a quote's table into code, a second quote straight under it", "> | a |\n> | - |\n> | b |\n```\nab\n```\n> next\n", [1, 0], [2, 2], "> | a |\n> | - |\n> | X |\n\n> next\n", "> | a |\n> | - |\n> | |\n\n> next\n"],
    ["a quote's code into a rule, a second quote straight under it", "> ```\n> ab\n> ```\n***\n> next\n> z\n", [0, 1], [2, 2], "> ```\n> aX\n> ```\n\n> xt\n> z\n", "> ```\n> a\n> ```\n\n> xt\n> z\n", null],
    ["a quote with a blank line at its end into code, a second quote straight under it", "> text\n>\n```\nab\n```\n> next\n", [0, 2], [1, 2], "> teX\n>\n\n> next\n", "> te\n>\n\n> next\n", null],
    ["text into code, a quote straight under it", "text\n```\nab\n```\n> next\n", [0, 2], [1, 2], "teX\n> next\n", "te\n> next\n", null],
    ...["-", "+", "*", "1."].map((mark) => [`text into code, a list straight under it that opens with an empty ${mark} item`,
      `text\n\`\`\`\nab\n\`\`\`\n${mark}\n${mark.replace("1", "2")} z\n`, [0, 2], [1, 2], `teX\n\n${mark}\n${mark.replace("1", "2")} z\n`, `te\n\n${mark}\n${mark.replace("1", "2")} z\n`, null]),
    ["text into code, a list straight under it whose first marker stands alone", "text\n```\nab\n```\n-\n  foo\n- z\n", [0, 2], [1, 2], "teX\n\n-\n  foo\n- z\n", "te\n\n-\n  foo\n- z\n", null],
    ["text into code, a list with text straight under it", "text\n```\nab\n```\n- a\n- z\n", [0, 2], [1, 2], "teX\n- a\n- z\n", "te\n- a\n- z\n", null],
    // Up to the block after a table from inside it: cells of one table.
    ["a table's last row, up to the next block", `${TABLE}\ntwo\n`, [2, 0], [4, 0], null, "| p | q |\n| - | - |\n| | |\n\ntwo\n", `${TABLE}\ntwo\n`],
    ["part of a table's first cell to its end, up to the next block", "| pp | q |\n| - | - |\n\n***\n", [0, 1], [2, 0], null, "| p | |\n| - | - |\n\n***\n", "| pp | q |\n| - | - |\n\n***\n"],
    ["a whole table, up to the next block", `${TABLE}\ntwo\n`, [0, 0], [4, 0], null, "two\n"],
    // Between two lists of a kind, which would read as one: they do not join over
    // the paragraph the text lands in (tasks/text-lost-between-lists.md).
    ["two paragraphs between two lists, into the second", "- a\n\nmid\n\nmore\n\n- two\n- c\n", [1, 0], [3, 1], "- a\n\nXwo\n\n- c\n", "- a\n\nwo\n\n- c\n", "- a\n\n\nwo\n\n- c\n", "- a\n\n\\\nwo\n\n- c\n"],
    ["two paragraphs between two lists, and all of an item", "- a\n\nmid\n\nmore\n\n- two\n- c\n", [1, 0], [3, 3], "- a\n\nX\n\n- c\n", "- a\n\n\n- c\n", "- a\n\n\n\n- c\n", "- a\n\n\n- c\n", true],
    ["two paragraphs between two lists, up to the second", "- a\n\nmid\n\nmore\n\n- two\n- c\n", [1, 0], [3, 0], "- a\n\nX\n\n- two\n- c\n", "- a\n\ntwo\n\n- c\n", "- a\n\n\ntwo\n\n- c\n", "- a\n\n\\\ntwo\n\n- c\n"],
    ["two paragraphs between two numbered lists, into the second", "1. a\n\nmid\n\nmore\n\n2. two\n", [1, 0], [3, 1], "1. a\n\nXwo\n", "1. a\n\nwo\n", "1. a\n\n\nwo\n", "1. a\n\n\\\nwo\n"],
    ["two paragraphs between two lists in a quote, into the second", "> - a\n>\n> mid\n>\n> more\n>\n> - two\n> - c\n", [1, 0], [3, 1], "> - a\n>\n> Xwo\n>\n> - c\n", "> - a\n>\n> wo\n>\n> - c\n", "> - a\n>\n>\n> wo\n>\n> - c\n", "> - a\n>\n> \\\n> wo\n>\n> - c\n"],
    ["two paragraphs between two lists in an item, into the second", "- - a\n\n  mid\n\n  more\n\n  - two\n- c\n", [1, 0], [3, 1], "- - a\n\n  Xwo\n- c\n", "- - a\n\n  wo\n- c\n", null, "- - a\n\n  \\\n  wo\n- c\n"],
    ["a paragraph and a rule between two lists, into the second", "- a\n\nmid\n\n***\n\n- two\n", [1, 0], [3, 1], "- a\n\nXwo\n", "- a\n\nwo\n", "- a\n\n\nwo\n", "- a\n\n\\\nwo\n"],
    ["a paragraph and a list between two lists, into the third", "- a\n\nmid\n\n* x\n\nmore\n\n- two\n", [1, 0], [4, 1], "- a\n\nXwo\n", "- a\n\nwo\n", "- a\n\n\nwo\n", "- a\n\n\\\nwo\n"],
    ["a paragraph and an item's two paragraphs, between two lists", "- a\n\nmid\n\n* x\n\n  y\n\n- c\n", [1, 0], [3, 1], "- a\n\nX\n\n- c\n", "- a\n\n\n- c\n", "- a\n\n\n\n- c\n", "- a\n\n\n- c\n", true],
    ["a paragraph and an item's line, its sub-list like the list before", "- a\n\nmid\n\n* x\n  - sub\n", [1, 0], [2, 1], "- a\n\nX\n\n- sub\n", "- a\n\n\n- sub\n", "- a\n\n\n\n- sub\n", "- a\n\n\n- sub\n", true],
    ["code and an item's line, its sub-list like the list before", "- a\n\n```\nmid\n```\n\n* x\n  - sub\n", [1, 0], [2, 1], "- a\n\nX\n\n- sub\n", "- a\n\n\n- sub\n", "- a\n\n\n\n- sub\n", "- a\n\n\n- sub\n", true],
    ["a table and an item's line, its sub-list like the list before", "- a\n\n| m | n |\n| - | - |\n\n* x\n  - sub\n", [1, 0], [3, 1], "- a\n\nX\n\n- sub\n", "- a\n\n\n- sub\n", "- a\n\n\n\n- sub\n", "- a\n\n\n- sub\n", true],
    ["partway through a paragraph between two lists, into the second", "- a\n\nmid\n\nmore\n\n- two\n", [1, 1], [3, 1], "- a\n\nmXwo\n", "- a\n\nmwo\n", "- a\n\nm\n\nwo\n", "- a\n\nm  \nwo\n"],
    ["code straight under a heading", "# h\n```\nzz\n```\ntwo\n", [1, 0], [2, 1], "# h\nXwo\n", "# h\nwo\n"],
    ["code up to a rule left first in its quote", "```\nzz\n```\n\n> one\n> ***\n> two\n", [0, 0], [1, 3], "X\n\n> ***\n> two\n", null],
    ["code in an item into the next", "- ```\n  qc\n  ```\n- two\n", [0, 0], [1, 1], "- Xwo\n", "- wo\n"],
    ["indented code, up to the next block", "    ind\n\ntwo\n", [0, 0], [1, 0], "    X\n\ntwo\n", "two\n"],
    ["indented code left beside other indented code, refused", "    ind\n\nmid\n\n    ent\n", [0, 1], [2, 0], "    ind\n\nmid\n\n    ent\n", "    ind\n\nmid\n\n    ent\n"],
    ["code into the space after a line's break", `${CODE}\ntwo\nmore\n`, [0, 4], [1, 3], "```\nab\ncX\n```\n\nmore\n", "```\nab\nc\n```\n\nmore\n"],
    ["two cells of one table, refused for text", TABLE, [0, 0], [1, 1], TABLE, "| | |\n| - | - |\n| r | s |\n"],
  ]) {
    const run = (inputType, data, want) => {
      if (want === null) return;
      const p = page(src);
      const { document, editor, scope } = p;
      const leaves = scope.modelFlatten(scope.modelCurrentDocument()).filter((b) => !b.children && b.kind !== "gap");
      const [a, b] = [from, to].map(([n, at]) => scope.modelDomPosition(editor, leaves[n], at));
      const r = document.createRange();
      r.setStart(a.node, a.offset);
      r.setEnd(b.node, b.offset);
      document.selection.removeAllRanges();
      document.selection.addRange(r.cloneRange());
      if (inputType === "paste") {
        editor.dispatchEvent(new Event("paste", { clipboardData: { getData: (type) => type === "text/plain" ? data : "" } }));
      } else if (inputType === "composition") {
        editor.dispatchEvent(new Event("compositionstart", {}));
        editor.innerHTML = "";
        editor.dispatchEvent(new Event("compositionend", { data }));
      } else {
        editor.dispatchEvent(new InputEvent("beforeinput", { inputType, data, getTargetRanges: () => [r] }));
      }
      const doc = scope.modelCurrentDocument();
      const out = scope.modelDocumentMarkdown(doc, p.md, 0);
      // An empty paragraph is not in the file until something is typed in it.
      if (emptied && data === null) {
        const caret = document.selection.getRangeAt(0).cloneRange();
        editor.dispatchEvent(new InputEvent("beforeinput", { inputType: "insertText", data: "X", getTargetRanges: () => [caret] }));
      }
      const after = emptied && data === null ? scope.modelDocumentMarkdown(scope.modelCurrentDocument(), p.md, 0) : out;
      const again = page(after);
      const drawn = (at) => [...at.editor.querySelectorAll("p, li, pre, th, td")].map((el) => el.textContent.trim()).filter(Boolean).join("|");
      check(`${inputType} over ${label}: ${JSON.stringify(out)}`, out === want && (!emptied || after.includes("X")) && drawn(p) === drawn(again));
    };
    run("insertText", "X", typed);
    if (typed !== null && !/refused/.test(label)) run("paste", "X", typed);
    run("composition", "X", typed);
    if (gone !== null) run("deleteContentBackward", null, gone);
    run("insertParagraph", null, enter);
    run("insertLineBreak", null, shift);
  }
  // A strike or a link does not hang over a space at its edge, drawn or written,
  // and the next letter typed goes on in it (tasks/struck-edge-space.md). `|` is the
  // caret, `<` a Backspace, and each key has the file and the drawing it leaves.
  for (const [src, keys, ...want] of [
    ["a ~~bc|~~ d\n", " x", "a ~~bc~~  d\n", "a <s>bc</s>  d", "a ~~bc x~~ d\n", "a <s>bc x</s> d"],
    ["a ~~bc d|~~ e\n", "<x", "a ~~bc~~  e\n", "a <s>bc</s>  e", "a ~~bc x~~ e\n", "a <s>bc x</s> e"],
    ["a ~~b **c|**~~ e\n", "<", "a ~~b~~  e\n", "a <s>b</s>  e"],
    ["a [bc|](u) d\n", " x", "a [bc](u)  d\n", 'a <a href="u">bc</a>  d', "a [bc x](u) d\n", 'a <a href="u">bc x</a> d'],
    ["a [bc d|](u) e\n", "<", "a [bc](u)  e\n", 'a <a href="u">bc</a>  e'],
    ["a [b c|](u)d\n", "<", "a [b](u) d\n", 'a <a href="u">b</a> d'],
    ["a ~~b|c~~ d\n", " ", "a ~~b c~~ d\n", "a <s>b c</s> d"],
    ["a [b|c](u) d\n", " ", "a [b c](u) d\n", 'a <a href="u">b c</a> d'],
    ["~~b| c~~ d\n", "<", " ~~c~~ d\n".slice(1), " <s>c</s> d"],
    ["[b| c](u) d\n", "<", "[c](u) d\n", ' <a href="u">c</a> d'],
    ["a ~~[bc|](u)~~ d\n", " ", "a ~~[bc](u)~~  d\n", 'a <s><a href="u">bc</a></s>  d'],
    ["a [~~bc|~~](u) d\n", " ", "a [~~bc~~](u)  d\n", 'a <a href="u"><s>bc</s></a>  d'],
    ["a **[bc|](u)** d\n", " x", "a **[bc](u)**  d\n", 'a <strong><a href="u">bc</a> </strong> d', "a **[bc x](u)** d\n", 'a <strong><a href="u">bc x</a></strong> d'],
    ["a *~~bc|~~* d\n", " ", "a *~~bc~~*  d\n", "a <em><s>bc</s> </em> d"],
    ["a [bc|][r] d\n\n[r]: u\n", " ", "a [bc][r]  d\n\n[r]: u\n", 'a <a href="u">bc</a>  d'],
    ["a [b c|](u) d\n", "<<", "a [b](u)  d\n", 'a <a href="u">b</a>  d', "a [b](u) d\n", 'a <a href="u">b</a> d'],
    ["a [ c|](u) d\n", "<", "a [ ](u) d\n", 'a <a href="u"> </a> d'],
    ["a|b [ ](u) d\n", "x", "axb [ ](u) d\n", 'axb <a href="u"> </a> d'],
    ["a| [bc ](u) d\n", "x", "ax [bc ](u) d\n", 'ax <a href="u">bc </a> d'],
    ["a| ~~[bc ](u)~~ d\n", "x", "ax ~~[bc ](u)~~ d\n", 'ax <s><a href="u">bc </a></s> d'],
    // Edited, such a link is none of the file's.
    ["a [ bc|](u) d\n", " ", "a  [bc](u)  d\n", 'a  <a href="u">bc</a>  d'],
    ["a [bc d |](u) e\n", "<<", "a [bc d](u) e\n", 'a <a href="u">bc d</a> e', "a [bc](u)  e\n", 'a <a href="u">bc</a>  e'],
    ["a [bc |](u) d\n", "< ", "a [bc](u) d\n", 'a <a href="u">bc</a> d', "a [bc](u)  d\n", 'a <a href="u">bc</a>  d'],
    ["a [bc |](u) d\n", "x ", "a [bc x](u) d\n", 'a <a href="u">bc x</a> d', "a [bc x](u)  d\n", 'a <a href="u">bc x</a>  d'],
    ["a [ |](u) d\n", "x ", "a  [x](u) d\n", 'a  <a href="u">x</a> d', "a  [x](u)  d\n", 'a  <a href="u">x</a>  d'],
    // Spaces before a line end inside a paragraph never make a hard break of it.
    ["a [bc|](u)\nd\n", "  x", "a [bc](u) \nd\n", 'a <a href="u">bc</a> \nd', "a [bc](u) \nd\n", 'a <a href="u">bc</a>  \nd', "a [bc  x](u)\nd\n", 'a <a href="u">bc  x</a>\nd'],
    ["a [bc d|](u) \ne\n", "<", "a [bc](u) \ne\n", 'a <a href="u">bc</a>'],
    ["a [bc  d|](u)\ne\n", "<", "a [bc](u) \ne\n", 'a <a href="u">bc</a>'],
    ["a ~~bc  d|~~\ne\n", "<", "a ~~bc~~ \ne\n", "a <s>bc</s>"],
    ["d ~~[ j|](u)~~ l\n", " <", "d  ~~[j](u)~~  l\n", "<s><a", "d  ~~[j](u)~~ l\n", "<s><a"],
    ["d **`q`~~[ j|](u)~~** l\n", " ", "d **`q` ~~[j](u)~~**  l\n", '<s><a href="u">j</a></s> </strong>'],
    // Nor are the spaces beside a hard break seen.
    ["a [bc|](u)  \nd\n", " x", "a [bc](u)   \nd\n", 'a <a href="u">bc</a> <br>', "a [bc x](u)  \nd\n", 'a <a href="u">bc x</a><br>'],
    ["x  \n[b| c](u) d\n", "<", "x  \n [c](u) d\n", ' <a href="u">c</a> d'],
    ["a [bc  \nd|](u) e\n", "<", "a [bc](u)  \n e\n", 'a <a href="u">bc</a><br>'],
    ["a [bc&#32; **d|**](u) e\n", "<", "a [bc&#32;](u)  e\n", 'a <a href="u">bc </a>  e'],
    ["a [bc |](u) d\n", "<", "a [bc](u) d\n", 'a <a href="u">bc</a> d'],
    ["a bc d| \ne\n", "<", "a bc \ne\n", "a bc"],
    ["a [bc d|](u)\\\ne\n", "<", "a [bc](u) \\\ne\n", 'a <a href="u">bc</a> <br>'],
    ["# [bc|](u) d\n", " ", "# [bc](u)  d\n", '<a href="u">bc</a>  d'],
    ["- ~~bc|~~ d\n", " ", "- ~~bc~~  d\n", "<s>bc</s>  d"],
    ["| a | b |\n| - | - |\n| c | ~~bc|~~ d |\n", " ", "| a | b |\n| - | - |\n| c | ~~bc~~  d |\n", "<s>bc</s>  d"],
  ]) {
    const at = src.indexOf("|", src.startsWith("|") ? src.indexOf("~~") : 0);
    const clean = src.slice(0, at) + src.slice(at + 1);
    const p = page(clean);
    const { document, editor, scope } = p;
    const marked = page(src.slice(0, at) + "Q" + src.slice(at + 1));
    const texts = (q) => scope.modelFlatten(q.scope.modelCurrentDocument()).filter((b) => b.inlines);
    const index = texts(marked).findIndex((b) => scope.modelInlineText(b.inlines).includes("Q"));
    const block = texts(p)[index];
    const caret = scope.modelDomPosition(editor, block, scope.modelInlineText(texts(marked)[index].inlines).indexOf("Q"));
    const r = document.createRange();
    r.setStart(caret.node, caret.offset);
    r.setEnd(caret.node, caret.offset);
    document.selection.removeAllRanges();
    document.selection.addRange(r);
    [...keys].forEach((key, i) => {
      const live = document.selection.getRangeAt(0).cloneRange();
      if (key === "<") live.setStart(live.startContainer, live.startOffset - 1);
      editor.dispatchEvent(new InputEvent("beforeinput", { inputType: key === "<" ? "deleteContentBackward" : "insertText", data: key === "<" ? null : key, getTargetRanges: () => [live] }));
      const doc = scope.modelCurrentDocument();
      const out = scope.modelDocumentMarkdown(doc, p.md, 0);
      const drawn = editor.innerHTML.replace(/ data-[\w-]+="[^"]*"/g, "").replace(/&nbsp;|\u00A0/g, " ");
      const report = scope.modelVerifyWrite(doc, p.md, out);
      check(`${JSON.stringify(src)}, ${JSON.stringify(keys.slice(0, i + 1))}: ${JSON.stringify(out)} drawn ${drawn}`,
        out === want[2 * i] && drawn.includes(want[2 * i + 1]) && !report);
    });
  }
  // Commands beside an edge space, each with the file it leaves
  // (tasks/struck-edge-space.md): a key is typed at the caret, an array is a command.
  const spaced = [["at", 9], " ", ["at", 0, 4], ["format", "em"], ["link", 7, 9]];
  for (const [src, steps, out] of [
    // The space keeps no other word of the paragraph from a format or a link, and
    // the link can be given another address.
    ["word a **[bc](u)** d\n", spaced, "_word_ a **[bc](v)**  d\n"],
    ["word a **[bc](u)**\n", spaced, "_word_ a **[bc](v)**\n"],
    ["word a ~~[bc](u)~~ d\n", spaced, "_word_ a ~~[bc](v)~~  d\n"],
    ["word a [bc](u)\nd\n", spaced, "_word_ a [bc](v) \nd\n"],
    ["word a [bc](u)  \nd\n", spaced, "_word_ a [bc](v)   \nd\n"],
    ["word a **bc** d\n", spaced, "_word_ a **[bc](v)**  d\n"],
    ["word a **[bc](u)** d\n", [["at", 9], " ", ["link", 0, 4]], "[word](v) a **[bc](u)**  d\n"],
    // Nor does an empty line between two hard breaks.
    ["one  \ntwo\n", [["at", 7], ["break"], ["break"], "x", ["at", 0, 3], ["format", "strong"]], "**one**  \ntwo  \n\\\nx\n"],
    ["a  \nb  \nc\n", [["at", 2, 3], ["cut"], ["at", 0, 1], ["format", "strike"], ["at", 3, 4], ["format", "em"], ["link", 0, 1]], "~~[a](v)~~  \n\\\n_c_\n"],
    ["a\nb  \nc d\n", [["at", 2, 3], ["cut"], ["at", 3, 4], ["format", "strong"]], "a\n\\\n**c** d\n"],
    // A link the file wrote over a space, split by another link or by Enter.
    ["[ab cd ](u) ef\n", [["link", 3, 9]], "[ab](u) [cd  ef](v)\n"],
    ["a [bc ](u) d\n", [["at", 5], ["enter"], ["at", 4], " "], "a [bc](u)\n\nd\n"],
    // Italic from inside a bold word to past its end (tasks/format-across-mark-end.md).
    ["**xy b** T\n", [["at", 1, 6], ["format", "em"]], "**x*y b*** _T_\n"],
    // An image put in, whose description is markup, or pairs with text beside it.
    ["word\n", [["image", 0, "a*b* [c] \\ & &amp; <x>"]], "![a\\*b* [c] \\ & \\&amp; <x>](p.png)word\n"],
    ["run `npm` now\n", [["image", 0, "the ` key"], ["at", 1, 4], ["format", "strong"]], "![the \\` key](p.png)**run** `npm` now\n"],
    ["It costs $5 now\n", [["image", 15, "US$"]], "It costs $5 now![US\\$](p.png)\n"],
    ["x\n", [["image", 1, "b ` key"], ["image", 0, "the ` key"]], "![the \\` key](p.png)x![b ` key](p.png)\n"],
  ]) {
    const p = page(src);
    const { document, editor, scope } = p;
    const block = () => scope.modelFlatten(scope.modelCurrentDocument()).find((b) => b.inlines);
    const env = () => scope.modelCurrentDocument().env;
    let done = true;
    for (const step of steps) {
      const [name, a, b] = typeof step === "string" ? ["type"] : step;
      if (name === "at") {
        const [start, end] = [a, b ?? a].map((at) => scope.modelDomPosition(editor, block(), at));
        const r = document.createRange();
        r.setStart(start.node, start.offset);
        r.setEnd(end.node, end.offset);
        document.selection.removeAllRanges();
        document.selection.addRange(r);
      } else if (name === "format") scope.modelInputFormat(a);
      else if (name === "link") done = !!scope.modelSetLink(block(), a, b, "v", p.md, env()) && done;
      else if (name === "image") done = !!scope.modelSetImage(block(), a, a, { src: "p.png", alt: b, title: "" }, p.md, env()) && done;
      else {
        const r = document.selection.getRangeAt(0).cloneRange();
        editor.dispatchEvent(new InputEvent("beforeinput", { inputType: { enter: "insertParagraph", break: "insertLineBreak", cut: "deleteContentBackward" }[name] || "insertText", data: name === "type" ? step : null, getTargetRanges: () => [r] }));
      }
    }
    const doc = scope.modelCurrentDocument();
    const text = scope.modelDocumentMarkdown(doc, p.md, 0);
    check(`${JSON.stringify(src)}, ${JSON.stringify(steps)}: ${JSON.stringify(text)}`,
      done && text === out && !scope.modelVerifyWrite(doc, p.md, text));
  }
  // A bare caret's Backspace reports a range into the block before, and takes
  // nothing of a code block or a table.
  for (const src of [`${CODE}\ntwo\n`, `${TABLE}\ntwo\n`]) {
    const p = page(src);
    const { document, editor, scope } = p;
    const leaves = scope.modelFlatten(scope.modelCurrentDocument()).filter((b) => !b.children && b.kind !== "gap");
    const [before, block] = leaves.slice(-2);
    const [a, b] = [scope.modelDomPosition(editor, before, 1), scope.modelDomPosition(editor, block, 0)];
    const [r, caret] = [document.createRange(), document.createRange()];
    r.setStart(a.node, a.offset);
    r.setEnd(b.node, b.offset);
    caret.setStart(b.node, b.offset);
    caret.setEnd(b.node, b.offset);
    document.selection.removeAllRanges();
    document.selection.addRange(caret);
    editor.dispatchEvent(new InputEvent("beforeinput", { inputType: "deleteWordBackward", data: null, getTargetRanges: () => [r] }));
    const out = scope.modelDocumentMarkdown(scope.modelCurrentDocument(), p.md, 0);
    check(`a caret's Backspace after ${before.kind === "cell" ? "a table" : "code"} changes nothing: ${JSON.stringify(out)}`, out === src);
  }
  // Typed text holding a line ending lands as Paste without formatting lands
  // it, and the document is written and reads back as the tree
  // (tasks/typed-newline-throws.md): before, the newline sat in a text node
  // and the write threw.
  for (const [where, src, leaf, from, span, text, want, owned] of [
    ["a paragraph", "h x\n", 0, 1, 0, "one\ntwo", "hone\ntwo x\n"],
    ["a paragraph, with a blank line in the text", "h x\n", 0, 1, 0, "one\n\ntwo", "hone\n\ntwo x\n"],
    ["a paragraph, with CRLF line endings", "h x\n", 0, 1, 0, "one\r\ntwo", "hone\ntwo x\n"],
    ["a paragraph, over a selection", "h x y\n", 0, 2, 1 / 5, "one\ntwo", "h one\ntwo y\n"],
    ["a setext heading", "h x\n===\n", 0, 1, 0, "one\ntwo", "hone\ntwo x\n===\n"],
    ["an ATX heading, which stays one line", "# h x\n", 0, 1, 0, "one\ntwo", "# hone two x\n"],
    // A blank line ends the heading there, and the rest is a paragraph, as a
    // paste of the same text makes it.
    ["an ATX heading, with a blank line in the text", "# h x\n", 0, 1, 0, "one\n\ntwo", "# hone\n\ntwo x\n"],
    ["a setext heading, with a blank line in the text", "h x\n===\n", 0, 1, 0, "one\n\ntwo", "hone\n===\n\ntwo x\n"],
    ["a list item", "- h x\n", 0, 1, 0, "one\ntwo", "- hone\n  two x\n"],
    // Blocks landing in an item make its list loose in the file and not in
    // the tree: tasks/list-tightness-after-edit.md's known fault, met here.
    ["a list item, with a blank line in the text", "- h x\n- y\n", 0, 1, 0, "one\n\ntwo", "- hone\n\n  two x\n- y\n",
      "tasks/list-tightness-after-edit.md"],
    ["a table cell, which holds one line", "| a | b |\n| - | - |\n| cc | d |\n", 0.5, 1, 0, "one\ntwo", "| a | b |\n| - | - |\n| cone twoc | d |\n"],
  ]) {
    const p = page(src);
    const block = p.scope.modelFlatten(p.scope.modelCurrentDocument())
      .filter((b) => b.inlines && p.scope.modelDomPosition(p.editor, b, 0));
    const length = p.scope.modelInlineText(block[Math.min(block.length - 1, Math.floor(leaf * block.length))].inlines).length;
    let failure = null;
    try {
      apply(p, { kind: "type", leaf, from: (from + 0.001) / (length + 1), span, text });
      failure = judge(p, { kind: "type" });
    } catch (error) {
      failure = { threw: error.message };
    }
    let out = null;
    try {
      out = p.scope.modelDocumentMarkdown(p.scope.modelCurrentDocument(), p.md, 0);
    } catch (error) {
      out = `threw: ${error.message}`;
    }
    // A case that meets a known fault names its task, and passes only when
    // every divergence it shows is that task's.
    const owns = !!owned && !!failure?.known && failure.known.every((i) => KNOWN[i].task === owned);
    check(`typed text with a line ending, into ${where}, is written and reads back as the tree` +
      (owned ? `, but for ${owned}` : "") + `: ${JSON.stringify(out)}` +
      (failure && !owns ? ` — ${JSON.stringify(failure).slice(0, 300)}` : ""), (!failure || owns) && out === want);
  }
  // Each entry's own reproduction, from its task file, is matched by that
  // entry, with nothing unknown beside it — the ordered list's second entry is also the plan's
  // case of a line that becomes a lazy continuation of the block before it,
  // which the check must report. And an entry neither the run nor its pin
  // reaches has had its fix land, or the run has stopped making the edit that
  // showed it: either way it is looked at, and comes off.
  KNOWN.forEach((entry, index) => {
    let pinned = 0;
    for (const [markdown, edits] of entry.pins || (entry.pin ? [entry.pin] : [])) {
      const counts = {};
      const missed = replay(markdown, edits, counts);
      const hit = !missed && counts[index] ? counts[index] : 0;
      pinned += hit;
      check(`${entry.task}'s reproduction ${JSON.stringify(markdown)} is matched by its entry (index ${index})`, hit > 0);
    }
    check(`known entry ${index}, owned by ${entry.task}, is still reached ` +
      `(${known[index] || 0} times in the run, ${pinned} by its reproduction)`, (known[index] || 0) + pinned > 0);
  });
}
