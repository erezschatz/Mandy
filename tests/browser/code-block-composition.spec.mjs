// A composition inside a code block reaches the file
// (tasks/composition-in-code-block.md). Before, the block's text was read as
// inline text, which a code block has none of, so the composition was refused
// and its text stayed on screen with nothing under it.
//
// The composition is an input method's, driven through Chromium's DevTools
// protocol as write-check.spec.mjs drives one; the other engines have no such
// door. Firefox's own composition, which `keyboard.insertText` raises there,
// is typed-lines.spec.mjs's fence case.

import { test, expect } from "@playwright/test";
import { useModelPage, open, markdown, LINE_END } from "./model-page.mjs";

useModelPage(test);

for (const [where, src, composing, text, want] of [
  ["a fenced code block", "```\nh x\n```\n", "a", "ab", "```\nh xab\n```\n"],
  ["an indented code block", "    h x\n", "ka", "かな", "    h xかな\n"],
  // Lines carrying a quote's prefix, which the source splice writes back.
  ["a fenced code block inside a quote", "> ```\n> h x\n> ```\n", "ka", "かな", "> ```\n> h xかな\n> ```\n"],
]) {
  test(`a composition in ${where} reaches the file`, async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "the composition is driven through Chromium's DevTools protocol");
    await open(page, src);
    await page.locator("#editor pre").first().click();
    await page.keyboard.press(LINE_END);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.imeSetComposition", { text: composing, selectionStart: composing.length, selectionEnd: composing.length });
    await cdp.send("Input.imeSetComposition", { text, selectionStart: text.length, selectionEnd: text.length });
    await cdp.send("Input.insertText", { text });
    await expect.poll(() => markdown(page)).toBe(want);
    await expect(page.locator("#editor pre").first()).toContainText(`h x${text}`);
  });
}
