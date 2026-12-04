# Rule catalog

> Normative. Extracted verbatim from RFC 0001 section 8 (revision 7). The record is at
> [`../../rfcs/0001-funky-secure-v1/rfc.md`](../../rfcs/0001-funky-secure-v1/rfc.md); this file is
> what the code owes. Change this file, not the record.

## 8. Rule catalog (the thirteen)

> §8.2 and §8.3 are amended by [record 0024](../../rfcs/0024-the-contract-says-what-it-does/rfc.md): the
> three rules the record deferred ship, and they are R10, R11 and R12 beside R1–R9 rather than a
> renumbering, because `8.2 R5` is a citation in code, tests, commits and the decision log.

### 8.1 Rule contract

```js
// src/rules/<id>.js
export default {
  id: 'exact-versions',
  title: 'Dependency specifiers are exact',
  scope: ['repo'],
  targets: ['importer'],
  friction: 2,                        // 0 free, 1 cheap, 2 expensive
  severity: { baseline: 'warn', strict: 'error' },
  docs: 'docs/rules/exact-versions.md',
  detect(ctx) {
    // returns Finding[] — pure, no I/O
  },
};
```

`Finding` is the unit of report (section 10.1). A rule returns zero or more findings, each with
`status: 'pass' | 'fail' | 'skip' | 'error'`. A rule that cannot answer (missing fact, malformed
input) returns `error` for itself and never a false `pass`.

Column meanings in the tables below: **friction** per 4.2, **sev** is `baseline` / `strict`,
**fix** is `auto` (an apply path exists), `manual` (exact command), or `none` (report only).

### 8.2 The thirteen rules

#### R1 — `package-manager-pin` · friction 0 · sev `error`/`error` · fix `auto`

- **Question:** does `package.json` declare the package manager, and is that declaration the one pnpm
  honours?
- **Detection:** `package.json` → `packageManager`. A declaration naming a versioned pnpm is the
  authority and `pass`es: pnpm re-executes itself to honour it, so inside the project the answering
  version is the declared one, and the version answering on the machine's `PATH` rides along as
  evidence rather than as a verdict (0024). `fail` with `pin-missing` if absent. `skip` with
  `not-pnpm` when the declaration names another manager, because the pnpm question does not apply to
  it. `fail` with `pin-unversioned` when the declaration names pnpm and no version, because naming
  the manager and no version is the state `pin-missing` describes, and a `package.json` that exists
  and cannot be interpreted is a failure too — `unparseable-package-json`, naming the file and what
  is wrong with it, in every scope (0027). This row does not decide a declaration that also carries a
  `devEngines.packageManager` guard: the guard order below does. `fail` with `pin-conflict` for a pnpm
  declaration this rule cannot compare. If the manager cannot be resolved on this machine, or
  `pnpm --version` fails, `skip` — an unverifiable pin is not a wrong pin — and the message names the
  probe that did not answer, not a probe that was never reached.
- **Evidence:** declared value, observed value, path of the answering binary.
- **Remediation:** `init --apply` writes `packageManager` when it is missing (auto), and only then; a
  declaration that already exists is never rewritten, whatever the machine runs. The same plan writes
  the `devEngines.packageManager` that the manifest does not declare (11.2, W3b). **The `auto` is a
  promise the plan keeps.** Where `package.json` already declares a `devEngines.packageManager` this
  plan will not match, W3b withholds the pin, so the finding is `manual` and names the edit instead —
  a finding that advertises a write the writer refuses is a route the reader cannot take, the class
  361 belongs to and 353 created the shape of. Every other shape keeps `auto` and its command bytes.
- **Why it is free:** one line in a file every Node repository has; it makes the accidental use of
  another manager detectable without blocking anything.
- **False positives:** a repository deliberately on another manager is a `skip`, not a finding: the
  rules that need a pnpm repository report the consequence, and a remediation that replaces a
  deliberate manager would be worse than the defect it came from (0020, 0024).


A pin the project manages itself (`devEngines.packageManager`, which pnpm 12 writes on `pnpm init`)
has three states, and the field the tool writes must not collapse them (0030). Declared and **equal to
the pin** is a fact the tool owns — `init --apply` writes both declarations in one plan (11.2, W3 and
W3b) — so the declarations agreeing is something the rule can state: when the answering pnpm matches
the pin as well, the pin is verified and answers `pass` instead of a skip. When the answering pnpm
does not match, the `skip` stands, because the probe runs outside the repository (7.3, 0019) and its
version describes the machine while the project re-executes with the version it declares; no
remediation is named, because rewriting a working project's pin to whatever the auditing machine runs
is the downgrade 0020 removed. Declared and **different**
is `skip` with `self-managed-pin`: the project manages its own pnpm, the probe runs outside the
repository (7.3, 0019), and the pnpm that answers there describes the machine, not that project (0020).

The guard is compared with the pin before the pin is compared with the answering pnpm. The pin and
the guard are compared by name and by version, the two keys the field is measured by (W3b), so a guard
that names another manager is different and a guard that declares no `version` is not equal to a pin
that declares one. The answer belongs to the
two declarations and not to the answering pnpm: a guard that differs is `skip` with
`self-managed-pin` whatever pnpm answers, including when the pnpm answering happens to equal the pin,
because the pin is not the whole of what the project declares. A pin that names a manager other than
pnpm is `not-pnpm` before the guard is read, because a guard does not make that repository a pnpm one,
and a skip that said such a project manages its own pnpm would be false. **Absent** is unchanged:
the pin alone is the declaration, and nothing about it is skipped.

#### R2 — `lockfile-committed` · friction 0 · sev `error`/`error` · fix `manual`

- **Question:** is the lockfile present, tracked, and not ignored?
- **Detection:** `pnpm-lock.yaml` exists at the repo root; `git ls-files --error-unmatch` succeeds;
  `git check-ignore` does not match it. Outside git, only existence is checked and the finding says
  so. A lockfile present but not tracked is the failure mode that produces non-reproducible CI.
