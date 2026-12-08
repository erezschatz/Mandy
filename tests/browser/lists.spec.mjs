// Bullet and numbered lists under the model core — TODO 3.1's slice 7, step 6 —
// through the bar at a line's start and the Format menu. Stands in for the
// hand run in Chromium and WebKit, judged by what the page shows and the
// markdown the model holds.
//
// A document with no list yet takes the sniffed default, which for one that
// sniffs to nothing is Turndown's own `*` and three spaces — the spelling the
// old core's save writes too.

import { test, expect } from "@playwright/test";
import { useModelPage, open, markdown, paragraph, menu, bar, LINE_START, LINE_END } from "./model-page.mjs";

useModelPage(test);

async function caretAtStart(page, locator) {
  await locator.click();
  await page.keyboard.press(LINE_START);
}

test("a paragraph becomes a bullet from the bar at its line's start", async ({ page }) => {
  await open(page, "One\n\nTwo\n");
  await caretAtStart(page, paragraph(page, 0));
  await bar(page, "ul");
  await expect(page.locator("#editor ul li")).toHaveText("One");
  expect(await markdown(page)).toBe("*   One\n\nTwo\n");
});

test("two paragraphs become one numbered list", async ({ page }) => {
  await open(page, "One\n\nTwo\n\nAfter\n");
  await caretAtStart(page, paragraph(page, 0));
  await page.keyboard.press("Shift+ArrowDown");
  await page.keyboard.press(`Shift+${LINE_END}`);
  await menu(page, "ol");
  await expect(page.locator("#editor ol li")).toHaveCount(2);
  expect(await markdown(page)).toBe("1. One\n2. Two\n\nAfter\n");
});

test("a new list takes the bullet the document already uses", async ({ page }) => {
  await open(page, "- first\n\nTwo\n");
  await paragraph(page, 0).click();
  await menu(page, "ul");
  expect(await markdown(page)).toBe("- first\n- Two\n");
});

test("Bullet list in a bullet takes it out of the list", async ({ page }) => {
  await open(page, "- a\n- b\n- c\n");
  await page.locator("#editor li").nth(1).click();
  await menu(page, "ul");
  expect(await markdown(page)).toBe("- a\n\nb\n\n- c\n");
});

test("Numbered list in a bullet switches the whole list", async ({ page }) => {
  await open(page, "- a\n- b\n- c\n");
  await page.locator("#editor li").nth(1).click();
  await menu(page, "ol");
  await expect(page.locator("#editor ol li")).toHaveCount(3);
  expect(await markdown(page)).toBe("1. a\n2. b\n3. c\n");
});

// Found by the Firefox hand run on 2026-10-26, and not Firefox's: the fixture's
// bullet list sits above a numbered list, and once switched the two are one
// list to the parser. The switch was refused, with a message that said
// nothing about why; it now joins the list below, as markdown reads it.
test("a switched list beside a numbered list joins it", async ({ page }) => {
  await open(page, "- a\n- b\n\n1. x\n1. y\n");
  await page.locator("#editor li").first().click();
  await menu(page, "ol");
  await expect(page.locator("#editor ol")).toHaveCount(1);
  await expect(page.locator("#editor ol li")).toHaveCount(4);
  // Numbered 1 and 1: the list it joins writes every number as 1, and new
  // numbering follows the document's habit.
  expect(await markdown(page)).toBe("1. a\n1. b\n\n1. x\n1. y\n");
});

test("a heading cannot go into a list, and says so", async ({ page }) => {
  await open(page, "# Title\n");
  await page.locator("#editor h1").click();
  await menu(page, "ul");
  await expect(page.getByText("Select paragraphs, or items of one list, to make a list.")).toBeVisible();
  expect(await markdown(page)).toBe("# Title\n");
});

test("one undo takes a list back", async ({ page }) => {
  await open(page, "One\n");
  await paragraph(page, 0).click();
  await menu(page, "ul");
  expect(await markdown(page)).toBe("*   One\n");
  await page.keyboard.press("ControlOrMeta+z");
  expect(await markdown(page)).toBe("One\n");
});

