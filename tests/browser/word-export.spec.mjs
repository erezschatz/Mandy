// The Word file itself, read back — tasks/word-export-structure.md.
//
// exports.spec.mjs checks what Word's converter is handed; this reads what it
// writes. The app opens tests/fixtures/word-export.md, makes the Word document
// through the Export menu's own action, and the file it downloads is unzipped
// here and its XML read: word/document.xml for the paragraphs, runs, links,
// tables and pictures, word/numbering.xml for how each list is numbered, and
// the relationships for where a link points and which picture a drawing shows.
//
// Each case is one shape the task names, written as what the file should
// hold. A case the converter does not yet meet is declared with `test.fail`,
// naming the stage of the task that fixes it, so the run passes while the
// shape is known and fails the moment a stage meets it without its
// declaration coming off, or a met shape breaks again.
//
// `node:zlib` inflates but does not read a zip, so the spec carries the little
// it needs of one — the central directory, the local headers, stored and
// deflated entries — rather than adding a dependency.

import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import { inflateRawSync } from "node:zlib";
import { modelProblem } from "./model-page.mjs";

const FIXTURE = readFileSync(new URL("../fixtures/word-export.md", import.meta.url), "utf8");


// ---- The zip -------------------------------------------------------------

function readZip(bytes) {
  const buf = Buffer.from(bytes);
  // The end-of-central-directory record: the last thing in the file, before a
  // comment of at most 64 KiB.
  let end = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 0xffff); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  }
  if (end < 0) throw new Error("not a zip: no end of central directory");
  const count = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  const entries = new Map();
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) throw new Error("bad central directory entry");
    const method = buf.readUInt16LE(at + 10);
    const size = buf.readUInt32LE(at + 20);
    const nameLength = buf.readUInt16LE(at + 28);
    const extraLength = buf.readUInt16LE(at + 30);
    const commentLength = buf.readUInt16LE(at + 32);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.toString("utf8", at + 46, at + 46 + nameLength);
    at += 46 + nameLength + extraLength + commentLength;

    // The local header repeats the name and may carry a different extra field,
    // so the data starts after its own lengths, not the central entry's.
    if (buf.readUInt32LE(local) !== 0x04034b50) throw new Error(`bad local header for ${name}`);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const raw = buf.subarray(start, start + size);
    if (method === 0) entries.set(name, raw);
    else if (method === 8) entries.set(name, inflateRawSync(raw));
    else throw new Error(`${name}: compression method ${method}`);
  }
  return entries;
}

// ---- The XML -------------------------------------------------------------

const unescape = (s) => s
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&amp;/g, "&");

// A toggle property such as <w:b/>, which is on unless its value says off.
const on = (props, name) =>
  new RegExp(`<w:${name}(?:\\s+w:val="(?:true|1|on)")?\\s*/>`).test(props);

const attr = (xml, re) => xml.match(re)?.[1];

// Relationship ids to their targets, for word/document.xml.
function relationships(xml) {
  const map = new Map();
  for (const [, tag] of xml.matchAll(/<Relationship\s([^>]*)\/>/g)) {
    map.set(attr(tag, /\bId="([^"]*)"/), unescape(attr(tag, /\bTarget="([^"]*)"/)));
  }
  return map;
}

