# Toolchain and artifact budgets

Five mechanisms so the release gate does not depend on which npm the machine carries, and so the
artifact's size is a decision instead of a discovery. Both came out of shipping 0.16.0: the gate found
a script that assumed npm 11's output shape, and the tarball had grown ~98 kB since anyone measured it.

## Specs

**S1 — The npm that builds the artifact is an exact version.** `release.yml` installs `npm@<exact>`
instead of `npm@^11.15.0`, and the comment that justified the range is replaced by the reason for the
pin. Says: «me gustan todos los puntos». Measured at `cfb4b80`: `release.yml:35` carries the range.

**S2 — A gate leg runs on the newest npm and pnpm.** A CI job runs `pack-guard`, `pack-smoke` and
`release-guard` with `npm@latest` and `pnpm@latest`, so the boundary tool is exercised before a
maintainer's machine exercises it. Says: «las versiones pueden diferir de maquina a maquina».

**S3 — A test binds the workflow to the version.** `tests/release-workflow.test.js` asserts the pin is
exact and satisfies the floor `docs/delivery.md` §17.2 names, beside the assertion that every action is
pinned to a commit sha. Says: «esto va en contra de nuestro ci con versiones con sha en actions?» — the
answer the test gives: no, and both are the same discipline.

**S4 — The staged artifact is reviewed by a script.** `scripts/review-stage.js` takes a stage id,
downloads the tarball to a temporary directory outside the repository, compares its `sha1` with the
`shasum` the registry lists and its file set with `npm pack` at the tag, and exits non-zero on a
difference. Says: «imagina un escenario donde fueran cambios importantes».

**S5 — The packed set has a weight ceiling.** The gate refuses a packed set above a ceiling derived
from the measured 0.16.0 artifact, not from taste, and the derivation is written where the number is.
Says: «no está de más validar el espacio, debe ser una cantidad coherente, un buen techo».

## Tasks

| ID | S# | Route | Work | Acceptance | Commit |
|---|---|---|---|---|---|
| T1 | S1 S3 | inline | `release.yml` pins the npm exactly, its comment says why, and `tests/release-workflow.test.js` asserts the pin and the §17.2 floor | the test fails against `^11.15.0` and passes against the pin; the workflow still stages | — |
| T2 | S2 | inline | a CI job on `ubuntu-24.04` installs `npm@latest`/`pnpm@latest` and runs the three gate scripts; `tests/ci-coverage.test.js` asserts the job and its commands exist | the job's commands are exactly the gate's; the assertion fails if a command is dropped | — |
| T3 | S4 | worker | `scripts/review-stage.js` with a pure comparison function and a test that feeds it two file sets and two hashes | the test needs no network; a sha1 mismatch and a set difference each fail with a named problem | — |
| T4 | S5 | inline | `pack-guard` reads both `npm pack --json` shapes **and** takes the sizes, then refuses a set above the ceiling; the ceiling's arithmetic is in the code | RED by lowering the ceiling below today's artifact; the reported numbers carry their unit | — |
| T5 | S1-S5 | inline | the record: `docs/delivery.md` §17.2 and §17.4 updated, `docs/decisions.md` I-107…, this document's table and Log | every S# has a row that answers it | — |
| J1 | S1-S5 | funky-judge `PAIR` | **Pending.** Before the first source write, or immediately if source landed first — which it did, and L4 says so | every claim of the plan is refuted or stands; the five specs survive a reader who did not write them | — |
| J2 | S1-S5 | funky-judge `PAIR` | **Pending.** Before the pull request opens, never after the merge | the claims of the commit and the PR body each hold against the tree | — |
| J3 | S1-S5 | funky-judge `SINGLE` | **Pending.** When every `T*` row of this document is `done` | every `S#` accounted for by a row | — |

## Log

### L1 — the request, verbatim

> esto va en contra de nuestro ci con versiones con sha en actions? me gustan todos los puntos, el 5 no
> tanto, pero como toma poco tiempo igual lo aceptamos, no está de más validar el espacio, debe ser una
> cantidad coherente, un buen techo.

and, one turn earlier:

> qué recomiendas para mejorar el flujo, un fallo puede suceder en cada update de pnpm, etc, las
> versiones pueden diferir de maquina a maquina. Por suerte los cambios no se empaquetan, pero imagina
> un escenario donde fueran cambios importantes. Tambien me he puesto a pensar, todo lo que se empaqueta
> es importante? ya que el peso ha subido considerablemente.

### L2 — the measurement that started it, and one correction

`pack-smoke.js` exited `1` on npm 12.2.3 with `✖ npm pack answered with JSON that is not an array of
packed entries`: npm 12 answers with a map keyed by package name. Fixed in #636 (`902fdec`, I-106) and
shipped in 0.16.0. The correction to the intuition that the weight grew from documentation: at the
decision in `odd/tasks/npm-release-stage-only.md` S1/S2 the record measured 934 kB unpacked; today the
artifact is 1,032,303 B unpacked, `docs/` fell 528 → 439 kB (the diagram was redrawn 168,629 → 138 kB)
and the code grew ~187 kB. What grew is `src/`, not the pages.

### L3 — the same assumption, one file over

`scripts/pack-guard.js` parses `npm pack --json` with `Array.isArray(parsed) ? parsed[0] : null`, so it
carries the same npm-12 assumption `pack-smoke` carried. It stayed green because it resolves a
*different binary*: `npm_execpath`, then the CLI bundled with `process.execPath`, then `PATH`. On this
machine that is the npm inside Node 24, not the 12.2.3 on `PATH` — two npm binaries inside one gate.
T4 fixes the parse and takes the sizes from the same read.

### L4 — the parent implemented before J1, and the branch is parked

The owner's answer accepted the five points and said what the weight ceiling had to be; it did not say
"start tonight", and the plan was going to be read tomorrow. The parent read acceptance of the points as
authorization to write, opened this document **without the J rows**, and committed two units to
`chore/declare-and-bound-the-gate` before any judge saw the plan. The rows are added here, in the same
edit that records the misstep.

State, so nothing is ambiguous: the branch carries `5a18d9d` and `3b46b68` and **is not pushed**; `main`
is untouched at `cfb4b80`; a worker building `scripts/review-stage.js` was cancelled with its partial
test removed, so the tree holds this document alone. Nothing merges until J1 speaks, and the owner decides
whether those two commits are evidence for the plan or work to redo.
