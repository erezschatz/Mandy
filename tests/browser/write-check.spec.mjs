// Where the write check runs — tasks/write-read-back-check.md, stage 2.
//
// The check hangs off the editor's `input` and the two load doors
// (`verifyDocumentWrite` in app.js). Typing and an in-block delete re-render a
// single block and never reach `modelRender`, which is why it is not hooked
// there; this spec shows it runs after each edit that matters, with trusted
// keys, and that with the verify off nothing is written or parsed at all.
//
// It counts calls by replacing the page's `modelVerifyWrite` and `modelParse`
// with counting wrappers. Both are top-level function declarations in classic
// scripts, so they are properties of the window and every caller looks them up
// there by name: the wrapper is what the app calls.
//
// A composition is driven through Chromium's DevTools protocol, which raises
// the composition events an IME raises; Firefox and WebKit offer no such
// door, so that test runs in Chromium alone, and a real IME stays a hand check.

import { test, expect } from "@playwright/test";
import { useModelPage, open, paragraph, LINE_END } from "./model-page.mjs";

useModelPage(test);

const UNDO = process.platform === "darwin" ? "Meta+z" : "Control+z";

// Wrap the two functions and hand back a reader for the counts.
async function count(page) {
  await page.evaluate(() => {
    window.__writeChecks = 0;
    window.__parses = 0;
    const check = window.modelVerifyWrite;
    const parse = window.modelParse;
    window.modelVerifyWrite = (...args) => { window.__writeChecks += 1; return check(...args); };
    window.modelParse = (...args) => { window.__parses += 1; return parse(...args); };
  });
  return () => page.evaluate(() => ({ checks: window.__writeChecks, parses: window.__parses }));
}

async function caretAtEnd(page, n = 0) {
  await paragraph(page, n).click();
  await page.keyboard.press(LINE_END);
}

test("the check runs after a load, a letter typed, an in-block delete, Enter and an undo", async ({ page }) => {
  const read = await count(page);
  await open(page, "alpha beta\n\ngamma\n");
  expect((await read()).checks, "after the load").toBe(1);

  await caretAtEnd(page);
  let before = (await read()).checks;
  await page.keyboard.type("x");
  expect((await read()).checks, "after a letter typed").toBe(before + 1);

  before = (await read()).checks;
  await page.keyboard.press("Backspace");
  expect((await read()).checks, "after an in-block delete").toBe(before + 1);

  before = (await read()).checks;
  await page.keyboard.press("Enter");
  expect((await read()).checks, "after Enter").toBe(before + 1);

  before = (await read()).checks;
  await page.keyboard.press(UNDO);
  expect((await read()).checks, "after an undo").toBeGreaterThan(before);
});

test("with the verify off, nothing is written back or parsed on any of those paths", async ({ page }) => {
  await open(page, "alpha beta\n\ngamma\n");
  await page.evaluate(() => modelVerifySetEnabled(false));
  const read = await count(page);
  await caretAtEnd(page);
  await page.keyboard.type("xy");
  await page.keyboard.press("Backspace");
  await page.keyboard.press("Enter");
  await page.keyboard.press(UNDO);
  // The load door last, since it parses the document it is handed whatever
  // the verify says: what must not happen is a second parse, of the write.
  await page.evaluate(() => loadDocumentMarkdown("one\n"));
  expect(await read()).toEqual({ checks: 0, parses: 1 });
});

test("the check runs at a composition's end, and not while it is open", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "the composition is driven through Chromium's DevTools protocol");
  const read = await count(page);
  await open(page, "alpha\n");
  await caretAtEnd(page);
  const cdp = await page.context().newCDPSession(page);
  const before = (await read()).checks;
  await cdp.send("Input.imeSetComposition", { text: "ka", selectionStart: 2, selectionEnd: 2 });
  await cdp.send("Input.imeSetComposition", { text: "かな", selectionStart: 2, selectionEnd: 2 });
  expect((await read()).checks, "while the composition is open").toBe(before);
  await cdp.send("Input.insertText", { text: "かな" });
  await expect.poll(async () => (await read()).checks, { message: "after the composition's end" }).toBeGreaterThan(before);
  expect(await page.evaluate(() => documentMarkdown())).toBe("alphaかな\n");
});