// A paragraph's runs in order: each with its text, its toggles, whether it is
// in the code font, whether it breaks the line, the link it sits inside, and
// the picture it draws.
function runsOf(p, rels) {
  const runs = [];
  let link = null;
  for (const [token] of p.matchAll(/<w:hyperlink\b[^>]*>|<\/w:hyperlink>|<w:r(?:\s[^>]*)?>[\s\S]*?<\/w:r>/g)) {
    if (token.startsWith("<w:hyperlink")) {
      const anchor = attr(token, /w:anchor="([^"]*)"/);
      link = anchor ? `#${anchor}` : rels.get(attr(token, /r:id="([^"]*)"/)) ?? "(no target)";
      continue;
    }
    if (token === "</w:hyperlink>") { link = null; continue; }
    const props = attr(token, /<w:rPr>([\s\S]*?)<\/w:rPr>/) ?? "";
    const blip = attr(token, /<a:blip\b[^>]*r:embed="([^"]*)"/);
    // A drawing's size, from EMUs (9525 to the pixel) to pixels.
    const extent = token.match(/<wp:extent cx="(\d+)" cy="(\d+)"/);
    runs.push({
      text: unescape([...token.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((m) => m[1]).join("")),
      bold: on(props, "b"),
      italic: on(props, "i"),
      strike: on(props, "strike"),
      code: /w:ascii="Courier New"/.test(props),
      break: /<w:br\b/.test(token),
      link,
      picture: blip ? rels.get(blip) ?? "(no target)" : null,
      size: extent ? [Math.round(extent[1] / 9525), Math.round(extent[2] / 9525)] : null,
    });
  }
  return runs;
}

// Every paragraph of the body, tables' included, with what the cases ask of
// it. `table` says whether it sits in a table's cell, and `quoted` whether a
// quote's bar runs beside it.
function paragraphsOf(xml, rels) {
  const tables = [...xml.matchAll(/<w:tbl>[\s\S]*?<\/w:tbl>/g)].map((m) => {
    const props = attr(m[0], /<w:tblPr>([\s\S]*?)<\/w:tblPr>/) ?? "";
    return {
      from: m.index,
      to: m.index + m[0].length,
      indent: Number(attr(props, /<w:tblInd\b[^>]*w:w="(\d+)"/) ?? 0),
      bar: /<w:tblBorders>[\s\S]*<w:left\b[^>]*w:color="3498DB"/.test(props),
    };
  });
  return [...xml.matchAll(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g)].map((m) => {
    const p = m[0];
    const props = attr(p, /<w:pPr>([\s\S]*?)<\/w:pPr>/) ?? "";
    const runs = runsOf(p, rels);
    const table = tables.find(({ from, to }) => m.index > from && m.index < to) ?? null;
    return {
      text: runs.map((r) => r.text).join(""),
      runs,
      style: attr(props, /<w:pStyle w:val="([^"]*)"/) ?? null,
      align: attr(props, /<w:jc w:val="([^"]*)"/) ?? null,
      level: props.includes("<w:numPr>") ? Number(attr(props, /<w:ilvl w:val="(\d+)"/)) : null,
      numId: attr(props, /<w:numId w:val="(\d+)"/) ?? null,
      indent: Number(attr(props, /<w:ind\b[^>]*w:left="(\d+)"/) ?? 0),
      quoted: /<w:pBdr>[\s\S]*<w:left\b/.test(props),
      barSpace: Number(attr(props, /<w:pBdr>[\s\S]*<w:left\b[^>]*w:space="(\d+)"/) ?? 0),
      bookmarks: [...p.matchAll(/<w:bookmarkStart\b[^>]*w:name="([^"]*)"/g)].map((m) => m[1]),
      table: !!table,
      // The table it sits in, when it does: the table's indent and whether a
      // quote's bar runs down its left edge.
      tableIndent: table ? table.indent : null,
      tableBar: table ? table.bar : null,
    };
  });
}

// How a numbering instance numbers a level: its start, its format, the text
// around the number, and the indent of the level's text.
function numberingLevel(xml, numId, level) {
  const num = attr(xml, new RegExp(`(<w:num w:numId="${numId}"[\\s\\S]*?</w:num>)`));
  if (!num) throw new Error(`no numbering instance ${numId}`);
  const abstractId = attr(num, /<w:abstractNumId w:val="(\d+)"/);
  const abstract = attr(xml, new RegExp(`(<w:abstractNum w:abstractNumId="${abstractId}"[\\s\\S]*?</w:abstractNum>)`));
  const lvl = attr(abstract, new RegExp(`(<w:lvl w:ilvl="${level}"[\\s\\S]*?</w:lvl>)`));
  const override = attr(num, new RegExp(`<w:lvlOverride w:ilvl="${level}">[\\s\\S]*?<w:startOverride w:val="(\\d+)"`));
  return {
    start: Number(override ?? attr(lvl, /<w:start w:val="(\d+)"/)),
    format: attr(lvl, /<w:numFmt w:val="([^"]*)"/),
    text: attr(lvl, /<w:lvlText w:val="([^"]*)"/),
    indent: Number(attr(lvl, /<w:ind\b[^>]*w:left="(\d+)"/) ?? 0),
  };
}

