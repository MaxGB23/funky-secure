# The gate's six advisory findings

Six non-blocking findings the native review of #642 left, closed as three units in one pull request. None
reopens that review: each is a defect in this repository's own gate tooling — a read performed twice, a guard
that lives one layer above the command it protects, and a workflow leg that cannot tell whether the suite it
runs actually ran.

## Specs

**S1 — Scope and form.** Owner: «#643 completo: U1 → U2 → U3, un PR». The six findings of issue #643
(`type:bug`) are in scope as three units, one pull request closing it, and four commits: this document, then
one per unit. No release: `git diff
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
exported `stageId(id)` becomes the **first statement of `review`**, ahead of the first `say()` (`:153-157`),
the `npm stage list` round trip (`:159`) and every command the function builds — a guard anywhere later is a
guard that runs after the network, which is the defect and not the cure. `STAGE_ID` loses the `i` flag. The
refusal names only what is measured: the listing lookup is case-sensitive (`:109`, `:115`), and the ids this
repository has seen are lowercase, so an uppercase id is refused with its own message — a second regex carrying
the `i` flag exists only to choose that message — and the borrowed half, that npm never prints one, is named as
borrowed, at a cost of one command if it is ever wrong. `main` keeps its argv-level guards (`:317-328`: a
missing id, an id starting with `-`, more than one argument) and **drops `:329-332`**, because the shape now has
one owner and two guards would let the ordering test pass for the wrong reason. `review`'s
JSDoc (`:141-150`) stops promising a `2` it never returns: `review` returns `0` or `1` and throws, `main`'s
`catch` at `:334-338` turns a throw into exit 2, and the sentence that carries the `2` sits on `:145` alone
(":146" is a bare ` *`). Behaviour for every id that is not a stage id at all is preserved byte for byte — the
same reason line `✖ review-stage: "<id>" is not a stage id; npm stage ids are UUIDs` and the same exit 2,
which is what makes moving the guard a refactor of location rather than of output. Its three tests touch
neither the network nor the filesystem: the pure guard, the ordering (the guard's call precedes the first
`npm(` in `review`'s body), and the JSDoc's claim.

**S5 — U3: the drift leg earns what it asserts** (R4-002 + the two guards `ci.yml` already carries).
`.github/workflows/drift.yml:43-53` runs the `prepublishOnly` sequence with no capture of any kind, so nothing
in that leg can tell a suite that ran from one that reported nothing, and nothing can tell whether pnpm
answered. `ci.yml:83` captures the suite (`node --test > suite.log 2>&1 || status=$?`) and `:93-100` holds both
missing assertions: the count floor (`Number(m[1])<1000` at `:100`) and the `pnpm did not answer` grep
(`:96-99`). Requirement: the drift leg writes the suite to `suite.log` and runs those two assertions over it,
using the construct this repository already measures — redirection plus `|| status=$?` plus `cat`, and an
explicit early exit that reproduces what `bash -e` does on the remaining commands — rather than a pipe whose
exit-code behaviour nothing here has measured. The extraction contract in `tests/ci-coverage.test.js` — the
literal `DRIFT.includes` at `:106` and the sweep `/^ {10}(node .+)$/gm` at `:113`, compared for set equality
against `prepublishOnly` — is amended to read each ten-space-indented `node` line as a gate command only when
the line **equals** that command or begins with it **followed by whitespace**, so an output suffix is tolerated
while `node --test-x` is still refused; the amendment is what keeps the derivation proving "every gate command
runs" once `node --test` carries its capture.

**S6 — Not in this document.** No release (S1's empty diff). No `docs/spec/` change: the product's behaviour
is untouched — these are scripts, a workflow and a test of the workflow. No new issue: #643 is the spec. Two
residues are declared rather than silently fixed: `npm()` still builds a shell string (`:195-198`), so the
guard closes the id path and not the shell itself; and `pack-guard.js:181-182` carries the same JSDoc line
twice, which is deduplicated only because U1 rewrites that block. One record moves with U1: `I-108`
(`docs/decisions.md:153`) lists `packedSizes` among its surfaces, and `docs/decisions.md` is append-only, so
`I-109` supersedes that clause **by number** and rewrites no row — the route `I-104` and `I-105` took.

**S7 — Evidence and gates.** Each unit is written test-first and observed in RED before the fix. Before the
pull request: the full suite green, `node scripts/pack-guard.js`, the self-scan CI runs
(`node bin/funky-secure.js scan --scope repo --fail-on warn`), and `node scripts/check-pr-policy.js` with the
body and labels. The merge gate is `gh pr checks <n> --json state` with no state outside `SUCCESS`, `SKIPPED`
and `NEUTRAL`.

## Tasks

| ID | Spec | Work | Route | Commit |
| --- | --- | --- | --- | --- |
| T1 | S3 | `packedReport(root)` as the single read; `run` takes one injected `read` and derives both numbers from it; `packedSizes` removed and the four `sizes` call sites in `tests/pack-guard.test.js` migrate; RED is `packedReport`'s absence, and the single-invocation test counts calls on that one seam | inline, test first | — |
| T2 | S4 | `stageId(id)` pure and exported as `review`'s first statement, `i` flag dropped, uppercase refused with its own message, JSDoc corrected; three tests touching neither the network nor the filesystem | inline, test first | — |
| T3 | S5 | drift captures the suite and runs both assertions; extraction contract amended to prefix matching; test extended | inline, test first | — |
| T4 | S1, S7 | `I-109`..`I-111` with their units, one pull request closing #643 | inline | — |
| J1 | S2 | this document judged blind, `PAIR`, before the first source write | `jd-judge-a` + `jd-judge-b` | — |
| J2 | S2 | the pull request body judged blind, `PAIR`, before it opens | `jd-judge-a` + `jd-judge-b` | — |
| J3 | S2 | closeout audit, `SINGLE`, once every `T*` row is `done` | `jd-judge-a` | — |

## Log

- L1 — owner: «#643 completo: U1 → U2 → U3, un PR» (the plan that preceded it: three units, ~150 lines, no new
  ODD document because #643 is the spec).
- L2 — owner: «usando jueces para el plan y afirmaciones, etc».
- L3 — measured at `2724727` before writing: the issue's line numbers do not match the tree. It places
  `STAGE_ID` at `scripts/review-stage.js:104` and `review` at `:142-145`; the tree has `STAGE_ID` at `:36` and
  `review` at `:151-186`, with `npm()` at `:195-198` and `main`'s id check at `:329`. This document cites the
  tree. The issue's `pack-guard.js:240-244` is `run`'s body, not its signature (`:232`).
- L4 — `J1` round 1 on blob `aebba515…` (`PAIR`, `jd-judge-a` + `jd-judge-b`): eleven rows, every one
  confirmed in whole or in part, none refuted. The load-bearing row was found independently by both
  instruments: S4 named "the command builder" as the guard's home, and a guard there fires only once an id
  enters a command — after `say()` and after the `npm stage list` round trip — so a non-stage id would have
  thrown `stageShasum`'s message instead of the preserved one, and the uppercase test could not have existed
  offline. Corrections: `stageId(id)` as `review`'s first statement; one `read` seam in `run` because the
  double spawn lives below every injection point; S5 drops `pipefail`/`tee` for the construct `ci.yml` itself
  measures; the a suite's total leaves S5, where it was written from memory; `:145`, not `:145-146`; and
  `I-109` supersedes `I-108`'s `packedSizes` clause by number.
