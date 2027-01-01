// A selection with one end in a code block or a table and the other outside it,
// typed over, deleted and cut (tasks/selection-out-of-code-or-table.md). What each
// key leaves in the file is tests/write-fuzz.test.mjs's; this asks what an
// engine's own Select all, keys and clicks give.

import { test, expect } from "@playwright/test";
import { useModelPage, open, markdown, LINE_START } from "./model-page.mjs";

useModelPage(test);

const CODE = "```\nab\ncd\n```\n";
const TABLE = "| p | q |\n| - | - |\n| r | s |\n";
const text = (page) => page.evaluate(() => editor.innerText.replace(/[\s\u200B]+/g, " ").trim());

for (const [name, src] of [
  ["starts with code", `${CODE}\ntwo\n`],
  ["ends with code", `one\n\n${CODE}`],
  ["starts with a table", `${TABLE}\ntwo\n`],
  ["ends with a table", `one\n\n${TABLE}`],
  ["is code and a table", `${CODE}\n${TABLE}`],
  ["is a table", TABLE],
  ["starts with a rule", "***\n\ntwo\n"],
]) {
  test(`Select all in a document that ${name} is typed over, deleted and cut, and undone`, async ({ page }) => {
    for (const [keys, want] of [[["X"], "X\n"], [["Backspace"], ""], [["Delete", "X"], "X\n"], [["ControlOrMeta+x"], ""]]) {
      await open(page, src);
      await page.evaluate(() => editor.focus());
      await page.keyboard.press("ControlOrMeta+a");
      for (const key of keys) await page.keyboard.press(key);
      await expect.poll(() => markdown(page), { message: keys.join(" ") }).toBe(want);
      expect(await text(page)).toBe(want.trim());
      for (let i = 0; i < keys.length && (await markdown(page)) !== src; i++) await page.keyboard.press("ControlOrMeta+z");
      expect(await markdown(page)).toBe(src);
    }
  });
}

for (const [name, src, from, to, typed, gone] of [
  ["a paragraph into code", `one\n\n${CODE}`, ["one", 1], ["cd", 1], "oX\n\n```\nd\n```\n", "o\n\n```\nd\n```\n"],
  ["code into a paragraph", `${CODE}\ntwo\n`, ["cd", 1], ["two", 1], "```\nab\ncX\n```\n\nwo\n", "```\nab\nc\n```\n\nwo\n"],
  ["a paragraph into a table", `one\n\n${TABLE}`, ["one", 1], ["q", 1], "oX\n\n| | |\n| - | - |\n| r | s |\n", "o\n\n| | |\n| - | - |\n| r | s |\n"],
  ["a table into a paragraph", `${TABLE}\ntwo\n`, ["r", 0], ["two", 1], "| p | q |\n| - | - |\n| X | |\n\nwo\n", "| p | q |\n| - | - |\n| | |\n\nwo\n"],
  ["code into the paragraph straight under it", "one\n```\nzz\n```\ntwo\n", ["zz", 0], ["two", 1], "one\n\nXwo\n", "one\n\nwo\n"],
  ["code between two lists into the second", "- a\n\n```\nzz\n```\n\nmid\n\n- two\n- c\n", ["zz", 0], ["two", 1], "- a\n\nXwo\n\n- c\n", "- a\n\nwo\n\n- c\n"],
  // tasks/text-lost-between-lists.md
  ["two paragraphs between two lists into the second", "- a\n\nmid\n\nmore\n\n- two\n- c\n", ["mid", 0], ["two", 1], "- a\n\nXwo\n\n- c\n", "- a\n\nwo\n\n- c\n"],
  ["a table over a rule into another straight under it", `${TABLE}***\n| t | u |\n| - | - |\n`, ["r", 0], ["t", 1], "| p | q |\n| - | - |\n| X | |\n\n| | u |\n| - | - |\n", "| p | q |\n| - | - |\n| | |\n\n| | u |\n| - | - |\n"],
]) {
  test(`a selection from ${name} is typed over and deleted, undone and redone, and typing goes on there`, async ({ page }) => {
    for (const [key, want] of [["X", typed], ["Backspace", gone]]) {
      await open(page, src);
      await page.evaluate(([[a, i], [b, j]]) => {
        const at = (word) => {
          const walk = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
          for (let node; (node = walk.nextNode());) if (node.data.includes(word)) return [node, node.data.indexOf(word)];
        };
        const [[n, x], [m, y]] = [at(a), at(b)];
        editor.focus();
        getSelection().setBaseAndExtent(n, x + i, m, y + j);
      }, [from, to]);
      await page.keyboard.press(key);
      expect(await markdown(page)).toBe(want);
      await page.keyboard.press("ControlOrMeta+z");
      expect(await markdown(page)).toBe(src);
      await page.keyboard.press("ControlOrMeta+Shift+z");
      expect(await markdown(page)).toBe(want);
      if (key === "Backspace") await page.keyboard.press("X");
      expect(await markdown(page)).toBe(typed);
    }
  });
}

