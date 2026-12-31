// A selection that spans blocks, replaced: by a letter, a composition, a paste
// and Shift+Enter, with the engine's own selections and keys
// (tasks/typing-over-blocks.md). What is written is the model's own suites'
// (tests/write-fuzz.test.mjs); this asks what an engine selects and shows.

import { test, expect } from "@playwright/test";
import { useModelPage, open, markdown, paragraph, LINE_START } from "./model-page.mjs";

useModelPage(test);

// What is on screen, block by block.
const shown = (page) => page.evaluate(() =>
  [...editor.querySelectorAll("p, li, pre, th, td, h1")].map((el) => el.innerText.trimEnd()).filter(Boolean));

// From the fourth character of the first line down to the same place in the
// second, with the keyboard.
async function selectDown(page) {
  await page.locator("#editor > p, #editor li").first().click();
  await page.keyboard.press(LINE_START);
  for (let i = 0; i < 3; i++) await page.keyboard.press("ArrowRight");
  await page.keyboard.press("Shift+ArrowDown");
  for (let i = 0; i < 20 && (await page.evaluate(() => getSelection().toString())).replace(/\s+/g, " ") !== " two thr"; i++) {
    await page.keyboard.press("Shift+ArrowLeft");
  }
  expect((await page.evaluate(() => getSelection().toString())).replace(/\s+/g, " ")).toBe(" two thr");
}

const PARAGRAPHS = "one two\n\nthree four\n";

for (const [name, src, want] of [
  ["two paragraphs", PARAGRAPHS, "oneXYee four\n"],
  ["two list items", "- one two\n- three four\n", "- oneXYee four\n"],
]) {
  test(`letters typed over ${name} replace them, and one undo brings them back`, async ({ page }) => {
    await open(page, src);
    await selectDown(page);
    await page.keyboard.type("XY");
    expect(await markdown(page)).toBe(want);
    expect(await shown(page)).toEqual(["oneXYee four"]);
    await page.keyboard.press("ControlOrMeta+z");
    expect(await markdown(page)).toBe(src);
  });
}

for (const [name, next] of [
  ["a paragraph", "three four\n"],
  ["a list", "- a\n- b\n"],
  ["a code block", "```\ncode\n```\n"],
  ["a table", "| a | b |\n| - | - |\n| c | d |\n"],
  ["a rule", "***\n"],
]) {
  test(`a triple-clicked paragraph before ${name} is typed over, and nothing after it`, async ({ page }) => {
    await open(page, `one two\n\n${next}`);
    await paragraph(page).click({ clickCount: 3 });
    await page.keyboard.type("XY");
    expect(await markdown(page)).toBe(`XY\n\n${next}`);
    expect((await shown(page))[0]).toBe("XY");
  });
}

for (const [name, between] of [
  ["a paragraph", "two"],
  ["a rule", "***"],
  ["a code block", "```\ncode\n```"],
  ["a table", "| a | b |\n| - | - |\n| c | d |"],
]) {
  test(`a paragraph and ${name}, selected up to the next, are typed over and the next is not`, async ({ page }) => {
    await open(page, `one\n\n${between}\n\nthree\n`);
    await paragraph(page).click();
    await page.keyboard.press(LINE_START);
    await page.evaluate(() => {
      const last = document.createTreeWalker([...editor.querySelectorAll(":scope > p")].filter((p) => p.textContent).pop(), NodeFilter.SHOW_TEXT).nextNode();
      getSelection().extend(last, 0);
    });
    await page.keyboard.type("XY");
    expect(await markdown(page)).toBe("XY\n\nthree\n");
    expect(await shown(page)).toEqual(["XY", "three"]);
  });
}

