# The app on markdown-it 15

## Context

Asked by Erez on 2026-12-06, after tasks/markdown-it-15-suite.md moved the
`model` suite to markdown-it 15.0.3 and left the app on 13.0.1 from the CDN.
The split does not stay still: `ncu` moves the `npm:` pin in the root
`deno.json` and never touches a `<script src>`, so each release would carry the
suite further from what users run. The app moves to 15, and a check keeps the
two in step from here.

Measured before the plan, on 2026-12-06:

- 15 ships `dist/browser/markdown-it.umd.min.js`, which defines the same global
  `markdownit`, callable without `new`, with `utils.isSpace`,
  `utils.normalizeReference` and `helpers.parseLinkLabel` that
  `referenceAwareLink` calls. jsDelivr serves it byte-identical to the npm
  package.
- `referenceAwareLink` diffed against 15's `link` rule: the same control flow.
  15 normalises the label before the lookup, which ours does inside it, and
  records the normalised label in `token.meta`. Our only addition, the
  `data-ref-label` stamp, is unchanged.
- `md.parseInline` under both versions, configured through
  `configureMarkdownParser`, gives identical tokens on every line of every
  markdown file in the repo plus 31 hand-written edge cases. The table-pipe
  rule `splitTableRow` and `modelEmitTable` describe as 13's renders the same
  in 15 on seven escaped and code-span cases.

The plan, in one stage:

- **The script tags**: `front/index.html`, `front/html-export.js` and
  `front/input-check.html` load
  `markdown-it@15.0.3/dist/browser/markdown-it.umd.min.js`. `sw.js`'s
  `VERSION` moves, since the shell changes.
- **The check**: the `model` suite reads the version in the root `deno.json`
  and fails unless all three tags load exactly that version. The next `ncu` then
  fails a check naming the tags rather than splitting the two silently.
- **The words**: the comments and docs that say the app runs 13 say 15, and
  `referenceAwareLink`'s comment records the diff. Passages that record a
  measurement taken against 13 stay as history.

Tests: the `model` suite for the check and `npm test` for the rest, since the
parser reaches across `front/`; `npm run test:browser` in all three engines for
the running app.

- [x] `npm run test:browser` passes in WebKit, run on a host that has
      Playwright's WebKit libraries installed.
- [ ] Erez opens a document in daily use in a browser, edits a paragraph that
      holds a reference link and bold text, does Save As to a scratch file,
      and finds the diff against the original is only that edit.

## What was done

2026-12-06: the plan above, in one commit. Two boxes stay open: WebKit and
Erez's hand pass.

- `front/index.html`, `front/html-export.js` and `front/input-check.html`
  load `markdown-it@15.0.3/dist/browser/markdown-it.umd.min.js`. `sw.js` is
  `v1.111`.
- `tests/model.test.mjs` gains four checks: the root `deno.json` pins
  markdown-it by `npm:`, and each of the three pages loads exactly that
  version. Seen failing first: with `index.html`'s tag put back to 13.0.1 the
  check for that page failed, naming both versions, and the other two passed.
- Comments: `referenceAwareLink`'s records the diff against 15.0.3, and the
  passages in `front/markdown-parser.js`, `front/markdown-style.js`,
  `front/model.js` and `tests/save-fidelity.test.mjs` that named 13 as the
  parser no longer do. Measurements recorded against 13 elsewhere stay as
  history.
- Docs: CLAUDE.md says the `model` suite holds the CDN tags to the root
  `deno.json`, and that `referenceAwareLink` was diffed against 15.0.3;
  docs/SPEC.md and README.md name 15; docs/REWRITE.md's note on the pins says
  they met again. The comment in the root `deno.json` names all three pages as
  the other half of its pin, and the check that holds them to it.

**Verification**:

- `npm test`: every suite passes, `model` at 1,046 checks.
- The measurements in the Context above were scratch scripts and are not
  kept.
- `npm run test:browser`: `tests/browser/node_modules` was missing, so
  `npm install` and `npm run engines` ran first, as CLAUDE.md's first-time
  steps say. Chromium passed everything. Firefox failed one test,
  `exports.spec.mjs`'s "PDF and Word are handed the stripped clone" (no
  equation pictures in the PDF hand-over). Run alone it passed twice with the
  tags back on 13.0.1 and twice on 15.0.3, so the failure comes from the full
  run, not from this change. **WebKit did not run**: all 137 of its tests
  failed to launch, because this WSL host lacks the system libraries
  Playwright's WebKit needs (`npx playwright install-deps webkit`, which wants
  `sudo`). That is the first open box.

**What no suite reaches**, the second open box: a document in daily use, in a
real browser. Reload the app once so the service worker takes `v1.111`. Open a
document that holds a reference link (`[text][label]` with its definition) and
some bold text. Edit the paragraph holding the link, bold a word in it, Save As
to a scratch file and diff the scratch file against the original: the edit
should be the only difference, and the link should still be written
`[text][label]`.

Reviewed by: a read-only subagent that had not seen the work, carrying out docs/reviewer.md against the staged diff. It ran the model suite (1,046 passing), diffed `referenceAwareLink` against 15.0.3's `link` rule, confirmed the UMD build defines `markdownit` and is the only browser build 15 ships, compared jsDelivr's copy byte for byte with the npm package's, and ran the new check's patterns against a different version, a missing tag, two tags and a missing pin, all failing as they should. It found one fault: the root `deno.json`'s comment named only `front/index.html` as moving with the pin. Fixed before the commit. It did not run Playwright, the full `npm test`, or the scratch measurements in the Context, which were not kept.

## What was done

2026-12-30: **done and tested**, the WebKit half. The browser suite passes in
Playwright's WebKit on a Mac, with the specs put right by
[browser-specs-on-a-mac.md](browser-specs-on-a-mac.md), which says how it was run.
Erez's hand pass is the box still open.

Reviewed by: a read-only subagent (unities:validator) that had not seen the work, carrying out docs/reviewer.md against the staged diff and both task files, checking the runs from their logs and running none itself. No finding on this section.
