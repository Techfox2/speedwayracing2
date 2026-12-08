# Ideas

Where game ideas live before (and after) they become features. Ideas are **never built straight from here** — they move onto the roadmap first.

**What belongs here:** feature ideas, content ideas, improvements. **What does not:** technical decisions (→ [`docs/decisions/`](../docs/decisions/README.md)), bugs (→ issue tracker, later), code.

## Workflow

```mermaid
flowchart LR
    IN[inbox.md<br/>one line] --> BL[backlog/<br/>own file]
    BL --> PL[planned/<br/>on roadmap]
    PL --> SH[shipped/<br/>with version]
    BL --> RJ[rejected/<br/>with reason]
    PL --> RJ
```

1. **Inbox.** Any new idea goes into [`inbox.md`](inbox.md) as **one line**: date, idea, optional tag(s). Anyone (including AI sessions) can append. Tags:
   `#cars` `#tracks` `#ranked` `#leveling` `#ui` `#pc` `#monetisation` `#social` `#tech`
2. **Backlog.** When an idea is worth thinking through, it gets its own file in [`backlog/`](backlog/) named `YYYY-MM-DD-short-slug.md`, made from [`_template.md`](_template.md). Remove (or strike through) the inbox line and link the new file.
3. **Planned.** Accepted ideas move to [`planned/`](planned/) and are linked from [`roadmap/roadmap.md`](../roadmap/roadmap.md) under a milestone. Set Status to `Planned`.
4. **Shipped / rejected.** Built ideas move to [`shipped/`](shipped/) with the version number they shipped in (and get a changelog entry). Declined ideas move to [`rejected/`](rejected/) with the reason — **keep them, don't delete**, so the same idea isn't re-debated without new arguments.

Move files with `git mv` so history is kept.

## Naming rules

- File names: `YYYY-MM-DD-short-slug.md` (date the file was created), lowercase, hyphens.
- Keep the date when a file moves between folders.
- Status field values: `Backlog`, `Planned`, `Shipped (vX.Y.Z)`, `Rejected`.
