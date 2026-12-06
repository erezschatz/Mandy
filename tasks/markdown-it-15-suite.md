# The model suite on markdown-it 15

## Context

Raised by Erez on 2026-12-06. An `ncu` run moved the root `deno.json`'s
markdown-it, the parser the `model` suite runs, from 13.0.1 to 15.0.3. Under
it one check failed, "no token in the oracle carries a meta". D64 left the bump
out of the 0.7.5 upgrade on the argument that the suite would then measure a
different parser from the app's, which still loads 13.0.1 from the CDN. Erez
asked whether that was an actual issue, and the measurement says it is not:

- All 65 markdown files tracked in the repo, each parsed by both versions
  configured through `configureMarkdownParser`, give identical tokens and
  identical rendered HTML. The only difference is `meta`.
- markdown-it 15 sets `meta` to `{ label }`, a string, on a link or image
  written as a reference. One token in the repo carries one, an image in
  `tests/fixtures/torture.md`, since `referenceAwareLink` replaces the link
  rule. No code in `front/` reads or writes `.meta`.
- The other 1,041 `model` checks pass under 15, every reference round trip
  included.

The plan, in one stage:

- **The check stays a tripwire, narrowed.** It fails on any `meta` that is not
  an object holding a `label` string and nothing else, so a parser that puts
  anything else there still fails it. The comment on `modelCloneTokenInto` in
  `front/model.js`, which carries `meta` by reference, says the same.
- **The bump is committed** with it, and CLAUDE.md says the suite's parser is
  15 while the app's is 13.
- **The app's CDN stays at 13.0.1.** Moving it is a change to the app that
  needs a browser check, and is not part of this task.

Tests: the `model` suite.

## Decisions

### 2026-12-06 · The model suite takes markdown-it 15 while the app stays on 13

**Decision** — The root `deno.json` and `deno.lock` move the `model` suite's
markdown-it to 15.0.3. The check on `meta` accepts a reference's `{ label }`
and nothing else. The app keeps loading 13.0.1 from the CDN.

**Rejected** — Leaving the bump out until the app moves with it, which D64
chose. Also copying `meta` in the token clone so that the old check passes
unchanged, which would remove the tripwire instead of narrowing it.

**Why** — D64's reason was that the suite would measure a parser the app does
not run. Measured, the two parse every markdown file in the repo identically,
tokens and rendering, apart from `meta`, which nothing in `front/` uses. The
`{ label }` 15 writes is a string that nothing writes to, so sharing it between
undo states is harmless. The check is still worth having for anything else a
later parser might put there. It also ends the rule recorded in
docs/REWRITE.md on 2026-09-11, that the suite's pin and the CDN's are kept in
step; that file now points here.
Supersedes: D64

## What was done

2026-12-06: the plan above, in one commit.

- `tests/model.test.mjs`: the check counts a `meta` that is a plain object
  (prototype null or `Object.prototype`) whose only own key, by
  `Reflect.ownKeys`, is a `label` string as a label, and fails on any other
  `meta`. Its label
  reads "no token in the oracle carries a meta but a reference's label".
- `front/model.js`: the comment on `modelCloneTokenInto` says the same, and
  drops a token count the suite computes.
- `front/markdown-parser.js` and `docs/REWRITE.md`: two passages that said the
  suite runs 13.0.1 now say the pins parted, with a pointer here.
- `deno.json` and `deno.lock`: markdown-it 15.0.3, as `ncu` left them.
- CLAUDE.md: the suite's parser is 15 and the app's 13.0.1, with the
  measurement and a pointer here.

**Verification**: the `model` suite, under markdown-it 15.0.3, passes all 1,042
checks, and the narrowed check finds no other `meta` and one label. The
comparison of the two versions was a scratch script run against all 65
markdown files `git ls-files` lists, each parser set up through
`configureMarkdownParser`. It compared each token's `type`, `tag`, `map`,
`nesting`, `content`, `markup`, `info`, `attrs`, `hidden`, `block` and
children, and the rendered HTML. It is not kept. Not run: a probe that puts some other `meta` on
a token inside the suite to watch the check fail. The reviewer ran the
classification on its own: an empty object, extra keys, a non-string label, a
string, an array and a `Map` all fail it. That review also found that
`Object.keys` let a symbol-keyed or inherited extra through, which is why the
check reads `Reflect.ownKeys` and the prototype.

Status: done
Reviewed by: a read-only subagent that had not seen the work, carrying out docs/reviewer.md against the staged diff. It reran the model suite (1,042 passing) and its own comparison of the two versions over the repo's markdown, tokens, rendering and env.references, finding them identical apart from the one label; confirmed that nothing in front/ uses `.meta`, the CDN pins and the backfilled `e42dc9c`. It found two passages still saying the suite runs 13.0.1, in front/markdown-parser.js and docs/REWRITE.md, the 2026-09-11 rule about keeping the pins in step unmentioned by the decision, and a check that let a symbol-keyed or inherited extra through as a label. All were fixed before the commit and the suite rerun. It did not compare `md.parseInline` or edited input across the two versions.
