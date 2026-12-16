# B4a — the cost of one full field run, measured

Branch `docs/field-harness-measurement`. The row is `B4a` of `odd/tasks/open-backlog.md`; this batch answers its
"Measured before it is written" paragraph and writes no harness.

## Specs

- S1 — the row's own requirement, quoted verbatim: "`N`, the wall clock of one full run and the disk it needs are
  unknown today. This row is not ready to execute until it carries them, and the owner has already called the full
  run expensive." The three numbers land in `B4a`'s "Measured before it is written" paragraph, with the date, the
  measured set, the funky-secure commit the binary was run from and the condition that makes the numbers stale —
  `odd/tasks/open-backlog.md:27-29` requires the commit, the date and the staleness condition for any row that
  generates a measurement; the stale condition is `B4b`'s (`:129-130`): stale after the first rule change since that
  commit.
- S2 — the set is what the record can still name and clone, stated as it is: the ten of `docs/validation.md:28-34`
  cannot be restored. The record names five slugs among the ten (`yarnpkg/berry` `:29`, `t3-oss/create-t3-app` `:30`,
  `vercel/nextjs-subscription-payments` `:30`, `primefaces/primevue` `:30`, `shadcn-ui/ui` `:31`), one clone label
  with no upstream slug (`repro-steps-indent`, `:94`), and two further slugs only in the rules table
  (`ts-safeql/safeql` `:60`, `cloud-bulldozer/benchmark-operator` `:61`) whose membership in the ten is not recorded.
  The four `workflow-run-artifact` slugs (`pnpm/pnpm`, `nodejs/node`, `vercel/next.js`, `vitejs/vite`; `:129`) are a
  separate panel, explicitly not among the ten, and are not measured here. The measured set is the seven named
  slugs — the five among the ten plus the two rule-table slugs — and `N` is seven with that composition stated, never
  called the ten; the unrecovered members of the ten are stated as unknown, not counted.
- S3 — the pins and the fetch: each repository is pinned to the sha `git ls-remote https://github.com/<slug>.git HEAD`
  answers at measurement time, recorded beside the repository; the two recorded pins (`yarnpkg/berry` at `8f638c0`,
  `shadcn-ui/ui` at `96da9cc`; `docs/validation.md:59`, `:209-211`) are old snapshots: the measurement records each
  beside the fresh pin it uses.
  The clone is a fresh `git init` with **no remote retained**: `git -c core.hooksPath=<empty dir> fetch --depth 1
  https://github.com/<slug>.git <sha>`, then `checkout FETCH_HEAD`; T1 records `git rev-parse HEAD` equal to the pin
  and `git rev-list --count HEAD` equal to 1 (depth 1 proved). If the server refuses an unadvertised sha, that is said
  and the sha actually fetched is recorded as the pin instead.
- S4 — the recipe and its boundary (`docs/field-loop.md`): depth 1 at a pinned sha; hooks disabled through
  `core.hooksPath` on an empty directory; no remote left configured, so nothing pushable exists in the clone; nothing
  from a clone executed, sourced or imported; one scratch directory outside the tree, deleted after. This run is the
  cost measurement, not the harness, and it runs on the owner's host, which has no container engine (`docker` and
  `podman` absent): the host's credentials are reachable from the scan process, which is the part of the boundary the
  host cannot hold and is recorded as such. The path the page names by which a clone can make `scan`'s own
  `pnpm config list --json` fetch and switch a pnpm version is guarded in data before the scan: T2 reads
  `package.json` for `packageManager` and `devEngines.packageManager` — omitting `onFail` leaves pnpm on its documented
  default `pmOnFail: download` (`rfcs/0030-the-guard-both-managers-read/evidence/onfail-and-autoswitch.md:22-24`) — and
  `pnpm-workspace.yaml` for `pmOnFail`; any clone carrying a pnpm declaration (`packageManager: pnpm@…`,
  `devEngines.packageManager`, or `pmOnFail`) is named and not scanned on the host.
- S5 — the measured command is the product's own binary from this repository by absolute path with the clone as cwd —
  `bin/funky-secure.js` is this repository's file, `scan` takes no positional path and audits its `cwd`
  (`src/cli.js:242-245`, `src/commands/scan.js:12-30`), and `docs/field-loop.md:60` requires the absolute path:
  `node <absolute path to this repository>/bin/funky-secure.js scan --scope repo --format json`, its exit code and
  `summary` read. Wall clock: T1 measures each clone's duration, T2 each scan's duration, and the full-run total is
  the sum of the seven clones and the scans that ran, in seconds. Disk is `du -sm` of the clones in MiB (not decimal
  MB).
- S6 — nothing is released and nothing in the product moves: the version, the tag, `src/`, `tests/`, `scripts/` and
  `docs/spec/` stay; no harness is written (`B4a` stays open); the batch lands the row's numbers, a Log entry and
  this document.

## Tasks

