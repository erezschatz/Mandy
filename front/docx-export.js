// DOCX Export Functionality

/**
 * Extract title from editor content (first H1)
 */
function extractDocxTitle() {
  const firstHeading = editor.querySelector("h1");
  if (firstHeading && firstHeading.textContent.trim()) {
    return firstHeading.textContent.trim();
  }
  return "Document";
}

/**
 * Generate filename for DOCX
 */
function generateDocxFilename() {
  const sanitized = slugifyTitle(extractDocxTitle(), "document");
  const timestamp = Date.now();
  return `${sanitized}-${timestamp}.docx`;
}

// A quote: each of its blocks through the same converter as the document's,
// at the quote's indent and with its border, so a heading, a list, a table or
// a fence in a quote is drawn as it is outside one
// (tasks/word-export-structure.md, stage 4). A nested quote is the same one
// step in. A gap among its paragraphs is an empty one (TODO 1.12's stage 5,
// part b), as the paragraph converter draws it anywhere.
function pushQuote(element, paragraphs, ctx) {
  const inside = { ...ctx, indent: ctx.indent + 720, border: docxQuoteBorder() };
  for (const child of Array.from(element.children)) {
    paragraphs.push(...htmlElementToDocx(child, inside));
  }
}

// A paragraph holding nothing but one <br>: the export clone's gap.
function isGapOnly(element) {
  return element.childNodes.length === 1 && element.firstChild.nodeName === "BR";
}

// The document's links to its own headings, each `<a>` to its bookmark's name,
// and each heading linked to, to the same. Word takes a link inside a document
// only to a bookmark, whose name starts with a letter and has no hyphen, so a
// slug cannot be one.
let docxInnerLinks = new Map();
let docxBookmarks = new Map();

// Found before the equations become pictures, whose text a slug is made of.
function findDocxInnerLinks(root) {
  docxInnerLinks = new Map();
  docxBookmarks = new Map();
  const anchors = headingAnchors(root);
  for (const link of root.querySelectorAll('a[href^="#"]')) {
    const heading = linkedHeading(link.getAttribute("href"), anchors);
    if (!heading) continue;
    if (!docxBookmarks.has(heading)) docxBookmarks.set(heading, `heading_${docxBookmarks.size + 1}`);
    docxInnerLinks.set(link, docxBookmarks.get(heading));
  }
}

function headingRuns(element) {
  const children = parseInlineContent(element);
  const name = docxBookmarks.get(element);
  if (!name) return children;
  // Not `docx.Bookmark`, which numbers a bookmark with random letters where the
  // format wants a number.
  const id = name.replace(/\D/g, "");
  return [
    new docx.ImportedXmlComponent("w:bookmarkStart", { "w:id": id, "w:name": name }),
    ...children,
    new docx.ImportedXmlComponent("w:bookmarkEnd", { "w:id": id }),
  ];
}

// The formats an inline element adds to everything inside it.
const DOCX_INLINE_FORMATS = {
  strong: { bold: true },
  b: { bold: true },
  em: { italics: true },
  i: { italics: true },
  s: { strike: true },
  del: { strike: true },
  strike: { strike: true },
  code: { font: "Courier New", shading: { fill: "F4F4F4" } },
};

// A block's inline content as Word runs. One walk carries the formats down to
// the text, so `***x***` is bold and italic, a link holding bold keeps both,
// and an equation or a line break inside a span is kept rather than lost with
// the span's text (tasks/word-export-structure.md, stage 2). A link wraps the
// runs of everything inside it; a run inside one takes the Hyperlink style
// alongside its own formats.
function parseInlineContent(element, base = {}) {
  return parseInlineNodes(element.childNodes, base);
}

