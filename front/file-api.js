// Server-backed open/save. Only loaded by the app itself — exported HTML files
// have no server behind them and keep their own blob download instead.

const fileDialog = document.getElementById("fileDialog");
const dialogTitle = document.getElementById("dialogTitle");
const dialogClose = document.getElementById("dialogClose");
const dialogPathBar = document.getElementById("dialogPathBar");
const dialogEntries = document.getElementById("dialogEntries");
const dialogSaveRow = document.getElementById("dialogSaveRow");
const dialogFilename = document.getElementById("dialogFilename");
const dialogSaveCancel = document.getElementById("dialogSaveCancel");
const dialogSaveConfirm = document.getElementById("dialogSaveConfirm");
// Built by toolbar.js's buildToolbarPath(), app variant only — undefined in
// every test stub that does not load toolbar.js for real, which is why every
// use of it below is guarded.
const toolbarPath = document.getElementById("toolbarPath");

let currentFilePath = null;
// Edited since the last open or save. Autosave is unaware of the file on disk,
// so without this the toolbar shows a filename that may be nothing like the
// bytes it names.
let isDirty = false;
// The file's mtime as we last read or wrote it — the baseline every staleness
// check measures against. The document diverging from disk is the mirror image
// of `isDirty`: that one is our edits, this one is everybody else's.
let fileMtime = null;
let diskChanged = false;
// The undo.js position id that counts as clean — the state as of the last
// open, reload, save or new document. null means there is none to return to this
// session (e.g. edits carried across a reload, whose undo history did not
// survive it), so the document stays dirty until the next real save.
let cleanPosition = null;
let dialogMode = "open";
// Last visited directory, reused between openings and across reloads — walking
// back to the same folder every session is the kind of friction you only notice
// by having to do it.
let dialogDir = localStorage.getItem(documentKey("dir"));
let saveResolver = null;
// The tab "Open in new tab" made for the dialog to fill, until a file is
// picked. Cancelling closes it again, so backing out of the action leaves the
// bar as it was rather than holding an Untitled tab nobody asked for.
let openDialogTab = null;
// Cached from the one successful /api/home probe in checkServerAvailable, so
// the toolbar's directory display can collapse it to "~" the way a shell
// prompt does. null until the first check lands; renderToolbarPath() just
// shows the path in full until then.
let homeDir = null;

// What the bar draws the active tab from. Only this module knows any of it, and
// a background tab's copy is the same three fields sitting in its parked bundle
// — which is what lets tabs.js draw every tab through one function rather than
// one for the document on screen and another for the rest.
function fileDescriptor() {
  return { path: currentFilePath, isDirty, diskChanged };
}

function tildeCollapse(path) {
  if (homeDir && (path === homeDir || path.startsWith(homeDir + "/"))) {
    return "~" + path.slice(homeDir.length);
  }
  return path;
}

// The chrome's second render target for the open file's path, alongside the
// tab bar's own filename — the directory rather than the name, so two tabs
// that share a filename are still told apart without a hover. Reads the
// *active* document only, the same as every other renderCurrentFile consumer.
function renderToolbarPath() {
  if (!toolbarPath) return;
  const dir = currentFilePath ? parentDir(currentFilePath) : null;
  const text = dir ? tildeCollapse(dir) : "";
  // Same fix as the file dialog's own path bar: direction: rtl (to clip
  // from the left) reorders neutral characters — "~", "/" — by the bidi
  // algorithm's own rules once the container is RTL, not just the visible
  // truncation, so "~/dev/Saar/docs" was rendering as "dev/Saar/docs/~".
  // An inner dir="ltr" span keeps the path itself in logical order; only
  // the ellipsis position is still decided by the outer RTL.
  toolbarPath.innerHTML = "";
  const pathText = document.createElement("span");
  pathText.dir = "ltr";
  pathText.textContent = text;
  toolbarPath.appendChild(pathText);
  toolbarPath.title = dir || "";
}

// The single "the active document's identity changed" hook: every setDirty,
// setDiskChanged, setCurrentFile and adopt ends here, so the bar redraws from
// the one place the text label used to. That label was a `#currentFile` span
// saying `plan.md (edited, disk changed)` for the one document Mandy could
// hold; the same sentence is now a dot plus a title on the tab, and
// drawing it belongs to whoever owns the list.
//
// Nothing to draw into without tabs.js, which is a configuration only the test
// suites produce: an exported document ships no file-api.js at all.
function renderCurrentFile() {
  renderToolbarPath();
  if (typeof renderTabBar === "function") renderTabBar();
}

// Persisted for the same reason the path is: autosave keeps unsaved edits
// across a reload, so a flag that reset on load would show a clean filename
// over a document that does not match the file — the one lie this indicator
// exists to prevent.
function setDirty(dirty) {
  if (isDirty === dirty) return;
  isDirty = dirty;

  if (dirty) {
    localStorage.setItem(documentKey("dirty"), "1");
  } else {
    localStorage.removeItem(documentKey("dirty"));
  }
  renderCurrentFile();
}

