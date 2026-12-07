// Inline code and links under the model core — TODO 3.1's slice 7, step 4 —
// driven through the format bar's Code button, Insert → Link… and Ctrl/Cmd+K,
// with the link dialog filled in the way a person fills it. Stands in for the
// hand run in Chromium and WebKit, like the two specs before it, and is judged
// the same way: what the paragraph shows, and the markdown the model holds.

import { test, expect } from "@playwright/test";
import { useModelPage, open, markdown, selected, paragraph, doubleClickWord, bar } from "./model-page.mjs";

useModelPage(test);

// The Link… dialog: the address field, pre-filled for an existing link, and
// the confirm button, which reads Insert or Update.
async function answerLink(page, address, { expectValue } = {}) {
  const field = page.locator(".notify-dialog-input");
  await expect(field).toBeVisible();
  if (expectValue !== undefined) await expect(field).toHaveValue(expectValue);
  await field.fill(address);
  await page.locator(".notify-dialog .notify-btn-primary").click();
  await expect(field).toHaveCount(0);
}

async function insertLinkFromMenu(page) {
  await page.locator('[data-menu="insertMenu"]').click();
  await page.locator('[data-action="insert-link"]').click();
}

test("Code over a word makes a code span, and again turns it back", async ({ page }) => {
  await open(page, "Run npm now.\n");
  await doubleClickWord(page, 0, "npm");
  await bar(page, "code");
  await expect(paragraph(page).locator("code")).toHaveText("npm");
  expect(await markdown(page)).toBe("Run `npm` now.\n");
  expect(await selected(page)).toBe("npm");
  await bar(page, "code");
  await expect(paragraph(page).locator("code")).toHaveCount(0);
  expect(await markdown(page)).toBe("Run npm now.\n");
});

// The bar judges a click by where its press began, so the release after a
// press on Code may land off the re-shown bar without hiding it. That answer
// belongs to the press: a click made from the keyboard afterwards, Enter on a
// menu-bar trigger, has no press and is a click away like any other.
test("a keyboard click after a press on the bar still hides it", async ({ page }) => {
  await open(page, "Run npm now.\n");
  await doubleClickWord(page, 0, "npm");
  await bar(page, "bold");
  await expect(page.locator("#formatBar")).toHaveClass(/visible/);
  await page.locator('[data-menu="insertMenu"]').focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#formatBar")).not.toHaveClass(/visible/);
});

// A code span binds tighter than an equation: a `$` typed into one after a
// price stays in the span, and the saved file reads back the same way.
test("a dollar typed into a code span after a price stays code", async ({ page }) => {
  await open(page, "costs $5 `npm` now\n");
  await doubleClickWord(page, 0, "npm");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.type("$");
  await expect(paragraph(page).locator("code")).toHaveText("npm$");
  expect(await markdown(page)).toBe("costs $5 `npm$` now\n");
  const reread = await page.evaluate(() => md.parseInline("costs $5 `npm$` now", {})[0].children.map((t) => t.type));
  expect(reread).not.toContain("math");
});

// Text typed over a code word stays code, the way text typed over a bold word
// stays bold (tasks/code-span-typed-over.md).
test("typing over a code word keeps it code", async ({ page }) => {
  await open(page, "run `npm` now\n");
  await doubleClickWord(page, 0, "npm");
  await page.keyboard.type("pnpm");
  await expect(paragraph(page).locator("code")).toHaveText("pnpm");
  expect(await markdown(page)).toBe("run `pnpm` now\n");
});

// The space after a bold code word is outside the bold: a selection taking it
// in is typed over the plain way, and the typed word keeps the bold.
test("typing over a bold code word and the space after it keeps the bold", async ({ page }) => {
  await open(page, "run **`npm`** now\n");
  await doubleClickWord(page, 0, "npm");
  await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.type("yarn");
  await expect(paragraph(page).locator("strong")).toHaveText("yarn");
  expect(await markdown(page)).toBe("run **yarn**now\n");
});

// Until step 5 this left the paragraph alone; since then it is the code block,
// and block-kinds.spec.mjs covers the rest of that half.
test("Code over a whole paragraph makes it a code block", async ({ page }) => {
  await open(page, "Whole line.\n");
  await paragraph(page).click({ clickCount: 3 });
  await bar(page, "code");
  expect(await markdown(page)).toBe("```\nWhole line.\n```\n");
});

test("a selection becomes a link through Insert → Link…", async ({ page }) => {
  await open(page, "See the docs now.\n");
  await doubleClickWord(page, 0, "docs");
  await insertLinkFromMenu(page);
  await answerLink(page, "example.com/docs", { expectValue: "" });
  await expect(paragraph(page).locator("a")).toHaveText("docs");
  expect(await markdown(page)).toBe("See the [docs](https://example.com/docs) now.\n");
});

test("at a bare caret the address goes in as its own link", async ({ page }) => {
  await open(page, "Go\n");
  await paragraph(page).click();
  await page.keyboard.press(process.platform === "darwin" ? "Meta+ArrowRight" : "End");
  await page.keyboard.type(" ");
  await page.keyboard.press("ControlOrMeta+k");
  await answerLink(page, "https://e.example");
  expect(await markdown(page)).toBe("Go [https://e.example](https://e.example)\n");
});

test("Ctrl/Cmd+K in a link offers its address, and a new one retargets it", async ({ page }) => {
  await open(page, "See [docs](https://a.example) now.\n");
  await doubleClickWord(page, 0, "docs");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ControlOrMeta+k");
  await answerLink(page, "https://b.example", { expectValue: "https://a.example" });
  expect(await markdown(page)).toBe("See [docs](https://b.example) now.\n");
});

test("leaving the address empty unlinks", async ({ page }) => {
  await open(page, "See [docs](https://a.example) now.\n");
  await doubleClickWord(page, 0, "docs");
  await page.keyboard.press("ControlOrMeta+k");
  await answerLink(page, "");
  await expect(paragraph(page).locator("a")).toHaveCount(0);
  expect(await markdown(page)).toBe("See docs now.\n");
});

test("one undo takes a link back", async ({ page }) => {
  await open(page, "See the docs now.\n");
  await doubleClickWord(page, 0, "docs");
  await page.keyboard.press("ControlOrMeta+k");
  await answerLink(page, "https://x.example");
  expect(await markdown(page)).toBe("See the [docs](https://x.example) now.\n");
  await page.keyboard.press("ControlOrMeta+z");
  expect(await markdown(page)).toBe("See the docs now.\n");
});

// Code is checkable in the Format menu, like the marks: found missing by the
// user on 2026-10-24, along with the control's name, which is "Code" now and
// not "Code block", since one control makes both.
test("the Format menu checks Code with the caret in a code span", async ({ page }) => {
  await open(page, "Run `npm` now.\n");
  await page.locator("#editor code").click();
  await page.locator('[data-menu="formatMenu"]').click();
  const item = page.locator('[data-action="format-code"]');
  await expect(item).toHaveText(/^Code$/);
  await expect(item).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(page.locator('#formatBar [data-format="code"]')).toHaveAttribute("title", "Code");
});

