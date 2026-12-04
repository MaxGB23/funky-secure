<!-- mirror: funky-secure/round-0151-closeout/tasks -->

# Round 0.15.1 closeout

The two items the owner's field round of `funky-secure@0.15.1` left open, each becoming an issue and a fix,
judged blind before the first source write. The third candidate — the nested `start` finding — was retired in
the J1 round below, with the fact that decided it. The portfolio's data file is out of scope (S6).

## Specs

**S1 — Scope.** Owner: "hay que solucionar todo lo que requiera issue".

**S2 — Judges.** Owner: "Apoyate de funky judge con sus J[n] en odd" · "siempre jueces para planes, afirmaciones, etc, son aliados".

**S3 — One issue per defect.** Owner: "Cada que aparezca algo que requiera su issue, arreglaglo".

**S4 — The record is the memory.** Owner: "marcarlo en tareas odd hace que no se pierda la intencion de la skill por el famoso lost in the middle".

**S5 — Pace.** Owner: "ejecuta seguido, sin preguntar, solo lo critico. SI hay algo que puedes responder acorde a la filosofia del proyecto, no hace falta parar a preguntar".

**S6 — Out of scope.** Owner: "el portfolio para el final se deja, siempre".

## Premises measured before this plan

Every line was read or run for this document.

- **A — the dead route.** `src/rules/exact-versions.js:491` prints
  `pnpm install --lockfile-only && funky-secure scan --only exact-versions` whenever `version` is not a
  string. With `patchedDependencies` the reader refuses the shape (`src/lib/lockfile.js:613`), `parsed` stays
  `null` (`exact-versions.js:658-661`), and the loop cannot close: the round ran the printed line and got the
  same two warnings with `git status` empty.
- **A — what the contract decides.** `docs/spec/rules.md:223` (R5 Remediation) says "one command per finding,
  **with the version the lockfile records** (S4)". With the comparison skipped no version was recorded, so a
  command naming the resolve step is not the command that sentence describes. The record never decides this
  sub-case: `unsupported-lockfile-shape` appears once (`:202`) as the shape of the skip, and no sentence says
  what a finding prints when the skip removed the record. The resolve-first clause exists only in the rule's
  own `remediation` text and in the pages that repeat it.
- **A — the route is taught, and it is right where it is taught.** `docs/learn/commands/pin.md:46-49` names the
  install-first route for "a range the lockfile never recorded", and `docs/cli.md:602-604` names it for the
  desync `pin` creates. Both cases have a readable lockfile, so both are true as written; neither says the route
  needs one.
- **B — the duplicate.** `src/rules/no-bot-auto-merge.js:213-221` sets
  `message: 'automated updates configured (…); ' + MERGE_RULE` and `remediation: { kind: 'manual', command: MERGE_RULE }`,
  so the human line prints the same sentence twice. The record's R9 says "**Remediation:** none automatic. The
  message states the rule" (`docs/spec/rules.md:390-391`): the message carries it, and the remediation does not.
  What the report contract binds is the other direction: `docs/spec/report.md:225-226` requires every `fail`
  finding to carry a remediation, and `docs/decisions.md:64` (I-20) reserves `{ kind: 'none' }` for `pass` and
  `skip`. A `fail` finding therefore keeps `kind: 'manual'` and a command; what is wrong is that the command is
  the message's own tail.
- **B — `fix none` is not normative for `kind`.** R6 is headed `fix none` (`:287`) and its own Remediation
  prescribes `git rm --cached <path>` (manual, `:299`), which `src/rules/env-not-tracked.js:105` emits as
  `kind: 'manual'`. So the classification in the heading does not bind `remediation.kind`; what makes B a defect
  is the duplication and the record's own Remediation sentence, not the heading.
- **C — the path runs, and it leaves the reader's project outside.** Two runs for this document. The first
  (`%TEMP%/fs-d3-*`) printed the 7 steps rooted at the ancestor: `1 pnpm -C .. init`, `2 funky-secure init
  --apply plan the 2 writes`, `3 git add ../pnpm-workspace.yaml ../.gitignore && git commit …`, `4 pnpm -C ..
  add …`, `5`/`6` the commits of `../package.json` and `../pnpm-lock.yaml`, `7 funky-secure scan --preset
  starter`. `src/commands/start.js:320-323` prints `pnpm -C .. init` exactly because the root has no manifest
  (`-C` appears because `pnpmDirFlag` prints it only when the cwd is below the root, which is this state), so
  **step 1 creates the manifest steps 4–6 name** — the claim that those steps cannot run was false, and the
  `pin` refusal I had first recorded came from my own probe running `pin` before step 1.
