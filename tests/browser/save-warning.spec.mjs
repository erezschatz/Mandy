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

// Backspace at the start of the second paragraph: the join that loses the italic.
async function join(page) {
  await paragraph(page, 1).click();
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
