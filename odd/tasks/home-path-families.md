# home-path-families

`B24` of `odd/tasks/open-backlog.md`: the tree gate knew one spelling of a home directory, `Users` and a separator.
This batch gives the pattern the two families that carry a name (`/home/<name>`, `~<name>`), decides and records the
three that carry none, and moves the wider shape the renderer needs into the module, where it is documented as
*not* the gate's rule.

**The contract is `.judge/j1-b24/plan-v3.md` (`15371e32…`), frozen after two `PAIR` rounds of judges.** This document
quotes the specs; where they differ, the contract wins and the difference is a defect.

## Specs

**S1 — the row's criterion, quoted.** "One alternative per family in the same pattern, each with a mutation that
reddens it, the allowlist unchanged, and the rows `docs/validation.md` can then delete actually deleted."

**S2 — one module owns both shapes, and only one of them offends.** `scripts/home-path.js` exports `HOME` (what the
gate and its three capture readers refuse) and `HOME_SHAPED` (`/(?:Users|home)[\\/]+([^\\/:]+)/gi`, what the renderer
redacts). `tests/migrate.test.js:25` and `tests/render-path.test.js:354` hold that second pattern today; both import
it and the copies die.

**S3 — the allowlist does not move.** Eight entries in `docs/testing.md`; no ninth, whatever the pattern learns.

**S4 — every fixture is split inside the capture.** `['/home/', 'acct']`, `['~', 'acct']`, `['Users', '\\', 'acct']`
— never a whole path assembled, because `.join('')` on a whole path still writes it into the file the gate reads.

**S5 — the record is append-only.** `I-118` is superseded by a new row, never edited; the Log is appended to.

**S6 — the sweep is the adopted pattern.** Every tree claim by running the pattern over `git ls-files`; every
`git grep` with `MSYS_NO_PATHCONV=1` or a leading-slash-free spelling, and a control that proves the instrument sees.

## Tasks

| Task | Specs | What | Where |
|---|---|---|---|
| T1 | S2, S6 | the pattern, the boundary, the named groups, `HOME_SHAPED` | `scripts/home-path.js` |
| T2 | S1, S4 | sixteen cases, each split inside the capture | `tests/docs-contract.test.js` |
| T3 | S1 | six mutations, each with its blast radius | recorded for `L28` |
| T4 | S1, S3, S5 | the live pages, by their real spans | `docs/testing.md`, `docs/validation.md`, `CONTRIBUTING.md` |
| T5 | S5 | `I-124`, `L28`, the row leaving the table | `docs/decisions.md`, `odd/tasks/open-backlog.md` |
| T6 | S6 | independent verification before the pull request | `gentle-ai-verify` |

## Log

- L1 — the owner's word for this batch, verbatim: "Dale, sigamos el orden recomendado, para que sea revisable.
  Recuerda jueces y rdd siempre". The order is the one the handoff memory names: `B24` after `B31`.
- L2 — `J1`, two `PAIR` rounds before the first source write. Round 1 refuted the plan's own pattern: the tilde class
  inherited from `Users` admits digits and reddened 32 tracked lines (`~5.9.2`, `~400`, `~1m42s`), and it found the
  tree count was an MSYS artifact — `git grep -e '/home/'` answers 0 over a tree of ten on Git Bash. Round 2 accepted
  the letter-leading cure, refused the first version of the readers fix (importing `HOME` would leave the helpers
  seeing zero captures on POSIX), and named the `>` boundary a shell redirect needs. Contract frozen as
  `.judge/j1-b24/plan-v3.md` (`15371e32…`), 0 blockers after round 2.
- L3 — `T1`-`T4` implemented. `HOME` carries three leading forms with named groups; `HOME_SHAPED` is the renderer's
  reader and the two copies in `tests/migrate.test.js` and `tests/render-path.test.js` are imports; seventeen fixtures
  in three tests; the three live pages name the forms. Measured: 1141 to 1144 tests, goldens unchanged, packed set
  unchanged, the adopted pattern over 386 tracked text files gives 0 offences and no tilde capture, six mutations each with its blast radius, the module restored to the same `sha256`.
  **Two defects, recorded rather than excused**: the red was observed after the module was written (attributed against
  the previous module in a temp copy, but not test-first), and a scratch file was left at the root of the user
  profile, removed by the parent after printing its contents. The contract mispredicted two things and the
  measurements correct them: dropping the `/home` boundary does not redden the redirect case (removing a boundary can
  only add matches) and the `10 lines` sweep was a number taken at `main`, not on this branch.
