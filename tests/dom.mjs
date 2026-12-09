// A DOM stub, just large enough to run front/ code outside a browser.
//
// There is no test framework and no dependency here on purpose: the project
// ships none, and `deno run` is already required to serve the app. These files
// load the real front/ sources and drive them, so they fail when the source
// changes underneath them — which is the whole point.

import { readFileSync } from "node:fs";

const FRONT = new URL("../front/", import.meta.url);

export function readFront(file) {
  return readFileSync(new URL(file, FRONT), "utf8");
}

// The `:scope > a, :scope > b` form, and only that: every part must be a
// direct-child selector, or there is nothing here that can answer honestly.
function childMatching(node, selector) {
  const parts = String(selector).split(",").map((part) => part.trim());
  if (!parts.every((part) => part.startsWith(":scope >"))) return null;
  const tags = parts.map((part) => part.slice(":scope >".length).trim().toUpperCase());
  return node.children.find((child) => tags.includes(child.tagName)) || null;
}

export function makeEl(tag = "div", { parent = null, text = "" } = {}) {
  let html = "";

  const node = {
    tagName: tag.toUpperCase(),
    nodeType: 1,
    // Kept as a string, since there is no parser here — but assigning it drops
    // the children, which is the half of the real behaviour that matters to
    // code doing it deliberately. `el.innerHTML = ""` is how front/ empties a
    // container it rebuilds (the tab bar redraws that way on every state
    // change), and a stub that kept the old children would let such a redraw
    // silently accumulate them, in a suite reading the result as gospel.
    get innerHTML() {
      return html;
    },
    set innerHTML(value) {
      html = value;
      node.children.length = 0;
    },
    textContent: text,
    id: "",
    className: "",
    title: "",
    href: "",
    target: "",
    rel: "",
    value: "",
    disabled: false,
    // setProperty writes into the same bag as `style.color = ...`, so a test
    // can read a custom property back the way it reads any other.
    style: {
      setProperty(name, value) {
        this[name] = value;
      },
    },
    children: [],
    attrs: {},
    listeners: {},
    parentNode: parent,
    parentElement: parent,

    classList: { add() {}, remove() {}, contains: () => false },

    // The real DOM distinguishes these: childNodes carries text, children does
    // not. Text nodes are ordinary children here, so a walk over childNodes
    // sees them and a test can build a heading with mixed content.
    get childNodes() {
      return node.children;
    },
    get firstChild() {
      return node.children[0] || null;
    },
    get firstElementChild() {
      return node.children.find((c) => c.nodeType === 1) || null;
    },
    get lastElementChild() {
      const elements = node.children.filter((c) => c.nodeType === 1);
      return elements[elements.length - 1] || null;
    },

    get previousElementSibling() {
      const siblings = node.parentNode ? node.parentNode.children : [];
      const index = siblings.indexOf(node);
      return index > 0 ? siblings[index - 1] : null;
    },
    get nextSibling() {
      const siblings = node.parentNode ? node.parentNode.children : [];
      const index = siblings.indexOf(node);
      return index >= 0 && index < siblings.length - 1 ? siblings[index + 1] : null;
    },
    get nextElementSibling() {
      const siblings = node.parentNode ? node.parentNode.children : [];
      const index = siblings.indexOf(node);
      for (let i = index + 1; i < siblings.length; i++) {
        if (siblings[i].nodeType === 1) return siblings[i];
      }
      return null;
    },

    appendChild(child) {
      child.parentNode = node;
      child.parentElement = node;
      node.children.push(child);
      return child;
    },
    removeChild(child) {
      node.children = node.children.filter((c) => c !== child);
    },
    replaceChild(newNode, oldNode) {
      node.replaced = { newNode, oldNode };
      newNode.parentNode = node;
      newNode.parentElement = node;
      node.children = node.children.map((c) => (c === oldNode ? newNode : c));
    },
    remove() {
      if (node.parentNode) node.parentNode.removeChild(node);
    },
    insertBefore(child, reference) {
      child.parentNode = node;
      child.parentElement = node;
      const index = node.children.indexOf(reference);
      node.children.splice(index < 0 ? node.children.length : index, 0, child);
      return child;
    },
    insertAdjacentElement(position, child) {
      const parent = node.parentNode;
      if (!parent) return null;
      child.parentNode = parent;
      child.parentElement = parent;
      const index = parent.children.indexOf(node);
      parent.children.splice(index + (position === "afterend" ? 1 : 0), 0, child);
      return child;
    },
    dispatchEvent(event) {
      for (const fn of node.listeners[event.type] || []) fn(event);
      return true;
    },

    setAttribute(name, value) {
      node.attrs[name] = value;
    },
    getAttribute(name) {
      return name in node.attrs ? node.attrs[name] : null;
    },
    removeAttribute(name) {
      delete node.attrs[name];
    },
    hasAttribute(name) {
      return name in node.attrs;
    },
    get dataset() {
      return { action: node.attrs["data-action"] };
    },

    addEventListener(event, fn) {
      (node.listeners[event] ||= []).push(fn);
    },

    // Walks ancestors for a tag selector ("pre", "ul, ol") or an attribute
    // selector ("[data-action]") — the two forms front/ actually uses.
    closest(selector) {
      const wantsAttr = selector.startsWith("[");
      const attr = wantsAttr ? selector.replace(/[[\]]/g, "") : null;
      const tags = wantsAttr
        ? []
        : selector.split(",").map((s) => s.trim().toUpperCase());
      let current = node;
      while (current) {
        if (wantsAttr ? attr in current.attrs : tags.includes(current.tagName)) {
          return current;
        }
        current = current.parentElement;
      }
      return null;
    },
    contains(other) {
      let current = other;
      while (current) {
        if (current === node) return true;
        current = current.parentElement;
      }
      return false;
    },

    // Enough of a selector engine for the one form the sources use on an
    // element: `:scope > ul, :scope > ol`, i.e. "a child of mine, of one of
    // these tags". Anything else still answers null rather than guessing.
    querySelector(selector) {
      return childMatching(node, selector);
    },
    querySelectorAll: () => [],
    focus() {},
    select() {},
    click() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }),
  };
  if (parent) parent.children.push(node);
  return node;
}

