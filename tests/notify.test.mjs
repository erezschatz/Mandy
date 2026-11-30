// notify.js replaced every alert() and confirm() in front/. Two kinds of check
// here, because there are two ways this goes quietly wrong.
//
// The source-level ones are the important ones. Nothing about an alert() looks
// broken from inside the app — it pops up, it says the right words — so a call
// site that slips back to one is invisible until a user has ticked "prevent
// this page from creating additional dialogs" and their save failure vanishes.
// Same for the registries: a module that calls notify() from a bundle that does
// not ship notify.js throws ReferenceError inside a catch block, which is to
// say at exactly the moment something else has already gone wrong.
//
// The behavioural ones drive the real module against the DOM stub: what ask()
// resolves to, and that dismissing is not the same answer as agreeing.

import { readdirSync } from "node:fs";
import { loadSource, makeEl, readFront, walk } from "./dom.mjs";

const FRONT_JS = readdirSync(new URL("../front/", import.meta.url))
  .filter((f) => f.endsWith(".js"));

// Comments in this repo discuss alert() at length — notify.js's own header is
// mostly about why it exists — so the scan has to read code, not prose.
function code(file) {
  return readFront(file)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
}

function bundleOf(name) {
  return name === "app"
    ? [...readFront("index.html").matchAll(/src="\/([a-z-]+\.js)"/g)].map((m) => m[1])
    : [
        ...readFront("html-export.js")
          .match(/const ASSETS = \[(.*?)\];/s)[1]
          .matchAll(/"\/([^"]+\.js)"/g),
      ].map((m) => m[1]);
}

// A document with a tracked focus and a working classList: notify.js restores
// focus when a dialog closes and moves it around inside one, and neither shows
// up against the stub's no-op versions.
function makeDoc() {
  const body = makeEl("body");
  const doc = { body, activeElement: null };
  doc.createElement = (tag) => {
    const el = makeEl(tag);
    const classes = new Set();
    el.classList = {
      add: (c) => classes.add(c),
      remove: (c) => classes.delete(c),
      contains: (c) => classes.has(c),
    };
    el.focus = () => {
      doc.activeElement = el;
    };
    return el;
  };
  return doc;
}

function load(doc) {
  const timers = [];
  // Capture-phase window listeners, which is where busy() takes the keyboard.
  const captured = new Set();
  return {
    timers,
    captured,
    api: loadSource("notify.js", {
      document: doc,
      window: {
        addEventListener: (type, fn, capture) => {
          if (type === "keydown" && capture === true) captured.add(fn);
        },
        removeEventListener: (type, fn, capture) => {
          if (type === "keydown" && capture === true) captured.delete(fn);
        },
      },
      setTimeout: (fn, ms) => timers.push({ fn, ms }) && timers.length,
      clearTimeout: (id) => {
        if (timers[id - 1]) timers[id - 1].cleared = true;
      },
      console,
    }, "; return { notify, ask, askForInput, busy };"),
  };
}

const find = (doc, cls) => walk(doc.body).find((n) => n.className && n.className.includes(cls));
const textOf = (doc, cls) => {
  const node = walk(doc.body).find((n) => n.className === cls);
  return node ? node.textContent : null;
};
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

