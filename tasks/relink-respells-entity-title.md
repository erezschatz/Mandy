# Changing a link's address rewrites an entity in its title as the character

## Context

Found on 2026-12-08 by the fifteenth reader of
[quote-under-nested-item.md](quote-under-nested-item.md)'s change, and not
caused by it: the code before the change does the same.

`[b](u "t&#10;y")`, its address changed to `v`, is written with a real line
ending in the title where the file had `&#10;`: the tail is rebuilt from
the token's decoded title, so the spelling the author used is lost. It
reads back as the same link, but the file's bytes change in a place the
edit did not touch.

Not started.

- [ ] `[b](u "t&#10;y")`, address changed to `v` → written `[b](v "t&#10;y")`
- [ ] a title with `&amp;` or `\"` in it, address changed → its spelling kept