- **Remediation:** `git add pnpm-lock.yaml` (manual), and `git add -f pnpm-lock.yaml` when an ignore
  rule also matches the untracked file: a plain `git add` exits 1 with "The following paths are ignored"
  in exactly the state this rule reports most often. Once the file is tracked, a matching ignore rule is
  reported on its own with `git check-ignore -v --no-index pnpm-lock.yaml` to find its source. `--no-index`
  is required and not a preference: git skips a tracked path without it, so the bare form exits `1` with no
  output in the very state this rule describes.
- **Note:** the rule deliberately does not check the lockfile's `lockfileVersion` against the
  installed pnpm; that check belongs to pnpm itself on install, and duplicating it would create a
  second, staler source of truth (4.1).

#### R3 — `foreign-lockfile` · friction 0 · sev `warn`/`warn` alone, `error`/`error` in coexistence · fix `manual` (`migrate`)

- **Question:** does another package manager still shape this repository?
- **Detection:** `package-lock.json`, `yarn.lock` or `bun.lock`/`bun.lockb` present at the root.
  Severity follows the state, identically in `baseline` and in `strict`: a foreign lockfile that
  stands alone is `warn`, and a foreign lockfile that coexists with `pnpm-lock.yaml` is `error`. The
  standalone case is the declared deviation from the guidance of 4.2, where friction 0 would suggest
  `error`: the product recommends pnpm, it does not require it (G4). That reasoning does not reach
  coexistence, because two lockfiles are two resolutions of the same manifest and not a preference —
  one wins locally and the other wins in CI — so the deviation is declared for the standalone case
  only, and it is recorded here and in section 9.1 (0029). The split needs no new probe and no new
  field: the `evidence` already carries `pnpmLockfile`, the same fact that decides the state.
- **Evidence:** the files found; whether `pnpm-lock.yaml` coexists (the dangerous case, because two
  lockfiles resolve two trees, so the install works locally and breaks in CI).
- **Remediation:** `funky-secure migrate --from npm --apply` prints or executes the plan (section
  11.3). The message no longer changes register with the state: one wording names the state, and the
  severity carries the weight, because a `warn` finding cannot fail a run whose `--fail-on` is the
  default `error` (10.5, 0029). `migrate` remains the remedy and the product's suggestion, never a
  requirement. **The printed route is the sequence that works from that state, not the single command:**
  `migrate` refuses while `pnpm-lock.yaml` is absent (`never delete the only lockfile`), so the
  remediation names `pnpm import` first and `funky-secure migrate --from npm --apply` after it. A
  remediation the reader follows into a refusal is the defect this sentence exists to prevent.

#### R4 — `quarantine` · friction 2 · sev `warn`/`error` · fix `auto`

- **Question:** is the release-age quarantine an **actual gate** — a decision a human has to make —
  rather than an automatic approval list that admits whatever it is pointed at?
- **Detection:** read `minimumReleaseAge`, `minimumReleaseAgeStrict` and `minimumReleaseAgeExclude`
  from the **effective** configuration reported by `pnpm config list --json` (this merges global,
  workspace and environment, which is exactly what pnpm will apply). The **effective value** is the
  reported `minimumReleaseAge` when present, else the built-in default of the pinned major — 1440
  minutes on the pnpm 11/12 line, 0 before 11 — reported explicitly as **inherited** (E2, E1). The
  **effective strictness** is the reported `minimumReleaseAgeStrict` when present, else the manager's
  own rule: `true` only when `minimumReleaseAge` was explicitly configured. The rule answers `pass`
  only when the strictness is effective **and** the effective value is at least the preset's floor
  (`policy.quarantineMinutes`, 9.4). Two distinct failure codes:
  `quarantine-not-strict` — auto-approval mode: pnpm admits the package and writes an exclusion into
  `pnpm-workspace.yaml`, even under CI — and `quarantine-below-policy` — a gate, but shorter than the
  preset floor. Both facts are reported together with the `minimumReleaseAgeExclude` count and values,
  because in non-strict mode pnpm itself is growing that list (E1). The report does **not** claim
  where the value came from: the effective listing merges its sources and cannot attribute them (E2),
  and a guessed origin is exactly the kind of stale assertion this RFC exists to remove.
- **Evidence:** effective value, inherited or configured, effective strictness, preset floor,
  `minimumReleaseAgeExclude` entries (count and values).
- **Severity:** `warn` in `baseline`, `error` in `strict`. Declared deviation from 4.2: friction 2
  would be `warn` in both presets, and `strict` promotes it because that is the author's own bar;
  `baseline` only warns on the inherited non-strict default, which keeps the rule adoptable anywhere
  (4.2, K1). The deviation is recorded in section 9.1.
- **Remediation:** `init --apply` writes the managed block W1a of section 11.2 —
  `minimumReleaseAgeStrict: true` — and W1b, the age itself, in the same block: `minimumReleaseAge: 1440`
  under `baseline` and `4320` under `--preset strict`. The age is always written, never inherited: pnpm's
  built-in default is `1440` from the 11 line on and `0` before it, so a block that declares only the
  strict flag claims a gate that an older major enforces nowhere, and no repository could state its own
  number (0017).
  Manual equivalents: `pnpm config set minimum-release-age-strict true --location=project` and
  `pnpm config set minimum-release-age 4320 --location=project`; in pnpm 12 both write
  `pnpm-workspace.yaml`, because project config **is** that file (E8), while `--location=global`
  writes the pnpm global `config.yaml`. An `.npmrc` is never involved — a hand-written
  `minimum-release-age` in a project or user `.npmrc` is silently ignored, which is how a repository
  can look hardened and stay unprotected, the defect section 2 describes. The hotfix escape hatch is
  `minimumReleaseAgeExclude`, the list pnpm itself already writes in non-strict mode.
- **Why it is not friction 0:** once the gate exists, an immature dependency is a failed install —
  `ERR_PNPM_NO_MATURE_MATCHING_VERSION` at resolution, or `ERR_PNPM_MINIMUM_RELEASE_AGE_VIOLATION`
  when the lockfile check runs (E1). That cost is real and it is the point of the quarantine.

#### R5 — `exact-versions` · friction 2 · sev `warn`/`error` · fix `manual`

