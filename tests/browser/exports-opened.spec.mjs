// The exports as files, made from tests/fixtures/torture.md with the real
// libraries, downloaded, and opened from disk — the machine's part of the hand
// check's section 11. exports.spec.mjs checks what each export is handed;
// word-export.spec.mjs reads the Word file. How the Word file looks in Word
// is a person's.

import { test, expect } from "@playwright/test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { cancelledFont, open, LINE_END } from "./model-page.mjs";

const TORTURE = readFileSync(resolve("../fixtures/torture.md"), "utf8");

test.use({ serviceWorkers: "block" });
test.setTimeout(120_000);

let scratch;
test.beforeAll(() => { scratch = mkdtempSync(join(tmpdir(), "mandy-exports-")); });
test.afterAll(() => { rmSync(scratch, { recursive: true, force: true }); });

// The lines a run prints with nothing wrong: the fixture's pictures, which are
// at made-up addresses, and a copy on disk having no favicon beside it.
const expected = (msg) => cancelledFont(msg.text())
  || /example\.org|favicon\.svg/.test(msg.text() + " " + msg.location().url);

test.beforeEach(async ({ page, context, browserName }, info) => {
  // Every page of the test: the app, and each export opened from disk.
  info.problems = [];
  context.on("console", (msg) => {
    if (msg.type() === "error" && !expected(msg)) info.problems.push(msg.text());
  });
  context.on("weberror", (error) => info.problems.push(`pageerror: ${error.error().message}`));
  if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  // The fixture's pictures are at made-up addresses.
  await context.route(/example\.org/, (route) => route.abort());
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() => editor.children.length > 0);
  await open(page, TORTURE);
  await page.waitForFunction(() => document.querySelectorAll("#editor mjx-container").length > 0);
});

test.afterEach(async ({}, info) => {
  expect(info.problems, "console errors").toEqual([]);
});

// The headings and the equations, as a page draws them.
const drawn = (page) => page.evaluate(() => {
  const root = document.getElementById("editor") || document.body;
  const body = parseFloat(getComputedStyle(root.querySelector("p")).fontSize);
  return {
    headings: [...root.querySelectorAll("h1, h2, h3, h4, h5, h6")].map((h) => `${h.tagName} ${h.textContent.trim()}`),
    big: ["h1", "h2", "h3"].every((tag) => [...root.querySelectorAll(tag)]
      .every((h) => parseFloat(getComputedStyle(h).fontSize) > body)),
    display: root.querySelectorAll('mjx-container[display="true"]').length,
    inline: root.querySelectorAll('mjx-container:not([display="true"])').length,
    // An equation with no drawing in it is still its TeX.
    undrawn: [...root.querySelectorAll("[data-math]")].filter((el) => !el.querySelector("mjx-container")).length,
  };
});

async function choose(page, action) {
  await page.locator('[data-menu="exportMenu"]').click();
  await page.locator(`[data-action="${action}"]`).click();
}

async function exported(page, action, name) {
  const [file] = await Promise.all([page.waitForEvent("download", { timeout: 90_000 }), choose(page, action)]);
  const path = join(scratch, name);
  await file.saveAs(path);
  return path;
}

test("Copy markdown puts the file's bytes on the clipboard", async ({ page, context }) => {
  await choose(page, "copy-md");
  const other = await context.newPage();
  await other.setContent("<textarea></textarea>");
  await other.locator("textarea").click();
  await other.keyboard.press("ControlOrMeta+v");
  await expect(other.locator("textarea")).not.toHaveValue("");
  expect(await other.locator("textarea").inputValue() === TORTURE, "the fixture, byte for byte").toBe(true);
});

test("the HTML page opens from disk as a document", async ({ page, context }, info) => {
  const app = await drawn(page);
  expect(app.inline, "the fixture holds inline equations").toBeGreaterThan(0);
  expect(app.display).toBeGreaterThan(0);
  const path = await exported(page, "export-html", `${info.project.name}.html`);
  const other = await context.newPage();
  await other.goto(pathToFileURL(path).href);
  await other.waitForLoadState("networkidle");
  await expect.poll(() => drawn(other), "headings and equations as in the app").toEqual({ ...app, big: true, undrawn: 0 });
  const look = await other.evaluate(() => {
    const visible = (el) => !!el && el.getClientRects().length > 0;
    const display = document.querySelector('mjx-container[display="true"]');
    const box = display.querySelector("svg, mjx-math").getBoundingClientRect();
    const line = display.parentElement.getBoundingClientRect();
    const sites = [...document.querySelectorAll("table")].map((t) =>
      [...t.querySelectorAll("tr:last-child td")].map((td) => getComputedStyle(td).textAlign));
    return {
      toolbar: visible(document.querySelector(".toolbar")),
      editable: document.querySelectorAll('[contenteditable="true"]').length,
      off: Math.abs((box.left + box.right) / 2 - (line.left + line.right) / 2),
      deepest: Math.max(...[...document.querySelectorAll("blockquote")].map((q) => {
        let n = 0;
        for (let el = q; el; el = el.parentElement) if (el.tagName === "BLOCKQUOTE") n++;
        return n;
      })),
      code: getComputedStyle(document.querySelector("pre code, pre")).fontFamily,
      struck: getComputedStyle(document.querySelector("s, del")).textDecorationLine,
      sites,
      text: document.body.innerText,
    };
  });
  expect(look.toolbar).toBe(false);
  expect(look.editable).toBe(0);
  expect(look.off, "the display equation is centred").toBeLessThan(2);
  expect(look.deepest).toBe(3);
  expect(look.code).toMatch(/mono/i);
  expect(look.struck).toBe("line-through");
  expect(look.sites.map((row) => row.map((a) => (a === "start" ? "left" : a)).join()))
    .toContain("left,left,right,center");
  for (const plain of ["$HOME", "$40", "$5"]) expect(look.text).toContain(plain);
});

