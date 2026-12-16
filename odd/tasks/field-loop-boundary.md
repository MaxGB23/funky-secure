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
  The exception has to be stated accurately: of the two package-manager probes in the closed list
  (`src/lib/probes.js:16-17`), `pnpm --version` runs with `cwd` = `os.tmpdir()` (`src/lib/probes.js:237`), outside
  the scanned tree, and `pnpm config list --json` is the one run with the scanned directory as its working
  directory (`src/lib/probes.js:258`, the collector's `cwd` from `src/lib/scan.js:90`). "reads configuration and
  installs nothing" is what was measured on a repository declaring the machine's pnpm
  (`rfcs/0019-a-scan-never-writes/rfc.md:25`, fixture `tests/read-only.test.js:31-39`); a clone declaring a
  different pnpm with `onFail: download` can make pnpm fetch and switch that version at run time
  (`docs/spec/machine.md:44`, `rfcs/0020-self-managed-pin/rfc.md:19-24`, `src/lib/probes.js:233-236`), so the rule
  states that limit and the sandbox is what answers it.
- S3 — the change is documentation: nothing in `src/`, `tests/`, `scripts/` or `docs/spec/` moves, `docs/README.md`
  already maps the field loop and gains no row, no golden moves and the suite counts stay where they are. No
  behaviour changes, so no record in `docs/decisions.md` is owed: the rule is the one the owner recorded in `B35` and
  `B5`.
- S4 — the sources the rule calls trusted are named and belong to the axis they claim: the tools' own release
  notes, changelogs and documentation (pnpm, npm, git, GitHub Actions); the GitHub Advisory Database and the
  GitHub changelog; security-vendor and government campaign disclosures and advisories (`odd/tasks/open-backlog.md:112`
  — Unit 42; `docs/concept.md:17` — CISA), and the press coverage of a campaign (`docs/concept.md:22-25` —
  SecurityWeek, CSO Online), each cited as its publisher's report with its date and attribution and never
  restated as a measurement of this repository; and this repository's own two axes (`AGENTS.md:3-4`,
  `docs/decisions.md:67`): the record (`rfcs/`, `odd/tasks/`) and the present contract (`docs/spec/`,
  `docs/decisions.md`). A search result or a third-party page is a lead, not a source: a claim enters the record
  only from the source that published it — attributed when it is a report, measured here when it is a claim about
  this product.
- S5 — the step that turns a finding into a test is the existing third step of `docs/field-loop.md`, "Pine it — or
  pay for it twice"; the new section points at it rather than stating a second copy of the rule.
- S6 — the closeout leaves no live cell or sentence naming a closed id: the `B4a` index row loses the closed ids
  from its blocked-by cell (`odd/tasks/open-backlog.md:36`) and its Docs line no longer says the field-loop page is
  `B5`'s (`:106`); the harness-header obligation `B5` names (`:163-164`) is carried in `B4a`'s Docs line instead of
  vanishing with the row. Append-only Log lines that name the closed rows stay.

## Tasks

| ID | Spec | What | Route | Commit |
|---|---|---|---|---|
| T1 | S1, S4, S5 | `docs/field-loop.md`: a section before `## What it does not cover` stating the trust rule — where the loop runs, that a fetched page or a cloned repository may influence only data and never instructions, the trusted sources, and the pointer to the third step | inline | 933ae37 |
| T2 | S2 | `docs/field-loop.md`: the same section states the clone recipe (depth 1 at a pinned sha, hooks disabled, no resolving or installing package manager ever, files read as data, one sandbox directory deleted after) and names the one exception `pnpm config list --json` with its boundary: the other package-manager probe `pnpm --version` runs in `os.tmpdir()` (`src/lib/probes.js:16-17`, `:233-237`), `pnpm config list --json` runs with the scanned directory as its working directory (`src/lib/probes.js:258`, `src/lib/scan.js:90`), and a clone declaring a different pnpm with `onFail: download` can make pnpm fetch and switch it at run time (`docs/spec/machine.md:44`, `rfcs/0020-self-managed-pin/rfc.md:19-24`) | inline | 933ae37 |
| T3 | S6 | closeout after the merge: the `B35` and `B5` rows and sections leave `odd/tasks/open-backlog.md`; `B4a`'s index row loses the closed ids from its blocked-by cell and its Docs line drops the `B5` reference and carries the harness-header obligation; a Log entry on that page records the batch; this document's Log gains its closeout entry | inline | — |
| J1 | plan | `PAIR`, two blind judges | inline | — |
| J2 | PR body | `SINGLE` | inline | — |
| J3 | closeout | `SINGLE`, `jd-judge-a`, when the task rows are done | inline | — |