- **Question:** are dependency specifiers exact, and does the lockfile agree?
- **Detection:** for every `dependencies`, `devDependencies`, `optionalDependencies`,
  `peerDependencies` entry of every importer: a specifier is floating when it starts with `^`, `~`,
  `>` , `<`, `*`, or equals `latest`, or contains `x`/`X`, or is a git/tarball URL. Exact means a
  literal version, `npm:<pkg>@<version>`, or `workspace:*` for internal packages. A `catalog:`
  reference is neither floating nor pinnable: the catalogue holds the version, and writing one over
  the reference would delete it. Additionally,
  compare the specifier with the resolved specifier in `pnpm-lock.yaml` for the same importer and
  dependency; a disagreement is a separate finding with `code: "lockfile-desync"` (10.1).
- **Lockfile reader scope.** The comparison uses `src/lib/lockfile.js`, a bounded indent reader
  that needs no YAML dependency (4.7) and understands `lockfileVersion` (the `9.0` shape and the `6.0`
  root shape, whose top-level dependency sections become importer `.`), `importers.<path>.specifiers`,
  `importers.<path>.{dependencies,devDependencies,optionalDependencies,peerDependencies}`, and the
  top-level `catalogs` and `overrides` maps (0025). A `catalog:` or `catalog:<name>` specifier is
  resolved through the catalogue before it is judged: an entry that records an exact version is exact,
  and a catalogue range is reported at `pnpm-workspace.yaml`, the file that holds it, because the
  manifest line that refers to the catalogue cannot be made exact. A desync is reported only for the
  same dependency kind in the same importer, never for a peer absence (importer blocks record no
  peers), never for a name the lockfile records under another section, and never for a specifier an
  override rewrote. The
  recorded version is the bare version: pnpm appends a peer suffix (`9.39.5(jiti@2.7.0)`) that names the
  snapshot, not the version, so everything from the first `(` is dropped before the value is used as a
  remedy or compared with a specifier (0014). Anything
  outside that subset — a second record of the root importer, a `snapshots`
  layout it does not recognize — makes the comparison return `skip: unsupported-lockfile-shape`, never a
  guessed finding. That skip names `pnpm-lock.yaml` and keeps the line it stopped at, a document that
  ends inside a block it opened is one of those refused shapes rather than the part it managed to
  read, and a `packages:` entry in `pnpm-workspace.yaml` that resolves outside the repository root is
  refused and reported as `skip: workspace-entry-outside-root` on that file, so an importer never
  disappears without a word (0027). An entry that begins with `!` is a negation: it is not applied,
  because the expansion reads positive entries only, and it is reported as
  `skip: workspace-entry-not-applied` on that file, one finding per entry, naming the entry and saying
  it excludes nothing, so a reader who wrote an exclusion and got a full scan learns it from
  the report. The negation is classified before any glob reasoning, so a bare `!test` is reported like
  `!**/test/**` (0036). One fixture per supported `lockfileVersion` (`6.0` and `9.0`)
  proves the reader, and
  a future major that moves the shape degrades to `skip`.
  Ignored top-level sections — `packages`, `settings`, `snapshots`, `time` and `patchedDependencies` — are
  checked at their
  first level only: the section must be a map, and nothing inside it is read. A list as the value of
  a key inside one of them is legal and cannot affect a specifier: `bundledDependencies` in every
  `@next/swc-wasm-*` entry, `transitivePeerDependencies` in vitest's snapshot entries. Refusing those
  made the comparison a `skip` on the common lockfile, not on an exotic one (0012). `patchedDependencies`
  joined them on a measurement rather than on a reading: a patch changes the bytes of a package after it is
  resolved, not the version an importer declares or the lockfile records, so the comparison runs and the
  suffix that names the patch — `version: 3.0.1(patch_hash=…)` — falls to the rule above that drops a peer
  suffix (0044). A repository that patches a dependency therefore gains the findings that section used to
  hide, and that is a minor, not a patch.
- **Severity:** `warn` in `baseline`, `error` in `strict` — the user's decision (Appendix A). A
  repository can also split it: `"exact-versions": { "dependencies": "error", "devDependencies": "warn" }`
  is **not** supported in v0.1; it is a v2 extension.