// How many pages a PDF has, and how much is drawn on each.
async function inkOf(page, path) {
  const pdf = readFileSync(path);
  expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
  // Each page is one JPEG, stored whole: from its first marker to its last.
  const pictures = [];
  for (let at = pdf.indexOf("/DCTDecode"); at >= 0; at = pdf.indexOf("/DCTDecode", at + 1)) {
    const start = pdf.indexOf(Buffer.from([0xff, 0xd8, 0xff]), at);
    const end = pdf.indexOf("endstream", start);
    pictures.push(pdf.subarray(start, end).toString("base64"));
  }
  const pages = pdf.toString("latin1").match(/\/Type\s*\/Page\b/g).length;
  expect(pictures.length).toBe(pages);
  const ink = [];
  for (const picture of pictures) {
    ink.push(await page.evaluate(async (data) => {
      const img = new Image();
      img.src = `data:image/jpeg;base64,${data}`;
      await img.decode();
      const canvas = Object.assign(document.createElement("canvas"), { width: 200, height: 280 });
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, 200, 280);
      const { data: px } = ctx.getImageData(0, 0, 200, 280);
      let dark = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i] + px[i + 1] + px[i + 2] < 600) dark++;
      return dark;
    }, picture));
  }
  return ink;
}

// The page as it was before the export: nothing left in it, and a click lands.
async function usable(page) {
  await expect(page.locator(".html2pdf__overlay, .html2canvas-container")).toHaveCount(0);
  await page.locator("#editor p").first().click();
  await page.keyboard.press("Home");
  await page.keyboard.type("ZZ");
  await expect(page.locator("#editor p").first()).toContainText("ZZ");
  await page.locator('[data-menu="exportMenu"]').click();
  await expect(page.locator('[data-action="export-pdf"]')).toBeVisible();
  await page.keyboard.press("Escape");
}

test("the PDF is several pages, each with something drawn", async ({ page }, info) => {
  const ink = await inkOf(page, await exported(page, "export-pdf", `${info.project.name}.pdf`));
  await usable(page);
  expect(ink.length).toBeGreaterThan(1);
  for (const [i, dark] of ink.entries()) expect(dark, `page ${i + 1} is not blank`).toBeGreaterThan(20);
});

// Taller than the 65,535 pixels Chromium and Firefox draw on a canvas, some 31
// pages, so on one it is white or fails (tasks/export-long-documents.md). Every page but the last is as full as the
// first, so no piece is short, repeated in white or left out.
test("a long document's PDF has every page drawn", async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.evaluate(() => {
    loadDocumentMarkdown(Array.from({ length: 900 }, (_, i) => `Line ${i + 1} of a long document.`).join("\n\n") + "\n");
  });
  const ink = await inkOf(page, await exported(page, "export-pdf", `${info.project.name}-long.pdf`));
  await usable(page);
  expect(ink.length).toBeGreaterThan(33);
  expect(ink[0]).toBeGreaterThan(20);
  for (const [i, dark] of ink.slice(0, -1).entries()) {
    expect(dark, `page ${i + 1} is as full as the first`).toBeGreaterThan(ink[0] * 0.7);
  }
});

test("a PDF of a blank document, and one after it, leave the page as it was", async ({ page }, info) => {
  await page.evaluate(() => loadBlankDocument());
  await exported(page, "export-pdf", `${info.project.name}-blank.pdf`);
  await exported(page, "export-pdf", `${info.project.name}-again.pdf`);
  await usable(page);
});

test("the editable copy opens from disk, takes an edit and downloads it", async ({ page, context }, info) => {
  const path = await exported(page, "export-editable", `${info.project.name}-editable.html`);
  const other = await context.newPage();
  await other.goto(pathToFileURL(path).href);
  await other.waitForFunction(() => typeof modelCurrentDocument === "function" && modelCurrentDocument() !== null);
  await other.waitForLoadState("networkidle");
  expect(await other.evaluate(() => currentModelMarkdown()) === TORTURE, "the same document").toBe(true);

  await other.locator('[data-menu="fileMenu"]').click();
  await expect(other.locator('[data-action="download-md"]')).toBeVisible();
  await expect(other.locator("[data-action]", { hasText: "Open…" })).toBeVisible();
  await expect(other.locator('[data-action="save-file"]')).toHaveCount(0);
  await other.keyboard.press("Escape");

  const p = other.locator("#editor > p", { hasText: "A deliberately messy document" });
  await p.click();
  await other.keyboard.press(LINE_END);
  await other.keyboard.type("Q");
  await other.locator('[data-menu="fileMenu"]').click();
  const [file] = await Promise.all([other.waitForEvent("download"), other.locator('[data-action="download-md"]').click()]);
  const after = readFileSync(await file.path(), "utf8");
  // Only that paragraph differs: its blocks either side are the file's bytes.
  const from = TORTURE.indexOf("A deliberately messy document");
  const to = TORTURE.indexOf("\n\n", from);
  expect(after.slice(0, from)).toBe(TORTURE.slice(0, from));
  expect(after.endsWith(TORTURE.slice(to))).toBe(true);
  const edited = after.slice(from, after.length - (TORTURE.length - to));
  expect(edited.replace("Q", "").split(/\s+/)).toEqual(TORTURE.slice(from, to).split(/\s+/));
});
