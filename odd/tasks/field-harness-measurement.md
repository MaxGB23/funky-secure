# B4a — the cost of one full field run, measured

Branch `docs/field-harness-measurement`. The row is `B4a` of `odd/tasks/open-backlog.md`; this batch answers its
"Measured before it is written" paragraph and writes no harness.

## Specs

- S1 — the row's own requirement, quoted verbatim: "`N`, the wall clock of one full run and the disk it needs are
  unknown today. This row is not ready to execute until it carries them, and the owner has already called the full
  run expensive." The three numbers land in `B4a`'s "Measured before it is written" paragraph, with the date and the
  measured set.
- S2 — the set is what the record can still name: the seven named slugs (`yarnpkg/berry`, `t3-oss/create-t3-app`,
  `vercel/nextjs-subscription-payments`, `primefaces/primevue`, `shadcn-ui/ui`, `ts-safeql/safeql`,
  `cloud-bulldozer/benchmark-operator`). The ten cannot be restored from the tree: two members are unnamed and one is
  a clone label with no upstream slug (`docs/validation.md:28-32`, `:92-94`; `odd/tasks/validation-measured.md:64-75`).
  `N` is the count of what the record names, and the three lost names are stated, never invented.
- S3 — the pins: each repository is pinned to the sha `git ls-remote https://github.com/<slug>.git HEAD` answers at
  measurement time, recorded beside the repository; where the record holds an older pin (`yarnpkg/berry` at `8f638c0`,
  `shadcn-ui/ui` at `96da9cc`; `docs/validation.md:59`, `:209-211`) the fresh pin is used and the difference stated. No
  sha is written from memory.
- S4 — the recipe of `docs/field-loop.md`: each clone is depth 1 at its pinned sha, hooks disabled, files never
  executed or sourced, in one scratch directory outside the tree, deleted after. The product's one exception is
  `pnpm config list --json`, which `scan` itself runs (`docs/field-loop.md` `## Where the loop runs, and what it may
  read`).
- S5 — the measured command is the product's own: `node bin/funky-secure.js scan --scope repo --format json` in each
  clone (the command `docs/validation.md`'s rows were measured with), its exit code and `summary` read. Wall clock is
  clone time plus scan time, measured with a clock; disk is the size of the clones on disk; both carry their unit
  (seconds and MB).
- S6 — nothing is released and nothing in the product moves: the version, the tag, `src/`, `tests/`, `scripts/` and
  `docs/spec/` stay; no harness is written (`B4a` stays open); the change is the row's numbers, a Log entry and this
  document.

## Tasks

| ID | Spec | What | Route | Commit |
|---|---|---|---|---|
| T1 | S2, S3, S4 | Resolve the seven pins (`git ls-remote https://github.com/<slug>.git HEAD`), clone each depth 1 at its pin with hooks disabled into one scratch directory outside the tree; record each sha and the clone's file count (`git ls-files | wc -l`) | inline | — |
| T2 | S5 | Run `node bin/funky-secure.js scan --scope repo --format json` in each clone, reading exit code and `summary`; measure clone and scan wall clock per repository and the total, and the clones' disk size (`du -sm`) | inline | — |
| T3 | S1, S2, S3, S6 | Write the numbers into `B4a`'s "Measured before it is written" paragraph in `odd/tasks/open-backlog.md` — N, wall clock, disk, the date, the seven pins, the lost three — and an entry in that page's Log; delete the scratch directory | inline | — |
| J1 | plan | `PAIR`, two blind judges | inline | — |
| J2 | PR body | `SINGLE` | inline | — |
| J3 | closeout | `SINGLE`, `jd-judge-a`, on the final record when T1–T3 are done | inline | — |

The `Commit` cells are a snapshot: each fills with the commit that lands its task as the branch moves.

## Log

- L1 — «dale, continua, sin release.»
