// The per-tab state boundaries. A tab is a whole document, so every
// module that owns part of one exposes its own park/adopt pair and a swap moves
// all of them at once -- the shape undo.js already had.
//
// What is under test here is not that a tab bar works: there is no tab bar yet.
// It is that parking a document and adopting it back is lossless, that adopting
// nothing is a blank document rather than a half-cleared one, and that the two
// pieces of shared state which do not live in the module that names them -- the
// toolbar label, and Turndown's own options -- follow the swap. Both of those
// fail silently: a stale label points Ctrl+S at a filename, and a stale bullet
// marker writes the wrong list style into the next file saved.
//
// Stage 4 adds the list operations, and with them the one thing this suite could
// not fake: undo.js is now loaded for real rather than stubbed, because what is
// under test is an ordering -- content, then history, then the file state whose
// savepoint is an id inside that history -- and a stub of undoPark/undoAdopt
// would agree with any order at all.
//
// toolbar.js, markdown-style.js, app.js, undo.js and file-api.js load
// concatenated into one scope, the way the page runs them.

import { fakeModelCore, loadSource, makeEl, markdownitStub, readFront, walk } from "./dom.mjs";

const HOME = "/home/x";

const DIALOG_IDS = [
  "formatBar", "fileInput", "fileDialog", "dialogTitle", "dialogClose",
  "dialogPathBar", "dialogEntries", "dialogSaveRow", "dialogFilename",
  "dialogSaveCancel", "dialogSaveConfirm",
];

// `withTabs` decides whether tabs.js is in the bundle, which is the difference
// between the app and an exported document -- and between this suite and the
// file-path one, which boots the same modules without it and must keep reading
// and writing the flat key names.
//
// `seed` fills the store with flat keys the way a session from before tabs
// existed left them. `refuse` and `swallow` are the two ways a localStorage
// write fails: throwing, and the quieter one where setItem reports success and
// stores nothing.
// `hold` is a deferred the file reads await, so a test can stand inside an
// operation's own await window and ask whether a switch is allowed there.
// `fakeTimers` replaces setTimeout with a queue the test drains itself, which is
// the only way to see that flushing the autosave cancels the debounce rather
// than racing it.
function boot({ withTabs = false, seed = {}, refuse = [], swallow = [],
  quiet = false, hold = null, disk = new Map(), fakeTimers = false,
  failLoad = null, answers = [], entries = [], flatUnconverted = false,
  holdWrite = null, modifiedAt = new Map(), onAsk = null, onRead = null,
  writeDiffers = false } = {}) {
  const store = new Map();
  for (const [key, value] of Object.entries(seed)) store.set(key, value);
  // Every localStorage write, in order. Park and adopt must add none of their
  // own: which key a tab's state is persisted under belongs to whoever owns the
  // tab list, not to the modules the state lives in.
  const writes = [];
  const listeners = {};
  // Where the view and the caret were put, for the one operation that resets
  // both: New. WebKit resets neither by itself.
  const scrolls = [];
  const carets = [];

  const timers = new Map();
  let timerId = 0;
  // Every question put to the user, in order, and every notice.
  const asked = [];
  const notices = [];
  // The busy cover, stood in for: whether one is up, and every message it was
  // given, so a check can ask whether it was up when something happened.
  const cover = { up: 0, messages: [] };

  // .container, not .toolbar, is what getElementById walks below: the tab
  // bar toolbar.js builds is a sibling of .toolbar since stage 3 of the
  // redesign (TODO 4.9), not a descendant, so a stub that only ever walked
  // .toolbar would never find it.
  const container = makeEl();
  container.className = "container";
  const toolbar = makeEl();
  toolbar.className = "toolbar";
  container.appendChild(toolbar);
  const extra = new Map([["editor", makeEl()]]);
  extra.get("editor").id = "editor";
  for (const id of DIALOG_IDS) extra.set(id, makeEl());
  // The model, stood in for: see fakeModelCore. Built here because it reads the
  // editor, which is what makes its document the screen. Always, since stage
  // 4's slice 4: there is no core without one, and the real one needs a parser
  // and an HTML parser this stub does not have.
  const model = fakeModelCore(extra.get("editor"));
  // A parse that throws, for the one case that needs an operation to throw out
  // of itself. It was MathJax's render until stage 4's slice 5, when the
  // renderer stopped being something a load awaits.
  // A document whose save would not read back as shown, for the reminder at
  // Save: the walk names a first leaf, whatever the document holds.
  if (writeDiffers) {
    model.scope.modelWriteFirstDifference = () => {
      const want = { id: 7, chain: "", kind: "paragraph", text: "the differing words", key: "" };
      return { index: 0, want, got: null, records: [want] };
    };
  }
  if (failLoad) {
    const load = model.scope.modelLoad;
    model.scope.modelLoad = (root, markdown) => {
      if (markdown === failLoad) throw new Error("the parser blew up");
      return load(root, markdown);
    };
  }

  const document = {
    createElement: (t) => makeEl(t),
    getElementById: (id) =>
      extra.get(id) ?? walk(container).find((n) => n.id === id) ?? null,
    querySelector: (sel) => {
      if (sel === ".toolbar") return toolbar;
      if (sel === ".container") return container;
      const m = sel.match(/\[data-(action|menu)="([a-z-]+)"\]/);
      return m
        ? walk(toolbar).find((n) => n.attrs[`data-${m[1]}`] === m[2]) ?? null
        : null;
    },
    hidden: false,
    // The arrows are scoped to focus being in the bar, so a suite driving them
    // has to be able to say where focus is.
    activeElement: null,
    addEventListener(event, fn) {
      (listeners[event] ||= []).push(fn);
    },
    body: makeEl(),
    head: makeEl(),
    documentElement: makeEl(),
    createRange: () => {
      const range = { collapsed: false };
      range.setStart = (node, offset) => { range.node = node; range.offset = offset; };
      range.collapse = () => { range.collapsed = true; };
      range.selectNodeContents = () => {};
      return range;
    },
  };

  // model.js is left out of the bundle rather than loaded and overridden: its
  // function declarations would shadow anything passed in with the same name,
  // the same arrangement undo.test.mjs makes.
  const files = [
    "toolbar.js", "markdown-parser.js", "markdown-style.js",
    "app.js", "undo.js", ...(withTabs ? ["tabs.js"] : []), "file-api.js",
  ];
  const api = loadSource(
    files,
    {
      ...model.scope,
      // legacy-storage.js's answer, which this suite does not load. Present only
      // when a case asks, so every other case boots as a converted browser does.
      ...(flatUnconverted ? { legacyFlatUnconverted: () => true } : {}),
      document,
      localStorage: {
        getItem: (k) => (store.has(k) ? store.get(k) : null),
        setItem: (k, v) => {
          writes.push(k);
          if (refuse.includes(k)) throw new Error("QuotaExceededError");
          if (swallow.includes(k)) return;
          store.set(k, v);
        },
        removeItem: (k) => {
          writes.push(k);
          store.delete(k);
        },
      },
      window: {
        addEventListener(event, fn) {
          (listeners[event] ||= []).push(fn);
        },
        matchMedia: () => ({ matches: false }),
        markdownit: markdownitStub(),
        // No range: undo.js stores a caret offset when there is one and null
        // when there is not, and every check here is about which document is on
        // screen rather than where the caret landed in it.
        getSelection: () => ({ rangeCount: 0, removeAllRanges() {}, addRange: (r) => carets.push(r) }),
        scrollTo: (x, y) => scrolls.push([x, y]),
      },
      navigator: { clipboard: {} },
      fetch: async (url, opts) => {
        if (opts && opts.method === "POST") {
          // A write that is still in flight when the screen moves on, which is
          // the case a save has to finish correctly. Held by a deferred, as the
          // reads are.
          if (holdWrite) await holdWrite.promise;
          const body = JSON.parse(opts.body);
          disk.set(body.path, body.content);
          return {
            ok: true,
            json: async () => ({ path: body.path, modified: "2026-09-07T12:00:00.000Z" }),
          };
        }
        if (url.startsWith("/api/file")) {
          if (hold) await hold.promise;
          const filePath = decodeURIComponent(url.match(/path=([^&]*)/)[1]);
          if (onRead) onRead(filePath, cover);
          if (!disk.has(filePath)) {
            return { ok: false, json: async () => ({ error: "File not found" }) };
          }
          return {
            ok: true,
            json: async () => ({
              path: filePath,
              content: disk.get(filePath),
              modified: modifiedAt.get(filePath) ?? "2026-09-07T10:00:00.000Z",
            }),
          };
        }
        if (url.startsWith("/api/browse")) {
          return { ok: true, json: async () => ({ path: HOME, parent: null, entries }) };
        }
        return { ok: true, json: async () => ({ home: HOME }), text: async () => "" };
      },
      TurndownService: class {
        options = {};
        addRule() {}
        turndown(h) {
          return h;
        }
      },
      notify: (message) => { notices.push(message); return Object.assign(() => {}, { update() {} }); },
      busy: (message) => {
        cover.up += 1;
        cover.messages.push(message);
        let open = true;
        return {
          update: (next) => cover.messages.push(next),
          done: () => {
            if (open) cover.up -= 1;
            open = false;
          },
        };
      },
      // A queue rather than a fixed answer: closing a dirty tab asks
      // confirmDiscard's three-way question, and what the close does next turns
      // on which of the three came back.
      ask: (message, options) => {
        asked.push({ message, title: options && options.title });
        if (onAsk) onAsk(cover);
        return Promise.resolve(answers.length ? answers.shift() : "cancel");
      },
      // The deliberate-failure cases warn on purpose. Left unmuted they print
      // into the run output, where an expected warning reads exactly like a
      // suite going wrong.
      console: quiet ? { ...console, warn() {}, error() {} } : console,
      setTimeout: fakeTimers
        ? (fn) => {
          timerId += 1;
          timers.set(timerId, fn);
          return timerId;
        }
        : setTimeout,
      clearTimeout: fakeTimers ? (id) => timers.delete(id) : clearTimeout,
      URL: globalThis.URL,
      Blob: class {},
      Date,
      // undo.js raises one when it applies a snapshot, so autosave, the dirty
      // flag and the outline all hear an undo the way they hear a keystroke.
      Event,
    },
    "; const out = { filePark, fileAdopt, markdownStylePark, markdownStyleAdopt," +
      " adoptMarkdownStyle," +
      " fileState: () => ({ currentFilePath, isDirty, fileMtime, diskChanged," +
      "   cleanPosition, dialogDir })," +
      " setFileState: (o) => { currentFilePath = o.currentFilePath;" +
      "   isDirty = o.isDirty; fileMtime = o.fileMtime;" +
      "   diskChanged = o.diskChanged; cleanPosition = o.cleanPosition;" +
      "   dialogDir = o.dialogDir; renderCurrentFile(); }," +
      " mdState: () => ({ style: markdownStyle })," +
      " turndownOptions: () => turndownService.options," +

      " documentKey, flushAutosave, editor, markClean," +
      " openFile, reloadFile, saveFile, saveFileAs, saveCurrentOrPrompt," +
      " showOpenDialog, closeDialog, checkDiskChanged," +
      " fileOperationInFlight, operationCount: () => fileOperations," +
      " setOperations: (n) => { fileOperations = n; }," +
      " undo, undoReset, undoDepth: () => history.undoStack.length," +
      " runToolbarAction," +
      (withTabs
        // Read as functions rather than captured once: every stage-4 check is
        // about what the list looks like *after* an operation moved it.
        ? // Read off the bar rather than out of a variable: the tab is the only
          // thing on screen saying which file Ctrl+S writes to, and stage 5
          // moved that sentence from a label's textContent to a tab's
          // aria-label.
          " label: () => { const t = tabBar.children.find((c) =>" +
          "     c.attrs[\"aria-selected\"] === \"true\");" +
          "   return t ? t.attrs[\"aria-label\"] : null; }," +
          " bar: () => tabBar, renderTabBar, requestCloseTab, tabDotState," +
          " switchByOffset, switchByNumber," +
          " tabIds: () => openTabs.map((tab) => tab.id)," +
          " activeTab: () => activeTabId," +
          " tabRecord: (id) => openTabs.find((tab) => tab.id === id)," +
          " tabsSwitchAllowed, newTab, switchToTab, closeTab, tabsBackgroundDirty, reloadAllTabs," +
          " checkBackgroundDiskChanged"
        : "") +
      " }; return out;",
  );

  // `store`, `writes` and the fake timer queue belong to this harness rather
  // than to the loaded scope, so they are merged in here instead of reached for
  // from the tail.
  return {
    ...api,
    store,
    writes,
    scrolls,
    carets,
    disk,
    model,
    pendingTimers: () => timers.size,
    fireInput: () => {
      for (const fn of api.editor.listeners.input || []) fn({});
    },
    // What a keystroke looks like from the outside: mutate, then announce it,
    // which is the order a browser does it in and the order undo.js assumes.
    type: (text) => {
      api.editor.innerHTML = api.editor.innerHTML.replace("</p>", text + "</p>");
      for (const fn of api.editor.listeners.input || []) fn({ inputType: "insertText" });
    },
    fireWindow: (event, arg) => {
      for (const fn of listeners[event] || []) fn(arg);
    },
    asked,
    notices,
    cover,
    // A click on a file in the open dialog. The name is in a child span, and
    // the stub's innerHTML = "" does not empty `children`, so rows pile up
    // across showings -- hence the last match.
    pick: async (name) => {
      const row = extra.get("dialogEntries").children
        .filter((n) => (n.children || []).some((c) => c.textContent === name))
        .at(-1);
      if (!row) throw new Error(`no dialog row for ${name}`);
      await row.listeners.click[0]();
    },
    // What a click on the bar looks like: the listener is delegated onto the
    // strip and reads event.target, so the target is the thing under the mouse
    // rather than the thing the handler acts on.
    clickBar: (target) => {
      let stopped = false;
      for (const fn of api.bar().listeners.click || []) {
        fn({ target, stopPropagation: () => { stopped = true; } });
      }
      return stopped;
    },
    focusElement: (element) => {
      document.activeElement = element;
    },
    fireKey: (init) => {
      let prevented = false;
      for (const fn of listeners.keydown || []) {
        fn({ preventDefault: () => { prevented = true; }, ...init });
      }
      return prevented;
    },
  };
}