export function makeText(text) {
  return { nodeType: 3, textContent: text, children: [], parentElement: null };
}

export function walk(node, out = []) {
  out.push(node);
  for (const child of node.children) walk(child, out);
  return out;
}

// Runs a front/ source file in an isolated scope with the given globals, the
// way a <script> tag would. `tail` is appended so a test can reach inside and
// return something the file only holds locally.
export function loadSource(files, globals, tail = "") {
  const source = (Array.isArray(files) ? files : [files]).map(readFront).join("\n\n");
  const names = Object.keys(globals);
  return new Function(...names, source + "\n" + tail)(
    ...names.map((n) => globals[n]),
  );
}

// app.js hands this instance to configureMarkdownParser (markdown-parser.js),
// which registers the maths rule that keeps markdown-it's escapes out of an
// equation -- so a stub that is only a render function makes the load throw.
// Shared rather than written twice: two suites load app.js, and only one of them
// cares what was registered.
export function markdownitStub(inlineRules = [], renderRules = {}) {
  return () => ({
    render: (s) => s,
    inline: {
      ruler: {
        before: (anchor, name, rule) => inlineRules.push({ anchor, name, rule }),
        // markdown-parser.js swaps referenceAwareLink in over the built-in
        // "link" rule when app.js configures this instance; render is a
        // pass-through here regardless, so the swapped rule is never actually
        // invoked by anything in this stub.
        at: (name, rule) => inlineRules.push({ anchor: name, name, rule }),
      },
    },
    renderer: { rules: renderRules },
    utils: {
      escapeHtml: (s) =>
        s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"),
      normalizeReference: (s) => s.trim().replace(/\s+/g, " ").toLowerCase(),
    },
  });
}