- **Remediation:** one command per finding, with the version the lockfile records (S4), and **a
  command only when every value in it is one a shell cannot rewrite** — the name, the importer
  directory and the version, one grammar each:
  - the name matches npm's own grammar, `^(?:@[a-z0-9._~-]+/)?[a-z0-9._~-]+$`;
  - the importer directory matches `^[A-Za-z0-9._/-]+$`, and the root importer needs no prefix and no
    grammar, because it names no directory for `-C` to carry;
  - the version matches `^[A-Za-z0-9._~:/@+*-]+$`, where the `*` is what `workspace:*` and the
    redacted `https://***@host` carry.
  A value outside its grammar prints **no command**: the finding keeps its `manual` kind and names the
  manifest edit instead. A quoted value is not a safe value — double quotes stop `cmd` splitting the
  argument and do not stop `bash` or `sh` expanding `$(…)`, `${…}` or a backtick inside them, so a
  name, a directory or a recorded version a manifest carries can execute when the line is pasted (0042
  and its errata, #548). The names that pass take one of two spellings:
  `pnpm pkg set dependencies.is-odd=3.0.1 && pnpm install` — the quote-free dotted path — for a name
  that is unscoped, carries no dot and does not start with a digit, and whose version carries no `*`,
  and `pnpm pkg set "dependencies[\"@types/node\"]=20.11.5" && pnpm install` for every other name, the
  whole argument double-quoted with its inner quotes escaped. A version carrying a `*` takes the
  bracketed spelling whatever the name is, because the dotted path is unquoted and `bash` and `sh`
  glob the whole word there — a file named `dependencies.left-pad=workspace:1.2.3` would replace
  `dependencies.left-pad=workspace:*` and pin a version nobody chose — while the `*` is literal inside
  the bracketed form's double quotes, which is why the version grammar keeps it (0042 and its errata,
  I-98). Both are read identically by `cmd`, `bash` and `sh`, and the two shells that lose one are
  named rather than hidden: `pwsh` 7 splits the escaped form into two arguments, which pnpm answers
  with `ERR_PNPM_PKG_SET_INVALID_ARG` and a write of nothing, and Windows PowerShell 5.1 rejects `&&`
  before it reads any quoting (0042). **Except for an internal package, whose resolved version is a
  path.** For a `workspace:` range the pin is `workspace:*`, the exact form Detection already names,
  and never the `link:../lib` the lockfile records as that range's resolved version: replacing the
  protocol with a path takes the package out of the workspace while clearing the finding, which is the
  remediation destroying something the author wrote. Measured on pnpm 12.3.4: with `workspace:*` the
  lockfile records `specifier: workspace:*` and the package keeps its symlink into the workspace.
  **Except where the repository declares that it freezes its own lockfile** —
  `frozenLockfile: true` in `pnpm-workspace.yaml`, which is where pnpm 12 keeps project configuration —
  **where the finding is `manual`**: it names the manifest edit and says the lockfile has to move, and
  prints no command, because no command clears the finding there. `pnpm pkg set` still succeeds; it is
  the install that refuses, and `pnpm install` and `pnpm install --lockfile-only` both exit 1 with
  `ERR_PNPM_OUTDATED_LOCKFILE` (measured on pnpm 12.3.4, with and without `CI`). Only adding
  `--no-frozen-lockfile` records the pin, and this product never prints that flag: it is a safety
  override, and `R10` reports it. A reader whose project freezes its lockfile decides how to update it;
  what this rule owes them is the fact, not a route that fails. The freeze an environment imposes without
  declaring it — `CI=true`, which pnpm 12.3.4 reads as `--frozen-lockfile` — is not a repository fact and
  is not read: `--scope repo` never sees the caller's environment, and a scan whose output depended on it
  would not be deterministic. There the printed pin keeps the form it has, and the refusal under `CI` is
  a stated limit, not a defect. Two spellings are deliberately not read because pnpm does not honour
  them: `frozen-lockfile=true` in `.npmrc` and the kebab `frozen-lockfile:` in `pnpm-workspace.yaml`
  (`pnpm config get frozen-lockfile` answers `undefined` for the first, and pnpm warns that it ignores
  the second, while the install exits 0 in both — measured). Reading either would turn a lockfile that
  updates fine into a `manual` finding and print no route for it. The property path is **bracketed**
  wherever the dotted path cannot be used: `pnpm pkg set 'devDependencies.@types/node=1'` fails on pnpm
  12.3.4 with `ERR_PNPM_PKG_INVALID_PROPERTY_PATH`, because a dot path cannot carry an `@`, and scoped
  names are most of a modern dependency set. The dotted path is not a second spelling of the same
  write, usable at will: it is the one form `cmd` reads with no quoting at all, and it is usable only
  on a name that is unscoped, carries no dot and does not start with a digit. Both exclusions are
  measured on real published names, and both are losses a reader must not discover alone —
  `dependencies.lodash.merge=…` writes a nested `lodash` object beside the untouched entry and exits
  `0`, corrupting the manifest, and `dependencies.7zip-bin=…` is refused with
  `Numeric suffix "z" is not supported` (0042). `pnpm add --save-exact <pkg>@<version>` is not the
  remediation: it exits 0 and keeps the declared range on pnpm 12.3.4 (measured, I-20). The
  configuration surface is `pnpm config set save-exact true --location=project`, which writes
  `saveExact: true` into `pnpm-workspace.yaml` — project config in
  pnpm 12 — and not into a project `.npmrc`, which pnpm ignores for this class of setting (E8), and
  it governs only the packages added after it. No auto fix in v0.1: rewriting a `package.json` range
  without re-resolving is how you desync a lockfile.
- **Evidence:** `file:line` of each specifier, the range, the resolved version.

When the comparison did not run, no version was recorded: the finding names that reason and the manifest edit,
and never a resolve step, because a resolve cannot make the reader read the file it refused
(`skip: unsupported-lockfile-shape`, 0043).

#### R6 — `env-not-tracked` · friction 0 · sev `error`/`error` · fix `none`

- **Question:** is any environment file committed?
- **Detection:** every path in the complete tracked set whose basename starts with `.env`, at any
  depth, excluding the template family: any name ending in `.example` (`.env.example`,
  `.env.local.example`, `.env.production.example`) plus `.env.sample`, `.env.template` and
  `.env.dist`. A template is a file meant to be copied, not a credential, so its name is not one of
  two enumerated spellings but a family (0024, S1.3). The `:(glob)` magic the record names is what a
  pathspec probe would need — without it a root `.env` is not matched at all (E4) — and the
  collector's complete tracked list makes the pathspec unnecessary: the pattern also matches
  `.env.example`, so the template exclusion is mandatory, not a convenience. Outside git, `skip`.
- **Evidence:** each tracked path. **No content is read**, and no value is printed (N5).
- **Remediation:** `git rm --cached <path>` (manual) plus a rotation note in the message: removing a
  file from the index does not remove it from history, so the credentials must be rotated. That
  sentence is the whole value of the rule and it is not optional.
- **Relation to R7:** R6 is about git tracking, R7 is about ignore coverage. Both exist because
  "ignored but committed once" and "not committed yet but unignored" are different accidents.

#### R7 — `sensitive-ignored` · friction 0 · sev `error`/`error` · fix `auto`

- **Question:** would this repository ignore the files that must never be committed?
- **Detection:** behavioral, not textual. Feed candidate paths to
  `git check-ignore --no-index --stdin -z` and require a match for: `.env`, `.env.local`,
  `.env.production`, `secrets.pem`, `server.key`, `.npmrc`. Textual presence in `.gitignore` is not
  enough, because a later negation (`!.env`) or a nested ignore file changes the truth. The probe is
  invoked **without `-v`**: with `-v` a negated path returns exit `0` and prints the negation
  pattern, which inverts the verdict (E3). The verdict is the **per-path presence** of that path in
  the output; the exit code (`0`/`1`) is an aggregate over the batch and is never read as one path's
  answer. Additionally report tracked instances of `*.pem`, `*.key` and a root `.npmrc` containing a
  literal `_authToken=` (presence only, value redacted).