function setDiskChanged(changed) {
  if (diskChanged === changed) return;
  diskChanged = changed;
  renderCurrentFile();
}

// The one place a document is declared clean: open, reload, save and new all
// call this instead of setDirty(false) directly, because being clean is more
// than isDirty being false — it is also the position undo should be measured
// against from here on.
function markClean() {
  cleanPosition = undoPosition();
  setDirty(false);
}

// Persisted for the same reason the dirty flag is: autosave restores the
// document across a browser reload, and a baseline that reset to null would make
// the first check report a file nobody has touched as changed.
//
// Setting a new baseline always clears the flag, because the three callers —
// open, reload, save — are exactly the moments the document and the file are
// back in step.
function setFileMtime(modified) {
  fileMtime = modified || null;
  if (fileMtime) {
    localStorage.setItem(documentKey("mtime"), fileMtime);
  } else {
    localStorage.removeItem(documentKey("mtime"));
  }
  setDiskChanged(false);
}

// Persisted alongside the content so a reload keeps saving to the same file
// rather than silently reverting to "untitled" and prompting again.
function setCurrentFile(filePath) {
  currentFilePath = filePath;
  if (filePath) {
    localStorage.setItem(documentKey("path"), filePath);
  } else {
    localStorage.removeItem(documentKey("path"));
  }
  renderCurrentFile();
}

// Only restore the path if the content is being restored too. When app.js is
// about to fall back to welcome.md there is no file behind what you see, and
// showing one would point Ctrl+S at a document you are not looking at.
//
// Two callers: the page load below, and fileAdoptStored() when a tab this
// session has never shown is switched into. A tab restored from a page load is
// an id and six storage keys, so bringing one to the front asks the same
// question a page load asks — which is why it is this function again rather
// than a second reading of the same three keys somewhere else.
function restoreCurrentFile() {
  if (!isBlankMarkdown(storedDocument())) {
    isDirty = localStorage.getItem(documentKey("dirty")) === "1";
    fileMtime = localStorage.getItem(documentKey("mtime"));
    setCurrentFile(localStorage.getItem(documentKey("path")));
  } else {
    localStorage.removeItem(documentKey("path"));
    localStorage.removeItem(documentKey("dirty"));
    localStorage.removeItem(documentKey("mtime"));
  }
}

restoreCurrentFile();
// The bar's first draw. Everything later comes through renderCurrentFile() off
// a state change, but the opening one has nothing to hang off — and it cannot
// live at the end of tabs.js, which loads first and so would be calling
// fileDescriptor() before this file has defined it. The restore above only
// renders when it finds a document, so a blank session needs this too.
renderCurrentFile();

// Called by app.js once, right after its own startup undoReset() has minted
// the id for whichever document just loaded — restored, welcome or exported.
// Only worth recording as clean when the restored flag agrees: a document that
// carried unsaved edits across the reload has no undo history to return to
// either (undo.js's stack does not survive one), so there is no position left
// to call clean until the next real save.
function initUndoBaseline() {
  if (!isDirty) cleanPosition = undoPosition();
}

// The per-tab half of this module's state, moved whole rather than field by
// field. A tab is a whole document, so the file it names, both
// staleness flags, the savepoint and the folder its dialog last browsed all
// belong to the tab rather than to the session.
//
// Neither function touches localStorage. What gets persisted and under which
// key is the caller's business, exactly as undoPark()/undoAdopt() leave
// persistence alone -- these move what is in memory and nothing else.
//
// **They have to be called in the same swap as undo.js's pair**, because
// cleanPosition is an id minted inside one history bundle: nextId counts from
// zero per bundle, so tab A's id 7 and tab B's id 7 name different states.
// Adopt a cleanPosition without the history it was minted in and a dirty
// document reports clean, which switches off the unsaved-work guard on Open and
// Reload *and* the beforeunload warning at the same time -- and it only
// misfires when two tabs' edit counts happen to line up, so no manual pass
// finds it.
function filePark() {
  const parked = {
    currentFilePath,
    isDirty,
    fileMtime,
    diskChanged,
    cleanPosition,
    dialogDir,
  };
  fileAdopt(null);
  return parked;
}

// `fileAdopt(null)` is a document with nothing behind it on disk: what a fresh
// tab starts as, and what closing the last one leaves. The dialog directory
// resets to null with the rest, so the tab that lands has its own answer to
// "where does Open start" rather than inheriting whichever folder the outgoing
// tab was browsing. Seeding a new tab's directory from the tab that spawned it
// is a different question and belongs to whoever creates the tab.
function fileAdopt(bundle) {
  currentFilePath = bundle ? bundle.currentFilePath : null;
  isDirty = bundle ? bundle.isDirty : false;
  fileMtime = bundle ? bundle.fileMtime : null;
  diskChanged = bundle ? bundle.diskChanged : false;
  cleanPosition = bundle ? bundle.cleanPosition : null;
  dialogDir = bundle ? bundle.dialogDir : null;
  renderCurrentFile();
}