// Firefox's triple-click takes in the break, or the equation, before the line, so
// they go with it there, as they did before.
for (const [name, src, want, firefox] of [
  ["line after a hard break", "zero  \none two\n\nthree four\n", "zero  \nX\n\nthree four\n", "zeroX\n\nthree four\n"],
  ["line after a hard break in an item", "- zero  \n  one\n- three\n", "- zero  \n  X\n- three\n", "- zeroX\n- three\n"],
  ["line after an equation", "$x$ one\n\nthree four\n", "$x$X\n\nthree four\n", "X\n\nthree four\n"],
]) {
  test(`a triple-clicked ${name} is replaced, and the next block is not`, async ({ page, browserName }) => {
    for (const how of ["typed", "composed", "pasted"]) {
      // Firefox's selection is inside one block, where a composition over a whole
      // item is an older fault (docs/older-faults.md); WebKit composes nothing.
      if (how === "composed" && browserName !== "chromium") continue;
      await open(page, src);
      const at = await page.evaluate(() => {
        const walk = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
        for (let node; (node = walk.nextNode());) {
          const i = node.data.indexOf("one");
          if (i < 0) continue;
          const range = document.createRange();
          range.setStart(node, i);
          range.setEnd(node, i + 3);
          const box = range.getBoundingClientRect();
          return [box.x + box.width / 2, box.y + box.height / 2];
        }
      });
      await page.mouse.click(...at, { clickCount: 3 });
      if (how === "typed") await page.keyboard.type("X");
      else if (how === "composed") await compose(page, browserName, "k", "X");
      else await page.evaluate(() => modelPasteInto("", "X"));
      await expect.poll(() => markdown(page), { message: how }).toBe(browserName === "firefox" ? firefox : want);
    }
  });
}

test("a triple-clicked cell is typed over, and the next cell is not", async ({ page }) => {
  await open(page, "| one | two |\n| --- | --- |\n");
  await page.locator("#editor th").first().click({ clickCount: 3 });
  await page.keyboard.type("X");
  expect(await markdown(page)).toBe("| X | two |\n| --- | --- |\n");
});

test("Select all over a list ending in an empty item is typed over in Firefox", async ({ page, browserName }) => {
  test.skip(browserName !== "firefox", "the others end it where a selection that only reaches the item ends");
  await open(page, "- one\n- two\n-\n");
  await page.locator("#editor li").first().click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("X");
  expect(await markdown(page)).toBe("- X\n");
});

test("a composition taken back over a triple-clicked heading leaves the paragraph after it", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium's DevTools protocol takes one back");
  await open(page, "# one\n\nthree four\n");
  await page.locator("#editor h1").click({ clickCount: 3 });
  await compose(page, browserName, "ka", "");
  await expect.poll(() => markdown(page)).toBe("#\n\nthree four\n");
});

test("everything selected in a one-paragraph document is replaced, typed or composed", async ({ page, browserName }) => {
  await open(page, "one\n");
  await paragraph(page).click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("X");
  expect(await markdown(page)).toBe("X\n");
  if (browserName === "webkit") return;
  await page.keyboard.press("ControlOrMeta+a");
  await compose(page, browserName, "k", "é");
  await expect.poll(() => markdown(page)).toBe("é\n");
  expect(await shown(page)).toEqual(["é"]);
});

test("a triple-clicked last line of code is typed over, and not the paragraph after", async ({ page }) => {
  await open(page, "```\none\ntwo\n```\n\nafter\n");
  const box = await page.locator("#editor pre code").boundingBox();
  await page.mouse.click(box.x + 8, box.y + box.height * 0.75, { clickCount: 3 });
  await page.keyboard.type("X");
  expect(await markdown(page)).toBe("```\none\nX\n```\n\nafter\n");
});

test("a paste over a triple-clicked paragraph leaves the next one alone", async ({ page }) => {
  await open(page, PARAGRAPHS);
  await paragraph(page).click({ clickCount: 3 });
  await page.evaluate(() => modelPasteInto("", "pasted"));
  expect(await markdown(page)).toBe("pasted\n\nthree four\n");
  expect(await shown(page)).toEqual(["pasted", "three four"]);
});

