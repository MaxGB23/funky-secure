# wait-for-ci-truth

`B33` of `odd/tasks/open-backlog.md` — the row and its section were at `:53` and `:447` at `902d585`, and left the
table with this branch —, and the defect it uncovered while `#688` was
being merged: the command that waits for CI read the newest run of any workflow for the commit, and counted a job
that never answered as a failure. Issue `#690`.

## Specs

**S1 — the gate is every run of that commit, and the set must hold still.** `query` lists the commit's runs
(`--limit 30`, `--json databaseId,status,conclusion,workflowName`). A poll reads the list twice and the wait decides
only when the two reads name the same run ids — a set that is still growing is `unknown`, never `passed`
(`scripts/open-pr.js:286-300`, `sameIds` at `:309-312`). **The join, stated because the incident was a join failure:**
any run that failed fails the gate; else any run that is undecided — unfinished, an unanswered job, or a conclusion
outside success and skipped and neutral — is unknown; else passed. That is the rule `scripts/open-pr.js:655-667`
writes for its own set, and it **closes `B33`'s own criterion literally** ("refuses to answer as a pass while any run
for that commit is unfinished or red", `odd/tasks/open-backlog.md:458-460` at `902d585`): a superseded duplicate that is red keeps
the answer off `passed`, and the cure is to re-run or remove it. The alternative — newest run per workflow — was
rejected because it would have narrowed the row's criterion without saying so.

**S2 — a job that answered a failure fails; a job that never answered is unknown, and a state waiting cannot change
ends the wait.** `failure`, `timed_out` and `startup_failure` fail the gate, and a run with no job whose own
conclusion is `startup_failure` fails too, because that workflow never started. `cancelled`, `action_required`,
`stale` and a missing conclusion never answered, so the answer is `2` and the reason names the job and its
conclusion. `action_required` and `stale` are terminal: the wait returns `unknown` at once with a line saying the
state does not change by waiting, instead of spending the budget; `cancelled` keeps waiting, because a re-run is the
cure this repository has already used (`L32` of `odd/tasks/home-path-families.md`).

