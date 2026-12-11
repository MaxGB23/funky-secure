# The gate's six advisory findings

Six non-blocking findings the native review of #642 left, closed as three units in one pull request. None
reopens that review: each is a defect in this repository's own gate tooling — a read performed twice, a guard
that lives one layer above the command it protects, and a workflow leg that cannot tell whether the suite it
runs actually ran.

## Specs

**S1 — Scope and form.** Owner: «#643 completo: U1 → U2 → U3, un PR». The six findings of issue #643
(`type:bug`) are in scope as three units and one pull request closing it. The history is five commits: this
document, the corrections its two judged rounds produced, then one per unit — appended rather than amended, so
every frozen hash stays reachable. No release: `git diff
--stat 902fdec..HEAD` over the packaged surface — `bin src skills docs/cli.md docs/guide.md docs/concept.md
docs/rules docs/learn docs/images/diagram.jpg README.md LICENSE` — is empty at `2724727`, so the artifact is
byte-identical to `v0.16.0` and a publication today would republish the same set under another number.

**S2 — The rounds this document runs under.** Owner: «usando jueces para el plan y afirmaciones, etc». `J1`
judges this document blind, `PAIR`, before the first source write; `J2` judges the pull request body blind
before the pull request opens; `J3` audits the closeout once every `T*` row is `done`. Each round's
adjudication lands in `## Log`, which is append-only. The `## Tasks` table below groups rows by kind, never by
sequence: `J1` runs before `T1`, `J2` between `T3` and the opening of the pull request, `J3` after the merge.

**S3 — U1: `pack-guard` reads the packed set once** (R2-001 + R3-003, one defect counted twice).
`scripts/pack-guard.js:232` — `run({ root = ROOT, pack = () => packedFiles(root), sizes = () => packedSizes(root) }
= {})` — reads the two defaults independently, and both reach `packedStdout` (`:220-226`), which spawns one
`npm pack --dry-run --json` each: every run of the gate packs twice, and the file count can come from a
different read than the byte count. Requirement: one read feeds both, `packedSizes` stops existing (verified:
its only caller is that default; `packedFiles` keeps its one external caller at `scripts/review-stage.js:170`),
and a test asserts the injected read is invoked exactly once.

**S4 — U2: the id guard is `review`'s first statement** (R2-002 + R2-003 + R3-004).
`scripts/review-stage.js:36` defines `STAGE_ID` with the `i` flag and it is applied at exactly one place —
`main` at `:329` — while `review` is exported (`:151`) and passes its id straight into the command line that
`npm()` builds at `:195-198` with `execSync` over a joined string, which implies a shell. Requirement: a pure
exported `stageId(id)` becomes the **first statement of `review`**, ahead of the first spawn and the first
output (`:153` is `git rev-parse HEAD`, `:154-157` the first `say()`), the `npm stage list` round trip (`:159`) and every command the function builds — a guard anywhere later is a
guard that runs after the network, which is the defect and not the cure. `STAGE_ID` loses the `i` flag. The
refusal names only what is measured: the listing lookup is case-sensitive (`:109`, `:115`), and the ids this
repository has seen are lowercase, so an uppercase id is refused with its own message — a second regex carrying
the `i` flag exists only to choose that message — and the borrowed half, that npm never prints one, is named as
borrowed, at a cost of one command if it is ever wrong. `main` keeps its argv-level guards (`:317-328`: a
missing id, an id starting with `-`, more than one argument) and **drops `:329-332`**, because the shape now has
one owner and two guards would let the ordering test pass for the wrong reason. `review`'s
JSDoc (`:141-150`) stops promising a `2` it never returns: `review` returns `0` or `1` and throws, `main`'s
`catch` at `:334-338` turns a throw into exit 2, and the sentence that carries the `2` sits on `:145` alone
(":146" is a bare ` *`), and its exit code is `2` only because `main`'s `catch` makes it one. Behaviour for every
id that is not a stage id at all is preserved byte for byte — the same reason line
`✖ review-stage: "<id>" is not a stage id; npm stage ids are UUIDs` and the same exit 2, which is what makes
moving the guard a refactor of location rather than of output. Three tests hold that, none touching the network
or the filesystem: the pure guard asserts the **exact literal** line for both refusals;
`main(['not-a-stage-id'])` returns 2 and writes that same line to stderr, which is also the ordering proof,
because a guard placed at or after `:153` cannot answer without the network; and the JSDoc stops naming the `2`.