// A heading that opens a list item (TODO 1.17). Mandy offers no way to make
// one, but a file can hold one, and until 2026-11-28 typing into it left a
// document the emitter refused to write. The model page fails the test on any
// console error, which is how the refusal used to show.
test("typing into a heading that opens a list item still saves", async ({ page }) => {
  await open(page, "- # Title\n- b\n");
  await page.locator("#editor li h1").click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.type("!");
  expect(await markdown(page)).toBe("- # Title!\n- b\n");
  await page.keyboard.press("Enter");
  await page.keyboard.type("next");
  const written = await markdown(page);
  expect(written).toBe("- # Title!\n- next\n- b\n");
  await open(page, written);
  await expect(page.locator("#editor li")).toHaveCount(3);
  await expect(page.locator("#editor li h1")).toHaveCount(1);
});

// tasks/enter-in-loose-item.md: Enter at the end of a loose item's first
// paragraph makes a new item holding the rest. Its empty first paragraph is
// written as the bare marker with the rest on the next line, so the rest
// reopens in that item rather than outside the list; and once typed into,
// the item is written as any other.
test("Enter in a loose item before its second paragraph keeps the paragraph in the list", async ({ page }) => {
  await open(page, "- a\n\n  b\n");
  await page.locator("#editor li p").first().click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.press("Enter");
  await expect(page.locator("#editor li")).toHaveCount(2);
  const written = await markdown(page);
  expect(written).toBe("- a\n-\n  b\n");
  await open(page, written);
  await expect(page.locator("#editor li")).toHaveCount(2);
  await expect(page.locator("#editor li").nth(1)).toHaveText("b");
});

test("and text typed into the new item lands before the paragraph, in the same item", async ({ page }) => {
  await open(page, "- a\n\n  b\n");
  await page.locator("#editor li p").first().click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.press("Enter");
  await page.keyboard.type("new");
  const written = await markdown(page);
  expect(written).toBe("- a\n- new\n\n  b\n");
  await open(page, written);
  await expect(page.locator("#editor li")).toHaveCount(2);
  await expect(page.locator("#editor li").nth(1)).toContainText("new");
  await expect(page.locator("#editor li").nth(1)).toContainText("b");
});

test("Enter in a loose item inside a quote keeps the paragraph in the list", async ({ page }) => {
  await open(page, "> - a\n>\n>   b\n");
  await page.locator("#editor blockquote li p").first().click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.press("Enter");
  const written = await markdown(page);
  expect(written).toBe("> - a\n> -\n>   b\n");
  await open(page, written);
  await expect(page.locator("#editor blockquote li")).toHaveCount(2);
  await expect(page.locator("#editor blockquote li").nth(1)).toHaveText("b");
});

// tasks/ordered-list-loses-first-item.md: Backspace at the start of an
// ordered list's first item joins it into the paragraph above, and the item
// that heads the list now is written with the list's start, so the list
// reopens numbered as it is drawn, and inside an item reopens as a list.
test("Backspace at a numbered list's first item keeps the list starting where it did", async ({ page }) => {
  await open(page, "p\n\n1. a\n2. b\n");
  await caretAtStart(page, page.locator("#editor li").first());
  await page.keyboard.press("Backspace");
  const written = await markdown(page);
  expect(written).toBe("pa\n\n1. b\n");
  await open(page, written);
  await expect(page.locator("#editor ol li")).toHaveCount(1);
  expect(await page.locator("#editor ol").getAttribute("start")).toBeNull();
});

test("and inside an item, the numbered list after the joined paragraph is still a list", async ({ page }) => {
  await open(page, "- p\n  1. a\n  2. b\n");
  await caretAtStart(page, page.locator("#editor ol li").first());
  await page.keyboard.press("Backspace");
  const written = await markdown(page);
  expect(written).toBe("- pa\n  1. b\n");
  await open(page, written);
  await expect(page.locator("#editor ul > li > ol > li")).toHaveText("b");
});

test("Shift+Tab on a numbered list's first item leaves the rest numbered from the start", async ({ page }) => {
  await open(page, "- x\n  1. a\n  2. b\n");
  await caretAtStart(page, page.locator("#editor ol li").first());
  await page.keyboard.press("Shift+Tab");
  const written = await markdown(page);
  await open(page, written);
  await expect(page.locator("#editor ol li")).toHaveText("b");
  expect(await page.locator("#editor ol").getAttribute("start")).toBeNull();
});