function parseInlineNodes(nodes, base = {}) {
  function walk(node, format, inLink) {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent;
      return text ? [new docx.TextRun({ ...format, text })] : [];
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return [];
    const tagName = node.tagName.toLowerCase();
    if (tagName === "img") {
      if (node.hasAttribute("data-equation")) return [equationRun(node)];
      return [pictureRun(node, format)];
    }
    if (tagName === "br") return [new docx.TextRun({ ...format, break: 1 })];
    if (tagName === "a" && !inLink) {
      const inner = (node.getAttribute("href") || "").startsWith("#");
      const bookmark = docxInnerLinks.get(node);
      // One that names no heading goes nowhere on screen either.
      if (inner && !bookmark) return walkChildren(node, format, true);
      const children = walkChildren(node, { ...format, style: "Hyperlink" }, true);
      if (!children.length) return [];
      if (inner) return [new docx.InternalHyperlink({ children, anchor: bookmark })];
      return [new docx.ExternalHyperlink({ children, link: node.getAttribute("href") || "" })];
    }
    return walkChildren(node, { ...format, ...DOCX_INLINE_FORMATS[tagName] }, inLink);
  }

  function walkChildren(node, format, inLink) {
    return Array.from(node.childNodes).flatMap((child) => walk(child, format, inLink));
  }

  return Array.from(nodes).flatMap((node) => walk(node, base, false));
}

/**
 * An equation picture from exportEquationImages, as an inline image run lowered
 * by the equation's depth so it sits on the line's baseline the way it does in
 * the editor. Word lowers a run by `w:position`, in half-points; docx 7.1.0 has
 * no option for it, so the element goes into the run's properties directly.
 * That reaches into the library's internals, which the pinned version keeps
 * still: re-check it on any upgrade of DOCX_SRC.
 */
function equationRun(img) {
  const base64 = img.getAttribute("src").split(",")[1];
  const run = new docx.ImageRun({
    data: Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)),
    transformation: {
      width: parseFloat(img.getAttribute("data-width")),
      height: parseFloat(img.getAttribute("data-height")),
    },
  });
  // A CSS pixel is 0.75pt, so 1.5 half-points.
  const lower = Math.round(parseFloat(img.getAttribute("data-depth")) * 1.5);
  if (lower > 0 && run.properties && Array.isArray(run.properties.root)) {
    run.properties.root.push(new docx.ImportedXmlComponent("w:position", { "w:val": -lower }));
  }
  return run;
}

// A table cell's `text-align` to Word's alignment, by the name docx gives it.
const DOCX_CELL_ALIGNMENT = { left: "LEFT", center: "CENTER", right: "RIGHT" };

// The pictures of the document being exported, each `<img>` to what
// `loadDocxPictures` read of it: its bytes and the size to draw it at, or
// nothing when it could not be read.
let docxPictures = new Map();

// The widest a picture is drawn, in pixels: the page's text width, 6.5 inches
// at 96 to the inch.
const DOCX_PICTURE_WIDTH = 624;

/**
 * A picture as an inline image run at its own size, narrowed to the page's
 * text width; or, when its bytes could not be read, an italic placeholder
 * naming it, so the reader sees what is missing (tasks/word-export-structure.md,
 * stage 5, Erez's call).
 */
function pictureRun(img, format) {
  const picture = docxPictures.get(img);
  if (!picture) {
    const alt = (img.getAttribute("alt") || "").trim();
    return new docx.TextRun({ ...format, italics: true, text: alt ? `[Picture: ${alt}]` : "[Picture]" });
  }
  const scale = Math.min(1, DOCX_PICTURE_WIDTH / picture.width);
  return new docx.ImageRun({
    data: picture.data,
    transformation: {
      width: Math.round(picture.width * scale),
      height: Math.round(picture.height * scale),
    },
  });
}

// The formats Word reads as they are, by their first bytes: PNG, JPEG, GIF
// and BMP. Anything else is redrawn as a PNG.
function docxPictureFormat(bytes) {
  const at = (i, ...values) => values.every((v, k) => bytes[i + k] === v);
  return at(0, 0x89, 0x50, 0x4e, 0x47) || at(0, 0xff, 0xd8, 0xff) ||
    at(0, 0x47, 0x49, 0x46, 0x38) || at(0, 0x42, 0x4d);
}

