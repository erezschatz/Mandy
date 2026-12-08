// Text that arrives typed with a line ending in it — dictation or a text
// replacement, the likely real senders, neither measured — lands as Paste
// without formatting lands the same text (tasks/typed-newline-throws.md).
// Before, the newline sat inside a text node and every save threw.
//
// `keyboard.insertText` hands the engine the whole string as one insertion,
// which is the nearest a harness comes to those inputs; each test also says
// which `beforeinput` the engine raised for it, since whether an engine sends
// a newline inside an `insertText` at all is what this measures. Chromium and
// WebKit raise one `insertText` holding the newline; Firefox raises an
// `insertCompositionText`, a composition committed whole, so there the
// input layer's composition path is the one under test.

import { test, expect } from "@playwright/test";
import { useModelPage, open, markdown, paragraph, LINE_END } from "./model-page.mjs";

useModelPage(test);

// Every `beforeinput` the editor sees from here on, as `type:data`.
async function listen(page) {
  await page.evaluate(() => {
    window.__inputs = [];
    document.querySelector("#editor").addEventListener("beforeinput", (e) => {
      window.__inputs.push(`${e.inputType}:${JSON.stringify(e.data)}`);
    }, true);
  });
}

for (const [where, src, locator, want, composed] of [
  ["a paragraph", "h x\n", "#editor p", "h xone\ntwo\n"],
  ["a setext heading", "h x\n===\n", "#editor h1", "h xone\ntwo\n===\n"],
  ["an ATX heading, which stays one line", "# h x\n", "#editor h1", "# h xone two\n"],
  // A composition in a code block never reaches the model, newline or not,
  // in any engine: tasks/composition-in-code-block.md. Firefox delivers this
  // insertion as one, so there it fails until that fix lands.
  ["a fenced code block, as two lines of its body", "```\nh x\n```\n", "#editor pre", "```\nh xone\ntwo\n```\n",
    "tasks/composition-in-code-block.md"],
]) {
  test(`text inserted with a line ending into ${where} is saved`, async ({ page, browserName }, info) => {
    test.fail(!!composed && browserName === "firefox", composed);
    await open(page, src);
    await page.locator(locator).first().click();
    await page.keyboard.press(LINE_END);
    await listen(page);
    await page.keyboard.insertText("one\ntwo");
    const inputs = await page.evaluate(() => window.__inputs);
    info.annotations.push({ type: "beforeinput", description: inputs.join(" | ") });
    expect(await markdown(page)).toBe(want);
  });
}

test("text inserted with a blank line in it makes a second paragraph", async ({ page }) => {
  await open(page, "h x\n");
  await paragraph(page).click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.insertText("one\n\ntwo");
  await expect(page.locator("#editor > p")).toHaveCount(2);
  expect(await markdown(page)).toBe("h xone\n\ntwo\n");
});

// Announced as typing, so text inserted with a line ending straight after a
// keystroke is one undo step with it, as two keystrokes are. Firefox under
// Playwright does not undo a committed composition at all, newline or not:
// tasks/firefox-composition-undo.md.
test("one undo takes text inserted with a line ending back, with the keystroke just before it", async ({ page, browserName }) => {
  test.fail(browserName === "firefox", "tasks/firefox-composition-undo.md");
  await open(page, "h x\n");
  await paragraph(page).click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.type("z");
  await page.keyboard.insertText("one\ntwo");
  expect(await markdown(page)).toBe("h xzone\ntwo\n");
  await page.keyboard.press("ControlOrMeta+z");
  expect(await markdown(page)).toBe("h x\n");
});
