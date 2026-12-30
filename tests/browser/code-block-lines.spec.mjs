// Typing lines and Tab in a code block, with trusted keys, in the open
// document (tasks/code-block-lines-and-tab.md). Every render and write is
// checked by useModelPage; what a save warns of is checked here.

import { test, expect } from "@playwright/test";
import { open, useModelPage, LINE_START, LINE_END } from "./model-page.mjs";

useModelPage(test);

const LONG = "x".repeat(400);
const file = (page) => page.evaluate(() => documentMarkdown());
const warnings = (page) => page.locator(".notify-toast").filter({ hasText: "will not reopen" });
// A click on a code block's line, counted from 0.
async function caretIn(page, line, key = LINE_END, n = 0) {
  const pre = page.locator("#editor pre").nth(n);
  await pre.scrollIntoViewIfNeeded();
  await pre.locator("code").click({ position: { x: 3, y: 5 } });
  for (let i = 0; i < line; i++) await page.keyboard.press("ArrowDown");
  await page.keyboard.press(key);
}
// Opened with the checks off: the render one misreads a code block in a list
// or a quote (docs/older-faults.md), and the write one asks after Enter alone,
// when the block ends in a line no file holds.
async function openUnchecked(page, markdown) {
  await page.evaluate((src) => { modelVerifySetEnabled(false); loadDocumentMarkdown(src); undoReset(); }, markdown);
}
const readsBack = (page) => page.evaluate(() => modelVerifyWrite(modelCurrentDocument(), md, documentMarkdown()) === null);
// Where the focus is: in the editor, inside it, or out of it.
const focus = (page) => page.evaluate(() => {
  const el = document.activeElement;
  return el === editor ? "editor" : editor.contains(el) ? el.tagName : "outside";
});

for (const [name, before, after] of [
  ["an indented code block", "p\n\n    one\n    two\n\nq\n", "p\n\n    one\n    two\n    x\n\nq\n"],
  ["one in a quote", "> p\n>\n>     one\n>     two\n", "> p\n>\n>     one\n>     two\n>     x\n"],
  ["a fence in a list item", "- p\n\n  ```\n  one\n  two\n  ```\n", "- p\n\n  ```\n  one\n  two\n  x\n  ```\n"],
]) {
  test(`Enter and a letter at the end of ${name} stay in it`, async ({ page }) => {
    await openUnchecked(page, before);
    await caretIn(page, 1);
    await page.keyboard.press("Enter");
    await page.keyboard.type("x");
    expect(await file(page)).toBe(after);
    expect(await readsBack(page)).toBe(true);
  });
}

test("a letter typed in an empty fence in a quote stays in the quote", async ({ page }) => {
  await open(page, "> ```\n> ```\n");
  await page.locator("#editor pre").click();
  await page.keyboard.type("x");
  expect(await file(page)).toBe("> ```\n> x\n> ```\n");
});

test("Enter at the end of an indented code block and a pause raise no warning", async ({ page }) => {
  await openUnchecked(page, "p\n\n    one\n    two\n\nq\n");
  await caretIn(page, 1);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(2500);
  await expect(warnings(page)).toHaveCount(0);
  await page.keyboard.type("x");
  expect(await file(page)).toBe("p\n\n    one\n    two\n    x\n\nq\n");
});

test("Tab in a code block indents at the caret, and Shift+Tab takes it off and then leaves", async ({ page }) => {
  await open(page, `p\n\n\`\`\`\none\n${LONG}\n\`\`\`\n\nq\n\n\`\`\`\n${LONG}\n\`\`\`\n`);
  await caretIn(page, 0, LINE_START);
  await page.keyboard.press("Tab");
  await page.keyboard.type("y");
  expect(await file(page)).toContain("```\n    yone\n");
  expect(await focus(page)).toBe("editor");
  await page.keyboard.press("Shift+Tab");
  expect(await file(page)).toContain("```\nyone\n");
  await page.keyboard.press("ControlOrMeta+z");
  expect(await file(page)).toContain("```\n    yone\n");
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Shift+Tab");
  expect(await focus(page)).toBe("outside");
});

