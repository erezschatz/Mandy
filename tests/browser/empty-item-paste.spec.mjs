// Pasting and dropping into an empty list item, with the engine's own clipboard
// and mouse (tasks/paste-into-empty-item.md).

import { test, expect } from "@playwright/test";
import { useModelPage, pressToDrag } from "./model-page.mjs";

useModelPage(test);

const file = (page) => page.evaluate(() => documentMarkdown());
// What the save warning asks, of the document as it stands.
const reopens = (page) => page.evaluate(() => !modelWriteFirstDifference(modelCurrentDocument(), md, documentMarkdown()));
const redrawn = (page) => page.evaluate(() => {
  const was = editor.textContent;
  modelRender(editor, modelCurrentDocument(), md);
  return was === editor.textContent;
});
async function load(page, markdown) {
  await page.evaluate((src) => { loadDocumentMarkdown(src); undoReset(); }, markdown);
}
async function copyText(page, text) {
  await page.evaluate(() => { const t = document.createElement("textarea"); t.id = "zz-clip"; document.body.prepend(t); });
  await page.locator("#zz-clip").fill(text);
  await page.locator("#zz-clip").focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+c");
  await page.evaluate(() => document.getElementById("zz-clip").remove());
}
async function caretInEmpty(page) {
  await page.evaluate(() => {
    const empty = [...editor.querySelectorAll("li")].find((li) => !li.textContent.trim());
    editor.focus();
    getSelection().collapse(empty, 0);
  });
}

for (const [name, before, word, lines, paragraphs] of [
  ["bullet", "- a\n- \n", "- a\n- w\n", "- a\n- l1\n  l2\n", "- a\n- p1\n\n  p2\n"],
  ["numbered item", "1. a\n2. \n3. c\n", "1. a\n2. w\n3. c\n", "1. a\n2. l1\n   l2\n3. c\n", "1. a\n2. p1\n\n   p2\n3. c\n"],
  ["bullet in a quote", "> - a\n> - \n", "> - a\n> - w\n", "> - a\n> - l1\n>   l2\n", "> - a\n> - p1\n>\n>   p2\n"],
  ["lone bullet", "- \n\nq\n", "- w\n\nq\n", "- l1\n  l2\n\nq\n", "- p1\n\n  p2\n\nq\n"],
]) {
  test(`text pasted into an empty ${name} lands in it`, async ({ page }) => {
    for (const [text, after] of [["w", word], ["l1\nl2", lines], ["p1\n\np2", paragraphs]]) {
      await copyText(page, text);
      await load(page, before);
      await caretInEmpty(page);
      await page.keyboard.press("ControlOrMeta+v");
      await expect.poll(() => file(page)).toBe(after);
      expect(await reopens(page), text).toBe(true);
      expect(await redrawn(page), text).toBe(true);
      await page.keyboard.press("ControlOrMeta+z");
      expect(await file(page)).toBe(before);
    }
  });
}

test("the menu's three pastes land in an empty bullet", async ({ page }) => {
  for (const [door, after] of [
    ["modelPasteInto('<b>B</b>', 'B')", "- a\n- **B**\n"],
    ["modelPastePlain('w')", "- a\n- w\n"],
    ["modelPasteMarkdown('*w*')", "- a\n- *w*\n"],
    ["modelPasteInto('', '')", "- a\n- \n"],
  ]) {
    await load(page, "- a\n- \n");
    await caretInEmpty(page);
    await page.evaluate(door);
    expect(await file(page), door).toBe(after);
  }
});

test("a word dragged onto an empty bullet is moved there", async ({ page }) => {
  await load(page, "word here\n\n- a\n- \n");
  await page.locator("#editor > p").dblclick({ position: { x: 8, y: 8 } });
  const from = await page.locator("#editor > p").boundingBox();
  const to = await page.locator("#editor li").nth(1).boundingBox();
  await page.mouse.move(from.x + 10, from.y + from.height / 2);
  await pressToDrag(page);
  await page.mouse.move(from.x + 30, from.y + 20, { steps: 4 });
  await page.mouse.move(to.x + 20, to.y + to.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect.poll(() => file(page)).toMatch(/^ ?here\n\n- a\n- word ?\n$/);
});
