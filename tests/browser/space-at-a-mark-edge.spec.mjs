// A strike or a link does not hang over a space at its edge, on screen or in the
// file, and the next word typed goes on in it (tasks/struck-edge-space.md). The
// shapes are tests/write-fuzz.test.mjs's; this asks where an engine puts the caret
// and its text once the space is drawn outside.

import { test, expect } from "@playwright/test";
import { useModelPage, open, markdown } from "./model-page.mjs";

useModelPage(test);

for (const [name, tag, src, spaced, typed] of [
  ["strike", "s", "a ~~bc~~ d\n", "a ~~bc~~  d\n", "a ~~bc xy~~ d\n"],
  ["link", "a", "a [bc](u) d\n", "a [bc](u)  d\n", "a [bc xy](u) d\n"],
  ["strike that ends the paragraph", "s", "a ~~bc~~\n", "a ~~bc~~\n", "a ~~bc xy~~\n"],
  ["link that ends the paragraph", "a", "a [bc](u)\n", "a [bc](u)\n", "a [bc xy](u)\n"],
]) {
  test(`a space typed at the end of a ${name} is clear of it, and the next word is not`, async ({ page }) => {
    await open(page, src);
    await page.evaluate((tag) => {
      const node = document.querySelector(`#editor p ${tag}`).firstChild;
      editor.focus();
      getSelection().collapse(node, 2);
    }, tag);
    const mark = page.locator(`#editor p ${tag}`);
    await page.keyboard.press("Space");
    expect(await mark.evaluate((el) => el.textContent)).toBe("bc");
    expect(await markdown(page)).toBe(spaced);
    await page.keyboard.type("xy");
    expect(await mark.evaluate((el) => el.textContent.replace(/\u00A0/g, " "))).toBe("bc xy");
    expect(await markdown(page)).toBe(typed);
    await page.keyboard.press("Backspace");
    await page.keyboard.press("Backspace");
    expect(await mark.evaluate((el) => el.textContent)).toBe("bc");
    expect(await markdown(page)).toBe(spaced);
    for (let i = 0; i < 6 && (await markdown(page)) !== src; i++) await page.keyboard.press("ControlOrMeta+z");
    expect(await markdown(page)).toBe(src);
    expect(await mark.evaluate((el) => el.textContent)).toBe("bc");
  });
}

test("a word is made bold while a strike beside it ends in a space", async ({ page }) => {
  await open(page, "word ~~bc~~ d\n");
  await page.evaluate(() => { editor.focus(); getSelection().collapse(document.querySelector("#editor s").firstChild, 2); });
  await page.keyboard.press("Space");
  await page.evaluate(() => getSelection().setBaseAndExtent(document.querySelector("#editor p").firstChild, 0, document.querySelector("#editor p").firstChild, 4));
  await page.keyboard.press("ControlOrMeta+b");
  expect(await markdown(page)).toBe("**word** ~~bc~~  d\n");
});