// tasks/join-leaves-empty-item.md: Backspace at the start of an item holding
// a nested list joins its text into the item above, and the nested list goes
// under that item, with no empty bullet left behind — on screen and in the
// file alike.
test("Backspace at an item holding a nested list takes the list under the item above", async ({ page }) => {
  await open(page, "- a\n- b\n  - c\n");
  // Clicked on its first line: the middle of the item is its nested list.
  await page.locator("#editor > ul > li").nth(1).click({ position: { x: 4, y: 4 } });
  await page.keyboard.press(LINE_START);
  await page.keyboard.press("Backspace");
  await expect(page.locator("#editor > ul > li")).toHaveCount(1);
  await expect(page.locator("#editor > ul > li > ul > li")).toHaveText("c");
  const written = await markdown(page);
  expect(written).toBe("- ab\n  - c\n");
  await open(page, written);
  await expect(page.locator("#editor > ul > li")).toHaveCount(1);
  await expect(page.locator("#editor > ul > li > ul > li")).toHaveText("c");
});

test("and from a nested item, its list comes up one level under the item above", async ({ page }) => {
  await open(page, "- a\n  - b\n    - c\n");
  await page.locator("#editor ul ul > li").first().click({ position: { x: 4, y: 4 } });
  await page.keyboard.press(LINE_START);
  await page.keyboard.press("Backspace");
  await expect(page.locator("#editor > ul > li > ul > li")).toHaveText("c");
  await expect(page.locator("#editor ul ul ul")).toHaveCount(0);
  const written = await markdown(page);
  expect(written).toBe("- ab\n  - c\n");
  await open(page, written);
  await expect(page.locator("#editor > ul > li > ul > li")).toHaveText("c");
});

// tasks/join-empties-line-opener.md: a line that opens an item inside an item
// (`- - b`) leaves no empty bullet when its text is joined above: what the
// outer item held goes under the item above with the rest.
test("Backspace at an item its line opens inside another takes the rest under the item above", async ({ page }) => {
  await open(page, "- a\n- - b\n  - c\n");
  await caretAtStart(page, page.locator("#editor > ul > li").nth(1).locator("li").first());
  await page.keyboard.press("Backspace");
  await expect(page.locator("#editor > ul > li")).toHaveCount(1);
  await expect(page.locator("#editor > ul > li > ul > li")).toHaveText("c");
  const written = await markdown(page);
  expect(written).toBe("- ab\n  - c\n");
  await open(page, written);
  await expect(page.locator("#editor > ul > li")).toHaveCount(1);
  await expect(page.locator("#editor > ul > li > ul > li")).toHaveText("c");
});

test("and a selection deleted from the item above into that list keeps what is left of it", async ({ page }) => {
  await open(page, "- a\n- - b\n  - c\n  - d\n");
  await page.locator("#editor > ul > li").first().click();
  await page.evaluate(() => {
    const items = document.querySelectorAll("#editor li");
    const text = (li) => [...li.childNodes].find((n) => n.nodeType === 3) || li.querySelector("p").firstChild;
    getSelection().setBaseAndExtent(text(items[0]), 1, text(items[3]), 0);
  });
  await page.keyboard.press("Backspace");
  await expect(page.locator("#editor > ul > li")).toHaveCount(1);
  const written = await markdown(page);
  expect(written).toBe("- ac\n  - d\n");
  await open(page, written);
  await expect(page.locator("#editor > ul > li")).toHaveCount(1);
  await expect(page.locator("#editor > ul > li > ul > li")).toHaveText("d");
});

test("and a paragraph further down that item stays a paragraph when a selection takes its line", async ({ page }) => {
  await open(page, "- a\n- - b\n\n      para\n");
  await page.locator("#editor > ul > li").first().click();
  await page.evaluate(() => {
    const items = document.querySelectorAll("#editor li");
    const text = (li) => [...li.childNodes].find((n) => n.nodeType === 3) || li.querySelector("p").firstChild;
    getSelection().setBaseAndExtent(text(items[0]), 1, text(items[2]), 0);
  });
  await page.keyboard.press("Backspace");
  const written = await markdown(page);
  expect(written).toBe("- ab\n\n    para\n");
  await open(page, written);
  await expect(page.locator("#editor pre")).toHaveCount(0);
  await expect(page.locator("#editor > ul > li > p").nth(1)).toHaveText("para");
});

