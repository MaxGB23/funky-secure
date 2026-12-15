# B37 — the five advisories the first `wait-for-ci` review left

Branch `fix/wait-for-ci-advisories`. The row is `B37` of `odd/tasks/open-backlog.md`; the findings come from the
approved review `review-fdeb8281791b59b7` of `#691`.

## Specs

- S1 — `R2-001`: `CONTRIBUTING.md` says `action_required` and `stale` answer `2` at once without the set-level
  condition; the command returns at once only when every undecided run is terminal. The page states that condition.
- S2 — `R2-002`: in `decideRuns` a local `const named` shadows the module helper `named()`. The local has a name
  of its own.
- S3 — `R2-003`: `FAILED_JOB` and `TERMINAL_JOB` are named and documented as job-level sets while they also
  classify run conclusions. The sets are named for both levels.
- S4 — `R2-004`: `L36` records the batch at 1144 to 1152 tests while the landing is 1158. The count is corrected
  by a later entry — `L37` already says 1158 — and the closeout names that correction.
- S5 — `R3-002`: the second list read that settles the set happens before the per-run views, so a run created
  during those views is not seen. The view loop rechecks the set before a passing answer, or states why the
  window is acceptable; the recheck is the one before `passed`, never beside a failure, so a `growing` flag can
  never mask a confirmed FAIL, and a run created after that last read is the residual window every single read
  has — the page states it rather than pretending otherwise.

## Tasks

| ID | Spec | What | Route | Commit |
|---|---|---|---|---|
| T1 | S1 | `CONTRIBUTING.md`: the at-once sentence states the set-level condition; "the list is read twice per poll" becomes twice per poll and once more before a passing answer, with the residual window named | inline | — |
| T2 | S2, S3 | `scripts/wait-for-ci.js`: the local is renamed `selected`; the two sets are named for both levels with the shared table stated | inline | — |
| T3 | S5 | `scripts/wait-for-ci.js`: `query` re-reads the list before `passed` and returns untouched when the viewed answers already fail; the two call-count cases at `tests/wait-for-ci.test.js:279` and `:298` move with it (4→5, 6→7), and one new case fails before the fix | inline | — |
| T4 | S4 | closeout: the `B37` row and section leave the table; `L38` names the correction `L37` carries and writes down, for S1, S2, S3 and S4, why no failing case is admissible (`docs/testing.md`) — the refusal arm of `B37`'s criterion | inline | — |
| J1 | plan | `PAIR`, two blind judges, `jd-judge-a` and `jd-judge-b`, frozen at this file's commit | inline | — |
| J2 | PR body | `SINGLE`, `jd-judge-a`, before the pull request opens | inline | — |

The `Commit` cells are a snapshot: each fills with the commit that lands its task as the branch moves.

## Log

- L1 — «esto me dijiste anteriormente, continuemos, siempre jueces y rdd: " Backlog en 23 filas. Pendientes
  recomendados en orden: B37, B36, B34 (la regla de los marcadores), y B35 junto a B5 → B4a → B4b; B32 sigue
  esperando. La release sigue siendo tu palabra: nada de lo que cambió está dentro de files (la compuerta y el
  script no se empaquetan)."»
