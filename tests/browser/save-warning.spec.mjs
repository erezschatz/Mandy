// The warning at a pause — tasks/write-read-back-check.md, stage 4, its first
// stage of three. About a second after the last edit the autosave writes the
// document, and where what it wrote does not read back as the screen shows,
// one message names the first paragraph that differs.
//
// The divergence is a fault still open and parked by the stop rule:
// tasks/mark-edge-punctuation.md, a paragraph joined onto a line ending in an
// italic sentence loses the italic. When that fault is fixed this spec needs
// another one that ordinary editing reaches, or bytes handed in, as the
// tightness test below does.
//
// The write check's harness is left off here: its log lines are the
// divergence this spec makes on purpose. Any console error still fails.

import { test, expect } from "@playwright/test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as joinPath } from "node:path";
import { cancelledFont, paragraph, LINE_END } from "./model-page.mjs";

const UNDO = process.platform === "darwin" ? "Meta+z" : "Control+z";
const REDO = process.platform === "darwin" ? "Meta+Shift+z" : "Control+Shift+z";
// A pause: the autosave's second, and some room.
const PAUSE = 1600;

const JOINED = "Some text *Note.*\n\nThe next paragraph here\n";

test.beforeEach(async ({ page }, testInfo) => {
  const problems = [];
  page.on("console", (msg) => {
    if (msg.type() === "error" && !cancelledFont(msg.text())) problems.push(msg.text());
  });
  page.on("pageerror", (err) => problems.push(`pageerror: ${err.message}`));
  testInfo.problems = problems;
  await page.goto("/");
  await page.waitForFunction(() => typeof loadDocumentMarkdown === "function");
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() => editor.children.length > 0);
});

test.afterEach(async ({}, testInfo) => {
  expect(testInfo.problems, "console errors").toEqual([]);
});

async function open(page, markdown) {
  await page.evaluate((src) => {
    loadDocumentMarkdown(src);
    undoReset();
  }, markdown);
}

const warnings = (page) => page.locator(".notify-toast.notify-warn.is-in").filter({ hasText: "will not reopen" });

// Backspace at the start of a paragraph, the second unless told: the join that loses the italic.
async function join(page, at = 1) {
  await paragraph(page, at).click();
  await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowLeft" : "Home");
  await page.keyboard.press("Backspace");
}

test("a join that will not read back raises one message naming it, and the edit and the autosave stand", async ({ page }) => {
  await open(page, JOINED);
  await join(page);
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
  await expect(warnings(page)).toContainText("“Some text Note.The next paragraph");

  // The edit is kept: one paragraph, the italic still drawn.
  expect(await page.evaluate(() => editor.querySelectorAll("p").length)).toBe(1);
  expect(await page.locator("#editor em").textContent()).toBe("Note.");
  // And the autosave wrote it.
  expect(await page.evaluate(() => localStorage.getItem(documentKey("markdown")))).toContain("*Note.*The next");

  // Show puts the caret in it.
  await warnings(page).getByRole("button", { name: "Show" }).click();
  expect(await page.evaluate(() => {
    const node = window.getSelection().anchorNode;
    return (node.nodeType === 1 ? node : node.parentNode).closest("p") === editor.querySelector("p");
  })).toBe(true);
});

test("the same paragraph typed into again while it differs raises no second message", async ({ page }) => {
  await open(page, JOINED);
  await join(page);
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
  await page.keyboard.press(LINE_END);
  await page.keyboard.type(" more");
  await page.waitForTimeout(PAUSE);
  await expect(warnings(page)).toHaveCount(1);
  await expect(page.locator(".notify-count:not([hidden])")).toHaveCount(0);

  // Closed by the user, still differing, typed into again: still nothing.
  await warnings(page).locator(".notify-close").click();
  await expect(warnings(page)).toHaveCount(0);
  await paragraph(page, 0).click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.type("!");
  await page.waitForTimeout(PAUSE);
  await expect(warnings(page)).toHaveCount(0);
});

test("put right, the message is taken away; made to differ again, a new one", async ({ page }) => {
  await open(page, JOINED);
  await join(page);
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
  await page.keyboard.press(UNDO);
  await expect(warnings(page)).toHaveCount(0, { timeout: 4000 });
  await page.keyboard.press(REDO);
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
});