const TAB_A = {
  currentFilePath: "/home/x/notes/plan.md",
  isDirty: true,
  fileMtime: "2026-09-07T10:00:00.000Z",
  diskChanged: true,
  cleanPosition: 7,
  dialogDir: "/home/x/notes",
};

const TAB_B = {
  currentFilePath: "/home/x/other/log.md",
  isDirty: false,
  fileMtime: "2026-09-07T11:00:00.000Z",
  diskChanged: false,
  cleanPosition: 7,
  dialogDir: "/home/x/other",
};

const BLANK = {
  currentFilePath: null,
  isDirty: false,
  fileMtime: null,
  diskChanged: false,
  cleanPosition: null,
  dialogDir: null,
};

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

export default async function run(check) {
  // --- file-api.js -------------------------------------------------------

  {
    const app = boot();
    app.setFileState(TAB_A);
    const parked = app.filePark();

    check("filePark returns the state it found", same(parked, TAB_A));
    check("filePark leaves the module blank", same(app.fileState(), BLANK));
  }

  {
    const app = boot();
    app.setFileState(TAB_A);
    app.filePark();
    app.fileAdopt(TAB_A);
    check("fileAdopt restores every field", same(app.fileState(), TAB_A));
  }

  {
    const app = boot();
    app.setFileState(TAB_A);
    app.fileAdopt(null);
    check("fileAdopt(null) is a document with no file", same(app.fileState(), BLANK));
  }

  // The whole point of the pair: two documents held at once, neither leaking
  // into the other. TAB_A and TAB_B deliberately share a cleanPosition of 7 --
  // undo.js mints ids from zero inside each history bundle, so equal ids across
  // two tabs is the normal case rather than a contrived one, and a swap that
  // carried one tab's savepoint into the other would report a dirty document
  // clean.
  {
    const app = boot();
    app.setFileState(TAB_A);
    const a = app.filePark();
    app.fileAdopt(TAB_B);
    const b = app.filePark();
    app.fileAdopt(a);

    check("a parked document comes back whole after another was adopted",
      same(app.fileState(), TAB_A));
    check("the other document is still intact in its own bundle", same(b, TAB_B));
  }

  // The tab is the only thing on screen that says which file Ctrl+S writes to,
  // and it lives in tabs.js rather than in the module holding the path — so an
  // adopt that moved the path without redrawing would leave the bar naming a
  // document nobody is editing.
  {
    const app = boot({ withTabs: true });
    app.fileAdopt(TAB_A);
    check("adopting renders the incoming file's label",
      app.label() === "plan.md (edited, disk changed)");
    app.fileAdopt(null);
    check("adopting nothing leaves an untitled tab rather than a nameless one",
      app.label() === "Untitled");
  }

  {
    const app = boot();
    app.setFileState(TAB_A);
    const before = app.writes.length;
    const parked = app.filePark();
    app.fileAdopt(parked);
    check("neither park nor adopt writes to storage", app.writes.length === before);
  }

  // --- app.js ------------------------------------------------------------

  // A document whose markdown was read: sniffed conventions, an indexed block,
  // and the Turndown options that go with them. Both `+` and `*emphasis*` are
  // away from Turndown's own defaults (`*` and `_`), so a stale option shows up
  // as a wrong value rather than coinciding with the right one.
  const SOURCE = "+   one\n+   two\n\n*emphasis* in a paragraph.\n";

  {
    const app = boot();
    app.adoptMarkdownStyle(SOURCE, false);
    const live = app.mdState();
    const parked = app.markdownStylePark();

    check("markdownStylePark returns the style it found", parked.style === live.style);
    check("markdownStylePark leaves the defaults behind",
      app.mdState().style !== live.style && app.mdState().style.bulletListMarker === "*");
    check("markdownStylePark restores Turndown's own bullet marker",
      app.turndownOptions().bulletListMarker === "*");
  }

  {
    const app = boot();
    app.adoptMarkdownStyle(SOURCE, false);
    const parked = app.markdownStylePark();
    app.markdownStyleAdopt(parked);
    const back = app.mdState();

    check("markdownStyleAdopt restores the sniffed style",
      back.style === parked.style);
    // The failure this exists for: one shared Turndown instance converts for
    // every tab, so an adopt that moved the style but left the previous
    // document's marker on the service would write `*` into a paste into a
    // document written with `+`.
    check("markdownStyleAdopt pushes the document's own marker onto Turndown",
      app.turndownOptions().bulletListMarker === "+");
    check("markdownStyleAdopt pushes the document's own emphasis delimiter",
      app.turndownOptions().emDelimiter === "*");
  }

  {
    const app = boot();
    app.adoptMarkdownStyle(SOURCE, false);
    const before = app.writes.length;
    const parked = app.markdownStylePark();
    app.markdownStyleAdopt(parked);
    check("neither markdown park nor adopt writes to storage",
      app.writes.length === before);
  }

  {
    const app = boot();
    app.adoptMarkdownStyle(SOURCE, false);
    app.markdownStyleAdopt(null);
    check("markdownStyleAdopt(null) is Turndown's own defaults",
      app.turndownOptions().bulletListMarker === "*" &&
      app.turndownOptions().emDelimiter === "_");
  }

  // --- tabs.js: storage and the migration onto it -------------------------

  // What a session from before tabs existed leaves behind: one document under
  // the flat names, and no list.
  const LEGACY = {
    "mandy-markdown": "<p>hello</p>",
    "mandy-current-file": "/home/x/notes/plan.md",
    "mandy-dirty": "1",
    "mandy-file-mtime": "2026-09-07T10:00:00.000Z",
    "mandy-last-dir": "/home/x/notes",
  };

  const TAB_1 = {
    "mandy-tab-1-markdown": LEGACY["mandy-markdown"],
    "mandy-tab-1-path": LEGACY["mandy-current-file"],
    "mandy-tab-1-dirty": LEGACY["mandy-dirty"],
    "mandy-tab-1-mtime": LEGACY["mandy-file-mtime"],
    "mandy-tab-1-dir": LEGACY["mandy-last-dir"],
  };

  const tabKeys = (app) => [...app.store.keys()].filter((k) => k.startsWith("mandy-tab-"));

  {
    const app = boot({ withTabs: true, seed: LEGACY });

    check("migration copies every flat key onto the first tab",
      Object.entries(TAB_1).every(([k, v]) => app.store.get(k) === v));
    check("migration deletes the flat keys it moved",
      Object.keys(LEGACY).every((k) => !app.store.has(k)));
    check("migration writes the tab list",
      app.store.get("mandy-tabs") === JSON.stringify({ order: [1], active: 1, seq: 1 }));
    check("documentKey resolves to the active tab once tabs.js is loaded",
      app.documentKey("markdown") === "mandy-tab-1-markdown" &&
      app.documentKey("dir") === "mandy-tab-1-dir");
    // The chain end to end: file-api.js reads the open file's path out of
    // storage at its own load time, so it has to be given the scoped key by
    // then -- which is the whole reason tabs.js loads ahead of it.
    check("the migrated document arrives with its file attached",
      app.label() === "plan.md (edited)");
  }

  {
    const app = boot({ withTabs: true });
    check("a session with nothing stored opens one tab",
      app.tabIds().length === 1 && app.activeTab() === 1);
    check("a session with nothing stored writes no document keys",
      tabKeys(app).length === 0);
  }

  {
    const app = boot({
      withTabs: true,
      seed: { ...LEGACY, "mandy-tabs": JSON.stringify({ order: [3], active: 3, seq: 3 }) },
    });
    check("a session that already has a list does not migrate again",
      Object.entries(LEGACY).every(([k, v]) => app.store.get(k) === v));
    check("a stored list decides which tab is active",
      app.documentKey("markdown") === "mandy-tab-3-markdown");
  }

  {
    const app = boot({
      withTabs: true,
      seed: { ...LEGACY, "mandy-tabs": JSON.stringify({ order: [3, 4], active: 9, seq: 4 }) },
    });
    check("an active id that is not in the order falls back to the first tab",
      app.documentKey("markdown") === "mandy-tab-3-markdown");
  }

  {
    const app = boot({
      withTabs: true, quiet: true,
      seed: { ...LEGACY, "mandy-tabs": "{not json" },
    });
    check("a corrupt list is treated as no list rather than throwing during load",
      app.store.get("mandy-tab-1-markdown") === LEGACY["mandy-markdown"]);
  }

  // The failure this whole dance exists for. A migration that deleted the flat
  // keys before proving the copies readable would lose the user's open document
  // outright, so a failure anywhere has to leave every original exactly where
  // it was -- and the session then runs on the flat names, as one document with
  // no list, rather than on a tab list pointing at storage the document is not
  // under.
  for (const [label, options] of [
    ["a write that throws", { refuse: ["mandy-tab-1-dir"] }],
    ["a write that reports success and stores nothing", { swallow: ["mandy-tab-1-markdown"] }],
  ]) {
    const app = boot({ withTabs: true, quiet: true, seed: LEGACY, ...options });

    check(`${label} leaves every flat key where it was`,
      Object.entries(LEGACY).every(([k, v]) => app.store.get(k) === v));
    check(`${label} leaves no half-migrated tab keys behind`, tabKeys(app).length === 0);
    check(`${label} writes no tab list`, !app.store.has("mandy-tabs"));
    check(`${label} falls back to the flat key names`,
      app.documentKey("markdown") === "mandy-markdown");
    check(`${label} still shows the document's own file`,
      app.label() === "plan.md (edited)");
  }

  // Stage 4's slice 4: a flat document the conversion could not finish is not
  // migrated, so it is not left behind under names a tab list never reads.
  {
    const app = boot({ withTabs: true, quiet: true, seed: LEGACY, flatUnconverted: true });
    check("a flat document not yet converted is not migrated",
      Object.entries(LEGACY).every(([k, v]) => app.store.get(k) === v) && tabKeys(app).length === 0);
    check("and the session runs on the flat names, with no tab list",
      app.documentKey("markdown") === "mandy-markdown" && !app.store.has("mandy-tabs"));
  }

  // --- stage 3: the switch lock, and flushing the autosave ----------------

  // Every file operation has an await between naming a path and touching the
  // bytes. With one document that window is harmless; with two, a switch inside
  // it writes one document over another document's file. The settled answer is
  // to refuse the switch rather than have each site capture its own copy, so
  // what is under test is the predicate the switch will consult -- there is no
  // switch yet to drive through it.

  const deferred = () => {
    let resolve;
    const promise = new Promise((r) => { resolve = r; });
    return { promise, resolve };
  };

  {
    const app = boot({ withTabs: true });
    check("nothing is in flight at rest", app.fileOperationInFlight() === false);
    check("a switch is allowed at rest", app.tabsSwitchAllowed() === true);
  }

  {
    const hold = deferred();
    const app = boot({
      withTabs: true, hold, disk: new Map([["/home/x/f.md", "hi\n"]]),
    });
    const done = app.openFile("/home/x/f.md");

    check("an open still awaiting its read refuses a switch",
      app.tabsSwitchAllowed() === false);
    hold.resolve();
    await done;
    check("the open gives its turn back when it finishes",
      app.fileOperationInFlight() === false);
  }

  // The counter has to count rather than latch: reloadFile calls openFile, and a
  // boolean would be cleared by the inner one's exit while the outer was still
  // running -- which is exactly the window the guard exists for.
  {
    const hold = deferred();
    const app = boot({
      withTabs: true, hold, disk: new Map([["/home/x/f.md", "hi\n"]]),
    });
    app.setFileState({ ...BLANK, currentFilePath: "/home/x/f.md" });
    const done = app.reloadFile();
    await Promise.resolve();

    check("a nested operation takes its own turn", app.operationCount() === 2);
    hold.resolve();
    await done;
    check("both turns come back", app.operationCount() === 0);
  }

  {
    const app = boot({ withTabs: true });
    // Nothing on disk, so the read fails and the operation returns early.
    await app.openFile("/home/x/gone.md");
    check("an operation that returns early gives its turn back",
      app.fileOperationInFlight() === false);
  }

  // The case the counter's `finally` is actually for. openFile loads the
  // document outside its own try/catch, so a load that throws throws out of
  // the operation -- and a turn left behind would refuse every switch for the
  // rest of the session, with nothing on screen saying why.
  {
    const app = boot({
      withTabs: true, failLoad: "hi\n", disk: new Map([["/home/x/f.md", "hi\n"]]),
    });
    let threw = false;
    try {
      await app.openFile("/home/x/f.md");
    } catch {
      threw = true;
    }
    check("an operation that throws still throws", threw);
    check("an operation that throws gives its turn back",
      app.operationCount() === 0 && app.tabsSwitchAllowed() === true);
  }

  // The dialog is in flight in its own right. showOpenDialog returns as soon as
  // the dialog is rendered and the pick arrives later on a click, so the counter
  // alone would leave the entire picking phase unguarded.
  {
    const app = boot({ withTabs: true });
    await app.showOpenDialog();
    check("an open file dialog refuses a switch with no operation running",
      app.operationCount() === 0 && app.tabsSwitchAllowed() === false);
    app.closeDialog();
    check("closing the dialog allows switching again", app.tabsSwitchAllowed() === true);
  }

  // The opposite requirement: these run on every window focus and every
  // visibilitychange, so locking on them would refuse switches at moments with
  // nothing on screen to explain why.
  {
    const app = boot({ withTabs: true, disk: new Map([["/home/x/f.md", "hi\n"]]) });
    app.setFileState({ ...BLANK, currentFilePath: "/home/x/f.md", fileMtime: "old" });
    const done = app.checkDiskChanged();
    check("a background disk check does not refuse a switch",
      app.tabsSwitchAllowed() === true);
    await done;
  }

  // Autosave is not a file operation and the lock does not cover it. A switch
  // inside the 1s debounce would leave the outgoing tab's last edits written
  // nowhere -- the timer resolves its key when it fires, so it would write the
  // incoming tab's content under the incoming tab's key and be none the wiser.
  {
    const app = boot({ withTabs: true, fakeTimers: true });
    app.editor.innerHTML = "<p>one</p>";
    app.fireInput();
    check("an edit schedules a debounced write", app.pendingTimers() === 1);

    app.editor.innerHTML = "<p>two</p>";
    app.flushAutosave();
    check("flushing writes the document as it stands now",
      app.store.get("mandy-tab-1-markdown") === "<p>two</p>");
    check("flushing cancels the debounce rather than racing it",
      app.pendingTimers() === 0);
  }

  {
    const app = boot({ withTabs: true, fakeTimers: true });
    app.editor.innerHTML = "<p>only</p>";
    app.flushAutosave();
    check("flushing with nothing pending still writes",
      app.store.get("mandy-tab-1-markdown") === "<p>only</p>");
  }

  // --- stage 4: the list operations ---------------------------------------

  // Nothing in the app makes a second tab yet -- New is rewired in stage 5,
  // alongside the bar that makes one visible -- so this is the only place two
  // documents have ever existed at once. Which is the point: every check below
  // is of a failure that cannot happen while there is one document to be wrong
  // about, and goes live the moment there are two.

  {
    const app = boot({ withTabs: true, fakeTimers: true });
    app.editor.innerHTML = "<p>first</p>";
    const id = app.newTab();

    check("newTab appends a tab and makes it active",
      id === 2 && same(app.tabIds(), [1, 2]) && app.activeTab() === 2);
    check("a new tab starts at the top of the page",
      app.scrolls.length === 1 && app.scrolls[0][0] === 0 && app.scrolls[0][1] === 0);
    const caret = app.carets[app.carets.length - 1];
    check("with a caret placed at the start of its first block, not left to the engine",
      !!caret && caret.collapsed && caret.offset === 0 &&
        caret.node === (app.editor.firstElementChild || app.editor));
    check("newTab persists the list it just changed",
      app.store.get("mandy-tabs") ===
        JSON.stringify({ order: [1, 2], active: 2, seq: 2 }));
    // The reason parkActive flushes before the active id moves. The debounce is
    // still pending here, and documentKey resolves when it is called, so a
    // flush on the far side of the flip would write this document under the new
    // tab's key and tab 1's edits would be written nowhere at all.
    check("the outgoing document is written under its own key before the swap",
      app.store.get("mandy-tab-1-markdown") === "<p>first</p>");
    check("keys now resolve to the new tab",
      app.documentKey("markdown") === "mandy-tab-2-markdown");
    check("the new tab is a blank document", app.editor.innerHTML === "");
    // Clean at position 0 rather than at null: a blank tab has a history, it
    // just has nothing in it, so there is a savepoint to measure the first edit
    // against. null is what a document restored across a page load has.
    check("the new tab has no file behind it",
      app.label() === "Untitled" && same(app.fileState(), { ...BLANK, cleanPosition: 0 }));
  }

  // The round trip, through every module that owns a piece of a document.
  {
    const app = boot({ withTabs: true, fakeTimers: true, seed: LEGACY });
    app.editor.innerHTML = "<p>hello</p>";
    app.adoptMarkdownStyle(SOURCE, false);

    app.newTab();
    check("switching away leaves Turndown on its own defaults",
      app.turndownOptions().bulletListMarker === "*");
    check("switching away leaves nothing of the outgoing document's style",
      app.mdState().style.bulletListMarker === "*");

    app.editor.innerHTML = "<p>second</p>";
    const returned = app.switchToTab(1);

    check("switching back returns the content",
      returned === true && app.editor.innerHTML === "<p>hello</p>");
    check("switching back returns the file", app.label() === "plan.md (edited)");
    // The silent one: one shared Turndown instance serialises every tab, so a
    // swap that moved the block index but left the other document's marker
    // behind writes `*` into a file written with `+`, in a block nobody edited.
    check("switching back returns the document's own bullet marker",
      app.turndownOptions().bulletListMarker === "+");
    check("the tab left behind kept its own content",
      app.store.get("mandy-tab-2-markdown") === "<p>second</p>");
  }

  {
    const app = boot({ withTabs: true, fakeTimers: true });
    check("switching to the tab already showing is a no-op that succeeds",
      app.switchToTab(1) === true);
    check("switching to a tab that does not exist fails rather than blanking",
      app.switchToTab(9) === false && app.activeTab() === 1);
  }

  // Two histories, never merged. undo.js mints ids from zero inside each
  // bundle, so tab A's id 1 and tab B's id 1 name different states -- which is
  // why the history and the file state have to move in one swap.
  {
    const app = boot({ withTabs: true, fakeTimers: true });
    app.editor.innerHTML = "<p>start</p>";
    // What app.js does on window load, once the document has settled. Without
    // it the first edit's snapshot is taken *after* the mutation and there is
    // nothing to undo back to -- a property of undo.js rather than of tabs, but
    // one this harness has to reproduce because it never fires that load.
    app.undoReset();
    app.type("A");

    app.newTab();
    check("a new tab starts with no history of its own", app.undoDepth() === 0);
    app.type("B");
    app.switchToTab(1);

    check("the history that comes back is the tab's own", app.undoDepth() === 1);
    app.undo();
    check("undo in one tab hands back that tab's own content",
      app.editor.innerHTML === "<p>start</p>");
  }

  // The sharpest silent failure in the item: cleanPosition is an id inside one
  // history bundle, so leaving it a single global reports a dirty document
  // clean -- which switches off the unsaved-work guard and the beforeunload
  // warning together, and only when two tabs' edit counts line up.
  {
    const app = boot({ withTabs: true, fakeTimers: true });
    app.editor.innerHTML = "<p>start</p>";
    app.undoReset();
    app.setFileState({ ...BLANK, currentFilePath: "/home/x/a.md" });
    app.markClean();
    app.type("A");
    check("the document on screen reads edited", app.label() === "a.md (edited)");

    // The second tab reaches the same position id by the same route, which is
    // the collision that cannot be contrived away: both counts start at zero.
    app.newTab();
    app.setFileState({ ...BLANK, currentFilePath: "/home/x/b.md" });
    app.markClean();
    app.type("B");
    app.markClean();

    app.switchToTab(1);
    check("a tab still reads edited after another was shown",
      app.label() === "a.md (edited)");
    // The savepoint travelled with the history it was minted in, so undoing
    // back to it reads clean -- against this tab's id, not the other tab's.
    app.undo();
    check("undoing back to the tab's own savepoint reads clean again",
      app.label() === "a.md");
  }

  // Stage 3's gate, now with something to refuse. Every file operation has an
  // await between naming a path and touching the bytes; a switch inside one
  // writes one document over another document's file, with the toast reporting
  // success.
  {
    const hold = deferred();
    const app = boot({
      withTabs: true, hold, disk: new Map([["/home/x/f.md", "hi\n"]]),
    });
    app.newTab();
    const done = app.openFile("/home/x/f.md");

    check("a switch is refused while a file operation is in flight",
      app.switchToTab(1) === false && app.activeTab() === 2);
    check("a new tab is refused there too, rather than made and not switched to",
      app.newTab() === null && same(app.tabIds(), [1, 2]));

    hold.resolve();
    await done;
    check("the same switch is allowed once the operation finishes",
      app.switchToTab(1) === true && app.activeTab() === 1);
  }

  {
    const app = boot({ withTabs: true });
    app.newTab();
    await app.showOpenDialog();
    check("an open file dialog refuses a switch", app.switchToTab(1) === false);
    app.closeDialog();
    check("closing it allows the switch again", app.switchToTab(1) === true);
  }

  // --- stage 4: a tab this session has never shown -------------------------

  // What a page load leaves: a list of ids, six storage keys per tab, and no
  // undo history anywhere -- it does not survive a reload. So a tab with no
  // parked bundle hydrates from its own keys, which is the same question the
  // load-time restore asks about the one document it brings back.
  const RESTORED = {
    "mandy-tabs": JSON.stringify({ order: [1, 2], active: 1, seq: 2 }),
    "mandy-tab-1-markdown": "<p>showing</p>",
    "mandy-tab-2-markdown": SOURCE,
    "mandy-tab-2-path": "/home/x/other/log.md",
    "mandy-tab-2-mtime": "2026-09-07T11:00:00.000Z",
    "mandy-tab-2-dir": "/home/x/other",
  };

  {
    const app = boot({ withTabs: true, seed: RESTORED });
    app.editor.innerHTML = "<p>showing</p>";
    app.switchToTab(2);

    check("a never-shown tab comes back from its own markdown key",
      app.editor.innerHTML === SOURCE);
    check("a never-shown tab comes back with its file",
      app.label() === "log.md" && app.fileState().fileMtime === RESTORED["mandy-tab-2-mtime"]);
    check("a never-shown tab comes back with its own dialog directory",
      app.fileState().dialogDir === "/home/x/other");
    // Re-sniffed from its stored markdown rather than left on the previous
    // document's options, which is the same failure as a stale bullet marker
    // and reaches the file the same way. The markdown is the document as it is
    // now, which is what new markdown should follow (stage 4's decision 1).
    check("a never-shown tab re-sniffs its markdown style",
      app.turndownOptions().bulletListMarker === "+" && app.mdState().style.bulletListMarker === "+");
    check("a clean restored tab gets a savepoint in the history now live",
      app.fileState().isDirty === false && app.fileState().cleanPosition === 0);
  }

  {
    const app = boot({
      withTabs: true,
      seed: { ...RESTORED, "mandy-tab-2-dirty": "1" },
    });
    app.editor.innerHTML = "<p>showing</p>";
    app.switchToTab(2);

    // Its history did not survive the reload, so there is no position to call
    // clean until the next real save -- exactly what a page load does with the
    // one document it restores, and the reason that reading is one function.
    check("a dirty restored tab comes back dirty with no savepoint",
      app.label() === "log.md (edited)" && app.fileState().cleanPosition === null);
  }

  {
    const app = boot({ withTabs: true, seed: RESTORED });
    app.editor.innerHTML = "<p>showing</p>";
    app.switchToTab(2);
    app.switchToTab(1);

    check("the tab that hydrated parks like any other",
      app.tabRecord(2).file.currentFilePath === "/home/x/other/log.md");
    check("switching back to the first tab restores it from storage too",
      app.editor.innerHTML === "<p>showing</p>" && app.label() === "Untitled");
  }

  // --- stage 4: closing --------------------------------------------------

  {
    const app = boot({ withTabs: true, seed: RESTORED });
    app.editor.innerHTML = "<p>showing</p>";

    check("closing a background tab succeeds", app.closeTab(2) === true);
    check("closing a background tab leaves the document on screen alone",
      app.activeTab() === 1 && app.editor.innerHTML === "<p>showing</p>");
    check("closing a tab forgets every key that was its document",
      [...app.store.keys()].every((k) => !k.startsWith("mandy-tab-2-")));
    check("closing a tab persists the shorter list",
      app.store.get("mandy-tabs") === JSON.stringify({ order: [1], active: 1, seq: 2 }));
    check("closing a tab that is not open fails rather than shifting the list",
      app.closeTab(9) === false && same(app.tabIds(), [1]));
  }

  {
    const app = boot({ withTabs: true, seed: RESTORED });
    app.editor.innerHTML = "<p>showing</p>";

    check("closing the tab on screen succeeds", app.closeTab(1) === true);
    check("the neighbour is adopted, not just made active",
      app.activeTab() === 2 && app.editor.innerHTML === SOURCE &&
      app.label() === "log.md");
    // Deliberately no flush and no park on the way out: the document is being
    // thrown away, and flushing would write it straight back under the key the
    // close had just removed.
    check("the closed tab's keys stay gone",
      [...app.store.keys()].every((k) => !k.startsWith("mandy-tab-1-")));
  }

  // Settled: never no document at all. Five modules grab `editor`
  // once at load and assume a document behind it, so a no-document state is a
  // null case none of them has.
  {
    const app = boot({ withTabs: true, fakeTimers: true, seed: LEGACY });
    app.editor.innerHTML = "<p>hello</p>";

    app.closeTab(1);
    check("closing the last tab leaves exactly one tab",
      app.tabIds().length === 1 && app.activeTab() === app.tabIds()[0]);
    check("closing the last tab does not reuse its id", app.tabIds()[0] === 2);
    check("closing the last tab leaves a blank untitled document",
      app.editor.innerHTML === "" && app.label() === "Untitled");
    check("closing the last tab forgets the document it held",
      [...app.store.keys()].every((k) => !k.startsWith("mandy-tab-1-")));
  }

  {
    const hold = deferred();
    const app = boot({
      withTabs: true, hold, seed: RESTORED, disk: new Map([["/home/x/f.md", "hi\n"]]),
    });
    const done = app.openFile("/home/x/f.md");

    check("closing the tab on screen is refused while an operation is in flight",
      app.closeTab(1) === false && same(app.tabIds(), [1, 2]));
    // Closing a background tab swaps nothing, so it answers to no gate: the
    // operation in flight is about the document on screen and this one is not
    // that document.
    check("closing a background tab is allowed there", app.closeTab(2) === true);

    hold.resolve();
    await done;
  }

  // --- stage 4: what beforeunload asks ------------------------------------

  {
    const app = boot({ withTabs: true, fakeTimers: true });
    check("nothing is dirty in the background with one tab",
      app.tabsBackgroundDirty() === false);

    app.editor.innerHTML = "<p>start</p>";
    app.undoReset();
    app.setFileState({ ...BLANK, currentFilePath: "/home/x/a.md" });
    app.markClean();
    app.type("A");
    app.newTab();

    check("a parked tab's unsaved edits count as dirty",
      app.tabsBackgroundDirty() === true);
    check("the tab on screen is never the background answer",
      app.switchToTab(1) === true && app.tabsBackgroundDirty() === false);
  }

  {
    const app = boot({
      withTabs: true,
      seed: { ...RESTORED, "mandy-tab-2-dirty": "1" },
    });
    check("a restored tab's own dirty key counts, with no bundle to read",
      app.tabsBackgroundDirty() === true);
  }

  // The wiring, rather than the predicate: the browser shows its own string and
  // will not wait on us, so all this can do is ask for the prompt at all -- and
  // a window shut over an unsaved background document is the same loss whether
  // or not it was the one showing.
  {
    const app = boot({ withTabs: true, seed: { ...RESTORED, "mandy-tab-2-dirty": "1" } });
    app.editor.innerHTML = "<p>showing</p>";
    let prevented = false;
    app.fireWindow("beforeunload", { preventDefault: () => { prevented = true; } });

    check("beforeunload warns for a dirty tab that is not the one showing",
      prevented === true);
  }

  {
    const app = boot({ withTabs: true, seed: RESTORED });
    app.editor.innerHTML = "<p>showing</p>";
    let prevented = false;
    app.fireWindow("beforeunload", { preventDefault: () => { prevented = true; } });

    check("beforeunload stays quiet when nothing anywhere is dirty",
      prevented === false);
  }

  // --- stage 5: what the bar draws ----------------------------------------

  // The tab is the only thing on screen naming the document, and the dot is the
  // only thing saying whether it is safe to close. Both fail silently: a stale
  // name points Ctrl+S at a file you are not looking at, and a missing dot says
  // an hour of unsaved work is not there.

  const barTabs = (app) => app.bar().children;
  const tabFor = (app, id) =>
    barTabs(app).find((tab) => tab.attrs["data-tab"] === String(id));
  const partOf = (tab, className) =>
    walk(tab).find((node) => node.className === className);
  const nameOn = (tab) => partOf(tab, "tab-name").textContent;
  const dotOn = (tab) => partOf(tab, "tab-dot").attrs["data-state"];

  {
    const app = boot({ withTabs: true, seed: LEGACY });
    app.editor.innerHTML = "<p>hello</p>";
    app.newTab();

    const drawn = barTabs(app);
    check("the bar draws one tab per open document", drawn.length === 2);
    check("each tab carries its own id", drawn.map((t) => t.attrs["data-tab"]).join() === "1,2");
    check("exactly one is selected, and it is the one showing",
      drawn.filter((t) => t.attrs["aria-selected"] === "true").length === 1 &&
      tabFor(app, 2).attrs["aria-selected"] === "true");
    // Roving tabindex, the same shape the menu bar uses: the strip is one stop,
    // not one per document.
    check("only the selected tab is a tab stop",
      tabFor(app, 2).attrs.tabindex === "0" && tabFor(app, 1).attrs.tabindex === "-1");
    check("a tab shows the file's basename, not its path",
      nameOn(tabFor(app, 1)) === "plan.md");
    check("a document with no file is named rather than left blank",
      nameOn(tabFor(app, 2)) === "Untitled");
  }

  // Redrawn whole on every state change, which is only safe if the redraw
  // replaces what was there. Appending instead would leave the bar showing the
  // same document several times, each row a different age.
  {
    const app = boot({ withTabs: true, seed: LEGACY });
    app.renderTabBar();
    app.renderTabBar();
    check("a redraw replaces the bar rather than appending to it",
      barTabs(app).length === 1);
  }

  // Closing a background tab is the one close that swaps no document, so it is
  // also the one that reaches none of the hooks the bar's redraw hangs off. It
  // left the closed tab drawn over a list it was no longer in, and the next
  // click on it resolved to nothing -- the close reading as broken rather than
  // as stale.
  {
    const app = boot({ withTabs: true, seed: LEGACY });
    app.editor.innerHTML = "<p>hello</p>";
    app.newTab();
    app.switchToTab(1);

    app.closeTab(2);
    check("closing a background tab takes it off the bar",
      barTabs(app).length === 1 && !tabFor(app, 2));
  }

  // The dot, and the settled rule behind it: edited wins outright over
  // disk-changed, because it is the more urgent of the two and the combination
  // needs no third colour — the title says the whole sentence either way.
  {
    const app = boot({ withTabs: true });
    const dotFor = (state) => {
      app.setFileState({ ...BLANK, currentFilePath: "/home/x/a.md", ...state });
      return dotOn(tabFor(app, 1));
    };

    check("a clean document gets no dot", dotFor({}) === "");
    check("an edited document gets the red one", dotFor({ isDirty: true }) === "dirty");
    check("a file that moved on disk gets the neutral one",
      dotFor({ diskChanged: true }) === "stale");
    check("edited wins when both are true",
      dotFor({ isDirty: true, diskChanged: true }) === "dirty");
    // The two marks part company on the no-file case, which the single-document
    // label got wrong by gating both on a path. A document with nothing behind
    // it on disk cannot be out of step with that file -- but it can certainly
    // hold unsaved work, and that is the most urgent version of edited rather
    // than an inapplicable one. beforeunload has always agreed: documentIsDirty
    // never cared whether there was a path.
    app.setFileState({ ...BLANK, diskChanged: true });
    check("a document with no file cannot be out of step with one",
      dotOn(tabFor(app, 1)) === "");
    app.setFileState({ ...BLANK, isDirty: true });
    check("but unsaved work in an untitled document still shows",
      dotOn(tabFor(app, 1)) === "dirty" &&
      tabFor(app, 1).attrs["aria-label"] === "Untitled (edited)");
  }

  // Colour alone is a soft accessibility gap, so the sentence the old text
  // label spelled out has to still exist as something that can be read aloud.
  {
    const app = boot({ withTabs: true });
    app.setFileState({
      ...BLANK, currentFilePath: "/home/x/notes/plan.md", isDirty: true, diskChanged: true,
    });
    const tab = tabFor(app, 1);

    check("the whole sentence survives as the tab's label",
      tab.attrs["aria-label"] === "plan.md (edited, disk changed)");
    check("and the title carries the full path with it",
      tab.title === "/home/x/notes/plan.md — edited, disk changed");
    check("the close says which document it closes",
      partOf(tab, "tab-close").attrs["aria-label"] === "Close plan.md");
  }

  // --- stage 5: clicking the bar ------------------------------------------

  {
    const app = boot({ withTabs: true, fakeTimers: true });
    app.editor.innerHTML = "<p>one</p>";
    app.newTab();
    app.editor.innerHTML = "<p>two</p>";

    app.clickBar(tabFor(app, 1));
    check("clicking a tab shows that document",
      app.activeTab() === 1 && app.editor.innerHTML === "<p>one</p>");
    check("and the bar follows", tabFor(app, 1).attrs["aria-selected"] === "true");
  }

  // The close sits inside the tab it closes, so the click reaches the strip's
  // one listener through both. Without the stop, a cancelled close would still
  // have selected the tab on the way past and left you somewhere you did not
  // ask to be.
  {
    const app = boot({ withTabs: true, fakeTimers: true });
    app.newTab();
    const stopped = app.clickBar(partOf(tabFor(app, 1), "tab-close"));
    check("a click on the close does not also select the tab",
      stopped === true && app.activeTab() === 2);
  }

  // --- stage 5: closing asks about a document you can see ------------------

  {
    const app = boot({ withTabs: true, fakeTimers: true });
    app.newTab();
    await app.requestCloseTab(1);
    check("a clean tab closes with no question at all",
      app.asked.length === 0 && same(app.tabIds(), [2]));
  }

  {
    const app = boot({ withTabs: true, fakeTimers: true });
    app.editor.innerHTML = "<p>work</p>";
    app.undoReset();
    app.setFileState({ ...BLANK, currentFilePath: "/home/x/a.md" });
    app.markClean();
    app.type("A");
    app.newTab();

    await app.requestCloseTab(1);
    // The whole reason this switches first: confirmDiscard reads the *active*
    // document's flag and filename, so asking about a background tab would name
    // whichever document happened to be showing.
    check("closing a dirty tab asks about that document by name",
      app.asked.length === 1 && app.asked[0].message.includes("a.md"));
    check("and switched to it first, so the question is about what is on screen",
      app.activeTab() === 1);
    check("cancelling keeps the document, and leaves you looking at it",
      same(app.tabIds(), [1, 2]) && app.editor.innerHTML.includes("work"));
  }

  {
    const app = boot({ withTabs: true, fakeTimers: true, answers: ["discard"] });
    app.editor.innerHTML = "<p>work</p>";
    app.undoReset();
    app.setFileState({ ...BLANK, currentFilePath: "/home/x/a.md" });
    app.markClean();
    app.type("A");
    app.newTab();

    await app.requestCloseTab(1);
    check("discarding closes it", same(app.tabIds(), [2]) && app.activeTab() === 2);
    check("and takes its storage with it",
      [...app.store.keys()].every((k) => !k.startsWith("mandy-tab-1-")));
  }

  // --- 4.14: Reload all from disk ----------------------------------------
  //
  // Reload from disk, once per tab with a file: switch to it, reload it. What
  // is under test is that every tab with a file ends up with its file's current
  // bytes, that a tab with none is left alone, and that the run ends where it
  // began.

  {
    const disk = new Map([["/home/x/a.md", "a one\n"], ["/home/x/b.md", "b one\n"]]);
    const app = boot({ withTabs: true, fakeTimers: true, disk });
    await app.openFile("/home/x/a.md");
    app.newTab();
    app.newTab();
    await app.openFile("/home/x/b.md");
    app.switchToTab(2);
    disk.set("/home/x/a.md", "a two\n");
    disk.set("/home/x/b.md", "b two\n");

    app.notices.length = 0;
    await app.runToolbarAction("reload-all-files");
    check("reload all ends on the tab it started on",
      app.activeTab() === 2 && app.editor.innerHTML === "");
    check("a starting tab with no file is not reloaded, so says nothing about it",
      !app.notices.some((n) => n.startsWith("No file is open")));
    check("the run shows one toast for the two files it reloaded",
      same(app.notices, ["Reloaded 2 files from disk."]));
    check("and asks nothing when nothing is edited", app.asked.length === 0);
    app.switchToTab(1);
    check("the first tab with a file has its file's new bytes",
      app.editor.innerHTML === "a two\n" && app.fileState().currentFilePath === "/home/x/a.md");
    app.switchToTab(3);
    check("and so does the last",
      app.editor.innerHTML === "b two\n" && app.fileState().currentFilePath === "/home/x/b.md");
  }

  // An edited tab gets Reload's own question, about a document on screen. Cancel
  // keeps it and the run goes on.
  {
    const disk = new Map([["/home/x/a.md", "a one\n"], ["/home/x/b.md", "b one\n"]]);
    const app = boot({ withTabs: true, fakeTimers: true, disk });
    await app.openFile("/home/x/a.md");
    app.editor.innerHTML = "<p>work</p>";
    app.type("A");
    app.newTab();
    await app.openFile("/home/x/b.md");
    disk.set("/home/x/a.md", "a two\n");
    disk.set("/home/x/b.md", "b two\n");

    app.notices.length = 0;
    await app.reloadAllTabs();
    check("an edited tab is asked about, by name",
      app.asked.length === 1 && app.asked[0].message.includes("a.md"));
    check("and a Cancel shows in the one toast as a file not reloaded",
      same(app.notices, ["Reloaded 1 of 2 files from disk."]));
    check("the clean tab is reloaded anyway, and the run ends where it began",
      app.activeTab() === 2 && app.editor.innerHTML === "b two\n");
    app.switchToTab(1);
    check("cancelling keeps the edited document as it was",
      app.editor.innerHTML.includes("workA") && app.fileState().isDirty === true);
  }

  // A tab with no file that is not the starting tab is never switched to.
  {
    const disk = new Map([["/home/x/a.md", "a one\n"]]);
    const app = boot({ withTabs: true, fakeTimers: true, disk });
    app.newTab();
    await app.openFile("/home/x/a.md");
    app.notices.length = 0;
    await app.reloadAllTabs();
    check("a background tab with no file is skipped, with no notice",
      same(app.notices, ["Reloaded a.md from disk."]) &&
      app.activeTab() === 2 && app.model.renders === 0);
  }

  // The lock taken partway through: the run stops after the tab it was on and
  // reloads nothing further, and its try to switch back is refused as well.
  {
    const disk = new Map([["/home/x/a.md", "a one\n"], ["/home/x/b.md", "b one\n"]]);
    let app;
    app = boot({ withTabs: true, fakeTimers: true, disk,
      onAsk: () => app.setOperations(app.operationCount() + 1) });
    await app.openFile("/home/x/a.md");
    app.editor.innerHTML = "<p>work</p>";
    app.type("A");
    app.newTab();
    await app.openFile("/home/x/b.md");
    app.newTab();
    disk.set("/home/x/b.md", "b two\n");

    await app.reloadAllTabs();
    check("a lock taken mid-run stops it on the tab it last reloaded",
      app.asked.length === 1 && app.activeTab() === 1);
    check("and the toast still comes, where the run stopped",
      same(app.notices.filter((n) => /reloaded/i.test(n)), ["Nothing was reloaded."]));
    app.setOperations(0);
    app.switchToTab(2);
    check("and no later tab is reloaded", app.editor.innerHTML === "b one\n");
  }

  // The cover: up for every read, down for an edited tab's question, back up
  // after it, and down at the end.
  {
    const disk = new Map([["/home/x/a.md", "a one\n"], ["/home/x/b.md", "b one\n"]]);
    const reads = [];
    const asks = [];
    const app = boot({ withTabs: true, fakeTimers: true, disk, answers: ["discard"],
      onRead: (path, cover) => reads.push([path, cover.up]),
      onAsk: (cover) => asks.push(cover.up) });
    await app.openFile("/home/x/a.md");
    app.editor.innerHTML = "<p>work</p>";
    app.type("A");
    app.newTab();
    await app.openFile("/home/x/b.md");
    app.newTab();
    reads.length = 0;

    await app.reloadAllTabs();
    check("the cover is down while an edited tab asks its question",
      same(asks, [0]));
    check("and up for every reload after it",
      same(reads, [["/home/x/a.md", 0], ["/home/x/b.md", 1]]));
    check("and down when the run is over", app.cover.up === 0 && app.activeTab() === 3);
    check("it counts through the tabs with a file",
      app.cover.messages.includes("Reloading 1 of 2\u2026") &&
      app.cover.messages.includes("Reloading 2 of 2\u2026"));
  }

  {
    const app = boot({ withTabs: true, fakeTimers: true });
    app.newTab();
    await app.reloadAllTabs();
    check("with no tab holding a file, no cover goes up", app.cover.messages.length === 0);
  }

  // A reload that throws must not leave the app covered.
  {
    const disk = new Map([["/home/x/a.md", "a one\n"]]);
    const app = boot({ withTabs: true, fakeTimers: true, disk, failLoad: "boom\n", quiet: true });
    await app.openFile("/home/x/a.md");
    app.newTab();
    disk.set("/home/x/a.md", "boom\n");
    let threw = false;
    try {
      await app.reloadAllTabs();
    } catch {
      threw = true;
    }
    check("a reload that throws takes the cover down with it",
      threw === true && app.cover.up === 0 && app.cover.messages.length > 0);
    check("and shows no summary", !app.notices.some((n) => /reloaded/i.test(n)));
  }

  // A switch the lock refuses ends the run rather than reloading a tab that is
  // not on screen.
  {
    const disk = new Map([["/home/x/a.md", "a one\n"]]);
    const app = boot({ withTabs: true, fakeTimers: true, disk });
    await app.openFile("/home/x/a.md");
    app.newTab();
    disk.set("/home/x/a.md", "a two\n");
    app.setOperations(1);
    app.notices.length = 0;
    await app.reloadAllTabs();
    app.setOperations(0);
    check("a refused switch stops the run where it was", app.activeTab() === 2);
    check("and the toast says nothing was reloaded",
      same(app.notices, ["Nothing was reloaded."]));
    app.switchToTab(1);
    check("and reloads nothing", app.editor.innerHTML === "a one\n");
  }

  // --- stage 5: the keyboard ----------------------------------------------

  {
    const app = boot({ withTabs: true, fakeTimers: true });
    app.newTab();
    app.newTab();
    check("three tabs, on the last", same(app.tabIds(), [1, 2, 3]) && app.activeTab() === 3);

    check("ctrl+Tab wraps round to the first",
      app.fireKey({ ctrlKey: true, key: "Tab" }) === true && app.activeTab() === 1);
    check("ctrl+shift+Tab wraps back the other way",
      app.fireKey({ ctrlKey: true, shiftKey: true, key: "Tab" }) === true &&
      app.activeTab() === 3);
    check("ctrl+2 picks the second", app.fireKey({ ctrlKey: true, key: "2" }) &&
      app.activeTab() === 2);
    // The convention every browser tab strip already teaches: 9 is the last
    // document, not the ninth one.
    check("ctrl+9 is the last rather than the ninth",
      app.fireKey({ ctrlKey: true, key: "9" }) && app.activeTab() === 3);
    check("ctrl+8 with nothing there changes nothing",
      app.fireKey({ ctrlKey: true, key: "8" }) && app.activeTab() === 3);
  }

  // role="tablist" is a promise about the arrows as well as a name for the
  // strip, and the promise is scoped: everywhere else the arrows belong to the
  // document.
  {
    const app = boot({ withTabs: true, fakeTimers: true });
    app.newTab();

    check("an arrow outside the bar is left alone",
      app.fireKey({ key: "ArrowLeft" }) === false && app.activeTab() === 2);

    app.focusElement(tabFor(app, 2));
    check("an arrow inside it moves along the bar",
      app.fireKey({ key: "ArrowLeft" }) === true && app.activeTab() === 1);
  }

  // Stage 3 built the gate for exactly this: four document-level keydown
  // listeners fire straight through an open dialog, so a keyboard switch has to
  // be refused there — and it is, because every one of these goes through
  // switchToTab rather than testing its own conditions.
  {
    const hold = deferred();
    const app = boot({
      withTabs: true, hold, disk: new Map([["/home/x/f.md", "hi\n"]]),
    });
    app.newTab();
    const done = app.openFile("/home/x/f.md");

    app.fireKey({ ctrlKey: true, key: "Tab" });
    check("a keyboard switch is refused while a file operation is in flight",
      app.activeTab() === 2);

    hold.resolve();
    await done;
    app.fireKey({ ctrlKey: true, key: "Tab" });
    check("and allowed once it finishes", app.activeTab() === 1);
  }

  // --- stage 5: New makes a tab -------------------------------------------

  {
    const app = boot({ withTabs: true, fakeTimers: true, seed: LEGACY });
    app.editor.innerHTML = "<p>hello</p>";
    await app.runToolbarAction("new");

    check("New makes a tab rather than emptying the document",
      same(app.tabIds(), [1, 2]) && app.activeTab() === 2);
    check("nothing is discarded, so nothing is asked", app.asked.length === 0);
    check("the document New was called from is still open",
      app.store.get("mandy-tab-1-markdown") === "<p>hello</p>");
    check("and the new tab is blank, with no file",
      app.editor.innerHTML === "" && app.label() === "Untitled");
    // file-api.js hooks the same action to drop the file association after an
    // in-place reset. There is no in-place reset left, and the tab it would
    // clear is a fresh one that never had a file.
    check("the old association went with the tab it belongs to",
      app.tabRecord(1).file.currentFilePath === "/home/x/notes/plan.md");
  }

  // --- Open in new tab ------------------------------------------------------

  // New then Open as one action: the tab is made first, so the dialog's Open
  // fills it rather than replacing the document the action was called from.
  {
    const app = boot({
      withTabs: true, seed: LEGACY,
      entries: [{ name: "f.md", isDir: false }],
      disk: new Map([[`${HOME}/f.md`, "hi\n"]]),
    });
    await app.runToolbarAction("open-file-tab");
    check("Open in new tab makes a tab and shows the open dialog",
      same(app.tabIds(), [1, 2]) && app.activeTab() === 2 &&
        app.fileOperationInFlight() === true);

    await app.pick("f.md");
    // The row click starts openFile without awaiting it.
    for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
    check("the picked file opens into the new tab",
      app.tabIds().length === 2 && app.label() === "f.md");
    check("and the document it was called from keeps its own",
      app.tabRecord(1).file.currentFilePath === "/home/x/notes/plan.md");
  }

  // Backing out of the dialog backs out of the whole action, so the bar is left
  // as it was rather than holding an Untitled tab nobody asked for.
  {
    const app = boot({ withTabs: true, seed: LEGACY });
    await app.runToolbarAction("open-file-tab");
    app.closeDialog();
    check("cancelling the dialog closes the tab it made",
      same(app.tabIds(), [1]) && app.activeTab() === 1);
    check("and puts back the document it was called from",
      /^plan\.md\b/.test(app.label()) && app.tabsSwitchAllowed() === true);
  }

  // A plain Open's cancel must not close anything: the tab it is in was not
  // made for it.
  {
    const app = boot({ withTabs: true, seed: LEGACY });
    app.newTab();
    await app.showOpenDialog();
    app.closeDialog();
    check("cancelling a plain Open leaves every tab alone", same(app.tabIds(), [1, 2]));
  }

  // --- stage 5: the document with no list ---------------------------------

  // A session whose migration failed runs on the flat key names with one
  // document and no list. It still has a file open, and a bar that drew nothing
  // would take the only thing naming that file off the screen.
  {
    const app = boot({
      withTabs: true, quiet: true, seed: LEGACY, refuse: ["mandy-tab-1-dir"],
    });

    check("the unlisted document still gets a tab", barTabs(app).length === 1);
    check("named after the file it has open", nameOn(barTabs(app)[0]) === "plan.md");
    check("and marked edited like any other", dotOn(barTabs(app)[0]) === "dirty");
    // A control that cannot do its one job is worse than an absent one: there
    // is no list for a close to take this document out of.
    check("with no close on it", !partOf(barTabs(app)[0], "tab-close"));
  }

  // --- the history bundle stays opaque -------------------------------------
  //
  // Slice 6's step 5. A parked bundle used to hold whole-innerHTML strings and
  // now holds model clones, and the switch did not have to change one line for
  // that -- because this file never looks inside one. It parks a bundle and
  // adopts a bundle, and what is in it is undo.js's business.
  //
  // A source scan rather than a behavioural check, because the way this
  // regresses is not a broken switch: it is somebody reading a state's field
  // to answer a question here, after which a tab bar has an opinion about which
  // core is running and the two shapes have to be kept in step in two files.
  // Comments stripped first, and that is not incidental: this file *explains*
  // the ordering at length, so `undoAdopt(null)` and `index.html` both appear
  // in prose. A scan that counted those would be reading the argument for the
  // rule as a breach of it.
  const codeOf = (name) => readFront(name)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .split("\n").filter((line) => !/^\s*\/\//.test(line))
    .map((line) => line.replace(/\s+\/\/.*$/, ""))
    .join("\n");

  {
    const src = codeOf("tabs.js");
    const calls = (src.match(/undo[A-Za-z]*\(/g) || []).sort();
    check("tabs.js uses undoPark, undoAdopt and undoBundlePosition, nothing else from undo.js",
      calls.join() === "undoAdopt(,undoBundlePosition(,undoPark(");
    // The two shapes a state can take, neither of which is nameable here.
    check("and never reaches inside a state",
      !/\.undoStack|\.redoStack|\.current\b|\.html\b|\.model\b/.test(src));
    // The one thing it may know about a bundle: whether there is one. A tab
    // this session has never shown has none, and undoAdopt(null) is undoReset.
    check("beyond whether the tab has one at all",
      /undoAdopt\(tab\.undo \|\| null\)/.test(src));
  }

  // The claim the switch's ordering comment makes, which slice 6 did not
  // change and must not have: content first, then undo, then file. Under the
  // model core "content" is a re-parse rather than an innerHTML assignment, and
  // the order is load-bearing for the same two reasons either way.
  {
    const src = codeOf("tabs.js");
    const adopt = src.slice(src.indexOf("function adoptActive"));
    const body = adopt.slice(0, adopt.indexOf("\n}"));
    // Stage 4's slice 3 gave the content two sources: the parked model, or the
    // stored markdown for a tab with no model. Both have to land before the history
    // does, and the history before the file state. Each source is pinned on its
    // own rather than the first one found, since either branch alone would pass
    // an `indexOf` that only saw the other.
    check("adoptActive loads the parked model before adopting the history",
      body.indexOf("modelRestoreDocument") < body.indexOf("undoAdopt"));
    check("and loads stored markdown before adopting the history, for a tab with no model",
      body.indexOf("loadDocumentMarkdown") < body.indexOf("undoAdopt"));
    check("and adopts the history before the file state",
      body.indexOf("undoAdopt") < body.indexOf("fileAdopt"));
    // The one thing it may know about a model: whether the tab has one. A parse
    // is the other path, and a tab adopted with a model never takes it. The
    // caret goes back with it, read off that same model when it was parked
    // (tasks/4.13-tab-switch-position.md).
    check("and reads the parked model only as the tab's own record, with its caret",
      /if \(tab\.doc\) \{\s*markdownStyleAdopt\(tab\.md \|\| null\);\s*modelRestoreDocument\(editor, tab\.doc, md, tab\.selection \|\| null\);/.test(body));
  }

  // --- stage 4 slice 3: a tab parks its model ----------------------------------
  //
  // Under the model core a tab switch used to re-parse the outgoing document's
  // stored HTML on the way back. Now the document itself is parked beside the
  // history it describes, and comes back as that object with no parse at all.

  {
    const app = boot({ withTabs: true, quiet: true });
    app.editor.innerHTML = "<p>first</p>";
    app.newTab();
    app.editor.innerHTML = "<p>second</p>";

    check("parking the outgoing tab carries its model on the record",
      app.tabRecord(1).doc !== undefined && app.tabRecord(1).doc !== null);
    check("and the parked model is the document it was showing",
      app.tabRecord(1).doc.html === "<p>first</p>");

    const parses = app.model.parses;
    const renders = app.model.renders;
    app.switchToTab(1);
    check("switching back adds no parse", app.model.parses === parses);
    check("and renders the parked model once", app.model.renders === renders + 1);
    check("showing the document it had", app.editor.innerHTML === "<p>first</p>");
    check("as the same object the parked tab held", app.model.current === app.tabRecord(1).doc);
  }

  // The history parks with the model and comes back with it: the undo depth a
  // tab had when it left is the depth it has when it returns, and nothing from
  // the other tab leaks in.
  {
    const app = boot({ withTabs: true, quiet: true });
    app.editor.innerHTML = "<p>one</p>";
    app.undoReset();
    app.editor.innerHTML = "<p>two</p>";
    app.undoReset();
    const depth = app.undoDepth();
    app.newTab();
    app.editor.innerHTML = "<p>elsewhere</p>";
    app.switchToTab(1);
    check("a model tab keeps its undo depth across a switch", app.undoDepth() === depth);
    check("and its content", app.editor.innerHTML === "<p>two</p>");
  }

  // A tab this session has never shown has no model on its record. It is
  // parsed once from storage, as it always was, and then parks like any other.
  {
    const app = boot({
      withTabs: true, quiet: true,
      seed: {
        "mandy-tabs": JSON.stringify({ order: [1, 2], active: 1, seq: 2 }),
        "mandy-tab-2-markdown": "<p>stored</p>",
      },
    });
    const before = app.model.parses;
    app.switchToTab(2);
    check("a tab never shown is parsed once from its stored markdown",
      app.model.parses === before + 1);
    check("and shows what was stored", app.editor.innerHTML === "<p>stored</p>");
    check("and has no model on its record until it is switched away from",
      app.tabRecord(2).doc === undefined || app.tabRecord(2).doc === null);
  }

  // --- background tabs learn about disk changes -------------------------------
  //
  // A tab that is not on screen has no live state to say whether its file moved
  // on disk, so the background check asks and records the answer on the tab.
  {
    const modifiedAt = new Map();
    const PLAN = "/home/x/notes/plan.md";
    const disk = new Map([[PLAN, "a\n"]]);
    const app = boot({ withTabs: true, disk, modifiedAt, quiet: true });
    app.setFileState({ ...BLANK, currentFilePath: PLAN, fileMtime: "2026-09-07T10:00:00.000Z" });
    app.newTab();

    await app.checkBackgroundDiskChanged();
    check("an unchanged background file is not marked", app.tabRecord(1).file.diskChanged === false);

    modifiedAt.set(PLAN, "2026-09-07T12:00:00.000Z");
    await app.checkBackgroundDiskChanged();
    check("a background tab sees its file change on disk", app.tabRecord(1).file.diskChanged === true);
    check("and the tab on screen is not marked by it", app.fileState().diskChanged === false);
  }

  // A tab restored from a page load and never shown keeps its mark on the record
  // until it is.
  {
    const modifiedAt = new Map([["/home/x/other.md", "2026-09-07T12:00:00.000Z"]]);
    const app = boot({
      withTabs: true, modifiedAt, quiet: true,
      disk: new Map([["/home/x/other.md", "b\n"]]),
      seed: {
        "mandy-tabs": JSON.stringify({ order: [1, 2], active: 1, seq: 2 }),
        "mandy-tab-2-path": "/home/x/other.md",
        "mandy-tab-2-mtime": "2026-09-07T10:00:00.000Z",
      },
    });
    await app.checkBackgroundDiskChanged();
    check("a tab never shown is marked when its file has changed",
      app.tabRecord(2).diskChanged === true);
  }

  // --- stage 4 slice 3: an operation holds the tab it started on -----------
  //
  // The switch lock keeps the screen still under an operation, so these move it
  // by hand, the one way past the lock a test has: the operation counter is the
  // lock's input, and it is set back for the length of the switch alone.
  {
    const withLockOff = (app, fn) => {
      const held = app.operationCount();
      app.setOperations(0);
      try { return fn(); } finally { app.setOperations(held); }
    };
    const FILE = "/home/x/f.md";

    // A save that moves the screen during its one await. Saving to a path other
    // than the open file asks nothing of the disk, so the await in front of the
    // write is the overwrite question's own and the move lands in it. The save
    // must write nothing, and the tab on screen must take no file name from it.
    {
      const disk = new Map([[FILE, "original\n"]]);
      const app = boot({ withTabs: true, disk, quiet: true });
      app.editor.innerHTML = "<p>tab one</p>";
      const saving = app.saveFile("/home/x/other.md");
      withLockOff(app, () => app.newTab());
      const saved = await saving;
      check("a save whose document moved on writes nothing",
        saved === false && !disk.has("/home/x/other.md") && disk.get(FILE) === "original\n");
      check("and the tab on screen takes no file name from it",
        app.label() === "Untitled" && app.fileState().currentFilePath === null);
    }

    // A save whose write is still in flight when the screen moves on. The write
    // is the tab's, so the file, the saved mark and the storage are recorded on
    // that tab, and the tab showing takes nothing from it.
    {
      const writing = deferred();
      const disk = new Map([[FILE, "original\n"]]);
      const app = boot({ withTabs: true, disk, holdWrite: writing, quiet: true });
      app.editor.innerHTML = "<p>tab one</p>";
      const saving = app.saveFile("/home/x/other.md");
      await Promise.resolve();
      withLockOff(app, () => app.newTab());
      writing.resolve();
      const saved = await saving;
      check("a save that finishes after its tab moved still reports success", saved === true);
      check("and writes the document it started on",
        (disk.get("/home/x/other.md") || "").includes("tab one"));
      const record = app.tabRecord(1).file;
      check("the save is recorded on the tab it came from",
        record.currentFilePath === "/home/x/other.md" && record.isDirty === false);
      check("and the tab on screen takes no file name from it",
        app.label() === "Untitled" && app.fileState().currentFilePath === null);
    }

    // The same, with a document whose save would not read back as shown: the
    // reminder at Save is about the tab that saved, which is no longer on
    // screen, so nothing is said; on screen, it is said once.
    {
      const writing = deferred();
      const disk = new Map([[FILE, "original\n"]]);
      const app = boot({ withTabs: true, disk, holdWrite: writing, quiet: true, writeDiffers: true });
      app.editor.innerHTML = "<p>tab one</p>";
      const saving = app.saveFile("/home/x/other.md");
      await Promise.resolve();
      withLockOff(app, () => app.newTab());
      writing.resolve();
      const saved = await saving;
      check("a diverging save finished after its tab moved → true, and no reminder",
        saved === true && !app.notices.some((n) => /will not reopen/.test(n)));
    }
    {
      const disk = new Map([[FILE, "original\n"]]);
      const app = boot({ withTabs: true, disk, quiet: true, writeDiffers: true });
      app.editor.innerHTML = "<p>tab one</p>";
      const saved = await app.saveFile("/home/x/other.md");
      check("a diverging save on the tab on screen → true, and one reminder",
        saved === true && app.notices.filter((n) => /^Saved, but this will not reopen/.test(n)).length === 1);
    }

    // An open waiting on the fetch when the screen moves on. Its text must not
    // be loaded into the tab that is showing.
    {
      const hold = deferred();
      const disk = new Map([["/home/x/g.md", "from disk\n"]]);
      const app = boot({ withTabs: true, hold, disk, quiet: true });
      const opening = app.openFile("/home/x/g.md");
      await Promise.resolve();
      withLockOff(app, () => app.newTab());
      hold.resolve();
      const opened = await opening;
      check("an open whose document moved on loads nothing into the tab on screen",
        opened === false && app.editor.innerHTML === "");
      check("and that tab names no file", app.label() === "Untitled");
    }

    // With no move, the same save goes through: the binding is a check, not a
    // refusal of every save.
    {
      const disk = new Map([[FILE, "original\n"]]);
      const app = boot({ withTabs: true, disk, quiet: true });
      app.editor.innerHTML = "<p>tab one</p>";
      app.setFileState({ ...BLANK, currentFilePath: FILE, fileMtime: "2026-09-07T10:00:00.000Z" });
      const saved = await app.saveFile(FILE);
      check("a save that stays on its tab reports success", saved === true);
      check("and writes the document", disk.get(FILE) !== "original\n");
    }
  }
}