// ---- The file, made once per engine --------------------------------------

let word = null;
let problems = [];

test.use({ serviceWorkers: "block" });

test.beforeAll(async ({ browser }, testInfo) => {
  // The app's own startup, the CDN's markdown-it and MathJax, and the
  // equation pictures the export draws.
  testInfo.setTimeout(120_000);
  const page = await browser.newPage();
  page.on("console", (msg) => {
    if (modelProblem(msg.type(), msg.text())) problems.push(`${msg.type()}: ${msg.text()}`);
  });
  page.on("pageerror", (err) => problems.push(`pageerror: ${err.message}`));
  // The fixture's SVG, an address on the app's own origin that the server
  // does not have, answered from tests/fixtures/: markdown-it takes no
  // `data:` address for an SVG.
  await page.route("**/word-export-drawing.svg", (route) => route.fulfill({
    contentType: "image/svg+xml",
    body: readFileSync(new URL("../fixtures/word-export-drawing.svg", import.meta.url)),
  }));
  await page.goto("/");
  await page.waitForFunction(() =>
    typeof loadDocumentMarkdown === "function" && typeof modelCurrentDocument === "function");
  await page.waitForLoadState("networkidle");
  await page.waitForFunction(() => editor.children.length > 0);

  // The render verify is off: it reads a list item holding a fence as
  // diverged on opening (docs/older-faults.md), and the fixture holds one.
  // What is checked here is the file, not the screen.
  await page.evaluate((src) => {
    modelVerifySetEnabled(false);
    loadDocumentMarkdown(src);
  }, FIXTURE);

  const [file] = await Promise.all([
    page.waitForEvent("download"),
    page.evaluate(() => { runToolbarAction("export-docx"); }),
  ]);
  const zip = readZip(readFileSync(await file.path()));
  await page.close();

  const rels = relationships(zip.get("word/_rels/document.xml.rels").toString("utf8"));
  const xml = zip.get("word/document.xml").toString("utf8");
  word = {
    zip,
    xml,
    numbering: zip.get("word/numbering.xml").toString("utf8"),
    paragraphs: paragraphsOf(xml, rels),
  };
});

// The paragraph holding `text`, and only one: a shape that ran into its
// neighbour is not found under its own words.
function paragraph(text) {
  const found = word.paragraphs.filter((p) => p.text.includes(text));
  expect(found.map((p) => p.text), `one paragraph holds "${text}"`).toHaveLength(1);
  return found[0];
}

// The run whose text is `text`, exactly, in the paragraph that holds it.
function run(text) {
  const found = word.paragraphs.flatMap((p) => p.runs).filter((r) => r.text === text);
  expect(found.length, `a run reads "${text}"`).toBeGreaterThan(0);
  return found[0];
}

test("the Word file is made with nothing on the console", () => {
  expect(word.zip.has("word/document.xml")).toBe(true);
  expect(problems, "console errors").toEqual([]);
});

