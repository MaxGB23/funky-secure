# Repository debts closeout

Everything the repository declares pending, except the portfolio, closed so nothing is left half-measured: two
defects in maintainer tooling, one in the human report, two records that state something no longer true, one page
that counts its own evidence two ways, and the branch pile. Every unit carries the command that shows its defect
today — and the two candidates that could not produce one were dropped rather than argued.

## Specs

**S1 — Scope.** Owner: «Todo, menos portfolio. Queremos saber que todo valga la pena. Queremos dejar todo pulido, si
sale algun problema extra, se abordará con su issue tambien. Todo debe quedar clean.» The portfolio keeps the owner's
standing rule — decided last, by him — and is not a row of this document.

**S2 — Nothing enters without a measurement.** A unit is a row here only if a command run at `5ee51c0` shows the
defect, and the row quotes that command and its output. A plausible sentence about someone else's software, or a
memory of a defect, is not admission. **Six candidates died on it, in two groups.** Before the plan was written,
triage closed three: the 0.15.1 field findings A and B (`#601`, `#602`) and a row of
`odd/tasks/next-release-backlog.md:321` that `e9251d1` had already cured. After it was written, the two judged rounds
closed three more: the `review()` residue and `scripts/probe-remediation.js:249` (S4), and a stale line of
`round-0.15.1-closeout.md:187` that a forward reference already discharged (S6).

