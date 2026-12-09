// What the write check costs — tasks/write-read-back-check.md, stage 1.
//
// `modelVerifyWrite` writes the document, parses what it wrote, and compares
// the two trees. Stage 4 decides whether the running app does that after an
// edit, and the cost in a real engine is the number that choice is made with,
// so it is measured here, in the app, under each engine Playwright drives.
//
// The document is the longest fixture, opened the way File → Open opens one,
// and the clock is `performance.now()` around the whole call: write, parse and
// compare together. Two states are timed. **One paragraph typed into** is what
// a keystroke would cost: everything else is written as its own bytes. **Every
// inline-bearing leaf touched** is the worst case, where the emitter composes
// every block. Each is run a few times untimed first, so the engine has
// compiled the code, and then timed; the median and the slowest are printed.
//
// **The warning's cost** (stage 4's third stage) is the second test: the app
// writes the document once, for the autosave, and the warning adds one parse
// and one walk of those bytes (`modelWriteFirstDifference`), so the write is
// made once, outside the clock, and only the parse and walk are timed.
//
// The figures go to the spec's output and into the task file's record, not
// into prose anywhere else. What is asserted is only that the check ran and,
// for the one edited paragraph, that it found nothing.

import { test, expect } from "@playwright/test";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { useModelPage, open } from "./model-page.mjs";

useModelPage(test);

const FIXTURES = new URL("../fixtures/", import.meta.url).pathname;

// The longest `.md` file anywhere under tests/fixtures/, found rather than
// named, so the measurement follows the fixtures if they change.
function longestFixture() {
  const all = [];
  (function walk(dir) {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (statSync(path).isDirectory()) walk(path);
      else if (name.endsWith(".md")) all.push({ path, size: statSync(path).size });
    }
  })(FIXTURES);
  return all.sort((a, b) => b.size - a.size)[0];
}

test("the write check's cost on the longest fixture", async ({ page }, testInfo) => {
  const fixture = longestFixture();
  await open(page, readFileSync(fixture.path, "utf8"));

  const result = await page.evaluate(() => {
    const WARM = 3;
    const RUNS = 15;
    const doc = modelCurrentDocument();
    const width = markdownStyle.wrapWidth;
    const time = () => {
      for (let i = 0; i < WARM; i++) modelVerifyWrite(doc, md, undefined, width);
      const times = [];
      let found = null;
      for (let i = 0; i < RUNS; i++) {
        const start = performance.now();
        found = modelVerifyWrite(doc, md, undefined, width);
        times.push(performance.now() - start);
      }
      times.sort((a, b) => a - b);
      return { median: times[Math.floor(times.length / 2)], slowest: times[times.length - 1], runs: RUNS, found };
    };

    // A letter typed into a paragraph near the middle, through the model's
    // own splice, as the input layer makes a keystroke.
    const paragraphs = modelFlatten(doc).filter((block) => block.kind === "paragraph" && modelInlineText(block.inlines).length > 20);
    const target = paragraphs[Math.floor(paragraphs.length / 2)];
    modelInlineSplice(target, 5, 5, "x");
    const one = time();

    let leaves = 0;
    for (const block of modelFlatten(doc)) {
      if (!block.inlines) continue;
      modelTouch(block);
      leaves += 1;
    }
    const all = time();
    return { width, leaves, one, all };
  });

  const ms = (n) => `${n.toFixed(1)} ms`;
  const line = `[write check] ${testInfo.project.name}: ${fixture.path.slice(FIXTURES.length)} ` +
    `(${fixture.size} bytes, wrap width ${result.width}) — one paragraph typed into: median ${ms(result.one.median)}, ` +
    `slowest ${ms(result.one.slowest)}; all ${result.leaves} inline-bearing leaves touched: median ${ms(result.all.median)}, ` +
    `slowest ${ms(result.all.slowest)} (${result.one.runs} timed runs each)` +
    (result.all.found ? `; with every leaf touched it diverged at ${JSON.stringify(result.all.found.want).slice(0, 120)}` : "");
  console.log(line);
  testInfo.annotations.push({ type: "write check cost", description: line });

  expect(result.one.found, "one typed paragraph reads back as the tree").toBeNull();
  expect(result.one.median).toBeGreaterThan(0);
});


test("the save warning's added cost — parse and walk alone — on the longest fixture", async ({ page }, testInfo) => {
  const fixture = longestFixture();
  await open(page, readFileSync(fixture.path, "utf8"));

  const result = await page.evaluate(() => {
    const WARM = 3;
    const RUNS = 15;
    const doc = modelCurrentDocument();
    const paragraphs = modelFlatten(doc).filter((block) => block.kind === "paragraph" && modelInlineText(block.inlines).length > 20);
    modelInlineSplice(paragraphs[Math.floor(paragraphs.length / 2)], 5, 5, "x");
    // The autosave's write, made once, as the pause makes it.
    const bytes = currentModelMarkdown();
    for (let i = 0; i < WARM; i++) modelWriteFirstDifference(doc, md, bytes);
    const times = [];
    let found = null;
    for (let i = 0; i < RUNS; i++) {
      const start = performance.now();
      found = modelWriteFirstDifference(doc, md, bytes);
      times.push(performance.now() - start);
    }
    times.sort((a, b) => a - b);
    return { width: markdownStyle.wrapWidth, median: times[Math.floor(times.length / 2)], slowest: times[times.length - 1], runs: RUNS, found };
  });

  const ms = (n) => `${n.toFixed(1)} ms`;
  const line = `[save warning] ${testInfo.project.name}: ${fixture.path.slice(FIXTURES.length)} ` +
    `(${fixture.size} bytes, wrap width ${result.width}) — one paragraph typed into, parse and walk of the ` +
    `autosave's bytes: median ${ms(result.median)}, slowest ${ms(result.slowest)} (${result.runs} timed runs)`;
  console.log(line);
  testInfo.annotations.push({ type: "save warning cost", description: line });

  expect(result.found, "one typed paragraph reads back as the tree").toBeNull();
  expect(result.median).toBeGreaterThan(0);
});
