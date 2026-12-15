# B4a — the cost of one full field run, measured

Branch `docs/field-harness-measurement`. The row is `B4a` of `odd/tasks/open-backlog.md`; this batch answers its
"Measured before it is written" paragraph and writes no harness.

## Specs

- S1 — the row's own requirement, quoted verbatim: "`N`, the wall clock of one full run and the disk it needs are
  unknown today. This row is not ready to execute until it carries them, and the owner has already called the full
  run expensive." The three numbers land in `B4a`'s "Measured before it is written" paragraph, with the date, the
  measured set, the funky-secure commit the binary was run from and the condition that makes the numbers stale —
  `odd/tasks/open-backlog.md:27-29` requires the commit, the date and the staleness condition for any row that
  generates a measurement; the stale condition is `B4b`'s (`:117-118`): stale after the first rule change since that
  commit.
- S2 — the set is what the record can still name and clone, stated as it is: the ten of `docs/validation.md:28-34`
  cannot be restored. The record names five slugs among the ten (`yarnpkg/berry` `:29`, `t3-oss/create-t3-app` `:29`,
  `vercel/nextjs-subscription-payments` `:30`, `primefaces/primevue` `:30`, `shadcn-ui/ui` `:30-31`), one clone label
  with no upstream slug (`repro-steps-indent`, `:94`), and two further slugs only in the rules table
  (`ts-safeql/safeql` `:60`, `cloud-bulldozer/benchmark-operator` `:61`) whose membership in the ten is not recorded.
  The four `workflow-run-artifact` slugs (`pnpm/pnpm`, `nodejs/node`, `vercel/next.js`, `vitejs/vite`; `:129`) are a
  separate panel, explicitly not among the ten, and are not measured here. The measured set is the seven named
  slugs — the five among the ten plus the two rule-table slugs — and `N` is seven with that composition stated, never
  called the ten; the unrecovered members of the ten are stated as unknown, not counted.
- S3 — the pins and the fetch: each repository is pinned to the sha `git ls-remote https://github.com/<slug>.git HEAD`
  answers at measurement time, recorded beside the repository; the two recorded pins (`yarnpkg/berry` at `8f638c0`,
  `shadcn-ui/ui` at `96da9cc`; `docs/validation.md:59`, `:209-211`) differ from today's heads and are stated, not used.
  The clone is a fresh `git init` with **no remote retained**: `git -c core.hooksPath=<empty dir> fetch --depth 1
  https://github.com/<slug>.git <sha>`, then `checkout FETCH_HEAD`; T1 records `git rev-parse HEAD` equal to the pin
  and `git rev-list --count HEAD` equal to 1 (depth 1 proved). If the server refuses an unadvertised sha, that is said
  and the sha actually fetched is recorded as the pin instead.
- S4 — the recipe and its boundary (`docs/field-loop.md`): depth 1 at a pinned sha; hooks disabled through
  `core.hooksPath` on an empty directory; no remote left configured, so nothing pushable exists in the clone; nothing
  from a clone executed, sourced or imported; one scratch directory outside the tree, deleted after. This run is the
  cost measurement, not the harness, and it runs on the owner's host, which has no container engine (`docker` and
  `podman` absent): it holds every part of the boundary the host allows and records the one it cannot — the host's
  credentials are reachable from the scan process. Before `scan` runs in a clone, T2 reads the clone's `package.json`
  and `pnpm-workspace.yaml` as data for `devEngines.packageManager` and `onFail`: a clone declaring `onFail: download`
  is named and not scanned on the host; the scanned clones inherit only the product's own probe
  `pnpm config list --json` and its measured boundary.
- S5 — the measured command is the product's own binary from this repository by absolute path with the clone as cwd —
  `bin/funky-secure.js` is this repository's file, `scan` takes no positional path and audits its `cwd`
  (`src/cli.js:242-245`, `src/commands/scan.js:12-30`), and `docs/field-loop.md:60` requires the absolute path:
  `node <absolute path to this repository>/bin/funky-secure.js scan --scope repo --format json`, its exit code and
  `summary` read. Wall clock: T1 measures each clone's duration, T2 each scan's duration, and the full-run total is
  the sum of the seven clones and the seven scans, in seconds. Disk is `du -sm` of the clones in MiB (not decimal MB).
- S6 — nothing is released and nothing in the product moves: the version, the tag, `src/`, `tests/`, `scripts/` and
  `docs/spec/` stay; no harness is written (`B4a` stays open); the batch lands the row's numbers, a Log entry and
  this document.

## Tasks

| ID | Spec | What | Route | Commit |
|---|---|---|---|---|
| T1 | S2, S3, S4 | Resolve the seven pins (`git ls-remote https://github.com/<slug>.git HEAD`), clone each depth 1 at its pin with hooks disabled and no remote retained into one scratch directory outside the tree, timing each clone; record each pin, the cloned `git rev-parse HEAD`, `git rev-list --count HEAD` = 1 and the clone's file count (`git ls-files | wc -l`) | inline | — |
| T2 | S4, S5 | Read each clone's `package.json` and `pnpm-workspace.yaml` for `devEngines.packageManager`/`onFail` (a clone declaring `onFail: download` is named and not scanned); run `node <absolute path>/bin/funky-secure.js scan --scope repo --format json` with the clone as cwd, reading exit code and `summary` and timing each scan; measure the clones' disk with `du -sm` (MiB) | inline | — |
| T3 | S1, S2, S3, S4, S5, S6 | Write the numbers into `B4a`'s "Measured before it is written" paragraph in `odd/tasks/open-backlog.md` — N (seven named slugs, composition stated), wall clock (clones plus scans), disk (MiB), the date, the funky-secure commit, the staleness condition, the seven pins, the unrecovered three, the boundary limit — and an entry in that page's Log; delete the scratch directory | inline | — |
| J1 | plan | `PAIR`, two blind judges | inline | — |
| J2 | PR body | `SINGLE` | inline | — |
| J3 | closeout | `SINGLE`, `jd-judge-a`, on the final record when T1–T3 are done | inline | — |

The `Commit` cells are a snapshot: each fills with the commit that lands its task as the branch moves.

## Log

- L1 — «dale, continua, sin release.»
- L2 — J1 r1 on the plan (`7e10e8d`, blob `2fdfcb7f…`, 48 lines) returned eleven rows from the two judges, all confirmed
  after the parent verified each: JD-A-001 and JD-B-003 (an OS-temp scratch directory did not hold the page's boundary
  — a fresh `git init` with no remote retained, hooks off, the host has no container engine and that limit is stated,
  and `onFail: download` is screened in the clone's data before scanning); JD-A-002 (`bin/funky-secure.js` is this
  repository's file and `scan` audits its `cwd`, so the command is the absolute path with the clone as `cwd`);
  JD-A-003 (the row must carry the funky-secure commit, the date and the staleness condition); JD-A-004 and JD-B-002
  (the ten cannot be restored and the lost-three arithmetic was invented; `ts-safeql/safeql` and
  `cloud-bulldozer/benchmark-operator` are rule-table slugs with no recorded ten-membership); JD-A-005 (`L4` is
  `:64-74`, not `:64-75`); JD-A-006 (`du -sm` is MiB, not MB); JD-A-007 (clone timing belongs to T1, scan timing to T2);
  JD-B-001 (the record also names the four `workflow-run-artifact` slugs, a separate panel explicitly not among the
  ten); JD-B-004 (the pin is fetched by sha into a `git init`, `FETCH_HEAD` checked and `rev-list --count HEAD` = 1).
  Corrected here: S1–S5, T1–T3.
