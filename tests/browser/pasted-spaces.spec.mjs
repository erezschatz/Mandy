// A space the clipboard's HTML holds in a tag of its own is kept in a paste
// (tasks/pasted-space-in-its-own-tag.md): WebKit copies the space beside a bold
// word that way, and highlighted code on a web page holds every one so.

import { test, expect } from "@playwright/test";
import { useModelPage, open, markdown, paragraph, LINE_END } from "./model-page.mjs";

useModelPage(test);

test("a sentence copied from another page keeps the spaces beside its marks", async ({ page, context, browserName }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const other = await context.newPage();
  await other.setContent('<p>one <b>two</b> three <i>four</i> five <a href="https://example.org/">six</a> seven</p>');
  await other.keyboard.press("ControlOrMeta+a");
  await other.keyboard.press("ControlOrMeta+c");
  await other.close();
  await open(page, "start\n");
  await paragraph(page).click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.press("Enter");
  await page.keyboard.press("ControlOrMeta+v");
  await expect.poll(() => markdown(page))
    .toMatch(/^start\n\none \*\*two\*\* three ([*_])four\1 five \[six\]\(https:\/\/example\.org\/\) seven\n$/);
  await expect(paragraph(page, 1)).toHaveText("one two three four five six seven");
});

const NBSP = "\u00a0";
for (const [what, html, want] of [
  ["WebKit's own spelling of it",
    `<span>a<span class="Apple-converted-space">${NBSP}</span></span><b>b</b><span><span class="Apple-converted-space">${NBSP}</span>c</span>`,
    "sa **b** c\n"],
  ["highlighted code, its newline and indent too",
    '<pre><code>def<span class="w"> </span>f():<span>\n</span><span>    </span>pass</code></pre>',
    "s\n\n```\ndef f():\n    pass\n```\n"],
  ["between two bold words, bold itself", "<b>a</b><b> </b><b>b</b>", "s**a** **b**\n"],
  ["two tags deep", "a<span><i> </i></span>b", "sa b\n"],
  ["in inline code", "x <code>a<span> </span>b</code> y", "sx `a b` y\n"],
  ["beside a U+FEFF", "a<span>\ufeff </span>b", "sa b\n"],
  // What was junk still is.
  ["an empty wrapper", "a<span></span>b", "sab\n"],
  ["one holding only U+FEFF", "a<span>\ufeff</span>b", "sab\n"],
  ["a blank paragraph with a wrapped space", "<p>a</p><p><span> </span></p><p>b</p>", "sa\n\nb\n"],
  ["a blank div with one", `<div>a</div><div><span>${NBSP}</span></div><div>b</div>`, "sa\n\nb\n"],
  ["a blank paragraph with nothing in it", "<p>a</p><p></p><p>b</p>", "sa\n\nb\n"],
  ["nothing but wrapped spaces, where the plain text lands", "<span><b> </b></span>", "sPLAIN\n"],
  ["a wrapped space between two paragraphs", "<p>a</p><span> </span><p>b</p>", "sa\n\nb\n"],
  ["one at a paragraph's start", "<p><span>    </span>a</p>", "sa\n"],
  ["one at a paragraph's end", "<p>a<span> </span></p>", "sa\n"],
  ["one alone in a list item", "<ul><li><span> </span></li><li>b</li></ul>", "s\n\n*   b\n"],
  ["one alone in a heading", "<h2><span> </span></h2><p>x</p>", "sx\n"],
  ["one alone in a table cell", "<table><tr><th>h</th></tr><tr><td><span> </span></td></tr></table>",
    "s\n\n| h |\n| --- |\n| |\n"],
]) {
  test(`pasted HTML: ${what}`, async ({ page }) => {
    await open(page, "s\n");
    await paragraph(page).click();
    await page.keyboard.press(LINE_END);
    await page.evaluate((html) => modelPasteInto(html, "PLAIN"), html);
    expect(await markdown(page)).toBe(want);
  });
}