// The adopt for a tab with no bundle to adopt: whatever its own storage keys
// say. Not the same as `fileAdopt(null)`, which is a document that has never
// had a file — this one is a document whose file survived a page load while its
// undo history did not.
//
// Ordering, both halves of it enforced by the caller (tabs.js): the active tab
// id must already have flipped, since every key here resolves through
// documentKey, and undoAdopt must already have run, since initUndoBaseline
// mints the clean savepoint inside whichever history is now live.
function fileAdoptStored() {
  fileAdopt(null);
  restoreCurrentFile();
  dialogDir = localStorage.getItem(documentKey("dir"));
  // A restored document that carried unsaved edits has no history to undo back
  // to, so it stays dirty until the next real save — exactly as it does on a
  // page load, and for the same reason.
  initUndoBaseline();
  renderCurrentFile();
}

// Every model edit lands here, since each one dispatches input once it has
// rendered. Loading a document does not, which is why opening a file does not
// trip this — and applying an undo/redo snapshot does, deliberately
// (see undo.js): that is what lets undoing back to cleanPosition report clean
// again instead of the flag only ever latching true. undo.js registers its own
// input listener first, so undoPosition() already reflects the post-edit id by
// the time this one runs.
editor.addEventListener("input", () => {
  const pos = undoPosition();
  setDirty(pos === null || cleanPosition === null || pos !== cleanPosition);
});

// Starting a new document drops the file association: app.js has already
// emptied the editor and the autosave, and without this a reload would show a
// filename with no content behind it, one Ctrl+S away from truncating the real
// file. app.js registers its handler first and the dispatcher awaits it, so
// this runs after its dialog has been answered: cancel leaves content in place
// and the blank check correctly does nothing. Clear does not get this hook —
// it stays open on the same file, so there is no association to drop.
onToolbarAction("new", () => {
  // Nothing to drop once New makes a tab: tabs.js has already parked
  // the outgoing document's file state and adopted a blank one, so the document
  // this would clear is a fresh tab that never had a file. Without this it
  // would still be a no-op — the fields are already null — but it would write
  // the new tab's keys to say so, which is a second module answering a question
  // it no longer has.
  if (typeof newTab === "function") return;

  let blank = false;
  try {
    blank = isBlankMarkdown(documentMarkdown());
  } catch {
    // A document the emitter refuses is not blank, so the association stays.
  }
  if (blank) {
    markClean();
    setFileMtime(null);
    setCurrentFile(null);
  }
});

function parentDir(filePath) {
  const parent = filePath.split("/").slice(0, -1).join("/");
  return parent || null;
}

function joinPath(dir, name) {
  if (!dir) return name;
  return dir.endsWith("/") ? dir + name : `${dir}/${name}`;
}

// ── Dialog ───────────────────────────────────────────────────────────────────

// How many file operations are running. A counter rather than a flag because
// they nest: saveCurrentOrPrompt calls saveFileAs calls saveFile, and each
// takes its own turn.
let fileOperations = 0;

// The dialog's own visibility is the single source of truth for whether it is
// up -- closeDialog is the one close point and the two show functions are the
// only open ones -- so this reads it rather than keeping a second flag that
// could disagree with what is on screen.
function fileDialogIsOpen() {
  return fileDialog.style.display === "flex";
}

// True while the document must not be swapped underneath an operation that has
// already decided which file it is acting on. Every such operation
// has an await between naming a path and reading or writing the bytes -- the
// worst is saveFile, which takes a path, then awaits confirmOverwrite and
// possibly the whole save browser, and only then asks the model for the
// document's markdown. Switch
// tabs in that window and one document's content goes over another document's
// file, with the toast reporting success.
//
// The dialog counts as in flight in its own right: showOpenDialog returns as
// soon as the dialog is rendered, and the pick arrives later on a click, so the
// counter alone would leave the whole picking phase unguarded.
//
// checkDiskChanged and checkServerAvailable are deliberately outside this. They
// run on every window focus and every visibilitychange, and locking on them
// would refuse switches at moments with nothing on screen to explain why.
function fileOperationInFlight() {
  return fileOperations > 0 || fileDialogIsOpen();
}

// Wraps one operation in a turn of the counter. `finally` rather than a trailing
// decrement because every one of these can throw or return early, and a counter
// that leaked a turn would refuse every switch for the rest of the session.
//
// The five operations each keep their body in a `…Body` function and expose a
// two-line wrapper, rather than taking the turn inline. That way the guard is
// visible at the top of each one and the bodies are untouched -- an inline
// try/finally would re-indent all five and bury the guard inside the thing it
// is guarding. Callers only ever see the wrapper, so a nested call takes its own
// turn, which is exactly why this counts rather than latches.
async function duringFileOperation(run) {
  fileOperations += 1;
  try {
    return await run();
  } finally {
    fileOperations -= 1;
  }
}