// tasks/adjacent-lists-merge.md: two lists of a kind parted only by a
// paragraph would reopen as one list once the paragraph is joined away, so
// the join merges them and the screen draws the one list the file holds.
test("Backspace at a paragraph between two lists of a kind leaves one list", async ({ page }) => {
  await open(page, "- a\n\np\n\n- b\n");
  await caretAtStart(page, page.locator("#editor > p"));
  await page.keyboard.press("Backspace");
  await expect(page.locator("#editor > ul")).toHaveCount(1);
  await expect(page.locator("#editor > ul > li")).toHaveText(["ap", "b"]);
  const written = await markdown(page);
  expect(written).toBe("- ap\n- b\n");
  await open(page, written);
  await expect(page.locator("#editor > ul")).toHaveCount(1);
  await expect(page.locator("#editor > ul > li")).toHaveText(["ap", "b"]);
});

test("and a selection deleted from the first list into the second leaves one list", async ({ page }) => {
  await open(page, "- a\n- x\n\np\n\n- b\n- y\n");
  await page.locator("#editor li").first().click();
  await page.evaluate(() => {
    const items = document.querySelectorAll("#editor li");
    const text = (li) => [...li.childNodes].find((n) => n.nodeType === 3) || li.querySelector("p").firstChild;
    getSelection().setBaseAndExtent(text(items[1]), 1, text(items[2]), 0);
  });
  await page.keyboard.press("Backspace");
  await expect(page.locator("#editor > ul")).toHaveCount(1);
  const written = await markdown(page);
  expect(written).toBe("- a\n- xb\n- y\n");
  await open(page, written);
  await expect(page.locator("#editor > ul > li")).toHaveText(["a", "xb", "y"]);
});

test("and a selection that takes a list whole between two others joins them tight", async ({ page }) => {
  await open(page, "- a\n\np\n\n- b\n\nqr\n\n- c\n");
  await page.locator("#editor li").first().click();
  await page.evaluate(() => {
    const a = document.querySelector("#editor li");
    const q = document.querySelectorAll("#editor > p")[1];
    const text = (el) => [...el.childNodes].find((n) => n.nodeType === 3) || el.querySelector("p").firstChild;
    getSelection().setBaseAndExtent(text(a), 1, text(q), 1);
  });
  await page.keyboard.press("Backspace");
  await expect(page.locator("#editor > ul")).toHaveCount(1);
  const written = await markdown(page);
  expect(written).toBe("- ar\n- c\n");
  await open(page, written);
  await expect(page.locator("#editor > ul > li")).toHaveText(["ar", "c"]);
});

// The paragraph the selection ends in is emptied and stays until the join
// that removes it. Firefox ends this range after the paragraph, at the
// editor, which the input layer cannot map (tasks/firefox-range-ends-at-editor.md).
test("and one that empties the paragraph it ends in joins them too", async ({ page, browserName }) => {
  test.skip(browserName === "firefox", "tasks/firefox-range-ends-at-editor.md");
  await open(page, "- a\n\np\n\n- b\n\nq\n\n- c\n");
  await page.locator("#editor li").first().click();
  await page.evaluate(() => {
    const a = document.querySelector("#editor li");
    const q = document.querySelectorAll("#editor > p")[1];
    const text = (el) => [...el.childNodes].find((n) => n.nodeType === 3) || el.querySelector("p").firstChild;
    getSelection().setBaseAndExtent(text(a), 1, text(q), 1);
  });
  await page.keyboard.press("Backspace");
  await expect(page.locator("#editor > ul")).toHaveCount(1);
  const written = await markdown(page);
  expect(written).toBe("- a\n- c\n");
  await open(page, written);
  await expect(page.locator("#editor > ul > li")).toHaveText(["a", "c"]);
});
