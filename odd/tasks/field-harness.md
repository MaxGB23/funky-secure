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
  `scripts/home-path.js:16`), `docs/field-loop.md` is not rewritten, and nothing is released (the release waits on the
  owner's word, `L10` of `odd/tasks/open-backlog.md`).
- S3 — the command and its surface (`scripts/field-round.js`, ESM as `package.json:8`, run with
  `node scripts/field-round.js`):
  - with no `--only`: the measured run — clones every entry of the map whose `set` is `measured` (the seven of `B4a`'s
    measured paragraph, recorded in `odd/tasks/field-harness-measurement.md` `L4`) and scans each that passes S5 with
    `scan --scope repo --only <ids> --format json`, the ids being the thirteen rule ids in catalog order
    (`src/rules/index.js:17-31`); the `workflow-run-artifact` entries are not part of the default run;
  - `--only <id>[,<id>…]`: the partial mode; ids are trigger keys of the map — the thirteen rule ids of
    `src/rules/index.js:17-31` and the seven command names of `src/commands/` (`explain`, `init`, `migrate`, `pin`,
    `scan`, `skill`, `start`) — comma-split, trimmed, empty rejected as `scan --only` does (`src/cli.js:71`,
    `:212-217`); an id that is not a trigger key exits 2 naming it (cf. `src/lib/policy.js:186-197`); the slice's
    clones are the union of the selected keys' `clones` (any `set`), its scan ids are the selected keys that are rule
    ids in catalog order, and its rows are the union of the selected keys' `rows`; a slice whose keys are all commands
    has no scan ids: it clones its clones and names its rows, running no scan, because `scan --only` takes rule ids
    only (`src/lib/policy.js:186-197`); a slice whose keys name no clones runs nothing and exits 0 after naming its
    rows;
  - `--map` prints the trigger map as a table (with `--only`, only that slice); `--format json` prints the machine
    contract of S6; `--map-file <path>` reads another map and `--bin <path>` runs another binary — the two seams tests
    use, defaulting to `scripts/field-round-map.json` beside the script and to this repository's `bin/funky-secure.js`
    by absolute path; `--help` prints usage and exits 0; an unknown option, a missing value, a repeated `--only`, a bad
    `--format` value or an unreadable map or binary exits 2 with a line on stderr.
- S4 — the clone recipe and its guards (`docs/field-loop.md`, "Where the loop runs, and what it may read" and "The
  clone recipe"):
  - one scratch root per run, `mkdtempSync(join(os.tmpdir(), 'funky-field-'))`, one subdirectory per clone inside it,
    removed in a `finally` even when the run fails;
  - in each clone directory: `git init -q`; `git -c core.hooksPath=<an empty directory> fetch -q --depth 1 <remote>
    <pin>`; `git checkout -q FETCH_HEAD`; then verify `git rev-parse HEAD` equals the pin, `git rev-list --count HEAD`
    equals 1 and `git remote` prints nothing; `GIT_TERMINAL_PROMPT=0` in the git environment; no remote is added or kept;
  - the pin is always the full 40-character sha — never a branch, never a tag; the harness never runs a package manager
    and never runs, sources or imports anything from a clone; the only clone files it reads are `package.json` (read
    with `JSON.parse`) and `pnpm-workspace.yaml` (read as text), both as data; nothing else is written (the repository,
    its index and `HEAD` stay untouched);
  - a failed step is named — clone, command, exit code, stderr — and recorded; the other clones still run; the run
    exits 1 at the end.
- S5 — the pnpm-declaration screen, in data and before any scan: a clone carries a pnpm declaration when any of these
  holds in its files: `package.json` `packageManager` is a string beginning `pnpm@`; `devEngines.packageManager` names
  pnpm (a string beginning `pnpm@`, or an object or an array element with `name === 'pnpm'`); `pnpm-workspace.yaml`
  has a line whose key is `pmOnFail` (`/^\s*pmOnFail\s*:/m`). A clone that carries one is named with its declaration and
  is **not scanned**; a clone that carries none is scanned. Why: the scan's one package-manager exception,
  `pnpm config list --json`, runs with the scanned directory as its working directory (`src/lib/probes.js:17`, `:258`,
  `src/lib/scan.js:90`), and a clone declaring a pnpm version can make pnpm fetch and switch it — omitting `onFail`
  leaves pnpm on `pmOnFail: download` (`rfcs/0030-the-guard-both-managers-read/evidence/onfail-and-autoswitch.md:22-24`,
  `docs/spec/machine.md:44`) — which the recipe forbids; the screen is what the measured run did
  (`odd/tasks/field-harness-measurement.md` `L4`: t3, primevue, shadcn and safeql named, not scanned; berry, vercel and
  benchmark-operator scanned).
- S6 — the scan call, its output and the exit codes:
  - for each scanned clone: `process.execPath` runs `<absolute path to bin/funky-secure.js> scan --scope repo --only
    <comma-joined ids> --format json` with the clone directory as the working directory; the absolute path is resolved
    from the script's own location, never from the working directory (`docs/field-loop.md:60`); `scan` takes no
    positional path and audits its `cwd` (`src/cli.js:242-245`, `src/commands/scan.js:12-30`; its root comes from
    `git rev-parse --show-toplevel`, `src/lib/scan.js:87-92`); exit 0 or 1 is expected (`src/commands/scan.js:58`);
    stdout is parsed as the JSON report; any other exit code or unparseable stdout is a recorded failure;
  - `--format json` writes `{ "slice": [ids] | null, "rows": [{ "key", "heading", "cell" }], "clones": [{ "slug",
    "pin", "status": "cloned" | "failed", "error"?: string, "declaration": string | null, "scan": { "ids": [ids],
    "exit": 0 | 1, "report": <the parsed scan JSON report> } | null }] }` — the full run has `"slice": null` and
    `"rows": []`; a screened clone has `"scan": null` and its declaration string (e.g. `packageManager pnpm@10.8.0`);
    a slice with no scan ids has `"scan": null` everywhere; clones appear in the map's clone order and rows in the
    map's order; the default output is human presentation (per clone: slug, pin, declaration or scan exit and summary;
    the rows for `--only`), and the JSON is the machine contract — `B4b` regenerates the measured section from it;
  - exit codes: 0 when every selected clone cloned and verified and every scan returned 0 or 1 with parseable JSON; 1
    when any clone failed or any scan failed that way; 2 on a usage or configuration error (S3).
- S7 — the trigger map (`scripts/field-round-map.json`) and its anchors:
  - `clones`: an object keyed by slug. The seven `set: "measured"` entries are `yarnpkg/berry`,
    `t3-oss/create-t3-app`, `vercel/nextjs-subscription-payments`, `primefaces/primevue`, `shadcn-ui/ui`,
    `ts-safeql/safeql` and `cloud-bulldozer/benchmark-operator`, each with `remote` `https://github.com/<slug>.git` and
    the full pin whose first eight characters `B4a`'s measured paragraph prints (`86656ff3…`, `4709861f…`, `bdd08132…`,
    `9e17144e…`, `e6e247e8…`, `d8749d96…`, `ff7d7afb…`); the four `set: "workflow-run-artifact"` entries are
    `pnpm/pnpm`, `nodejs/node`, `vercel/next.js` and `vitejs/vite` (`docs/validation.md:129`), their pins resolved by
    `git ls-remote https://github.com/<slug>.git HEAD` and recorded in the Log.
  - `triggers`: one key for each of the thirteen rule ids and each of the seven command names, and no other key. Each
    value is `{ "clones": [slug…], "rows": [{ "heading", "cell" }…] }`.
    - For a rule: `clones` are the measured slugs its row under `## The rules, exercised against real code`
      (`docs/validation.md:49-63`) names, mapped from the page's labels (`vercel/…` →
      `vercel/nextjs-subscription-payments`, `t3` → `t3-oss/create-t3-app`, `berry` → `yarnpkg/berry`, `primevue` →
      `primefaces/primevue`); for `workflow-run-artifact` the clones are the four `set: "workflow-run-artifact"` slugs,
      whose four-repository row is at `docs/validation.md:129`.
    - For a command: `clones` are the measured slugs the command's rows name; a command with no real-repository row has
      `clones: []` and `rows: []`.
    - `rows` are the exact `{ "heading", "cell" }` of every table row of `docs/validation.md` whose claim the touched
      key's change can falsify: for a rule, every table row whose text names the rule id, plus the totals row of each
      of its clones where `## Totals, and the mistake this page made once` has one (`docs/validation.md:214-222`); for
      a command, every table row whose text names the command as a command (a backticked span beginning with the
      command word, e.g. `` `init --apply` ``, `` `scan --scope repo --format json` ``, `` `explain --list` ``).
      `heading` is the exact heading line the row sits under, `cell` the exact first cell of the row.
  - An anchor test (S9) resolves every `{heading, cell}` pair against `docs/validation.md`: the heading exists and a
    table row directly under it has that exact first cell; so the map cannot drift from the page without a red test.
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
  below — the map's key set (all rule ids and command names, no others) and every row anchor of S7; the screen in all
  three declaration forms and the two non-declaration shapes; the clone recipe against a local bare repository (depth 1
  at the pin, `HEAD` = pin, one commit, no remote, a hook reachable through a temp git config does not run, the scratch
  directory is gone after success and after failure); slice selection by rule, by command (no scan), by comma list;
  the scan argv, cwd and absolute binary through a stub `--bin`; the JSON schema, ordering and exit codes 0/1/2;
  `--map` output; each test observed RED before the implementation landed.