test("an edit that reads back as shown raises no message", async ({ page }) => {
  await open(page, "Some *text* here\n\nAnd **more** of it\n");
  await paragraph(page, 1).click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.type(" and an end.");
  await page.keyboard.press("Enter");
  await page.keyboard.type("A new line");
  await page.waitForTimeout(PAUSE);
  await expect(warnings(page)).toHaveCount(0);
});

test("a list whose only difference is its spacing raises no message", async ({ page }) => {
  await open(page, "- one\n- two\n- three\n");
  // The bytes are handed in, read back loose against a tight tree: the one
  // way to reach tightness alone without depending on which edit flips it
  // today (tasks/list-tightness-after-edit.md).
  await page.evaluate(() => warnIfWriteDiverges("- one\n\n- two\n\n- three\n"));
  await expect(warnings(page)).toHaveCount(0);
  // And the same list with a word lost does raise one, so the quiet is the
  // spacing's and not the call's.
  await page.evaluate(() => warnIfWriteDiverges("- one\n\n- tw\n\n- three\n"));
  await expect(warnings(page)).toHaveCount(1);
});

test("a message leaves with its document and comes back with its tab", async ({ page }) => {
  await open(page, JOINED);
  await join(page);
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
  const first = await page.evaluate(() => activeTabId);

  await page.evaluate(() => newTab());
  await expect(warnings(page)).toHaveCount(0);

  // Back: the app took it away, so it is shown again, once.
  await page.evaluate((id) => switchToTab(id), first);
  await expect(warnings(page)).toHaveCount(1);

  // Closed by the user, then away and back: it stays closed.
  await warnings(page).locator(".notify-close").click();
  const second = await page.evaluate(() => openTabs.find((tab) => tab.id !== activeTabId).id);
  await page.evaluate((id) => switchToTab(id), second);
  await page.evaluate((id) => switchToTab(id), first);
  await page.waitForTimeout(300);
  await expect(warnings(page)).toHaveCount(0);
});

test("Open over the document and closing its tab take the message away", async ({ page }) => {
  await open(page, JOINED);
  await join(page);
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
  await open(page, "Something else\n");
  await expect(warnings(page)).toHaveCount(0);

  await open(page, JOINED);
  await join(page);
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
  await page.evaluate(() => { newTab(); });
  const back = await page.evaluate(() => openTabs[0].id);
  await page.evaluate((id) => switchToTab(id), back);
  await expect(warnings(page)).toHaveCount(1);
  await page.evaluate((id) => closeTab(id), back);
  await expect(warnings(page)).toHaveCount(0);
});

// Driven through Chromium's DevTools protocol, as write-check.spec.mjs drives
// one; Firefox and WebKit offer no such door, and a real IME is a hand check.
test("nothing is checked while a composition is open, and the check follows its end", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "the composition is driven through Chromium's DevTools protocol");
  await open(page, JOINED);
  await page.evaluate(() => {
    window.__walks = 0;
    const walk = window.modelWriteFirstDifference;
    window.modelWriteFirstDifference = (...args) => { window.__walks += 1; return walk(...args); };
  });
  // The join sets the autosave's timer; the composition opens inside its second
  // and is held past it.
  // At the paragraph's start, where the composed text joins no mark and
  // leaves the join's fault standing.
  await join(page);
  await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowLeft" : "Home");
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.imeSetComposition", { text: "ka", selectionStart: 2, selectionEnd: 2 });
  await cdp.send("Input.imeSetComposition", { text: "かな", selectionStart: 2, selectionEnd: 2 });
  await page.waitForTimeout(PAUSE);
  expect(await page.evaluate(() => window.__walks), "while the composition is open").toBe(0);
  await expect(warnings(page)).toHaveCount(0);

  await cdp.send("Input.insertText", { text: "かな" });
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
  expect(await page.evaluate(() => documentMarkdown())).toMatch(/^かなSome text/);
});

// Bytes handed in, as for the spacing: the walk is what is being shown.
test("a paragraph read back merged into the next, with twenty after it, raises one message naming it", async ({ page }) => {
  const paragraphs = Array.from({ length: 22 }, (_, i) => `Paragraph number ${i + 1}`);
  await open(page, paragraphs.join("\n\n") + "\n");
  const written = [paragraphs[0] + "\n" + paragraphs[1], ...paragraphs.slice(2)].join("\n\n") + "\n";
  await page.evaluate((bytes) => warnIfWriteDiverges(bytes), written);
  await expect(warnings(page)).toHaveCount(1);
  await expect(warnings(page)).toContainText("“Paragraph number 1”");
});