- **Remediation:** `init --apply` appends the **fixed** managed block of section 11.2 — the entries this
  rule asks for and two it does not (`.env.*` and `node_modules/`), because the block is one block and
  not a per-rule list. The plan prints the block's entries as a **description**, never as lines:
  `managed block (adds .env, .env.*, !.env*.example, *.pem, *.key, node_modules/, .npmrc …)`. No
  command prints the lines themselves, so a reader who will not run `--apply` takes them from section
  11.2.
- **Scope note:** the rule does not demand that `.npmrc` be ignored when the project legitimately
  commits one without tokens; the token check is separate evidence and drives the severity of that
  instance only.

#### R8 — `actions-pinned-sha` · friction 1 · sev `error`/`error` · fix `manual`

- **Question:** can a CI workflow change under you without a commit?
- **Detection:** stated against the structural workflow reader of section 14 (`src/lib/workflows.js`),
  never against a line scan for `uses:`. A `- uses:`-anchored line scan finds none of the real steps,
  and a loose `uses:` scan takes false positives from block scalars, folded `>-` values and `with:`
  map keys while missing flow-style step maps (E6). The reader maps `jobs:` → job → `steps:` → step
  and must handle: single-line and multi-line step maps (`- name: x`, and `-` alone followed by an
  indented map), **a sequence written at its key's own indentation** (the *indentless* form: `steps:`
  followed by `- uses:` at the same column, which is valid YAML and the shape GitHub's own templates
  write — 0024, S1.1), flow-style maps (`- { name: …, uses: … }`), quoted `uses:` values, trailing
  `# vX.Y.Z` comments (preserved as evidence, never trusted), `with:` maps, block scalars whose bodies
  are not steps (`run: |`, `run: >-`, and either of them with an explicit indentation indicator —
  `run: |2`, `run: >2-` — where the indicator decides the body's indent whenever one is written),
  `docker://image:tag` versus `docker://image@sha256:...`, and
  local `./path` actions. Accept `owner/repo@<40 hex>`. Flag `@v1`/`@main`/`@<7 hex>`. Treat
  `docker://image:tag` as a finding and `docker://image@sha256:...` as a pass. A file the reader cannot
  parse yields `skip: unparseable-workflow` for that file.
- **Remediation:** manual, printed concretely from what the finding already knows — the action and the
  ref that moves — as `uses: <action>@<sha> # <ref>` (`uses: actions/checkout@<sha> # v4.1.7`), or
  `uses: docker://<image>@sha256:<64 hex> # <tag>` for a container tag. A generic `owner/repo`
  placeholder makes the reader retype both facts, and `<sha>` alone does not say what precedes the
  `@`. The tool still does not resolve the SHA, because that is a network call (4.9); the rule doc
  explains how to (`git ls-remote`, keeping the tag as the comment — 0021, 0024).
- **Evidence:** `file:line`, the raw reference, the offending form.

#### R9 — `no-bot-auto-merge` · friction 0 · sev `error`/`error`, `info`/`info` on the configuration signal · fix `none`

- **Question:** can a dependency update reach the default branch without a human reading it?
- **Detection:** two independent signals.
  1. **Configuration:** a bot configuration present is one `fail` finding,
     `code: bot-config-present`, whose severity is `info`: automated updates exist
     and must be reviewed manually; v0.1 does not judge the tool, only the merge path. The
     configurations are the ones the tools read (7.1): `renovate.json`, `renovate.jsonc` and
     `renovate.json5` at the root, the same three under `.github/` and under `.gitlab/`,
     `.renovaterc`, `.renovaterc.json`, `.renovaterc.jsonc` and `.renovaterc.json5`,
     `.github/dependabot.yml` and `.github/dependabot.yaml`, and the `renovate` key inside the root
     `package.json`, which the finding names `package.json#renovate`. Presence is the whole signal
     and the content is not read: a file that says `"automerge": true`, one that says
     `"enabled": false` and one that says nothing else are the same `info`. It is one finding for
     the configuration as a whole, never one per file. Because the severity follows the state of the
     finding and the state table selects **per rule**, every finding this rule emits carries the
     selecting key — `botConfig: true` on this one and `botConfig: false` on every other, the skips
     included. A finding that omitted the key would make the table throw rather than silently keep
     the lenient pair (9.2), and a state that selects nothing is a miss, not a default.
  2. **Merge path:** a minimal workflow reader (`src/lib/workflows.js`, section 14) maps each job to
     its `if:`/`name:` and to its steps, so a step can be attributed to the job that runs it. Flag
     `gh pr merge` with `--auto` or `--merge`, and any `uses:` of a known automerge action, in a job
     whose condition names `dependabot[bot]`/`renovate[bot]`. The `pull_request_target` hazard is
     **R11's**, not this rule's: this rule asks whether an update can merge unread, and a head
     checkout under that trigger is neither an update nor a merge. A workflow the reader cannot parse
     (anchors, includes, unexpected nesting) yields `skip: unparseable-workflow` for that file: the
     rule never guesses from a line scan.
- **Severity:** `error` in `baseline` and in `strict` for the merge path, and `info` in both presets
  for the configuration signal — the one state this rule declares, `config-present`. The rule's own
  pair is what the merge path answers with; the configuration signal is information about the
  repository, so it is reported, counted and printed, and it never fails a run at the default
  threshold. A repository that overrides this rule's severity in its own config keeps that override:
  the policy's decision about the rule wins over the state, exactly as it does for R6.
- **Reader scope note:** this is the structural read that section 8.3 has in mind. The reader ships in
  v0.1 because R8 and R9 both need it; the deferred workflow rules reuse it instead of growing a
  second parser. It reads a sequence at its key's own indentation as well as indented under it, so a
  workflow GitHub's own templates produced is read and not skipped (0024, S1.1).
- **Remediation:** none automatic. The message states the rule: an update is merged by a person
  after reading the diff and running the gate.
- **Why it is free:** it costs nothing to not automate a merge, and it removes the only path by
  which a compromised upstream reaches `main` with no human in it. This is the encoded form of the
  author's position that "you can never know whether it is safe without auditing" (Appendix A).

The message states the rule, and the remediation names the action in its own words: the same sentence is never
printed twice (0043).

#### R10 — `ci-no-safety-overrides` · friction 1 · sev `warn`/`error` · fix `manual`

- **Question:** does CI disable the frozen lockfile, or re-enable lifecycle scripts?
- **Detection:** every workflow step the structural reader of section 14 attributes, plus the root
  `.npmrc`. A run word `--no-frozen-lockfile` or `--frozen-lockfile=false` is
  `ci-frozen-lockfile-disabled`; a run word `--ignore-scripts=false` or `--enable-pre-post-scripts` is
  `ci-lifecycle-scripts-enabled`. The `.npmrc` keys `frozen-lockfile=false`, `ignore-scripts=false`
  and `enable-pre-post-scripts=true` are the same two findings, at the 1-based line of the key. A
  quoted word and a comment are not a command. No override is one pass (`ci-safety-defaults`); no
  workflow and no `.npmrc` skips (`no-ci`), an unparseable workflow skips (`unparseable-workflow`)
  without a pass on top of it, and a repository the scope excludes skips (`no-repo`).
- **Evidence:** for a workflow, the job, the step index, the offending word and the command line that
  carries it, at the step line; for `.npmrc`, the key and its value, at the 1-based line of the key.
- **Severity:** `warn` in `baseline`, `error` in `strict`. Friction 1 starts at `warn` in `baseline`
  (9.1), and the rule deviates from it in neither direction: removing a flag is one edit, and the
  finding names an explicit override of pnpm's own CI default rather than a preference, so a
  repository that never overrides the default is never touched.
- **Remediation:** manual, printed as the edit to perform **inside** the step — the offending word
  replaced by the one that clears it, `--no-frozen-lockfile` → `--frozen-lockfile` and
  `--ignore-scripts=false` → `--ignore-scripts`, with the rest of the `run:` body left as written,
  because a compound step (`pnpm install --no-frozen-lockfile && pnpm build`) loses its other commands
  if the whole body is replaced; or the key deleted from `.npmrc`. A step whose body cannot be rewritten
  that way is printed as a sentence naming the edit, never as a replacement that discards anything. The
  tool never edits a workflow and never rewrites `.npmrc`.
- **Limits:** proves that no declared step and no root `.npmrc` key names the override. It does not
  prove the install was frozen, because an inherited environment, a global config, a composite action
  or a script the step calls can still pass the same flag. A word is classified by its own text, not
  by resolving it: whether the command is an install is not decided here. **A flag inside a quoted
  argument is therefore not a finding**, and that is a stated limit rather than an oversight:
  `run: pnpm install "--ignore-scripts=false"` and `run: bash -c "pnpm install --no-frozen-lockfile"`
  both reach pnpm and both pass this rule. Telling an argument from prose would mean deciding what the
  command is, which this rule declines to do; a reader who needs that case judged needs a different
  rule, not a wider reader. A workflow the reader cannot attribute is skipped per file; the rule never
  guesses from a line scan.

#### R11 — `pull-request-target` · friction 1 · sev `error`/`error` · fix `manual`

- **Question:** does a workflow combine the `pull_request_target` trigger with a checkout of the pull
  request head?
- **Detection:** every workflow through the structural reader. The trigger is read only from the
  top-level `on:` key — as a value, a flow collection or a block key — so a token in a `run:` body, a
  comment or a job `if:` is not a declaration. In a workflow that declares `pull_request_target`, each
  step is checked for a checkout of the head (`pull-request-target-checkout`), and the two kinds of
  step are read by different criteria, because what makes the combination dangerous is the ref that
  reaches the working tree, not the name of the thing that put it there. An **action** is any `uses:`
  whose **any** `with` value names the head, whatever the action is: `actions/checkout`, a
  third-party checkout, or a local composite action. A **`run:` command** is one that both names the
  head and checks it out: `git checkout`, `git switch`, `git worktree add`, a hard reset onto it,
  `git restore --source`, `git merge … FETCH_HEAD`, or `gh pr checkout`. A command that names the head
  and checks nothing out — `run: echo "${{ github.event.pull_request.head.sha }}"`, the ordinary way
  to report which commit is under review — is **not** a checkout, and the step passes: naming a ref is
  not reading it. The head is named in one of two ways, and both count. It is named by an
  **expression** —
  `github.event.pull_request.head.sha`, `github.event.pull_request.head.ref` or `github.head_ref` — or
  by the **reference a pull request number addresses**: `refs/pull/<number>/head` and
  `refs/pull/<number>/merge`, and `gh pr checkout <number>`, and a `pull/<number>/head` fetch followed
  by a `FETCH_HEAD` checkout. A number-addressed head is recognized from the literal reference and
  never by evaluating anything, so it needs no resolution and the Limits below do not reach it. Each
  offending step is one failure at the step line. The trigger without a head checkout is one pass
  (`pull-request-target-without-head-checkout`); a workflow set that never declares the trigger is one
  pass (`no-pull-request-target`); no workflow at all skips (`no-ci`) and an unparseable workflow skips
  (`unparseable-workflow`), without a pass on top.
- **Evidence:** the job, the step index, the kind (`uses` or `run`) and the raw expression or reference
  that checks the head out, at the step line. A `run:` step reports the command that carries it.
- **Severity:** `error` in `baseline` and in `strict`, a declared deviation from 9.1, where friction 1
  starts at `warn` in `baseline`: the finding fires only on the combination of the trigger and a head
  checkout, removing either half is one edit, and no repository that never writes
  `pull_request_target` is touched — so the friction class of the finding is not the friction of the
  fix, as with R8.
- **Remediation:** manual, printed as the choice to make: remove the `pull_request_target` trigger, or
  remove the step that checks the pull request head out, so the workflow never runs fork code with
  this repository's secrets. The tool never edits a workflow.
- **Limits:** proves that a declared workflow event and a declared step name the combination. It does
  not read whether the job has secrets, does not evaluate `permissions:`, does not resolve an
  expression — whether that ref is the fork head at run time is not decided here — and does not decide
  whether the checked-out code is built or executed. A `with` value that names the head is read as a
  checkout reference, which is an inference: an action that receives the head and never reads it is
  indistinguishable here, and the rule reports it rather than guessing which actions consume their
  input. A number-addressed head is the exception that
  proves the rule: `refs/pull/7/head` is a literal, so it is recognized without resolving anything. A
  workflow the reader cannot attribute is skipped per file; the rule never guesses from a line scan.

#### R12 — `workflow-permissions` · friction 1 · sev `warn`/`error` · fix `manual`

- **Question:** does each workflow declare least-privilege `permissions:`?
- **Detection:** every workflow through the structural reader, which models `permissions:` at the
  workflow level and in each job. A declaration is read as a form — `write-all`, `read-all`, `none`
  for `{}`, or a map of scopes — with the 1-based line it was declared on; a `permissions:` value the
  reader cannot attribute makes the workflow unparseable, never a guess. A workflow with no
  workflow-level declaration and at least one job that declares none either is
  `workflow-permissions-missing` at the default, and each job it names inherits the repository
  setting. A workflow-level or job-level `write-all` is `workflow-permissions-write-all` at the line
  of the declaration that grants it, and a workflow-level `write-all` is reported even when a job
  narrows it. `read-all`, `{}` and a map of scopes are least privilege: no failure is one pass
  (`least-privilege-permissions`). No workflow at all skips (`no-ci`), an unparseable workflow skips
  (`unparseable-workflow`) without a pass on top, and no repository facts skip (`no-repo`).
- **Evidence:** `level` (`workflow` or `job`) at the line of the declaration that grants `write-all`;
  a missing declaration reports the job ids that inherit the repository setting. A job-level finding
  also carries the job id and is reported at the line of that job's `permissions:` declaration, since
  that key is what the fix replaces.
- **Severity:** `warn` in `baseline`, `error` in `strict` — the 9.1 severity for friction 1, without
  the `error`/`error` deviation of R10 and R11, because the weakest finding is about a fact the tool
  cannot read: GitHub's default for `GITHUB_TOKEN` is a repository setting, not a file, so a job that
  inherits it without declaring anything is not knowable as a deviation offline and `baseline` cannot
  call it an error. `strict` can, because there the declaration is required.
- **Remediation:** manual, printed as the declaration to write, and there are **two shapes** because they are
  not interchangeable: a **workflow-level** `permissions:` with `contents: read` for a workflow whose jobs all
  need the same scopes, and a **per-job** `permissions:` for a job that needs more than the workflow grants —
  the workflow-level block cannot be widened for one job without granting that scope to every job. A
  `write-all` is replaced by the exact scopes written. The tool never edits a workflow.
- **Limits:** proves what the workflow declares, never the token a job receives. The declaration is
  not the effective grant: a repository setting decides the default for a workflow that declares none,
  a reusable workflow the job calls brings its own permissions, and an environment can narrow or widen
  what a job gets. Nor does it judge whether the scopes a job does declare are the narrowest possible
  for what that job runs — a workflow that declares `contents: write` everywhere, needed or not, is
  reported as a pass.

#### R13 — `workflow-run-artifact` · friction 1 · sev `error`/`error` · fix `manual`

- **Question:** does a privileged workflow read bytes an unprivileged workflow produced?
- **Detection:** every workflow of the repository through the structural reader, because the producer
  is named by workflow `name:` in `on.workflow_run.workflows` and lives in a sibling file. Every name
  the trigger lists is matched against the `name:` of every workflow in the repository, and a name
  exactly one workflow carries is that producer. A workflow is a consumer when its `on:` block
  declares `workflow_run` and a step downloads an artifact: a step
  whose `uses` is `actions/download-artifact` with any ref, or a step whose `with.run-id` reads
  `github.event.workflow_run.id`. The download is one `workflow-run-artifact` fail at the step line
  when the declaration that governs that job's token - the job's `permissions:`, else the workflow's
  - grants a write, which is any scope whose value is `write`, `write-all` included: `contents`,
  `pull-requests`, `checks`, `id-token` and every other scope carry one token, and the test is the
  value rather than a list of names. The message and `evidence.scopes` name every write scope that
  declaration holds, in catalog order, and never a scope the rule did not read. The measured
  consequence is that a consumer holding `contents: read` and `id-token: write` is not a pass: it
  mints an OIDC identity a storage service accepts, and `vercel/next.js` carries exactly that shape
  over an artifact a `pull_request` run built. The fail also requires that the
  producer resolves to a workflow that declares `pull_request`. A producer that cannot be resolved is
  a skip with its own code and never a pass: `producer-unresolved-name` for a name no workflow
  carries and for a name more than one workflow carries, `producer-unresolved-trigger` for an `on:`
  block the reader does not model, and `producer-unresolved-config` for a key the rule reads that is
  absent or `null`. The passes name the
  furthest leg reached: no workflow declares `workflow_run` (`no-workflow-run`), a `workflow_run`
  workflow downloads nothing (`workflow-run-without-artifact`), a downloading `workflow_run` job
  holds no write scope (`no-write-permission`), and every resolved producer declares no
  `pull_request` (`trusted-producer`). No workflow at all skips (`no-ci`), an unparseable workflow
  skips (`unparseable-workflow`) without a pass on top, and no repository facts skip (`no-repo`).
- **Evidence:** the consumer job and the downloading step at the step line; the producer path, the
  name it was matched by and the `pull_request` trigger that makes it unprivileged; the download
  mechanism (`uses`, or the `run-id` expression) with the value that was read; and every write scope
  the governing declaration holds, in catalog order, or `write-all`.
- **Severity:** `error` in `baseline` and in `strict`, a declared deviation from 9.1 for the reason
  R11 records: the finding fires on the conjunction of four declarations, removing any one of the
  four clears it, and no repository that never writes `workflow_run` is touched, so the friction
  class of the finding is not the friction of the fix.
- **Remediation:** manual, printed as the choice to make: split the workflow so the job that holds
  the write token never consumes the artifact, or keep the artifact out of the write path and
  re-derive what the job needs from the run through the API. Printing, hashing or copying the bytes
  is a read like any other. The tool never edits a workflow.
- **Limits:** proves that a declared trigger, a declared step and a declared permission name the pair,
  and that a workflow carrying the producer name declares `pull_request`. It does not read what the
  downloaded bytes are or what the job does with them, does not follow the artifact by name (only the
  download is read, never the upload that produced it), does not decide whether a fork can start the
  producer branch it targets, and does not resolve a producer in another repository or one reached
  through a reusable workflow. A producer name more than one workflow carries names no producer, so
  the pair is a skip and never a resolution. Both spellings of a `with:` map are read — the block
  map and a flow collection on the key's own line (`with: { run-id: x }`) — so neither hides an input
  the workflow declares; a `with:` map that cannot be attributed (no closing brace, or a block body
  under a flow map) is `skip: unparseable-workflow` on that file and never a pass. The listed
  workflows are read only from a block map: any other spelling of `on:` is a skip, never a guessed
  list.

### 8.3 Deferred catalog (six rules, none of them in 0.2)

The three workflow rules this section used to defer against the 0.2 line **have shipped**: the frozen
record's own _0.2 scope_ clause admitted `ci-no-safety-overrides`, `pull-request-target` and
`workflow-permissions`, `odd/tasks/funky-secure-v0.2.md` built them as T4, T5 and T6, and `0.2.0`
closed with them in the catalogue, where they are R10, R11 and R12 of §8.2. Their specification is the
code's own `detection` string plus the page a user reads, `docs/rules/<id>.md`, because that is where a
reader already is; §8.2 states the obligation those two must agree with (0024).

What is still deferred, in the order of expected value:

| id | Question | Why deferred |
|---|---|---|
| `editor-hooks` | do `.vscode/tasks.json` / `.claude/settings.json` execute anything? | stateless audit, no baseline: list what runs, let the human judge |
| `hook-drift` | did those hooks change since the last approved state? | genuinely needs state; the design must work on a fresh clone before it ships |
| `lifecycle-scripts` | which dependencies have build scripts and what is their approval state? | pnpm's `approve-builds` owns the flow; report-only, and it needs a lockfile reader |
| `trust-policy` | is `trustPolicy: no-downgrade` set? | a free key, but it is a seed, and seeds are what caused 2.2 |
| `block-exotic-subdeps` | are transitive git/tarball dependencies blocked? | same reasoning as `trust-policy` |
| `quarantine-exclusions` | are `minimumReleaseAgeExclude` entries justified and tracked? | needs a decision on where an exemption is recorded |

**`hook-drift` is out of every release until a decision admits it.** It is the one deferred rule whose
blocker is design, not implementation: a drift baseline has to survive a fresh clone, which means
committed state, and no decision admits committed state (4.4). Shipping it half-useful — a baseline
that exists only on the machine that created it — would reproduce exactly the defect section 2.6
documents in the old design. It returns when a decision admits a committed, reviewable baseline, and
not before.

A rule that leaves this table moves into §8.2 with the next free number; numbering in the catalog is
append-only, so a citation like `8.2 R5` never changes what it names (0024).

### 8.4 Why nine, then twelve, and then thirteen

The count is a product constraint, not an accident. Nine rules fit one screen of output on a real
repository, one page of documentation, one test file each, and one release note. Every additional
rule adds a way for the tool to be wrong in public. Nine is also the number that satisfied both
constraints at once: **every rule the author asked for by name** (pnpm recommendation and migration,
the age quarantine, no floating ranges, no automatic dependency merges, Actions pinned by SHA,
sensitive files ignored) **plus the three that make the report trustworthy** (pin, lockfile, exit
codes).

The resolution of the count, recorded explicitly because the approved list named `lockfile-*`
ambiguously:

- `lockfile-*` resolves to **two** rules: `lockfile-committed` (R2) and `foreign-lockfile` (R3).
- `install-frozen` became `ci-no-safety-overrides` and moved to v2, because pnpm freezes by default
  in CI and a rule that fires on `pnpm install` would violate 4.1.
- `hook-drift` moved to v2, because it is the only rule that needs state, and v0.1 is stateless by
  design (4.4).

**And in 0.2 the count still binds.** Nine was a v0.1 budget; 0.2 raised it to twelve, and the budget
that matters is per release, not per catalog: twelve rules must still fit one screen of output on a
real repository, one page of documentation, one test file each and one release note. The three that
shipped first were chosen by that test — each reuses a reader that already exists, so none of them adds
a new way for the tool to be wrong in public. The catalogue is thirteen today, and
`tests/docs-contract.test.js` counts this file's `#### R` sections against the catalog the code
exports, so a rule could not arrive without a section here (0024). R13 is the one that did, and it
answers that budget in its own section below.

**And the count rose to thirteen.** The rule is `workflow-run-artifact` (R13), it exists because
the CI family could not model a trigger that starts a workflow when another one finishes, and it
answers the budget of this section point by point (0035):

- **One screen.** The rule is one more row in the CI family, and the family prints as one block with
  a count: `all 5 rules pass` becomes `all 6 rules pass` on a repository that is clean, and one
  finding is one paragraph, the size of every other CI finding. Nothing moves off the screen to make
  room.
- **One page.** `docs/rules/workflow-run-artifact.md`, in the shape every rule page has: the
  question, what the rule reads, what it cannot read, and the two edits that clear the finding.
- **One test file.** `tests/rules/workflow-run-artifact.test.js`, with issue #153's own two files as
  the pair that must fail and the case that removes one leg at a time as the rest.
- **One release note.** One breaking-change line and one upgrade sentence, because the rule is
  `error` in `baseline` and `--fail-on` defaults to `error`, so a repository that carried the pair
  and was green turns red on that release with no change to the repository (17.5).
- **No new way to be wrong in public.** The rule adds a question, not a parser. Every field it reads
  is a field another rule already had to get right: the trigger block with its lists (R11),
  `permissions:` at the workflow level and in each job (R12), and a workflow's `name:`. A parser two
  rules share is a parser whose defects are found twice.

**What the alternative costs.** This section counts rules; it does not count false passes. Leaving
the pair unreported is a `PASS` over a request the product documented as an open hole on its own
front page, printed by the output a reader is told to trust. `all 5 rules pass` over issue #153's
pair is worth less than `all 6 rules pass` with one finding in it, and a budget that protects a
known-untrue green is measuring the wrong thing.

---