test("Paste without formatting over two paragraphs shows what the file holds", async ({ page }) => {
  await open(page, PARAGRAPHS);
  await selectDown(page);
  await page.evaluate(() => modelPastePlain("Z"));
  expect(await markdown(page)).toBe("oneZee four\n");
  expect(await shown(page)).toEqual(["oneZee four"]);
});

test("Shift+Enter over two paragraphs shows what the file holds", async ({ page }) => {
  await open(page, PARAGRAPHS);
  await selectDown(page);
  await page.keyboard.press("Shift+Enter");
  expect(await markdown(page)).toBe("one  \nee four\n");
  expect(await shown(page)).toEqual(["one\nee four"]);
});

// Chromium's composition is an input method's, through its DevTools protocol,
// and Firefox's is the one `keyboard.insertText` raises there. WebKit has no
// door to one.
async function compose(page, browserName, first, text) {
  if (browserName === "firefox") return page.keyboard.insertText(text);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Input.imeSetComposition", { text: first, selectionStart: first.length, selectionEnd: first.length });
  if (text) await cdp.send("Input.insertText", { text });
  else await cdp.send("Input.imeSetComposition", { text: "", selectionStart: 0, selectionEnd: 0 });
}
const noDoor = (browserName) => test.skip(browserName === "webkit", "Playwright's WebKit raises no composition");

test("a composition over two paragraphs replaces them on screen and in the file", async ({ page, browserName }) => {
  noDoor(browserName);
  await open(page, PARAGRAPHS);
  await selectDown(page);
  await compose(page, browserName, "ka", "かな");
  await expect.poll(() => markdown(page)).toBe("oneかなee four\n");
  expect(await shown(page)).toEqual(["oneかなee four"]);
  await page.keyboard.type("x");
  expect(await markdown(page)).toBe("oneかなxee four\n");
});

test("a composition taken back over two cells changes nothing", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium's DevTools protocol takes one back");
  const src = "| aa | bb |\n| -- | -- |\n";
  await open(page, src);
  await page.evaluate(() => {
    const [a, b] = editor.querySelectorAll("th");
    editor.focus();
    getSelection().setBaseAndExtent(a.firstChild, 1, b.firstChild, 1);
  });
  await compose(page, browserName, "ka", "");
  await expect.poll(() => page.locator("#editor th").allTextContents()).toEqual(["aa", "bb"]);
  expect(await markdown(page)).toBe(src);
});

test("a composition taken back over two paragraphs leaves screen and file agreeing", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "only Chromium's DevTools protocol takes one back");
  await open(page, PARAGRAPHS);
  await selectDown(page);
  await compose(page, browserName, "ka", "");
  await expect.poll(() => shown(page)).toEqual(["oneee four"]);
  expect(await markdown(page)).toBe("oneee four\n");
});

for (const [name, src, from, to] of [
  ["a paragraph into a code block", "one\n\n```\ncode\n```\n", "#editor > p", "#editor pre code"],
  ["a paragraph into a table", "one\n\n| a | b |\n| - | - |\n", "#editor > p", "#editor th:last-child"],
  ["one cell into another", "| aa | bb |\n| -- | -- |\n", "#editor th", "#editor th:last-child"],
]) {
  test(`text over a selection from ${name} changes nothing, typed or composed`, async ({ page, browserName }) => {
    await open(page, src);
    const before = await shown(page);
    const select = () => page.evaluate(([from, to]) => {
      const text = (css) => document.createTreeWalker(document.querySelector(css), NodeFilter.SHOW_TEXT).nextNode();
      editor.focus();
      getSelection().setBaseAndExtent(text(from), 1, text(to), 1);
    }, [from, to]);
    await select();
    await page.keyboard.type("X");
    expect(await markdown(page)).toBe(src);
    expect(await shown(page)).toEqual(before);
    if (browserName === "webkit") return;
    await select();
    await compose(page, browserName, "k", "é");
    await expect.poll(() => shown(page)).toEqual(before);
    expect(await markdown(page)).toBe(src);
  });
}
