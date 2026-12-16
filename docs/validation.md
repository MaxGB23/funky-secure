# What has been verified, and how

Every row names the check that would fail if the claim stopped being true. A claim with no command
behind it is not on this page.

Scope: the tree at the time of writing. The version is deliberately omitted — a table that carries a
number becomes wrong at the next release, and the suite itself is the authority for it.

## The suite

| Claim | How | Where |
|---|---|---|
The suite passes, exit 0; one Windows symlink case is skipped | `node --test` | the whole tree |
The repository passes its own audit | `node bin/funky-secure.js scan --scope repo --fail-on warn`, exit 0 | CI |
Every documented flag is accepted by the command the document names | `tests/docs-contract.test.js` | documentation contract |
The spec stays a true slice of the record, and every amendment names a shipped record | `tests/drift.test.js` | the drift gate |
A rule cannot be added without a page and without a spec section | `tests/docs-contract.test.js` | catalogue |
The pack we would publish installs and runs | `node scripts/pack-smoke.js` — packs, installs the tarball into an empty directory, asks the installed binary for its version and runs a report | `prepublishOnly`, and the `runtime-claims` job in CI |

## Read-only: nothing is written by a scan

| Claim | How | Where |
|---|---|---|
`scan` leaves the working tree byte-identical | `git status --porcelain` before and after, plus a hash manifest | `tests/read-only.test.js`, and ten real clones |
The same holds for `--scope all`, `--scope machine`, `--scope repo` and `start` | same test, one case per command | `tests/read-only.test.js` |
`init`, `pin` and `migrate` write only through `validateWriteTarget`, only to the paths their plan printed | unit tests over the writers plus the plan digest | `tests/writers.test.js`, `tests/init.test.js`, `tests/pin.test.js` |

Ten real repositories under `M:/pruebas/real` were cloned and scanned with nothing from them executed, a hash
manifest and `git status --porcelain` taken before and after each run: `yarnpkg/berry` (3 825 files),
`t3-oss/create-t3-app` (544), `vercel/nextjs-subscription-payments`, `primefaces/primevue` (4 837) and
`shadcn-ui/ui` (6 411), the five this page has always named, among all ten. Every one of the ten ended with an
empty `git status` and identical file hashes, which is the claim.

Those clones are gone as of 2026-12-08 — `ls -d M:/pruebas/real` answers `No such file or directory`, exit 2 — so
every row here that names them reports a measurement taken while they were on disk, not something a reader can re-run
without cloning those repositories again. The numbers are left exactly as they were measured, because what a photo is
worth is that nobody edited it.

## Determinism and scale

| Claim | How | Where |
|---|---|---|
The same repository produces the same findings twice | two runs, comparing rule, status, path, line and message | `shadcn-ui/ui`, 6 411 files |
A large repository is usable | 6 411 files in 0.38 s, 79 MB peak RSS (three runs) | measured, well under any bar |
Output is stable byte for byte where it matters | golden reports regenerated only by an intended change | `tests/golden/` |

## The rules, exercised against real code

| Rule | What was verified on real repositories |
|---|---|
`package-manager-pin` | A declared `pnpm@10.33.4` (`shadcn-ui/ui`) and `pnpm@9.6.0` (`primevue`) pass while the machine answers 12.3.4, and no plan rewrites them; `yarn@4.2.1` (`berry`) is `skip not-pnpm`; a repository declaring nothing (`vercel/…`) still fails with `pin-missing` |
`lockfile-committed` | `vercel/…` (pnpm 8 shape) and `t3` (pnpm 9) pass; `berry` (yarn only) fails, correctly — and the message no longer claims a berry repository is unreproducible |
`foreign-lockfile` | `primevue` warns on a tracked `package-lock.json` next to `pnpm-lock.yaml`; `berry` warns on `yarn.lock` |
`quarantine` | `shadcn-ui/ui` declares `minimumReleaseAge: 2880` and passes — `pnpm config list --json` answers `2880` and no strict flag, so the explicit age makes the strictness default `true`. `t3` declares no `minimumReleaseAge` at all: its `pnpm-workspace.yaml` carries `packages:` and `onlyBuiltDependencies:` and nothing else, so the effective value there is inherited and belongs to the machine, not to `t3`'s bytes — on this host `pnpm config list --json` answers `4320` in that clone and the rule counts a `pass` from it. The `1440` this row used to attribute to `t3` is the baseline floor the managed block declares: in a fixture whose block `init --apply` wrote, `pnpm config get minimum-release-age` answers `1440` and `minimum-release-age-strict` answers `true` |
`exact-versions` | 206 floating ranges located line by line in `shadcn-ui/ui` with 0 mismatches and 0 desyncs over 245 specifiers across 7 importers; 68 findings on `primevue` after the catalogue is resolved (13 false positives gone); 80 of its 96 findings carry `pnpm -C <dir>` in `t3`; 26 specifiers pinnable on the pnpm 8 shape in `vercel/…` |
`sensitive-ignored` | True positives on `primevue` and `shadcn-ui/ui` (`git check-ignore --no-index` confirms the paths are not ignored), and a tracked tokenless `.npmrc` correctly exempt |
`env-not-tracked` | `.env.local.example` in `vercel/…` is a template and not a finding; a tracked `.env` still is |
`actions-pinned-sha` | 56 unpinned actions in `berry` (36 files), 64 in `shadcn-ui/ui` — all of them in its eleven workflow files, because that repository carries no `.github/actions/` directory at all — and 24 in `t3`, of which 2 are inside `.github/actions/setup/action.yml`, the composite action four of its seven workflows call as `./.github/actions/setup` (`ci`, `e2e`, `prerelease`, `release`). Measured with `scan --scope repo --only actions-pinned-sha --format json` in each clone; in `t3` the other 22 span its seven workflows |
`no-bot-auto-merge` | `berry` passes with no finding at all at `8f638c0`, because it carries no bot configuration to read; `shadcn-ui/ui` passes and emits one `bot-config-present` finding at severity `info` naming `.github/dependabot.yml`, beside the `.kodiak.toml` that requires a label — an observation a person merges after reading, with a `manual` remediation, not a defect |
`ci-no-safety-overrides` | Detects `--no-frozen-lockfile` in `ts-safeql/safeql` `.github/workflows/ci.yml:49` (`ci-frozen-lockfile-disabled`, with the command in `evidence`); passes on `shadcn-ui/ui` and `t3` (`--frozen-lockfile` and nothing worse) |
`pull-request-target` | Detects a genuine pwn request in `cloud-bulldozer/benchmark-operator` `.github/workflows/e2e.yml:33` — the step checks out `github.event.pull_request.head.sha` and later steps consume real secrets (`pull-request-target-checkout`); passes on `t3` and `shadcn-ui/ui`, whose three `pull_request_target` workflows — two in `t3`, one in `shadcn-ui/ui` — never check out the head |
`workflow-permissions` | 32 findings in `berry` — the rule that produced no signal at all before the indentless-sequence fix — and 4 in `shadcn-ui/ui`, each naming the jobs that inherit the default |
`workflow-run-artifact` | the rule runs against three of the repositories' own workflow bytes, vendored in `tests/fixtures/workflows/real/` (each elided producer says so at the top of its file, with its blob and the date it was read): `node --test tests/rules/workflow-run-artifact.test.js` asserts one `fail` per pair — `pnpm/pnpm`'s `pacquet-integrated-benchmark{,-comment}.yml`, `nodejs/node`'s `nix-changes{,-comment}.yml`, and `vercel/next.js`'s `upload_preview_tarballs.yml` against `build_and_deploy.yml` — at the step that downloads, with each consumer's write scopes named in the message, and a repository declaring no `workflow_run` as `pass / no-workflow-run`. Issue #153's own two files remain the fixture the rule's tests start from. The four-repository field measurement this row used to report — the clone counts, the `id-token: write` threshold change and the unparseable `contributor-guidance.yml` (#266) — is regenerated under *Totals, and the mistake this page made once* below. |