function closeDialog() {
  fileDialog.style.display = "none";
  if (saveResolver) {
    saveResolver(null);
    saveResolver = null;
  }
  // After the dialog is hidden, not before: an open dialog refuses the switch
  // that closing the active tab is.
  if (openDialogTab !== null) {
    const id = openDialogTab;
    openDialogTab = null;
    closeTab(id);
  }
}

// Three kinds of row share one list — go up, go in, open — and the palette has
// one accent to spend, so telling them apart on colour alone cannot carry it.
// The glyph is the channel that does: a silhouette in a fixed gutter, read
// before any of the text is. Same inline-SVG idiom as notify.js's severity
// icons, stroked in currentColor, so each glyph takes the colour its own row
// already carries rather than needing a rule of its own.
const DIALOG_GLYPHS = {
  up: '<path d="M12 19V6"/><path d="M5 12l7-7 7 7"/>',
  dir:
    '<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5' +
    'a2 2 0 0 1-2-2z"/>',
  file:
    '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/>' +
    '<path d="M14 3v5h5"/>',
  enter: '<path d="M9 6l6 6-6 6"/>',
};

function dialogGlyph(kind, className) {
  const span = document.createElement("span");
  span.className = className;
  span.innerHTML =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" ' +
    'aria-hidden="true">' +
    DIALOG_GLYPHS[kind] +
    "</svg>";
  return span;
}

async function loadDir(dirPath) {
  const url = dirPath
    ? `/api/browse?path=${encodeURIComponent(dirPath)}`
    : "/api/browse";

  let data;
  try {
    const res = await fetch(url);
    data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
  } catch (err) {
    // A remembered directory outlives the folder it names: move or delete it
    // between sessions and every Open lands on an error about a path the user
    // has no way to correct from inside the dialog. Forget it and start from
    // home instead. Only one retry — the second call passes no path, so a
    // failure there is the server, not the folder.
    if (dirPath) {
      localStorage.removeItem(documentKey("dir"));
      return loadDir(null);
    }
    notify("Failed to browse directory: " + err.message, { severity: "error" });
    return;
  }

  dialogDir = data.path;
  localStorage.setItem(documentKey("dir"), data.path);
  // Tilde-collapsed now rather than clipped from the left with direction:
  // rtl — the same fix renderToolbarPath() needed, since this text is a
  // plain string with no inner dir="ltr" span and the RTL trick reorders
  // neutral characters as well as truncating. Tilde-collapsing shortens most
  // paths enough on its own; the CSS text-overflow: ellipsis on
  // .file-dialog-path is the fallback for what is still too long, and now
  // clips from the right like ordinary text instead of the left.
  dialogPathBar.textContent = tildeCollapse(data.path);
  dialogPathBar.title = data.path;
  dialogEntries.innerHTML = "";
  // The list keeps its height between directories, so it keeps its scroll
  // offset too, and a long directory left scrolled would hide the next one's
  // parent row above the fold.
  dialogEntries.scrollTop = 0;

  if (data.parent) {
    const up = document.createElement("div");
    up.className = "dialog-entry is-up";
    up.appendChild(dialogGlyph("up", "dialog-entry-glyph"));
    // The arrow is the glyph's job now, so the text is the name alone — which
    // is also what puts it in the same column as every other row's name.
    const upName = document.createElement("span");
    upName.className = "dialog-entry-name";
    upName.textContent = "parent directory";
    up.appendChild(upName);
    up.addEventListener("click", () => loadDir(data.parent));
    dialogEntries.appendChild(up);
  }

  for (const entry of data.entries) {
    const row = document.createElement("div");
    row.className = `dialog-entry ${entry.isDir ? "is-dir" : "is-file"}`;
    row.appendChild(
      dialogGlyph(entry.isDir ? "dir" : "file", "dialog-entry-glyph")
    );

    const name = document.createElement("span");
    name.className = "dialog-entry-name";
    name.textContent = entry.isDir ? entry.name + "/" : entry.name;
    row.appendChild(name);

    // A directory's right edge is a chevron where a file's is its date, so the
    // two differ in silhouette at rest rather than only on hover — and the
    // chevron says the click goes somewhere instead of opening something.
    if (entry.isDir) {
      row.appendChild(dialogGlyph("enter", "dialog-entry-enter"));
    }

    if (entry.modified) {
      const modified = document.createElement("span");
      modified.className = "dialog-entry-modified";
      modified.textContent = new Date(entry.modified).toLocaleDateString();
      row.appendChild(modified);
    }

    row.addEventListener("click", async () => {
      if (entry.isDir) {
        loadDir(joinPath(data.path, entry.name));
      } else if (dialogMode === "open") {
        // Asked here rather than when the dialog opens, so browsing and
        // changing your mind costs nothing. The notify backdrop sits above
        // .file-dialog, so the question lands over the browser and cancelling
        // leaves it open on the same directory.
        const target = joinPath(data.path, entry.name);
        const proceed = await confirmDiscard({
          title: "Open another file?",
          discardLabel: "Discard and open",
        });
        if (!proceed) return;
        // Picked, so the tab stays: it is the one the file opens into.
        openDialogTab = null;
        closeDialog();
        // A file picked here ends the way New does, at its top with a caret
        // in it: the dialog that had the focus is gone, and without this
        // typing lands nowhere until a tab switch focuses the editor
        // (tasks/open-leaves-no-caret.md). Here rather than in openFile,
        // which Reload also calls, and only if the file landed on the tab
        // still on screen.
        const tab = operationTab();
        openFile(target).then((opened) => {
          if (opened === true && stillOnTab(tab)) showDocumentStart();
        });
      } else {
        dialogFilename.value = entry.name;
        dialogFilename.focus();
      }
    });

    dialogEntries.appendChild(row);
  }

  if (!data.entries.length && !data.parent) {
    dialogEntries.innerHTML = '<div class="dialog-empty">Nothing here</div>';
  }
}