// A picture's bytes decoded, for its size and for a canvas to redraw it on.
// `createImageBitmap` takes no SVG in Chromium, so an image element decodes
// what it refuses.
async function decodeDocxPicture(blob) {
  try {
    return await createImageBitmap(blob);
  } catch {
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return image;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

// An SVG's size in pixels: its root's `width` and `height` when both are
// plain numbers or pixels, otherwise its viewBox's; null when it has neither.
function svgSize(text) {
  const svg = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
  if (!svg || svg.localName !== "svg") return null;
  const px = (name) => {
    const m = /^\s*([\d.]+)\s*(px)?\s*$/.exec(svg.getAttribute(name) || "");
    return m ? Number(m[1]) : 0;
  };
  if (px("width") && px("height")) return { width: px("width"), height: px("height") };
  const box = (svg.getAttribute("viewBox") || "").trim().split(/[\s,]+/).map(Number);
  if (box.length === 4 && box[2] > 0 && box[3] > 0) return { width: box[2], height: box[3] };
  return null;
}

/**
 * Read every picture in `root` that is not an equation, before the
 * conversion, which cannot wait. Each is fetched, decoded for its size, and
 * kept as its own bytes when Word reads its format, or redrawn on a canvas as
 * a PNG when it does not (SVG, WebP). A picture that cannot be fetched — gone,
 * refused by its server, or from another site that does not allow it — or
 * that does not decode is left out, and becomes `pictureRun`'s placeholder.
 * Each fetch gives up after ten seconds.
 */
async function loadDocxPictures(root) {
  docxPictures = new Map();
  const pictures = Array.from(root.querySelectorAll("img:not([data-equation])"));
  await Promise.all(pictures.map(async (img) => {
    const src = img.getAttribute("src");
    if (!src) return;
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 10_000);
    try {
      const response = await fetch(new URL(src, document.baseURI), { signal: abort.signal });
      if (!response.ok) return;
      const blob = await response.blob();
      const bitmap = await decodeDocxPicture(blob);
      // An SVG's size is the one it writes; the engine's own for one that
      // writes none differs by engine, so its viewBox stands in.
      const written = /svg/.test(blob.type) ? svgSize(await blob.text()) : null;
      const width = written ? written.width : bitmap.naturalWidth || bitmap.width;
      const height = written ? written.height : bitmap.naturalHeight || bitmap.height;
      if (!width || !height) return;
      let data = new Uint8Array(await blob.arrayBuffer());
      if (!docxPictureFormat(data)) {
        // Redrawn at its size, or at twice the page's width when larger, so a
        // vector picture is sharp at the width Word shows it and a huge one
        // is not a huge canvas.
        const scale = Math.min(1, (2 * DOCX_PICTURE_WIDTH) / width);
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.round(width * scale));
        canvas.height = Math.max(1, Math.round(height * scale));
        canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        const png = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
        if (!png) return;
        data = new Uint8Array(await png.arrayBuffer());
      }
      docxPictures.set(img, { data, width, height });
    } catch {
      // Left out: the placeholder says so in the file.
    } finally {
      clearTimeout(timer);
    }
  }));
}

/**
 * A paragraph holding nothing but one display equation is centred, as the
 * editor draws it.
 */
function isDisplayEquationOnly(element) {
  const equations = element.querySelectorAll('img[data-equation="block"]');
  return equations.length === 1 && !element.textContent.trim();
}

// Where a block is drawn: `indent` is the left indent, in twips, of the item
// or quote a block sits in, and `border` a quote's left border. The
// document's own blocks have neither.
const DOCX_TOP = { indent: 0, border: null };