- L4 — the gate refused the record itself twice, and both were mine: a registry row split across two physical lines,
  and a prose example naming an account (`acct`) where a placeholder belongs. `I-124` and `L28` carry the batch; the
  `B24` row and this section leave `odd/tasks/open-backlog.md`.
- L6 — the amendment that tried to correct the record was the third defect, and `J2` cost three rounds to say it.
  `319e2b5` rewrote `L3` and `L28` in place and replaced the `I-124` row, against `S5` and `AGENTS.md`; the rewrite
  is where four false numbers entered both documents and where `L3` lost the sentence naming the commit its counts
  were taken at. The correction is `L29` in `odd/tasks/open-backlog.md`, this entry, and `I-125`, which supersedes
  the row's counts by number. Re-measured at `319e2b5` with the gate's own instrument: deleting the `/home` branch
  reddens five fixtures in three failing tests; dropping the `~` boundary reddens **16 offences across 15 lines in 8
  files**; widening the tilde class **45 offences across 33 lines in 19 files**; the tree answers **86 hits** (78
  `Users`, 8 `/home`, 0 tilde) where 83 is `c40d147`'s.
  **`J2` closed in three rounds, and the cap is exceeded by the owner's instruction.** Round 1 was a `PAIR` and
  removed the declared `file:///` gap; round 2 was `A` alone after the owner cancelled `B`, and measured the four
  numbers false; round 3 was `B` alone on the body's `864ffd8a`, and refuted three sentences — the boundary described
  as a word start, `Two shapes` against three tracked regexes, and `L6`/`L29` announced before they existed. The
  instrument changed between rounds, which is why the evidence is wider than the count: this family holds two judged
  rounds per artifact, and the third is recorded here as the owner's decision rather than as a fact of the work.
  **Round 3's findings are measured, and two of them are holes the record now states**: the boundary is the set the
  class writes rather than a word start (`x|~<name>`, `x-~<name>` and `C:\~<name>` are not positions), `HOME_SHAPED`
  carries no boundary and is wider than both other regexes (`myhome/<name>`), and a home under a parent directory
  (`/var/home/<name>`, `/mnt/home/<name>`) reads green. The module's comment now enumerates the set it enforces,
  `docs/validation.md` states both holes, and the published body is `3d2b68af…` (sha256, 122 lines).
- L30 — the native review approved this batch with six non-blocking findings, and one of them was a sentence the
  batch itself introduced. Lineage `review-7bd267e9df0fd689`, three lenses (`risk`, `readability`, `reliability`),
  10 paths and 422 changed lines, `authority: burned`, `delivery: ordinary-repository-policy`. **`R2-001` (WARNING,
  `scripts/home-path.js:37`) is the one that is fixed here**: the module comment and `docs/validation.md` explained a
  backslash-spelled home by the boundary class alone, and a `\` in the set would not have closed it, because the
  marker the rule looks for is a forward-slash `/home` — both files now say so, and the body too. **`R2-002`**
  (WARNING, `docs/decisions.md:170`) is a count the row pinned to no commit: five fixtures offend at `1e004a7` and
  **six** at the head, the sixth being the `file:///` case `175bf41` added; the row stays as history and the count at
  the head is this entry's. **`R3-001`** (WARNING, `scripts/home-path.js:47`) names a trade-off this batch decided
  without stating: the `i` flag makes the `/home` alternative read `/Home/<name>` and `/HOME/<name>`, so a
  case-sensitive path whose first component is `Home` is refused as an account; scoping case-folding to the `Users`
  branch is a rule change and belongs to a batch, not to a correction. `R2-003` (SUGGESTION) notes the lookbehind
  duplicated across the `home` and `~` alternatives; `R2-004` (SUGGESTION) notes `docs/testing.md` documenting the
  boundary for the `home` marker only; `R3-002` (WARNING) names fixtures the boundary matrix does not carry — a colon
  boundary, the backslash marker, and the tilde branch after a shell redirect.
  **Five of the six stay open on purpose**, as the review itself instructs: none reopens this candidate and none is
  this pull request's correction. They are the next batch's work, and whether they become an issue is the owner's
  decision — this entry names them so that decision starts from evidence rather than from memory. The published body
  is `96e47e65…` (sha256, 127 lines); `L6` and `L29` name `3d2b68af…`, which is the body as it stood when they were
  written, before `R2-001` was fixed.