test("Tab over a selection of lines indents each, and keeps them selected", async ({ page }) => {
  await open(page, "```\none\n\ttwo\nthree\n```\n");
  await caretIn(page, 0, LINE_START);
  await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press(`Shift+${LINE_END}`);
  await page.keyboard.press("Tab");
  expect(await file(page)).toBe("```\n\tone\n\t\ttwo\nthree\n```\n");
  await page.keyboard.press("Shift+Tab");
  expect(await file(page)).toBe("```\none\n\ttwo\nthree\n```\n");
});

// A triple-click ends at the start of the block after in Chromium, and in the
// code block in Firefox.
test("Tab on a triple-clicked line indents it, with a paragraph after", async ({ page }) => {
  await open(page, "```\none\n```\n\nq\n");
  await page.locator("#editor pre code").click({ clickCount: 3, position: { x: 8, y: 5 } });
  await page.keyboard.press("Tab");
  expect(await file(page)).toBe("```\n    one\n```\n\nq\n");
  expect(await focus(page)).toBe("editor");
  await page.keyboard.press("Shift+Tab");
  expect(await file(page)).toBe("```\none\n```\n\nq\n");
});

test("Tab over a selection that reaches into the next block indents nothing", async ({ page }) => {
  await open(page, "```\none\n```\n\nqr\n");
  await caretIn(page, 0, LINE_START);
  await page.evaluate(() => getSelection().extend(document.querySelector("#editor > p").firstChild, 1));
  await page.keyboard.press("Tab");
  expect(await file(page)).toBe("```\none\n```\n\nqr\n");
});

test("Tab over a blank line alone changes nothing and stays in the editor", async ({ page }) => {
  await open(page, "```\na\n\nb\n```\n");
  await caretIn(page, 1);
  await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press("Tab");
  expect(await file(page)).toBe("```\na\n\nb\n```\n");
  await page.keyboard.type("z");
  expect(await file(page)).toBe("```\na\nzb\n```\n");
});

test("Tab from a paragraph passes the code blocks that scroll", async ({ page, browserName }) => {
  await open(page, `p\n\n\`\`\`\n${LONG}\n\`\`\`\n\nq\n\n\`\`\`\n${LONG}\n\`\`\`\n`);
  expect(await page.locator("#editor pre").first().evaluate((pre) => pre.scrollWidth > pre.clientWidth)).toBe(true);
  await page.locator("#editor > p").first().click();
  // The editor is the page's last stop. Chromium then names the page as
  // active, and Firefox the editor still, the focus being the browser's own:
  // there the key is no longer the page's to answer, so the way back is only
  // Chromium's to check.
  await page.keyboard.press("Tab");
  expect(await focus(page)).toBe(browserName === "firefox" ? "editor" : "outside");
  if (browserName !== "firefox") {
    await page.keyboard.press("Shift+Tab");
    expect(await focus(page)).not.toBe("PRE");
  }
  await page.locator("#editor > p").last().click();
  await page.keyboard.press("Shift+Tab");
  expect(await focus(page)).toBe("outside");
  await expect(page.locator("#editor pre[tabindex]")).toHaveCount(0);
  // And a click still leaves the focus with the editor.
  await page.locator("#editor pre").first().click();
  await page.keyboard.type("z");
  expect(await focus(page)).toBe("editor");
  expect(await file(page)).toContain("z");
});

test("Tab in a code block in a list item moves the item, as before", async ({ page }) => {
  await openUnchecked(page, "- a\n- b\n\n  ```\n  c\n  ```\n");
  await caretIn(page, 0);
  await page.keyboard.press("Tab");
  expect(await file(page)).toMatch(/^- a\n\n? {2}- b\n\n {4}```\n {4}c\n {4}```\n$/);
});

test("Tab in a table cell moves to the next cell, as before", async ({ page }) => {
  await open(page, "| a | b |\n|---|---|\n| c | d |\n");
  await page.locator("#editor td").first().click();
  await page.keyboard.press("Tab");
  await page.keyboard.type("z");
  expect(await file(page)).toBe("| a | b |\n|---|---|\n| c | z |\n");
});