// app.js defines globals the later modules use — `slugifyTitle` for every
// export filename, and the Turndown rules. Loading it for real rather than
// stubbing those keeps a test honest when app.js changes underneath it.
// markdown-parser.js comes first for the same reason index.html loads it first:
// app.js calls configureMarkdownParser at its own top level, and `mathSpan`
// stays reachable below because these share one scope the way <script> tags do.
// TurndownService is a recorder here: no suite needs conversion, only the rules.
// model.js is not loaded: a suite that wants the model loads it on its own.
//
// `legacy` loads legacy-storage.js after app.js as well, the way index.html
// does, for the suites that drive the old core's save path it now holds. Its
// conversion runs at load against the stub storage below, which holds nothing,
// so it converts nothing.
export function loadApp({ legacy = false } = {}) {
  const noop = () => {};
  const el = (tag = "div") => makeEl(tag);
  const rules = {};
  const opts = {};
  const opened = [];
  const scrolled = [];
  const root = makeEl("html");

  const inlineRules = [];
  const renderRules = {};
  // Mutable: a suite parks the caret somewhere before driving a handler.
  // removeAllRanges/addRange are no-ops here — a suite that cares where the
  // caret landed reads anchorNode/anchorOffset back off this same object,
  // which the fake range below writes on setStart rather than really moving
  // any selection.
  const selection = {
    anchorNode: null,
    anchorOffset: 0,
    removeAllRanges() {},
    addRange() {},
  };


  // Memoised per id, so a suite can reach the same #editor app.js bound its
  // listeners to rather than a fresh element each lookup.
  const byId = new Map();
  const getElementById = (id) => {
    if (!byId.has(id)) byId.set(id, makeEl("div"));
    return byId.get(id);
  };

  return loadSource(
    ["markdown-parser.js", "markdown-style.js", "app.js", ...(legacy ? ["legacy-storage.js"] : [])],
    {
      window: {
        markdownit: markdownitStub(inlineRules, renderRules),
        addEventListener: noop,
        matchMedia: () => ({ matches: false }),
        open: (url, target, features) => opened.push({ url, target, features }),
        scrollTo: (opts) => scrolled.push(opts),
        scrollY: 0,
        getSelection: () => selection,
      },
      // The sticky chrome an anchor jump has to clear. A number rather than
      // the two elements it is measured from: `chromeClearance` itself lives
      // in format-bar.js, which this scope does not load, and how it is
      // measured is the format-bar suite's question. What a suite here can
      // still check is the arithmetic around it — 69 of toolbar and 36 of tab
      // strip, the app's own heights.
      chromeClearance: () => 105,
      TurndownService: class {
        // Options are recorded, not honoured: the serialiser is a pass-through
        // here, so a suite can only assert what app.js asked for. The real
        // constructor exposes them back as `this.options`, which
        // adoptMarkdownStyle writes into on every document it adopts, so the
        // stub needs the same live object rather than just the external copy.
        constructor(options) {
          Object.assign(opts, options);
          this.options = opts;
        }
        addRule(name, rule) {
          rules[name] = rule;
        }
        turndown(html) {
          return html;
        }
      },
      document: {
        getElementById,
        createElement: el,
        addEventListener: noop,
        documentElement: root,
        querySelector: () => null,
        body: { appendChild: noop, removeChild: noop },
        createRange: () => ({ setStart: noop, collapse: noop }),
      },

      localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
      navigator: { clipboard: {}, platform: "MacIntel" },
      onToolbarAction: noop,
      toolbarButton: () => null,
      runToolbarAction: noop,
      Node: { ELEMENT_NODE: 1, TEXT_NODE: 3 },
      setTimeout: noop,
      clearTimeout: noop,
      console,
      __rules: rules,
      __inlineRules: inlineRules,
      __renderRules: renderRules,
      __opts: opts,
      __opened: opened,
      __scrolled: scrolled,
      __selection: selection,
      __root: root,
      __byId: byId,
    },
    "; return { rules: __rules, inlineRules: __inlineRules," +
      " renderRules: __renderRules, mathSpan, options: __opts, opened: __opened," +
      " scrolled: __scrolled, selection: __selection," +
      " documentElement: __root, byId: __byId," +
      " htmlFragmentToMarkdown, anchorSlug, headingAnchors, openExternalLink, normaliseLinkHref," +
      " slugifyTitle, encodeEmbeddedMarkdown, decodeEmbeddedMarkdown, sniffMarkdownStyle," +
      " adoptMarkdownStyle, markdownStyleAdopt, normaliseNbsp, isGhostElement" +
      (legacy
        ? ", legacyHtmlToMarkdown, legacyConvertDocument, isBlankContent," +
          " scanReferenceDefinitions, normalizeReferenceLabel, appendReferenceDefinitions," +
          " legacyState: () => ({ source: legacySource, references: legacyReferenceDefinitions })," +
          " converting: (on) => { legacyConverting = on; }"
        : "") +
      " };",
  );
}