- **C — followed whole, on pnpm 12.26.0.** The second run (`%TEMP%/fs-d3full-*`) executed all seven steps where
  the reader pastes them, with `<your first dependency>` substituted by the placeholder's own instruction
  (`pnpm -C .. add is-odd@3.0.1`): every step exited `0`, the tree ended with 3 commits, and
  `scan --preset starter` exited `0`. So the path is followable, the escalation and the whole-tree stage are
  specified (`docs/spec/commands.md:300-320`), and two of the field finding's three claims are retired.
- **C — what survives, measured.** `git status --porcelain` ended with exactly one entry, `?? project/`, and the
  final scan's importer section read `all 1 rule pass` while the manifest one level down declared
  `is-odd: ^3.0.0`. The plan made the ancestor the workspace root and never covered the directory it was asked
  from: that manifest is not an importer, its floating range is never reported, `pin` never sees it, and the
  closing `scan` prints PASS. The reader follows a green path and their own project was never audited. The
  record's "the plan describes the same project" (`docs/spec/commands.md:300-320`) does not reach this state,
  because the cwd's project is not the root's project.

## Tasks

| ID | S# | Route | Work | Acceptance | Commit |
|---|---|---|---|---|---|
| T1 | S1 S3 | worker | The record: one RFC under `rfcs/`, draft, amending three sections — R5's remediation when the comparison was skipped, R9's remediation duplicating the message, §11.7's subject when the directory the plan was asked from is not covered | The RFC proposes the three amendment rows in its own body; the amendments table gains them only on acceptance, because `tests/drift.test.js:356-357` fails on a row whose status is still `draft`; each section states the behaviour in one sentence; suite green | — |
| T2 | S1 S3 | inline | The three `docs/spec/` sentences, landed after the record is accepted | `tests/drift.test.js` green through the amendments table; `tests/docs-contract.test.js:355` green; suite green | — |
| T3 | S1 S3 | worker | Finding A: the floating range whose version could not be read names that fact and prints the manifest edit, never the resolve route | RED first in `tests/rules/exact-versions.test.js`: `patchedDependencies` plus a floating range, asserting no `pnpm install` in the remediation; the rule page and the `remediation` description move with it; suite green | — |
| T4 | S1 S3 | worker | Finding B: the remediation stops repeating the message's tail, and keeps a command because the finding is a `fail` (`report.md:225-226`, I-20) | RED first in `tests/rules/no-bot-auto-merge.test.js`, asserted on the rule's own findings because no golden carries `bot-config-present`; `kind` stays `manual`; suite green | — |
| T5 | S1 S3 | worker | Finding C: `start` says when the directory it was asked from carries a manifest the workspace it plans does not cover | RED first in `tests/start.test.js`, and the exact-`stepLines` assertion at `:1301-1320` moves with the new line; the line names the directory and nothing else in the plan changes; suite green | — |
| T6 | S1 S3 | inline | The two pages say what the resolve route needs | `docs/learn/commands/pin.md:46-49` keeps its install-first case and gains the condition; `docs/cli.md:602-604` keeps the post-write re-record, which is the opposite direction and stays as it is; suite green | — |
| T7 | S3 S4 | inline | Records: `docs/decisions.md` entries, the partial retirement of the nested-`start` finding, and this document's commit column | The retirement quotes both runs and `start.js:320-323`; the surviving defect is the one T5 fixes; every commit named | — |
| J1 | S2 | funky-judge `PAIR` | Blind round over this plan, `references/before-code.md`, two rounds in the cap | Two verdicts per round; adjudication below | round 1 done |
| J2 | S2 | funky-judge `PAIR` | Blind round over each claim-bearing commit's message and PR body | Two verdicts per round; adjudication beside the claim | — |
| J3 | S2 | funky-judge `SINGLE` (`jd-judge-a`, the instrument that row names) | Closing audit of T1–T7 | One verdict; every S# accounted for | — |

## Log

**L1.** Owner: "revisa la ultima memoria de este proyecto, quiero saber qué queda pendiente, ya que tengo una ronda lanzada de testeos reales"