**S5 — U3: the drift leg earns what it asserts** (R4-002 + the two guards `ci.yml` already carries).
`.github/workflows/drift.yml:43-53` runs the `prepublishOnly` sequence with no capture of any kind, so nothing
in that leg can tell a suite that ran from one that reported nothing, and nothing can tell whether pnpm
answered. `ci.yml:83` captures the suite (`node --test > suite.log 2>&1 || status=$?`) and `:93-100` holds both
missing assertions: the count floor (`Number(m[1])<1000` at `:100`) and the `pnpm did not answer` grep
(`:96-99`), and the third at `:95` (`grep -qx 'ℹ fail 0'`), which is the only one that can see a red suite: the
floor counts cases and not failures, and the grep matches skip text, so `ℹ fail 3` over 1030 cases passes both.
Requirement: the drift leg writes the suite to `suite.log` with the construct this repository already measures —
`node --test > suite.log 2>&1 || status=$?`, then `cat`, then `[ -z "${status:-}" ] || exit "${status}"`, the
carrier `ci.yml:85` supplies under its single-command shape — because a `||` leaves the compound at `0` and
`bash -e` never propagates it; and its guard step carries all three assertions of `ci.yml:95-100`. The extraction
contract in `tests/ci-coverage.test.js` — the literal `DRIFT.includes` at `:106` and the sweep
`/^ {10}(node .+)$/gm` at `:113`, compared for set equality against `prepublishOnly` — is amended to take each
ten-space-indented `node` line's stem **up to its first shell operator** (`\s+[>|]`) and require that stem to
equal a gate command exactly: `node --test > suite.log 2>&1 || status=$?` maps to `node --test`, while
`node --test-x` and `node scripts/pack-smoke.js --flag` map to nothing and are refused, because a changed
argument is not a capture. Every such line must map and every gate command must own exactly one line — an
unmapped line fails the derivation instead of being filtered out — so the test proves both directions: each gate
command runs unmodified up to its first operator, and no other `node` command runs at all.

