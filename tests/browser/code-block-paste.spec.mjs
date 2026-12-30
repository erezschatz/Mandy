// Pasting and dropping into a code block, with the engine's own clipboard and
// mouse (tasks/paste-into-code-block.md).

import { test, expect } from "@playwright/test";
import { open, useModelPage, pressToDrag, LINE_START, LINE_END } from "./model-page.mjs";

useModelPage(test);

const file = (page) => page.evaluate(() => documentMarkdown());
const readsBack = (page) => page.evaluate(() => modelVerifyWrite(modelCurrentDocument(), md, documentMarkdown()) === null);
// The checks are off: the render one misreads a code block in a list item
// (docs/older-faults.md). What is written is read back here.
async function load(page, markdown) {
  await page.evaluate((src) => { modelVerifySetEnabled(false); loadDocumentMarkdown(src); undoReset(); }, markdown);
}
async function copyText(page, text) {
  await page.evaluate(() => { const t = document.createElement("textarea"); t.id = "zz-clip"; document.body.prepend(t); });
  await page.locator("#zz-clip").fill(text);
  await page.locator("#zz-clip").focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+c");
  await page.evaluate(() => document.getElementById("zz-clip").remove());
}
const code = (page) => page.locator("#editor pre code").first();
async function caretAtEnd(page) {
  await code(page).click({ position: { x: 3, y: 5 } });
  await page.keyboard.press(LINE_END);
}

for (const [name, before, prefix, foot] of [
  ["a fence", "```\nab\n```\n", "", "```\n"],
  ["an indented code block", "p\n\n    ab\n", "    ", ""],
  ["a fence in a list item", "- p\n\n  ```\n  ab\n  ```\n", "  ", "  ```\n"],
  ["an indented code block in a list item", "- p\n\n      ab\n", "      ", ""],
  ["a fence in a quote", "> ```\n> ab\n> ```\n", "> ", "> ```\n"],
  ["an indented code block in a quote", "> p\n>\n>     ab\n", ">     ", ""],
]) {
  test(`one line and three pasted into ${name} go in as they are`, async ({ page }) => {
    const head = before.slice(0, before.length - foot.length - 1);
    await copyText(page, "**x** # y");
    await load(page, before);
    await caretAtEnd(page);
    await page.keyboard.press("ControlOrMeta+v");
    await expect.poll(() => file(page)).toBe(`${head}**x** # y\n${foot}`);
    await copyText(page, "1\n  # 2\n3");
    await load(page, before);
    await caretAtEnd(page);
    await page.keyboard.press("ControlOrMeta+v");
    await expect.poll(() => file(page)).toBe(`${head}1\n${prefix}  # 2\n${prefix}3\n${foot}`);
    expect(await readsBack(page)).toBe(true);
    await page.keyboard.type("z");
    expect(await file(page)).toBe(`${head}1\n${prefix}  # 2\n${prefix}3z\n${foot}`);
  });
}

test("a paste over a word in code replaces it, and undo brings it back", async ({ page }) => {
  await copyText(page, "new");
  await open(page, "```\nabc def\n```\n");
  await code(page).dblclick({ position: { x: 8, y: 6 } });
  await page.keyboard.press("ControlOrMeta+v");
  await expect.poll(() => file(page)).toBe("```\nnew def\n```\n");
  expect(await code(page).textContent()).toBe("new def\n");
  await page.keyboard.press("ControlOrMeta+z");
  expect(await file(page)).toBe("```\nabc def\n```\n");
});

test("formatted text copied from the document is pasted into code as plain text", async ({ page }) => {
  await open(page, "**bold** word\n\n```\nab\n```\n");
  await page.locator("#editor strong").dblclick();
  await page.keyboard.press("ControlOrMeta+c");
  // Takes the format bar away, which opens over the code below.
  await page.keyboard.press("ArrowRight");
  await caretAtEnd(page);
  await page.keyboard.press("ControlOrMeta+v");
  await expect.poll(() => file(page)).toBe("**bold** word\n\n```\nabbold\n```\n");
});

test("the menu's three pastes put the text in code as it is", async ({ page }) => {
  for (const door of ["modelPasteInto('<b>**x**</b><p># y</p>', '**x**\\n# y')", "modelPastePlain('**x**\\r\\n# y')", "modelPasteMarkdown('**x**\\n# y')"]) {
    await open(page, "```\nab\n```\n");
    await caretAtEnd(page);
    await page.evaluate(door);
    expect(await file(page), door).toBe("```\nab**x**\n# y\n```\n");
  }
});

