# Older faults

Faults a reader met while reading a change, which the code before that change
already had. One line each: the date, the task whose change was being read,
the shape, and what happens. A line here is not a task: it has no fix planned
and no reader, and it becomes a task file when the fault is met in a real
document or Erez asks for it. The rule is in CLAUDE.md's Unities section, and
[tasks/fault-hunt-stop-rule.md](../tasks/fault-hunt-stop-rule.md) is why.

The older faults found before 2026-12-09 have task files of their own, sorted
in that task's Context, and are not repeated here.

<!-- newest last -->

- 2026-12-09, [fault-hunt-stop-rule.md](../tasks/fault-hunt-stop-rule.md): a decision that links a task file beside its own (`[x.md](x.md)`) is copied into docs/DECISIONS.md as written, so the link points into `docs/` and leads nowhere.
- 2026-12-09, [write-read-back-check.md](../tasks/write-read-back-check.md): `closeTab` on the active tab leaves the autosave's timer running, so a second later it flushes the incoming tab's document under its key, which is harmless, and now also checks it, as stage 4's plan accepts.