// The control: what the converter already writes, read by the same reader.
// Every case below is declared failing, and a reader that found nothing would
// fail them all just the same; this is what says it finds each thing a case
// asks of it — a format, the code font, a link's target, an indent, a
// numbering level, a table, a picture's part. Strike is shown found by stage
// 2's own case, since the converter wrote none before it. Each holds after every
// stage too: what a stage changes around these runs leaves them as they are.
test("the reader finds what the converter already writes", () => {
  expect(paragraph("The Word export's shapes").style).toBe("Heading1");
  expect(run("Stars ")).toMatchObject({ bold: false, italic: false, strike: false, code: false, link: null });
  expect(run("bold outside").bold, "bold").toBe(true);
  expect(run("both ways").italic, "italic").toBe(true);
  expect(paragraph("quoted fence one").runs.every((r) => r.code), "the code font").toBe(true);
  expect(word.paragraphs.flatMap((p) => p.runs).some((r) => r.link === "https://example.org/a"),
    "a link's target").toBe(true);
  expect(paragraph("Quoted heading")).toMatchObject({ quoted: true, indent: 720 });
  const numbered = paragraph("first list one");
  expect(numbered.level).toBe(0);
  expect(numberingLevel(word.numbering, numbered.numId, 0))
    .toMatchObject({ format: "decimal", text: "%1.", indent: 720 });
  expect(paragraph("top cell")).toMatchObject({ text: "top cell", table: true });
  // The display equation: a paragraph of one run, a picture.
  const equation = word.paragraphs
    .find((p) => p.runs.length === 1 && p.runs[0].picture)?.runs[0].picture;
  expect(equation, "the display equation's picture").toBeTruthy();
  expect(word.zip.get(`word/${equation}`)?.subarray(1, 4).toString("latin1"), "a PNG part").toBe("PNG");
});

// ---- Inline formats: stage 2, met ----------------------------------------

test.describe("inline formats", () => {
  test("***x*** is bold and italic", () => {
    expect(run("both ways")).toMatchObject({ bold: true, italic: true });
  });

  test("**_x_** is bold and italic", () => {
    expect(run("bold outside")).toMatchObject({ bold: true, italic: true });
  });

  test("a link holding bold keeps both", () => {
    expect(run("bold inside")).toMatchObject({ bold: true, link: "https://example.org/a" });
  });

  test("a link holding code keeps both", () => {
    expect(run("code inside")).toMatchObject({ code: true, link: "https://example.org/b" });
  });

  test("bold holding a link keeps both", () => {
    expect(run("an inner link")).toMatchObject({ bold: true, link: "https://example.org/c" });
  });

  test("an equation inside bold is drawn", () => {
    expect(paragraph("Bold with").runs.some((r) => r.picture)).toBe(true);
  });

  test("an equation inside a link is drawn, inside the link", () => {
    expect(paragraph("link around").runs.some((r) => r.picture && r.link === "https://example.org/d"))
      .toBe(true);
  });

  test("struck text is struck", () => {
    expect(run("struck words")).toMatchObject({ strike: true });
  });

  test("a line break inside bold breaks the line", () => {
    const p = paragraph("Bold across");
    expect(p.runs.some((r) => r.break)).toBe(true);
    // The text after the break starts with the source's newline, which the
    // export writes into every wrapped line (the task's "to check").
    expect(p.runs.find((r) => r.text.includes("the break"))?.bold).toBe(true);
  });
});

// ---- Lists: stage 3, met -------------------------------------------------

