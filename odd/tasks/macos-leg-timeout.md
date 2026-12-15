# B36 — the macOS leg is cancelled by its own timeout

Branch `fix/macos-leg-timeout`. The row is `B36` of `odd/tasks/open-backlog.md`.

## Specs

- S1 — the measurement: the `test-macos` job of the last 40 `ci` runs (2026-12-12T06:08:03Z to 2026-12-15T00:54:10Z):
  38 finished with steps, one (`49433364340`) was still queued, and one (`49286958754`) concluded `cancelled` with
  zero steps, 902 s after creation. Queue (`started_at` − `created_at`): median 4 s, p90 304 s, max 606 s (10m06s);
  five waits above 60 s — 304, 304, 305, 306 and 606 s. The job itself (`completed_at` − `started_at`): median 37 s,
  max 52 s.
- S2 — `timeout-minutes: 15` is not the right bound: GitHub counts a job's timeout from job creation, so it covers the
  runner queue, and one 10m06s queue plus a 52 s run is what cancels a healthy leg at 15 minutes. `test-macos` gets
  `timeout-minutes: 30`: about three times the worst queue observed plus the run.
- S3 — the wait does not belong in a step: no step of `test-macos` has started while the job waits for a `macos-26`
  runner, so no step can hold or extend that wait; the only lever the workflow has is the job timeout, and the bound
  lives there.
- S4 — the disposition for a leg that concludes `cancelled` after executing no step: the gate stays blocking —
  `wait-for-ci` answers `2`, never a pass. A maintainer re-runs the run once (`gh run rerun <id> --failed`), with a cap
  of one re-run per commit; a second cancellation is a human decision recorded in the pull request, never an
  automatic pass and never a silent retry loop.
- S5 — `tests/ci-coverage.test.js:428` pins the bound and moves with it to 30; `docs/decisions.md` records S1..S4 as
  `I-127`; `AGENTS.md`'s merge-gate section states S4 where a maintainer reads the gate.

## Tasks

| ID | Spec | What | Route | Commit |
|---|---|---|---|---|
| T1 | S5 | `.github/workflows/ci.yml`: the `test-macos` job takes `timeout-minutes: 30`, and its comment names the queue measurement and `I-127` | inline | — |
| T2 | S5 | `tests/ci-coverage.test.js:428`: the pin moves from 15 to 30 with the reason | inline | — |
| T3 | S2, S3, S4 | `docs/decisions.md`: `I-127` records the measurement, the bound and the disposition | inline | — |
| T4 | S4 | `AGENTS.md`: the merge-gate paragraph names the disposition for a `cancelled` leg that executed no step | inline | — |
| J1 | plan | `PAIR`, two blind judges | inline | — |
| J2 | PR body | `SINGLE` | inline | — |

The `Commit` cells are a snapshot: each fills with the commit that lands its task as the branch moves.

## Log

- L1 — «esto me dijiste anteriormente, continuemos, siempre jueces y rdd: " Backlog en 23 filas. Pendientes
  recomendados en orden: B37, B36, B34 (la regla de los marcadores), y B35 junto a B5 → B4a → B4b; B32 sigue
  esperando. La release sigue siendo tu palabra: nada de lo que cambió está dentro de files (la compuerta y el script
  no se empaquetan)."»