for (const [name, next] of [["code", CODE], ["a table", TABLE]]) {
  test(`a triple-clicked paragraph before ${name} is deleted, and nothing after it`, async ({ page }) => {
    await open(page, `one two\n\n${next}`);
    await page.locator("#editor > p").first().click({ clickCount: 3 });
    await page.keyboard.press("Backspace");
    expect(await markdown(page)).toBe(next);
  });
}

test("a triple-clicked line of code is deleted without the paragraph after it", async ({ page }) => {
  await open(page, "```\nab\n```\n\ntwo\n");
  await page.locator("#editor pre code").click({ clickCount: 3, position: { x: 5, y: 8 } });
  await page.keyboard.press("Backspace");
  expect(await markdown(page)).toMatch(/^```\n\n?```\n\ntwo\n$/);
});

test("Enter and Shift+Enter over Select all replace text that ends with a table", async ({ page }) => {
  for (const key of ["Enter", "Shift+Enter"]) {
    await open(page, `one\n\n${TABLE}`);
    await page.evaluate(() => editor.focus());
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press(key);
    expect(await text(page), key).toBe("");
  }
});

test("Enter and Shift+Enter over a triple-clicked last cell keep its text", async ({ page }) => {
  for (const src of [`${TABLE}\ntwo\n`, TABLE]) {
    for (const key of ["Enter", "Shift+Enter"]) {
      await open(page, src);
      await page.locator("#editor td").last().click({ clickCount: 3 });
      await page.keyboard.press(key);
      expect(await markdown(page), key).toContain("| r | s |");
    }
  }
});

// The selection ends in the block after the table, or in the editor: both are past
// the last cell and take nothing of what follows.
for (const [name, select] of [
  ["dragged to just below the table", async (page) => {
    const from = await page.evaluate(() => {
      const range = document.createRange();
      const node = document.querySelectorAll("#editor td")[0].firstChild;
      range.setStart(node, 1);
      range.setEnd(node, 2);
      const box = range.getBoundingClientRect();
      return { x: box.left, y: box.top + box.height / 2 };
    });
    const to = await page.locator("#editor > p").last().boundingBox();
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(to.x + 1, to.y + 3, { steps: 8 });
    await page.mouse.up();
  }],
  ["triple-clicked and extended to the last cell", async (page) => {
    await page.locator("#editor td").nth(0).click({ clickCount: 3 });
    await page.locator("#editor td").last().click({ modifiers: ["Shift"] });
  }],
]) {
  test(`Enter and Shift+Enter over cells ${name} keep them, and Backspace empties them`, async ({ page }) => {
    const src = "| pp | qq |\n| - | - |\n| rr | ss |\n\ntwo\n";
    for (const key of ["Enter", "Shift+Enter", "Backspace"]) {
      await open(page, src);
      await select(page);
      expect(await page.evaluate(() => getSelection().toString()), key).toMatch(/r\s+ss?/);
      await page.keyboard.press(key);
      if (key === "Backspace") expect(await markdown(page)).toMatch(/^\| pp \| qq \|\n\| - \| - \|\n\| r? ?\| s?s? ?\|\n\ntwo\n$/);
      // Firefox selects whole cells its own way, and Enter there adds a row.
      else expect(await markdown(page), key).toContain("| pp | qq |\n| - | - |\n| rr | ss |\n");
    }
  });
}

test("Enter and Shift+Enter over Select all take a table that is the document", async ({ page }) => {
  for (const key of ["Enter", "Shift+Enter"]) {
    await open(page, TABLE);
    await page.evaluate(() => editor.focus());
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.press(key);
    expect(await text(page), key).toBe("");
  }
});

for (const [name, src] of [["code", `${CODE}\ntwo\n`], ["a table", `${TABLE}\ntwo\n`]]) {
  test(`Backspace at the start of a paragraph after ${name} changes nothing`, async ({ page }) => {
    await open(page, src);
    await page.locator("#editor > p").last().click();
    await page.keyboard.press(LINE_START);
    await page.keyboard.press("Backspace");
    expect(await markdown(page)).toBe(src);
  });
}
