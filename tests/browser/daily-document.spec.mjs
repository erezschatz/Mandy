// A document in daily use, opened, edited and saved — the hand check's section
// 6. The document is the developer's to name:
//
//   cd tests/browser
//   MANDY_DAILY_DOCS=/path/one.md:/path/two.md npx playwright test daily-document
//
// Each is copied to a scratch directory first and only the copy is opened. With
// none named the steps run on tests/fixtures/torture.md, which shows that they
// work and says nothing about a real document (tasks/6.10-hand-checks-under-machine.md).

import { test, expect } from "@playwright/test";
import { copyFileSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, delimiter, join, resolve } from "node:path";
import { cancelledFont, paragraph } from "./model-page.mjs";

// The verifies stay off: the render one misreads a fence in a list item
// (docs/older-faults.md), which a real document may hold. The files say
// whether the edit was right, and the app's own save warning whether it reads
// back: it must stay quiet. A picture that does not load is the document's.
test.beforeEach(async ({ page }, info) => {
  info.problems = [];
  page.on("pageerror", (err) => info.problems.push(`pageerror: ${err.message}`));
  page.on("console", (msg) => {
    if (msg.type() !== "error" || cancelledFont(msg.text()) || /Failed to load resource/.test(msg.text())) return;
    info.problems.push(msg.text());
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() => typeof openFile === "function" && editor.children.length > 0);
});

const warnings = (page) => page.locator(".notify-toast").filter({ hasText: "will not reopen" });

test.afterEach(async ({ page }, info) => {
  // The warning comes at the autosave's pause, a second after the last edit.
  await page.waitForTimeout(1600);
  await expect(warnings(page)).toHaveCount(info.knownWarning ? 1 : 0);
  expect(info.problems, "console errors").toEqual([]);
});

const NAMED = [...new Set((process.env.MANDY_DAILY_DOCS || "").split(delimiter).filter(Boolean).map((path) => resolve(path)))];
const DOCUMENTS = NAMED.length ? NAMED : [resolve("../fixtures/torture.md")];

// A document by its file name, or by its path where two share one.
const label = (source) =>
  (DOCUMENTS.filter((other) => basename(other) === basename(source)).length > 1 ? source : basename(source));

// Skipped, saying why: the list a run prints shows a skip and not its reason.
function skipIf(source, when, why) {
  if (when) console.log(`${label(source)}: skipped, ${why}`);
  test.skip(when, why);
}

let scratch;
test.beforeAll(() => { scratch = mkdtempSync(join(tmpdir(), "mandy-daily-")); });
test.afterAll(() => { rmSync(scratch, { recursive: true, force: true }); });

async function openCopy(page, source, info) {
  const path = join(scratch, `${info.project.name}-${info.testId}-${basename(source)}`);
  copyFileSync(source, path);
  await page.evaluate((path) => openFile(path), path);
  await expect.poll(() => page.evaluate(() => currentFilePath)).toBe(path);
  return path;
}

async function save(page, path) {
  expect(await page.evaluate((path) => saveFile(path), path)).toBe(true);
  return readFileSync(path, "utf8");
}

// What is left of two texts once the lines they share at each end are gone.
function changed(before, after) {
  const a = before.split("\n"), b = after.split("\n");
  let head = 0;
  while (head < Math.min(a.length, b.length) && a[head] === b[head]) head++;
  let tail = 0;
  while (tail < Math.min(a.length, b.length) - head && a.at(-1 - tail) === b.at(-1 - tail)) tail++;
  return { was: a.slice(head, a.length - tail).join("\n"), is: b.slice(head, b.length - tail).join("\n") };
}
const words = (text) => text.split(/\s+/).filter(Boolean).join(" ");

// The top-level paragraph to edit: one holding bold text and a reference link,
// or bold text alone, or the first long one, or the first with any text. `fit`
// narrows it to the paragraphs a test's keys mean the same in: "after", not
// ending in an autolink, whose address would take what is typed at its end;
// "end", ending in plain text, since what is typed after a bold word is bold
// too; or "words", with two plain words side by side. -1 when the document has
// none.
const choose = (page, fit) => page.evaluate((fit) => {
  const plain = (node, pattern) => !!node && node.nodeType === 3 && pattern.test(node.data);
  const endsInAutolink = (p) => {
    let node = modelBlockById(modelCurrentDocument(), Number(p.dataset.block))?.inlines?.at(-1);
    while (node && node.markup !== "autolink") node = node.children?.at(-1);
    return !!node;
  };
  const fits = {
    after: (p) => !endsInAutolink(p),
    end: (p) => plain(p.lastChild, /\S\s*$/),
    words: (p) => [...p.childNodes].some((node) => plain(node, /\p{L} \p{L}/u)),
  }[fit];
  const all = [...editor.querySelectorAll(":scope > p")];
  const at = (test) => all.findIndex((p) => fits(p) && test(p));
  const both = at((p) => p.querySelector("strong") && p.querySelector("a[data-ref-label]"));
  if (both >= 0) return { at: both, holds: "bold text and a reference link" };
  const bold = at((p) => p.querySelector("strong"));
  if (bold >= 0) return { at: bold, holds: "bold text only" };
  const long = at((p) => p.textContent.length > 40);
  const found = long >= 0 ? long : at((p) => p.textContent.trim() !== "");
  const reference = !!all[found]?.querySelector("a[data-ref-label]");
  return { at: found, holds: reference ? "a reference link and no bold text" : "neither bold text nor a reference link" };
}, fit);

for (const source of DOCUMENTS) {
  test.describe(label(source), () => {
    test("opened and saved untouched, it is the same bytes", async ({ page }, info) => {
      const path = await openCopy(page, source, info);
      expect(await save(page, path) === readFileSync(source, "utf8"), "byte for byte").toBe(true);
    });

    test("a sentence added to a paragraph changes that paragraph alone", async ({ page }, info) => {
      const path = await openCopy(page, source, info);
      const { at, holds } = await choose(page, "after");
      skipIf(source, at < 0, "outside its lists, quotes and tables, no paragraph has text, or all that do end in an autolink");
      // Said in the run's output: a box that asks for both is not answered by a
      // document that holds neither.
      console.log(`${label(source)}: the paragraph edited holds ${holds}`);
      await paragraph(page, at).evaluate((p) => {
        p.scrollIntoView({ block: "center" });
        editor.focus();
        const range = document.createRange();
        range.selectNodeContents(p);
        range.collapse(false);
        getSelection().removeAllRanges();
        getSelection().addRange(range);
      });
      await page.keyboard.type(" One sentence more.");
      const { was, is } = changed(readFileSync(source, "utf8"), await save(page, path));
      expect(words(is).replace(" One sentence more.", "")).toBe(words(was));
      expect(is).not.toContain("\n\n");
    });

    test("prices, a backtick, a star and brackets typed in prose stay what was typed", async ({ page }, info) => {
      const path = await openCopy(page, source, info);
      const { at } = await choose(page, "words");
      skipIf(source, at < 0, "outside its lists, quotes and tables, no paragraph has two plain words side by side");
      const p = paragraph(page, at);
      const before = await p.evaluate((p) => {
        p.scrollIntoView({ block: "center" });
        editor.focus();
        // A space between two words, outside any mark.
        for (const node of p.childNodes) {
          const m = node.nodeType === 3 && /\p{L} \p{L}/u.exec(node.data);
          if (!m) continue;
          getSelection().collapse(node, node.data.indexOf(" ", m.index) + 1);
          return { all: p.textContent };
        }
        return null;
      });
      expect(before, "two plain words side by side").not.toBeNull();
      const typed = "costs $5 or a ` or a * or [x] ";
      await page.keyboard.type(typed);
      const screen = await p.evaluate((p) => p.textContent);
      expect(screen).toContain(typed);
      expect(screen.replace(typed, "")).toBe(before.all);
      const saved = await save(page, path);
      // What was typed, with a backslash allowed before each character that
      // could need one, and then each backslash shown to be needed: without it
      // the file says something else.
      const found = new RegExp(typed.trim().replace(/[$`*[\]]/g, "\\\\?\\$&").replace(/ /g, "\\s+")).exec(saved);
      expect(found, "what was typed is in the file").not.toBeNull();
      const needless = await page.evaluate(({ saved, from, to }) => {
        const said = md.render(saved);
        const out = [];
        for (let i = from; i < to; i++) {
          if (saved[i] === "\\" && md.render(saved.slice(0, i) + saved.slice(i + 1)) === said) out.push(saved.slice(i, i + 2));
        }
        return out;
      }, { saved, from: found.index, to: found.index + found[0].length });
      expect(needless, "backslashes the file does not need").toEqual([]);
      // And it reopens as it was on screen.
      await page.evaluate(() => { loadBlankDocument(); undoReset(); });
      await page.evaluate((path) => openFile(path), path);
      await expect.poll(() => paragraph(page, at).evaluate((p) => p.textContent.replace(/\s+/g, " ")))
        .toBe(screen.replace(/\s+/g, " "));
    });

    // A sentence, a word taken out, a word made bold, a new paragraph, a line
    // pasted from another page and a new list item: afterEach is the check, that the app says nothing, and the
    // file reopens as it was on screen.
    test("ordinary edits raise no warning, and reopen as they looked", async ({ page, context, browserName }, info) => {
      if (browserName === "chromium") await context.grantPermissions(["clipboard-read", "clipboard-write"]);
      const other = await context.newPage();
      await other.setContent("<p>A line from <b>elsewhere</b>, pasted.</p>");
      await other.keyboard.press("ControlOrMeta+a");
      await other.keyboard.press("ControlOrMeta+c");
      await other.close();
      const path = await openCopy(page, source, info);
      const { at } = await choose(page, "end");
      skipIf(source, at < 0, "outside its lists, quotes and tables, no paragraph ends in plain text");
      const caretAtEnd = (locator) => locator.evaluate((el) => {
        el.scrollIntoView({ block: "center" });
        editor.focus();
        const range = document.createRange();
        range.selectNodeContents(el);
        range.collapse(false);
        getSelection().removeAllRanges();
        getSelection().addRange(range);
      });
      await caretAtEnd(paragraph(page, at));
      await page.keyboard.type(" A sentence with a surplus word");
      for (let i = 0; i < " word".length; i++) await page.keyboard.press("Backspace");
      for (let i = 0; i < "surplus".length; i++) await page.keyboard.press("Shift+ArrowLeft");
      await page.keyboard.press("ControlOrMeta+b");
      await page.keyboard.press("ArrowRight");
      await page.keyboard.press("Enter");
      await page.keyboard.type("A paragraph of its own.");
      await page.keyboard.press("Enter");
      await page.keyboard.press("ControlOrMeta+v");
      await expect(page.locator("#editor")).toContainText("A line from elsewhere, pasted.");
      const item = page.locator("#editor > ul > li > p, #editor > ul > li").last();
      if (await item.count()) {
        await caretAtEnd(item);
        await page.keyboard.press("Enter");
        await page.keyboard.type("one more item");
      }
      const text = () => page.evaluate(() => editor.innerText.replace(/\s+/g, " ").trim());
      const screen = await text();
      expect(screen).toContain("A sentence with a surplus A paragraph of its own.");
      // Bold in whichever delimiter the document uses.
      expect(await save(page, path)).toMatch(/(\*\*|__)surplus\1/);
      await page.evaluate(() => { loadBlankDocument(); undoReset(); });
      await page.evaluate((path) => openFile(path), path);
      await expect.poll(text).toBe(screen);
    });

    test("a character typed into an autolink is written as typed", async ({ page }, info) => {
      const before = readFileSync(source, "utf8");
      const path = await openCopy(page, source, info);
      // The model says which link on screen is an autolink: `[https://x](https://x)`
      // looks the same. The parser says whether there was one to find: not one
      // in code, and not a link's or a definition's destination. The letter goes
      // in after the host's first, which no escape reaches.
      const address = await page.evaluate((before) => {
        const web = /^https?:/i;
        for (const a of editor.querySelectorAll("a")) {
          const text = a.firstChild;
          if (!text || text.nodeType !== 3 || !web.test(text.data)) continue;
          const at = modelDomBlockAt(editor, modelCurrentDocument(), text, 1);
          const link = at && modelLinkAt(at.block, at.offset - 1, at.offset);
          if (link?.node.markup !== "autolink") continue;
          a.scrollIntoView({ block: "center" });
          editor.focus();
          getSelection().collapse(text, text.data.indexOf("//") + 3);
          return link.node.children[0].raw;
        }
        const lost = md.parse(before, {}).flatMap((block) => block.children || [])
          .find((t) => t.type === "link_open" && t.markup === "autolink" && web.test(t.attrGet("href")));
        return lost ? { lost: lost.attrGet("href") } : null;
      }, before);
      skipIf(source, address === null, "the document holds no autolink to a web address");
      expect(typeof address, `the autolink is on screen: ${JSON.stringify(address)}`).toBe("string");
      // The file is right and the app warns all the same, since the link keeps
      // its old address: tasks/autolink-edited-keeps-address.md. Its fix takes
      // this line off.
      info.knownWarning = true;
      await page.keyboard.type("q");
      const at = address.indexOf("//") + 3;
      const edited = address.slice(0, at) + "q" + address.slice(at);
      const { was, is } = changed(before, await save(page, path));
      expect(is).toContain(`<${edited}>`);
      expect(words(is).replace(edited, address), "and nothing else").toBe(words(was));
    });
  });
}
