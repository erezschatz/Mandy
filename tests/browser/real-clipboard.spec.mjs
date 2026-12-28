// Copies and pastes through the engine's own clipboard: Ctrl/Cmd+C and
// Ctrl/Cmd+V as trusted keys, between Mandy and another page, with no
// ClipboardEvent built by the test (tasks/6.10-hand-checks-under-machine.md).
// The operating system's clipboard, and what another application makes of it,
// stay a person's.

import { test, expect } from "@playwright/test";
import { useModelPage, open, markdown, paragraph, LINE_START, LINE_END } from "./model-page.mjs";

useModelPage(test);

test.beforeEach(async ({ context, browserName }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
});

// What another page receives as plain text. A textarea takes nothing else.
async function pastedAsText(page) {
  const other = await page.context().newPage();
  await other.setContent("<textarea></textarea>");
  await other.locator("textarea").click();
  await other.keyboard.press("ControlOrMeta+v");
  await expect(other.locator("textarea")).not.toHaveValue("");
  const text = await other.locator("textarea").inputValue();
  await other.close();
  return text;
}

async function copyAllAsText(page) {
  await page.locator("#editor").evaluate((el) => el.focus());
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.press("ControlOrMeta+c");
  return pastedAsText(page);
}

for (const [what, src, want] of [
  ["two lines parted by a break", "a one  \na two\n", "a one\na two"],
  ["a break before bold text", "a one  \n**a two**\n", "a one\na two"],
  ["a break inside bold text", "**a one  \na two**\n", "a one\na two"],
  ["two breaks in a row", "a  \nb  \nc\n", "a\nb\nc"],
  ["a line the file wraps, which is not a break", "a one\na two\n", "a one\na two"],
  ["a break in a list item", "- a one  \n  a two\n", "a one\na two"],
  ["verses of two lines with a gap between", "a one  \na two\n\n\nb one  \nb two\n", "a one\na two\n\n\nb one\nb two"],
]) {
  test(`copied as plain text: ${what}`, async ({ page }) => {
    await open(page, src);
    expect(await copyAllAsText(page)).toBe(want);
  });
}

test("copied as plain text: a code block keeps its own newlines", async ({ page }) => {
  await open(page, "```\na\n\nb\n```\n\nend\n");
  expect(await copyAllAsText(page)).toMatch(/^a\n\nb\n+end$/);
});

test("a line after a break, selected from its start, copies as that line", async ({ page }) => {
  await open(page, "a one  \na two\n");
  const line = await paragraph(page).evaluate((p) => {
    const range = document.createRange();
    range.selectNodeContents(p.lastChild);
    const box = [...range.getClientRects()].at(-1);
    return { x: box.right - 3, y: box.top + box.height / 2 };
  });
  await page.mouse.click(line.x, line.y);
  await page.keyboard.press(LINE_START);
  await page.keyboard.press(`Shift+${LINE_END}`);
  await page.keyboard.press("ControlOrMeta+c");
  expect(await pastedAsText(page)).toBe("a two");
});

test("lines typed with Shift+Enter copy as typed, and paste back into Mandy as breaks", async ({ page }) => {
  await open(page, "a one\n");
  await paragraph(page).click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.press("Shift+Enter");
  await page.keyboard.type("a two");
  expect(await copyAllAsText(page)).toBe("a one\na two");
  await open(page, "end\n");
  await paragraph(page).click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.press("Enter");
  await page.keyboard.press("ControlOrMeta+v");
  await expect.poll(() => markdown(page)).toMatch(/^end\n\na one {2}\na two\n?$/);
});
