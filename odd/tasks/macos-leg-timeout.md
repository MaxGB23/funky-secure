# B36 — the macOS leg is cancelled by its own timeout

Branch `fix/macos-leg-timeout`. The row is `B36` of `odd/tasks/open-backlog.md`.

## Specs

- S1 — the measurement. Forty `test-macos` jobs, the 40 `ci` runs of the `gh run list --workflow=ci --limit 40`
  listing taken at 2026-12-15T00:55Z: run `49433364340` (created 00:54:09Z) back to `48939914255` (created
  06:08:03Z). Two runs created at 00:56Z (`49433729535`, `49433730613`) are outside that listing. Of the 40 jobs: 38
  completed with 11 steps each, one concluded `cancelled` with zero steps, one was still queued. The cancelled job is
  `151644059689` in run `49286958754`: created 12:32:18Z, completed 12:47:20Z, 902 s, `started_at` equal to
  `created_at`. The queued job is `152163885342` in run `49433364340`. Over the 38 that ran: queue (`started_at` −
  `created_at`) 5 s or less for 33, and 304, 304, 305, 306 and 606 s for the other five; median 3.5 s. Duration
  (`completed_at` − `started_at`): 24 s to 52 s, median 36.5 s. A second cancellation lies in the same window and is not
  in the listing because its run's latest attempt is 2: attempt 1 of run `49275654342`, job `151605014066` — the
  row's opening datum, created 11:27:32Z, completed 11:42:34Z, 902 s, zero steps.
- S2 — `timeout-minutes: 15` does not carry the queue. Both cancellations ended 902 s after creation without
  executing a step, while 15 minutes are 900 s; the work itself never exceeded 52 s. The sum of the worst queue and
  the longest run is 606 s + 52 s = 658 s, ten minutes fifty-eight seconds of the fifteen, and the two belong to
  different jobs (`152122060182` queued 606 s and ran 44 s; `152131112085` queued 306 s and ran 52 s). The
  measurements cannot separate creation from `started_at` because the two are equal on both cancelled jobs, so the
  bound rests on what was measured: a job that ran no step ended at its 15-minute ceiling. `test-macos` gets
  `timeout-minutes: 30` (1800 s), about 2.7× the 658 s.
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
  lands, the `B36` row and section leave `odd/tasks/open-backlog.md` and a Log entry of that page records the batch,
  its number taken at landing.

## Tasks

| ID | Spec | What | Route | Commit |
|---|---|---|---|---|
| T1 | S5 | `.github/workflows/ci.yml`: the `test-macos` job takes `timeout-minutes: 30`, and its comment names the queue measurement and `I-127` | inline | 4ff991e |
| T2 | S5 | `tests/ci-coverage.test.js:428`: the pin moves from 15 to 30 with the reason | inline | 4ff991e |
| T3 | S2, S3, S4 | `docs/decisions.md`: `I-127` records the measurement, the bound and the disposition | inline | 4ff991e |
| T4 | S4 | `AGENTS.md`: the merge-gate paragraph names the disposition for a `cancelled` leg that executed no step | inline | 4ff991e |
| T5 | S5 | closeout after the merge: the `B36` row and section leave `odd/tasks/open-backlog.md`, the Log entry records the batch (number taken at landing), and this document's Log gains its closeout entry | inline | — |
| J1 | plan | `PAIR`, two blind judges | inline | — |
| J2 | PR body | `SINGLE` | inline | — |

The `Commit` cells are a snapshot: each fills with the commit that lands its task as the branch moves.

## Log

- L1 — «esto me dijiste anteriormente, continuemos, siempre jueces y rdd: " Backlog en 23 filas. Pendientes
  recomendados en orden: B37, B36, B34 (la regla de los marcadores), y B35 junto a B5 → B4a → B4b; B32 sigue
  esperando. La release sigue siendo tu palabra: nada de lo que cambió está dentro de files (la compuerta y el script
  no se empaquetan)."»
- L2 — J1 on the plan, two rounds (the cap): r1 (`fca5e58`, blob `71097c14…`) returned 11 rows, all confirmed —
  the ids were runs and not jobs, the queue median was 3.5 s not 4 s, 10m06s + 52 s is 658 s and not 15 minutes, the
  `--failed` re-run is unmeasured for a cancelled job (the measured cure is the full re-run of `49275654342` attempt 2),
  no task closed the row, and the subset under each stat was unstated. r2 (`2c3fc60`, blob `1d70838c…`) returned six
  rows, all confirmed: the listing time and two runs outside it, the second cancellation (job `151605014066`), the
  duration median 37 s, 658 s as the sum of two different jobs, and the L39/L5 numbering promises. Both corrections are
  applied here; the cap is spent, so the final text is unjudged and says so.
- L3 — T1..T4 land in `4ff991e`, implemented by `gentle-ai-worker` (the parent's context backstop): the `test-macos` ceiling
  moves 15 → 30 with the queue comment; the pin at `tests/ci-coverage.test.js:428` moved to 30 (RED before the
  workflow edit: 25 tests, 24 pass, 1 fail; GREEN after: 25/25); `I-127` records S1..S4; `AGENTS.md`'s merge-gate
  bullet states the disposition. The parent tightened the `AGENTS.md` punctuation after review. Suite unchanged in
  size: 1160 tests, 1159 pass, 0 fail, 1 skip; docs-contract 22/22; self-scan green.
- L4 — the duration median is 36.5 s (19th 36 s, 20th 37 s) and not the 37 s the r2 row took: J2 r1 recomputed it, and S1
  and `I-127` were corrected in the same branch before the pull request opened.
- L5 — J2 on the pull-request body, two rounds (the cap): r1 found the duration median at 37 s where the 38 jobs give
  36.5 s (corrected in the body, S1 and `I-127`); r2 found the body summing 38 ran plus two cancelled over the 40
  jobs of the listing while the record has 38 ran, one cancelled and one queued with the second cancellation outside
  the listing. Both corrected; the cap is spent and this last correction is unjudged.
- L6 — T5 lands here: the `B36` row and section left `odd/tasks/open-backlog.md`, `L39` records the batch, and the
  two advisories of `review-efb5b500499bfbb0` are `B38`. The merge is `#697` into `798c8e9`.
- L7 — the pin this record cites at `tests/ci-coverage.test.js:428` (S5, T2, L3: the line before the edit) sits at
  `:432` after it, where the assertion starts; line 428 is now the comment. Appended, the entries above stand (`B38`).
