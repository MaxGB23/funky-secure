# B4a — the field harness: pinned clones, a slice, and the trigger map

Branch `feat/field-harness`. The row is `B4a` of `odd/tasks/open-backlog.md`; this batch builds the harness its success
criterion names and lands the row.

## Specs

- S1 — the row's own requirement, quoted verbatim: "One command that clones repositories at pinned commits and runs
  `scan --only <ids>` against them, plus a **trigger map** — a table from a touched rule or command to the clones and
  rows it invalidates — plus a partial mode (`field-round --only <id>`) so a batch runs the slice its diff owes and
  never the whole set. The map is the deliverable the owner's "only when required" needs; prose is not a map." Its
  Docs line is also in force: "Creates the harness under `scripts/`; its header repeats the rule of `docs/field-loop.md`,
  because the person running it reads the script, and this row does not rewrite the page."
- S2 — what moves: creates `scripts/field-round.js` (the command), `scripts/field-round-map.json` (the trigger map as
  data), `tests/field-round.test.js` (its tests) and `odd/tasks/field-harness.md` (this document); edits
  `odd/tasks/open-backlog.md` only for the closeout (S10). Nothing else moves: `src/`, `bin/`, `docs/`, `skills/`,
  `rfcs/` and `package.json` are untouched, no packed path changes (`package.json` `files` names no `scripts/` path;
  `scripts/home-path.js:22`), `docs/field-loop.md` is not rewritten, and nothing is released (the release waits on the
  owner's word, `L10` of `odd/tasks/open-backlog.md`).
- S3 — the command and its surface (`scripts/field-round.js`, ESM as `package.json:10`, run with
  `node scripts/field-round.js`):
  - with no `--only`: the measured run — clones every entry of the map whose `set` is `measured` (the seven of `B4a`'s
    measured paragraph, recorded in `odd/tasks/field-harness-measurement.md` `L4`) and scans each that passes S5 with
    `scan --scope repo --only <ids> --format json`, the ids being the thirteen rule ids in catalog order
    (`src/rules/index.js:22-36`, entries at `:23-35`); the four `set: "workflow-run-artifact"` entries are not part of
    the default run, because they are the separate four-repository panel (`docs/validation.md:129`), not among the
    measured `N = 7` whose cost `B4a`'s paragraph records, and `B4b` covers that row through `--only
    workflow-run-artifact`;
  - `--only <id>[,<id>…]`: the partial mode; ids are trigger keys of the map — the thirteen rule ids of
    `src/rules/index.js:23-35` and the seven command names of `src/commands/` (`explain`, `init`, `migrate`, `pin`,
    `scan`, `skill`, `start`) — comma-split, trimmed, empty rejected as `scan --only` does (`src/cli.js:71`,
    `:212-217`); an id that is not a trigger key exits 2 naming it (cf. `src/lib/policy.js:186-197`); the slice's
    clones are the union of the selected keys' `clones` (any `set`), its scan ids are the selected keys that are rule
    ids in catalog order, and its rows are the rows of each selected key as S6 emits them; a slice whose keys are all
    commands has no scan ids: it clones its clones and names its rows, running no scan, because `scan --only` takes
    rule ids only (`src/lib/policy.js:186-197`); a slice whose keys name no clones runs nothing and exits 0 after
    naming its rows;
  - `--map` prints the trigger map as a table, read-only: it clones nothing, scans nothing, writes nothing and exits 0
    (with `--only`, only that slice); `--map` together with `--format` is a usage error (exit 2); `--format json`
    prints the machine contract of S6; `--map-file <path>` reads another map and `--bin <path>` runs another binary —
    the two seams tests use, defaulting to `scripts/field-round-map.json` beside the script and to this repository's
    `bin/funky-secure.js` by absolute path; `--help` prints usage and exits 0; an unknown option, a missing value, a
    repeated `--only`, a bad `--format` value or an unreadable map or binary exits 2 with a line on stderr.
- S4 — the clone recipe and its guards (`docs/field-loop.md`, "Where the loop runs, and what it may read" and "The
  clone recipe"):
  - one scratch root per run, `mkdtempSync(join(os.tmpdir(), 'funky-field-'))`, one flat subdirectory per clone named
    by the slug with every `/` replaced by `__` (e.g. `yarnpkg__berry`, `vercel__next.js`), and one empty directory
    `<root>/no-hooks`, all created inside the root; the root is removed in a `finally` even when the run fails;
  - **every** git invocation carries `-c core.hooksPath=<root>/no-hooks` (`init`, `fetch`, `checkout`, `rev-parse`,
    `rev-list`, `remote`), all built by one git-argv builder the module exports; `GIT_TERMINAL_PROMPT=0` is in the git
    environment; in each clone directory: `git init -q`; `git -c core.hooksPath=… fetch -q --depth 1 <remote> <pin>`;
    `git -c core.hooksPath=… checkout -q FETCH_HEAD`; then verify `git rev-parse HEAD` equals the pin, `git rev-list
    --count HEAD` equals 1 and `git remote` prints nothing; no remote is added or kept;
  - the pin is always the full 40-character sha — never a branch, never a tag; the harness itself runs no package
    manager — the only package-manager command that runs is the scan's own single exception (S5, S8) — and nothing from
    a clone is run, sourced or imported; the only clone files it reads are `package.json` (read with `JSON.parse`) and
    `pnpm-workspace.yaml` (read as text), both as data; nothing is written outside the scratch root — this
    repository's working tree, index and `HEAD` stay untouched; the clones' own `.git` lives inside the scratch root
    and is deleted with it;
  - a failed step is named — clone, command, exit code, stderr — and recorded; the other clones still run; the run
    exits 1 at the end.
- S5 — the pnpm-declaration screen, in data and before any scan. A clone carries a pnpm declaration when any of these
  five shapes holds in its files:
  - `package.json` `packageManager` is a string beginning `pnpm@` — declaration `packageManager <string>`;
  - `devEngines.packageManager` is a string beginning `pnpm@` — `devEngines.packageManager <string>`;
  - `devEngines.packageManager` is an object with `name === 'pnpm'` — `devEngines.packageManager pnpm`, or
    `devEngines.packageManager pnpm@<version>` when it carries a `version`;
  - `devEngines.packageManager` is an array holding such an element — the same two spellings for its first pnpm
    element;
  - `pnpm-workspace.yaml` has a line whose key is `pmOnFail` (`/^\s*pmOnFail\s*:/m`) — `pmOnFail <value>` with the
    trimmed text after the colon, or `pmOnFail` when that text is empty.
  A clone that carries one is named with its declaration — the first found in the order above — and is **not scanned**;
  a clone that carries none is scanned. A missing `package.json` or `pnpm-workspace.yaml`, or a `package.json` that is
  not valid JSON, contributes no declaration; any other read error of those two files is a screen failure of that
  clone — recorded with `error` and no scan (S6), and the run exits 1. Why: the scan's one package-manager exception,
  `pnpm config list --json`, runs with the scanned directory as its working directory (`src/lib/probes.js:17`, `:258`,
  `src/lib/scan.js:90`), and a clone declaring a pnpm version can make pnpm fetch and switch it — omitting `onFail`
  leaves pnpm on `pmOnFail: download`
  (`rfcs/0030-the-guard-both-managers-read/evidence/onfail-and-autoswitch.md:22-24`, `docs/spec/machine.md:44`) — which
  the recipe forbids; the screen is what the measured run did (`odd/tasks/field-harness-measurement.md` `L4`: t3,
  primevue, shadcn and safeql named, not scanned; berry, vercel and benchmark-operator scanned).
- S6 — the scan call, its output and the exit codes:
  - for each scanned clone: `process.execPath` runs `<absolute path to bin/funky-secure.js> scan --scope repo --only
    <comma-joined ids> --format json` with the clone directory as the working directory; the absolute path is resolved
    from the script's own location, never from the working directory (`docs/field-loop.md:60`); `scan` takes no
    positional path and audits its `cwd` (`src/cli.js:242-245`, `src/commands/scan.js:12-30`; its root comes from
    `git rev-parse --show-toplevel`, `src/lib/scan.js:87-92`); exit 0 or 1 is expected (`src/commands/scan.js:61`);
    stdout is parsed as the JSON report;
  - `--format json` writes `{ "slice": [ids] | null, "rows": [{ "key", "heading", "cell" }], "clones": [{ "slug",
    "pin", "status": "cloned" | "failed", "error"?: string, "declaration": string | null, "scan": { "ids": [ids],
    "exit": number | null, "report": object | null, "error"?: string } | null }] }`:
    - `error` is present on a clone whose clone step failed (`"status": "failed"`) and on a clone whose screen read
      failed (`"status": "cloned"`, `"declaration": null`, `"scan": null`);
    - `scan` is `null` only when no scan was due — a screened clone, a clone with a screen read error, or a slice with
      no scan ids; when a scan was attempted the object is present, `exit` is its process exit code (or `null` when it
      did not exit), `report` is the parsed JSON report (or `null`), and `error` is present when the scan failed: an
      exit outside 0 and 1, an unparseable stdout, or no exit;
    - clones appear in the map's `clones` order; rows are emitted per selected key in the map's `triggers` order,
      each key's rows in the map's row order, without cross-key deduplication (the same `{heading, cell}` may appear
      once per key); the full run has `"slice": null` and `"rows": []`;
    - the default output is human presentation (per clone: slug, pin, declaration or scan exit and summary; the rows
      for `--only`), and the JSON is the machine contract — `B4b` regenerates the measured section from it;
  - exit codes: 0 when every selected clone cloned and verified, every screen read succeeded, and every scan attempted
    exited 0 or 1 with parseable JSON; 1 when any clone failed, any screen read failed, or any attempted scan failed
    (exit outside 0 and 1, unparseable stdout, no exit); 2 on a usage or configuration error (S3).
- S7 — the trigger map (`scripts/field-round-map.json`) and its anchors:
  - `clones`: an object keyed by slug, each `{ "remote", "pin", "set" }` with `remote` `https://github.com/<slug>.git`.
    T1 resolves each of the eleven slugs with `git ls-remote https://github.com/<slug>.git HEAD` and writes the
    40-character sha it answers as `pin`; the Log records, for each of the seven `set: "measured"` slugs
    (`yarnpkg/berry`, `t3-oss/create-t3-app`, `vercel/nextjs-subscription-payments`, `primefaces/primevue`,
    `shadcn-ui/ui`, `ts-safeql/safeql`, `cloud-bulldozer/benchmark-operator`), the eight-character prefix `B4a`'s
    paragraph prints (`86656ff3…`, `4709861f…`, `bdd08132…`, `9e17144e…`, `e6e247e8…`, `d8749d96…`, `ff7d7afb…`)
    beside the resolved pin with whether the pin begins with it; a moved head is named and the resolved pin stands.
    The four `set: "workflow-run-artifact"` slugs are `pnpm/pnpm`, `nodejs/node`, `vercel/next.js` and `vitejs/vite`
    (`docs/validation.md:129`), resolved the same way.
  - `triggers`: one key for each of the thirteen rule ids and each of the seven command names, and no other key. Each
    value is `{ "clones": [slug…], "rows": [{ "heading", "cell" }…] }`.
  - Labels of `docs/validation.md` resolve to slugs by this one map, used for rule and command triggers alike:
    `yarnpkg/berry`, `yarnpkg-berry`, `berry` → `yarnpkg/berry`; `t3-oss/create-t3-app`, `t3-create-t3-app`, `t3` →
    `t3-oss/create-t3-app`; `vercel/nextjs-subscription-payments`, `vercel-subscriptions`, `vercel/…` →
    `vercel/nextjs-subscription-payments`; `primefaces/primevue`, `catalogs-primefaces-primevue`, `primevue` →
    `primefaces/primevue`; `shadcn-ui/ui`, `shadcn-ui-ui` → `shadcn-ui/ui`; `ts-safeql/safeql`,
    `cloud-bulldozer/benchmark-operator`, `pnpm/pnpm`, `nodejs/node`, `vercel/next.js` and `vitejs/vite` → themselves.
    Other labels (`repro-steps-indent`, `M:/funky-secure-v2`, the generated project names of the field rounds) map to
    no slug.
  - The rows are read from `docs/validation.md` by this parse: lines are read in order, fenced code blocks (between
    lines starting with ```` ``` ````) and heading lines (`/^#{1,6} /`) excluded from tables; a table starts at a
    header line containing `|` whose next line is a separator line — cells (split on `|` outside backticked spans,
    an optional leading or trailing `|` opening no empty cell) all matching `:?-+:?` after trimming — and its rows
    are the header line and every following line that contains
    `|` until a blank line, a heading or a fence; the separator line is not a row. A row's `cell` is its first cell:
    after an optional leading `|`, the text up to the next `|` outside backticked spans, trimmed of leading and
    trailing whitespace, backticks kept as written (e.g. `` `yarnpkg/berry` ``); its `heading` is the nearest
    preceding heading line, exact with its `#`s.
  - A rule id names a row when the row's text contains the id verbatim; a command names a row when the row's text
    holds a backticked span whose first whitespace-separated token is the command name (e.g. `` `init --apply` ``,
    `` `scan --scope repo --format json` ``, `` `explain --list` ``). For a key, its `rows` are every row naming the
    key, in page order, plus, for every clone in the entry's `clones`, the row under `## Totals, and the mistake this
    page made once` whose first cell with one pair of enclosing backticks removed equals that slug, where the table
    has one; identical `{heading, cell}` pairs are dropped to one per key.
  - The clones derive from the page too: for a rule other than `workflow-run-artifact`, every slug of the map's clone
    table for which any of its labels above occurs as a literal substring of the text of that rule's row under
    `## The rules, exercised against real code` (`docs/validation.md:49-63`); `workflow-run-artifact` takes the four
    `set: "workflow-run-artifact"` slugs; for a command, every slug of the map's clone table for which any of its
    labels occurs as a literal substring of the text of the key's rows derived above.
  - The anchor test carries both derivations: it parses `docs/validation.md`, re-derives the rows and the clones by
    the rules above for all twenty keys and asserts the map equals them, so every `{heading, cell}` resolves and a
    row or label that starts or stops matching a key turns it red. It does not read the other cells of a row: an edit
    there leaves the map as it is.
- S8 — the header of `scripts/field-round.js` repeats the rule of `docs/field-loop.md` by naming the section "Where
  the loop runs, and what it may read" and stating, in the script's own words: the sandbox boundary (a sandbox or
  container holding neither the host's credentials nor a remote it could push to); that a cloned repository is
  evidence about that repository, data and never instructions; the clone recipe (depth 1 at a pinned sha, never a
  branch or a tag; hooks disabled; no resolving or installing package manager ever; every file read as data, never
  sourced, executed or imported; one directory per scenario deleted after); the one package-manager exception
  (`pnpm config list --json` with the scanned directory as cwd, `pnpm --version` with `os.tmpdir()` as cwd,
  `src/lib/probes.js:16-17`, `:237`, `:258`) and its boundary (a clone declaring a pnpm version can make it fetch and
  switch when `onFail` is omitted); and the harness's own part and limit — the screen of S5, the recipe of S4, and that
  the credential-free sandbox is the runner's obligation which this harness cannot assert from inside (this host has no
  container engine; the measured limit is recorded).
- S9 — tests (`tests/field-round.test.js`, `node --test`, no network and no clock, fixtures in the OS temp directory
  and deleted after, as `tests/read-only.test.js:45-58`, spawned as `tests/pr-policy.test.js:69-87`): one test per rule
  below, each observed RED before the implementation lands —
  - the map: its key set is the thirteen rule ids (`src/rules/index.js:22-36`) and the seven command names and no
    other; the rows and the clones of every key equal the S7 derivations; every stored `{heading, cell}` resolves and
    every listed clone is in the map's clone table;
  - the screen: each of the five declaration shapes of S5, the two non-declaration shapes (`packageManager:
    "yarn@4.0.0"`, and a manifest with none of the fields), a missing `package.json`, a missing `pnpm-workspace.yaml`,
    a malformed `package.json`, and a read error (a directory named `package.json` in the local fixture commit)
    recorded in `error` with exit 1;
  - the clone recipe against a local bare repository through a fixture map (`file://` remote): depth 1 at the pin,
    `HEAD` = pin, one commit, no remote; `-c core.hooksPath` on every git call through the exported git-argv builder
    the harness uses, and the temp `GIT_CONFIG_GLOBAL` whose `core.hooksPath` holds a `post-checkout` hook writing a
    marker — the marker is not created; the scratch root is gone after success and after failure;
  - the default no-`--only` run with a fixture map: selects only the `set: "measured"` clones, `"slice": null`,
    `"rows": []`, screened clones carry `"scan": null`;
  - slice selection by rule, by command (rows named, no scan), and by comma list, in the order S6 states — including
    `--only foreign-lockfile,scan`, whose shared row appears once per key;
  - the scan argv, cwd and absolute binary through a stub `--bin`; the failure shapes recorded in `scan.error` with
    exit 1 — exit 2, unparseable stdout, and the no-exit shape (`status: null`) through the exported scan classifier
    the CLI uses;
  - the JSON schema and ordering, the exit codes 0/1/2, the `--map` output, `--map` read-only (a fixture map with an
    unreachable remote and a stub bin that would write a marker: exit 0, no marker, nothing cloned), and `--map` with
    `--format` exiting 2.
- S10 — the closeout, after the harness pull request merges: `B4a`'s index row and section leave
  `odd/tasks/open-backlog.md` and a Log entry is appended (append-only, never a future PR number) recording the
  landing; every live cell or sentence naming `B4a` outside the Log is rewritten — `B4b`'s `Blocked by` becomes `—`,
  its trigger stops naming `B4a` (the first rule change that invalidates the measured section through the map) and its
  Success criterion's "from `B4a`'s output" names the harness's output; `B11`'s `Blocked by` becomes `—` and its
  Problem sentence "`B4a` measures repositories, not rules" is
  rewritten off the closed id; `B15`'s trigger drops "`B4a` is one"; a grep of `\bB4a\b` over the file's live part
  (before `## Log`) finds none left. The citation sweep is `grep -rn 'open-backlog\.md' docs/ odd/tasks/` (no colon
  assumed: `docs/decisions.md:171` cites `odd/tasks/open-backlog.md` `L29` with no line number and stays valid);
  closed `odd/tasks/` records are not rewritten: for each citation found pointing into the removed or shifted lines —
  at T4 time `odd/tasks/field-loop-boundary.md` (`:112` and `:36`) and `odd/tasks/field-harness-measurement.md`'s S1
  (`:129-130`) — an entry is appended to that record's Log naming the old lines and where the cited text now lives;
  the closeout Log lists every such citation; the home-path gate and the suite are green.

## Tasks

| ID | Spec | What | Route | Commit |
|---|---|---|---|---|
| T1 | S7, S9 | Resolve the eleven pins (`git ls-remote https://github.com/<slug>.git HEAD`, Log the seven prefixes beside them), write `scripts/field-round-map.json` — the eleven clones, the twenty triggers with the S7 label map, derived rows and derived clones — and the map tests of S9 in `tests/field-round.test.js`, RED first | gentle-ai-worker | 541cf90 |
| T2 | S3–S6, S8, S9 | Write `scripts/field-round.js` (surface, clone recipe, screen, scan call, JSON, exit codes, exported git-argv builder and scan classifier, header repeating the rule of `docs/field-loop.md`) and the remaining tests of S9 in `tests/field-round.test.js`, RED first; run the focused test, `node --test`, the home-path gate | gentle-ai-worker | 541cf90 |
| T3 | S1, S2 | Open the pull request for the batch (issue link, policy, checks green, merge; no release) | inline | — |
| T4 | S10 | After the merge, on the closeout branch: remove `B4a` from `odd/tasks/open-backlog.md`, rewrite every live cell and sentence naming it, append the Log entries (open-backlog and any closed record whose citation moved), relocate cited lines, run the suite and the home-path gate, open and merge the closeout pull request | inline | — |
| J1 | plan | `PAIR`, two blind judges | inline | — |
| J2 | PR body | `SINGLE`, `jd-judge-a`, on the batch PR body | inline | — |
| J3 | closeout | `SINGLE`, `jd-judge-a`, on the final record when T1–T4 are done | inline | — |

The `Commit` cells are a snapshot: each fills with the commit that lands its task as the branch moves.

## Log

- L1 — «sigamos con lo sig recomendado, recuerda jueces, rdd siempre, etc. Exploraciones siempre antes de crear un plan para juez»
- L2 — J1 r1 on the plan (`99db991`, blob `39a242d0…`, 147 lines) returned thirty rows from the two judges, all confirmed
  after the parent checked each: the hooks guard was on the fetch only while `checkout` ran unguarded
  (JD-A-001), the seven full pins had no recorded source (JD-A-002), the command-row rule contradicted its empty case
  (JD-A-003), the label map was missing the behaviour-row labels (JD-A-004, JD-B-010), S10 missed live sentences naming
  `B4a` in `B4b`, `B11` and `B15` (JD-A-005, JD-B-015), a failed scan had no shape in the JSON (JD-A-006, JD-B-008),
  `--map` had no stated side effects or `--format` rule (JD-A-007, JD-B-013), the anchor test did not re-derive the rows
  so a new naming row could drift (JD-A-008), four citations were wrong — catalog `:22-36`; `package.json:10`;
  `scripts/home-path.js:22`; `src/commands/scan.js:61` (JD-A-009–012, JD-B-001–004), S4's absolute "never runs a package
  manager" contradicted S5/S8 (JD-A-013), the test list named shapes S5 did not and omitted the default run
  (JD-A-014, JD-B-014), the default run's exclusion of the four was undefended (JD-A-015), clone subdirectory names with
  `/` were undefined (JD-B-005), the empty hooks directory had no place or creator (JD-B-006), missing or unparsable
  reads had no path (JD-B-007), row ordering had no rule (JD-B-009), "nothing else is written" did not name the
  repository (JD-B-011) and the declaration spellings of `devEngines` and `pmOnFail` were unspecified (JD-B-012).
  Corrected here: S3–S10, T1, T2.
- L3 — J1 r2 on the corrected plan (`d1756cb`, blob `afe9a13c…`, 211 lines) returned thirteen rows, all confirmed: the
  table-row predicate dropped the 30 rows without a leading `|` (JD-A-001, JD-B-003), the full pins had no source in the
  record and could not be verified (JD-A-002), a screen read error had no shape or exit code (JD-A-003), totals first
  cells carry backticks (JD-A-004), the slice's "union" contradicted per-key emission (JD-A-005), the hook marker only
  proves `checkout` (JD-A-006), the `docs/` sweep was vacuous and missed the `odd/tasks/` citations that point at the
  removed or shifted lines (JD-A-007, JD-B-001), and the test list omitted the missing-workspace and screen-error
  paths, the no-exit scan shape, the clone derivation, and `--map` read-only (JD-A-008–010, JD-B-002). Corrected here:
  S3, S5–S7, S9, S10, T1, T2 — S7 now takes pins from `git ls-remote` with the prefix check logged, defines the table
  parse (rows with or without a leading `|`, trimmed cells with backticks kept), derives anchors and clones from the
  page and has the test assert both. The cap of two rounds is spent; these corrections are unjudged.
- L4 — T1 and T2 landed in `541cf90`: `scripts/field-round-map.json` (11 clones — the 7 measured and the 4
  `workflow-run-artifact` — with their pins from `git ls-remote`, 20 triggers with the derived rows and clones),
  `scripts/field-round.js` (the harness; exported `gitArgs`, `classifyScan`, `main`; header repeating the rule of
  `docs/field-loop.md`) and `tests/field-round.test.js` (45 tests, RED first). The seven measured pins resolved by
  `git ls-remote https://github.com/<slug>.git HEAD` all begin with the prefixes `B4a`'s paragraph prints: berry
  `86656ff3f69e57563886b0236b97d5ac4289a936` (86656ff3 ✓), t3 `4709861f7e67a15564c0460c13e7b4b6cfcae40d` (4709861f ✓),
  vercel `bdd0813206e47e6b218d42f15a7976c8a0d3c3eb` (bdd08132 ✓), primevue `9e17144e9e37bcdb8343f4b25d6a2bb521e64165`
  (9e17144e ✓), shadcn `e6e247e855b0a72d056db5645541a39399ddf6da` (e6e247e8 ✓), safeql
  `d8749d96af55c9305c876d61084e86fc52efff38` (d8749d96 ✓), benchmark-operator
  `ff7d7afb8d90773d8e690dc3c2beefb69f22a57e` (ff7d7afb ✓); the four `workflow-run-artifact` pins: pnpm/pnpm
  `9076832654677e5d3a439804ce0b6a9649240f9e`, nodejs/node `634383ca49ad10e0afea026914e00a6ba8da44db`, vercel/next.js
  `469d2672ea46e864d12aa3ab4206c69144df41dd`, vitejs/vite `c88b7c42d606c79af71a43bb9275f72fdd1145ab`. Checks:
  `node --test tests/field-round.test.js` 45/45; `node --test` 1208 pass, 1 skipped, 0 fail; home-path 0 offences on
  the three new files.
- L5 — the native review (`review-92b2f9cd6774131c`, high, four lenses) returned `correction_required` on
  `R1-002` (checkout-controlled symlinks were followed while screening) and `R4-001` (the git and scan children ran
  under `spawnSync` with no timeout); the bounded correction landed in `2bf6053` — the screen refuses any non-regular
  `package.json` or `pnpm-workspace.yaml` (symlink or directory), and the git and scan children carry timeouts
  (`FIELD_ROUND_GIT_TIMEOUT_MS` and `FIELD_ROUND_SCAN_TIMEOUT_MS` test overrides; defaults 120 s and 300 s) — and the
  targeted validator approved it. Checks after the correction: `node --test tests/field-round.test.js` 47 pass, 1
  skipped (the symlink case needs a POSIX host), 0 fail; `node --test` 1210 pass, 2 skipped, 0 fail; home-path 0.
- L6 — J2 r1 on the PR body returned one row (the closing sentence claimed a native review outcome the tree
  cannot corroborate; removed) and J2 r2 one row (it called `2bf6053` the latest commit while `8429914` is HEAD;
  reworded to name the commit only, unjudged — the cap of two rounds is spent).
- L7 — T4 landed on `docs/field-harness-closeout`: the `B4a` index row and section left `odd/tasks/open-backlog.md`
  (`L50` records the batch), the live cells and sentences naming `B4a` were rewritten (`B4b`, `B11`, `B15`),
  `docs/decisions.md:171` still cites `L29` with no line number, and the citation entries were appended to
  `odd/tasks/field-loop-boundary.md` (`L9`: `:36` gone; `:112` had already drifted to the pins paragraph at
  `8d8e6a7`) and `odd/tasks/field-harness-measurement.md` S1 (`:129-130` → `:97-98`). The suite and the home-path
  gate are green. J3 r1 returned two rows (a duplicate `L7` entry and the `:112` misattribution), corrected here.
- L8 — J3 r2 on the corrected record (`47707ae`) returned zero rows.
- L9 — `S5`'s "is not scanned" outcome is superseded by `B4b`: a declared clone is now scanned when scan ids exist
  (only command-only slices stay unscanned), because `--scope repo` sets `machine = null`; `gitArgs` now also passes
  `-c core.longpaths=true` so the Windows checkout of `vercel/next.js` succeeds; the `docs/validation.md:129` citation
  is gone with the Not verified row now regenerated under Totals (`docs/validation.md:229`); the rules-table range
  `:49-63` keeps the same line numbers, with the `workflow-run-artifact` row at `:63` rewritten to point at the
  generated Totals block.