async function showOpenDialog() {
  dialogMode = "open";
  dialogTitle.textContent = "Open file";
  dialogSaveRow.style.display = "none";
  fileDialog.style.display = "flex";
  await loadDir(dialogDir);
}

function showSaveDialog() {
  return new Promise((resolve) => {
    dialogMode = "save";
    saveResolver = resolve;
    dialogTitle.textContent = "Save file";
    dialogSaveRow.style.display = "flex";
    dialogFilename.value = currentFilePath
      ? currentFilePath.split("/").pop()
      : "document.md";
    fileDialog.style.display = "flex";
    // Save-as starts beside the file you are editing, and otherwise wherever
    // you last browsed. Passing null here would fall back to the server's home
    // directory, which is neither.
    loadDir(currentFilePath ? parentDir(currentFilePath) : dialogDir).then(() => {
      dialogFilename.focus();
      dialogFilename.select();
    });
  });
}

function confirmSaveName() {
  const name = dialogFilename.value.trim();
  if (!name) return;

  const finalName = /\.(md|markdown|txt)$/i.test(name) ? name : name + ".md";
  const filePath = joinPath(dialogDir, finalName);

  fileDialog.style.display = "none";
  if (saveResolver) {
    saveResolver(filePath);
    saveResolver = null;
  }
}

// ── The unsaved-work guard ───────────────────────────────────────
//
// One function for every action that throws the open document away: Open,
// Reload and New. They used to disagree — Reload asked, Open did not, and New
// (then called Clear) asked without ever mentioning the file or whether
// anything was unsaved — which made the presence of a dialog a bad signal
// about how much was at stake.
//
// Three buttons rather than two, which is the whole reason ask() takes an
// action list instead of being a confirm() wrapper. A two-way dialog asks the
// user to choose between losing their work and abandoning what they were doing,
// when the thing they actually want is almost always neither.
//
// Returns true when the caller should go ahead: nothing to lose, the user
// saved, or the user chose to discard.

function documentIsDirty() {
  return isDirty;
}

async function confirmDiscard({ title, detail = "", discardLabel = "Discard" }) {
  if (!isDirty) return true;

  const name = currentFilePath ? currentFilePath.split("/").pop() : null;
  const subject = name ? `Unsaved edits to ${name}` : "Unsaved edits";
  const message = `${subject} will be lost.${detail ? " " + detail : ""}`;

  const choice = await ask(message, {
    title,
    severity: "warn",
    actions: [
      { label: "Cancel", value: "cancel", variant: "quiet", default: true },
      { label: discardLabel, value: "discard", variant: "danger" },
      { label: "Save", value: "save" },
    ],
    // Escape, the backdrop and the close button must not read as agreement:
    // this dialog's whole job is to stop work disappearing without an answer.
    dismiss: "cancel",
  });

  if (choice === "cancel") return false;
  if (choice === "discard") return true;

  // Save can still fail or be called off — a document with no path opens the
  // save dialog, an overwrite of a file that moved asks again, and the write
  // itself can error. In every one of those the edits are still unsaved, so the
  // action that prompted this must not go ahead either.
  return saveBeforeDiscard();
}

// ── Binding ──────────────────────────────────────────────────────────────────
//
// Stage 4's decision 4 (docs/REWRITE.md): every operation holds the tab it
// started on, and checks that the screen is still on it before each thing it
// writes -- the document, the file state, the autosave. The switch lock keeps
// the screen where it was for the length of an operation; this is the answer if
// the lock ever fails, so that the wrong document is never written to a file or
// to the wrong tab's storage. An operation that finds the screen has moved on
// stops and says so, rather than finishing against a document it no longer
// holds.
//
// Read at the operation's start, never from a default parameter: a toolbar
// handler is called with the item it was clicked on, and that would bind the
// item.
function operationTab() {
  return typeof activeTabId === "undefined" ? null : activeTabId;
}