// The bar down a quote's left side, nine points off its text. A function rather
// than a constant, since `docx` is loaded lazily and is not there when this
// file is.
function docxQuoteBorder() {
  return { left: { style: docx.BorderStyle.SINGLE, size: 24, color: "3498DB", space: 9 } };
}

// How far left of the indent, in twips, the middle of a paragraph's bar is. A
// table has its left edge there and no space beside its border.
function docxBarOffset({ size, space }) {
  return (space + size / 8 / 2) * 20;
}

// A paragraph at the context's indent, added to any of its own, and with a
// quote's border beside any of its own.
function docxParagraph(ctx, options) {
  if (!ctx.indent && !ctx.border) return new docx.Paragraph(options);
  const own = (options.indent && options.indent.left) || 0;
  return new docx.Paragraph({
    ...options,
    indent: { ...options.indent, left: ctx.indent + own },
    ...(ctx.border ? { border: { ...ctx.border, ...options.border } } : {}),
  });
}

// The blocks an item can hold after its first line; anything else in an item
// is inline content.
const DOCX_BLOCK_TAGS = new Set([
  "P", "UL", "OL", "PRE", "BLOCKQUOTE", "TABLE", "HR", "DIV",
  "H1", "H2", "H3", "H4", "H5", "H6",
]);

// Each numbered list's numbering, gathered while the document is converted and
// handed to the Word document once it is: one numbering of its own per list,
// so a list counts from its own start with its own delimiter rather than going
// on from the list before it.
let docxOrderedNumbering = [];
// The references of those lists that sit at level 0 and start at 0 (below).
let docxZeroStarts = new Set();

function docxOrderedConfig(reference, level, start, delimiter) {
  return {
    reference,
    levels: Array.from({ length: 9 }, (_, l) => ({
      level: l,
      format: docx.LevelFormat.DECIMAL,
      text: `%${l + 1}${delimiter}`,
      start: l === level ? start : 1,
      alignment: docx.AlignmentType.START,
      style: { paragraph: { indent: { left: 720 * (l + 1), hanging: 360 } } },
    })),
  };
}

/**
 * A list, one Word paragraph per item at the list's level, and each item's
 * later blocks as Word blocks of their own indented to the item's text
 * (tasks/word-export-structure.md, stage 3). A nested list is the same one
 * level in, down to Word's ninth level, where any deeper list is drawn. The item's text indent is the level's, 720 twips a level, which
 * is what both Word's bullets and `docxOrderedConfig` give it.
 */
function pushList(list, paragraphs, ctx, depth) {
  // Word has nine levels, 0 to 8; a list nested deeper is drawn at the last.
  const level = Math.min(depth, 8);
  let numbering;
  if (list.tagName === "OL") {
    const reference = `ordered-${docxOrderedNumbering.length + 1}`;
    // A list written `0.` starts at 0, which a falsy test would make 1.
    const written = list.getAttribute("start");
    const start = written === null || !/^\d+$/.test(written) ? 1 : Number(written);
    const delimiter = list.getAttribute("data-delimiter") === ")" ? ")" : ".";
    docxOrderedNumbering.push(docxOrderedConfig(reference, level, start, delimiter));
    if (level === 0 && start === 0) docxZeroStarts.add(reference);
    numbering = { numbering: { reference, level } };
  } else {
    numbering = { bullet: { level } };
  }
  // The item's text indent, inside whatever the list sits in.
  const at = ctx.indent + 720 * (level + 1);
  const inside = { ...ctx, indent: at };
  // In a quote or an item, the line's own indent and border, since a
  // paragraph's indent replaces its numbering's.
  const placed = ctx.indent || ctx.border
    ? { indent: { left: at, hanging: 360 }, ...(ctx.border ? { border: ctx.border } : {}) }
    : {};

  for (const li of list.querySelectorAll(":scope > li")) {
    let lead = true;
    let inline = [];
    const line = (nodes) => {
      const children = parseInlineNodes(nodes);
      if (lead) {
        paragraphs.push(new docx.Paragraph({ children, ...numbering, ...placed, spacing: { after: 100 } }));
        lead = false;
      } else if (children.length) {
        paragraphs.push(docxParagraph(inside, { children, spacing: { after: 100 } }));
      }
    };
    const flush = () => {
      if (inline.some((node) => node.nodeType !== Node.TEXT_NODE || node.textContent.trim())) line(inline);
      inline = [];
    };
    for (const node of Array.from(li.childNodes)) {
      if (node.nodeType !== Node.ELEMENT_NODE || !DOCX_BLOCK_TAGS.has(node.tagName)) {
        inline.push(node);
        continue;
      }
      flush();
      if (lead && node.tagName === "P") {
        line(node.childNodes);
        continue;
      }
      if (lead) line([]);
      if (node.tagName === "UL" || node.tagName === "OL") pushList(node, paragraphs, ctx, depth + 1);
      else paragraphs.push(...htmlElementToDocx(node, inside));
    }
    flush();
    if (lead) line([]);
  }
}

