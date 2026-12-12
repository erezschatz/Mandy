// A tab parks its model under the model core — TODO 3.1's stage 4, slice 3.
// The Deno suite proves which path a switch takes, against a stand-in; these
// run the real model in the running app, and judge what the page shows, the
// markdown the model holds, and how many times a document was parsed.

import { test, expect } from "@playwright/test";
import { resolve } from "node:path";
import { useModelPage, open, markdown, LINE_END } from "./model-page.mjs";

useModelPage(test);

// Counts every parse from here on. A tab coming back must add none: its model
// is handed back as it stands, and a parse here would mean the document had
// been rebuilt from its stored HTML, which is what the switch used to do.
async function countParses(page) {
  await page.evaluate(() => {
    window.__parses = 0;
    const parse = modelParse;
    modelParse = (...args) => {
      window.__parses += 1;
      return parse(...args);
    };
  });
}

const parses = (page) => page.evaluate(() => window.__parses);

// A click on the tab in the bar, which is what the person does.
const switchTo = (page, id) => page.locator(`#tabBar [data-tab="${id}"]`).click();

test("a tab coming back is rendered from its model, with no parse", async ({ page }) => {
  await open(page, "Alpha\n\nBravo\n");
  await page.evaluate(() => newTab());
  await open(page, "Charlie\n");
  await countParses(page);

  await switchTo(page, 1);
  expect(await parses(page), "returning to tab 1 parses nothing").toBe(0);
  expect(await markdown(page)).toBe("Alpha\n\nBravo\n");

  await switchTo(page, 2);
  expect(await parses(page), "returning to tab 2 parses nothing").toBe(0);
  expect(await markdown(page)).toBe("Charlie\n");
});

test("undo reaches the tab's own history after a switch away and back", async ({ page }) => {
  await open(page, "Alpha\n");
  await page.locator("#editor p").first().click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.type("X");
  expect(await markdown(page)).toBe("AlphaX\n");

  await page.evaluate(() => newTab());
  await open(page, "Charlie\n");
  await switchTo(page, 1);

  await page.locator("#editor p").first().click();
  await page.keyboard.press("ControlOrMeta+z");
  expect(await markdown(page), "the typed letter is undone, and only that").toBe("Alpha\n");
});

// A tab comes back where it was left: how far down the view was, and the caret
// (tasks/4.13-tab-switch-position.md). Before, every tab was shown at whatever
// offset the window had, which is the other tab's, and the caret went to the
// top, out of view.
const longDocument = (word) =>
  Array.from({ length: 80 }, (_, i) => `${word} paragraph ${i}.`).join("\n\n") + "\n";

const scrollTop = (page) => page.evaluate(() => Math.round(window.scrollY));

test("two long tabs each come back at their own depth, with their caret", async ({ page }) => {
  await open(page, longDocument("Alpha"));
  await page.locator("#editor p", { hasText: "Alpha paragraph 40." }).click();
  await page.keyboard.press(LINE_END);
  const alphaDepth = await scrollTop(page);
  expect(alphaDepth, "tab 1 is scrolled down to paragraph 40").toBeGreaterThan(300);

  await page.evaluate(() => newTab());
  await open(page, longDocument("Bravo"));
  expect(await scrollTop(page), "a tab never shown starts at the top").toBe(0);
  await page.locator("#editor p", { hasText: "Bravo paragraph 10." }).click();
  await page.keyboard.press(LINE_END);
  const bravoDepth = await scrollTop(page);

  await switchTo(page, 1);
  expect(await scrollTop(page), "tab 1 comes back at its own depth").toBe(alphaDepth);
  await page.keyboard.type("X");
  expect(await markdown(page), "typing lands at tab 1's caret").toContain("Alpha paragraph 40.X");
  expect(await scrollTop(page), "and the view does not jump").toBe(alphaDepth);

  await switchTo(page, 2);
  expect(await scrollTop(page), "tab 2 comes back at its own depth").toBe(bravoDepth);
  await page.keyboard.type("Y");
  expect(await markdown(page), "typing lands at tab 2's caret").toContain("Bravo paragraph 10.Y");
});

test("a short tab after a long one is shown at its own top", async ({ page }) => {
  await page.setViewportSize({ width: 1000, height: 600 });
  await open(page, "Short\n");
  await page.evaluate(() => newTab());
  await open(page, longDocument("Long"));
  await page.locator("#editor p", { hasText: "Long paragraph 60." }).click();
  expect(await scrollTop(page)).toBeGreaterThan(300);

  await switchTo(page, 1);
  expect(await scrollTop(page), "the short tab is at its top, in every engine").toBe(0);
  await page.keyboard.type("Z");
  expect(await markdown(page), "with a caret in it").toContain("Z");
});

// tasks/open-leaves-no-caret.md: a file picked in the Open dialog takes typing
// at once. Before, the focus stayed on the dialog's hidden row, and nothing
// typed reached the document until a tab switch focused the editor.
test("a file opened from the dialog takes typing at once", async ({ page }) => {
  const dir = resolve("../fixtures");
  await page.evaluate(() => runToolbarAction("open-file-tab"));
  // The new tab starts the dialog at home; the fixtures are browsed to as a
  // click on each folder would, and the file is then picked by a real click.
  await page.evaluate((path) => loadDir(path), dir);
  await page.locator(".dialog-entry.is-file", { hasText: "crlf.md" }).click();
  await expect(page.locator("#editor")).toContainText("A file written on Windows");
  await page.keyboard.type("Q");
  expect(await markdown(page), "the letter lands at the top of the file").toMatch(/^# QA file/);
});