test("a list read back with other spacing does not hide a paragraph that differs after it", async ({ page }) => {
  const items = Array.from({ length: 12 }, (_, i) => `- item ${i + 1}`);
  await open(page, items.join("\n") + "\n\nA closing *paragraph* here\n");
  await page.evaluate((bytes) => warnIfWriteDiverges(bytes), items.join("\n\n") + "\n\nA closing paragraph here\n");
  await expect(warnings(page)).toHaveCount(1);
  await expect(warnings(page)).toContainText("“A closing paragraph here”");
});

test("after Show, a paragraph that still differs is reported again at the next pause", async ({ page }) => {
  await open(page, JOINED);
  await join(page);
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
  await warnings(page).getByRole("button", { name: "Show" }).click();
  await expect(warnings(page)).toHaveCount(0);
  await page.keyboard.type("x");
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
});

test("closing the first message does not silence a later paragraph", async ({ page }) => {
  await open(page, JOINED + "\nAnother *Note.*\n\nAnd its next one\n");
  await join(page);
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
  await warnings(page).locator(".notify-close").click();
  // The same join further down, after the first paragraph merged.
  await paragraph(page, 2).click();
  await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowLeft" : "Home");
  await page.keyboard.press("Backspace");
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
  await expect(warnings(page)).toContainText("“Another Note.And its next");
});

test("a standing message follows its paragraph's words", async ({ page }) => {
  await open(page, JOINED);
  await join(page);
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
  await paragraph(page, 0).click();
  await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowLeft" : "Home");
  for (let i = 0; i < "Some ".length; i++) await page.keyboard.press("Delete");
  await expect(warnings(page)).toContainText("“text Note.The next", { timeout: 4000 });
  await expect(warnings(page)).toHaveCount(1);
});

test("an empty item after a rule is named by the nearest words before it", async ({ page }) => {
  await open(page, "Text here\n\n---\n\n-\n");
  await page.evaluate(() => warnIfWriteDiverges("Text here\n\n---\n"));
  await expect(warnings(page)).toContainText("the empty list item after “Text here”");
});

test("a closed message does not silence a merge further down", async ({ page }) => {
  await open(page, "One *two* three\n\nFour\n\nFive\n\nSix\n\nSeven\n");
  await page.evaluate(() => warnIfWriteDiverges("One two three\n\nFour\n\nFive\n\nSix\n\nSeven\n"));
  await expect(warnings(page)).toHaveCount(1);
  await warnings(page).locator(".notify-close").click();
  await expect(warnings(page)).toHaveCount(0);
  // The same lost italic, and Six read back merged into Five.
  await page.evaluate(() => warnIfWriteDiverges("One two three\n\nFour\n\nFive\nSix\n\nSeven\n"));
  await expect(warnings(page)).toHaveCount(1);
  await expect(warnings(page)).toContainText("“Five”");
});

test("a short reported paragraph typed into keeps its one message, words updated", async ({ page }) => {
  await open(page, "Hi *there.*\n\nYou\n");
  await join(page);
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
  await page.evaluate(() => { document.querySelector(".notify-toast.notify-warn").dataset.first = "1"; });
  await page.keyboard.press(LINE_END);
  await page.keyboard.type(" all");
  await expect(warnings(page)).toContainText("there.You all", { timeout: 4000 });
  await expect(warnings(page)).toHaveCount(1);
  await expect(page.locator(".notify-toast.notify-warn[data-first='1']")).toHaveCount(1);
});

test("a closed paragraph read back merged into the next is not walked past", async ({ page }) => {
  await open(page, "One *two* three\n\nFour\n\nFive\n");
  await page.evaluate(() => warnIfWriteDiverges("One two three\n\nFour\n\nFive\n"));
  await warnings(page).locator(".notify-close").click();
  await expect(warnings(page)).toHaveCount(0);
  await page.evaluate(() => warnIfWriteDiverges("One two three\nFour\n\nFive\n"));
  await page.waitForTimeout(300);
  await expect(warnings(page)).toHaveCount(0);
});


// ── The reminder at Save: stage 2 ──
//
// Saved into a scratch directory outside the repo, deleted afterwards, as
// open-edit-save.spec.mjs does; `saveFile` handed a path is what Save As calls
// once its dialog has answered.

let scratch;
test.beforeAll(() => { scratch = mkdtempSync(joinPath(tmpdir(), "mandy-warn-")); });
test.afterAll(() => { rmSync(scratch, { recursive: true, force: true }); });