/**
 * Convert HTML element to DOCX paragraph(s), at `ctx`'s indent.
 */
function htmlElementToDocx(element, ctx = DOCX_TOP) {
  const tagName = element.tagName ? element.tagName.toLowerCase() : "";
  const paragraphs = [];

  switch (tagName) {
    case "h1":
      paragraphs.push(
        docxParagraph(ctx, {
          children: headingRuns(element),
          heading: docx.HeadingLevel.HEADING_1,
          spacing: { before: 400, after: 200 },
        })
      );
      break;

    case "h2":
      paragraphs.push(
        docxParagraph(ctx, {
          children: headingRuns(element),
          heading: docx.HeadingLevel.HEADING_2,
          spacing: { before: 300, after: 150 },
        })
      );
      break;

    case "h3":
      paragraphs.push(
        docxParagraph(ctx, {
          children: headingRuns(element),
          heading: docx.HeadingLevel.HEADING_3,
          spacing: { before: 250, after: 120 },
        })
      );
      break;

    case "h4":
    case "h5":
    case "h6":
      paragraphs.push(
        docxParagraph(ctx, {
          children: headingRuns(element),
          heading: docx.HeadingLevel[`HEADING_${tagName[1]}`],
          spacing: { before: 200, after: 100 },
        })
      );
      break;

    case "p":
      // An empty paragraph the file writes nothing for — an Enter at the end
      // of the document — is not drawn either; a gap carries its <br>.
      if (!element.childNodes.length) break;
      paragraphs.push(
        docxParagraph(ctx, {
          // A gap the export clone kept as a lone <br> is one empty paragraph,
          // not a paragraph holding a break, which Word draws two lines tall
          // (TODO 1.12's stage 5, part b).
          children: isGapOnly(element) ? [] : parseInlineContent(element),
          spacing: { after: 200 },
          ...(isDisplayEquationOnly(element) ? { alignment: docx.AlignmentType.CENTER } : {}),
        })
      );
      break;

    case "ul":
    case "ol":
      pushList(element, paragraphs, ctx, 0);
      break;

    case "blockquote":
      pushQuote(element, paragraphs, ctx);
      break;

    case "pre":
      const codeContent = element.textContent || "";
      const codeLines = codeContent.split("\n");
      codeLines.forEach((line, index) => {
        paragraphs.push(
          docxParagraph(ctx, {
            children: [
              new docx.TextRun({
                text: line || " ",
                font: "Courier New",
                size: 20,
              }),
            ],
            shading: { fill: "F4F4F4" },
            spacing: { after: index === codeLines.length - 1 ? 200 : 0 },
          })
        );
      });
      break;

    case "hr":
      paragraphs.push(
        docxParagraph(ctx, {
          children: [],
          border: {
            bottom: {
              style: docx.BorderStyle.SINGLE,
              size: 6,
              color: "CCCCCC",
            },
          },
          spacing: { before: 400, after: 400 },
        })
      );
      break;

    case "table":
      const tableRows = [];
      element.querySelectorAll("tr").forEach((tr) => {
        const cells = [];
        tr.querySelectorAll("th, td").forEach((cell) => {
          const isHeader = cell.tagName.toLowerCase() === "th";
          cells.push(
            new docx.TableCell({
              children: [
                // A header cell's bold goes on its runs, where Word reads
                // it; and each cell takes its column's alignment, which
                // markdown-it writes on it as `text-align`.
                new docx.Paragraph({
                  children: parseInlineContent(cell, isHeader ? { bold: true } : {}),
                  ...(DOCX_CELL_ALIGNMENT[cell.style.textAlign]
                    ? { alignment: docx.AlignmentType[DOCX_CELL_ALIGNMENT[cell.style.textAlign]] }
                    : {}),
                }),
              ],
              shading: isHeader ? { fill: "F5F5F5" } : {},
              margins: { top: 100, bottom: 100, left: 100, right: 100 },
            })
          );
        });
        if (cells.length > 0) {
          tableRows.push(new docx.TableRow({ children: cells }));
        }
      });
      if (tableRows.length > 0) {
        paragraphs.push(
          new docx.Table({
            rows: tableRows,
            width: { size: 100, type: docx.WidthType.PERCENTAGE },
            ...(ctx.indent ? { indent: { size: ctx.indent - (ctx.border ? docxBarOffset(ctx.border.left) : 0), type: docx.WidthType.DXA } } : {}),
            // In a quote, its bar down the table's left edge, the other
            // sides as docx draws them.
            ...(ctx.border ? { borders: { left: ctx.border.left } } : {}),
          })
        );
        // Add spacing after table
        paragraphs.push(
          docxParagraph(ctx, { children: [], spacing: { after: 200 } })
        );
      }
      break;

    case "div":
      break;

    default:
      // For unknown elements, try to get text content
      if (element.textContent && element.textContent.trim()) {
        paragraphs.push(
          docxParagraph(ctx, {
            children: [new docx.TextRun({ text: element.textContent })],
            spacing: { after: 200 },
          })
        );
      }
  }

  return paragraphs;
}

