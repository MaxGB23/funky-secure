# wait-for-ci-truth

`B33` of `odd/tasks/open-backlog.md` (row at `:54`, section at `:467`), and the defect it uncovered while `#688` was
being merged: the command that waits for CI read the newest run of any workflow for the commit, and counted a job
that never answered as a failure. Issue `#690`.

## Specs

**S1 — the gate is one run per workflow of that commit, and the set must hold still.** `query` lists the commit's
runs (`--limit 30`, `--json databaseId,status,conclusion,workflowName`) and groups them by `workflowName`; a run with
no name is its own bucket keyed by `databaseId`, because a ruleset workflow reports none. Per bucket the newest run
(greatest `databaseId`) decides, so an older duplicate of the same workflow neither outvotes nor keeps open a commit
that passed. A poll reads the list twice in succession and the wait decides only when the two reads name the same run
ids — a set that is still growing is `unknown`, never `passed`, which is the rule `scripts/open-pr.js:262-270`
already implements for its own set. **The equivalence with `gh pr checks` is not claimed for a superseded duplicate
run of one workflow**: an older red duplicate does not decide here, and that direction is unmeasured; it is stated,
not hidden.

**S2 — a job that answered a failure fails; a job that never answered is unknown.** `failure`, `timed_out` and
`startup_failure` fail the gate. `cancelled`, `action_required`, `stale` and a missing conclusion never answered, and
the answer is `2`; the reason names the job and its conclusion, and for `action_required` or `stale` the closing line
says the state does not change by waiting instead of "ask the API again" — the merge gate blocks on those states and
no retry resolves them.

**S3 — the single-run contract stands for its second consumer.** `decideGate({ run, jobs })` keeps its shape and its
meaning for one run, because `scripts/open-pr.js:39,133,643` imports it and `tests/open-pr.test.js:172-186` pins it;
the set rule is a separate export that only `wait-for-ci` calls. The one behaviour that moves for `open-pr` is S2's: a
job concluding `cancelled` stops being red and becomes undecided, which is what `CONTRIBUTING.md:130` already promises
("a step that does not answer is `2` and never a red check"), and a case in `tests/open-pr.test.js` pins it.

**S4 — the three exits and the surface stand.** `0`, `1` and `2`, the arguments, the timeout, the interval and every
existing case in `tests/wait-for-ci.test.js` keep their meaning.

**S5 — the pages move with the code.** The `wait-for-ci` paragraph of `CONTRIBUTING.md` states which runs decide, the
settle rule and the unanswered job; the line anchors in the comment of `tests/ci-coverage.test.js:454` move with the
constants it cites, or the comment names them without line numbers.

**S6 — the record is append-only.** A new `I-126` names the change; the `B33` row and its section leave the backlog;
`L36` carries the batch and what was measured.

## Tasks

| Task | Specs | What | Where |
|---|---|---|---|
| T1 | S1 | `--limit 30`, `workflowName`, one bucket per workflow (and per unnamed run), newest per bucket, two reads that must agree | `scripts/wait-for-ci.js` |
| T2 | S2 | failed jobs fail; unanswered jobs are unknown and name the state | `scripts/wait-for-ci.js` |
| T3 | S3 | the set rule as its own export; `decideGate` single-run unchanged; `open-pr`'s moved behaviour pinned | `scripts/wait-for-ci.js`, `tests/open-pr.test.js` |
| T4 | S1, S2, S4 | cases: the B33 incident shape (green `drift` first, red `ci` second); one green and one unfinished; an older red duplicate and a newer green one; a cancelled job; a failed job; `action_required`; a run with no workflow name | `tests/wait-for-ci.test.js` |
| T5 | S5, S6 | the page, the `ci-coverage` comment, `I-126`, `L36`, the row leaving the table | `CONTRIBUTING.md`, `tests/ci-coverage.test.js`, `docs/decisions.md`, `odd/tasks/open-backlog.md` |

## Log

- L1 — the owner's word for this batch, verbatim: "Quiero que continues con el orden que recomiendas, es lote
  pequeño", after asking that his note on prompt injection be recorded: "añade al backlog, discutir cómo se
  implementará, ya que ha habido mucho prompt injection. Incluso si usamos la tool de busqueda web, podemos estar
  expuestos. Las busquedas son vitales para estar actualizados con fuentes confiables [...] quiero que lo dejes
  anotado para abordarlo el dia que corresponda a la feature de clones". `B35` is that note, landed in this branch
  as its own commit; the batch is `B33` and its sibling defect, the first of the order the handoff named.
- L2 — `J1` round 1 (`SINGLE`, `jd-judge-a`, plan at `0ad43e8`): five rows confirmed, two refuted. `Q4` found the
  consumer the plan had not named — `scripts/open-pr.js:39,133,643` imports `decideGate` — and the plan now carries
  `S3` and `T3` for it. `Q2` found the equivalence with `gh pr checks` unmeasured for an older red duplicate, and
  that the set can still be growing on the first poll. `Q3` named `action_required` and `stale`, which the plan
  would have printed as "ask the API again". `Q5` and `Q6` named the missing cases and the `--limit`, the grouping
  key and the `ci-coverage` anchors. All are folded into `S1`-`S6` and `T1`-`T5`; the citation slip `Q7` was the
  parent's marker, corrected in the header above.