**S6 — Not in this document.** No release (S1's empty diff). No `docs/spec/` change: the product's behaviour
is untouched — these are scripts, a workflow and a test of the workflow. No new issue: #643 is the spec. Two
residues are declared rather than silently fixed: `npm()` still builds a shell string (`:195-198`), so the
guard closes the id path and not the shell itself; and `pack-guard.js:181-182` carries the same JSDoc line
twice, which is deduplicated only because U1 rewrites that block. One record moves with U1: `I-108`
(`docs/decisions.md:153`) lists `packedSizes` among its surfaces. That page is the **present**, edited in place
(I-22, `:66`), and its convention is a new row that supersedes an old one by number rather than a rewrite, so
`I-109` supersedes that clause **by number** and leaves the `I-108` row untouched — the route `I-104` and
`I-105` took.

**S7 — Evidence and gates.** Each unit is written test-first and observed in RED before the fix. Before the
pull request: the full suite green, `node scripts/pack-guard.js`, the self-scan CI runs
(`node bin/funky-secure.js scan --scope repo --fail-on warn`), and `node scripts/check-pr-policy.js` with the
body and labels. The merge gate is `gh pr checks <n> --json state` with no state outside `SUCCESS`, `SKIPPED`
and `NEUTRAL`.

## Tasks

| ID | Spec | Work | Route | Commit |
| --- | --- | --- | --- | --- |
| T1 | S3 | `packedReport(root)` as the single read; `run` takes one injected `read` and derives both numbers from it; `packedSizes` removed and the four `sizes` call sites in `tests/pack-guard.test.js` migrate; RED is `packedReport`'s absence and the single-invocation test counts calls on one seam; `packedStdout` stays where it is, so the source scan at `tests/pack-guard.test.js:122-127` keeps passing | inline, test first | `b20ddd2` |
| T2 | S4 | `stageId(id)` pure and exported as `review`'s first statement, `i` flag dropped, uppercase refused with its own message, `main`'s shape guard dropped, JSDoc corrected; three tests touching neither the network nor the filesystem — the exact literal reason line, `main(['not-a-stage-id'])` returning 2 with that line (which is the ordering proof), and the JSDoc's claim | inline, test first | `ac9e02e` |
| T3 | S5 | drift captures the suite with the carrier line and its guard step carries all three assertions; extraction contract scoped to the gate step, stem up to the first operator, both directions asserted; test extended | inline, test first | `b867460` |
| T4 | S1, S7 | `I-109`..`I-111` with their units, one pull request closing #643 | inline | `c2794a7` |
| J1 | S2 | this document judged blind, `PAIR`, before the first source write | `jd-judge-a` + `jd-judge-b` | `3f9f847` |
| J2 | S2 | the pull request body judged blind, `PAIR`, before it opens | `jd-judge-a` + `jd-judge-b` | `089ed56` |
| J3 | S2 | closeout audit, `SINGLE`, once every `T*` row is `done` | `jd-judge-a` | `b363ce5` |

## Log

- L1 — owner: «#643 completo: U1 → U2 → U3, un PR» (the plan that preceded it: three units, ~150 lines, no new
  ODD document because #643 is the spec).
- L2 — owner: «usando jueces para el plan y afirmaciones, etc».
- L3 — measured at `2724727` before writing: the issue's line numbers do not match the tree. It places
  `STAGE_ID` at `scripts/review-stage.js:104` and `review` at `:142-145`; the tree has `STAGE_ID` at `:36` and
  `review` at `:151-186`, with `npm()` at `:195-198` and `main`'s id check at `:329`. This document cites the
  tree. The issue's `pack-guard.js:240-244` is `run`'s body, not its signature (`:232`).
- L4 — `J1` round 1 on `3bfba80:odd/tasks/gate-advisories-closeout.md`, blob
  `aebba5156d242b4ad0bf1a1b1c388c4316b6c5aa` (`git rev-parse 3bfba80:odd/tasks/gate-advisories-closeout.md`)
  (`PAIR`, `jd-judge-a` + `jd-judge-b`): eleven rows, every one
  confirmed in whole or in part, none refuted. The load-bearing row was found independently by both
  instruments: S4 named "the command builder" as the guard's home, and a guard there fires only once an id
  enters a command — after `say()` and after the `npm stage list` round trip — so a non-stage id would have
  thrown `stageShasum`'s message instead of the preserved one, and the uppercase test could not have existed
  offline. Corrections: `stageId(id)` as `review`'s first statement; one `read` seam in `run` because the
  double spawn lives below every injection point; S5 drops `pipefail`/`tee` for the construct `ci.yml` itself
  measures; the suite's total leaves S5, where it was written from memory; `:145`, not `:145-146`; and
  `I-109` supersedes `I-108`'s `packedSizes` clause by number.
- L5 — `J1` round 2 on `eca434f:odd/tasks/gate-advisories-closeout.md`, blob
  `4fb2cf698373be6d4fa9e22784733bdead1025ba`: nine rows, all confirmed. Twenty rows across both rounds, none
  refuted. Round 2 found the two that mattered: S5's replacement construct left the suite's failure captured and
  unpropagated — a `||` ends at `0`, `bash -e` never carries it, and the floor counts cases while the grep matches
  skip text, so a red suite over 1030 cases passed both named assertions — and the "append-only" premise about
  `docs/decisions.md` was false, because that page is the present (I-22). Corrections: the explicit
  `[ -z "${status:-}" ] || exit "${status}"` carrier, all three assertions of `ci.yml:95-100` in the guard step,
  the extractor's stem-up-to-first-operator rule with both directions asserted, and byte identity pinned by
  `main(['not-a-stage-id'])` rather than by a source scan. **The family's cap of two judged rounds is reached:**
  the corrections are pinned by the tests of T1–T3, and a third round is the owner's decision, not mine.
- L6 — measured at `b867460` after T3, by the parent: `node --test` → `tests 1081`, `pass 1080`, `fail 0`,
  `skipped 1`, exit 0 (1074 before the branch: two in `pack-guard`, three in `review-stage`, two in
  `ci-coverage`); `node scripts/pack-guard.js` → `83 packed files against 11 entries of the files contract` and
  `410304 B packed and 1032303 B unpacked against the 460000 B / 1140000 B ceilings`, exit 0 — the numbers it
  printed when it read twice; `node bin/funky-secure.js scan --scope repo --fail-on warn` → exit 0, all six
  rules pass. The carrier, measured outside the workflow because the workflow cannot be run here: a `false`
  command under `|| status=$?` plus the carrier exits 1 and runs nothing after it, a `true` run continues, and
  `grep -qx 'ℹ fail 0'` over a log holding `ℹ fail 3` exits 1.
- L7 — `J2` round 1 on the pull request body at
  `sha256 03afa535bc857e35fc6e156697d147b7b4754764b5fde2b27e8db14373d15aaa`
  (`sha256sum C:/Users/<user>/AppData/Local/Temp/pr-body-gate-advisories.md`), `PAIR`, blind, two instruments: nine
  rows, all confirmed. Both found the defect that mattered — the `review-stage` citations were the tree's **before**
  the change, so at this head they landed inside `stageShasum`. Corrections: `:179`, `:181`, `:182-185`, `:187` and
  `:132` at head; "all six rules pass" replaced by the run's own summary (`0 errors · 0 warnings · 0 info · 11
  passing · 2 skipped`, two rules not verified by name); the two moved test files named in the inventory; the
  `grep -qx` premise and the `pull_request` path trigger marked as borrowed. One round, not two: every correction is
  a citation or a count re-read from the tree, and none is a new claim. **That recipe no longer reproduces the judged
  bytes:** the body file was then overwritten with the corrections and the adjudication, so `sha256sum` on that path
  now reports `95bd54cd2697e02adf9f03a497881609271b77a6b42c87ba8804abb34077f844`. The digest above is what identifies
  the bytes that were judged; the file is a scratch path, never a record.
- L8 — closed by PR [#645](https://github.com/MaxGB23/funky-secure/pull/645), merged as `c2794a7` on 2026-12-08,
  which closed #643. The gate was read immediately before the merge: nine checks `SUCCESS` and zero states outside
  `SUCCESS`/`SKIPPED`/`NEUTRAL`, `mergeStateStatus` `CLEAN`. `newest-tools` — the drift leg this change rewrites —
  passed on `089ed56` ([run 47962076125](https://github.com/MaxGB23/funky-secure/actions/runs/47962076125)), so the
  carrier, the three guards and the amended extractor ran on `npm@latest` and `pnpm@latest`, which is the half no
  local run could measure — `gh run view 47962076125 --json jobs` lists both new steps as `success`, the gate step
  with the capture and the carrier and the guard step after it. At the merged head: suite 1081 tests / 1080 pass / 0
  fail / 1 skip, `pack-guard` 83 files
  and the same `410304 B` / `1032303 B`, self-scan `0 errors · 0 warnings · 0 info · 11 passing · 2 skipped`. The
  branch was first named `bug/gate-advisories` and `check-pr-policy` refused it — `bug` is a label, not a branch
  type — so it was renamed to `fix/gate-advisories` before any pull request existed, and the abandoned name was
  deleted from the remote while it held nothing. The push run on `main` for `c2794a7` passed: run `47981845760`,
  seven jobs `success` and `pr-policy` `skipped`, which is what a push to `main` produces and is not a failure.
  `node scripts/wait-for-ci.js c2794a7` could not report it and said `no run for this commit yet` until it exited
  2 — unknown, never a failure. Cause measured: the script resolves its argument with `git rev-parse` (`:237`)
  because `gh run list --commit` matches nothing for an abbreviated SHA (`:202-204`), and the merge commit existed
  only on the remote until the local pull. `gh run list --commit c2794a7` → 0 rows;
  `--commit c2794a7cb4eac97af39b923bb3f0b7b4307c05e4` → 1. The order that works is pull, then wait.
- L9 — `J3` closure audit (`SINGLE`, `jd-judge-a`) on blob `ce463fe1acacc477ac1a174dc2f9cee057841c05` (`62a9262`):
  three rows, all confirmed. Corrections: `L7` now carries the full digest it judged and says the scratch file was
  overwritten, instead of leaving a recipe that silently mismatches; `J2`'s cell names `089ed56`, the commit holding
  its adjudication; and the RED observations `S7` promises are recorded here, because the audit is right that a
  record of green runs cannot point at them, and a merged tree cannot show its own RED:
  - **U1** — `packedReport is the one read of the packed set` (`actual 'undefined'`, `expected 'function'`) and
    `run has no single read to inject until packedReport exists`, exit 1 each, observed before `b20ddd2`, with no
    npm spawned.
  - **U2** — `TypeError: stageId is not a function` at the pure guard, and `the passing code is named` for the
    JSDoc, exit 1 each. The byte-identical-output half held on the base by construction, since `main` answered from
    its own guard; what was red is that the guard had no second home to pass from.
  - **U3** — `the suite is not written to suite.log with its exit code kept, so the leg cannot tell a suite that ran
    from one that reported nothing` (actual line `          node --test`) and
    ``the workflow declares no step named `the leg ran the suite it claims` ``, exit 1. The amended extraction case
    was **not** red against the base: today's gate step already maps cleanly, and its RED needs a workflow whose
    argument changed — declared here rather than implied.
- L10 — the citation this document carries for its own residue is stale: `npm()` is not at `:195-198` but at
  `:223-226`. `git grep -n 'execSync' -- scripts/review-stage.js` prints `24:` and `225:`, and `sed -n '223,226p'`
  shows `function npm(cwd, args)`. The residue itself stands unchanged — the guard closes the id path, not the shell
  — and only the line number was wrong. Appended rather than edited, because this Log is evidence.