export default async function run(check) {
  // --- the registries and the call sites -----------------------------------

  for (const file of FRONT_JS) {
    const src = code(file);
    check(`${file} raises no alert()`, !/(^|[^.\w])alert\s*\(/.test(src));
    check(`${file} asks no confirm()`, !/(^|[^.\w])confirm\s*\(/.test(src));
  }

  // The same kind of scan for execCommand, moved here from the `execcommand`
  // suite when execcommand.js went with the old core in stage 4's slice 5. The
  // engine edits nothing behind the model: every `beforeinput` is cancelled,
  // and execCommand cannot be, since it fires `input` and never `beforeinput`
  // (measured in Chrome 152). So the only call allowed is the menu's Copy,
  // which edits nothing and raises the `copy` event the model answers.
  const commands = FRONT_JS.flatMap((file) =>
    [...code(file).matchAll(/execCommand\s*\(\s*([^)]*)\)/g)].map((m) => `${file}: ${m[1]}`));
  check(`front/ calls execCommand once, for the menu's Copy (${commands.join("; ") || "none"})`,
    commands.length === 1 && commands[0] === 'model-input.js: "copy"');
  check("and execcommand.js, its old door, is gone from every registry",
    !FRONT_JS.includes("execcommand.js") &&
      !/execcommand\.js/.test(readFront("index.html") + readFront("sw.js") + readFront("html-export.js")));

  for (const variant of ["app", "export"]) {
    const bundle = bundleOf(variant);
    const callers = bundle.filter(
      (f) => f !== "notify.js" && /(^|[^.\w])(notify|ask)\s*\(/.test(code(f)),
    );
    check(`${variant}: something in the bundle notifies`, callers.length > 0);
    check(
      `${variant}: ships notify.js for ${callers.length} caller(s)`,
      bundle.includes("notify.js"),
    );
    // It has to run before them, the same reason toolbar.js does.
    check(
      `${variant}: notify.js loads before its callers`,
      bundle.indexOf("notify.js") < Math.min(...callers.map((f) => bundle.indexOf(f))),
    );
  }

  // Offline, the app boots from the service worker's cache. A shell missing
  // this file loads an editor whose every error path throws.
  check(
    "notify.js is a shell asset",
    /SHELL_ASSETS = \[[\s\S]*?"\/notify\.js"[\s\S]*?\];/.test(readFront("sw.js")),
  );

  // --- toasts ---------------------------------------------------------------

  let doc = makeDoc();
  let { api, timers } = load(doc);

  api.notify("Failed to save file: EACCES", { severity: "error" });
  check("a toast lands in the stack", !!find(doc, "notify-stack"));
  check("carrying its message", textOf(doc, "notify-message") === "Failed to save file: EACCES");
  const errorToast = find(doc, "notify-toast");
  check("and its severity", errorToast.className.includes("notify-error"));
  // alert() was assertive whether it deserved to be. This keeps that only where
  // it is earned, so a screen reader is not interrupted by "Copied!".
  // The live region is the message and its count, read whole, not the toast:
  // a repeat changes only the count, and the close button is not news.
  const liveOf = (toast) => walk(toast).find((n) => n.className === "notify-body");
  check("an error interrupts assistive tech",
    liveOf(errorToast).getAttribute("role") === "alert" &&
    liveOf(errorToast).getAttribute("aria-live") === "assertive");
  check("and is read whole, so a repeat reads the message and not just its count",
    liveOf(errorToast).getAttribute("aria-atomic") === "true" && !errorToast.getAttribute("role"));
  check("an error does not dismiss itself", timers.length === 0);

  api.notify("Saved!", { severity: "success" });
  check("a non-error does", timers.length === 1 && timers[0].ms === 3000);
  check("and does not interrupt",
    liveOf(find(doc, "notify-success")).getAttribute("role") === "status");

  const stack = find(doc, "notify-stack");
  check("both toasts stack", stack.children.length === 2);

  // Running the dismissal timer removes it: the exit is a second timer, so the
  // node only actually goes once that has run too.
  timers[0].fn();
  const exit = timers.at(-1);
  exit.fn();
  check("a dismissed toast leaves the stack", stack.children.length === 1);

  const dismiss = api.notify("Working…", { severity: "info" });
  check("three toasts, one just added", stack.children.length === 2);
  dismiss();
  timers.at(-1).fn();
  check("the returned handle takes it back", stack.children.length === 1);

  // --- the same toast raised again -----------------------------------------

  {
    const repeatDoc = makeDoc();
    const { api: r, timers: rt } = load(repeatDoc);
    const toasts = () => find(repeatDoc, "notify-stack").children;
    const countOf = (toast) => walk(toast).find((n) => n.className === "notify-count");

    r.notify("Failed to open plan.md: File not found", { severity: "error" });
    check("a toast raised once shows no count", countOf(toasts()[0]).hidden === true);
    r.notify("Failed to open plan.md: File not found", { severity: "error" });
    const handle = r.notify("Failed to open plan.md: File not found", { severity: "error" });
    check("the same error raised three times is one toast",
      toasts().length === 1);
    check("counting how many times",
      countOf(toasts()[0]).hidden === false && countOf(toasts()[0]).textContent === "\u00d73");
    check("and it still does not dismiss itself", rt.length === 0);

    r.notify("Failed to open notes.md: File not found", { severity: "error" });
    r.notify("Failed to open plan.md: File not found", { severity: "warn" });
    check("a different message, or the same one at another severity, stacks",
      toasts().length === 3);

    const act = { label: "Retry", onSelect() {} };
    r.notify("Could not reach the server.", { severity: "error", actions: [act] });
    r.notify("Could not reach the server.", { severity: "error", actions: [act] });
    check("a toast with actions is never merged", toasts().length === 5);

    // The three calls each hold the error; it goes when all three let go.
    // Nobody holds an error's handle in practice; the close button is how one
    // goes, and it removes it outright.
    handle();
    check("one call letting go of a toast others merged into leaves it up",
      toasts().some((t) => countOf(t).textContent === "\u00d73"));
    const merged = toasts().find((t) => countOf(t).textContent === "\u00d73");
    walk(merged).find((n) => n.className === "notify-close").dispatchEvent({ type: "click" });
    rt.at(-1).fn();
    check("the close button takes a merged toast away outright", !toasts().includes(merged));
  }

  // Two overlapping PDF exports: each holds "Generating PDF…", and the first to
  // finish must not take it away while the second is still working.
  {
    const progressDoc = makeDoc();
    const { api: r, timers: rt } = load(progressDoc);
    const toasts = () => find(progressDoc, "notify-stack").children;
    const first = r.notify("Generating PDF\u2026", { severity: "info", timeout: 0 });
    const second = r.notify("Generating PDF\u2026", { severity: "info", timeout: 0 });
    check("two overlapping progress notices are one toast", toasts().length === 1);
    first();
    first();
    check("the first to finish leaves it up for the second, even called twice",
      toasts().length === 1 && rt.length === 0);
    second();
    rt.at(-1).fn();
    check("and it goes when the second finishes", toasts().length === 0);

    const lone = r.notify("Generating Word document\u2026", { severity: "info", timeout: 0 });
    lone();
    rt.at(-1).fn();
    check("one progress notice still goes when its one caller lets go", toasts().length === 0);
  }

  // A repeat under the pointer must not start the timer that hovering holds off.
  {
    const hoverDoc = makeDoc();
    const { api: r, timers: rt } = load(hoverDoc);
    const toasts = () => find(hoverDoc, "notify-stack").children;
    r.notify("Copied!", { severity: "success" });
    const toast = toasts()[0];
    toast.dispatchEvent({ type: "mouseenter" });
    const before = rt.length;
    r.notify("Copied!", { severity: "success" });
    check("a repeat while hovered counts up and starts no timer",
      rt.length === before && rt.every((t) => t.cleared === true) &&
      walk(toast).find((n) => n.className === "notify-count").textContent === "\u00d72");
    toast.dispatchEvent({ type: "mouseleave" });
    check("leaving starts its full life", rt.length === before + 1 && rt.at(-1).ms === 3000);
  }

  {
    const timerDoc = makeDoc();
    const { api: r, timers: rt } = load(timerDoc);
    const toasts = () => find(timerDoc, "notify-stack").children;
    r.notify("Saved!", { severity: "success" });
    r.notify("Saved!", { severity: "success" });
    check("a repeat of a toast that dismisses itself starts its timer again",
      toasts().length === 1 && rt.length === 2 && rt[0].cleared === true &&
      rt[1].cleared !== true && rt[1].ms === 3000);

    // Run whichever dismissal timer is live, so the next call meets a toast on
    // its way out.
    rt.filter((t) => !t.cleared).at(-1).fn();
    r.notify("Saved!", { severity: "success" });
    check("a toast on its way out is not reused", toasts().length === 2);
  }

  // --- the busy cover --------------------------------------------------------

  {
    const coverDoc = makeDoc();
    const { api: coverApi, captured } = load(coverDoc);
    const cover = coverApi.busy("Reloading 1 of 3\u2026");
    // What a Ctrl+O looks like to the listener that would otherwise open the
    // file dialog under the cover.
    const key = { key: "o", ctrlKey: true, prevented: false, stopped: false,
      preventDefault() { this.prevented = true; },
      stopImmediatePropagation() { this.stopped = true; } };
    for (const fn of captured) fn(key);
    check("while it is up, a keydown is taken at the window before anything else",
      captured.size === 1 && key.prevented && key.stopped);
    check("busy puts a cover up", !!find(coverDoc, "notify-busy"));
    check("carrying its message", textOf(coverDoc, "notify-busy-message") === "Reloading 1 of 3\u2026");
    check("and announces itself politely",
      find(coverDoc, "notify-busy").getAttribute("role") === "status");
    cover.update("Reloading 2 of 3\u2026");
    check("update changes the message", textOf(coverDoc, "notify-busy-message") === "Reloading 2 of 3\u2026");
    cover.done();
    check("done takes the cover away at once, with no timer", !find(coverDoc, "notify-busy"));
    check("and gives the keyboard back", captured.size === 0);
    let threw = false;
    try {
      cover.done();
    } catch {
      threw = true;
    }
    check("and calling it twice is harmless", threw === false);
  }

  // --- dialogs --------------------------------------------------------------

  doc = makeDoc();
  ({ api } = load(doc));

  const before = doc.createElement("div");
  doc.activeElement = before;

  const actions = [
    { label: "Cancel", value: "cancel", variant: "quiet", default: true },
    { label: "Discard", value: "discard", variant: "danger" },
    { label: "Save", value: "save", variant: "primary" },
  ];
  let pending = api.ask("Unsaved edits to plan.md will be lost.", {
    title: "Reload from disk?",
    actions,
  });

  const backdrop = find(doc, "notify-backdrop");
  check("the dialog opens", !!backdrop);
  check("with its message", textOf(doc, "notify-dialog-message") === "Unsaved edits to plan.md will be lost.");
  check("and its title", textOf(doc, "notify-dialog-title") === "Reload from disk?");

  const buttons = walk(backdrop).filter((n) => n.className.startsWith("notify-btn"));
  check("one button per action", buttons.length === 3);
  check("three of them, which confirm() could never do",
    buttons.map((b) => b.textContent).join() === "Cancel,Discard,Save");
  check("the danger action is styled as one",
    buttons[1].className === "notify-btn notify-btn-danger");

  // The destructive dialogs all mark Cancel, so Enter does the safe thing.
  check("the default action takes focus", doc.activeElement === buttons[0]);

  buttons[1].dispatchEvent({ type: "click" });
  check("choosing an action resolves its value", (await pending) === "discard");
  check("and closes the dialog", !find(doc, "notify-backdrop"));
  check("and gives focus back", doc.activeElement === before);

  // Dismissal is not agreement. confirm() got this right and it is the one
  // thing easy to lose when reimplementing it: a caller testing the result for
  // truthiness must not read Escape as yes.
  for (const [label, drive] of [
    ["Escape", (b) => b.dispatchEvent({ type: "keydown", key: "Escape", preventDefault() {} })],
    ["a backdrop click", (b) => b.dispatchEvent({ type: "click", target: b })],
    ["the close button", (b) => walk(b).find((n) => n.className === "notify-close").dispatchEvent({ type: "click" })],
  ]) {
    pending = api.ask("Overwrite?");
    const b = find(doc, "notify-backdrop");
    drive(b);
    check(`${label} resolves to the dismiss value`, (await pending) === null);
    check(`${label} closes it`, !find(doc, "notify-backdrop"));
  }

  // A click that started inside the panel and ended outside it — releasing a
  // drag over the message text — bubbles to the backdrop with the panel as its
  // target, and is not a dismissal.
  pending = api.ask("Overwrite?");
  const live = find(doc, "notify-backdrop");
  live.dispatchEvent({ type: "click", target: find(doc, "notify-dialog") });
  await settle();
  check("a click inside the panel does not dismiss", !!find(doc, "notify-backdrop"));
  walk(live).find((n) => n.className === "notify-close").dispatchEvent({ type: "click" });
  await pending;

  // Two-way callers just test the result, so the default has to be falsy.
  pending = api.ask("Overwrite?");
  const two = walk(find(doc, "notify-backdrop")).filter((n) => n.className.startsWith("notify-btn"));
  check("the default actions are Cancel and OK",
    two.map((b) => b.textContent).join() === "Cancel,OK");
  check("with the affirmative unmarked, so Enter cancels",
    doc.activeElement === two[0]);
  two[1].dispatchEvent({ type: "click" });
  check("OK resolves true", (await pending) === true);

  // --- the focus trap -------------------------------------------------------
  //
  // The dialog is modal, so Tab reaching the toolbar behind it would let a
  // keyboard user act on the very thing being asked about.
  pending = api.ask("Overwrite?", { actions });
  const trap = find(doc, "notify-backdrop");
  const tabs = walk(trap).filter((n) => n.className.startsWith("notify-btn"));
  const tab = (shiftKey) =>
    trap.dispatchEvent({ type: "keydown", key: "Tab", shiftKey, preventDefault() {} });

  tab(false);
  check("Tab moves to the next action", doc.activeElement === tabs[1]);
  tab(false);
  tab(false);
  check("and wraps rather than leaving the dialog", doc.activeElement === tabs[0]);
  tab(true);
  check("Shift+Tab wraps the other way", doc.activeElement === tabs.at(-1));
  trap.dispatchEvent({ type: "keydown", key: "Escape", preventDefault() {} });
  await pending;

  // --- askForInput, one field and several ---------------------------------
  //
  // One field is Insert → Link…'s, resolving to a string; a list of fields is
  // Insert → Image…'s (stage 3's slice 2), resolving to an object by name.
  // Enter submits from any field, and backing out is null either way.
  const inputsOf = (b) => walk(b).filter((n) => n.tagName === "INPUT");
  let asked = api.askForInput("Link address", { value: "  https://example.com  " });
  let box = find(doc, "notify-backdrop");
  check("one field: the dialog has one input, focused", inputsOf(box).length === 1 && doc.activeElement === inputsOf(box)[0]);
  walk(box).filter((n) => n.className.startsWith("notify-btn"))[1].dispatchEvent({ type: "click" });
  check("and OK resolves to its text, trimmed", (await asked) === "https://example.com");

  asked = api.askForInput("", {
    title: "Insert image",
    fields: [
      { name: "src", label: "Image address", value: "pic.png" },
      { name: "alt", label: "Description", prose: true },
      { name: "title", label: "Title (optional)", prose: true },
    ],
  });
  box = find(doc, "notify-backdrop");
  const fields = inputsOf(box);
  check("several fields: one input each, the first focused", fields.length === 3 && doc.activeElement === fields[0]);
  check("labelled in order", walk(box).filter((n) => n.tagName === "LABEL").map((n) => n.textContent).join("|")
    .startsWith("Image address"));
  check("a prose field is set in the dialog's own face", fields[1].className.includes("notify-dialog-input-prose") &&
    !fields[0].className.includes("prose"));
  const cycle = () => box.dispatchEvent({ type: "keydown", key: "Tab", shiftKey: false, preventDefault() {} });
  cycle();
  check("Tab goes to the next field, not straight to the buttons", doc.activeElement === fields[1]);
  fields[1].value = "  A picture ";
  box.dispatchEvent({ type: "keydown", key: "Enter", target: fields[1], preventDefault() {} });
  const answer = await asked;
  check(`Enter in any field resolves to every field by name, trimmed (${JSON.stringify(answer)})`,
    !!answer && answer.src === "pic.png" && answer.alt === "A picture" && answer.title === "");

  asked = api.askForInput("", { fields: [{ name: "src", label: "Image address" }] });
  find(doc, "notify-backdrop").dispatchEvent({ type: "keydown", key: "Escape", preventDefault() {} });
  check("and Escape is null, not an empty answer", (await asked) === null);
}