The reader learned one spelling in the batch and every count above stayed where it was: a `pull_request_target`
workflow that names the head in the flow map `with: { ref: … }` now answers `fail pull-request-target-checkout`
on the step's first line, exactly as the block map does, and a `with:` flow map that does not close on its
own line answers `skip / unparseable-workflow` where it used to be a pass (#405). Neither that change nor the
message changes moved a count in the five clones: `scan --scope repo --format json` in each answers an identical
`summary` and identical per-rule, per-code counts at `e923280` and at `33c105a`.

## The side each rule was measured from

This section used to carry two rows — `exact-versions` and `quarantine` — each measured from one side only. Both
have since gained the other, so both left the table: `quarantine` fails in a fixture whose own
`pnpm-workspace.yaml` sets `minimumReleaseAgeStrict: false`, because `pnpm config list --json` runs with the
invocation directory as its `cwd` — and that declaration is also why its finding is `manual` there: the same key
outside the managed block makes `init --apply` plan a `conflict`, so the printed route is the hand edit, and
setting the key clears the finding on the rescan (#361) — while `exact-versions` passes in a repository whose
specifiers are all exact. `exact-versions` has a second hand-edit shape: a repository whose `pnpm-workspace.yaml`
declares `frozenLockfile: true`, where pinning the manifest and then installing exits 1
`ERR_PNPM_OUTDATED_LOCKFILE` on pnpm 12.3.4 and the finding prints the manifest edit with the lockfile moved in
one change instead (#373). `CI=true` is not read: the same floating range with `CI=true` and no declared freeze
still prints the ordinary `pnpm pkg set … && pnpm install`.
The runs are in the rule loop below. The table is empty now, and the paragraph that introduced it — a row that
gains the other side leaves this table — is the reason it can be.

## Behaviour that was measured rather than assumed

| Claim | How |
|---|---|
| `foreign-lockfile` passes on a repository with `pnpm-lock.yaml` and no foreign lockfile | eight of the ten repositories at `M:/pruebas/real`, e.g. `shadcn-ui-ui` and `t3-create-t3-app`: `scan --scope repo --format json` emits no finding for the rule and counts it in `summary.pass`. `catalogs-primefaces-primevue` and `yarnpkg-berry` fail it, which is the side this page already had |
| `actions-pinned-sha` passes on a repository whose every action is pinned to a full SHA | `M:/funky-secure-v2` — eleven `uses:`, all 40 hex, zero tag refs — and `catalogs-primefaces-primevue` and `vercel-subscriptions` among the ten. Measured with `scan --only actions-pinned-sha,foreign-lockfile --format json`, which answers `summary.pass` for both |
| `workflow-permissions` passes on a repository whose workflows all declare permissions | `repro-steps-indent` among the ten: no finding for the rule, while the `skip`s it does emit belong to other rules. Six of the ten fail it, so both sides are now measured |
| `pnpm import` reads a foreign `package-lock` v3 offline and writes `pnpm-lock.yaml` | measured in a scratch directory on pnpm 12.3.4. What it records is pnpm's answer, not the foreign pin: a manifest ranging `lodash ^4.17.21` beside a `package-lock.json` pinning `4.17.20` ends at **`4.18.1`**, exit 0, in 6 ms — neither the pin nor the manifest's floor, and a version lodash never published, which makes the value synthesised from the range rather than fetched |
| `pnpm import` over an existing `pnpm-lock.yaml` records `4.18.1` again, not the foreign pin | scratch directory, offline: a lockfile recording `lodash@4.17.21` beside a `package-lock.json` pinning `4.17.20` ends at `4.18.1`, exit 0. It neither refuses the existing lockfile nor merges the two, so a re-run does rewrite — what it writes is pnpm's answer in both shapes. The store carries no `metadata/` directory and `--offline` answers in the same 6 ms |
| `minimumReleaseAge` defaults to 0 on pnpm 10.16 and to 1440 from pnpm 11 | measured against both |
| `minimumReleaseAgeStrict` defaults to true only when an age is explicit | pnpm issue #14409, and measured |
| `pnpm --version` rewrites a lockfile when the repository declares `packageManager` | isolated four ways before the probe was moved out of the repository; the probe runs from `os.tmpdir()` and therefore reads the `pnpm` on `PATH`, the machine's own binary |
| `pnpm --version` answers the declared version **inside** the project | measured on `shadcn-ui/ui` (10.33.4 inside, 12.3.4 on the PATH); that PATH binary is the one the probe reads and the truth it reports, because a machine fact must not depend on the directory it was called from |
| `init --apply` is idempotent on a real workspace | `t3`: block appended after `onlyBuiltDependencies`, `packages:` untouched, `yaml@2.9.0` parses it, second run `nothing to apply`, bytes identical |
| `pnpm import` reads a **berry** `yarn.lock` offline and writes `pnpm-lock.yaml` | pnpm 12.3.4, a `__metadata: version: 8` lockfile: 35 ms when the pin and the range disagree. The shape that decides it — a lockfile pinning `lodash` `4.17.20` under a manifest ranging `^4.17.21` — records `4.18.1`, the same answer the `package-lock` rows get, so the yarn shape does not keep the pin either. A lockfile whose pin `4.17.21` already satisfies the range records `4.17.21`, which is what this row reported before the shapes were told apart: agreement between pin and range is not the pin surviving |
| `permissions: contents: read` really produces a 403 | the `runtime-claims` job on `ubuntu-24.04`: the probe attempts a write that cannot succeed even with `contents: write`, is answered 403 with the integration denial, and reads the path back absent — on a `push` to `main` and on a pull request from a branch of this repository. A pull request from a fork is not measured, because the platform imposes a read-only token there; the job prints why. That a third-party workflow the rules call correct really runs green, and that its bytes stay out of a write scope, are still read statically |
| The packed artifact installs into a directory that holds nothing else, and answers | `npm pack` at the commit under test, on `ubuntu-24.04`, installed into a directory that holds nothing but the tarball, then asked for its version and a report (`scripts/pack-smoke.js`). The runner checks this repository out first, so the empty thing is the install directory and not the machine. A registry install through a mirror, and the staged tarball's own identity, stay outside this claim |
| The remediation commands change a repository the way their text says | the four shapes the catalogue printed when this row was first written — the resolve step, that step with `--pm-on-fail=ignore` for a repository declaring a foreign `packageManager`, the root pin, and the importer pin carrying `-C <dir>` — run in throwaway directories on the two CI legs that execute them: the `runtime-claims` job on `ubuntu-24.04`, where each printed line is run by `sh`, and the `runtime-claims-windows` job on `windows-2025`, where the same probe runs the same lines through `cmd`; judged by the importer record the resolve step writes (the dependency, with a version beside it, read through the same lockfile reader the rules use) and by the field the pin sets; a fixture with nothing declared writes a lockfile whose root importer is `{}`, which is why the file appearing is not the claim. The shapes the defect batch added are measured the same way, in fixtures under the OS temp directory here: `pnpm import && funky-secure migrate --from npm --apply` — the sequence `foreign-lockfile` prints while `pnpm-lock.yaml` is absent (#359) — on a committed feature branch exits 0, removes `package-lock.json`, keeps the imported version and leaves the rescan `pass`, while a coexisting lockfile prints the migrate alone; a `workspace:` range is pinned to `workspace:*` and pnpm 12.3.4 records `specifier: workspace:*` beside `version: link:../lib`, so the symlink the path would have replaced survives (#368); a repository declaring `frozenLockfile: true` clears with the printed hand edit when the lockfile moves in the same change, and both `pnpm install` forms answer exit 1 `ERR_PNPM_OUTDATED_LOCKFILE` without it (#373). Effect only: which version the record names is pnpm's business, and a consumer's monorepo is not exercised |
| pnpm **ignores `workspaces` in `package.json`**, and an empty `pnpm-workspace.yaml` changes nothing | four trees: no block, empty block, managed keys only — one importer each; only `packages:` produces three importers and the `workspace:^` link. So creating the file never degrades a workspace pnpm already had, and it never transfers an npm or yarn one either |
| pnpm 10 reads the block | pnpm 10.16.1 and 12.3.4 both answer `1440`, `4320` and `~` from `pnpm-workspace.yaml`, and `undefined` outside it; `ignoreScripts` answers `true` |
| `devEngines.packageManager` is a guard npm enforces and `packageManager` is not | npm 11.13.0 exits 1 `EBADDEVENGINES` before the install and writes no `package-lock.json`; `--force` downgrades it to a warning and writes one; a machine-level `pmOnFail` overrides it on pnpm's side. The guard is a deterrent, not a wall: a forced install lands the repository in R3's coexistence case, which is `error`, so the audit still answers with the bytes on disk rather than with a promise about the installer | `rfcs/0030-the-guard-both-managers-read/evidence/onfail-and-autoswitch.md`, re-measured on npm 11.13.0 |
| The `onFail` value is not a free choice | with `onFail: "error"` pnpm 11.28.10 refuses to re-execute as the pinned 12.3.4 and exits 1, while the same manifest with no `onFail` — and with no `devEngines` at all — exits 0 having switched; npm's default is already `error`, and `warn` makes it write the lockfile | same evidence file |
| The manifest writer loses nothing it was not asked to change, and withholds what it must | seven manifest shapes compared item by item against `git archive e923280`, each plan read through `init --format json` and each write through `init --apply` in a fixture under the OS temp directory. Four of them declare no guard the writer compares — no declarations, `devEngines.runtime`, tabs, and a `devEngines` that is a string — and both commits answer them identically in state and digest: on the no-declaration shape both the pin and the guard are `would-write` (`95c453…` and `08b4f0…`) and `init --apply` writes both, moving `package.json` from `1ce0e31c…` to `08b4f043…`; on the `devEngines`-that-is-a-string shape the pin is `would-write` and the guard the `conflict` it already was, at both commits. A declared `devEngines.packageManager` is where #353 acts, and it acts on the two forms the writer will not overwrite — not on both shapes that declare one. Where the guard **agrees** — a manifest whose `devEngines.packageManager` names pnpm `12.3.4`, the version the machine answers — nothing changed: the pin is `would-write` with digest `2c5547ff…`, the guard is `would-skip` with the reason `package.json already declares devEngines.packageManager "pnpm@12.3.4"`, and `init --apply` writes `"packageManager": "pnpm@12.3.4"` beside it, so `sha256` moves `a000a4ad…` → `2c5547ff…` at both commits. Where the guard **differs** (`9.6.0`) the pin is withheld: both items are `conflict` with no digest, `init --apply` writes no bytes to `package.json` — `sha256` `90a4ffee…` before and after — and the managed block still lands, where `e923280` still planned `set packageManager` `would-write` with digest `280615f2…`; a `devEngines.packageManager` that is a string is on that same changed side (`would-write` `fd5fb47f…` at `e923280`, `conflict` now). The 28-shape list this row used to cite was never committed; this is a fresh differential, not a re-run of it | differential against `git archive e923280`, fixtures in the OS temp directory, not committed |
| The guard is read before the machine, and compared by name and by version | four combinations of pin and `devEngines.packageManager` on the wire, before and after: a guard naming another version answered `pass` while the pin equalled the machine, and a pin naming another manager answered `self-managed-pin` with the sentence "declares npm@11.13.0 and manages its own pnpm". After: `skip` / `self-managed-pin` and `skip` / `not-pnpm`, and a repository with an agreeing guard still passes | `tests/rules/package-manager-pin.test.js`, plus a differential over 5 manifests against `git archive` |
| pnpm's escape from a foreign `packageManager` is `--pm-on-fail=ignore`, and no other flag does it | pnpm 12.3.4: `pnpm config get package-manager-strict` answers `undefined`; `--config.package-manager-strict=false`, an `.npmrc` key, `npm_config_…` and `COREPACK_ENABLE_STRICT=0` all leave `ERR_PNPM_OTHER_PM_EXPECTED` (exit 1). `--pm-on-fail=ignore` makes `import`, `install --lockfile-only` and `add` exit 0 and write the lockfile | measured, then confirmed in the field in a `create-t3-app` repository |
| The path prints no prediction about a workspace it is about to create | on an ancestor-workspace shape the path prints no line about the workspace above it; at `d1290ea` its seven steps print that workspace's paths anchored — `pnpm -C ../..`, `git add ../../package.json` — while the steps that name no path print the same bytes anywhere; seven because the fixture already carries a `pnpm-lock.yaml` that no foreign lockfile produced, which prints the resolve in front of the pin (`d0e34e5`, `docs/spec/commands.md:289`); that resolve prints `pnpm -C ../..`, so the lockfile lands at the repository root the plan is rooted at (`c7263d2`) | `tests/start.test.js`, and a demonstration outside the repository in round 3 |
| The writers' next steps and the path print one commit, from one constant | `init`'s block equals `commitWritesStep(writtenPaths(plan))` for the same plan — `package.json` included, no bare `git add` — and the literal `chore: apply funky-secure` lives in one module | `tests/init.test.js`, `tests/start.test.js` |
| A guard that should never fire still throws the class the contract names | every `throw new X(` in `src/` checked against each module's imports and declarations: one instance, the applier's `ConfigError`, which would have surfaced as a `ReferenceError` — exit 1 with a stack — where §10.4 promises exit 2. The guards are invariants, so no printed path reaches them; the test asserts the class and the message, and that a refused item writes nothing | `tests/plan.test.js` |
| `explain` prints the state severity a rule declares, generated and not hardcoded | a rule with `severityWhen` gains one `state` line naming the pair and the evidence that selects it; a rule without one renders byte for byte as before — the whole document is compared, and `explain --list` and `explain --format json` are identical by hash | `tests/explain.test.js` |
| An `at-policy` fixture is at policy for the reason its name claims | the fixture with the old manifest plans 1 item (`package.json · set devEngines.packageManager`); restored, it plans 0. The empty-plan test in `tests/cli.test.js` had the same defect one directory away: without the guard and under a git root its plan held 3 items | `tests/init.test.js`, `tests/start.test.js`, `tests/cli.test.js` |
| `start`'s plan outside a repository is not the plan `init` applies inside one | the same directory before and after `git init`: `init --format json` plans 3 items, then 4, the fourth being the `.gitignore` block, because R7 declares `outside git, skip`; the consequence was `init --apply` refusing the untracked tree while `start` printed the smaller count | `rfcs/0031`, and the two tests over that state in `tests/start.test.js` |
| `init --apply` on a plan whose every item is a conflict refuses it | a fixture under the OS temp directory whose `package.json` carries a differing `devEngines.packageManager` (pnpm 9.6.0) and whose `pnpm-workspace.yaml` already carries the managed block: `init --format json` plans 0 writes and 2 conflicts, and `init --apply` exits `3`, prints `refusing to write: the plan carries 2 conflicts and no writable item` as its `reason:` line and writes nothing — RFC 10.4's refusal, not the dirty-tree one |

## Not verified — deliberately, and why

| Not verified | Why, and what it would take |
|---|---|
Linux | the suite, the self-scan and the drift gate run on `ubuntu-24.04` in the CI matrix, at the engines floor and the Active LTS, and `tests/ci-coverage.test.js` fails if the label leaves the matrix. A field loop has never run there: every field round was Windows |
macOS | **a decided non-goal, not a gap, and no longer unexecuted.** `test-macos` runs the suite on `macos-26` (arm64) at the Active LTS and gates a delivery: the code branches on `win32` against POSIX, so it runs the path Ubuntu exercises, and a red run is seen before a user reports it. Nothing here claims a darwin machine works: not verified are a user's own host, Intel, and the self-scan and `pack:check` on darwin — what would close them is a field round on a darwin machine running those two commands. A macOS user is on their own, and the README says so |
The three changes of the paths-and-guards release, as a fresh agent meets them | **closed.** The first round (0 of 4 sessions reached the end) found the defect that blocked it (#110, `start` planned a path from a directory that was not yet a repository); after the fix, the second round reached the last step in all four scenarios with `verdict PASS` and exit 0. See *The field rounds* below; what stays unverified is the self-scan and `pack:check` on macOS, and a third-party repository's runtime. |
A field round outside a pnpm workspace | **closed by removing the claim.** The second round's installs never escaped, because `init --apply` writes `pnpm-workspace.yaml` before any step runs pnpm — so the line `rfcs/0031` added could not fire through the canonical path (#113), and three blind sessions in round 3 watched it print and be false. The line and its probe are gone (#144); `start` no longer says anything about a workspace it is about to create. The escape itself is still real for a package of a monorepo where the tool is not the one ordering the installs, and nothing in the tool claims otherwise now |

## The field rounds

A field round is four blind sessions, one per repository shape, each given nothing but the tool's own
output ([`docs/field-loop.md`](field-loop.md)). Three rounds have run, all on Windows.

| Round | Scenarios | Reached the last step | Findings |
|---|---|---|---|
| 1 | `create-next-app` with npm, `vite`, `create-t3-app`, a directory holding only a `package.json` | **0 of 4**, all stopped at step 2 | #110 (fixed in `rfcs/0031`), #111, #112, #113 |
| 2 | the same four shapes, regenerated | **4 of 4**, `verdict PASS` and exit 0 in each; three of four ended with a clean tree | #131, #132, #133, #134, #135 |
| 3 | `vite` and a directory holding only a `package.json`, the two shapes that ended dirty or refused in round 2 | **3 of 3** sessions ended with `git status` empty and the add's commit in the log | #139, #144, #145, #146 |

What the rounds left behind beyond the fixes: two findings became test shapes nobody had imagined while reading the code — a directory that is not a repository at all, and a manifest whose `packageManager` says npm while its `devEngines.packageManager` names pnpm. Round 3 added a third kind of value: it watched a line the tool had just been taught to print, and found it false, which no test could have done because the line was true of the moment it was computed from. A finding whose fix ships without its case leaves the same exposure one
commit later, which is the rule [`docs/field-loop.md`](field-loop.md) states in its third step.

Two caveats, because without them the rounds read as broader than they are. `GIT_CEILING_DIRECTORIES`
was set only on the tool's own invocations, so the sessions' plain `git` commands saw the surrounding
repository and `git init` created a nested one; the tool's path was still the non-repository one, which
is what the scenario is about. And round 2 ran inside a repository that owns a `pnpm-workspace.yaml`, so
its installs would have escaped had `init --apply` not written the project's own workspace file first —
which is exactly why the round met no escape and why the line `rfcs/0031` added never fired.

## The rule loop, one rule at a time

`odd/tasks/field-loop-every-rule.md` took each of the thirteen rules and measured it from four sides — it fails
with its own code at the location the finding names, it passes and the pass is **counted**, it skips with the
fact named, and it is off by policy contributing neither a finding nor a count — and then applied the three
obligations: the printed remediation is run and must clear the finding **and change nothing else**, the two
formats must agree, and the page must describe what the run does. Every fixture was built at run time in the
OS temp directory and driven through the binary, so no row here rests on a developer machine's state.

| Rule | What the four sides needed | The fact the run decided |
|---|---|---|
| `package-manager-pin` | **code** | a pin carrying `+sha512.…` was reported as a difference from the machine; the version the pin names is what is compared |
| `lockfile-committed` | **code**, spec first | `git check-ignore -v <path>` answers nothing for a path already in the index; the printed command carries `--no-index` |
| `foreign-lockfile` | the page | the page said "both presets" where three exist |
| `quarantine` | the page | the two fail codes are indistinguishable in the human report, which prints no code at all |
| `exact-versions` | the page | the page claimed two skips where the rule emits one |
| `env-not-tracked` | the page | the `no-repo` skip was never named, and the plan's own "unreachable" claim was refuted: the refusal is on the agent's command text, not on the machine |
| `sensitive-ignored` | the page | the rule fails whether or not the file exists, and `init --apply` writes one fixed block, not "the missing entries" |
| `actions-pinned-sha` | **code** | the printed docker remediation swapped the image — `docker://registry:5000/app` became `docker://registry@sha256:…` — and a digest that is not 64 sha256 hex was appended, not replaced |
| `no-bot-auto-merge` | the page | the line is where the **step begins**, not where its `run:`/`uses:` is, and the edit is the whole step |
| `ci-no-safety-overrides` | the page | the printed remediation replaced the whole `run:` body, so a compound step lost its other commands. Closed by #383, and measured on the same three commands in the two shapes a step can carry them: a multi-line body — `pnpm install --no-frozen-lockfile`, then `pnpm test`, then `pnpm run build`, one per line — prints `edit the step by hand: replace --no-frozen-lockfile with --frozen-lockfile, keeping the rest of the run: body as written`, because a body split across lines printed as one line would lose the rest; the same three on one line print the rewritten body itself, `run: pnpm install --frozen-lockfile && pnpm test && pnpm run build`. The hand-edit sentence is the multi-line shape's remediation, not the rule's only one |
| `pull-request-target` | the page | a pass is a summary count and never a row, so no format prints the code or the message it carries |
| `workflow-permissions` | the page | severity belongs to the rule, not to one of its codes: a `write-all` is `warn` under `baseline` too |
| `workflow-run-artifact` | **code** | a trigger listing a name that resolves to nothing answered a counted pass; R13 says an unresolved producer is a skip |

Nine of the thirteen needed no code. That is the loop's largest result and its least comfortable one: the
product answered its own promises, and what was wrong was the record — pages silent on the fact that decides a
side, and one spec (then at `docs/spec/rules.md:259`) promising a manual alternative that no command prints; #375
deleted the promise instead of inventing the command.

### The mutation round that closed it

Eight single-token mutations, each a deliberate defect in code the loop proved or fixed, each killed by the test
that owns the behaviour. No mutant survived, and the tree was restored from a byte copy after every run, never
from git.

| Mutation | Killed by |
|---|---|
| the `+sha512` hash left on the declared version | `tests/rules/package-manager-pin.test.js` |
| `check-ignore` without `--no-index` | `tests/rules/lockfile-committed.test.js` |
| repository facts read from the invocation directory | `tests/rules/lockfile-committed.test.js` |
| a docker tag split that ignores the registry slash | `tests/rules/actions-pinned-sha.test.js` |
| an existing docker digest not recognised | `tests/rules/actions-pinned-sha.test.js` |
| a missing producer name riding under the pass again | `tests/rules/workflow-run-artifact.test.js` |
| `starter` running `sensitive-ignored` | `tests/invariants.test.js` |
| `github.event.pull_request.head.sha` no longer a head expression | `tests/rules/pull-request-target.test.js` |

## Totals, and the mistake this page made once

A total is not a subtotal. This page first carried 89, 68, 206 and 96 as the *totals* of four clones; those are the
`exact-versions` subtotals (and 89 is `berry` without `workflow-permissions`). An independent agent re-ran the
five clones and measured 121, 74, 277 and 129; re-measured at the close of the defect batch, the same command
answers 121, 75, 281 and 129 — and `e923280` answers that too, so the note's 74 and 277 do not reproduce from the
clones this page measured, and the batch moved neither. The rows above name the rule whose count they quote, and this note
stays because the error is the one a reader is most likely to repeat.

Re-derived at `219608c` for this page, two totals moved and the rest did not: `yarnpkg/berry` answers 119 and
`shadcn-ui/ui` 282, both with `scan --scope repo --format json`. Upstream moved and the product did not — `berry` at
`8f638c0` carries no bot configuration at all, so the two findings it used to emit are gone, and `shadcn-ui/ui` at
`96da9cc` carries `.kodiak.toml` beside `.github/dependabot.yml`, whose one `bot-config-present` finding is `info`.
Those were the numbers at `219608c`; the generated block below states the numbers at the map's pins, and the note above keeps the old ones as the history it is.

<!-- field-measurement:totals:start -->
measured at `98e0720` on 2026-12-15; stale after the first rule change since that commit.

| clone | pin | total findings (rows in `--format json`) | distinct rules that skipped |
|---|---|---|---|
| `yarnpkg/berry` | `86656ff3f69e57563886b0236b97d5ac4289a936` | 109 | 3 |
| `t3-oss/create-t3-app` | `4709861f7e67a15564c0460c13e7b4b6cfcae40d` | 129 | 2 |
| `vercel/nextjs-subscription-payments` | `bdd0813206e47e6b218d42f15a7976c8a0d3c3eb` | 33 | 6 |
| `primefaces/primevue` | `9e17144e9e37bcdb8343f4b25d6a2bb521e64165` | 75 | 5 |
| `shadcn-ui/ui` | `e6e247e855b0a72d056db5645541a39399ddf6da` | 281 | 3 |
| `ts-safeql/safeql` | `d8749d96af55c9305c876d61084e86fc52efff38` | 300 | 2 |
| `cloud-bulldozer/benchmark-operator` | `ff7d7afb8d90773d8e690dc3c2beefb69f22a57e` | 16 | 3 |

The command behind the counted columns is `scan --scope repo --format json` in each clone; the pins are the trigger map's (`scripts/field-round-map.json`).
<!-- field-measurement:totals:end -->

### The four-repository `workflow-run-artifact` measurement

The four repositories' own workflows, measured with the harness's slice and the pinned commits of the trigger map:

<!-- field-measurement:workflow-run-artifact:start -->
measured at `98e0720` on 2026-12-15; stale after the first rule change since that commit.

| clone | pin | total findings (rows in `--format json`) | distinct rules that skipped |
|---|---|---|---|
| `pnpm/pnpm` | `9076832654677e5d3a439804ce0b6a9649240f9e` | 1 | 0 |
| `nodejs/node` | `634383ca49ad10e0afea026914e00a6ba8da44db` | 1 | 0 |
| `vercel/next.js` | `469d2672ea46e864d12aa3ab4206c69144df41dd` | 1 | 0 |
| `vitejs/vite` | `c88b7c42d606c79af71a43bb9275f72fdd1145ab` | 0 | 0 |

The command behind the counted columns is `scan --scope repo --only workflow-run-artifact --format json` in each clone.
<!-- field-measurement:workflow-run-artifact:end -->

## The round at `fc77fc2`

One round of the loop — the floor `odd/tasks/post-release-debt.md` states as `T5b` — was measured at
commit `fc77fc2` on branch `docs/post-release-record`: 45 scenarios, about 140 command executions, over
the real repositories at `M:/pruebas/real` and this repository, covering all **seven axes** the floor
names — the six surface axes plus one run per rule id from `explain --list` — and every one of them
produced a result. The section is additive: no row above changed.

| Axis | The run, and what it observed |
|---|---|
| Parity | `vercel-subscriptions-copy`: one flag set in both formats — the human report reads `0 errors · 26 warnings · 0 info · 6 passing · 6 skipped`, `PASS`, exit 0, and the JSON document for the same flags carries the identical counts and verdict. `repro-steps-indent` reads `4/0/0/7/3`, `FAIL`, exit 1 in both. All 13 rule ids agree between the two formats on both repositories |
| Exit codes | `--fail-on` at each threshold: `vercel-subscriptions-copy` answers `0` for `error`, `1` for `warn`, `1` for `info` and `0` for `none`; `repro-steps-indent` answers `1`, `1`, `1`, `0`. A usage error exits `2`. `init --apply` refuses a dirty tree only where the dirty path is one of the plan's own targets: with `package.json` edited it exits `3` printing `refusing to write over uncommitted changes: package.json` and writes nothing, while an edited file outside the plan — `NOTES.md` in a fixture — does not refuse the run, which exits `0` and writes its three files. The refusal is narrower than the tree, and `migrate --apply` on `main` exits `3` with the file kept |
| The write paths | on a disposable copy under `M:/pruebas/real/_out/t5b/`, since removed: `init --apply` wrote 3 files, the ledger's `sha256` matched the bytes on disk, `HEAD` did not move, and a second run printed `nothing to apply`; `migrate --apply` removed only `package-lock.json`, and a second run printed `nothing to remove`. Re-measured at `d1290ea`, three manifests, clean tree (`M:/pruebas/funky-secure-report/ronda-d1290ea.md`): `pin --apply` wrote `package.json` and `packages/a/package.json`, the one member carrying a floating range, left the all-exact `packages/b` untouched, pinned all three floating specifiers, kept the root manifest's key order, and a second run printed `0 writes`; the single-importer control wrote `package.json` alone; `pin --root-only --apply` wrote the root alone and printed `2 lockfile importers not pinned (packages/a, packages/b): pin writes the root importer only`; with `packages/a/package.json` dirty it exited 3 and wrote neither manifest. **No write path left a repository in a state it claimed it would not** |
| Machine scope | on this host `quarantine` passes, and the message that pass carries — `quarantine is a 4320-minute strict gate (policy floor 1440)`, the rule's own sentence in `src/rules/quarantine.js` — reaches no format, because a pass is a count: the human report prints `all 1 rule pass` and the rule id only under `--verbose`, and the JSON document counts the pass in `summary` and serializes no entry for it. `--scope machine --format json` reports `pass: 1, skip: 12` and serializes only the twelve skips, so no serialized entry names the pass; the twelve serialize as `no-repo` ten times and `no-repo-root` twice, with no `no-package-json` at all, because since #398 an excluded scope answers the scope's code for `package-manager-pin` too. `provenance.quarantine` reads `not verified (repository excluded)` beside it. The derivation is the set difference against `explain --list`, `provenance` speaks about the repository declaration and not about whether a rule ran, and the cure is a paragraph in the report spec — issue #333, relabelled `type:docs` |
| A real workspace | `t3-create-t3-app`, whose workspace is declared only in `pnpm-workspace.yaml`: three importers were named as not pinned, and the sentence `pin` printed to justify it was false twice — the scan had read those manifests, and one of the three is not a workspace member. That is issue #331, fixed: the clone then printed `3 lockfile importers not pinned (cli, cli/template/base, www): pin writes the root importer only`, and since I-105 the default writes them instead, so the same clone prints `pin writes the lockfile importers cli, cli/template/base and www` and `--root-only` is what restores the quoted line |
| An unreadable manifest | a fixture built under `M:/pruebas/real/_out/t5b/`: a `package.json` that does not parse yields `exact-versions` with `skip`/`unparseable-package-json` and `package-manager-pin` with `fail`/`unparseable-package-json`; a JSON document that parses but is not an object yields the same shape with `does not contain a JSON object`. No stack, exit 1, and the human and JSON documents agree |
| Every rule reachable | `explain --list` gave 13 ids, and `scan --scope all` on this repository answered every one of them with a real finding. No rule was unreachable at this commit |

A mutation round ran beside the axes: five single-token mutations, each in code that carries a promise,
each killed by the suite. No mutant survived.

| Mutation | Killed by |
|---|---|
| `src/lib/report.js:122` — count a skip as a pass | the suite |
| `src/commands/scan.js:50` — always exit 0 | the suite |
| `src/lib/report.js:160` — `>=` → `>` in the threshold comparison | the suite |
| `src/rules/quarantine.js:75` — a skip message | **exactly one test** |
| `src/lib/paths.js:47` — `isInside` always true | **exactly one test** |

Two of the five are held by exactly one test each: the quarantine skip message, and the symlink escape.
That is the finding of the round, because a mutation one test holds dies with the next refactor of that
test.

Three claims were attacked rather than confirmed, and all three survived.

| The claim attacked | What the run answered |
|---|---|
| `foreign-lockfile`'s passing side is narrower than the row above says | the rule passes on **8 of the 10** repositories at `M:/pruebas/real`, so the row survives |
| `actions-pinned-sha` passes here | the 11 `uses:` in this repository are all 40 hex, so the row survives |
| `workflow-permissions` warns on `repro-steps-indent` | it passes: `pass=1`, `findings: []`, no finding at all. The row above already said it passes, and a claim that it warned was the reviewer's error, recorded as an error and not as a defect |

Three contract observations were measured and left unchanged, because each is the contract behaving as
the spec states and none of them is a defect.

| Observation | What was measured |
|---|---|
| `verdict: pass` can sit beside a `fail` finding at `warn` severity | `yarnpkg-berry` with `--only foreign-lockfile` prints `verdict=pass`, exits 0, and emits one finding of status `fail` at severity `warn`. Correct by the threshold contract, and a trap for a script that reads `verdict` as "the rules passed" — which is why the 8-of-10 count above reads finding status and never verdicts |
| The negated globs in `shadcn-ui/ui`'s workspace file are not applied | four `workspace-entry-not-applied` skips say a negation is not applied, and `packages/tests/package.json` is scanned as a member. pnpm would not exclude that path for that pattern, so no importer is wrong; the limit is stated rather than hidden |
| A scan's root is not named in its output | `M:/pruebas` is an unborn repository — `git rev-list --count --all` answers `0` — so a scan run from `_scratch` audits `M:/pruebas` and never reads `_scratch/package.json`. Every printed statement is true of that root and misleading about the working directory, and nothing in either format names the resolved root |

The three that stood here — a failing `quarantine`, a failing `env-not-tracked` and a failing
`workflow-run-artifact` — were measured by the rule loop above, and each one was reachable for a reason the
first revision of that plan had got wrong: a fixture whose own `pnpm-workspace.yaml` decides the quarantine gate,
a test process that writes and commits a `.env` (the harness refuses the agent's command text, not the
machine), and the fixtures that already existed in the tree.

## The learn-path gate, and its mutations

`docs/learn/` is prose, and no test can call a paragraph true. Its gate therefore asserts relations that can be
recomputed from the repository, and it says in its header what that leaves out. Nine mutations, one per relation
and per hole a judge found in the first version, each run against the real suite at `tests/didactic-guide.test.js`:

| Mutation | The red it produced |
|---|---|
| a link retargeted at a page that does not exist (`01`: `../cli.md` -> `../nowhere.md`) | `01-before-you-start.md links ../nowhere.md, which resolves beside the page and does not exist` |
| a **directory** link retargeted (`README`: `../rules/` -> `../rulez/`) | `README.md links ../rulez/, which resolves beside the page and does not exist` |
| the `skill` row deleted from the when-not table (`05`) | `05-when-not-to-use-it.md has no row linking commands/skill.md: the page promises the decision for every command` |
| the `skill` row deleted **and** the command linked from prose elsewhere on the page | the same red: the scan reads the table, not the page |
| a rule id invented in prose (`06`: `rules/no-such-rule.md`) | `06-glossary.md cites the rule id "no-such-rule", which the catalog does not contain` |
| the `Next:` of a numbered page turned back into plain text (`03`) | `03-reading-the-output.md ends with "Next: 04 - Why the rules exist.", which is not a link to the next page` |
| the `Next:` of a **command** page deleted (`commands/scan.md`) | `commands/scan.md has no "Next:" line: the path promises an order, and a page that stops without naming the next one is the unlinked step that was already a defect once` |
| a page added to `docs/learn/` and not to the index (`07-orphan.md`) | `07-orphan.md is not ordered by docs/learn/README.md, so nothing checks where it belongs in the path` |
| **a broken link inside a fenced block** — the negative probe | stays green: an example inside a fence is not a link the reader follows |

The last four exist because a judge read the first version and reproduced two of them green: the table check
matched a link anywhere on the page, the chain check never looked at the seven command pages, an orphan page was
invisible, and a directory target was skipped by a regex that required `.md`. The negative probe is the other half:
a check that goes red on an example is a check that forbids showing one.

**What this round does not prove**, and the reason the gate is not called a truth gate: a page can still assert a
falsehood about the program and pass all ten checks. The closing judge found seven such sentences, and the two that
mattered were a claim contradicted by a capture two pages earlier and an arithmetic that could not happen - neither
has a shape a test over the repository can see. What the relations do catch is the class that silently breaks the
path: a link to nowhere, a table short a row, an id that does not exist, an order that stops being one, and a page
nobody ordered.

## The home-path gate, and its mutations

`tests/docs-contract.test.js` compares every tracked file that is not binary against one pattern with three leading
forms — `Users`; `/home`, where it opens the path; and `~`, before a name that starts with a letter — and the segment
it captures must equal one of eight placeholders, which are listed with their criterion in
[`docs/testing.md`](testing.md).

**The two dispositions `B34` settles** (`I-128`). A tilde after a separator stays refused, on purpose: `path/~<name>/x`,
`https://host/~<name>/repo` and `echo >>~<name>/x` are offences because a `~<name>` segment after a separator is a web
home spelling and cannot be told apart from an account name in a path, and the shared boundary keeps `/` for that
reason. A capitalised `Home` component is accepted: the `i` flag left the gate `HOME` and never `HOME_SHAPED`, the
rendering shape, which `docs/spec/report.md:267` requires to stay case-insensitive; `Users` keeps every casing through
its own classes because a Windows path is case-insensitive, `/home` is lowercase only because a POSIX path is
case-sensitive, and the tilde takes its name in either case. So `/Home/<name>/x`, `/HOME/<name>/x` and
`C:/Home/<name>/file.js` answer zero, and `C:\home\<name>` answers zero because the marker is a forward-slash `/home`.

Eight mutations ran in a scratch clone of this repository — ten rows, because two of
them had two shapes and the launch from `src/` was run twice — each through the real suite, and the record carries the
message and never the account, because the gate's own message never prints it:

| Mutation | The red it produced |
|---|---|
| a pasted `Users` separator and a sample account, appended to `docs/guide.md` | `1 home-directory hit(s) over 376 text files (44 hits compared, 2 binaries skipped) are not a placeholder:` then `docs/guide.md:291:22 — 1 hit on this line, capture length 8, reaches the end of the line: no` |
| a doubled-backslash JSON path — the same account behind four separators, inside a JSON string | `docs/guide.md:291:17 — 1 hit on this line, capture length 8, reaches the end of the line: no` |
| `c:/users/` in lowercase, the same account under it | `docs/guide.md:291:19 — 1 hit on this line, capture length 8, reaches the end of the line: no` |
| `<user>` inside a JSON string, the shape the redaction writes | **green**, and that is the mutation's point: a gate that reddens on the fix forbids the cure. `✔ no tracked file names a home directory that is not a placeholder`, `pass 15`, `fail 0` |
| a segment followed by a full stop | `docs/guide.md:291:8 — 1 hit on this line, capture length 9, reaches the end of the line: no` — `.` is in the pattern's segment class, so the capture carries the sentence's period, one byte longer than the account |
| the same shape around a placeholder — a prompt's last word, then a full stop | `docs/guide.md:291:8 — 1 hit on this line, capture length 4, reaches the end of the line: no` — a **false positive** on a correct line: `you.` is not `you` |
| a path wrapped right after the separator | **green**: the halves are two lines, neither carries a segment, and the hit is not there to be found |
| a path wrapped right after the segment | `docs/guide.md:291:16 — 1 hit on this line, capture length 8, reaches the end of the line: yes` |
| the same test launched from `src/` | green, `pass 15`: the repository root is passed to `trackedFiles` rather than inherited from the process. With that argument dropped the floor answers instead: `git ls-files answers 45 tracked files, and this gate is written for at least 300` |
| two hits on one line | **two** locations, not one, each carrying the line's count: `docs/guide.md:291:9 — 2 hits on this line, capture length 9, reaches the end of the line: no` and `docs/guide.md:291:32 — 2 hits on this line, capture length 9, reaches the end of the line: no` |

### The three surfaces the tree gate cannot see

A pull request body, a pull request title and a commit message are not the tree, and they are where a pasted path
survives longest: indexed, public and permanent. `B25` gave them the same pattern — `scripts/home-path.js`, one
module for the tree gate and both new readers (`S1`) — and the same sentence: the location and the shape of the
finding, never the segment. Six runs of the real commands are recorded below, and each fixture was assembled from
parts at run time, because one written out whole would redden the gate it exercises (`S4`):

| Mutation | The red it produced |
|---|---|
| a pull request body carrying a pasted path on its fourth line | `pr-policy: the body line 4: a home directory that is not a placeholder — 1 hit on this line, capture length 4, reaches the end of the line: no; write <user>, and docs/testing.md lists what may stand there`, exit `1` |
| a pull request title carrying the same path inside a sentence | `pr-policy: the title: a home directory that is not a placeholder — 1 hit on this line, capture length 4, reaches the end of the line: no; write <user>, and docs/testing.md lists what may stand there`, exit `1` |
| a redacted body whose line still ends with the placeholder, the shape the list refuses on purpose | `pr-policy: the body line 4: a home directory that is not a placeholder — 1 hit on this line, capture length 6, reaches the end of the line: yes; write <user>, and docs/testing.md lists what may stand there`, exit `1` |
| a commit message carrying the same path on its third line, in a throwaway repository | `check-commits: 95a4bca line 3: a home directory that is not a placeholder — 1 hit on this line, capture length 4, reaches the end of the line: no; write <user>, and docs/testing.md lists what may stand there`, then `check-commits: reword it with \`git rebase -i\`, then push with \`git push --force-with-lease\`; see CONTRIBUTING.md`, exit `1` |
| the same body with the path carrying the placeholder instead | **green**, and that is the mutation's point: `pr-policy: issue link, one type label and a conventional branch name`, exit `0` — a check that reddens on the cure forbids it |
| the message check over a range git cannot read (`PR_BASE` a sha this clone does not have) | exit `2`, and never a green line: `check-commits: cannot read the range aaaaaaaa…aaaa..HEAD: fatal: Invalid revision range aaaaaaaa…aaaa..HEAD` then `check-commits: a range that cannot be read is not an empty range, so this fails the job`. That is `L3`: a check that answers as if the range held no commits is the failure this rule exists for |

The job that runs both readers carries the reason in its own file: the `pr-policy` checkout fetches full history
(`fetch-depth: 0`), because a shallow clone holds one commit and `base.sha..HEAD` would measure almost nothing;
and the same job runs the message check on a push to the default branch, where `before..sha` is the range — a
direct push to `main` skips every pull request gate otherwise. `tests/ci-coverage.test.js` pins both, the way it
pins the live label read.

**What this gate does not see.** It is a comparison over three leading forms, not a proof about a tree, and the holes
are written down so that a reader who needs them does not have to find them:

- **A path that stops at the separator itself.** `C:\Users\`, `/home/` and a bare `~` carry no segment, so there is
  nothing to capture and the line is green. The boundary admits a separator, so a `file:///home/…`
  URL and a doubled separator are capture positions, and it still refuses `src/home/…`: the letter before that
  marker is what keeps a directory merely named `home` out, not the absence of the slash. `$HOME/x`, `%USERPROFILE%\x`, `$env:USERPROFILE` and `~/x` spell no segment at all, and `/root` names a
  role rather than a person: none of the five is caught and none is listed.
- **A home under a parent directory, and a marker behind a backslash.** The boundary asks what sits before the
  marker's own slash, so a path that is absolute and still carries a component in front of `home` reads green —
  `/var/home/<name>`, the layout Fedora's ostree installs use, and `/mnt/home/<name>` the same way — and a Windows
  path spelled with backslashes carries no `/home` marker for the rule to find, so `C:/home/<name>` is a capture
  position and `C:\home\<name>` is not, a backslash in the boundary class changing neither. Both are stated
  rather than implied: refusing a marker inside a longer word is what keeps a relative `src/home/<name>` out, and a
  rule that read the earlier component instead would trade this hole for that false positive.
- **A name in prose with no `Users` in front of it.** `logged in as …`, a name in an issue body, and the account
  inside `v0.16.0`'s tarball are outside what a pattern over the tracked files can say. A commit message, a pull
  request body and a pull request title were in this list until `B25`: they are read now, by the same pattern, and
  the section above records what each one printed. The issue body is the one left, it is editable in place, and
  `B30` owns it.
- **A path wrapped between the separator and the segment**, measured in the table above: the two halves are two
  lines and the gate reads a line at a time.
- **A period after a segment**, also measured: it joins the capture, so a correct line that ends a prompt in a full
  stop fails with a capture one byte longer than the placeholder. The cure is the line, never the list. `5cceeaf` extended the message: a capture that is a placeholder plus a trailing byte now says
so on its own line, and the doctrine sentence is left out in that case, so re-running this mutation prints one more
clause than the row above shows.
- **The tool's own shortening of a captured path.** `src/lib/render-human.js` keeps the head of a long path, so a
  home directory survives the `…` it prints. That is `B23`, spec-first and unscheduled, and this gate makes no claim
  about it.

## The round at `0.13.0`, on both migration paths

A real round, not a fixture: the owner's agent ran `start` on two generated projects — one leaving npm, one leaving
pnpm — followed every step it printed, and reported the result. Recorded here because the field loop's rule is that
a round the suite could not see is evidence, and because the two paths are the ones the tool is for.

| | npm | pnpm |
|---|---|---|
| steps printed | 11 | 9 |
| every printed step, exit | `0` | `0` |
| `scan --preset starter` | PASS · 6 passing · 0 warnings | PASS · 6 passing · 0 warnings |
| `scan --scope all` | PASS · 9 passing · 4 skipped | PASS · 9 passing · 4 skipped |
| `pnpm build` | passes | passes |
| carets left in the manifest | 0 | 0 |
| `packageManager` and `devEngines` | both present | both present |
| `git status` after the path | 0 lines | 0 lines |
| commits | 4 | 4 |

The two step lists, in order, as printed:

```
npm   1 baseline commit · 2 init (4 writes) · 3 commit · 4 pnpm import
      5 pin (5 pins) · 6 install · 7 commit pin · 8 branch
      9 migrate (removed package-lock.json) · 10 commit lockfile · 11 scan
pnpm  1 baseline commit · 2 init (3 writes) · 3 commit · 4 install
      5 pin (5 pins) · 6 install · 7 commit pin · 8 commit lockfile · 9 scan
```

**What the round found**: no false sentence, no broken command, no dirty tree. The only noise was git's CRLF
warning, which is inert. It also confirms three changes from `0.10.2` reach a reader unchanged — the catalog at
thirteen rules, the `IMPORTER` section in the report, and the `next` line that now says *nothing to do among the
rules that ran* instead of claiming everything passes.

**What the round did not cover**, stated so the next one knows: a repository with CI workflows — six of the seven rules `starter` turns off are CI rules, so a repository with no
workflow cannot have them judged at all, and the seventh, `Environment files`, is a repository rule the same preset
turns off by design — plus a monorepo, `migrate --from yarn`,
`catalogs`/`overrides`/`patchedDependencies`, and any platform other than Windows.

**One defect the round found, and it is not cosmetic.** The coverage line reads:

```
not run  6 of 13 rules; off by policy: Environment files, Pinned actions, Bot
         auto-merge, CI install flags, pull_request_target, Workflow permissions,
         Workflow run artifact
```

Six, with seven names. The arithmetic is consistent only one way: 6 + 7 = 13, so the number counts the rules that
**ran** while the label says they did not. §10.3 defines the number as "how many catalog rules still run", so the
renderer matches the specification and the **label** is the surface that lies. It matters most in exactly the
repository that line is written for — one with no CI yet — because it is the line that says how much was not
looked at, and the small number suggests a smaller hole than there is. Filed as #498; a label change is a report-format change and starts in the spec. Nothing in this section says the
flow is wrong: the flow was clean on both paths, and the labelling defect lives in the line that reports coverage.

**Fixed in #498, and the fix kept the label.** The number was the surface that was wrong, not the word: seven of
the thirteen catalog rules are `off` under `starter`, so the line now prints `7 of 13`, and it closes with one
continuation that says what happened and names the way out. Measured on this repository, a `scan --preset starter`
reads:

```
not run  7 of 13 rules; off by policy: Environment files, Pinned actions, Bot
         auto-merge, CI install flags, pull_request_target, Workflow permissions,
         Workflow run artifact
         a policy decision, not a skip or a missing rule; --preset strict turns none
         off by itself
```

A judge then reproduced the last clause false, from a run of the build before this correction. `resolvePolicy` lets a
repository's own `rules` map win under every preset (I-30), so a repository carrying
`{"rules":{"quarantine":"off"}}` answered `scan --scope repo --preset strict` with:

```
not run  1 of 13 rules; off by policy: Quarantine
         a policy decision, not a skip or a missing rule; --preset strict runs all 13
```

The run is strict and it still leaves one rule out, so `--preset strict runs all 13` — the sentence this
section first shipped — offered the reader a cure they had already used. The same run of this build answers
`--preset strict turns none off by itself`: it names the lever and its own limit, because the config is
the other lever and no preset overrides it, and it counts nothing, so a catalog that grows by a rule the
preset does not turn off cannot make it wrong again.

The round's own capture — the `6 of 13` block this section opens with — is the bytes the round printed and stays as
it printed them, because a round is evidence; the
definition it read is now `docs/spec/report.md` §10.3, and the record it came from carries the correction as a
dated errata (`rfcs/0003-first-ten-minutes/rfc.md`) rather than as an edit. The judgement stands unchanged: the
defect was not cosmetic. A line that named the wrong set in a report whose verdict is a pass is exactly the line a
reader trusts when there is nothing else to read, and the round's own path — npm out, pnpm in, every step exiting
`0` — is where it mattered.

## The round at `6acd669`

A maintainer's round on a local clone of `pnpm` (`pnpm11/bins/resolver` as the member), nothing fetched and
nothing from the repository executed. Five checks, one verdict each.

| Check | What it measured | Verdict |
|---|---|---|
| The human report from a member | 38 commands printed; every one on a single line, none ending in `&&`, each carrying `(cd "M:/pruebas/gaps/repos/pnpm" && …)` exactly once; the longest 270 columns; exit 1 | PASS |
| The refusal route | a manifest carrying `evil$(id)` prints `edit package.json by hand: set the dependencies entry <the value this finding names> to "1.3.0"` — no `pnpm` in the line, and the value is not repeated. The literal appears once, in the diagnostic `evil$(id)@^1.3.0 is a floating range`, which is evidence and not a line to paste | PASS |
| A star in the recorded version | a lockfile recording `workspace:*` beside a floating range prints `pnpm pkg set "dependencies[\"left-pad\"]=workspace:*" && pnpm install` | PASS |
| The JSON contract | from the member and from the root, `--format json --with-timestamp` differs only in `generatedAt` and carries no `(cd `, with the eight keys plus that stamp | PASS |
| `explain --list` | the same hash from both directories, exit 0 twice | PASS |
| The probe | `node scripts/probe-remediation.js` from the member exits 0 and names the two resolve steps and the two pin shapes | PASS |

What the round did **not** reach: that repository's `next` block printed no prefixed command — its steps
are `funky-secure` and not a tool the prefix serves — so the two-print-site comparison had nothing to
compare there; and `{"left-pad":"workspace:*"}` in the manifest is exact by contract and produces no
finding, so the star form was measured through the lockfile as well.

## How this page stays true

The table is checked in CI through `tests/docs-contract.test.js`, which asserts the facts a document can
be wrong about: the command and flag surface, the four exit codes, the version strings and the rule
count. A row that describes behaviour tested elsewhere names its test; a row that does not is either
removed or moved to the last table.
