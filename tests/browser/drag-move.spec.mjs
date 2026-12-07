// A drag inside the document is a move, and what moves lands as the text it
// was (tasks/dragged-block-start.md): a piece of a line that would open a block
// if it started one — a continuation line reading as a reference definition,
// a `#` out of a line's middle — is text where it lands, and the file says so.
// Playwright's mouse does not start a native drag of a text selection in any
// of the three engines — pressed inside one, moved and released, nothing
// moves — so the selection is made and the drag's own events are dispatched
// on it: `dragstart` where it is, and `dragover` and `drop` at the place it
// goes, with a DataTransfer. The real handlers run, and the drop finds its
// place from the coordinates, as it does under a hand.

import { test, expect } from "@playwright/test";
import { useModelPage, open, markdown, paragraph } from "./model-page.mjs";

useModelPage(test);

// Select `text` in paragraph `n`, and drag it to just after `after` in
// paragraph `to`.
async function dragText(page, n, text, to, after) {
  await page.evaluate(({ n, text, to, after }) => {
    const find = (p, needle) => {
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const at = node.data.indexOf(needle);
        if (at >= 0) return { node, at };
      }
      throw new Error(`no ${needle} in paragraph`);
    };
    const paragraphs = editor.querySelectorAll(":scope > p");
    const from = find(paragraphs[n], text);
    const range = document.createRange();
    range.setStart(from.node, from.at);
    range.setEnd(from.node, from.at + text.length);
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    const target = find(paragraphs[to], after);
    const caret = document.createRange();
    caret.setStart(target.node, target.at + after.length);
    caret.collapse(true);
    const spot = caret.getBoundingClientRect();
    const data = new DataTransfer();
    data.setData("text/plain", text);
    const fire = (el, type, x, y) => el.dispatchEvent(new DragEvent(type,
      { bubbles: true, cancelable: true, clientX: x, clientY: y, dataTransfer: data }));
    const box = range.getBoundingClientRect();
    fire(from.node.parentElement, "dragstart", box.left + 1, box.top + 1);
    const x = spot.left, y = spot.top + spot.height / 2;
    fire(paragraphs[to], "dragover", x, y);
    fire(paragraphs[to], "drop", x, y);
    fire(from.node.parentElement, "dragend", x, y);
  }, { n, text, to, after });
}

test("a dragged line reading as a definition lands as text", async ({ page }) => {
  await open(page, "p\n[b]: v\n\nq r\n");
  await dragText(page, 0, "[b]: v", 1, "q");
  await expect(paragraph(page, 1)).toHaveText("q[b]: v r");
  expect(await markdown(page)).toMatch(/^p\n+q\[b\]: v r\n$/);
});

test("a heading marker dragged out of a line's middle lands as text", async ({ page }) => {
  await open(page, "a # x b\n\nq r\n");
  await dragText(page, 0, "# x", 1, "q");
  await expect(paragraph(page, 1)).toHaveText("q# x r");
  expect(await markdown(page)).toMatch(/\n\nq# x r\n$/);
});