const reminders = (page) => warnings(page).filter({ hasText: "Saved, but" });

// The document diverging with no pause yet, so only the save can speak.
async function divergeNow(page) {
  await open(page, JOINED);
  await join(page);
}

test("Save on a document that differs answers true and says so once", async ({ page }, info) => {
  await divergeNow(page);
  const path = joinPath(scratch, `on-screen-${info.project.name}.md`);
  expect(await page.evaluate((path) => saveFile(path), path)).toBe(true);
  await expect(reminders(page)).toHaveCount(1);
  await expect(reminders(page)).toContainText("\u201cSome text Note.The next");
  // One message, and still one after the pause: the reminder takes the
  // pause's words where it stands.
  await page.waitForTimeout(PAUSE);
  await expect(warnings(page)).toHaveCount(1);
  await expect(reminders(page)).toHaveCount(1);
});

test("a reminder about a paragraph whose message was closed stands past the next pause", async ({ page }, info) => {
  await open(page, JOINED + "\nA last line\n");
  await join(page);
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
  await warnings(page).locator(".notify-close").click();
  const path = joinPath(scratch, `closed-${info.project.name}.md`);
  expect(await page.evaluate((path) => saveFile(path), path)).toBe(true);
  await expect(reminders(page)).toHaveCount(1);
  // An edit elsewhere and a pause: the paragraph still differs.
  await paragraph(page, 1).click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.type("!");
  await page.waitForTimeout(PAUSE);
  await expect(reminders(page)).toHaveCount(1);
  await expect(warnings(page)).toHaveCount(1);
  // Put right by undoing the join: taken away.
  await page.keyboard.press(UNDO);
  await page.keyboard.press(UNDO);
  await expect(warnings(page)).toHaveCount(0, { timeout: 4000 });
});

test("Save on a document that reads back raises no reminder", async ({ page }, info) => {
  await open(page, "Plain *text* here\n");
  const path = joinPath(scratch, `clean-${info.project.name}.md`);
  expect(await page.evaluate((path) => saveFile(path), path)).toBe(true);
  await page.waitForTimeout(300);
  await expect(warnings(page)).toHaveCount(0);
});

// The service worker answers a fetch before Playwright's route sees it, in
// WebKit at least, so the failing server needs it out of the way.
test.describe(() => {
  test.use({ serviceWorkers: "block" });
  test("a save the server fails raises no reminder and answers false", async ({ page }, info) => {
    await divergeNow(page);
    await page.route("**/api/file", (route) => route.request().method() === "POST"
      ? route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ error: "disk full" }) })
      : route.continue());
    const path = joinPath(scratch, `failed-${info.project.name}.md`);
    expect(await page.evaluate((path) => saveFile(path), path)).toBe(false);
    await expect(page.locator(".notify-error")).toContainText("disk full");
    await expect(reminders(page)).toHaveCount(0);
    // Blink and WebKit log the refused request itself as a console error; it is
    // this test's own 500, and nothing else of the kind is let through.
    info.problems = info.problems.filter((line) => !/the server responded with a status of 500/.test(line));
  });
});

// The overwrite question: the open file changed on disk since it was read.
async function openChangedOnDisk(page, path) {
  writeFileSync(path, JOINED);
  await page.evaluate((path) => openFile(path), path);
  await join(page);
  const later = new Date(Date.now() + 60_000);
  writeFileSync(path, "changed elsewhere\n");
  utimesSync(path, later, later);
}

test("a save cancelled at the overwrite question raises no reminder", async ({ page }, info) => {
  const path = joinPath(scratch, `cancel-${info.project.name}.md`);
  await openChangedOnDisk(page, path);
  const saving = page.evaluate(() => saveCurrentOrPrompt());
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  expect(await saving).toBe(false);
  await expect(reminders(page)).toHaveCount(0);
});

test("a save the overwrite question sends to Save As reminds once", async ({ page }, info) => {
  const path = joinPath(scratch, `routed-${info.project.name}.md`);
  const elsewhere = joinPath(scratch, `routed-elsewhere-${info.project.name}.md`);
  await openChangedOnDisk(page, path);
  await page.evaluate((target) => { window.showSaveDialog = async () => target; }, elsewhere);
  const saving = page.evaluate(() => saveCurrentOrPrompt());
  await page.getByRole("alertdialog").getByRole("button", { name: "Save as\u2026" }).click();
  expect(await saving).toBe(true);
  await expect(reminders(page)).toHaveCount(1);
  await page.waitForTimeout(300);
  await expect(warnings(page)).toHaveCount(1);
});

