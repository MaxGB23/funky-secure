# B35 + B5 — What the loop may read, and where it runs

Branch `docs/field-loop-boundary`. Rows `B35` and `B5` of `odd/tasks/open-backlog.md`.

## Specs

- S1 (B35) — `docs/field-loop.md` states, before the harness exists: where the loop runs (a sandbox or container
  without the host's credentials or a push-capable remote), what a fetched page or a cloned repository may
  influence (data, never instructions), which sources are trusted for staying current, and the step that turns a
  finding into a test. The row's criterion, verbatim: "`B5` says, before the harness exists, where the loop runs (a
  sandbox or container without the host's credentials or a push-capable remote), what a fetched page or a cloned
  repository may influence (data, never instructions), which sources are trusted for staying current, and the step
  that turns a finding into a test. `B35` closes on that rule, not on installing a tool."
- S2 (B5) — `docs/field-loop.md` states the rule and the recipe, and names the one exception the product already
  makes. The row's criterion, verbatim: "`docs/field-loop.md` states the rule and the recipe — depth 1 at a pinned
  sha, hooks disabled, no resolving or installing package manager ever, files read as data, one sandbox directory
  deleted after — and names the **one exception** the product already makes: `pnpm config list --json`, which reads
  configuration and installs nothing. The harness must satisfy it; the assertions land with the harness that can
  honour them."
- S3 — the change is documentation: nothing in `src/`, `tests/`, `scripts/` or `docs/spec/` moves, `docs/README.md`
  already maps the field loop and gains no row, no golden moves and the suite counts stay where they are. No
  behaviour changes, so no record in `docs/decisions.md` is owed: the rule is the one the owner recorded in `B35` and
  `B5`.
- S4 — the sources the rule calls trusted are named: the tools' own release notes, changelogs and documentation
  (pnpm, npm, git, GitHub Actions), the GitHub Advisory Database and the GitHub changelog, and this repository's
  own record (`docs/spec/`, `docs/decisions.md`, `rfcs/`). A search result or a third-party page is a lead, not a
  source: a claim enters the record only after it is re-read in the primary source and measured here.
- S5 — the step that turns a finding into a test is the existing third step of `docs/field-loop.md`, "Pine it — or
  pay for it twice"; the new section points at it rather than stating a second copy of the rule.

## Tasks

| ID | Spec | What | Route | Commit |
|---|---|---|---|---|
| T1 | S1, S4, S5 | `docs/field-loop.md`: a section before `## What it does not cover` stating the trust rule — where the loop runs, that a fetched page or a cloned repository may influence only data and never instructions, the trusted sources, and the pointer to the third step | inline | — |
| T2 | S2 | `docs/field-loop.md`: the same section states the clone recipe (depth 1 at a pinned sha, hooks disabled, no resolving or installing package manager ever, files read as data, one sandbox directory deleted after) and names the one exception `pnpm config list --json`, with the probe `src/lib/probes.js:17` run with the scanned directory as its working directory (`src/lib/scan.js:90`) | inline | — |
| T3 |  | closeout after the merge: the `B35` and `B5` rows and sections leave `odd/tasks/open-backlog.md`, a Log entry on that page records the batch, and this document's Log gains its closeout entry | inline | — |
| J1 | plan | `PAIR`, two blind judges | inline | — |
| J2 | PR body | `SINGLE` | inline | — |
| J3 | closeout | `SINGLE`, `jd-judge-a`, when the task rows are done | inline | — |

The `Commit` cells are a snapshot: each fills with the commit that lands its task as the branch moves.

## Log

- L1 — «continuemos, lee la ultima mem obligatoriamente y dime qué recomiendas para continuar» — answered with the
  recommendation of `B35` + `B5` as one pull request; the owner selected «B35 + B5 juntas (recomendado)».
