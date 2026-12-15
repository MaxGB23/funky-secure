# B36 — the macOS leg is cancelled by its own timeout

Branch `fix/macos-leg-timeout`. The row is `B36` of `odd/tasks/open-backlog.md`.

## Specs

- S1 — the measurement, the last 40 `ci` runs (job `created_at` 2026-12-12T06:08:03Z to 2026-12-15T00:54:10Z,
  read 2026-12-15T01:01Z): 40 `test-macos` jobs — 38 completed with 11 steps each, one concluded `cancelled` with
  zero steps, and one was still queued. The cancelled job is `151644059689` in run `49286958754`: created
  12:32:18Z, completed 12:47:20Z, 902 s, `started_at` equal to `created_at`. The queued one is `152163885342` in
  run `49433364340`. Over the 38 that ran: queue (`started_at` − `created_at`) 5 s or less for 33 of them, and
  304, 304, 305, 306 and 606 s for the other five; median 3.5 s. Duration (`completed_at` − `started_at`): 24 s to
  52 s, median 36.5 s.
- S2 — `timeout-minutes: 15` does not carry the queue. The one cancelled job ended 902 s after creation without
  executing a step, while the 15 minutes are 900 s; the work itself never exceeded 52 s. 606 s of queue plus the
  52 s longest run is 658 s, ten minutes of the fifteen. The measurements cannot separate creation from
  `started_at` for that job because the two are equal, so the bound rests on what was measured: a job that ran no
  step ended at its 15-minute ceiling. `test-macos` gets `timeout-minutes: 30` (1800 s), about 2.7× the 658 s
  worst combination observed.
- S3 — the wait does not belong in a step: no step of `test-macos` has started while the job waits for a `macos-26`
  runner — the cancelled job's steps array is empty — so no step can hold or extend that wait; the only lever the
  workflow has is the job timeout, and the bound lives there.
- S4 — the disposition for a leg that concludes `cancelled` after executing no step: the gate stays blocking —
  `wait-for-ci` answers `2`, never a pass. The cure this repository measured is a full re-run: on `#688`, run
  `49275654342` attempt 2 re-ran all eight jobs (every job carries `run_attempt: 2`). `gh run rerun <id> --failed`
  documents "only failed jobs" and has not been measured on a cancelled job, so the disposition names `gh run
  rerun <id>` once, with a cap of one re-run per commit; a second cancellation is a human decision recorded in the
  pull request, never an automatic pass and never a silent retry loop.
- S5 — `tests/ci-coverage.test.js:428` pins the bound and moves with it to 30; `docs/decisions.md` records S1..S4
  as `I-127`; `AGENTS.md`'s merge-gate section states S4 where a maintainer reads the gate; and when the batch
  lands, the `B36` row and section leave `odd/tasks/open-backlog.md` and `L39` records the batch.

## Tasks

| ID | Spec | What | Route | Commit |
|---|---|---|---|---|
| T1 | S5 | `.github/workflows/ci.yml`: the `test-macos` job takes `timeout-minutes: 30`, and its comment names the queue measurement and `I-127` | inline | — |
| T2 | S5 | `tests/ci-coverage.test.js:428`: the pin moves from 15 to 30 with the reason | inline | — |
| T3 | S2, S3, S4 | `docs/decisions.md`: `I-127` records the measurement, the bound and the disposition | inline | — |
| T4 | S4 | `AGENTS.md`: the merge-gate paragraph names the disposition for a `cancelled` leg that executed no step | inline | — |
| T5 | S5 | closeout after the merge: the `B36` row and section leave `odd/tasks/open-backlog.md`, `L39` records the batch, `L5` of this document closes it | inline | — |
| J1 | plan | `PAIR`, two blind judges | inline | — |
| J2 | PR body | `SINGLE` | inline | — |

The `Commit` cells are a snapshot: each fills with the commit that lands its task as the branch moves.

## Log

- L1 — «esto me dijiste anteriormente, continuemos, siempre jueces y rdd: " Backlog en 23 filas. Pendientes
  recomendados en orden: B37, B36, B34 (la regla de los marcadores), y B35 junto a B5 → B4a → B4b; B32 sigue
  esperando. La release sigue siendo tu palabra: nada de lo que cambió está dentro de files (la compuerta y el script
  no se empaquetan)."»
