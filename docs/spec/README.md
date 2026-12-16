# Specification

This directory is what the code owes. It is the only document set that describes what is true **now**,
and it is edited freely: a behaviour change starts here, in its own pull request.

The record behind it — what was decided, in the order it was decided — is
[`rfcs/0001-funky-secure-v1/rfc.md`](../../rfcs/0001-funky-secure-v1/rfc.md), frozen at revision 7. It
is never edited again. Where the two disagree, this directory wins and the record is corrected by a
dated `## Errata` entry, never by a rewrite.

Every section number in this repository (`10.3`, `11.2.1`, `8.2 R7`) is the citation used by code,
tests, commit messages and the decision log. The table below is that map: it says which file carries
each number now.

| § | Topic | Carried by |
|---|---|---|
| 1 | Context | record only |
| 2 | Problems with the current design | record only |
| 3 | Goals and non-goals | record only |
| 4 | Design principles | record only |
| 5 | Target architecture | record only — the code view is [`../architecture.md`](../architecture.md) |
| 6 | Identity and naming | [`identity.md`](identity.md) |
| 7 | Scope model and targets | [`scope.md`](scope.md) |
| 8 | Rule catalog | [`rules.md`](rules.md) |
| 9 | Policy model | [`policy.md`](policy.md) |
| 10 | Report contract | [`report.md`](report.md) |
| 11 | Command contracts | [`commands.md`](commands.md) |
| 12 | Machine scope contract | [`machine.md`](machine.md) |
| 13 | Help, documentation and the drift gate | [`documentation.md`](documentation.md) |
| 14 | Repository and package layout | [`layout.md`](layout.md) |
| 15 | Testing and validation plan | record only — the suite is the plan |
| 16 | Implementation plan | record only — history of how it was built |
| 17 | Delivery and release | [`../delivery.md`](../delivery.md) |
| 18 | Relationship with funky-ai | record only |
| 19 | Risks | record only |
| 20 | Resolved design questions | record only — the answers live in [`../decisions.md`](../decisions.md) |
| 21 | Acceptance criteria | record only — one release's definition of done |

Appendices A–E and the closing note stay in the record: a decision log, the evidence a defect existed,
the measured environment, output examples of that revision, and the empirical validation results.

## Rules

The contract for each rule is section 8.2 of [`rules.md`](rules.md). The page a user reads about a rule
— why it exists, what its finding means, how to fix it — is [`../rules/<id>.md`](../rules/), and each
page names the spec as its normative source. Both are kept: the spec states the obligation, the page
explains it.

## Amendments

Where a change belongs, as opposed to which section carries what, is the [documentation map](../README.md).

A section leaves the verbatim comparison the moment a later record replaces its contract: the record
stays frozen, and this directory becomes the authority for the new text. One section may be amended
more than once, by more than one record, so a row is an amendment and not a section: the rule the
drift gate enforces follows the registry instead of a hard-coded list — every amendment must name a
record that exists and is not still a `draft`, and the file must keep its section heading so the
number keeps resolving.