- L31 — the second native review approved the final range and left five advisories, and every one of them was
  measured before it became work. Lineage `review-783e30d6e979ea8e`, three lenses, 10 paths and 445 changed lines,
  `authority: burned`. **`R1-001` is the hole this batch declared**, restated rather than discovered: a home under
  a parent directory is still invisible, and `docs/validation.md` says so in the words a reader needs.
  **`R2-001` and `R3-001` are one new family**: the tilde branch shares the boundary class of the `home` marker,
  and that class carries `/`, so `path/~<name>/x` and `https://host/~<name>/repo` answer **1 offence** each at
  `07b6917` — and the baseline, with no tilde branch at all, answered nothing on either line. **`R3-001` of the first
  review is the same family one flag over**: the `i` flag makes the `/home` alternative read `/Home/<name>/x`,
  `/HOME/<name>/x` and `C:/Home/<name>/file.js` — **1 offence** each, measured the same way. **`R2-002` is a
  comment that groups two guards into one**: `RUNNER~1`, `1.0.0~rc1` and `~~struck~~` answer **0 hits** because the
  boundary never opens on them, not because the name does not start with a letter, and the sentence that lumps the
  two makes future blast-radius reasoning wrong. **`R2-003`** is `docs/testing.md` documenting the boundary for the
  `home` marker only, when the tilde alternative uses the same class. All five are `B34`, and none of them reopens
  this candidate.
- L32 — `B24` is closed, and the closeout is what a reader of the merge needs. Shipped as pull request `#688`,
  merged `2026-12-14T11:59:49Z` into `b3710781543852de6524e69becfc6f54660a19fd`, eight commits from `7d7b9c6`.
  **Every check terminal and green**: `ci` on Ubuntu and Windows for Node 22 and 24, `runtime-claims` on both,
  `pr-policy`, `drift`/`newest-tools`, and `test-macos`. **The macOS leg is the one that cost the most and taught
  the most**: its first run was `CANCELLED` after 15m02s without executing a single step — a runner that never
  picked the job up, cut by the job's own `timeout-minutes: 15` — and the record holds no disposition for a leg
  that never ran. Two things answered wrong on the way: `wait-for-ci.js` reported `passed` from the `drift` run of
  the same commit (`B33`, still open), and a re-run was the cure the record does not name but the only one that
  kept the gate intact. The job-level `cancelled` classification is a second, unnamed defect: `wait-for-ci.js:22`
  admits only `success`, `skipped` and `neutral`, so a job that never executed reads as a failure.
  **`S1`-`S6` met**, and `S5` was met twice: once broken by `319e2b5`, once repaired by `L6`, `L29` and `I-125`.
  `J2` closed in three rounds — a `PAIR`, then `A` alone, then `B` alone — with the third over this family's
  two-round cap by the owner's instruction and the instrument changed, which `L6` records rather than smooths.
  Two native reviews approved and burned: `review-7bd267e9df0fd689` with six advisories and
  `review-783e30d6e979ea8e` with five. One advisory was a false explanation this batch introduced and is fixed
  (`R2-001` of the first review); the rest are `L30` and `L31`, and `B34` is their row.
  **`J3` audits this record as a `SINGLE` audit, and its adjudication is appended in a later entry** — never in
  this one, because a frozen record cannot carry the verdict on itself.
- L34 — `J3` closed the batch over ten rows: nine confirmed, one refuted, and the tenth a class the judge added itself — and the refutation was a count. The audit
  was `SINGLE` (`jd-judge-a`) over `odd/tasks/home-path-families.md` at `ff16176` — blob `3c60e787`, sha256
  `82c62f6a`, 134 lines — with nine questions traced to the flow contract's sources plus a tenth it added and the
  enumeration had missed, *every quoted output*, which confirmed clean. **What won**: `Q2` and `Q9`, the same object.
  `L32` said "the rest are `L30` and `L31`, and `B34` is their row", and two of the first review's advisories had no
  row at all: its `R2-003`, the boundary lookbehind written twice — once per alternative — and its `R3-002`, a matrix
  that proves neither the colon the module calls a capture position, nor the backslash marker it calls none, nor a
  tilde after a shell redirect. `B34` carries both now, in its own paragraph and its success criterion, because they
  are what that row is about: the rule's shape and the cases that pin it. **What lost**: nothing else — the nine
  checks, the eight commits, the 445 lines, the `15m02s`, the two burn receipts and every `S#` reproduced, and the
  judge added the one class this record had left out. **The second correction is about the record's reach**: `L32`
  says the closeout is "what a reader of the merge needs" and does not say the merge does not carry it — `main` at
  `b371078` holds this record up to `L31`, and this entry and `B34` land in their own pull request, which is that
  reader's route to them. Both corrections are appended: the sentence `J3` refuted stays where it is, as the cost of
  writing it, and the backlog entry that counted the advisories as five is corrected by `L35`.