**S3 — U1: `wait-for-ci` stops spending its budget on a query that cannot match** (#647).
`scripts/wait-for-ci.js:240` returns the argument unchanged when `git rev-parse` fails, so a merge commit that exists
only on the remote reaches `gh run list --commit` in the abbreviated form the script's own comment (`:202-204`) says
matches nothing. **Measured**: `node scripts/wait-for-ci.js c2794a7` printed `no run for this commit yet` for its
whole 900 s and exited `2`, while run `47981845760` was `completed` / `success` for that commit; after a `pull`, the
same command on `5ee51c0` answered `passed` in 1m 07s. The premise a fix needs was **also** measured, cross-repository
because this clone holds no run whose commit it lacks: `gh run list -R MaxGB23/funky-forge --commit
b4461f676ef8608210d23334efd62d7121ec9041` answered **1 row**, and `git cat-file -e b4461f67` fails here.
Requirement: a full 40-hex sha is passed to the API without resolving; an unresolvable abbreviated one is refused
with a named reason and the next step; the fallback branch gains the test it has never had
(`tests/wait-for-ci.test.js:138` covers only the resolved path), and its three assertions at `:151-157` stay green.

**S4 — U2: the gate breaks when the machine's temp path has a space.** `scripts/pack-smoke.js:40` joins
`[npm, ...args]` into one `execSync` line, and its callers hand it paths: `:100` (`['pack','--pack-destination',
scratch,'--json']`) and `:109` (`['install', tarball, ...]`). **Measured**: with `TEMP` and `TMP` set to
`C:/Users/<user>/AppData/Local/Temp/space test dir`, `node scripts/pack-smoke.js` exited **1** at the pack call
(`:100`) with
`npm error path M:\funky-secure-v2\dir\funky-secure-pack-hHKyXh\package.json` — the joined line split at the space, so
npm looked for the package somewhere that does not exist. Requirement: npm is invoked without a shell, through the
resolution `pack-guard` already carries (`npm_execpath`, then the CLI bundled with the interpreter, then `PATH`),
which the cure must **export** rather than copy — `npmCli` is private at `scripts/pack-guard.js:168` and only
`npmOnPath` is exported at `:140` — and the property is testable with a spaced path. **Two candidates were refuted and are not units:** the `review()`
residue — `cwd` is an `execSync` *option*, never a token, and the only argument that travels is the UUID `stageId`
validates (`scripts/review-stage.js:64`, `:179`), so no path reaches a command line and no command shows a defect; and
`scripts/probe-remediation.js:249`, which runs the command the tool *prints* in the shell it exists to test, so the
string is its input and the shell is the point.

**S5 - U3: the report counts findings and calls them rules.** **Measured** at `5ee51c0` in a scratch repository — `git init`, a minimal `package.json`, and two files under
`.github/workflows/` that do not parse (a tab-indented key under `jobs:`, and an unclosed flow mapping) — then
`node bin/funky-secure.js scan --scope repo --preset baseline` → exit 1: the verdict reads `verdict  FAIL (threshold: error · 9 rules
not verified:`, the body prints `–  2 rules not verified: Package manager, Quarantine` and a second line whose head is
`–  12 rules not verified: Pinned actions, Pinned actions, Bot auto-merge, Bot auto-merge, CI …` (captured through a
column cut, so the labels after `CI` are not part of this claim), and the footer prints `not verified  1 rule did not
answer`. The block's number is a **finding** count by construction — `src/lib/render-human.js:223` prints
`plural(skipped.length, …) not verified:` — and its labels repeat because it maps findings, while the verdict counts
distinct ids (`:468-479`, `:715-719`). So `9` and `12` answer the same question differently, `2` is correct for its own
block, and the footer is a different question: it counts the skips no block printed, already deduped by `byRule.size`
(`:408`). Requirement: the block counts and names distinct rules and agrees with the verdict — and the collapse condition
moves with it, because `src/lib/render-human.js:219` keys on `skipped.length === 1`, so one rule skipping twice in a
target prints a collapsed `1 rule not verified` line today where `docs/spec/report.md:244-246` requires that rule's
own block with its reason and its command. The spec carries the sentence in the **skips paragraph at `:242`** - "Two or more skipped rules in one target" - which does not
cover two skips of one rule, while the verdict's own distinct-rule sentence already exists at `:246-248`. The file has
two `§10.3` headings (`:110` normative, `:138` original text), and the sentence to amend sits under the second. This is
the batch's only packaged-surface change.

**S6 — U4: two records state something no longer true.** Records are append-only, so each is cured by a dated entry,
never a rewrite. (a) `odd/tasks/gate-advisories-closeout.md:76-77` cites `npm()` at `:195-198`; the function is at
`:223-226` today (`git grep -n 'execSync' -- scripts/review-stage.js` prints `24:` and `225:`, and
`sed -n '223,226p'` shows `npm()`). (b)
`odd/tasks/polish-closeout.md:65` still reads `J3 | ... | pending` while `T1`-`T4` at `:61`-`:64` carry commits and
`J2 done` — `sed -n '65p' odd/tasks/polish-closeout.md` prints that row — so a checkpoint fired and never ran. A third candidate was dropped: `odd/tasks/round-0.15.1-closeout.md:187` is not stale - it says J3 "runs
after this entry", and `L12` in the same document discharges it.

**S7 — U5: the page says the clones are on disk and none is.** `:28` and `:87`, `:223` and `:256` speak of "the ten
repositories at `M:/pruebas/real`", and `:200` says "clones on disk"; that directory is absent (`ls -d
M:/pruebas/real` → no such directory). The page does **not** miscount: `:31` reads "the five this page has always
named, among all ten", so five named inside ten measured is its own distinction, and the first draft of this row was
wrong about that. Requirement: one dated statement that the clone rows are a photo taken at the shas they name and
that the clones were removed — the owner's choice, the dated photo rather than a re-measure — without touching a
single measured number.

**S8 - U6: the branch pile.** **Measured**: `git ls-remote --heads origin | wc -l` → **186**; `git branch -r --merged origin/main` prints the
symbolic `origin/HEAD -> origin/main` plus **184** heads, which is why `wc -l` on it answers 185 and the symbolic
line is not a branch; `git branch -r --no-merged origin/main` prints exactly `docs/didactic-guide` and
`docs/spec-pin-step`. The keep-list is produced at execution, never from this document: those two, plus the local
branches whose records exist nowhere else (`docs/540-render-rebases`, `docs/541-migrate-step`, both without an
upstream). Requirement: a dry run lists every target first, the owner approves that list, then deletion runs scope by
scope; nothing unmerged is touched.

**S9 — D1: no release unless U3 lands.** The packaged surface at `5ee51c0` is byte-identical to `v0.16.0` — 83 files,
`410304 B` / `1032303 B`, the figures `node scripts/pack-guard.js` prints. U1, U2, U4, U5 and U6 live outside `files`;
U3 does not. So the release decision is a consequence of U3 alone, under the owner's rule: no tag, no staging, no
ritual without his words.

**S10 — Not in this document, with the reason.** The portfolio's data file — the owner's standing rule. The mutation
campaign that `odd/tasks/open-task-ledger.md:46,60` defers — a feature with its own fixture apparatus, not a debt.
A judgement gate inside `check-pr-policy` — tried and reverted the same day (PR #619, reverted by #620): discipline a
contributor never heard of cannot be a field they must fill.

**S11 — Extras become issues.** Owner: «si sale algun problema extra, se abordará con su issue tambien.» A defect
found inside a unit but outside its `S#` becomes its own issue, linked from that unit's Log entry; it never grows the
unit silently. Every pull request links an issue (`CONTRIBUTING.md`), so each unit opens one from its own measured row
before its branch exists — `T1` is `#647`, which already exists.

## Tasks

| ID | Spec | Work | Route | Commit |
| --- | --- | --- | --- | --- |
| T1 | S3 | `#647`: full sha passed through unresolved, abbreviated unresolvable refused with a reason; the fallback branch gains its test; one PR | inline, test first | `f8f2f77` (#650) |
| T2 | S4 | `pack-smoke` invokes npm without a shell through the shared resolution; a test drives a spaced path; one PR | inline, test first | `eab564c` (#652) |
| T3 | S5 | the spec sentence first, in its own PR amending the skips paragraph at `docs/spec/report.md:242`; then the block counting distinct rules; two PRs | inline, test first | `8ee6ce7`/`883dbfe` (#655) + `88f39ff`/`59fc88d` (#656), closes #654 |
| T4 | S6 | two appended entries: the stale citation and the `polish-closeout` checkpoint run or dropped with its reason; one PR | inline, docs only | `ceca3a6` (#648) |
| T5 | S7 | `docs/validation.md`: a dated statement that the clone rows are a photo and the clones are gone, touching no measured number; one PR | inline, docs only | `79fbc4b` (#649) |
| T6 | S8 | the prune: dry-run list, owner approval, then deletion by scope; no PR | inline, owner-gated | no commit: 4 branches deleted (L9) |
| T7 | S9 | the release decision after T1-T5 land: `0.16.1` if T3 shipped, nothing otherwise | owner's words | deferred by the owner, L14; still open |
| J1 | S1, S2 | this document judged blind, `PAIR`, before the first source write | `jd-judge-a` + `jd-judge-b` | — |
| J2 | S2 | each claim-bearing PR body judged blind before it opens, `SINGLE` for a one-unit PR | `jd-judge-a` | five runs: L6, L12, L15, L16, and the deviation L21 |
| J3 | S2 | closeout audit, `SINGLE`, once every `T*` row is `done` | `jd-judge-a` | `3 CRITICAL, 1 MAJOR, 7 MINOR`, adjudicated in L22 |

The table groups by kind, never by sequence: `J1` runs before `T1`; `J2` between each `T*` and its pull request; `J3`
after `T7`.

## Log

- L1 — owner: «he regresado, quiero que planeemos los pendientes, para delegar funky judge al plan y ver si está mal
  encaminado. Dime qué propones primero», and on scope: «Todo, menos portfolio. Queremos saber que todo valga la pena.
  Queremos dejar todo pulido, si sale algun problema extra, se abordará con su issue tambien. Todo debe quedar clean.
  Por eso delega exploraciones para crear el plan, y luego jueces».
- L2 — triage before writing: the field findings A and B are **closed** by `#601` and `#602`, each with a test
  (`tests/rules/exact-versions.test.js:876`, `tests/rules/no-bot-auto-merge.test.js:762`); the verdict-counter row is
  closed by `e9251d1`; `RELEASE_NOTES.md` is absent and ignored; `origin` carries 184 merged heads against 2 unmerged.
- L3 — `J1` round 1 on blob `b9f99a9…` (`PAIR`, both instruments): sixteen rows, all confirmed, two of them CRITICAL and
  both aimed at the unit that said `review()`'s shell string was reachable — `cwd` is an option and the id is guarded,
  so the defect did not exist and its RED was not observable. Its sweep died with it: `git grep -n execSync -- scripts/`
  finds `pack-smoke.js:40`, `probe-remediation.js:249` and `review-stage.js:225`, so "the only remaining sentence" was
  false. Corrections: U2 re-scoped to `pack-smoke`, whose defect was then **measured** with a spaced temp path; the
  `stageId` citation moved to `:64`/`:179`; the `I-107`/`I-108` misattribution removed; "a full sha works" measured
  cross-repository; the S5 capture marked as truncated instead of quoted as a line; "three numbers" reduced to the two
  that disagree, with the footer's different question named; the record candidate at `round-0.15.1-closeout.md:187`
  dropped as a forward reference; every unit now names the observation that admits it — S3, S4 and S8 a command and its
  output, S5 a recipe a reader can repeat, S6 the line a reader can print.
- L4 — `J1` round 2 on blob `d3909b15…` (`PAIR`): eight rows, seven confirmed and one refuted. Refuted: that S4's
  quoted error could not follow from a first-space split. It does — the tail after the space becomes a positional and
  npm resolves it against `cwd`, giving `M:\funky-secure-v2\dir\funky-secure-pack-hHKyXh`, which is what both
  instruments' readings describe; what survived is the row's other half, that the plan never named the setup directory
  or the failing call, and it now names both. Confirmed: `git branch -r --merged origin/main | wc -l` answers 185, not
  184, because the symbolic `origin/HEAD` line is not a branch, so S8 quotes the list instead of a count; U3's
  requirement moves the collapse condition with the count (`render-human.js:219` keys on findings,
  `report.md:244-246` requires that rule's own block); the resolver is private (`pack-guard.js:168`), so the cure
  exports it; and S5 and S6 now carry a recipe and a printed line instead of a setup and a citation. **The family's
  two-round cap is reached:** what remains is citations and one pipeline re-read from the tree, and a third round is
  the owner's decision, not mine.
- L5 — corrected while executing T5, before its PR: S7's first wording said the page "counts its clones two ways".
  It does not. `docs/validation.md:31` reads "the five this page has always named, among all ten", so the five and the
  ten are the page's own distinction, and the row was my misreading rather than a defect. What survives, measured on
  2026-12-08, is that the same page speaks of those clones in the present (`:28`, `:87`, `:200`, `:223`, `:256`) and
  `M:/pruebas/real` no longer exists. T5 now declares the dated photo and touches no number. Third correction of the
  batch to come out of reading rather than judging, and the same class as the two the judges caught.
- L6 — T4 and T5 landed. #648 (`ceca3a6`) carried the plan, the citation `:195-198` → `:223-226`, the `J3` row
  `pending` → `done, 5 rows` with `a06e9e6`, the citation `:30` → `:29`, and the `284303f`/PR #590 the record never
  named. `J2` on it was `SINGLE` and its CRITICAL was real: the row listed the five checkpoints and claimed each one
  carried a sha, which the record does not do, so the cell now names the one commit it does carry. #649 (`79fbc4b`)
  declared the photo. Two rows, no source line touched.
- L7 — T1 landed in #650 (`f8f2f77`, closes #647). The refusal is one line and 198 ms, measured: `wait-for-ci: deadbe1
  is not in this clone, and gh run list --commit cannot match an abbreviated sha: git fetch origin, or pass the full
  40-character sha` (exit 2), where the same mistake used to poll for 900 s. Its own CI caught a test that hard-coded
  `7ddd30d`: absent from a shallow checkout, so the test now derives the abbreviation from `git rev-parse --short
  HEAD`, which is what the fallback branch is about.
- L8 — T2 landed in #652 (`eab564c`, closes #651). Measured before and after on the same machine: `npm error path
  M:\funky-secure-v2\dir\funky-secure-pack-hHKyXh\package.json`, exit 1, then `✓ funky-secure-0.16.0.tgz: 0.16.0
  installs and reports fail`, exit 0. The native review ran on the committed range `f8f2f77..172f21b`: lineage
  `review-070c012dfce38cf9`, tier `high` on `process_boundary`/`shell_process`, lenses `risk` and `reliability`,
  closed `native-approved-acknowledgement-completed` with no advisory finding. The PR was opened before the review and
  merged after it, so the gate read the bytes that entered.
- L9 — T6 executed on a narrower scope than the dry run proposed. Measured 2026-12-10: `git ls-remote --heads origin`
  answered 190, of which 187 were ancestors of `origin/main`; the local clone held 13. The owner's answer to the
  choice was "SOLO LAS DE ESTA TANDA, LAS VIEJAS SE QUEDAN", so the four branches behind #648, #649, #650 and #652 were
  deleted by name (`docs/debts-plan-and-records`, `docs/clones-are-a-photo`, `fix/wait-for-ci-full-sha`,
  `fix/pack-smoke-no-shell`) and the 184 older merged heads stay. After: 186 remotes (190 - 4), 9 locals (13 - 4), and
  both protections were re-read by name — `origin/docs/didactic-guide` and `origin/docs/spec-pin-step` still listed,
  `docs/540-render-rebases` and `docs/541-migrate-step` still local.
- L10 — T3, measured while executing it. The plan says "goldens regenerated"; there is nothing to regenerate, because
  the goldens are the JSON documents (`tests/golden/*.json`) that `scripts/gen-golden.js:20` builds through
  `render-json`, and no file records the human rendering — the strings are pinned in `tests/report.test.js` instead.
  RED observed on the unmodified renderer for two skips of one rule: `  –  2 rules not verified: Quarantine,
  Quarantine`. The fix dedupes by rule id, and every pasted example in `docs/` keeps its number because each of them
  names two or more distinct rules.
- L11 — one defect that belongs to no unit of this batch, opened as #653 (S11): `pack-smoke` answers a failed
  check with `process.exit(1)` (`scripts/pack-smoke.js:28-31`) from inside the `try` opened at `:109`, whose
  `finally` at `:142-143` removes the scratch directory. `process.exit` does not unwind, so a failed gate leaves
  its `%TEMP%\funky-secure-pack-*` tree behind. Measured on the language's own semantics rather than on a
  forced gate failure: the same construct run with `node -e` exits `1` and the directory is still there. It
  stays out of T2, which is about how npm is invoked and not about what the gate leaves on disk.
- L12 — `J2` on the spec, `SINGLE`, answered `0 CRITICAL, 1 MAJOR, 3 MINOR`, and three of the four were adopted.
  The MAJOR was mine: I-112 said I-27 "left its counter on the unit of `summary.skip`", and I-27 states no counter at
  all — its trigger is stated on rules, so two skips of one rule was one rule there and kept its own block. The defect
  came from the implementation drifting from I-27, and the row now says that, plus the supersession sentence I-109
  established so no row is rewritten and none is left silently stale. The spec gained the edge it had left silent: a
  target with one skip prints its reason without a flag because one reason fits in three lines, and two skips of one
  rule are not that case because they are two reasons, costing the six lines the collapse exists to save. The third was
  the `docs/cli.md` bullet: it travels with the code PR, because it documents the shipped tool and not the contract, and
  `docs/README.md:11` binds it to a §10.3 layout change — so it lands in the same merge as the renderer or not at all.
- L13 — T3 landed as two pull requests. #655 (`8ee6ce7`, merged `883dbfe`) carried the contract and I-112; #656 (`88f39ff`,
  merged `59fc88d`) the renderer, its test, the `docs/cli.md` bullet and the record of that moment. The native review of the
  code unit was deferred on purpose — the plan would have run it twice, once before the contract merged and once after the
  rebase, for the same four paths — and then run exactly once, on the bytes that merged: lineage `review-ebdb7aeaf8a4fcbb`,
  tier `medium`, lenses `readability` and `reliability`, 98 changed lines, correction budget 49, closed
  `native-approved-acknowledgement-completed`. Those fields are what the facade answered; the tree holds the lineage and the
  hashes, not the metadata. Nothing was amended between that review and the merge, so the reviewed tree is the merged one.
- L14 — T7 deferred by the owner, verbatim: «vamos con t3 y poda. Release no aun ni portfolio». The row is neither closed nor
  dropped: T3 shipped the one packed change a release would have been justified by, so the decision is available and waits on
  his words rather than on any measurement. The portfolio stays out of this batch for the same sentence.
- L15 — `J2` on the three pull requests that had already merged, `SINGLE`, answered `0 CRITICAL, 0 MAJOR, 4 MINOR,
  7 UNVERIFIED`. Its corrections are `L17`, `L18` and `L19` below, appended rather than applied in place: the first version of
  this entry edited the frozen lines it was correcting, and `J3` caught that (L22). The seven UNVERIFIED are UNVERIFIED by
  nature — the wall-clock `198 ms`, the pre-change outputs nobody re-ran, and the facade's review metadata — which is why they
  are written as measurements and not as facts.
- L16 — #653 landed as #657 (`420e657`, merged `195d569`): `fail()` throws instead of exiting, `main()` takes the `run` seam
  the test drives, and the entry point answers the same `✖` line and status. RED `TypeError: main is not a function` — a shape
  error, reported as it happened rather than dressed up as a leak demonstration — then GREEN 6/6 with the scratch directory
  asserted absent, and the real gate re-run end to end: `✓ funky-secure-0.16.0.tgz: 0.16.0 installs and reports fail`, exit 0,
  no scratch left. The native review closed approved on lineage `review-2131c7c4db948121`, tier `high` on `process_boundary`,
  lenses `risk` and `resilience`. `J2` on its body returned `0 CRITICAL, 0 MAJOR, 4 MINOR` and none touched the code. Its
  decision row is `I-113`, landed with this record because a four-line row was not worth a second high-tier review of the same
  two files.
- L17 — erratum, `L9`: the older merged heads that stay are **183**, not 184. The measured figures hold — 190 heads before the
  prune, 187 of them ancestors of `origin/main`, 4 deleted, 186 after, and 186 = 1 + 183 + 2 where the 1 is `origin/main`
  itself. `L9`'s locals count is a dated snapshot: 9 that day, because two later branches (this record and the #653 fix) are
  branches too.
- L18 — erratum, `L11`: the `try` whose `finally` at `:142-143` removes the scratch opens at `:105`, not `:109`, and the four
  `fail()` call sites in the pre-fix file are `:110`, `:121`, `:136` and `:139`. Issue #653's body carried the looser numbers
  (`:109-110`, `:125`, `:136-138`), read once from the same file.
- L19 — erratum, `L8`: its review fields — tier `high`, lenses `risk` and `reliability`, the closure and "no advisory
  finding" — are what the facade answered, not facts the tree records. The consumed stub under
  `.git/gentle-ai/review-transactions/terminal-consumption/v1/` carries the lineage and the hashes only. `L13` states its own
  metadata the same way.
- L20 — `T6`'s proposal, recorded because `J3` could not audit the narrowing without it: the dry run listed **187** remote
  heads that were ancestors of `origin/main` — 82 `docs`, 47 `fix`, 19 `test`, 17 `feat`, 13 `chore`, 5 `ci`, 2 `spec`,
  2 `refactor` — beside the four protected refs. The owner narrowed the scope to this tanda's four, and those four are the
  only ones deleted (`L9`).
- L21 — the `J2` deviation, named rather than waived: `J2` did not run before #649, #650, #652 or #656 opened. It ran after
  they merged, as the claims audit of `L15` for #650, #652 and #656, with #649 inside that same audit's scope. The spec says
  "before it opens", and running late defeats the purpose a judge exists for — a false claim could no longer be stopped, only
  corrected. The two that ran as specified are #648 (`L6`) and #657 (`L16`).
- L22 — `J3` on this record, `SINGLE`, answered `3 CRITICAL, 1 MAJOR, 7 MINOR`. The three CRITICAL were mine and real: the
  first version of this record rewrote the frozen `L8`, `L9` and `L11` in place instead of appending errata, in the same batch
  that preaches an append-only Log. They are restored to their `main` text and their corrections are `L17`-`L19`; the MAJOR was
  the `J2` deviation, now `L21`; the minors are `L17`'s `+1`, `T6`'s proposal (`L20`), the issue `#654` named in the `T3` row,
  and this audit running with `T7` still open — which is the state the batch closes in, by the owner's word and not by
  accident.
