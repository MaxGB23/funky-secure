# wait-for-ci-truth

`B33` of `odd/tasks/open-backlog.md`, and the defect it uncovered while `#688` was being merged: the command that
waits for CI read the newest run of any workflow for the commit, and counted a job that never answered as a failure.
Issue `#690`.

## Specs

**S1 — the gate is every workflow's newest run of that commit.** One commit carries several runs and several
workflows (`ci`, `drift`), and the merge gate reads every check. The wait reads all of them and lets each workflow's
newest run decide: a green `drift` cannot outvote a red or unfinished `ci`, and an older duplicate of the same
workflow does not keep a passed commit open.

**S2 — a job that never answered is unknown, never a failure.** A job concluding `failure`, `timed_out` or
`startup_failure` fails the gate. A job concluding `cancelled`, or with no conclusion at all, never answered, and the
answer is `2`: the run-level branch already answers `UNKNOWN` for a cancelled run over an accepted matrix
(`scripts/wait-for-ci.js:81-88`), and `CONTRIBUTING.md` says `2` never means failure.

**S3 — the three exits stand.** `0`, `1` and `2`, the command-line surface, the timeout and the interval keep their
meaning, and every existing case in `tests/wait-for-ci.test.js` stays green.

**S4 — the pages move with the code.** The `wait-for-ci` paragraph of `CONTRIBUTING.md` states both rules — which
runs decide and that an unanswered job is unknown.

**S5 — the record is append-only.** A new `I-126` names the change; the `B33` row and its section leave the backlog;
`L36` carries the batch and what was measured.

## Tasks

| Task | Specs | What | Where |
|---|---|---|---|
| T1 | S1 | read every workflow's newest run of the commit, and decide over the set | `scripts/wait-for-ci.js` |
| T2 | S2 | a failed job fails; a job that never answered is unknown | `scripts/wait-for-ci.js` |
| T3 | S1, S2, S3 | cases: two workflows with one red; a cancelled job; every existing case green | `tests/wait-for-ci.test.js` |
| T4 | S4, S5 | the page, `I-126`, `L36`, the row leaving the table | `CONTRIBUTING.md`, `docs/decisions.md`, `odd/tasks/open-backlog.md` |

## Log

- L1 — the owner's word for this batch, verbatim: "Quiero que continues con el orden que recomiendas, es lote
  pequeño", after asking that his note on prompt injection be recorded: "añade al backlog, discutir cómo se
  implementará, ya que ha habido mucho prompt injection. Incluso si usamos la tool de busqueda web, podemos estar
  expuestos. Las busquedas son vitales para estar actualizados con fuentes confiables [...] quiero que lo dejes
  anotado para abordarlo el dia que corresponda a la feature de clones". `B35` is that note, landed in this branch
  as its own commit; the batch is `B33` and its sibling defect, the first of the order the handoff named.