**S3 — the single-run contract stands except where S2 moves it.** `decideGate({ run, jobs })` keeps its shape and its
single-run meaning, so `scripts/open-pr.js:39,133,643` keeps working and the set rule is a separate export. The four
states S2 moves — `cancelled`, `action_required`, `stale` and a missing conclusion — are red in `open-pr` today and
become undecided, which is what `CONTRIBUTING.md:131-132` promises ("a step that does not answer is `2` and never a
red check"); `tests/open-pr.test.js` pins all four, not one.

**S4 — the exits and the surface stand; the cases that script the API shape move with the read.** `0`, `1` and `2`,
the arguments, the timeout and the interval keep their meaning. The cases in `tests/wait-for-ci.test.js` that script
one list answer per poll (`:96,103-104`) or assert `query`'s `{ run, jobs }` shape (`:77-78,85-86`) are rewritten to
the two-read shape and the set answer, without weakening what they assert.

**S5 — the pages move with the code.** `CONTRIBUTING.md:131-134` states which runs decide, the join, the settle and
the unanswered job; `AGENTS.md:49-53` enumerates the exit-2 reasons and gains these; the comment at
`tests/ci-coverage.test.js:454-456` is **reworded**, not re-anchored: its sentence "filters out every job whose
conclusion is outside that set" stops being true once such a conclusion is unknown; and its line anchors move with the
constants it cites.

**S6 — the record is append-only.** A new `I-126` names the change; the `B33` row and its section leave the backlog;
`L36` carries the batch and what was measured.

**S7 — the cap is declared.** This family holds two judged rounds per artifact. `J1` used both: round 1 (`A`) and
round 2 (`B`), and round 2's findings are folded here **without a third round**, which would be a human decision. The
corrections are therefore unjudged by `J1`; `J2` judges the claims about them.

## Tasks

| Task | Specs | What | Where |
|---|---|---|---|
| T1 | S1 | `--limit 30`, every run of the commit, two reads that must name the same ids, the join stated in the code | `scripts/wait-for-ci.js` |
| T2 | S2 | failed jobs fail; unanswered jobs are unknown and name the state; `action_required`/`stale` return at once; `startup_failure` with no job fails | `scripts/wait-for-ci.js` |
| T3 | S3 | the set rule as its own export; `decideGate` single-run unchanged; the four moved states pinned | `scripts/wait-for-ci.js`, `tests/open-pr.test.js` |
| T4 | S1, S2, S4 | cases: the incident shape (green `drift` + red `ci`); one green and one unfinished; the two reads disagreeing; a cancelled job; `action_required` returning at once; `timed_out`; a missing conclusion; a run with no job and `startup_failure`; two runs with no workflow name | `tests/wait-for-ci.test.js` |
| T5 | S5, S6 | the two pages, the reworded `ci-coverage` comment, `I-126`, `L36`, the row leaving the table | `CONTRIBUTING.md`, `AGENTS.md`, `tests/ci-coverage.test.js`, `docs/decisions.md`, `odd/tasks/open-backlog.md` |

## Log

- L1 — the owner's word for this batch, verbatim: "Quiero que continues con el orden que recomiendas, es lote
  pequeño", after asking that his note on prompt injection be recorded: "añade al backlog, discutir cómo se
  implementará, ya que ha habido mucho prompt injection. Incluso si usamos la tool de busqueda web, podemos estar
  expuestos. Las busquedas son vitales para estar actualizados con fuentes confiables [...] quiero que lo dejes
  anotado para abordarlo el dia que corresponda a la feature de clones". `B35` is that note, landed in this branch
  as its own commit; the batch is `B33` and its sibling defect, the first of the order the handoff named.
- L2 — `J1` round 1 (`SINGLE`, `jd-judge-a`, plan at `0ad43e8`): five rows confirmed, two refuted. `Q4` found the
  consumer the plan had not named — `scripts/open-pr.js:39,133,643` imports `decideGate` — and the plan now carries
  `S3` and `T3` for it. `Q2` found the equivalence with `gh pr checks` unmeasured, and that the set can still be
  growing on the first poll. `Q3` named `action_required` and `stale`. `Q5` and `Q6` named the missing cases and the
  `--limit`, the grouping key and the `ci-coverage` anchors. `Q7` was the parent's marker citing two backlog lines
  off by one and twenty.
- L3 — `J1` round 2 (`SINGLE`, `jd-judge-b`, plan at `cd61f89`): two rows confirmed, four refuted, ten rows added. It
  found the join missing (`JD-B-001`) and the narrowing of `B33`'s criterion undisclosed (`JD-B-002`), which is why
  `S1` now decides over **every** run of the commit and states both the join and the rejection of newest-per-workflow;
  that `startup_failure` is a run-level value a job classification cannot reach (`JD-B-004`); that a terminal state
  would have spun the whole budget (`JD-B-005`); that S4's compatibility claim was false against the existing cases
  (`JD-B-003`); that the `ci-coverage` sentence goes false and is not merely re-anchored (`JD-B-006`), and that
  `AGENTS.md:49-53` was outside the pages list (`JD-B-008`). Two citations were wrong (`JD-B-007`) and the case list
  had a restatement and no falsifier for the settle rule (`JD-B-009`, `JD-B-010`).
- L4 — `T1`-`T5` implemented and measured. `query` lists every run of the commit (`--limit 30`, `workflowName`)
  and reads the list twice; `decideRuns` joins the set (any failure fails, else any undecided run is unknown, else
  passed); `decideGate` classifies `failure`, `timed_out` and `startup_failure` as failures and `cancelled`,
  `action_required`, `stale` and a missing conclusion as unknown, returns at once on the two terminal states, and
  fails a run that reports no job and concluded `startup_failure`. `decideGate({run, jobs})` keeps its shape for
  `scripts/open-pr.js:39,133,643`, and the four moved states are pinned in `tests/open-pr.test.js`. Measured:
  1144 to 1152 tests (+8), 1151 pass, 0 fail, 1 skip; `tests/wait-for-ci.test.js` has 29 cases, including the
  incident shape and the settle rule. `CONTRIBUTING.md`, `AGENTS.md` and the reworded
  `tests/ci-coverage.test.js:454` carry the rule; the `B33` row and its section left the table. `J1` used its
  two-round cap; `S7` declares the round-2 corrections unjudged by `J1`.
- L5 — `J2` used both rounds (`A`, then `B`). Round 1 confirmed eight rows and named five omissions in the body —
  the record movement, the 30-run bound, the job-level scope of the at-once return, the twice-read only when
  non-empty, and the no-job failure branch. Round 2 confirmed the corrections and found the code narrower than the
  body in two places: `stuck` propagated across the set, so a terminal job beside an `in_progress` sibling ended the
  wait at once although the sibling could still go red; and a jobless run concluding `action_required` or `stale`
  carried no `stuck`, so it would have spent the default budget. Both are fixed: the at-once return is the set's
  only when every undecided verdict is terminal, and a run's own terminal conclusion sets `stuck`; one case each,
  `tests/wait-for-ci.test.js` now 31. Round 2 also corrected three citations in this record — the row and section
  were at `:53` and `:447` at `902d585`, the criterion at `:458-460`, and both have left the table — and the body
  now says that issue `#690`'s own *Expected* asked for newest-per-workflow and that the every-run join deliberately
  rejects it. `J2`'s cap is two rounds, so these corrections are unjudged by `J2`, as `S7` declares for `J1`.
- L6 — the first native review of this candidate stopped without a continuation: `review-c564505b34910b0a`,
  `native_stop_required`, `escalation.cause: unknown_causality`, finding `R3-001`. The finding is the one family
  `R3-002` describes: `stuck` was set when **any** unanswered job of a run was terminal, not when every one was, so
  a completed run carrying a terminal job beside a `cancelled` sibling returned at once although that sibling could
  be re-run. The review authority is left as it was — no lifecycle operation was run on it — and the lineage stays
  as the diagnostic. The cause is fixed: `stuck` is `every` at the job level, the set reason names a waitable run
  while one exists, the closing line speaks of a job or a run, the remaining views stop once a failure is confirmed,
  the budget is a deadline as well as a count, and `CONTRIBUTING.md` carries the run-with-no-job failure branch.
  Three cases were added (`tests/wait-for-ci.test.js` at 34). `B36` entered the backlog beside `B35`: the
  `test-macos` leg is cancelled by its own `timeout-minutes: 15` when no `macos-26` runner picks it up. Measured:
  1157 tests, 1156 pass, 0 fail, 1 skip.
- L7 — the batch landed as `#691` into `e30cf6f` and the record is closed. Two native-review lineages ran on this
  candidate: `review-c564505b34910b0a` stopped (`native_stop_required`, `R3-001` with unknown causality, not
  continued) and `review-fdeb8281791b59b7` ended in one bounded correction, approved by the targeted validator and
  burned. The correction is `d5d1719`: an unreadable `gh run view` pushed a synthetic empty job list, so a run whose
  own conclusion was a failure became exit `1` through the no-job branch without its matrix read; an unreadable view
  now answers nothing, the problem stays, and the wait answers `2` and retries. Five non-blocking findings are
  `B37`. Measured at the merge: 1158 tests, 1157 pass, 0 fail, 1 skip; `B33` left the table, `B35` and `B36`
  entered, and `L37` of the backlog carries the final counts.