/**
 * Convert a document root's content to DOCX elements. The root is the clone
 * modelExportClone hands over rather than the editor itself, so a caret stop
 * does not become a zero-width run nor its filler <br> a line break in Word.
 */
function convertHtmlToDocxElements(root) {
  docxOrderedNumbering = [];
  docxZeroStarts = new Set();
  const docxElements = [];
  const editorChildren = root.children;

  for (let i = 0; i < editorChildren.length; i++) {
    const child = editorChildren[i];
    const elements = htmlElementToDocx(child);
    docxElements.push(...elements);
  }

  // If no content, add empty paragraph
  if (docxElements.length === 0) {
    docxElements.push(new docx.Paragraph({ children: [] }));
  }

  return docxElements;
}

/**
 * A list at level 0 written from 0 starts at 0. docx 7.1.0 gives every
 * numbering instance a start override on level 0, taken from the config's
 * level-0 start when that is truthy and 1 otherwise, so a 0 there becomes 1
 * and no option says otherwise. This replaces each such instance, as the
 * library makes it, with one overriding to 0. Like `equationRun`'s position it
 * reaches into the library's internals — `Numbering`'s
 * `createConcreteNumberingInstance`, `concreteNumberingMap` and
 * `abstractNumberingMap`, and `ConcreteNumbering`'s options — which the pinned
 * version keeps still: re-check it on any upgrade of DOCX_SRC.
 */
