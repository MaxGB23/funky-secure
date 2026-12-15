# B38 — The two advisories the macOS leg review left

Branch `fix/macos-advisories`. The row is `B38` of `odd/tasks/open-backlog.md`; the findings are `R2-1` and `R2-2`
of `review-efb5b500499bfbb0`.

## Specs

- S1 — `R2-1`: the `test-macos` timeout comment in `.github/workflows/ci.yml` attributes both 902 s cancellations to
  the sampled 40 `ci` runs. The comment separates the sample from the extra cancellation: the sampled 40 runs give
  the queue (up to 606 s), the longest run (52 s), the 606 + 52 = 658 s of the old 900 s, and the one sampled job
  that concluded `cancelled` with zero steps (`151644059689`, run `49286958754`); the second cancellation (`151605014066`,
  attempt 1 of run `49275654342`) ended the same way at 902 s and is outside the listing because the run's latest
  attempt is 2.
- S2 — `R2-2`: `odd/tasks/macos-leg-timeout.md` cites the pin at `tests/ci-coverage.test.js:428`, but after the edit
  line 428 is the comment and the assertion starts at line 432. The record carries the line the pin actually occupies
  after the edit (432) by an appended Log entry, never by rewriting an existing entry — the Log of an `odd/tasks/`
  document is append-only (`AGENTS.md`).

## Tasks

| ID | Spec | What | Route | Commit |
|---|---|---|---|---|
| T1 | S1 | `.github/workflows/ci.yml`: the `test-macos` comment separates the sampled 40 runs from the extra cancellation | inline | d3cfe69 |
| T2 | S2 | `odd/tasks/macos-leg-timeout.md`: an appended Log entry names the pin's line after the edit (432, with 428 the comment now there); no existing entry is rewritten | inline | d3cfe69 |
| T3 | S2 | closeout after the merge: the `B38` row and section leave `odd/tasks/open-backlog.md` with a Log entry of that page recording the batch, and this document's Log gains its closeout entry | inline | — |
| J1 | plan | `PAIR`, two blind judges | inline | — |
| J2 | PR body | `SINGLE` | inline | — |

The `Commit` cells are a snapshot: each fills with the commit that lands its task as the branch moves.

## Log

- L1 — «esto me dijiste anteriormente, continuemos, siempre jueces y rdd: " Backlog en 23 filas. Pendientes
  recomendados en orden: B37, B36, B34 (la regla de los marcadores), y B35 junto a B5 → B4a → B4b; B32 sigue
  esperando. La release sigue siendo tu palabra: nada de lo que cambió está dentro de files (la compuerta y el script
  no se empaquetan)."»
- L2 — J1 on the plan, two rounds (the cap): r1 (\`529ad7e\`, blob \`ee3c3363…\`) — judge A held the facts and flagged no closeout
  task; judge B found T2 directing a rewrite of an existing Log entry, which AGENTS.md forbids (the Log is append-only),
  and the missing closeout task. r2 (\`e49f73a\`, blob \`e17120a6…\`) — judge A zero rows; judge B one row: T3 named one
  Log entry and not this document's closeout entry. That last correction is applied here and, the cap being spent, is
  unjudged.
- L3 — T1 and T2 land in `d3cfe69`: the `test-macos` comment separates the 40 sampled runs (queue 606 s, longest run 52 s,
  one job cancelled 902 s with zero steps) from the extra cancellation (attempt 1 of run `49275654342`, re-run since);
  the pin's post-edit line 432 is appended as `L7` of `odd/tasks/macos-leg-timeout.md`, no entry rewritten. Measured:
  `tests/ci-coverage.test.js` and `tests/docs-contract.test.js` 47/47.
- L4 — J2 on the pull-request body, two rounds (the cap): r1 found the body attributing the job ids to the `ci.yml`
  comment, which names only the run and attempt (corrected: the ids are cited from S1 of this record); r2 returned zero
  rows.
- L5 — T3 lands here: the `B38` row and section left `odd/tasks/open-backlog.md`, `L41` records the batch, and the
  merge is `#703` into `fae04e5`. The native review `review-0663892a7368cf7d` approved (lens readability) and burned.