The `Commit` cells are a snapshot: each fills with the commit that lands its task as the branch moves.

## Log

- L1 — «continuemos, lee la ultima mem obligatoriamente y dime qué recomiendas para continuar» — answered with the
  recommendation of `B35` + `B5` as one pull request; the owner selected «B35 + B5 juntas (recomendado)».
- L2 — J1 r1 on the plan (`9f35506`, blob `9aa66d32…`; the marker said 51 lines and the blob is 47 — `wc -l` —
  corrected here) returned seven rows, all confirmed after the parent verified each: JD-A-001 (the closed PROBES list
  also carries `pnpm --version`, kept outside the tree in `os.tmpdir()`, so the single exception must say which
  probe runs inside the scanned tree); JD-A-002 (`pnpm config list --json` reads configuration and installs nothing
  only where the declared pnpm matches the machine's; `onFail: download` can fetch and switch a version at run
  time); JD-A-003 (`B5`'s harness-header obligation had no home once its row left); JD-A-004 (the round record's
  line count); JD-B-001 (`docs/spec/` and `docs/decisions.md` are the present, not the record, and `odd/tasks/`
  belongs in the trusted sources); JD-B-002 (security-vendor and government disclosures, the class the row's Problem
  and `docs/concept.md` rest on, had no path); JD-B-003 (`B4a`'s blocked-by cell and Docs sentence would keep
  naming closed ids). Corrected here: S2, S4, S6, T2, T3.
- L3 — J1 r2 on the corrected plan (`a5de652`, blob `38fcb7b6…`, 75 lines) returned one row from `jd-judge-b` and
  zero from `jd-judge-a`: JD-B-001, confirmed — S4 labelled `docs/concept.md:22-24` as a vendor or government
  disclosure when those lines cite SecurityWeek and CSO Online press coverage, and only `:17` (CISA) and
  `open-backlog.md:112` (Unit 42) are the named class. Corrected in S4 here, unjudged (the cap of two rounds is
  spent).
- L4 — T1 and T2 land in `933ae37`, written by `gentle-ai-worker` and read back by the parent, who made two precision
  edits: the recipe keeps B5's "no resolving or installing package manager ever" without a qualifier narrowing it,
  and the sandbox boundary no longer claims a credential-less container cannot fetch (`onFail: download` fetches a
  public version without credentials). Measured: `tests/docs-contract.test.js` 22/22; suite 1164 tests, 1163 pass,
  0 fail, 1 skip; home-path scan of `docs/field-loop.md` 0 offences.
- L5 — J2 on the pull-request body (`sha256:325765a5…`, commit: none) answered Q1–Q7 with zero rows; the adjudication
  sits in the body and the body opens the pull request.
- L6 — T3 lands here: the `B35` and `B5` rows and sections left `odd/tasks/open-backlog.md`, `L44` records the batch,
  `B4a`'s blocked-by cell no longer names the closed ids and its Docs line carries the harness-header obligation, and
  the merge is `#709` into `d7d5de7`. The J3 round on this closeout is recorded in the backlog Log entry.
- L7 — J3 on the closeout returned two rows, both confirmed: JD-A-001 — the two citations to
  `odd/tasks/open-backlog.md:112` in `docs/field-loop.md` stopped resolving when `L44` removed the `B35` section,
  so the page now attributes the report inline (Unit 42, 2026-12-05, 531 sites serving `/index.md`, a remote at
  `gitcopies.com`); JD-A-002 — the plan's own citations `:112` (S4, L3) and `:163-164` (S6) named lines this
  closeout moved, recorded here.
- L8 — J3 r2 (cap spent; the correction below is unjudged) returned two rows, both confirmed: JD-A-001 — S6's
  `:106` citation also pointed at a moved line (at `f39a6e8` it is the `## B4b` heading; `B4a`'s Docs line is
  `:104`), which `L7` had not listed; JD-A-002 — `L7` said `L44` removed the `B35` section, while `L44` is the
  Log bullet recording the batch and the removal is the closeout commit `d6dfd4a`.
- L9 — the closeout of `B4a` (`odd/tasks/open-backlog.md` `L50`) removed the line S6 cites as `:36` (the `B4a`
  index row, gone with the row). S4's `:112` citation for the Unit 42 class already pointed at the `B4a` pins
  paragraph at `8d8e6a7` (it drifted earlier, when lines above moved); the class is attributed inline in
  `docs/field-loop.md`, "Where the loop runs, and what it may read". This record is not rewritten; its citations
  are historical.