// Save chosen at the unsaved-work question, before the document is replaced:
// Erez's choice of 2026-12-09, a message naming the file that outlives it.
test("Save at the unsaved-work question names the file, and the message outlives the document", async ({ page }, info) => {
  const path = joinPath(scratch, `leaving-${info.project.name}.md`);
  writeFileSync(path, JOINED);
  await page.evaluate((path) => openFile(path), path);
  await join(page);
  const reloading = page.evaluate(() => reloadFile());
  await page.getByRole("alertdialog").getByRole("button", { name: "Save", exact: true }).click();
  await reloading;
  const name = `leaving-${info.project.name}.md`;
  const leaving = page.locator(".notify-toast.notify-warn.is-in").filter({ hasText: `Saved ${name}, but it will not reopen as it looked` });
  await expect(leaving).toHaveCount(1);
  await expect(leaving).toContainText("“Some text Note.The next");
  await expect(leaving.getByRole("button", { name: "Show" })).toHaveCount(0);
  // The reloaded document is the file as saved: the italic gone.
  expect(await page.locator("#editor em").count()).toBe(0);
  // And no slot message was put up over it for the document that left.
  await expect(reminders(page)).toHaveCount(0);
});

test("Discard at the unsaved-work question says nothing more", async ({ page }, info) => {
  const path = joinPath(scratch, `discard-${info.project.name}.md`);
  writeFileSync(path, JOINED);
  await page.evaluate((path) => openFile(path), path);
  await join(page);
  const reloading = page.evaluate(() => reloadFile());
  await page.getByRole("alertdialog").getByRole("button", { name: "Discard and reload" }).click();
  await reloading;
  await page.waitForTimeout(300);
  await expect(page.locator(".notify-toast.notify-warn.is-in")).toHaveCount(0);
});

test("a reminder about a closed paragraph, with an unclosed one differing after it → one message", async ({ page }) => {
  await open(page, "One *two* three\n\nFour *five* six\n");
  await page.evaluate(() => warnIfWriteDiverges("One two three\n\nFour *five* six\n"));
  await warnings(page).locator(".notify-close").click();
  const both = "One two three\n\nFour five six\n";
  await page.evaluate((bytes) => writeWarningRemind(writeWarningAtSave(bytes)), both);
  await expect(reminders(page)).toContainText("“One two three”");
  await page.evaluate((bytes) => warnIfWriteDiverges(bytes), both);
  await expect(warnings(page)).toHaveCount(1);
  await expect(reminders(page)).toHaveCount(1);
});

test("Save at the question before a tab's close names the file too", async ({ page }, info) => {
  const path = joinPath(scratch, `closing-${info.project.name}.md`);
  writeFileSync(path, JOINED);
  await page.evaluate(() => newTab());
  await page.evaluate((path) => openFile(path), path);
  await join(page);
  const closing = page.evaluate(() => requestCloseTab(activeTabId));
  await page.getByRole("alertdialog").getByRole("button", { name: "Save", exact: true }).click();
  await closing;
  await expect(page.locator(".notify-toast.notify-warn.is-in")
    .filter({ hasText: `Saved closing-${info.project.name}.md, but it will not reopen as it looked` })).toHaveCount(1);
});

// Save re-opens a paragraph whose message the user had closed (Erez's choice
// of 2026-12-09): its reminder is then an ordinary message in every way.
async function closedThenSaved(page, info, tag) {
  await open(page, JOINED + "\nA last line\n");
  await join(page);
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
  await warnings(page).locator(".notify-close").click();
  const path = joinPath(scratch, `reopen-${tag}-${info.project.name}.md`);
  expect(await page.evaluate((path) => saveFile(path), path)).toBe(true);
  await expect(reminders(page)).toHaveCount(1);
}

test("a re-opened paragraph's reminder follows its words, and still says it was saved", async ({ page }, info) => {
  await closedThenSaved(page, info, "words");
  await paragraph(page, 0).click();
  await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowLeft" : "Home");
  for (let i = 0; i < "Some ".length; i++) await page.keyboard.press("Delete");
  await expect(reminders(page)).toContainText("“text Note.The next", { timeout: 4000 });
  await expect(warnings(page)).toHaveCount(1);
});