test.describe("lists", () => {
  test("a nested item is its own paragraph, one level in", () => {
    expect(paragraph("outer item")).toMatchObject({ text: "outer item", level: 0 });
    expect(paragraph("nested child")).toMatchObject({ text: "nested child", level: 1 });
  });

  test("an item's second paragraph is its own, indented to the item", () => {
    const item = paragraph("item with more");
    const second = paragraph("second paragraph of the item");
    expect(item.text).toBe("item with more");
    expect(second).toMatchObject({ text: "second paragraph of the item", level: null });
    expect(second.indent).toBe(numberingLevel(word.numbering, item.numId, 0).indent);
  });

  test("a fence in an item is its own code paragraph, indented to the item", () => {
    const item = paragraph("item with a fence");
    const fence = paragraph("fenced in an item");
    expect(item.text).toBe("item with a fence");
    expect(fence).toMatchObject({ text: "fenced in an item", level: null });
    expect(fence.runs.every((r) => r.code)).toBe(true);
    expect(fence.indent).toBe(numberingLevel(word.numbering, item.numId, 0).indent);
  });

  for (const [item, inner, shape] of [
    ["item with a quote", "quoted in an item", { quoted: true }],
    ["item with a table", "item cell", { table: true }],
    ["item with a heading", "Heading in an item", { style: "Heading4" }],
  ]) {
    test(`"${item}": the block is its own, not run into the item`, () => {
      expect(paragraph(item).text).toBe(item);
      expect(paragraph(inner)).toMatchObject({ text: inner, ...shape });
    });
  }

  test("a list nested past Word's nine levels stays at the ninth", () => {
    expect(paragraph("depth nine").level).toBe(8);
    expect(paragraph("depth ten")).toMatchObject({ text: "depth ten", level: 8 });
  });

  test("each numbered list is numbered from its own start, with its own delimiter", () => {
    const firsts = ["first list one", "second list three", "third list one"].map(paragraph);
    expect(new Set(firsts.map((p) => p.numId)).size, "three numbering instances").toBe(3);
    expect(firsts.map((p) => numberingLevel(word.numbering, p.numId, 0)))
      .toMatchObject([
        { start: 1, format: "decimal", text: "%1." },
        { start: 3, format: "decimal", text: "%1." },
        { start: 1, format: "decimal", text: "%1)" },
      ]);
    // And a list written from 0 starts at 0.
    expect(numberingLevel(word.numbering, paragraph("zero list nought").numId, 0).start).toBe(0);
    // And each list's later items continue that instance.
    expect(paragraph("first list two").numId).toBe(firsts[0].numId);
    expect(paragraph("second list four").numId).toBe(firsts[1].numId);
    expect(paragraph("third list two").numId).toBe(firsts[2].numId);
  });
});

// ---- Quotes: stage 4, met ------------------------------------------------

test.describe("quotes", () => {
  test("a heading in a quote is a heading", () => {
    expect(paragraph("Quoted heading")).toMatchObject({ style: "Heading2", quoted: true });
  });

  test("a list in a quote is one paragraph per item", () => {
    // At the quote's indent plus the list's: 720 and 720.
    expect(paragraph("quoted item one")).toMatchObject({ text: "quoted item one", level: 0, quoted: true, indent: 1440 });
    expect(paragraph("quoted item two")).toMatchObject({ text: "quoted item two", level: 0, quoted: true, indent: 1440 });
  });

  test("a table in a quote is a table", () => {
    expect(paragraph("quoted cell")).toMatchObject({ text: "quoted cell", table: true, tableBar: true });
    // Its edge is where the paragraphs' bar is: 9 points off the indent, and
    // half the bar's 3.
    expect(paragraph("quoted cell").tableIndent).toBe(720 - 210);
    expect(paragraph("top cell"), "a table outside a quote has no bar").toMatchObject({ tableIndent: 0, tableBar: false });
  });

  test("a fence in a quote is one code paragraph per line", () => {
    for (const line of ["quoted fence one", "quoted fence two"]) {
      const p = paragraph(line);
      expect(p).toMatchObject({ text: line, quoted: true, indent: 720 });
      expect(p.runs.every((r) => r.code)).toBe(true);
    }
  });
});

// ---- Headings, pictures and tables: stage 5, met -------------------------

