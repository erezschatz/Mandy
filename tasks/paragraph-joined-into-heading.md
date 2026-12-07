# A paragraph joined into a heading splits it at its line breaks

## Context

Found on 2026-12-07 by the write check's fuzz
([write-read-back-check.md](write-read-back-check.md), stage 3), and not fixed
there: by that task's plan, each divergence the check finds gets a task of its
own. The fuzz (`tests/write-fuzz.test.mjs`) lists it as a known divergence
naming this file, and a run that meets it goes on from the file as written.

Backspace at the start of a paragraph that follows a heading joins the
paragraph into the heading, and the paragraph's own line breaks come with it.
`# h`, a blank line, then `para one` and `para two` on two lines: Backspace
before `para` gives a heading the screen draws as `hpara one para two`, and
the save writes `# hpara one` and `para two` on the next line, which reads
back as a heading ending at the first break and a paragraph after it. A heading
is never re-wrapped, so its own content must hold no line break; one that came
in from a joined paragraph does. It is the fuzz's most frequent finding, since
every fixture has a heading followed by a wrapped paragraph.

A drag does the same: text dragged from a wrapped paragraph into a heading
brings the paragraph's line breaks with it, and the heading reopens cut at
the first. The fuzz's entry takes either edit.

Not started. Nothing is planned yet beyond what the fix must do: a heading's
written line holds the whole of its content, whichever edit brought the break
in.

- [ ] `# h`, a blank line, `para one` over `para two`, Backspace at the start of `para one` → what is written reads back as one heading holding all of it, and the fuzz's known entry naming this file comes off