| ID | Spec | What | Route | Commit |
|---|---|---|---|---|
| T1 | S2, S3, S4 | Resolve the seven pins (`git ls-remote https://github.com/<slug>.git HEAD`), clone each depth 1 at its pin with hooks disabled and no remote retained into one scratch directory outside the tree, timing each clone; record each pin, the cloned `git rev-parse HEAD`, `git rev-list --count HEAD` = 1 and the clone's file count (`git ls-files | wc -l`) | inline | 5e00373 |
| T2 | S4, S5 | Read each clone's `package.json` for `packageManager` and `devEngines.packageManager` and its `pnpm-workspace.yaml` for `pmOnFail`; a clone carrying a pnpm declaration is named and not scanned on the host; run `node <absolute path>/bin/funky-secure.js scan --scope repo --format json` with each scanned clone as cwd, reading exit code and `summary` and timing each scan; measure the clones' disk with `du -sm` (MiB) | inline | 5e00373 |
| T3 | S1, S2, S3, S4, S5, S6 | Write the numbers into `B4a`'s "Measured before it is written" paragraph in `odd/tasks/open-backlog.md` — N (seven named slugs, composition stated), wall clock (clones plus the scans that ran), disk (MiB), the date, the funky-secure commit, the staleness condition, the seven pins, the members of the ten it cannot name stated as unknown and not counted, the boundary limit and any clone skipped — and an entry in that page's Log; delete the scratch directory | inline | 5e00373 |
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
- L3 — J1 r2 on the corrected plan (blob `1c36e79e…`, frozen at `e577fe4`; one judge relaunched with the freeze named at
  `c376059` after a HEAD move made the first dispatch stop — a faulted attempt under rule 11, spending no round)
  returned eight rows, all confirmed: JD-A-001 and JD-B-002 (`B4b`'s staleness clause is at `:119-120`); JD-A-002 and
  JD-B-001 (`t3-oss/create-t3-app` is at `docs/validation.md:30`); JD-B-003 (the plan asserted today's heads differ from
  the recorded pins before resolving them); JD-A-003 (T3 said "the unrecovered three", the same invented count);
  JD-A-004 (an omitted `onFail` leaves pnpm on the default `pmOnFail: download`, so the screen had to name any pnpm
  declaration); JD-A-005 (the workspace key is `pmOnFail`, not `onFail`). Corrected here, unjudged (the cap of two
  rounds is spent).
- L4 — T1, T2 and T3 landed here: 7 clones depth 1 at their pins (`git rev-parse HEAD` = pin, `rev-list --count HEAD`
  = 1, no remote): berry 3668 files 14239 ms 348 MiB; t3 544 files 2333 ms 6 MiB; vercel 90 files 1633 ms 2 MiB;
  primevue 4824 files 7198 ms 45 MiB; shadcn 6580 files 9019 ms 83 MiB; safeql 456 files 2700 ms 7 MiB;
  benchmark-operator 521 files 2262 ms 3 MiB — 39.4 s and 494 MiB. Screen: t3 (pnpm@10.8.0), primevue (pnpm@9.6.0),
  shadcn (pnpm@10.33.4) and safeql (pnpm@11.4.0) declare a pnpm version and were not scanned; berry, vercel and
  benchmark-operator scanned exit 1 in 670, 604 and 546 ms (1.8 s). The scratch directory was deleted after.
- L5 — J3 r1 on the final record returned one row, confirmed: `5e00373` expanded `B4a`'s paragraph by ten lines, so
  `B4b`'s staleness clause moved to `:129-130` and S1's `:119-120` (true at `1c36e79e`, recorded in `L3`) pointed at
  `**Problem.**`; S1 now cites `:129-130`. On the PR body, J2 r1 returned one row (the summary said all seven were
  scanned; corrected) and J2 r2 one row (the skip was attributed to the host boundary instead of the pnpm
  declaration; corrected in the body, unjudged — the cap of two rounds is spent).
- L6 — J3 r2 on the corrected record (`ddcae35`, blobs `51d75d0b…` / `3d64e48e…`) returned zero rows.
- L7 — the closeout of `B4a` (`odd/tasks/open-backlog.md` `L50`) shifted the lines S1 cited as `:129-130` (the
  staleness clause); they are now `:97-98`. This record is not rewritten; the citation is historical.
- L8 — the `B4b` closeout moved the lines this record cites in `docs/validation.md`: the ten-clone paragraph
  `:28-34` is still `:28-34`, the five slugs at `:29`, `:30`, `:30`, `:30` and `:31` are still `:29`, `:30`, `:30`,
  `:30` and `:31`; `repro-steps-indent` `:94` is still `:94`; the rule-table slugs `ts-safeql/safeql` `:60` and
  `cloud-bulldozer/benchmark-operator` `:61` are still `:60` and `:61`; the `no-bot-auto-merge` pin `:59` is still
  `:59`; the re-derived pins `:209-211` are now `:208-210`; and the four `workflow-run-artifact` slugs' `:129` is gone
  with the Not verified row, now regenerated under Totals at `:229` (rows `:238-241`). The historical `:30` citation in
  `L3` remains as written.