// A fence is lengthened when what lands holds a line that would close it.
const EXAMPLE = "\n```js\ny\n```";
for (const [name, before, after] of [
  ["a fence", "```\nab\n```\n\nafter\n", "````\nab\n```js\ny\n```\n````\n\nafter\n"],
  ["a fence in a list item", "- p\n\n  ```\n  ab\n  ```\n", "- p\n\n  ````\n  ab\n  ```js\n  y\n  ```\n  ````\n"],
  ["a fence in a quote", "> ```\n> ab\n> ```\n", "> ````\n> ab\n> ```js\n> y\n> ```\n> ````\n"],
  ["a fence nobody closed", "```\nab\n", "````\nab\n```js\ny\n```\n"],
  ["a longer fence", "````\nab\n````\n", "````\nab\n```js\ny\n```\n````\n"],
  ["a fence of tildes", "~~~\nab\n~~~\n", "~~~\nab\n```js\ny\n```\n~~~\n"],
  ["a fence in a numbered item", "1. p\n\n   ```\n   ab\n   ```\n", "1. p\n\n   ````\n   ab\n   ```js\n   y\n   ```\n   ````\n"],
  ["an indented code block", "p\n\n    ab\n", "p\n\n    ab\n    ```js\n    y\n    ```\n"],
]) {
  test(`a markdown example pasted into ${name} stays in it`, async ({ page }) => {
    await copyText(page, EXAMPLE);
    await load(page, before);
    await caretAtEnd(page);
    await page.keyboard.press("ControlOrMeta+v");
    await expect.poll(() => file(page)).toBe(after);
    expect(await readsBack(page)).toBe(true);
    await page.keyboard.press("ControlOrMeta+z");
    expect(await file(page)).toBe(before);
  });
}

// A tab before the backticks is worth fewer than four columns in a container.
for (const [name, before, prefix] of [
  ["a list item", "- p\n\n  ```\n  ab\n  ```\n\n  q\n", "  "],
  ["a numbered item", "1. p\n\n   ```\n   ab\n   ```\n\n   q\n", "   "],
  ["a quote", "> ```\n> ab\n> ```\n>\n> q\n", "> "],
]) {
  test(`backticks behind a tab pasted into a fence in ${name} stay in it`, async ({ page }) => {
    await copyText(page, "\n- s\n\n\t```sh\n\trun\n \t```\nend");
    await load(page, before);
    await caretAtEnd(page);
    await page.keyboard.press("ControlOrMeta+v");
    await expect.poll(() => file(page)).toContain(`${prefix}end\n${prefix}\`\`\`\`\n`);
    expect(await readsBack(page)).toBe(true);
  });
}

test("a paste of very many lines lands, and undo takes it back", async ({ page }) => {
  await load(page, "```\nab\n```\n");
  await caretAtEnd(page);
  const landed = await page.evaluate(() => {
    modelPastePlain("\n```" + "\nx".repeat(140000));
    const text = documentMarkdown();
    return [text.startsWith("````\nab\n```\nx\n") && text.endsWith("x\n````\n"), text.length, editor.textContent.length];
  });
  expect(landed).toEqual([true, 280017, 280007]);
  await page.keyboard.press("ControlOrMeta+z");
  expect(await file(page)).toBe("```\nab\n```\n");
});

test("backticks pasted after other text on a line leave the fence as it is", async ({ page }) => {
  await copyText(page, "```");
  await open(page, "```\nab\n```\n");
  await caretAtEnd(page);
  await page.keyboard.press("ControlOrMeta+v");
  await expect.poll(() => file(page)).toBe("```\nab```\n```\n");
});

for (const [name, written, landed] of [
  ["a word the file escapes", "\\_id\\_", "_id_"],
  ["a word the file writes with references", "a&lt;b&amp;", "a<b&"],
  ["a bold word", "**bold**", "**bold**"],
]) {
  test(`${name} dragged into code lands as ${landed}`, async ({ page }) => {
    await open(page, `${written}\n\n\`\`\`\nab\n\`\`\`\n`);
    await page.locator("#editor > p").click({ position: { x: 4, y: 8 } });
    await page.keyboard.press(LINE_START);
    await page.keyboard.press(`Shift+${LINE_END}`);
    await dragToCode(page);
    await expect.poll(() => code(page).textContent()).toBe(`ab${landed}\n`);
    expect(await file(page)).not.toContain(written + "\n\n```");
  });
}

async function dragToCode(page) {
  const from = await page.locator("#editor > p").boundingBox();
  const to = await code(page).boundingBox();
  await page.mouse.move(from.x + 10, from.y + from.height / 2);
  await pressToDrag(page);
  await page.mouse.move(from.x + 30, from.y + 20, { steps: 4 });
  await page.mouse.move(to.x + 100, to.y + 8, { steps: 8 });
  await page.mouse.up();
}

test("a word dragged from a paragraph into code is moved there", async ({ page }) => {
  await open(page, "word here\n\n```\nab\n```\n");
  await page.locator("#editor > p").dblclick({ position: { x: 8, y: 8 } });
  await dragToCode(page);
  await expect.poll(() => file(page)).toMatch(/^ ?here\n\n```\nabword ?\n```\n$/);
  expect(await code(page).textContent()).toMatch(/^abword ?\n$/);
});

for (const src of ["```\nabc def\n```\n", "abc def\n"]) {
  test(`a paste with nothing to land leaves the selection in ${JSON.stringify(src)}`, async ({ page }) => {
    await open(page, src);
    await page.locator("#editor pre code, #editor > p").first().dblclick({ position: { x: 8, y: 6 } });
    await page.evaluate(() => modelPasteInto("", ""));
    expect(await file(page)).toBe(src);
  });
}
