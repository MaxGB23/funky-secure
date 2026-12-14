# home-path-families

`B24` of `odd/tasks/open-backlog.md`: the tree gate knew one spelling of a home directory, `Users` and a separator.
This batch gives the pattern the two families that carry a name (`/home/<name>`, `~<name>`), decides and records the
three that carry none, and moves the wider shape the renderer needs into the module, where it is documented as
*not* the gate's rule.

**The contract is `.judge/j1-b24/plan-v3.md` (`15371e32…`), frozen after two `PAIR` rounds of judges.** This document
quotes the specs; where they differ, the contract wins and the difference is a defect.

## Specs

**S1 — the row's criterion, quoted.** "One alternative per family in the same pattern, each with a mutation that
reddens it, the allowlist unchanged, and the rows `docs/validation.md` can then delete actually deleted."

**S2 — one module owns both shapes, and only one of them offends.** `scripts/home-path.js` exports `HOME` (what the
gate and its three capture readers refuse) and `HOME_SHAPED` (`/(?:Users|home)[\\/]+([^\\/:]+)/gi`, what the renderer
redacts). `tests/migrate.test.js:25` and `tests/render-path.test.js:354` hold that second pattern today; both import
it and the copies die.

**S3 — the allowlist does not move.** Eight entries in `docs/testing.md`; no ninth, whatever the pattern learns.

**S4 — every fixture is split inside the capture.** `['/home/', 'acct']`, `['~', 'acct']`, `['Users', '\\', 'acct']`
— never a whole path assembled, because `.join('')` on a whole path still writes it into the file the gate reads.

**S5 — the record is append-only.** `I-118` is superseded by a new row, never edited; the Log is appended to.

**S6 — the sweep is the adopted pattern.** Every tree claim by running the pattern over `git ls-files`; every
`git grep` with `MSYS_NO_PATHCONV=1` or a leading-slash-free spelling, and a control that proves the instrument sees.

## Tasks

| Task | Specs | What | Where |
|---|---|---|---|
| T1 | S2, S6 | the pattern, the boundary, the named groups, `HOME_SHAPED` | `scripts/home-path.js` |
| T2 | S1, S4 | sixteen cases, each split inside the capture | `tests/docs-contract.test.js` |
| T3 | S1 | six mutations, each with its blast radius | recorded for `L28` |
| T4 | S1, S3, S5 | the live pages, by their real spans | `docs/testing.md`, `docs/validation.md`, `CONTRIBUTING.md` |
| T5 | S5 | `I-124`, `L28`, the row leaving the table | `docs/decisions.md`, `odd/tasks/open-backlog.md` |
| T6 | S6 | independent verification before the pull request | `gentle-ai-verify` |

## Log

- L1 — the owner's word for this batch, verbatim: "Dale, sigamos el orden recomendado, para que sea revisable.
  Recuerda jueces y rdd siempre". The order is the one the handoff memory names: `B24` after `B31`.
- L2 — `J1`, two `PAIR` rounds before the first source write. Round 1 refuted the plan's own pattern: the tilde class
  inherited from `Users` admits digits and reddened 32 tracked lines (`~5.9.2`, `~400`, `~1m42s`), and it found the
  tree count was an MSYS artifact — `git grep -e '/home/'` answers 0 over a tree of ten on Git Bash. Round 2 accepted
  the letter-leading cure, refused the first version of the readers fix (importing `HOME` would leave the helpers
  seeing zero captures on POSIX), and named the `>` boundary a shell redirect needs. Contract frozen as
  `.judge/j1-b24/plan-v3.md` (`15371e32…`), 0 blockers after round 2.
- L3 — `T1`-`T4` implemented. `HOME` carries three leading forms with named groups; `HOME_SHAPED` is the renderer's
  reader and the two copies in `tests/migrate.test.js` and `tests/render-path.test.js` are imports; seventeen fixtures
  in three tests; the three live pages name the forms. Measured: 1141 to 1144 tests, goldens unchanged, packed set
  unchanged, the adopted pattern over 386 tracked text files gives 83 hits and 0 offences (79 `Users`, 4 `/home`,
  0 tilde), six mutations each with its blast radius, the module restored to the same `sha256`.
  **Two defects, recorded rather than excused**: the red was observed after the module was written (attributed against
  the previous module in a temp copy, but not test-first), and a scratch file was left at the root of the user
  profile, removed by the parent after printing its contents. The contract mispredicted two things and the
  measurements correct them: dropping the `/home` boundary does not redden the redirect case (removing a boundary can
  only add matches) and the `10 lines` sweep was a number taken at `main`, not on this branch.
- L4 — the gate refused the record itself twice, and both were mine: a registry row split across two physical lines,
  and a prose example naming an account (`acct`) where a placeholder belongs. `I-124` and `L28` carry the batch; the
  `B24` row and this section leave `odd/tasks/open-backlog.md`.
