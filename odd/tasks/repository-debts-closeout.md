# Repository debts closeout

Everything the repository declares pending, except the portfolio, closed so nothing is left half-measured: two
defects in maintainer tooling, one in the human report, three records that state something no longer true, one
page that counts its own evidence two ways, and the branch pile. Each unit below is admitted only because a command
run today shows the defect, and each names that command.

## Specs

**S1 — Scope.** Owner: «Todo, menos portfolio. Queremos saber que todo valga la pena. Queremos dejar todo pulido, si
sale algun problema extra, se abordará con su issue tambien. Todo debe quedar clean.» The portfolio keeps the owner's
standing rule — it is decided last, by him — and is not a row of this document.

**S2 — Nothing enters without a measurement.** A unit is a row of this document only if a command run at `5ee51c0`
shows the defect, and the row names that command. A plausible sentence about someone else's software, or a memory of
a defect, is not admission: this batch was scoped after two triages, and the triage already killed two candidates —
the field findings A and B of the 0.15.1 round are **closed**, by `#601` and `#602`, each with a test
(`tests/rules/exact-versions.test.js:876`, `tests/rules/no-bot-auto-merge.test.js:762`). They were going to be the
plan's release argument; they are not, and the plan says so instead of quietly dropping them.

**S3 — U1: `wait-for-ci` stops spending its budget on a query that cannot match** (#647). `scripts/wait-for-ci.js:240`
returns the argument unchanged when `git rev-parse` fails, so a merge commit that exists only on the remote is handed
to `gh run list --commit` in the abbreviated form the script's own comment (`:202-204`) says matches nothing.
Measured: 900 s of `no run for this commit yet`, exit 2, while run `47981845760` existed and had passed; and after a
`pull`, the same command on `5ee51c0` answered `passed` in 1m 07s. The fallback branch has **no test**
(`tests/wait-for-ci.test.js:138` covers only the resolved path). Requirement: a full 40-hex sha is accepted without
resolving, an unresolvable abbreviated one is refused with a named reason and the next step, and the existing
assertions at `:151-157` stay green. Worth it because the window it fails in is the one `AGENTS.md` names, right
after every merge.

**S4 — U2: the last shell string in the release tooling.** `scripts/review-stage.js:225` still runs
`execSync([command, ...args].join(' '))`, and the arguments that reach it are `['stage','list','--json']` (`:187`) and
`['stage','download', wanted]` (`:194`) inside a `cwd` the caller supplies. The id is guarded (`stageId`, `:181`); the
working directory is not, so a path containing a shell operator is interpolated into a command line. Measured: the
string is built at `:225` and nothing else validates `cwd`. Requirement: one npm resolution for both scripts —
`pack-guard` resolves `npm_execpath`, then the CLI bundled with the interpreter, then `PATH` — and no shell, with the
spawn behind a seam so the property is testable without the network. Worth it because this is the only remaining
sentence in `scripts/` where a path becomes command syntax, and the fix also removes the second npm resolver
`I-107`/`I-108` counted.

**S5 — U3: the report counts findings and calls them rules.** Measured at `5ee51c0` on a repository with two
unreadable workflows (`--preset baseline`, exit 1): the verdict reads `verdict  FAIL (threshold: error · 9 rules not
verified:`, the body prints `–  2 rules not verified: Package manager, Quarantine` and
`–  12 rules not verified: Pinned actions, Pinned actions, Bot auto-merge, Bot auto-merge, CI`, and the footer prints
`not verified  1 rule did not answer`. Three numbers for one question, and the block names one label per **finding**,
so one rule appears twice. `renderSkipped` (`src/lib/render-human.js:223`) counts `skipped` (findings) while
`verdictLine` (`:468-479`) counts distinct rule ids (`:715-719`) — the verdict was repaired by `e9251d1` and this
line was not. `docs/spec/report.md:242` covers "two or more skipped rules in one target" and not two skips of one
rule. Requirement: the block counts and names distinct rules, agreeing with the verdict, and the spec says so —
which makes this the batch's only packaged-surface change. Worth it because it is the first thing a reader sees and
it currently contradicts itself three ways.

**S6 — U4: three records state something no longer true.** Records are append-only, so each is cured by a dated
entry, never a rewrite. (a) `odd/tasks/gate-advisories-closeout.md:77` cites `npm()` at `:195-198`; the line is
`:223-226` today. (b) `odd/tasks/round-0.15.1-closeout.md:187` lists "Still open" items including J3, and `L12` in the
same document is J3's adjudication — the line contradicts the entry below it. (c) `odd/tasks/polish-closeout.md:65`
still shows `J3 | pending` with every `T*` row landed, so a checkpoint fired and never ran. Requirement: (a) and (b)
get one appended entry each naming the fact; (c) either runs that audit now or records, in one line, why it is
dropped — a checkpoint is never deleted to make a plan look finished.

**S7 — U5: `docs/validation.md` counts its clones two ways.** `:64` and `:198` say "the five clones"; `:124` says
"the ten clones under `M:/pruebas/real`", and `M:/pruebas/real` no longer exists. Requirement: one statement, and the
owner's decision on whether the page claims a measurement or declares a dated photo — the cheap and honest option
being the photo, dated, with the sha each row was taken at.

**S8 — U6: the branch pile.** `origin` carries **186 heads, 184 merged into `main`**, and two that are not
(`docs/didactic-guide`, `docs/spec-pin-step`). The keep-list is produced at execution, never from this document: the
two unmerged heads, plus the local branches whose records exist nowhere else (`docs/540-render-rebases`,
`docs/541-migrate-step` — both without an upstream). Requirement: a dry run lists every target first, the owner
approves that list, then the deletion runs scope by scope; nothing unmerged is touched. Worth it because a prune
that is never done is a prune whose next attempt cannot tell merged from unmerged.

**S9 — D1: no release unless U3 lands.** The packaged surface at `5ee51c0` is byte-identical to `v0.16.0` (83 files,
`410304 B` / `1032303 B`). U1, U2, U4, U5 and U6 live outside `files`; U3 does not. So the release decision is a
consequence of U3 alone, and it keeps the owner's rule: no tag, no staging, no ritual without his words.

**S10 — Not in this document, with the reason.** The portfolio's data file — the owner's standing rule, decided last
by him. The mutation campaign that `odd/tasks/open-task-ledger.md:46,60` defers — a feature with its own fixture
apparatus, not a debt, and folding it in would make this batch unreviewable. A judgement gate inside
`check-pr-policy` — the repository tried that and reverted it the same day (PR #619, reverted by #620): personal
discipline belongs in skills and in the maintainer's list, never in a rule a contributor cannot satisfy.

**S11 — Extras become issues.** Owner: «si sale algun problema extra, se abordará con su issue tambien.» A defect
found inside a unit but outside its `S#` is opened as its own issue and linked from the unit's Log entry; it is not
absorbed silently, and it is not allowed to grow the unit. Every pull request links an issue (`CONTRIBUTING.md`), so
each unit opens one from its own measured row before its branch exists — `T1` is `#647`, which already exists.

## Tasks

| ID | Spec | Work | Route | Commit |
| --- | --- | --- | --- | --- |
| T1 | S3 | `#647`: a full sha is accepted unresolved, an abbreviated unresolvable one is refused with a reason; the fallback branch gains its test; two commits, one PR | inline, test first | — |
| T2 | S4 | one npm resolution shared by `pack-guard` and `review-stage`, no shell, a seam the test can drive; one PR | inline, test first | — |
| T3 | S5 | the spec sentence first, in its own PR (`docs/spec/report.md` §10.3), then the block counting distinct rules; goldens regenerated; two PRs | inline, test first | — |
| T4 | S6 | three appended entries: the stale citation, the stale "still open", and the `polish-closeout` checkpoint run or dropped with its reason; one PR | inline, docs only | — |
| T5 | S7 | `docs/validation.md`: one number for the clones and the dated-photo declaration the owner picks; one PR | inline, docs only | — |
| T6 | S8 | the prune: dry-run list, owner approval, then deletion by scope; no PR | inline, owner-gated | — |
| T7 | S9 | the release decision, taken after T1–T5 land: `0.16.1` if T3 shipped a report change, nothing otherwise | owner's words | — |
| J1 | S1, S2 | this document judged blind, `PAIR`, before the first source write | `jd-judge-a` + `jd-judge-b` | — |
| J2 | S2 | each claim-bearing PR body judged blind before it opens — `SINGLE` where the PR is one work unit | `jd-judge-a`, `jd-judge-b` where the body carries several | — |
| J3 | S2 | closeout audit, `SINGLE`, once every `T*` row is `done` | `jd-judge-a` | — |

The table groups rows by kind, never by sequence: `J1` runs before `T1`; `J2` runs between each `T*` and its pull
request; `J3` after `T7`.

## Log

- L1 — owner: «he regresado, quiero que planeemos los pendientes, para delegar funky judge al plan y ver si está mal
  encaminado. Dime qué propones primero», then, on scope: «Todo, menos portfolio. Queremos saber que todo valga la
  pena. Queremos dejar todo pulido, si sale algun problema extra, se abordará con su issue tambien. Todo debe quedar
  clean. Por eso delega exploraciones para crear el plan, y luego jueces».
- L2 — triage, before writing: the field findings A and B are **closed** (`#601`, `#602`, both with tests), so the
  batch has no shipped-code argument except the skip block, which was found by measuring rather than by memory; the
  verdict-counter row of `next-release-backlog.md:321` is closed by `e9251d1` and its `Commit: —` is the untouched
  original; `RELEASE_NOTES.md` is absent and ignored; `origin` carries 184 merged heads against 2 unmerged.