**L2.** Owner: "Memoria actualizada: #1823 (veredictos 0.15.1) y #1822 (procedimiento: harness bash, aislamiento por proceso hijo, regla de borrado). Esto guardó mi agente, el portfolio para el final se deja, siempre."

**L3.** Owner: "has leido M:/pruebas/funky-secure-report/ronda-0.15.1.md?" — read whole (761 lines, 29,734 bytes); its §12 retires eight candidates and §13 declares four coverage gaps.

**L4.** Owner: "hay que solucionar todo lo que requiera issue. Apoyate de funky judge con sus J[n] en odd. Cada que aparezca algo que requiera su issue, arreglaglo, siempre jueces para planes, afirmaciones, etc, son aliados, marcarlo en tareas odd hace que no se pierda la intencion de la skill por el famoso lost in the middle, comencemos"

**L5.** Owner: "ejecuta seguido, sin preguntar, solo lo critico. SI hay algo que puedes responder acorde a la filosofia del proyecto, no hace falta parar a preguntar"

**L6.** First draft of this document, frozen at `a9cba66`, blob
`05a92890eb2c7115ae5971cba39885bac476acf8` (`git rev-parse HEAD:odd/tasks/round-0.15.1-closeout.md`), sha256
`1abd75dde95ddea3801ec112b34dce952b0f2639bd1805fdd7a361fa027e057a` (`sha256sum`), 88 lines.

**L7 — J1 round 1 adjudication (13 questions, judges `jd-judge-a` = deepseek-v4.1-flash and `jd-judge-b` = muse-spark-1.3-contributor, 5 and 4 rows).**

- **Won by the judges, JD-A-001 · JD-B-001 · JD-B-002.** "No other rule with a `fix none` heading emits a command" was false. Fact: `docs/spec/rules.md:299` prescribes a manual `git rm --cached` under the `fix none` heading at `:287`, and `src/rules/env-not-tracked.js:105` emits it. T2's basis is rewritten to the duplication and the record's own Remediation sentence.
- **Won by the judges, JD-A-002.** "Steps 4–6 name a manifest no step creates" was false. Fact: `src/commands/start.js:320-323` prints `pnpm -C .. init` when the root has no manifest, and the captured run prints it as step 1. T3 is dropped and the finding is retired in T4.
- **Partially won, JD-A-003.** "The resolve-first route lives only in the rule description" was false: `docs/learn/commands/pin.md:46-49` and `docs/cli.md:602-604` teach it, each for a case where a readable lockfile exists. Premise A corrected; T3 (pages) added, because the route now has a named condition.
- **Won by the judges, JD-A-004 · JD-B-004.** "No test reads `docs/spec/`" was false: `tests/docs-contract.test.js:355` and `:289`, `tests/drift.test.js:361-382`. The obligation lands on the corrected plan as a claim: no `docs/spec/` edit is needed, so the drift gate and its amendments table stay untouched.
- **Won by the judges, JD-B-003.** The absence sweep was degenerate: one pattern that is not the concept's own words. Re-run with them, `unsupported-lockfile-shape` is at `docs/spec/rules.md:202` and `recorded version` at `:198` and `:234`; what survives is narrower and is what premise A now states.
- **Lost, JD-A-005.** The `§7.5` citation was the external report's numbering; moot once T3 was dropped, and the lesson is applied: every task cites in-repo tests.

**L8 — the run that changed the adjudication back.** JD-A-002 refuted "steps 4–6 cannot run", correctly. Running
all seven steps where the reader pastes them (`%TEMP%/fs-d3full-*`, pnpm 12.26.0) gave exit `0` at each of the seven steps — the seventh being that scan — and the tree ended
`?? project/` and the importer section read `all 1 rule pass`
while the manifest one level down carried `^3.0.0`. So the field finding's first two claims are retired and its
subject is not: the plan reports PASS without ever auditing the directory it was asked from. T3 is restored on
that measured statement, not on the refuted one.

**L9 — J1 round 2 adjudication (13 questions, 12 and 8 rows; the round cap is now spent, so no third round).**