function stillOnTab(tab) {
  return operationTab() === tab;
}

function reportTabMoved(verb) {
  notify(`Nothing was ${verb}: the document changed tab while it was being handled.`, {
    severity: "error",
  });
  return false;
}

// ── Open / Save ──────────────────────────────────────────────────────────────

async function openFile(filePath) {
  const tab = operationTab();
  return duringFileOperation(() => openFileBody(filePath, tab));
}

async function openFileBody(filePath, tab) {
  let data;
  try {
    const res = await fetch(`/api/file?path=${encodeURIComponent(filePath)}`);
    data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
  } catch (err) {
    // By path, because Reload all can raise this for several tabs in one run.
    // A name alone would merge two missing README.md files in different
    // folders into one toast that reads as one file failing twice.
    notify(`Failed to open ${tildeCollapse(filePath)}: ${err.message}`, { severity: "error" });
    return false;
  }

  if (!stillOnTab(tab)) return reportTabMoved("opened");
  // Nothing is awaited from here to the end, so the tab this checked is the
  // tab the file state lands on. The maths typesets inside the render.
  loadDocumentMarkdown(data.content);
  flushAutosave();
  // History does not cross a document boundary. Undo handing back the previous
  // file's text would leave it under this file's path, one Ctrl+S from being
  // written there. Reload comes through here too, which is right: discarding
  // local changes is the whole point of it.
  undoReset();
  markClean();
  setFileMtime(data.modified);
  setCurrentFile(data.path);
  return true;
}

// Re-reads the open file, discarding whatever the editor holds — which is the
// point of it, since this is also the only way to throw local changes away. So
// it asks when there are edits to lose.
//
// Returns true when the file was reloaded. `announce: false` skips the success
// toast and nothing else, for Reload all, which shows one toast for the whole
// run. The toolbar hands a handler the item it was clicked on, so the menu's
// Reload is registered as `() => reloadFile()` and the item is never read as
// options.
async function reloadFile({ announce = true } = {}) {
  const tab = operationTab();
  return duringFileOperation(() => reloadFileBody(tab, announce));
}

async function reloadFileBody(tab, announce) {
  if (!currentFilePath) {
    notify("No file is open to reload.", { severity: "info" });
    return false;
  }

  const name = currentFilePath.split("/").pop();
  const proceed = await confirmDiscard({
    title: "Reload from disk?",
    discardLabel: "Discard and reload",
  });
  if (!proceed) return false;
  if (!stillOnTab(tab)) return reportTabMoved("reloaded");

  // A reload of an unchanged file changes nothing on screen, so without this
  // there is no way to tell it happened — and it must be gated on the read
  // actually succeeding, or a file that has since been deleted reports
  // "Reloaded!" over the document it failed to replace. A toast rather than a
  // flash on the button: the button is a menu item now, and the menu has closed
  // behind the click long before any flash on it would be seen.
  // Nested, so it takes its own turn of the counter. It binds the tab it finds
  // here, which the check above has just confirmed is the one this reload began on.
  if (!(await openFile(currentFilePath))) return false;
  if (announce) notify(`Reloaded ${name} from disk.`, { severity: "success" });
  return true;
}

