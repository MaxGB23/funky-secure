# Generated field measurement (B4b)

Turns B4b's two hand measurements in `docs/validation.md` into marked blocks generated from the field harness's
JSON: the default measured run and the `--only workflow-run-artifact` slice, byte-identical on rerun, with a
measured-at/stale-after stamp. Taken now at the owner's instruction; B4b's own trigger (a rule change) has not fired.

## Specs

- S1 — the backlog requirement, verbatim from `odd/tasks/open-backlog.md` (`## B4b — The generated measurement`):

  > **Success criterion.** The measured section regenerates between markers from the harness's output, with `--only
  > workflow-run-artifact` covering the four-repository row separately; two runs on the same state produce byte-identical
  > output; the section states `measured at <commit> on <date>` and the staleness condition — stale after the first rule
  > change since that commit.
  >
  > **Docs.** Modifies `docs/validation.md`, the measured section only, plus the pinned commits beside the table.

- S2 — the generator command `scripts/gen-field-measurement.js`:
  - usage `node scripts/gen-field-measurement.js [--check] [--doc <path>] [--harness <path>] [--help]`; the default
    `--doc` is `docs/validation.md` and the default `--harness` is `scripts/field-round.js`, both resolved from the
    script's own location, never from the working directory; the git repository root is found by
    `git rev-parse --show-toplevel` run with the target document's directory as its cwd (the target document must lie
    inside that root, or the generator exits 1 naming it); `--help` prints usage and exits 0;
  - it runs the harness twice with `process.execPath`, from that repository root, with a bounded timeout: first
    `<harness> --format json`, then `<harness> --only workflow-run-artifact --format json`; each must exit 0 and parse
    as JSON, or the generator writes to stderr a message prefixed `gen-field-measurement: ` naming the failed run and
    exits 1 with the document untouched;
  - a parsed run is accepted only when `clones` is an array, every clone has `status:"cloned"`, neither the clone nor
    its `scan` carries `error`, and every clone has `scan.report` with a `findings` array; otherwise it exits 1 naming
    the slug and the error, document untouched; the default run's `slice` must be `null`, the second run's `slice`
    must be `["workflow-run-artifact"]`;
  - with no `--check` it rewrites only the text between the two marker pairs of S3 in the document and writes that
    file; with `--check` it writes nothing and exits 0 when both marked regions already equal the computed blocks,
    1 otherwise, naming the differing block on stderr; usage errors exit 2; any other error exits 1;
  - it never writes anywhere else, never commits, never calls the network itself.

- S3 — markers and rendered blocks. The document carries two marker pairs, each marker on a line of its own:

  ```
  <!-- field-measurement:totals:start -->
  <!-- field-measurement:totals:end -->
  <!-- field-measurement:workflow-run-artifact:start -->
  <!-- field-measurement:workflow-run-artifact:end -->
  ```

  Each pair must occur exactly once, start before end; a missing marker or a reversed pair is an error (exit 1,
  document untouched). The generator replaces only the text strictly between the markers (leaving the marker lines and
  every byte outside them alone); the text it writes starts immediately after the start marker's newline and ends
  with a newline before the end marker.

  The `totals` block, from the default run, is:

  ```
  measured at `<short-sha>` on <YYYY-MM-DD>; stale after the first rule change since that commit.

  | clone | pin | total findings (rows in `--format json`) | distinct rules that skipped |
  |---|---|---|---|
  | `<slug>` | `<pin>` | <total findings> | <distinct skipped rules> |
  ...one row per clone, in the harness JSON's clone order...

  The command behind the counted columns is `scan --scope repo --format json` in each clone; the pins are the
  trigger map's (`scripts/field-round-map.json`).
  ```

  The `workflow-run-artifact` block, from the second run, has the same stamp line and the same four columns, one row
  per clone in harness JSON order, and its closing line is "The command behind the counted columns is
  `scan --scope repo --only workflow-run-artifact --format json` in each clone.".

  A row's `<total findings>` is `scan.report.findings.length`; its `<distinct skipped rules>` is the count of distinct
  `finding.rule` values among `scan.report.findings` whose `status` is `skip`. Slugs and pins are written in backticks
  exactly as the harness JSON gives them.

- S4 — the stamp and determinism:
  - `<short-sha>` is `git rev-parse --short HEAD` and `<YYYY-MM-DD>` is `git show -s --format=%cs HEAD` (the committer
    date), both read with git in the repository root that contains the target document (S2); no wall clock, no run
    timestamp, no random value enters the output, so the same HEAD and the same harness JSON produce byte-identical
    blocks on any day;
  - before measuring, the generator refuses (exit 1, message naming each offending path, document untouched) when
    `git status --porcelain --untracked-files=no` in that root reports any tracked path other than the target
    document's path relative to that root, so the stamped commit describes the code that produced the measurement; an
    untracked-only tree does not block; a target document outside the root or not tracked in it is refused;
  - both blocks carry the same stamp line, so each marked region states `measured at <commit> on <date>` and the
    staleness condition.

- S5 — the harness screen no longer withholds a repo-scope scan (`scripts/field-round.js`):
  - a clone's pnpm declaration is still read as data by the five shapes of the B4a screen and still recorded in its
    `declaration` field, and a screen read failure is still that clone's `error`; but a declaration no longer skips
    the scan: when `scanIds.length > 0` every cloned clone is scanned, declared or not; a command-only slice
    (`scanIds` empty) still clones and names without a scan;
  - why: the only package-manager commands of `scan` are reached through machine facts (`src/lib/probes.js:16-17`,
    `:237`, `:258`; `src/lib/targets.js:301-304`), and `collectScan` sets `machine = null` for `--scope repo`
    (`src/lib/scan.js:96`), the only scope the harness invokes, so a repo-scope scan runs no package manager whatever
    a clone declares; at their map pins an explorer reading raw.githubusercontent.com preliminarily reported pnpm
    declarations on `pnpm/pnpm`, `vercel/next.js` and `vitejs/vite` — not a recorded measurement; the live run's
    `declaration` fields settle only which clones carry a declaration the screen reads (a null declaration does not
    tell an absent manifest from a non-declaring or unparseable one) — and if the declarations hold the old rule
    would have left the `workflow-run-artifact` slice mostly unscanned, unable to measure the four-repository class;
    this supersedes only the "is not scanned" outcome of the B4a screen — declaration reading, recipe, hooks, pins,
    JSON shape and exit codes are unchanged, and the feature record `odd/tasks/field-harness.md` is appended to,
    never rewritten (S10);
  - the tests in `tests/field-round.test.js` that asserted a declared clone is left unscanned are updated to assert
    it is scanned with its declaration still reported; the stub scans stay offline.

- S6 — `docs/validation.md` edits:
  - in `## Totals, and the mistake this page made once`: the first paragraph (the 89/68/206/96 story) stays verbatim;
    the last sentence of the `Re-derived at 219608c` paragraph ("The table states today's numbers; the note above
    keeps the old ones as the history it is.") becomes: "Those were the numbers at `219608c`; the generated block
    below states the numbers at the map's pins, and the note above keeps the old ones as the history it is."; the
    five-row hand table and the sentence "The command behind both columns is `scan --scope repo --format json` in
    each clone." are replaced by the `totals` marker pair with the generated block;
  - directly after that block, a new subheading `### The four-repository \`workflow-run-artifact\` measurement` and a
    one-sentence paragraph "The four repositories' own workflows, measured with the harness's slice and the pinned
    commits of the trigger map:" followed by the `workflow-run-artifact` marker pair with the generated block;
  - in the `workflow-run-artifact` row under `## The rules, exercised against real code`: the closing sentence "The
    four-repository field measurement this row used to report — the clone counts, the `id-token: write` threshold
    change and the unparseable `contributor-guidance.yml` (#266) — has no clone on disk and is in *Not verified —
    deliberately, and why* below" becomes "The four-repository field measurement this row used to report — the clone
    counts, the `id-token: write` threshold change and the unparseable `contributor-guidance.yml` (#266) — is
    regenerated under *Totals, and the mistake this page made once* below."; the row's first cell is unchanged;
  - the row `| The four-repository \`workflow-run-artifact\` field measurement | … |` is removed from
    `## Not verified — deliberately, and why`; nothing else in `docs/validation.md` changes in this feature (live
    citations in other files that the move makes stale are repaired in T3 under the repository's citation rule);
  - keep the existing historical prose and pins (`219608c`, `8f638c0`, `96da9cc`, `e923280`, `33c105a`) as the
    history they are; the generated blocks carry the current pins beside the table.

- S7 — the trigger map and its anchor: after S6, `scripts/field-round-map.json` is updated to match exactly what
  `deriveTriggerMap` in `tests/field-round.test.js` derives from the edited page; the anchor test is the authority
  on every entry, never a hand-written delta. Expected consequences the update must follow wherever the derivation
  takes them: the two new totals rows under `## Totals, and the mistake this page made once` join the rows of every
  trigger whose clones include `ts-safeql/safeql` or `cloud-bulldozer/benchmark-operator`; the removed Not verified
  row leaves `workflow-run-artifact`'s rows; the regenerated totals row for `vercel/nextjs-subscription-payments` no
  longer carries the "specifiers `pin` can pin" cell, so the `pin` command stops naming it and may lose that clone;
  the removed row carried `scan --scope repo --only workflow-run-artifact`, so the `scan` command's clones and rows
  shrink; and rows appended per clone follow the clone order (e.g. `exact-versions`). No entry is excepted; the
  marker comments and the new `###` subheading change no derivation.

- S8 — tests (offline, no clock, no network, no new dependency):
  - new `tests/field-measurement.test.js` covers: the rendered `totals` and `workflow-run-artifact` blocks from fixed
    harness-shaped JSON (row order, total findings, distinct skipped rules, backticked slugs and pins, both closing
    lines, exact stamp sentence), two renders from the same input byte-identical, marker replacement leaves every
    byte outside the markers alone, `--check` exits 0 on equal and 1 on drift without writing, a missing, duplicated
    or reversed marker pair fails leaving the document untouched, a non-zero/unparseable/failed-clone harness result
    fails leaving the document untouched, a dirty tracked path other than the document is refused, a tree whose
    only modified tracked path is the target document is accepted (the T2 path), a target document outside the git
    root or untracked in it is refused, and the `--help`/usage exit codes; CLI cases run with `--doc` and `--harness`
    against a temporary git repository and a stub harness script inside a temp directory;
  - `tests/field-round.test.js` updates the screen cases for S5; the rest of the suite, `scripts/home-path.js` over
    the touched files, and the docs-contract test stay green.

- S9 — live measurement and evidence: after the T1 code commit, T2 first edits `docs/validation.md` in the working
  tree — both marker pairs and the S6 prose edits — and leaves them uncommitted, so `HEAD` stays the T1 code commit
  and the target document is the only modified tracked path (allowed by S4); running
  `node scripts/gen-field-measurement.js` then fills both blocks at that T1 commit's short sha and committer date,
  with the map's current pins and the actual counts of the seven `measured` clones and the four
  `workflow-run-artifact` clones; a second immediate run is byte-identical (same file hash) and `--check` exits 0;
  only after that does S7 update `scripts/field-round-map.json`, and the generator is not run again in T2; the run's
  wall time and any clone failure are recorded in this Log, and a failed clone or unparseable output stops T2 rather
  than writing a partial photo. No pin is refreshed by this feature: the table carries the map's pins from B4a.

- S10 — boundaries and closeout: only `scripts/gen-field-measurement.js`, `scripts/field-round.js`,
  `scripts/field-round-map.json`, `tests/field-measurement.test.js`, `tests/field-round.test.js`,
  `docs/validation.md` and the records named here change; `src/`, `bin/`, `package.json`, `rfcs/`, `skills/` and the
  rest of `docs/` stay untouched (except live citations under T3's sweep and `docs/testing.md` if its `:173`
  citation moved); tests stay offline and the only network use is the owner-authorized live measurement run; no
  release; commits are English Conventional Commits on `feat/generated-measurement`, one work unit per task; at
  closeout the Logs of `odd/tasks/field-harness.md` (S5 superseded) and the moved-citation records are appended to,
  never rewritten; `B4b`'s row and section leave `odd/tasks/open-backlog.md` with an `L` entry, J2 (single) judges
  the PR body and J3 (single) the closeout, cap two rounds each, and the PR opens with `open-pr.js` and merges only
  on all-green `gh pr checks`.

## Tasks

- T1 — S2–S5, S8: `scripts/gen-field-measurement.js`, S5 change in `scripts/field-round.js`, generator tests, screen
  test updates | worker | `556a4a1`, `3bbddd4`, `10d038e`, `556093f`, `98e0720`
- T2 — S6, S7, S9: markers and prose first in the working tree, live run twice and `--check` at the T1 commit, then
  map update, anchor + full suite + home-path green | inline | `88380af`
- T3 — S10 closeout: citation sweep and Log entries, J2/J3, PR, merge, backlog row/section removal, memory | inline |
  `9be395a`

## Log

- L1 — the owner's request, verbatim: "continuemos con el sig, junto a jueces y rdd, misma estrategia"
- L2 — J1 r1 (A `mxpfvqs8-p-2u9i`, B `mxpfvqsc-q-tvwk`) returned six rows, all confirmed and corrected in this
  order: JD-B-001 (T2 ordering: the byte-identical rerun and `--check` run before the map update, never after, so
  the dirty map cannot trip S4); JD-A-001 (S7 wrongly claimed only two triggers moved; the anchor derivation is the
  authority and the expected consequences now name `pin`, `scan` and row order); JD-A-002 (the git root follows
  `git rev-parse --show-toplevel` from the target document's directory, so temp-repo CLI tests and the real tree
  share one rule); JD-A-003 (the four pins' pnpm declarations are an explorer's preliminary raw read, confirmed by
  the live run's `declaration` fields, not a recorded measurement; the relaxation rests on `machine = null` at repo
  scope); JD-A-004 (T2 edits the markers and prose uncommitted first, so the live run stamps the T1 code commit);
  JD-A-005 (a reversed marker pair is a named S8 test). T1 is routed to a worker under the context backstop.
- L3 — J1 r2 (A `mxpgeyws-r-f5ms`, B `mxpgeywy-s-ptqc`): B returned zero rows; A returned two, both confirmed and
  corrected here, unjudged because the cap of two rounds is spent: JD-A-001 — S8 now names the cases for a tree whose
  only modified tracked path is the target document (the T2 path) and for a target document outside the git root or
  untracked in it; JD-A-002 — S5 now says the live run's `declaration` fields settle only which clones carry a
  declaration the screen reads, a null declaration telling nothing about manifest presence.
- L4 — T1 implementation and its native reviews: `556a4a1` (worker; focused 58 tests 57/1, suite 1222 1220/2/0).
  Lineage `review-e9cb2140146c7115` (high, four lenses, 1324 lines, budget 200): refuter required one bounded
  correction (R3-001/R4-001/R4-002, symlink/realpath containment and atomic write) → `3bbddd4` (tests 61 58/3/0);
  targeted validator rejected it (fresh temp inode lost permission bits; 0444 target replaceable) → lineage
  `escalated` (diagnostic; repair preflight read-only, no mutation). `10d038e` restored W_OK and POSIX mode
  preservation (tests 63 58/5/0, suite 1227 1221/6/0). New lineage `review-1d8b35d725d566a1` (high, four lenses, 1527
  lines): refuter required one bounded correction (R1-001 stale snapshot, R3-001 symlinked parent component, R4-001
  direct-execution guard under symlink; the correction plan recorded `correction_lines` 170) → `556093f`, whose
  numstat is 134 insertions and 8 deletions (142 diff lines), focused 66 59/7/0, suite 1230 1222/8/0; targeted
  validator approved; acknowledgement burned; 8 advisory findings (non-blocking, separate later work). T2's first live attempt failed on the `vercel/next.js` checkout in Windows (`Filename too long`); the
  harness slice confirmed `core.longpaths=true` fixes it, so `98e0720` adds `-c core.longpaths=true` to `gitArgs` and
  its test assertion; fresh lineage `review-99e3b4e1a6d43a7a` (high, lenses risk/resilience/reliability, 1665 lines)
  was approved directly with 9 advisory findings; acknowledgement burned.
- L5 — T2 live measurement from `98e0720` (the only modified tracked path was `docs/validation.md`): first run
  1 m 39.2 s, second 1 m 37.4 s, both exit 0, `docs/validation.md` sha256
  `8cf3bb9e1cbd563eb954c26e9d11a894c594fa48f1745668d9a4ee419e5fc324` before and after, `--check` exit 0. Stamp
  `measured at \`98e0720\` on 2026-12-15; stale after the first rule change since that commit.`; totals (findings /
  distinct skipped rules): berry 109/3, t3 129/2, vercel 33/6, primevue 75/5, shadcn 281/3, safeql 300/2,
  benchmark-operator 16/3; `workflow-run-artifact` (findings/skipped): pnpm/pnpm 1/0, nodejs/node 1/0, vercel/next.js
  1/0, vitejs/vite 0/0. `scripts/field-round-map.json` synced by the anchor derivation (`exact-versions` row order,
  totals rows for the two new measured clones, Not verified row gone, `pin` and `scan` shrunk). Suite 1230 1222/8/0;
  docs-contract 22/22; home-path 0 on `docs/validation.md`. T2 is `88380af`; assess medium, `reviewDue: false`.
- L6 — T3 closeout edits committed in `9be395a`: the `B4b` index row and section left `odd/tasks/open-backlog.md`
  (17 rows and 17 sections remain), the settled bullet naming the clone rows was rewritten without `B4b`, live
  citations were refreshed (`docs/testing.md:173` → `docs/validation.md:264-273`; the `B12` citation `:237` → `:259`;
  `:105` unchanged), `L51` was appended to the open backlog's Log, `L9` to `odd/tasks/field-harness.md` (S5's "is
  not scanned" superseded, `core.longpaths=true`, `:129` gone with the Not verified row) and `L8` to
  `odd/tasks/field-harness-measurement.md` (cited lines old → new, `:129` removed); docs-contract 22/22; home-path 0
  on the four files. Next: J2 on the PR body, J3 on this record, then the PR.
- L7 — J2 r1 and J3 r1 returned two rows each, all confirmed and corrected: J2 JD-A-001 — the PR body claimed a
  plan approval and acknowledgement that no file in the frozen tree records, so the clause was removed; J2
  JD-A-002 — `odd/tasks/field-harness.md` `L9` said `:49-63` was unchanged while `:63` was rewritten, corrected in
  place before merge; J3 JD-A-001 — the citation sweep missed `odd/tasks/release-0.13.0.md:20`
  (`docs/validation.md:133-136` → `:132-135`) and `odd/tasks/field-loop-every-rule.md:92` (`:167-179` → `:166-178`),
  so `L11` and `L8` were appended to those closed records and `L52` to the open backlog; J3 JD-A-002 — `L4` now
  separates the planned `correction_lines` 170 from `556093f`'s 134+/8− numstat (142 diff lines). r2 follows.
- L8 — PR #717 opened (issue #716); checks red on Windows and macOS because the temporary fixture path reached the
  repository through an alias above the root (`RUNNER~1` vs `runneradmin`; `/var` vs `/private/var`) and the lexical
  containment rejected the valid document. `24d0f07` canonicalizes the root and the document for containment,
  tolerates aliases above the repository while still refusing symlink components inside it, and adds a POSIX alias
  regression test; suite 1231 tests (1222 pass, 9 skip, 0 fail), focused 67 tests (59 pass, 8 skip, 0 fail). J2 r2
  returned one row (body stale: `L1`–`L6`, missing `L52`, `L11`, `L8`): body updated unjudged after the cap; J3 r2
  returned zero rows. Pushed for re-CI.
