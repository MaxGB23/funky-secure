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
| T1 | S1 | `CONTRIBUTING.md`: the at-once sentence states the set-level condition; "the list is read twice per poll" becomes twice per poll and once more before a passing answer, with the residual window named | inline | 9a673fe |
| T2 | S2, S3 | `scripts/wait-for-ci.js`: the local is renamed `selected`; the two sets are named for both levels with the shared table stated | inline | 9a673fe |
| T3 | S5 | `scripts/wait-for-ci.js`: `query` re-reads the list before `passed` and returns untouched when the viewed answers already fail; the two call-count cases at `tests/wait-for-ci.test.js:279` and `:298` move with it (4→5, 6→7), and one new case fails before the fix | inline | 9a673fe |
| T4 | S4 | closeout: the `B37` row and section leave the table; `L38` names the correction `L37` carries and writes down, for S1, S2, S3 and S4, why no failing case is admissible (`docs/testing.md`) — the refusal arm of `B37`'s criterion | inline | — |
| J1 | plan | `PAIR`, two blind judges, `jd-judge-a` and `jd-judge-b`, frozen at this file's commit | inline | — |
| J2 | PR body | `SINGLE`, `jd-judge-a`, before the pull request opens | inline | — |

The `Commit` cells are a snapshot: each fills with the commit that lands its task as the branch moves.

## Log

- L1 — «esto me dijiste anteriormente, continuemos, siempre jueces y rdd: " Backlog en 23 filas. Pendientes
  recomendados en orden: B37, B36, B34 (la regla de los marcadores), y B35 junto a B5 → B4a → B4b; B32 sigue
  esperando. La release sigue siendo tu palabra: nada de lo que cambió está dentro de files (la compuerta y el
  script no se empaquetan)."»
- L2 — J1 on the plan: two blind judges (`jd-judge-a`, `jd-judge-b`, blob `ea552567…` at `2ab18de`) returned nine
  rows, all confirmed, none refuted: `JD-A-001`/`JD-B-001` the recheck moves the race instead of closing it, so the
  residual window and the `passed`-only condition were written into S5; `JD-A-002`/`JD-B-002` the two call-count
  cases at `tests/wait-for-ci.test.js:279` and `:298` move from 4 and 6 to 5 and 7; `JD-A-003` `CONTRIBUTING.md:139`
  says the list is read twice per poll; `JD-A-004`/`JD-B-004` `B37`'s criterion asks the refusal in words for S1..S4;
  `JD-B-003` a `growing` flag must never mask a confirmed FAIL; `JD-B-005` the record is a snapshot while the branch
  is open. `JD-A-005` records a process exposure: judge A's repo-wide grep printed two lines of this round's marker
  (its own question text, already in its handoff); the judge never opened it. Second round on the corrected plan
  (`384b8fc`, blob `0a680d8c…`): both judges returned zero rows.
- L3 — T1, T2 and T3 land in `9a673fe`: the page states the set-level condition and the third read with its residual
  window; the local is `selected`, the sets are `FAILED_STATE` and `TERMINAL_STATE` (one table for jobs and runs);
  `query` reads the list once more only before `passed` and not beside a failure. Measured: 1158 → 1160 tests
  (`+2`), 1159 passing, 0 failing, 1 skipped, `tests/wait-for-ci.test.js` at 37 cases; the RED case failed before
  the fix and the two call-count cases moved 4→5 and 6→7.
- L4 — T4 lands here: the `B37` row and section left the table, `L38` of `odd/tasks/open-backlog.md` carries the
  correction (#L37's 1158 over `L36`'s 1152) and the refusal for S1..S4 (no failing case is admissible for a page
  sentence, a rename or a record edit, `docs/testing.md`). J2 ran two rounds on the PR body: two rows confirmed (`the
  closeout entry writes` stated future work as done; `the new case failed` for two new cases where one fails), r2
  zero. Native review `review-3b05f1083ecd8085` approved and burned; the merge is `#694` into `8a9ecb0`.