async function statFile(filePath) {
  const res = await fetch(
    `/api/file?path=${encodeURIComponent(filePath)}&stat=1`,
  );
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

// Nothing here recovers, merges or reloads on its own — it only stops the
// toolbar claiming a file matches a document it no longer matches. What to do
// about it is the user's call: Reload takes the file, Save takes the document.
let checkingDisk = false;

async function checkDiskChanged() {
  if (!currentFilePath || !fileMtime || checkingDisk) return;
  checkingDisk = true;
  try {
    const { modified } = await statFile(currentFilePath);
    setDiskChanged(Boolean(modified) && modified !== fileMtime);
  } catch {
    // A file that has been deleted or renamed under us is a different problem,
    // and an alert on every window focus would be no way to raise it.
  } finally {
    checkingDisk = false;
  }
}

// The one place the flag has teeth. Writing over a file that changed after we
// read it destroys those changes, and Mandy has no merge to offer — so this is
// the last point at which the choice is still the user's.
async function confirmOverwrite(filePath) {
  if (filePath !== currentFilePath || !fileMtime) return "overwrite";

  let modified;
  try {
    ({ modified } = await statFile(filePath));
  } catch {
    // Cannot tell. The save itself is about to report anything really wrong.
    return "overwrite";
  }
  if (!modified || modified === fileMtime) return "overwrite";

  setDiskChanged(true);
  const name = filePath.split("/").pop();
  // Three buttons for the same reason the discard guard has three: Cancel and
  // Overwrite ask the user to choose between losing somebody else's work and
  // losing their own, and the way out of that is to write somewhere else. Save
  // As cannot loop back here — the new path is not currentFilePath, so the
  // check above returns early.
  return ask(
    `${name} changed on disk since you opened it. Saving replaces whatever ` +
      "changed it, and Mandy has no merge to offer.",
    {
      title: "Overwrite the newer file?",
      severity: "warn",
      actions: [
        { label: "Cancel", value: "cancel", variant: "quiet", default: true },
        { label: "Overwrite", value: "overwrite", variant: "danger" },
        { label: "Save as\u2026", value: "save-as" },
      ],
      dismiss: "cancel",
    },
  );
}

async function saveFile(filePath) {
  const tab = operationTab();
  return duringFileOperation(() => saveFileBody(filePath, tab));
}

async function saveFileBody(filePath, tab, leaving = false) {
  if (!stillOnTab(tab)) return reportTabMoved("saved");
  const overwrite = await confirmOverwrite(filePath);
  if (overwrite === "cancel") return false;
  // The overwrite question is asked of the user, and the screen can move while
  // it is up. Checked again before anything is read or written.
  if (!stillOnTab(tab)) return reportTabMoved("saved");
  if (overwrite === "save-as") return saveFileAsBody(tab, leaving);

  // Null when the document cannot be written as it stands, which has already
  // been reported; the edits are still unsaved, so this answers false like any
  // other failed save and whatever was waiting on it does not go ahead.
  const markdown = documentMarkdownFor("save");
  if (markdown === null) return false;
  // What the save warning would name in these bytes, asked now, of the
  // document they were made from; said only once the write has succeeded and
  // only if this tab is still the one on screen.
  const differs = writeWarningAtSave(markdown);

  let data;
  try {
    const res = await fetch("/api/file", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ path: filePath, content: markdown }),
    });
    data = await res.json();
    if (!res.ok) throw new Error(data.error || res.statusText);
  } catch (err) {
    notify("Failed to save file: " + err.message, { severity: "error" });
    return false;
  }

  // The file is on disk, and this save belongs to the tab it started on, wherever
  // the screen is now. On screen, the live state takes it; once that tab has
  // moved off, its parked record does, so the save lands on the tab that made it
  // and not on whichever tab is showing.
  if (stillOnTab(tab)) {
    markClean();
    setFileMtime(data.modified);
    setCurrentFile(data.path);
  } else if (typeof recordSaveOnTab === "function") {
    recordSaveOnTab(tab, data.path, data.modified);
  }
  // Reported here rather than at the two call sites so Save As is as loud as
  // Save. It used to be a flash on the toolbar's Save button, deliberately not
  // on whatever was clicked, because choosing Save from the split menu closed
  // the menu behind it and the flash went unseen. Every way in is a menu item
  // now, so there is no button left to flash and the toast is the whole answer.
  notify(`Saved ${data.path.split("/").pop()}`, { severity: "success" });
  if (differs && stillOnTab(tab)) writeWarningRemind(differs, leaving ? data.path.split("/").pop() : null);
  return true;
}

// Reports whether the document actually reached disk, which confirmDiscard
// needs: a Save the user backed out of must not clear the way for the action
// that was waiting on it.
async function saveCurrentOrPrompt() {
  const tab = operationTab();
  return duringFileOperation(() => saveCurrentOrPromptBody(tab));
}

// The same save, chosen at the unsaved-work question, whose document is about
// to be replaced. Its own entry rather than a parameter of the one above,
// which is a toolbar handler and is called with the item clicked. `leaving`
// tells the save warning that the document will not be on screen to point
// into (tasks/write-read-back-check.md, stage 4).
async function saveBeforeDiscard() {
  const tab = operationTab();
  return duringFileOperation(() => saveCurrentOrPromptBody(tab, true));
}

async function saveCurrentOrPromptBody(tab, leaving = false) {
  const target = currentFilePath || (await showSaveDialog());
  if (!target) return false;
  if (!stillOnTab(tab)) return reportTabMoved("saved");
  return saveFileBody(target, tab, leaving);
}

// Not named saveAs: FileSaver.js claims that global, and whichever loaded last
// would silently clobber the other.
async function saveFileAs() {
  const tab = operationTab();
  return duringFileOperation(() => saveFileAsBody(tab));
}

async function saveFileAsBody(tab, leaving = false) {
  const target = await showSaveDialog();
  if (!target) return false;
  if (!stillOnTab(tab)) return reportTabMoved("saved");
  return saveFileBody(target, tab, leaving);
}

// ── Wiring ───────────────────────────────────────────────────────────────────