- **Won by the judges, JD-A-002 · JD-B-003 — the plan contradicted itself.** Premise A says the record never
decides the skipped case; T1 said no `docs/spec/` edit was needed *because* it does. Fact: if the premise holds,
the change is behaviour the record never decided, and `AGENTS.md` requires the record first. **T1 is restored as
the record**, and the spec sentences (T2) land only after it is accepted.
- **Won by the judges, JD-A-001 · JD-A-004 · JD-B-002 — B's fix broke the report contract.**
`docs/spec/report.md:225-226` requires every `fail` finding to carry a remediation, `docs/decisions.md:64` (I-20)
reserves `{ kind: 'none' }` for `pass`/`skip`, and `src/lib/render-human.js:198-202` prints the arrow on `command`
existing, not on `kind`. Fact: `kind: 'none'` would strip the action from a `fail`. T4 keeps `kind: 'manual'` and
changes only the duplicated tail.
- **Won by the judges, JD-A-005 — C is decided, not uncovered.** `docs/spec/commands.md:301-303` names this state and
decides the subject is the root's project; the sweep for an obligation to cover manifests below the root returns
zero hits. The added line therefore changes decided output and needs the record, not a free extra line. T5 keeps the
defect (a green path over an unaudited directory) and pays the record's price.
- **Won by the judges, JD-A-008 · JD-A-009 · JD-B-005 — two acceptances were degenerate.** No golden carries
`bot-config-present`, so T4 asserts on the rule's findings; and `tests/start.test.js:1301-1320` compares exact
`stepLines`, so a new line breaks it and "no other step changes" was unverified. Both restated.
- **Won by the judges, JD-A-003 · JD-A-012 · JD-B-001 · JD-B-004 · JD-B-007 — five citations were off.** R9's
Remediation is at `:390-391`, not `:353-360`; R5's sentence starts at `:223`, not `:224`; and `docs/cli.md:602-604`
teaches the post-write re-record, the opposite direction from the install-first route, so T6 leaves it alone.
- **Won by the judges, JD-A-006 · JD-A-007 · JD-B-006 · JD-B-008 — three numbers and one sweep.** L6 carried two
truncated digests with no recipe; the seventh step *is* the scan, so "seven exit-0s and a scan" counted it twice;
`pnpmDirFlag` prints `-C` only below the root, so the cited lines prove this run and not the root case; and the
no-sentence sweep named no concept words. All corrected in place; the sweep is now in T5's acceptance.
- **Deferred, JD-A-010.** The surviving defect rests on two `%TEMP%` runs the instrument cannot reach. Accepted as a
limit of the record: L8 carries the two observed lines, and T5's RED test re-derives the state inside the suite.
- **Won by the judges, JD-A-011.** Two defects needed a record or decision change and no row carried it; T1 and T2
are those rows.

Round accounting: 2 judged rounds, 4 runs, plus 2 faulted launches that spent nothing (rule 11).

**L10 — the work landed, and the field finding is retired for the second time, on a run.** The commits, by unit:
T1 `5886c75` (RFC 0043, `accepted`); T2 `46741ff` (the three spec sentences and the two amendment rows, drift and
contract gates 40/40); T3 `638e408` (#601, finding A); T4 `8a6c20a` (#602, finding B); T5 `1d30eb1` (#603, finding
C); T7 this entry. Decisions `I-100`, `I-101`, `I-102` in `docs/decisions.md`.

The field finding of 2026-11-26 is retired **whole**, and the reason is a run, not a reading. Its three claims:
the escalation is specified (`docs/spec/commands.md:300-320`); "steps 4–6 cannot run" is false, because step 1
`pnpm -C .. init` creates the manifest they name (`src/commands/start.js:320-323`); and the `pin` refusal I first
recorded was my own probe running `pin` before step 1. What survives is the one state T5 fixes, and it is a
different claim from the one the session raised: the path runs, and it reports PASS over a manifest it never
audited.

The plan's `Commit` column above is a snapshot of the first draft and is superseded by this entry, which names
the commits; the table is kept as written because a plan's history is the evidence of what it promised.

**L11 — J2 adjudication, and the commits L10 left out.** Round J2 judged the three shipped pull-request bodies
(`jd-judge-a` 10 rows, `jd-judge-b` 9, one question set of 11). What won, and the fact that decided it:

- **The two new amendment rows do not create the drift exemption.** Both pages already carried one — page 8
  through 0007's rows, page 11 through 0015 and 0016, and `amendedPages` reduces `11.7` to its integer part. What
  a new row buys is a record that exists and is not a `draft` (`tests/drift.test.js:354-375`). RFC 0043 gains a
  dated errata; `I-103` records it.