| § | Record | What it replaced |
|---|---|---|
| 9 | [`0003`](../../rfcs/0003-first-ten-minutes/rfc.md) | 9.1: the `starter` preset, the six rules it keeps and the six it turns `off`, and the quarantine floor it keeps |
| 10 | [`0002`](../../rfcs/0002-human-output-v2/rfc.md) | the human report: three-line findings, header order, labels instead of ids, `--verbose`, the 96-column bound |
| 10 | [`0003`](../../rfcs/0003-first-ten-minutes/rfc.md) | 10.3: the `not run` line, so a reduced preset states the coverage it does not have |
| 10 | [`0003`](../../rfcs/0003-first-ten-minutes/rfc.md) | 10.3: the numbers state how many rules the policy turned `off` — not how many ran — and the line ends with one continuation naming `--preset strict` (dated errata in the record) |
| 10 | [`0003`](../../rfcs/0003-first-ten-minutes/rfc.md) | 10.3: that continuation is `--preset strict turns none off by itself` — the flag and its limit, because a config `rules` map that sets a rule `off` wins under every preset (dated errata in the record) |
| 10 | [`0006`](../../rfcs/0006-human-defaults/rfc.md) | 10.3: the four shapes — document, narration, numbered plan, table — the question each answers, what they share, and what a narration line may borrow from a finding |
| 11 | [`0002`](../../rfcs/0002-human-output-v2/rfc.md) | `scan --verbose` in the synopsis, and its contract as human presentation that changes no JSON byte |
| 11 | [`0003`](../../rfcs/0003-first-ten-minutes/rfc.md) | 11.1 and 11.2: `--preset starter` in both synopses; 11.7: the `start` command |
| 11 | [`0004`](../../rfcs/0004-agent-skill/rfc.md) | 11.8: the `skill` command — the shipped file on stdout, the destination hint on stderr, and no repository fact read |
| 11 | [`0005`](../../rfcs/0005-skill-install/rfc.md) | 11.8: `--install`, `--user`, `--force`, `--keep` and the question asked before a replacement; 11.5 point 7 and 11.6: the one write outside the repository |
| 11 | [`0006`](../../rfcs/0006-human-defaults/rfc.md) | 11.4: a missing rule id is not an error — the bare `explain` prints the catalog, and `--list` is the explicit synonym with identical output |
| 8 | [`0007`](../../rfcs/0007-remediation-routes/rfc.md) | 8.2 R5: the pin is `pnpm pkg set` with a bracketed property path, because a dot path cannot carry a scoped name, and `pnpm add --save-exact` is not the remediation on pnpm 12.3.4 — the quoting of that command is `0042`'s |
| 8 | [`0007`](../../rfcs/0007-remediation-routes/rfc.md) | 8.2 R4: the manual quarantine route names the file the value lands in — `pnpm-workspace.yaml`, never an `.npmrc` |
| 10 | [`0008`](../../rfcs/0008-refusal-honesty/rfc.md) | 10.4: a fourth exit code, `3`, for a refusal — understood, refused, nothing written — so a policy decision never shares the code of a question the tool could not answer |
| 10 | [`0008`](../../rfcs/0008-refusal-honesty/rfc.md) | 10.3: the verdict line carries the number of rules it did not verify, and stays byte-identical when that number is zero |
| 10 | [`0038`](../../rfcs/0038-nothing-ran-says-so/rfc.md) | 10.3: the verdict line says a run that emitted no finding measured nothing, as a second decoration inside the parenthesis and after the threshold, and the line it always had is untouched |
| 11 | [`0009`](../../rfcs/0009-gate-before-resolve/rfc.md) | 11.7: the steps of `start` — the block first, then one install under it, then the removal, because `migrate --apply` needs the lockfile the install writes |
| 8 | [`0010`](../../rfcs/0010-remediation-conformance/rfc.md) | 8.2 R2: `git add -f` when an ignore rule also matches the untracked lockfile, because a plain `git add` cannot stage an ignored path |
| 8 | [`0010`](../../rfcs/0010-remediation-conformance/rfc.md) | 8.2 R8: the remediation is printed from the action and the ref the finding carries, not from a generic `owner/repo` template |
| 11 | [`0010`](../../rfcs/0010-remediation-conformance/rfc.md) | 11.7: the commit step, because `init --apply` refuses to write over an uncommitted tree |
| 11 | [`0011`](../../rfcs/0011-pin-command/rfc.md) | 11.9: the `pin` command — the plan, the write, the three limits and the exit codes |
| 11 | [`0012`](../../rfcs/0012-lockfile-lists/rfc.md) | 8.2 R5: ignored lockfile sections are checked at the first level, and a legal list inside one is not a refusal |
| 10.4, 11.5, 11.9 | [`0013`](../../rfcs/0013-scenario-findings/rfc.md) | 10.4/11.5: a refusal that cannot ask is a refusal, not a failure; 11.9: the pin summary counts a manifest already at policy |
| 8.2, 10.4 | [`0014`](../../rfcs/0014-peer-suffix/rfc.md) | 8.2 R5: the recorded version is the bare version, never the snapshot identity with its peer suffix; 10.4: `--help` names exit `3` |
| 11.7 | [`0015`](../../rfcs/0015-followable-start/rfc.md) | 11.7: `start` prints the commit after its writes, the `pin` step, and the branch `migrate` requires |
| 11.7 | [`0016`](../../rfcs/0016-close-the-loop/rfc.md) | 11.7: the writing commit names the paths it stages, and the path closes with a commit that tracks the lockfile |
| 8.2, 11.2 | [`0017`](../../rfcs/0017-declare-the-age/rfc.md) | 8.2 W1b: the managed block always writes `minimumReleaseAge` — 1440 under baseline, 4320 under strict — instead of inheriting pnpm's default, which is 0 before the 11 line |
| 11.7, 10.4 | [`0018`](../../rfcs/0018-print-the-command/rfc.md) | 11.7: 13 rows — the re-sync after `pin`, the `git switch -c` the migration needs, and the closing commit that stages the removal; 10.4: the branch refusal names the command |
| 7 | [`0019`](../../rfcs/0019-a-scan-never-writes/rfc.md) | 7.3: the read-only clause names the files a spawned tool would write, and the version probe runs outside the scanned repository |
| 7 | [`0024`](../../rfcs/0024-the-contract-says-what-it-does/rfc.md) | 7.1: the `ci` target names the five rules that read it, and the glob note counts twelve rules instead of nine |
| 8 | [`0020`](../../rfcs/0020-self-managed-pin/rfc.md) | 8.2 R1: a pin the project manages itself (`devEngines.packageManager`) that differs from the answering binary is a skip, never a conflict |
| 11 | [`0021`](../../rfcs/0021-the-step-matches-the-manager/rfc.md) | 11.2.2, 11.3 and 11.7: `pnpm import` for any foreign lockfile, and `--from` validated against the lockfiles the repository holds; its errata of 2026-11-26 withdraw the claim that the import records the foreign pins — 11.3 now says the versions it records are pnpm's to decide, and that the printed line names the comparison the reader makes before step 4 removes the foreign file |
| 10, 8, 11 | [`0022`](../../rfcs/0022-the-output-tells-the-truth/rfc.md) | 10.3: the verdict names the rules it did not verify; 8.2 R7: the managed ignore block covers `node_modules/`; 11.2: the W1b row matches 0017 |
| 10 | [`0023`](../../rfcs/0023-the-gate-can-refuse-an-unknown/rfc.md) | 10.3: with `--require-verified` a skipped rule is a failing verdict, not only a count |
| 8 | [`0024`](../../rfcs/0024-the-contract-says-what-it-does/rfc.md) | 8.2: R10, R11 and R12 — `ci-no-safety-overrides`, `pull-request-target` and `workflow-permissions`, all three shipped in 0.2 and none of them renumbered; 8.3: the deferred catalogue, with the three it used to defer removed from it |
| 8 | [`0025`](../../rfcs/0025-the-lockfile-forms/rfc.md) | 8.2 R5: the reader understands the pnpm 8 root shape and the `catalogs` map, resolves `catalog:` through it, and reports a desync only for the same dependency kind in the same importer |
| 8 | [`0024`](../../rfcs/0024-the-contract-says-what-it-does/rfc.md) | 8.2 R6: a tracked `.env*.example` file is a template, not a credential — the family, not two enumerated spellings |
| 8 | [`0024`](../../rfcs/0024-the-contract-says-what-it-does/rfc.md) | 8.2 R8 and R9: the workflow reader accepts a sequence at its key's own indentation, so the five CI rules see the workflows GitHub's own templates write; R8's remediation is `git ls-remote` |
| 8 | [`0024`](../../rfcs/0024-the-contract-says-what-it-does/rfc.md) | 8.2 R7: the managed ignore block covers `node_modules/` |
| 10 | [`0024`](../../rfcs/0024-the-contract-says-what-it-does/rfc.md) | 10.4: the four exit codes restated — a refusal is `3` and only `2` is a question the tool could not answer |
| 11 | [`0024`](../../rfcs/0024-the-contract-says-what-it-does/rfc.md) | 11.2, 11.3 and 11.8: a refusal is exit `3`, and 11.2's W2 names `!.env*.example` and `node_modules/` |
| 12 | [`0024`](../../rfcs/0024-the-contract-says-what-it-does/rfc.md) | 12.5: the machine facts a rule does not carry are twelve rules' worth, not nine |
| 8, 11 | [`0026`](../../rfcs/0026-a-catalogue-is-not-a-version/rfc.md) | 8.2 R5 and 11.9: a `catalog:` reference is neither floating nor exact — `pin` counts it as left alone and never writes a version over it |
| 11 | [`0026`](../../rfcs/0026-a-catalogue-is-not-a-version/rfc.md) | 11.3: step 5 cites the workflow and composite-action lines, not the workflow lines alone |
| 8 | [`0027`](../../rfcs/0027-the-adversary-comes-in/rfc.md) | 8.2 R1: a manifest that exists and cannot be interpreted is a failure, not a skip, and a declaration that names pnpm with no version is its own failure code |
| 8 | [`0027`](../../rfcs/0027-the-adversary-comes-in/rfc.md) | 8.2 R5: an unsupported lockfile shape names `pnpm-lock.yaml` and keeps its line, a document cut inside a block is a refused shape, and a `packages:` entry outside the root is refused and reported |
| 11.7 | [`0028`](../../rfcs/0028-the-commit-names-the-pin/rfc.md) | 11.7: the pin gets a commit of its own after the resolve that re-syncs the lockfile, and the closing commit stages no manifest |
| 8 | [`0029`](../../rfcs/0029-two-trees-are-not-a-warning/rfc.md) | 8.2 R3: `foreign-lockfile` is `error` when a foreign lockfile coexists with `pnpm-lock.yaml` and stays `warn` when it stands alone, in both `baseline` and `strict`, and its message no longer changes register with the state |
| 8 | [`0030`](../../rfcs/0030-the-guard-both-managers-read/rfc.md) | 8.2 R1: three states — the `devEngines.packageManager` the tool writes beside the pin is verified, and only a declaration that differs from the pin stays 0020's `self-managed-pin` skip |
| 11 | [`0030`](../../rfcs/0030-the-guard-both-managers-read/rfc.md) | 11.2: writer W3b, so `init --apply` writes the `devEngines.packageManager` npm enforces beside the `packageManager` pin W3 writes, without `onFail` |
| 14 | [`0032`](../../rfcs/0032-stage-only-release/rfc.md) | 14.1: the packed set stated instead of implied — `docs/rules/` mandatory because `explain` names those pages, the development record kept in the repository, and the README image published because npm renders it |
| 17 | [`0032`](../../rfcs/0032-stage-only-release/rfc.md) | 17.2 and 17.3: a trusted publisher granted `npm stage publish` only, the tag stages instead of publishing, approval by a human with 2FA, and the first version bootstrapped off a staged placeholder instead of an out-of-band `npm publish` |
| 11.7 | [`0033`](../../rfcs/0033-start-points-at-pnpm/rfc.md) | 11.7: the reference line naming where pnpm's installation is documented, printed when the path carries a step that runs pnpm, and the one place 0018 is narrowed — a reference where the tool cannot name a command safely |
| 11.7 | [`0033`](../../rfcs/0033-start-points-at-pnpm/rfc.md) | 11.7: the reference line names the condition it answers — pnpm not being on the `PATH` — instead of stating the fact alone, which read as an unmet prerequisite at the foot of a plan |
| 11.7 | [`0034`](../../rfcs/0034-the-resolve-comes-before-the-pin/rfc.md) | 11.7: `pnpm install --lockfile-only` prints before `pin --apply` when no foreign lockfile produced one, because `pin` copies the version from `pnpm-lock.yaml` and a lockfile that records none gives it nothing to copy; the table gains that row and renumbers from 7 up, and the pin's label names the ranges `package.json` declares instead of an outcome the write may not reach |
| 10.3 | [`0003`](../../rfcs/0003-first-ten-minutes/rfc.md) | 10.3: the continuation also names **why** the rules are off — the preset's day-zero scope, the config, or both counts — because the cause is per rule and one clause cannot be true of a set with two causes |
| 7 | [`0039`](../../rfcs/0039-the-bot-config-is-read-where-the-tool-reads-it/rfc.md) | 7.1: the `ci` target names every bot configuration Renovate and Dependabot read — the three `renovate.json{,c,5}` spellings at the root and under `.github/` and `.gitlab/`, the four `.renovaterc` dotfiles, both Dependabot extensions — and the `renovate` key of the root `package.json` under the name `package.json#renovate` |
| 8 | [`0039`](../../rfcs/0039-the-bot-config-is-read-where-the-tool-reads-it/rfc.md) | 8.2 R9: the configuration signal is read from the paths the tools themselves use, and presence stays the whole signal — `"automerge": true`, `"enabled": false` and a bare file are the same `info` |
| 10 | [`0041`](../../rfcs/0041-the-report-says-where-it-runs/rfc.md) | 10.1 and 10.3: `remediation.command` is written for the repository root, and the human rendering states the directory a command it prints runs in, as `(cd "<the repository root>" && <command>)`, at both print sites and only for `pnpm`, `git` and `corepack`; such a command is printed on one line, so the 96-column ceiling governs every other line (errata of 2026-11-23); the JSON document is unchanged |
| 11.7 | [`0040`](../../rfcs/0040-the-rule-the-plan-states/rfc.md) | 11.7: the rule the plan states — every `git add` path rebased against the directory the step is pasted in, every pnpm step naming the project with `-C <the repository root, from here>`, and nothing rebased and nothing added at the repository root (#535, I-94) |
| 8 | [`0042`](../../rfcs/0042-the-command-speaks-both-shells/rfc.md) | 8.2 R5: the pin is printed in one of two spellings, chosen by the name and the version — the quote-free dotted path `pnpm pkg set dependencies.is-odd=3.0.1 && pnpm install` for a name that is unscoped, carries no dot and does not start with a digit and whose version carries no `*`, which `bash` and `sh` would glob on that unquoted path, and `pnpm pkg set "dependencies[\"@types/node\"]=20.11.5" && pnpm install` for every other name and for every version carrying a star — because `cmd`, `bash` and `sh` read both and no one spelling serves every name; the two losses are named with their shell: `pwsh` 7 splits the escaped form into two arguments, and Windows PowerShell 5.1 rejects `&&` before it reads any quoting; its errata of 2026-11-23 withdraw the quoted fallback, so a command is printed only when the name, the importer directory and the version each match their grammar, and a value outside one prints no command — the finding names the manifest edit instead (#548, #552, I-96, I-97, I-98) |
| 8 | [`0043`](../../rfcs/0043-the-printed-route-is-followable/rfc.md) | 8.2 R5: when the comparison did not run, no version was recorded, so the finding names the reason and the manifest edit and never a resolve step; 8.2 R9: the message states the rule and the remediation names the action in its own words, never the same sentence twice |
| 11 | [`0043`](../../rfcs/0043-the-printed-route-is-followable/rfc.md) | 11.7: the path prints one line naming the directory it was asked from when that directory carries a manifest the workspace the plan creates does not cover, and prints no such line below a root that carries the manifest |
| 8 | [`0044`](../../rfcs/0044-the-lockfile-that-carries-patches/rfc.md) | 8.2 R5: `patchedDependencies` is an ignored top-level section — validated as a map and read no further — because a patch changes the bytes of a resolved package and not the version an importer resolves to; the recorded version's patch suffix falls to the rule that drops a peer suffix |
| 11 | [`0045`](../../rfcs/0045-pin-reaches-every-importer/rfc.md) | 11.9 and 11.7: `pin` writes the root manifest and every importer the lockfile records, one write per manifest, with `--root-only` restoring the declared narrower scope; the `start` note names the importers the next step writes |
| 6 | [`0046`](../../rfcs/0046-the-auditor-is-the-identity/rfc.md) | 6.1: the auditor is the identity — `start` stays the first command, and the tagline, `--help`, `package.json`'s description, `docs/cli.md`'s opening, `docs/concept.md`'s opening and `README.md`'s opening state the audit and never call the product an initializer, with the tagline pinned by a test |

## Changing the contract

1. Open a pull request against the file this table names, not against the record.
2. If the change introduces behaviour the record never decided, write the next record first —
   see [`../../rfcs/README.md`](../../rfcs/README.md).
3. If the change contradicts something the record decided, the record is corrected with a `## Errata`
   entry that names what was wrong and what replaced it.
4. Run the suite: `tests/drift.test.js` fails when this table stops covering the record, when an
   amendment names a record that is missing or still a `draft`, when a rule page disappears, or when a
   flag loses its documentation.
