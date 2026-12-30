// A drag inside the document is a move, and what moves lands as the text it
// was (tasks/dragged-block-start.md): a piece of a line that would open a block
// if it started one — a continuation line reading as a reference definition,
// a `#` out of a line's middle — is text where it lands, and the file says so.
// The mouse makes the selection and the drag, so `dragstart`, `dragover` and
// `drop` are the engine's own. The paragraphs between keep the drop clear of
// the format bar, which opens beside the selection and takes a drop aimed
// under it.

import { test, expect } from "@playwright/test";
import { useModelPage, open, markdown, paragraph, selected, pressToDrag, LINE_END } from "./model-page.mjs";

useModelPage(test);

const BETWEEN = "m\n\nm\n\nm\n\nm\n\n";
const LAST = 5;

// Where `text` sits in paragraph `n`: its two ends and its middle.
const place = (page, n, text) => paragraph(page, n).evaluate((p, text) => {
  const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const at = node.data.indexOf(text);
    if (at < 0) continue;
    const range = document.createRange();
    range.setStart(node, at);
    range.setEnd(node, at + text.length);
    const box = range.getBoundingClientRect();
    return { left: box.left, right: box.right, middle: (box.left + box.right) / 2, y: box.top + box.height / 2 };
  }
  throw new Error(`no ${text} in paragraph`);
}, text);

// Select `text` in the first paragraph with the mouse, and drag it to just
// after `after` in the last.
async function dragText(page, text, after) {
  await page.evaluate(() => {
    window.dragEvents = [];
    for (const type of ["dragstart", "drop"]) {
      window.addEventListener(type, (e) => dragEvents.push(`${e.type} ${e.isTrusted}`), true);
    }
  });
  const from = await place(page, 0, text);
  await page.mouse.move(from.left, from.y);
  await page.mouse.down();
  await page.mouse.move(from.right, from.y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => selected(page)).toBe(text);
  // Past the double-click interval, so the press starts a drag and not a click.
  await page.waitForTimeout(600);

  const to = await place(page, LAST, after);
  await page.mouse.move(from.middle, from.y);
  await pressToDrag(page);
  await page.mouse.move(from.middle + 10, from.y, { steps: 3 });
  await page.mouse.move(to.right, to.y, { steps: 10 });
  await page.mouse.move(to.right + 0.5, to.y);
  await page.mouse.up();
  await expect.poll(() => page.evaluate(() => dragEvents)).toEqual(["dragstart true", "drop true"]);
}

test("a dragged line reading as a definition lands as text", async ({ page }) => {
  await open(page, `p\n[b]: v\n\n${BETWEEN}q r\n`);
  await dragText(page, "[b]: v", "q");
  await expect(paragraph(page, LAST)).toHaveText("q[b]: v r");
  expect(await markdown(page)).toMatch(/^p\n+m\n[\s\S]*\nq\[b\]: v r\n$/);
});

test("the same line, parted from the one above by Shift+Enter, leaves no break behind", async ({ page }) => {
  await open(page, `p\n\n${BETWEEN}q r\n`);
  await paragraph(page).click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("[b]: v");
  await dragText(page, "[b]: v", "q");
  await expect(paragraph(page, LAST)).toHaveText("q[b]: v r");
  expect(await markdown(page)).toMatch(/^p\n\nm\n[\s\S]*\nq\[b\]: v r\n$/);
});

test("a heading marker dragged out of a line's middle lands as text", async ({ page }) => {
  await open(page, `a # x b\n\n${BETWEEN}q r\n`);
  await dragText(page, "# x", "q");
  await expect(paragraph(page, LAST)).toHaveText("q# x r");
  expect(await markdown(page)).toMatch(/\n\nq# x r\n$/);
});