function keepZeroStarts(doc, references) {
  if (!references.size) return;
  const numbering = doc.Numbering;
  const create = numbering.createConcreteNumberingInstance;
  const replaced = new Set();
  numbering.createConcreteNumberingInstance = function (reference, instance) {
    create.call(this, reference, instance);
    const key = `${reference}-${instance}`;
    if (!references.has(reference) || replaced.has(key)) return;
    const made = this.concreteNumberingMap.get(key);
    const abstract = this.abstractNumberingMap.get(reference);
    if (!made || !abstract) return;
    this.concreteNumberingMap.set(key, new made.constructor({
      numId: made.numId,
      abstractNumId: abstract.id,
      reference,
      instance,
      overrideLevel: { num: 0, start: 0 },
    }));
    replaced.add(key);
  };
}

/**
 * Each numbered list's delimiter, `.` or `)`, onto the export clone's lists as
 * `data-delimiter`. The model records it on the list's open token and the
 * screen does not draw it, so the clone has no other way to know. The clone is
 * a copy of `editorRoot` that keeps every element, so the two documents' `<ol>`s
 * pair off in order.
 */
function markListDelimiters(editorRoot, root, doc) {
  const delimiters = new Map();
  (function walk(blocks) {
    for (const block of blocks) {
      if (modelListOrdered(block)) {
        const el = modelElementFor(editorRoot, block);
        if (el) delimiters.set(el, block.tokens[0].markup);
      }
      if (block.children) walk(block.children);
    }
  })(doc.blocks);
  const clones = root.querySelectorAll("ol");
  editorRoot.querySelectorAll("ol").forEach((ol, i) => {
    const delimiter = delimiters.get(ol);
    if (delimiter && clones[i]) clones[i].setAttribute("data-delimiter", delimiter);
  });
}

/**
 * Generate and download DOCX file
 */
async function generateDOCX() {
  try {
    await ensureDocx();
  } catch (error) {
    throw new Error(
      "Could not load the DOCX library. Check your connection."
    );
  }

  const title = extractDocxTitle();
  // Equations as pictures, or as their TeX when there is no way to draw one:
  // the container's own text is MathJax's assistive copy, bare letters.
  const root = modelExportClone(editor, modelGapIds(modelCurrentDocument(), md));
  markListDelimiters(editor, root, modelCurrentDocument());
  findDocxInnerLinks(root);
  await exportEquationImages(root, { fallback: "source" });
  await loadDocxPictures(root);
  const docxElements = convertHtmlToDocxElements(root);

  const doc = new docx.Document({
    title: title,
    creator: "Mandy Markdown Editor",
    description: "Document created with Mandy",
    numbering: { config: docxOrderedNumbering },
    styles: {
      paragraphStyles: [
        {
          id: "Normal",
          name: "Normal",
          basedOn: "Normal",
          next: "Normal",
          run: {
            font: "Arial",
            size: 24, // 12pt
          },
          paragraph: {
            spacing: { line: 276 }, // 1.15 line spacing
          },
        },
      ],
    },
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1440, // 1 inch
              right: 1440,
              bottom: 1440,
              left: 1440,
              header: 720, // 0.5 inch
              footer: 720,
              gutter: 0,
            },
          },
        },
        children: docxElements,
      },
    ],
  });

  keepZeroStarts(doc, docxZeroStarts);
  const filename = generateDocxFilename();

  const blob = await docx.Packer.toBlob(doc);
  saveAs(blob, filename);

  return { success: true, filename: filename };
}

  // Progress reported through notify for the same reason PDF's is: the button
  // is a menu item, and the menu is closed before the work starts.
  onToolbarAction("export-docx", async (docxBtn) => {
    if (docxBtn) docxBtn.disabled = true;
    const done = notify("Generating Word document…", { severity: "info", timeout: 0 });

    try {
      await generateDOCX();
      done();
      notify("Word document saved.", { severity: "success" });
    } catch (error) {
      console.error("[DOCX] Error:", error);
      done();
      notify(`Failed to generate DOCX: ${error.message}`, { severity: "error" });
    } finally {
      if (docxBtn) docxBtn.disabled = false;
    }
  });