test.describe("headings, pictures and tables", () => {
  test("a level 5 heading is Word's heading 5", () => {
    expect(paragraph("Heading five").style).toBe("Heading5");
  });

  test("a level 6 heading is Word's heading 6", () => {
    expect(paragraph("Heading six").style).toBe("Heading6");
  });

  test("a picture is embedded, its own bytes", () => {
    const picture = paragraph("Before the picture").runs.find((r) => r.picture)?.picture;
    expect(picture, "a drawing in the paragraph").toBeTruthy();
    const png = Buffer.from(FIXTURE.match(/a red dot\]\(data:image\/png;base64,([^)]*)\)/)[1], "base64");
    expect(word.zip.get(`word/${picture}`)?.equals(png), "the embedded part is the picture").toBe(true);
  });

  test("an SVG with only a viewBox is drawn at its viewBox's size, as a PNG", () => {
    const drawing = paragraph("Before a drawing").runs.find((r) => r.picture);
    expect(drawing?.size).toEqual([200, 100]);
    expect(word.zip.get(`word/${drawing.picture}`)?.subarray(1, 4).toString("latin1")).toBe("PNG");
  });

  test("a picture that cannot be read is a marked placeholder", () => {
    const p = paragraph("Before a broken one");
    expect(p.runs.some((r) => r.picture), "no drawing").toBe(false);
    expect(run("[Picture: a picture that will not decode]")).toMatchObject({ italic: true });
  });

  test("a table cell keeps its column's alignment", () => {
    expect(paragraph("left cell").align).toBe("left");
    expect(paragraph("centre cell").align).toBe("center");
    expect(paragraph("right cell").align).toBe("right");
  });

  test("a header cell is bold", () => {
    for (const text of ["Left col", "Centre col", "Right col"]) expect(run(text).bold, text).toBe(true);
  });

  // Stage 5's and not stage 2's: the picture is lost inside bold as it is
  // anywhere, so it is embedded only once both have landed.
  test("a picture inside bold is embedded", () => {
    const picture = paragraph("Bold around").runs.find((r) => r.picture)?.picture;
    expect(picture, "a drawing in the paragraph").toBeTruthy();
    const png = Buffer.from(FIXTURE.match(/a blue dot\]\(data:image\/png;base64,([^)]*)\)/)[1], "base64");
    expect(word.zip.get(`word/${picture}`)?.equals(png), "the embedded part is the picture").toBe(true);
  });
});

test.describe("links inside the document (tasks/export-long-documents.md)", () => {
  // The heading's paragraph holding the bookmark a link's run points at.
  const landing = (text) => {
    const { link } = run(text);
    const found = word.paragraphs.filter((p) => p.bookmarks.some((name) => `#${name}` === link));
    expect(found, `one bookmark for "${text}", ${link}`).toHaveLength(1);
    return found[0];
  };

  test("a link to a heading lands on it", () => {
    expect(landing("inner link").text).toBe("9. Straße & more");
    expect(landing("inner link").style).toBe("Heading2");
  });

  test("two headings of one name each have their own", () => {
    const first = landing("first twin");
    const second = landing("second twin");
    expect([first.text, second.text]).toEqual(["Twin", "Twin"]);
    expect(word.paragraphs.indexOf(first)).toBeLessThan(word.paragraphs.indexOf(second));
  });

  test("a link to a heading holding an equation lands on it", () => {
    expect(landing("equation link").text).toContain("Sum of");
  });

  test("a bookmark's name is one Word takes, and each is used once", () => {
    const names = word.paragraphs.flatMap((p) => p.bookmarks);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[A-Za-z]\w{0,39}$/);
    const ids = (tag) => [...word.xml.matchAll(new RegExp(`<w:${tag}\\b[^>]*w:id="([^"]*)"`, "g"))].map((m) => m[1]);
    expect(ids("bookmarkStart")).toHaveLength(names.length);
    expect(ids("bookmarkEnd").sort()).toEqual(ids("bookmarkStart").sort());
    for (const id of ids("bookmarkStart")) expect(id).toMatch(/^\d+$/);
  });

  test("a link naming no heading is its text", () => {
    expect(paragraph("lost link").text).toBe("A lost link here.");
    expect(paragraph("lost link").runs.every((r) => r.link === null)).toBe(true);
  });

  test("a quote's bar stands off its text", () => {
    const quoted = word.paragraphs.filter((p) => p.quoted);
    expect(quoted.length).toBeGreaterThan(0);
    for (const p of quoted) expect(p.barSpace, p.text).toBeGreaterThanOrEqual(4);
  });
});