- S10 — the closeout, after the harness pull request merges: `B4a`'s index row and section leave
  `odd/tasks/open-backlog.md` and a Log entry is appended (append-only, never a future PR number) recording the
  landing; the live cells naming `B4a` are rewritten: `B4b`'s `Blocked by` becomes `—` and its trigger stops naming
  `B4a` (the first rule change that invalidates the measured section through the map), `B11`'s `Blocked by` becomes
  `—`; `grep -rn 'open-backlog.md:' docs/` finds every live citation and any that pointed into the removed or moved
  lines is relocated, all moved citations recorded in the Log; the home-path gate and the suite are green.

## Tasks

| ID | Spec | What | Route | Commit |
|---|---|---|---|---|
| T1 | S7, S9 | Write `scripts/field-round-map.json`: the eleven clones (seven `measured` with full pins whose first eight characters match `B4a`'s paragraph, four `workflow-run-artifact` with pins from `git ls-remote`), the twenty triggers with exact row anchors, and the map anchor test in `tests/field-round.test.js` (RED first) | gentle-ai-worker | — |
| T2 | S3–S6, S8, S9 | Write `scripts/field-round.js` (surface, clone recipe, screen, scan call, JSON, exit codes, header repeating the rule of `docs/field-loop.md`) and the remaining tests in `tests/field-round.test.js` (RED first); run the focused test, `node --test`, the home-path gate | gentle-ai-worker | — |
| T3 | S1, S2 | Open the pull request for the batch (issue link, policy, checks green, merge; no release) | inline | — |
| T4 | S10 | After the merge, on the closeout branch: remove `B4a` from `odd/tasks/open-backlog.md`, update the cells naming `B4a`, append the Log entries, relocate cited lines, run the suite and the home-path gate, open and merge the closeout pull request | inline | — |
| J1 | plan | `PAIR`, two blind judges | inline | — |
| J2 | PR body | `SINGLE`, `jd-judge-a`, on the batch PR body | inline | — |
| J3 | closeout | `SINGLE`, `jd-judge-a`, on the final record when T1–T4 are done | inline | — |

The `Commit` cells are a snapshot: each fills with the commit that lands its task as the branch moves.

## Log

- L1 — «sigamos con lo sig recomendado, recuerda jueces, rdd siempre, etc. Exploraciones siempre antes de crear un plan para juez»