test("Show on a re-opened paragraph's reminder, a fix that does not take → reported again", async ({ page }, info) => {
  await closedThenSaved(page, info, "show");
  await reminders(page).getByRole("button", { name: "Show" }).click();
  await expect(warnings(page)).toHaveCount(0);
  await page.keyboard.type("x");
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
});

test("a re-opened paragraph's message comes back with its tab", async ({ page }, info) => {
  await closedThenSaved(page, info, "tab");
  const first = await page.evaluate(() => activeTabId);
  await page.evaluate(() => newTab());
  await expect(warnings(page)).toHaveCount(0);
  await page.evaluate((id) => switchToTab(id), first);
  await expect(warnings(page)).toHaveCount(1);
});

test("a re-opened paragraph stands past an edit elsewhere, and closing the reminder closes it again", async ({ page }, info) => {
  await closedThenSaved(page, info, "close");
  await paragraph(page, 1).click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.type("!");
  await page.waitForTimeout(PAUSE);
  await expect(warnings(page)).toHaveCount(1);
  await warnings(page).locator(".notify-close").click();
  await page.keyboard.type("?");
  await page.waitForTimeout(PAUSE);
  await expect(warnings(page)).toHaveCount(0);
});

// The hand check's own path (tests/fixtures/hand-check.md, section 10), with
// trusted keys: the italic made with the shortcut, since a typed `*` is text.
test("the hand check's join, made with keys, raises the message", async ({ page }) => {
  const MOD = process.platform === "darwin" ? "Meta" : "Control";
  await open(page, "Start\n");
  await paragraph(page, 0).click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.press("Enter");
  await page.keyboard.type("See Note.");
  for (let i = 0; i < "Note.".length; i++) await page.keyboard.press("Shift+ArrowLeft");
  await page.keyboard.press(`${MOD}+i`);
  // → collapses the selection at its end, on every platform; End does not
  // move the caret on a Mac.
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Next line");
  await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowLeft" : "Home");
  await page.keyboard.press("Backspace");
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
  await expect(warnings(page)).toContainText("“See Note.Next line”");
  expect(await page.locator("#editor em").textContent()).toBe("Note.");
});

// The rest of the hand check's section 10, on a file: the message once and not
// twice, gone with the undo, back with the save, and back again after it was
// closed; and the file at the end holding the wanted edits alone.
test("the hand check's sequence, from the join to a clean save", async ({ page }, info) => {
  const MOD = process.platform === "darwin" ? "Meta" : "Control";
  const path = joinPath(scratch, `sequence-${info.project.name}.md`);
  writeFileSync(path, "Elsewhere\n\nSee *Note.*\n\nNext line\n");
  await page.evaluate((path) => openFile(path), path);
  await expect(paragraph(page, 2)).toHaveText("Next line");

  await join(page, 2);
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });
  await expect(warnings(page).locator("button", { hasText: "Show" })).toBeVisible();
  await page.keyboard.press(LINE_END);
  await page.keyboard.type(" and on");
  await page.waitForTimeout(PAUSE);
  await expect(warnings(page)).toHaveCount(1);

  const joined = () => page.locator("#editor > p").count();
  const press = async (key, count) => {
    for (let i = 0; i < 20 && await joined() !== count; i++) await page.keyboard.press(key);
    expect(await joined()).toBe(count);
  };
  await press(UNDO, 3);
  await expect(warnings(page)).toHaveCount(0, { timeout: 4000 });
  await press(REDO, 2);
  await expect(warnings(page)).toHaveCount(1, { timeout: 4000 });

  await page.keyboard.press(`${MOD}+s`);
  await expect(reminders(page)).toHaveCount(1);
  await expect(warnings(page)).toHaveCount(1);
  await reminders(page).locator(".notify-close").click();
  await expect(warnings(page)).toHaveCount(0);
  await paragraph(page, 0).click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.type(" too");
  await page.waitForTimeout(PAUSE);
  await page.keyboard.press(`${MOD}+s`);
  await expect(reminders(page)).toHaveCount(1);

  await press(UNDO, 3);
  await expect(warnings(page)).toHaveCount(0, { timeout: 4000 });
  await page.keyboard.press(`${MOD}+s`);
  await expect.poll(() => readFileSync(path, "utf8")).toBe("Elsewhere\n\nSee *Note.*\n\nNext line\n");
  await expect(warnings(page)).toHaveCount(0);
});