// The model, stood in for, for the suites that boot app.js and file-api.js
// without a parser: `tabs`, `file-path` and `export-variant`. Since stage 4's
// slice 4 every document goes into the model, and the real one needs markdown-it
// and an HTML parser this stub does not have. What can be asked of it honestly
// is which path a document takes -- a parked model comes back without a parse,
// a tab never shown is parsed once from its stored markdown, a save writes what
// the model holds -- and the render itself is the `model` suite's and the
// browser's.
//
// Markdown and HTML are the same string here: a document loaded from `x` shows
// `x` in the editor, and writes `x` back.
//
// The document on screen is the model's document: `current` is the object the
// model last rendered, and its html is read from the editor when it is asked
// for, so a check that writes innerHTML is an edit the model has heard of.
// That is the invariant the real core keeps, and the reason the stub reads the
// screen rather than keeping its own copy.
//
// Counted, not just answered: `parses` is every time markdown became a document,
// and a parked tab coming back must not add one.
export function fakeModelCore(editor) {
  // A session always has a document on screen, so the stand-in starts with one
  // rather than none. It is not counted as a parse: nothing was parsed, the
  // boot simply began with an empty document, as the real one does.
  const core = { parses: 0, renders: 0, seq: 1, current: { id: 1, html: "" } };
  const snapshot = () => (core.current ? { ...core.current, html: editor.innerHTML } : null);
  core.scope = {
    modelCurrentDocument: () => snapshot(),
    modelParkDocument: () => {
      const doc = snapshot();
      core.current = null;
      return doc;
    },
    modelLoad: (root, markdown) => {
      core.parses += 1;
      core.current = { id: ++core.seq, html: markdown };
      root.innerHTML = markdown;
      return core.current;
    },
    modelRestoreDocument: (root, doc) => {
      core.renders += 1;
      core.current = doc;
      root.innerHTML = doc.html;
      return doc;
    },
    modelForkDocument: (doc) => ({ ...doc }),
    modelDocumentMarkdown: (doc) => doc.html,
    modelReadSelection: () => null,
    modelRecordSelection: () => null,
    modelResolveSelection: () => null,
    // The verify flag app.js's write check reads; off, as the real core's is
    // until a harness turns it on.
    modelVerifyEnabled: false,
    // The save warning's walk, at a pause: a document whose markdown is its
    // html writes back as itself, so nothing ever differs here.
    modelWriteFirstDifference: () => null,
  };
  return core;
}

// ── A document the model can render into ────────────────────────────────────
//
// `makeEl` above keeps HTML as a string, which is all the suites built on it
// need. The write check's fuzz (tasks/write-read-back-check.md, stage 3) runs
// the real model and the real input layer, and the model renders through
// `insertAdjacentHTML`, maps the caret through text nodes, and places a
// selection with a Range. So this is a second, separate stand-in: a node tree,
// a parser for the HTML markdown-it writes with `html` off, and a Range and a
// Selection. It is no browser. It has no layout, no editing engine and no
// events of its own, and the parser refuses anything markdown-it does not
// write rather than guessing at it — a suite failing on a refusal has met a
// shape to add here, not a shape to work around.

