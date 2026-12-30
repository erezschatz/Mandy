// An entity in an image's alt text and an escaped bracket in a reference
// label, opened, pasted as markdown and saved as spelled — the hand half of
// tasks/raw-spelling-alt-and-label.md.

import { test, expect } from "@playwright/test";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { useModelPage, LINE_END } from "./model-page.mjs";

// The page below is served by a route, which a service worker would answer first.
test.use({ serviceWorkers: "block" });
useModelPage(test);

let scratch;
test.beforeAll(() => { scratch = mkdtempSync(join(tmpdir(), "mandy-raw-")); });
test.afterAll(() => { rmSync(scratch, { recursive: true, force: true }); });

test.beforeEach(async ({ context, browserName }) => {
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  // Safari asks the person before a page may read the clipboard; this answers.
  // Playwright's WebKit knows no "clipboard-write", and throws at it.
  if (browserName === "webkit") await context.grantPermissions(["clipboard-read"]);
});

// A picture the app's server has, so nothing is reported missing.
const PIECE = "An alt with an entity: ![a &amp; b](favicon.svg), and a label with an escaped\nbracket: [z][a\\]b] x.\n\n[a\\]b]: /u\n";

test("opened from disk, pasted as markdown and saved, both keep their spelling", async ({ page, context }, info) => {
  const path = join(scratch, `${info.project.name}.md`);
  const file = `First.\n\n${PIECE}\nPaste after this.\n`;
  writeFileSync(path, file);
  await page.evaluate((path) => { modelVerifySetEnabled(true); return openFile(path); }, path);
  await expect(page.locator("#editor")).toContainText("Paste after this.");
  await expect(page.locator("#editor img")).toHaveAttribute("alt", "a & b");
  await expect(page.locator("#editor a", { hasText: "z" })).toHaveAttribute("href", "/u");

  // Copied out of a text editor, which a textarea stands in for. It sits on the
  // app's origin: Firefox asks a person to confirm a menu's paste of anything
  // copied elsewhere, in browser chrome no page reaches.
  await context.route("**/a-text-editor.html", (route) =>
    route.fulfill({ body: "<textarea></textarea>", contentType: "text/html" }));
  const other = await context.newPage();
  await other.goto("/a-text-editor.html");
  await other.locator("textarea").fill(PIECE);
  await other.locator("textarea").focus();
  await other.keyboard.press("ControlOrMeta+a");
  await other.keyboard.press("ControlOrMeta+c");
  await other.close();

  await page.locator("#editor > p", { hasText: "Paste after this." }).click();
  await page.keyboard.press(LINE_END);
  await page.keyboard.press("Enter");
  await page.locator('[data-menu="insertMenu"]').click();
  await page.locator('[data-action="paste-md"]').click();
  await expect(page.locator("#editor img")).toHaveCount(2);
  await expect(page.locator("#editor a", { hasText: "z" })).toHaveCount(2);

  expect(await page.evaluate((path) => saveFile(path), path)).toBe(true);
  const saved = readFileSync(path, "utf8");
  expect(saved.startsWith(file), "nothing before the paste changed").toBe(true);
  expect(saved.slice(file.length).trim()).toBe(PIECE.trim());
});