// Without the file server (e.g. the statically hosted build, or the app
// server having died) there is nothing to open or save into, so say so on the
// buttons instead of failing on click. The carets go with them: a live menu
// over two dead buttons is worse than either.
//
// null until the first check lands, so the very first result always writes
// the DOM once, whichever way it goes.
let serverAvailable = null;
let checkingServer = false;

function setServerAvailable(available) {
  if (serverAvailable === available) return;
  serverAvailable = available;

  const buttons = [
    ...["open-file", "open-file-tab", "save-file", "reload-file", "reload-all-files", "save-as-file"].map((a) =>
      document.querySelector(`.toolbar [data-action="${a}"]`)
    ),
    ...["open-file", "save-file"].map((a) =>
      document.querySelector(`.toolbar [data-menu="${a}"]`)
    ),
  ];
  for (const btn of buttons) {
    if (!btn) continue;
    btn.disabled = !available;
    btn.style.opacity = available ? "" : "0.5";
    btn.style.cursor = available ? "" : "not-allowed";
    btn.title = available ? "" : "Unavailable: the Mandy file server is not running";
  }
}

// Was a startup-only probe: a server that died mid-session left the buttons
// claiming it was still there until the next full reload, and one brought up
// after a dead start never got noticed at all. Now it runs again on the same
// wake points checkDiskChanged does, so both directions self-correct without
// needing a reload.
async function checkServerAvailable() {
  if (checkingServer) return;
  checkingServer = true;
  try {
    const res = await fetch("/api/home");
    if (!res.ok) throw new Error(res.statusText);
    // A static host may rewrite unknown paths to index.html and answer 200,
    // so only a well-formed JSON reply counts as "the server is there".
    const data = await res.json();
    if (typeof data.home !== "string") throw new Error("Not the Mandy server");
    homeDir = data.home;
    renderToolbarPath();
    setServerAvailable(true);
  } catch {
    setServerAvailable(false);
  } finally {
    checkingServer = false;
  }
}

(async () => {
  await checkServerAvailable();
  // A page load restores the document from autosave without going near the
  // file, so the very first thing worth knowing is whether the two still
  // agree — but only if there is a server to ask. `focus` never fires for the
  // tab that already has it.
  if (serverAvailable) checkDiskChanged();
})();

onToolbarAction("open-file", showOpenDialog);
// New and Open as one action. newTab() returns null when the switch was
// refused, and then there is no tab to open into, so nothing is shown rather
// than an Open that would replace the document still on screen.
onToolbarAction("open-file-tab", () => {
  const id = newTab();
  if (id === null) return;
  openDialogTab = id;
  return showOpenDialog();
});
onToolbarAction("reload-file", () => reloadFile());
onToolbarAction("save-file", saveCurrentOrPrompt);
onToolbarAction("save-as-file", saveFileAs);

// Coming back to the window is when the server or the file are most likely to
// have changed underneath the app and cheapest to notice. Both events are
// needed — switching tabs within a window fires only `visibilitychange`,
// alt-tabbing back to the browser only `focus` — and each check drops the
// overlap when both fire.
window.addEventListener("focus", () => {
  checkServerAvailable();
  checkDiskChanged();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) {
    checkServerAvailable();
    checkDiskChanged();
  }
});
dialogClose.addEventListener("click", closeDialog);
dialogSaveCancel.addEventListener("click", closeDialog);
dialogSaveConfirm.addEventListener("click", confirmSaveName);

dialogFilename.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    confirmSaveName();
  }
});

fileDialog.addEventListener("click", (e) => {
  if (e.target === fileDialog) closeDialog();
});

// Lowercased rather than compared as written, which is undo.js's rule and is
// load-bearing here for a reason that is easy to miss: **Caps Lock changes
// `key` and leaves `shiftKey` alone**. With it on, Ctrl+S arrives as "S" with
// no shift, so the Save As branch below misses on the modifier and the Save
// branch misses on the letter — and the keystroke falls through to the
// browser's own Save Page As, which is the single outcome these bindings exist
// to prevent. Ctrl+O and Ctrl+Shift+P went the same way, the last one
// backwards: it tested for "P", and Caps Lock with Shift produces "p".
//
// `key` and not `code`: a non-Latin layout breaks this the same way and
// matching the physical key would fix that too, but it would also give a
// Dvorak user Save on the key that types "o". That one is a measurement
// nobody has made rather than a fix to guess at.
document.addEventListener("keydown", (e) => {
  const key = (e.key || "").toLowerCase();

  if (e.key === "Escape" && fileDialog.style.display === "flex") {
    closeDialog();
  }
  if ((e.ctrlKey || e.metaKey) && key === "o") {
    e.preventDefault();
    showOpenDialog();
  }
  if ((e.ctrlKey || e.metaKey) && e.shiftKey && key === "s") {
    e.preventDefault();
    saveFileAs();
  } else if ((e.ctrlKey || e.metaKey) && key === "s") {
    e.preventDefault();
    saveCurrentOrPrompt();
  }
});