const VOID_TAGS = new Set(["br", "hr", "img", "input", "wbr", "col"]);
const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(text) {
  return text.replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, (whole, name) => {
    if (name[0] === "#") {
      const code = name[1] === "x" || name[1] === "X" ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return String.fromCodePoint(code);
    }
    if (name in ENTITIES) return ENTITIES[name];
    throw new Error(`dom stand-in: unknown entity ${whole}`);
  });
}

const escapeText = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/ /g, "&nbsp;");
const escapeAttr = (text) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;");

// One simple selector: `tag`, `[attr]`, `[attr="value"]`, or a tag with any
// of those after it. A comma joins several. Anything else is refused.
function compileSelector(selector) {
  const alternatives = String(selector).split(",").map((part) => part.trim());
  const tests = alternatives.map((part) => {
    const match = /^([a-z][a-z0-9-]*)?((?:\[[a-z-]+(?:="[^"]*")?\])*)$/i.exec(part);
    if (!match || (!match[1] && !match[2])) throw new Error(`dom stand-in: selector not supported: ${part}`);
    const tag = match[1] ? match[1].toUpperCase() : null;
    const attrs = [...match[2].matchAll(/\[([a-z-]+)(?:="([^"]*)")?\]/gi)].map((m) => [m[1], m[2]]);
    return (el) => el.nodeType === 1 && (!tag || el.tagName === tag) &&
      attrs.every(([name, value]) => el.hasAttribute(name) && (value === undefined || el.getAttribute(name) === value));
  });
  return (el) => tests.some((test) => test(el));
}

class StandInNode {
  constructor(doc, nodeType) {
    this.ownerDocument = doc;
    this.nodeType = nodeType;
    this.parentNode = null;
    this.childNodes = [];
  }
  get parentElement() { return this.parentNode && this.parentNode.nodeType === 1 ? this.parentNode : null; }
  get firstChild() { return this.childNodes[0] || null; }
  get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
  get nextSibling() {
    if (!this.parentNode) return null;
    const siblings = this.parentNode.childNodes;
    return siblings[siblings.indexOf(this) + 1] || null;
  }
  get previousSibling() {
    if (!this.parentNode) return null;
    const siblings = this.parentNode.childNodes;
    return siblings[siblings.indexOf(this) - 1] || null;
  }
  get isConnected() {
    let node = this;
    while (node.parentNode) node = node.parentNode;
    return node === this.ownerDocument;
  }
  contains(other) {
    for (let node = other; node; node = node.parentNode) if (node === this) return true;
    return false;
  }
  appendChild(child) { return this.insertBefore(child, null); }
  insertBefore(child, reference) {
    if (child.nodeType === 11) {
      for (const node of [...child.childNodes]) this.insertBefore(node, reference);
      return child;
    }
    if (child.parentNode) child.parentNode.removeChild(child);
    const index = reference ? this.childNodes.indexOf(reference) : -1;
    if (reference && index < 0) throw new Error("dom stand-in: insertBefore with a reference that is not a child");
    this.childNodes.splice(index < 0 ? this.childNodes.length : index, 0, child);
    child.parentNode = this;
    return child;
  }
  removeChild(child) {
    const index = this.childNodes.indexOf(child);
    if (index < 0) throw new Error("dom stand-in: removeChild of a node that is not a child");
    this.childNodes.splice(index, 1);
    child.parentNode = null;
    this.ownerDocument._removed(this, index, child);
    return child;
  }
  replaceChildren(...nodes) {
    for (const child of [...this.childNodes]) this.removeChild(child);
    for (const node of nodes) this.appendChild(typeof node === "string" ? this.ownerDocument.createTextNode(node) : node);
  }
  remove() { if (this.parentNode) this.parentNode.removeChild(this); }
  before(...nodes) {
    for (const node of nodes) this.parentNode.insertBefore(typeof node === "string" ? this.ownerDocument.createTextNode(node) : node, this);
  }
  after(...nodes) {
    let reference = this.nextSibling;
    for (const node of nodes) this.parentNode.insertBefore(typeof node === "string" ? this.ownerDocument.createTextNode(node) : node, reference);
  }
  replaceWith(...nodes) {
    const parent = this.parentNode;
    const reference = this.nextSibling;
    parent.removeChild(this);
    for (const node of nodes) parent.insertBefore(typeof node === "string" ? this.ownerDocument.createTextNode(node) : node, reference);
  }
  get textContent() { return this.childNodes.map((child) => child.textContent).join(""); }
  set textContent(value) {
    this.replaceChildren();
    if (value) this.appendChild(this.ownerDocument.createTextNode(String(value)));
  }
}

class StandInText extends StandInNode {
  constructor(doc, data) {
    super(doc, 3);
    this.data = String(data);
  }
  get nodeName() { return "#text"; }
  get textContent() { return this.data; }
  set textContent(value) { this.data = String(value); }
  get nodeValue() { return this.data; }
  set nodeValue(value) { this.data = String(value); }
  get length() { return this.data.length; }
  cloneNode() { return this.ownerDocument.createTextNode(this.data); }
}

class StandInElement extends StandInNode {
  constructor(doc, tag) {
    super(doc, 1);
    this.tagName = tag.toUpperCase();
    this.attributes = new Map();
    this.listeners = {};
    this.style = {};
    const el = this;
    this.classList = {
      add: (...names) => el.setAttribute("class", [...new Set([...(el.getAttribute("class") || "").split(/\s+/).filter(Boolean), ...names])].join(" ")),
      remove: (...names) => el.setAttribute("class", (el.getAttribute("class") || "").split(/\s+/).filter((n) => n && !names.includes(n)).join(" ")),
      contains: (name) => (el.getAttribute("class") || "").split(/\s+/).includes(name),
    };
  }
  get nodeName() { return this.tagName; }
  get children() { return this.childNodes.filter((child) => child.nodeType === 1); }
  get firstElementChild() { return this.children[0] || null; }
  get lastElementChild() { const all = this.children; return all[all.length - 1] || null; }
  get id() { return this.getAttribute("id") || ""; }
  get className() { return this.getAttribute("class") || ""; }
  get dataset() {
    const out = {};
    for (const [name, value] of this.attributes) {
      if (name.startsWith("data-")) out[name.slice(5).replace(/-([a-z])/g, (_, c) => c.toUpperCase())] = value;
    }
    return out;
  }
  getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  hasAttribute(name) { return this.attributes.has(name); }
  removeAttribute(name) { this.attributes.delete(name); }
  matches(selector) { return compileSelector(selector)(this); }
  closest(selector) {
    const test = compileSelector(selector);
    for (let node = this; node && node.nodeType === 1; node = node.parentNode) if (test(node)) return node;
    return null;
  }
  querySelectorAll(selector) {
    const test = compileSelector(selector);
    const out = [];
    (function walk(node) {
      for (const child of node.childNodes) {
        if (child.nodeType !== 1) continue;
        if (test(child)) out.push(child);
        walk(child);
      }
    })(this);
    return out;
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
  get innerHTML() { return this.childNodes.map(serialise).join(""); }
  set innerHTML(html) {
    this.replaceChildren();
    for (const node of parseHtml(this.ownerDocument, html)) this.appendChild(node);
  }
  get outerHTML() { return serialise(this); }
  insertAdjacentHTML(position, html) {
    const nodes = parseHtml(this.ownerDocument, html);
    if (position === "beforeend") for (const node of nodes) this.appendChild(node);
    else if (position === "afterbegin") { const first = this.firstChild; for (const node of nodes) this.insertBefore(node, first); }
    else if (position === "beforebegin") for (const node of nodes) this.parentNode.insertBefore(node, this);
    else if (position === "afterend") { const next = this.nextSibling; for (const node of nodes) this.parentNode.insertBefore(node, next); }
    else throw new Error(`dom stand-in: insertAdjacentHTML ${position}`);
  }
  cloneNode(deep = false) {
    const copy = this.ownerDocument.createElement(this.tagName.toLowerCase());
    for (const [name, value] of this.attributes) copy.setAttribute(name, value);
    if (deep) for (const child of this.childNodes) copy.appendChild(child.cloneNode(true));
    return copy;
  }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener(type, fn) { this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== fn); }
  dispatchEvent(event) {
    if (!event.target) event.target = this;
    for (const fn of [...(this.listeners[event.type] || [])]) fn(event);
    return !event.defaultPrevented;
  }
  focus() {}
  blur() {}
  getBoundingClientRect() { return { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0, x: 0, y: 0 }; }
  getClientRects() { return []; }
}

function serialise(node) {
  if (node.nodeType === 3) return escapeText(node.data);
  const tag = node.tagName.toLowerCase();
  const attrs = [...node.attributes].map(([name, value]) => ` ${name}="${escapeAttr(value)}"`).join("");
  if (VOID_TAGS.has(tag)) return `<${tag}${attrs}>`;
  return `<${tag}${attrs}>${node.childNodes.map(serialise).join("")}</${tag}>`;
}

// The HTML markdown-it writes with `html` off: well-formed, every element
// closed in order, attributes double-quoted, text escaped. A stray `<` in
// text would have been escaped by the renderer, so meeting one is a refusal.
function parseHtml(doc, html) {
  const top = [];
  const stack = [];
  const add = (node) => (stack.length ? stack[stack.length - 1].appendChild(node) : top.push(node));
  const tagRe = /<(\/?)([a-z][a-z0-9-]*)((?:\s+[a-z][a-z0-9-]*(?:="[^"]*")?)*)\s*(\/?)>/gy;
  let at = 0;
  while (at < html.length) {
    const lt = html.indexOf("<", at);
    const end = lt < 0 ? html.length : lt;
    if (end > at) add(doc.createTextNode(decodeEntities(html.slice(at, end))));
    if (lt < 0) break;
    tagRe.lastIndex = lt;
    const m = tagRe.exec(html);
    if (!m) throw new Error(`dom stand-in: cannot parse HTML at ${JSON.stringify(html.slice(lt, lt + 40))}`);
    const [whole, closing, name, attrText] = m;
    const tag = name.toLowerCase();
    if (closing) {
      const open = stack.pop();
      if (!open || open.tagName.toLowerCase() !== tag) throw new Error(`dom stand-in: </${tag}> closes ${open ? open.tagName : "nothing"}`);
    } else {
      const el = doc.createElement(tag);
      for (const a of attrText.matchAll(/([a-z][a-z0-9-]*)(?:="([^"]*)")?/gi)) el.setAttribute(a[1], decodeEntities(a[2] ?? ""));
      add(el);
      if (!VOID_TAGS.has(tag) && !m[4]) stack.push(el);
    }
    at = lt + whole.length;
  }
  if (stack.length) throw new Error(`dom stand-in: <${stack[stack.length - 1].tagName.toLowerCase()}> never closed`);
  return top;
}

class StandInRange {
  constructor(doc) {
    this.ownerDocument = doc;
    this.startContainer = doc;
    this.startOffset = 0;
    this.endContainer = doc;
    this.endOffset = 0;
  }
  get collapsed() { return this.startContainer === this.endContainer && this.startOffset === this.endOffset; }
  setStart(node, offset) { this.startContainer = node; this.startOffset = offset; }
  setEnd(node, offset) { this.endContainer = node; this.endOffset = offset; }
  setStartBefore(node) { this.setStart(node.parentNode, node.parentNode.childNodes.indexOf(node)); }
  setStartAfter(node) { this.setStart(node.parentNode, node.parentNode.childNodes.indexOf(node) + 1); }
  setEndBefore(node) { this.setEnd(node.parentNode, node.parentNode.childNodes.indexOf(node)); }
  setEndAfter(node) { this.setEnd(node.parentNode, node.parentNode.childNodes.indexOf(node) + 1); }
  collapse(toStart = false) {
    if (toStart) this.setEnd(this.startContainer, this.startOffset);
    else this.setStart(this.endContainer, this.endOffset);
  }
  selectNodeContents(node) {
    this.setStart(node, 0);
    this.setEnd(node, node.nodeType === 3 ? node.data.length : node.childNodes.length);
  }
  get commonAncestorContainer() {
    for (let node = this.startContainer; node; node = node.parentNode) if (node.contains(this.endContainer)) return node;
    return this.ownerDocument;
  }
  cloneRange() {
    const copy = new StandInRange(this.ownerDocument);
    copy.setStart(this.startContainer, this.startOffset);
    copy.setEnd(this.endContainer, this.endOffset);
    return copy;
  }
}

class StandInSelection {
  constructor() { this.ranges = []; }
  get rangeCount() { return this.ranges.length; }
  getRangeAt(i) { return this.ranges[i]; }
  addRange(range) { this.ranges = [range]; }
  removeAllRanges() { this.ranges = []; }
  get anchorNode() { return this.ranges[0] ? this.ranges[0].startContainer : null; }
  get anchorOffset() { return this.ranges[0] ? this.ranges[0].startOffset : 0; }
  get focusNode() { return this.ranges[0] ? this.ranges[0].endContainer : null; }
  get focusOffset() { return this.ranges[0] ? this.ranges[0].endOffset : 0; }
  get isCollapsed() { return !this.ranges[0] || this.ranges[0].collapsed; }
  setBaseAndExtent(anchor, anchorOffset, focus, focusOffset) {
    const range = new StandInRange(this.ranges[0] ? this.ranges[0].ownerDocument : anchor.ownerDocument);
    range.setStart(anchor, anchorOffset);
    range.setEnd(focus, focusOffset);
    this.ranges = [range];
  }
  collapse(node, offset = 0) { this.setBaseAndExtent(node, offset, node, offset); }
}

class StandInDocument extends StandInNode {
  constructor() {
    super(null, 9);
    this.ownerDocument = null;
    this.listeners = {};
    this.selection = new StandInSelection();
    const doc = this;
    this.defaultView = { getSelection: () => doc.selection };
    // What a drop asks the engine: the position under the pointer. A fuzz
    // that drops somewhere sets this to answer with that position.
    this.pointAt = null;
    this.body = this.createElement("body");
    this.appendChild(this.body);
  }
  createElement(tag) { return new StandInElement(this, tag); }
  createTextNode(data) { return new StandInText(this, data); }
  createDocumentFragment() { const f = new StandInNode(this, 11); return f; }
  createRange() { return new StandInRange(this); }
  getSelection() { return this.selection; }
  addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
  removeEventListener() {}
  dispatchEvent(event) { for (const fn of this.listeners[event.type] || []) fn(event); return true; }
  caretPositionFromPoint() { return this.pointAt; }
  // A node taken out of the tree leaves the selection where the spec puts it:
  // a boundary inside the removed node moves to the parent at its index.
  _removed(parent, index, child) {
    for (const range of this.selection.ranges) {
      for (const end of ["start", "end"]) {
        if (child.contains(range[`${end}Container`])) {
          range[`${end}Container`] = parent;
          range[`${end}Offset`] = index;
        }
      }
    }
  }
  createTreeWalker(root, whatToShow = 0xFFFFFFFF) {
    const nodes = [];
    (function walk(node) {
      for (const child of node.childNodes) {
        const shown = child.nodeType === 3 ? (whatToShow & 4) : child.nodeType === 1 ? (whatToShow & 1) : 0;
        if (shown) nodes.push(child);
        walk(child);
      }
    })(root);
    let i = -1;
    return {
      root,
      get currentNode() { return i < 0 ? root : nodes[i]; },
      nextNode() { i += 1; return nodes[i] || null; },
    };
  }
}

export function makeDocument() {
  return new StandInDocument();
}