- **The obligation that a `fail` finding carries a remediation is `docs/spec/report.md:226`, in §10.3.** I-100,
  I-101 and 0043 cited §10.1, which is the Finding shape. Corrected by the same errata and row.
- **L10 named T1–T5 and T7 and left out T6 and two more.** The commits this feature produced, complete: plan
  `dde865a`; RFC 0043 `5886c75`; spec and amendments `46741ff`; finding A `638e408` (#601); finding B `8a6c20a`
  (#602); finding C `1d30eb1` (#603); records `f331233`; T6, the `pin` page, `a8ca282`. Merged on `main` as
  `f638e26`, `7c5bbf6` and `91b00ef`.
- **Five files moved without a body naming them:** `src/lib/targets.js`, `docs/rules/exact-versions.md`,
  `docs/rules/no-bot-auto-merge.md`, `rfcs/README.md` and `.gitignore`. The diff is 19 files and 706 insertions.
- **The differential was run in temp directories that no longer exist.** It is not evidence a reader can re-run;
  the durable evidence is the tests, and the claim is withdrawn to that.

**Still open, and named here instead of left silent:** judge row JD-A-010 (the surviving defect rested on two
`%TEMP%` runs the instrument could not reach), the owner's S6 exclusion (the portfolio's data file), and J3, the
closing audit, which runs after this entry.

**L12 — J3 adjudication (11 rows, one instrument).** What won, and the fact that decided it.

- **Won, JD-A-001 — this Log is not append-only, and this is the document where it happened.** The second draft
  replaced L3's wording and L6's premise text; `git diff a9cba66:odd/tasks/round-0.15.1-closeout.md
dde865a:odd/tasks/round-0.15.1-closeout.md` shows both hunks. The repository's rule is that a Log only ever
  appends. An edit cannot be unsaid, so the remedy is this entry, which names it instead of pretending.
- **Won, JD-A-008 and JD-A-011 — the round freezes.** Round 2's artifact was `58e21fe`, blob
  `2a50fa1ac9c0e37d99e4aab45a8ebaa5a30eeb7b`, sha256
  `8260fad680ae016aa844679d8191b2c72f4fe15c4e479feca7f4cf66078215a8`, 111 lines — named here for the first time.
  The round-1 freeze `a9cba66` is unreachable: `git merge-base --is-ancestor a9cba66 HEAD` exits `1`, the branch
  was amended, and its 88-line artifact survives only as a loose object. Both digests stay as history; only the
  second is checkable.
- **Won, JD-A-002 — T5's acceptance over-promised.** It said the exact-`stepLines` assertion at `:1301-1320`
  "moves with the new line". It did not move, because the line is not a numbered step: the shipped hunk starts at
  `:1366`. The work was right and the acceptance sentence was wrong.
- **Won, JD-A-003 — the insertion count.** `git diff --shortstat 237cb1f..503642b` is 19 files, **750**
  insertions. 706 was true only of `237cb1f..91b00ef`: stale by the commit that carried it.
- **Won, JD-A-004 — the audit's scope.** The table said T1–T4; this audit covered T1–T7. The row is corrected.
- **Won, JD-A-005 — J2's scope moved.** It promised each claim-bearing commit's message *and* its body; it judged
  the three shipped pull-request bodies. The seven commit messages are unjudged, and this entry is the record of
  that.
- **Won, JD-A-006 — the errata refuted itself.** It said D1 and D2 "cite it correctly now" while the frozen body
  keeps `§10.1` at `:37`, D2 cites no section, and two code comments repeated `§10.1`. A second errata paragraph
  corrects that sentence; the comments move to §10.3 in this change.
- **Won, JD-A-007 — `40/40` needs its noun.** It is the runner's total for `node --test tests/drift.test.js
tests/docs-contract.test.js tests/grammar-text.test.js`: the three files declare 37 top-level `test()` calls and
  the runner reports 40 tests, which is the number quoted.
- **Won, JD-A-010 — "complete" stops at its own commit.** The list omitted `9c93eac`, the commit carrying L11,
  and `503642b`, the merge that brought it to `main`.
- **Refuted, JD-A-009.** `funky-judge`'s own instrument table assigns one judge to `jd-judge-a`; the plan named
  `SINGLE` and that is the instrument the row names, so no substitution happened. The cross-family arithmetic
  note is fair and is taken: this is funky-judge's J3, not a judgment-day round.

Round accounting for J3: 1 judged round, 1 run.
