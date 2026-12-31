# The README is in one voice, and shows the editor

## Context

From a reading of the GitHub page on 2026-12-31, as a visitor who has never seen
the project reads it, asked for by the maintainer. The repository is one of the
pinned ones on the maintainer's profile, and the README is the first thing such a
visitor reads.

What the reading found:

- **Two voices.** From *What You Can Do* to *Pro Tips* the README is still the
  copy inherited from Marky ("Simple & Free", "Perfect For", "That's it! No
  tutorials needed", "Ready to write?"). From *For Developers* on it is this
  project's own: what the tests hold, what is depended on and why. A reader meets
  the first voice and may never reach the second.
- **No picture.** A WYSIWYG editor is described in words alone. Nothing on the
  page shows a document being edited.
- **Why it exists is one bullet.** That a person should edit the document and not
  the markup is the reason for the project, and it sits fifth from the bottom of
  *Why Mandy?*.
- **The best evidence is at the bottom.** The table of suites, each with the
  silent failure it holds, is what tells an engineer how this was built.
- **The Unities are named and not linked.** "See 'The Unities' in CLAUDE.md"
  leads a visitor nowhere; the discipline has a repository of its own,
  <https://github.com/erezschatz/Unities>.

### The plan (2026-12-31)

One stage, in `README.md` and one image file. The order becomes: what Mandy is
and why, in a few sentences; a screenshot; what it does, as a short list of what
is particular to it (files given back as they were found, the editable copy, the
exports) and not every menu item; running it; then *For Developers* much as it
stands. The credit to Tommertom/marky stays. The full list of menus and shortcuts
moves to a file in `docs/` or goes, since the menus say it themselves.

No change to `front/` or `server/`. The lines about Deno are left as they are: the
move to Node is its own work and rewrites them then.

### Acceptance

- [ ] The README from its first line to *Running it* → reads in one voice, with none of the inherited marketing lines ("Simple & Free", "Perfect For", "That's it!", "Ready to write?")
- [ ] The first screen of the README on github.com, signed out → says what Mandy is, why it exists, and shows a screenshot of a document being edited
- [ ] The screenshot → a file in the repository, taken from the running editor, not from an older version
- [ ] The table of test suites and the dependency section → still there, and reached without scrolling past a feature catalogue
- [ ] The credit to Tommertom/marky → still there
- [ ] Every mention of the Unities → links to <https://github.com/erezschatz/Unities>
- [ ] Every command and path the README names → runs or exists as written
