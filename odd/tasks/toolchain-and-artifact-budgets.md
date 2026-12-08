# Toolchain and artifact budgets

Five mechanisms so the release gate does not depend on which npm the machine carries, and so the
artifact's size is a decision instead of a discovery. Both came out of shipping 0.16.0: the gate found
a script that assumed npm 11's output shape, and the artifact carried 75,474 B more than the staging
decision had recorded — whose size that record printed as `934 kB`, the 934.4 KiB nobody converted.

## Specs

**S1 — The npm that builds the artifact is an exact version.** `release.yml` installs `npm@<exact>`
instead of `npm@^11.15.0`, and the comment that justified the range is replaced by the reason for the
pin. Says: «me gustan todos los puntos». Measured at `cfb4b80`: `release.yml:35` carries the range.

**S2 — A gate leg runs on the newest npm and pnpm.** A CI job runs the whole sequence `prepublishOnly`
runs — `node --test`, the self-scan, `release-guard`, `pack-guard`, `pack-smoke`, in that order — with
`npm@latest` and `pnpm@latest`, so the boundary tool is exercised before a maintainer's machine exercises
it. Says: «las versiones pueden diferir de maquina a maquina».

**S3 — A test binds the workflow to the version.** `tests/release-workflow.test.js` asserts the pin is
exact and satisfies the floor `docs/delivery.md` §17.2 names, beside the assertion that every action is
pinned to a commit sha. Says: «esto va en contra de nuestro ci con versiones con sha en actions?» — the
answer the test gives: no, and both are the same discipline.

**S4 — The staged artifact is reviewed by a script.** `scripts/review-stage.js` takes a stage id, runs
`npm stage download <id>` from a scratch directory — the command writes `<name>-<version>-<id>.tgz` into
the working directory and ignores a destination argument, so the directory is the only lever — compares
the tarball's `sha1` with the `shasum` `npm stage list` reports, and its file set with the one
`npm pack --dry-run --json` reports in the worktree it runs from, printing the commit it measured — what
makes that the right tree is the ritual's precondition (a clean tree on `main`, a gate that was green for
the commit the tag points at), never the script. It leaves no file behind and exits non-zero on a
difference. Says: «imagina un escenario donde fueran cambios importantes». It reaches the network as
maintainer tooling, on the same footing as `open-pr.js`, `wait-for-ci.js` and `probe-permissions.js`,
which already run `gh`: "no network" is written unqualified among the working rules, `docs/spec/scope.md`
is what bounds the product, and this script stands on precedent rather than on a rule that exempts it.

**S5 — The packed set has a weight ceiling.** The gate refuses a packed set above a ceiling derived
from the measured 0.16.0 artifact, not from taste, and the derivation is written where the number is.
Says: «no está de más validar el espacio, debe ser una cantidad coherente, un buen techo».

## Tasks

| ID | S# | Route | Work | Acceptance | Commit |
|---|---|---|---|---|---|
| T1 | S1 S3 | inline | `release.yml` pins the npm exactly, its comment says why, and `tests/release-workflow.test.js` asserts the pin and the §17.2 floor | the test fails against `^11.15.0` and passes against the pin; the workflow still stages — **observed**: RED on the range, 19/19 green on the pin | `5a18d9d` |
| T2 | S2 | inline | a CI job on `ubuntu-24.04` installs `npm@latest`/`pnpm@latest` and runs `prepublishOnly`'s five commands; `tests/ci-coverage.test.js` derives them from `prepublishOnly` itself, never from a literal list | the assertion fails when `drift.yml` drops a command the gate runs, or runs one it does not; order is not asserted, and `S2` does not ask it to | `5a18d9d` |
| T3 | S4 | worker | `scripts/review-stage.js` with a pure comparison function — one `(sha1, shasum)` pair and two file sets — plus a test that feeds it those; the download runs in a scratch cwd | the test needs no network; a sha1 mismatch and a set difference each fail with a named problem; the CLI refuses a second id, which the 4R review demanded | `4add113` |
| T4 | S5 | inline | `pack-guard` reads both `npm pack --json` shapes — the npm-12 assumption `L3` measures, which no `S#` names and `L6` declares against `T5` — **and** takes the sizes, then refuses a set above the ceiling; the ceiling's arithmetic is in the code | RED by lowering the ceiling below today's artifact; the reported numbers carry their unit | `3b46b68` |
| T5 | S1-S5 | inline | **Done** across three commits: §17.2 and §17.4 landed in `5a18d9d`, `I-107`/`I-108` in `3b46b68`, and the table, the checkpoints' outcomes and the Log here | every `S#` has a row that answers it, and every row that answers work no `S#` names says so in the Log | `5a18d9d` `3b46b68` `9366418` `3e15e48` |
| J1 | S1-S5 | funky-judge `PAIR` | **Done.** Two rounds, over `3434d12` and `9366418`; the adjudications are `L5` and `L6` | every claim of the plan is refuted or stands; the five specs survive a reader who did not write them | `9366418` `3e15e48` |
| J2 | S1-S5 | funky-judge `PAIR` | **Done.** Two rounds over the body as frozen in `.judge/inputs/pr-body.md`; the adjudication is `L7` | the claims of the commit and the PR body each hold against the tree | `L7 (this commit)` |
| J3 | S1-S5 | funky-judge `SINGLE` | **Done.** Ran over `873aa55`; the adjudication is `L8`, and the six advisory findings are #643 | every `S#` accounted for by a row | `L8 (this commit)` |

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

*Appended after J1: the three figures in this paragraph are mine, and two of them compare unlike things.
They are superseded by `L5`, which recomputes each one and names its unit and its set. The paragraph
stands as written because this Log is append-only.*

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
test removed, so the tree holds this document alone. Nothing merges until J1 speaks, and the owner
decides whether those two commits are evidence for the plan or work to redo.

### L5 — J1 round 1: two blind judges, and every winning row was arithmetic or a record that had moved on

Round 1 of `J1`, `PAIR`, over `3434d12:odd/tasks/toolchain-and-artifact-budgets.md` — blob
`912240b8382afe5eb817661e48362e12e347fae4`, sha256
`0020492cfbd84955845e89eea11f9d0db9a9a3978b2b066349122c0aa15a5b8f`, 87 lines. Judges: `jd-judge-a`
(`opencode-go/deepseek-v4.1-flash`) and `jd-judge-b` (`opencode-go/muse-spark-1.3-contributor`), the same
thirteen questions, neither seeing the other or this defence. `+VERIFY` was decided `met` before the
launch and the parent ran the deterministic claims itself: S1's citation (`cfb4b80:release.yml:35`), L3's
quote and resolution order (`cfb4b80:scripts/pack-guard.js:160`, `:134`, `:135`, `:140`), and S5's
arithmetic (`410,304 × 1.1 = 451,334`, rounded up to `460,000`; `1,032,303 × 1.1 = 1,135,533`, rounded up
to `1,140,000`). Both rows and the checks are in `.judge/j1-toolchain/`, which is scratch and never
committed.

A returned 4 rows, B returned 9. Every row was re-measured here; none was accepted on a judge's word.

**Won — L2's arithmetic.** The three figures were mine and two of them compared unlike things:
- **Growth is 75,474 B, not ~98 kB.** At `150b92e` the packed set was 82 files, **956,829 B** — what
  `odd/tasks/npm-release-stage-only.md:57` printed as `934 kB`, which is 934.4 **KiB**. The 98 exists only
  if that number is read as decimal kB. Like for like: 956,829 → 1,032,303 B.
- **Packed `docs/` fell 528,210 → 448,800 B**, and `528 → 439` mixed a decimal figure with a binary one
  (438.3 KiB). The fall is real and has a cause: `files` narrowed from `docs/` whole at `150b92e` to five
  entries at `902fdec`. The docs **tree** did not fall — it went 528,210 → 1,012,297 B.
- **Code grew 148,545 B, not ~187 kB**: `bin/` + `src/` + `skills/` 415,396 → 563,941 B. The 187 was the
  residual of the two wrong figures, not a measurement.
- **The diagram went 168,629 → 141,393 B** (138.1 KiB), and the old file still lives in the tree as
  `docs/images/diagram-legacy.jpg`, outside `files`.
The header's "~98 kB" is corrected in place; L2 keeps its own words and carries one appended line.

**Won — T5 listed work the units had already done.** `git diff cfb4b80 3434d12 -- docs/delivery.md` shows
§17.2's exact-pin paragraph and §17.4's two bullets arriving with `5a18d9d`, and
`3434d12:docs/decisions.md:152-153` holds `I-107`/`I-108` from `3b46b68`. T5 named them as pending, so a
reader executing it duplicates the entries. T5 now says what remains.

**Won — five commands, not three.** `3434d12:package.json:34` runs `node --test`, the self-scan,
`release-guard`, `pack-guard` and `pack-smoke`; `drift.yml` runs the same five under a step whose name says
so. S2 named three, and T2's acceptance claimed "exactly the gate's" while `tests/ci-coverage.test.js`
asserts each command is present and says nothing about extras. S2 now names the sequence; T2's acceptance
says what the assertion actually proves.

**Won — S4's three premises were all wrong against this repository's own runbook.**
`.agents/skills/release/SKILL.md:32-34` and `:84-90` record that `npm stage download <id>` writes
`<name>-<version>-<id>.tgz` into the working directory and ignores a destination argument, that the
`shasum` to compare against comes from `npm stage list`, and that the file set is compared with §17.4's
packed set. S4 said "a temporary directory outside the repository", "the registry lists" and "`npm pack`
at the tag". Corrected, and the scratch-cwd requirement moved into T3's work.

**Won — the Commit cells.** `5a18d9d` and `3b46b68` were ancestors of the branch while every cell read
`—`, and L4 mapped neither to a row. Filled.

**Won — T4 answers work no `S#` names.** The npm-12 parse fix is `L3`'s finding and no spec states it;
T4's column read `S5` alone. It now reads `S2 S5`, and the row says which half is which.

**Won — "the tree holds this document alone".** The commit adds the document alone; the branch differs
from `main` in **nine files**, 363 insertions. L4's sentence is corrected here rather than rewritten.

**Lost — the "no network" tension.** A read S4 as the first script to reach the network and write outside
the repository, against `AGENTS.md`. The fact that decides it: `scripts/open-pr.js`,
`scripts/wait-for-ci.js` and `scripts/probe-permissions.js` already reach it through `gh`, so the rule
binds the product, not `scripts/`. The finding becomes a lesson instead of work — and the sentence that
made it plausible is kept: S4 now says which footing the script stands on, because "no network" reads as
absolute and a reader deserves the precedent rather than the silence.

T1's acceptance was observed while adjudicating rather than assumed: reverting the pin to `^11.15.0`
fails `tests/release-workflow.test.js` with `actual: '^11.15.0'` against `/^\d+\.\d+\.\d+$/`, and the pin
restores 19/19.

### L6 — J1 round 2: the corrections were judged, and six of them did not survive

Round 2 of `J1`, `PAIR`, over `9366418:odd/tasks/toolchain-and-artifact-budgets.md` — blob
`7debc21ca2e7a9e7ba009a6a28cba958bda9b7cb`, sha256
`cb6e74a29c1dc89d4e8d8a320b2ae64f3d9a28419758a6d0566fb035243fde72`, 164 lines. The same two instruments,
same blindness. This is the family's second and last round: a third is the owner's decision, and none was
taken.

**Won — a CRITICAL against this Log, and it was mine.** The commit that carried `L5` deleted the words
"so the tree holds this document alone" from inside `L4`, while `L5` claimed it had *recorded* the
correction instead of rewriting it. The Log is append-only: `L4`'s sentence is restored, and the correction
lives in this entry. `L5` stands as written, wrong numbers and all, because that is what append-only
means — the next reader is owed the mistake and the fact that found it.

**Won — `L5` said "three figures"; `L2` carries four.** 934 kB, `528 → 439`, `168,629 → 138 kB` and
`~187 kB`. The fourth is the diagram's, and it is the same KiB-for-kB slip: 141,393 B is 138.1 KiB. All
four are superseded here.

**Won — the docs fall has two causes, not one.** `L5` said the `files` narrowing caused it. The diagram is
inside both packed sets and fell 27,236 B of the 79,410 B fall; the narrowing accounts for the rest, and
the pages themselves grew. One cause named when two are measured is the same defect as no unit at all.

**Won — six entries, not five.** `902fdec:package.json` lists `docs/cli.md`, `docs/guide.md`,
`docs/concept.md`, `docs/rules/`, `docs/learn/` and `docs/images/diagram.jpg`.

**Won — "82 packed files, 956,829 B" conflated the noun once more.** 956,829 B is the unpacked size of
those 82 files; the tarball they pack into is a different number entirely. Written that way here.

**Won — the third source is `:136`, and `:140` is the throw.** `L5` cited `:140`.

**Won — "the rule binds the product, never `scripts/`" overstates what is written.** `AGENTS.md` writes
`no network` unqualified among the working rules; `docs/spec/scope.md` is what bounds the product, and the
`scripts/` reading is precedent — `open-pr.js`, `wait-for-ci.js` and `probe-permissions.js` already run
`gh`. `S4` now says exactly that instead of asserting a rule nobody wrote.

**Won — `T4`'s column could not read `S2`.** `S2` states a CI leg; it never states that `pack-guard` must
read the map shape. The column is back to `S5`, and the parse fix is declared as work no `S#` names, which
is what `T5`'s acceptance now demands be said.

**Won — `T5` and `J1` cells.** `T5` was performed by three commits and its cell says which; `J1`'s cell
points at `9366418`, where the adjudication lives, instead of at "this commit". `L5`'s "nine files, 363
insertions" is nine files: the insertion count was true at `3434d12` and stale one commit later, which is
what a number over a moving branch always does.

**Won — the test did not derive the gate.** `tests/ci-coverage.test.js` asserted that five literals were
present in `drift.yml` and never read `prepublishOnly`, so a command added to the gate afterwards stayed
invisible and "the whole sequence `prepublishOnly` runs" became false while the test stayed green. It now
reads `prepublishOnly` and compares both directions: a command the gate runs and the leg does not fails it,
and a command the leg runs that the gate does not fails it too. Order is still not asserted, and `T2`'s
acceptance says so.

**Won — §17.4's opening paragraph contradicted the sequence below it.** It described `prepublishOnly` as
"the full `node --test` suite, the drift gate, the self-scan … and the packed-file check" while the gate
runs five commands and two of them are the packed-file checks. The paragraph predates this feature; §17.4
is the section this batch rewrites, so it was corrected there, in `docs/delivery.md`.

**Lost — nothing.** Round 2 refuted no claim of the work: every row above corrects my own words.

Both rounds' verdicts sit in `.judge/j1-toolchain/` and `.judge/j1-toolchain-r2/`, gitignored and never
committed. `J1` is closed at the cap of two rounds.

### L7 — J2's two rounds, the leg that proved the batch right, and the review that found the leg

**J2, round 1** (`PAIR`, nine rows) refuted the body and the contract page with facts, and every one won:
§17.4 promised a test that verifies the *order* of the drift leg while the test says in words that order is
not compared; §17.2 restated the rejected range two lines above the bullet replacing it; §17.3 and the
runbook never mentioned `scripts/review-stage.js`, so the batch shipped a 336-line ritual tool nobody was
told to run; and the body called eight tests "the pure comparison" while two of them read the `npm stage
list` shape. **Round 2** (two CRITICAL) refuted the corrections: the body promised the command comparison
"both ways" over a reader that only inspects `node` lines, and it said `ci.yml` closes the `pnpm did not
answer` hole — true of the `test-macos` job alone, while the matrix `test` job and the drift leg keep it.
Both are now stated as the tree is, not as the batch wished it were. Fixes: `3e15e48`, `5b91d60`,
`6d8cb8d`.

**The drift leg proved the batch on its first run.** `newest-tools` failed on `6d8cb8d` with
`release-guard: Cannot read properties of undefined (reading 'files')`: `scripts/release-guard.js:130` held
the third copy of the npm-11 shape assumption, after `pack-smoke` and `pack-guard`. Fixed in `ef21f69` by
reusing `packedEntry` and exporting a reader the test can reach; the leg went green on the next push.

**The native review found the defect inside the leg itself.** Lineage `review-6431aae4d1f00f9c`, target
14 files / 1,075 changed lines, tier `high`, four lenses and a refuter. The refuter returned
`correction_required` with three candidate-caused CRITICALs: **R3-001** — the leg installed `npm@latest` and
then invoked the guards with a bare `node`, leaving `npm_execpath` unset, so `pack-guard` and
`release-guard` resolved the npm bundled with the interpreter: the two-binaries-in-one-gate defect this
batch exists to catch, inside the leg that catches it; **R3-002** and **R4-001** — `review-stage`'s `main`
read `argv[0]` only, so a second stage id was discarded with exit 0. One bounded correction of **45 diff
lines** in `4adf1c9` (the `npm_execpath` export, the refusal, and one assertion each), validated, and the
authority burned with `acknowledge-approved`.

**Six advisory findings, non-blocking and not corrected here** — they are later work, never a reason to
re-run this candidate: `R2-001`/`R3-003` (`pack-guard` measures files and weights with two separate
`npm pack` invocations, so the two numbers can describe different reads, and the gate pays twice);
`R2-002` (`review` is exported and builds the `npm` command line without validating the id, so the
`STAGE_ID` guard lives only in `main`); `R2-003` (`review`'s JSDoc claims it returns `2`, which only
`main` produces); `R3-004` (the stage-id regex accepts uppercase, which the case-sensitive listing lookup
cannot match); `R4-002` (the leg installs `pnpm@latest` and never invokes it as a tool, so a pnpm break
reaches the leg only through the suite's own pnpm-gated cases).

**Merged** as PR #642 (merge `a93f9e8`), closing #641. Every check terminal and green, the new leg
included, after the correction moved it from a green that proved nothing to a green that proves the
installed npm ran.

### L8 — J3, the closing audit: three rows, all won, and one gap that cannot be closed

`J3`, `SINGLE`, over `873aa55:odd/tasks/toolchain-and-artifact-budgets.md` — blob
`359234c014aefa8f05682ac3b82742f6b80cf54d`, sha256
`345249ed1bbc26a6758eee61469b0f6de0e1bdbd41f923695c475a937a96409a`, 268 lines, one instrument
(`jd-judge-a`, `opencode-go/deepseek-v4.1-flash`). Nine questions, three rows, each re-measured here.

**Won — two cells named one commit for work that lives in two.** `J1`'s row names `L5` and `L6` while its
cell pointed at `9366418` alone, and `L6` arrives in `3e15e48`; `T5`'s "the Log here" spans that commit and
this one. Both cells now carry every commit that holds their work. The judge also re-ran what the record
quotes rather than trusting it: 19/19 on `tests/release-workflow.test.js`, 45 diff lines in `4adf1c9`
(43 additions, 2 deletions), 14 files and 1,075 changed lines against `main`, and `gh pr checks 642` with
nine checks, all terminal and passing.

**Won — J2's freeze was cited by a path, and the path has moved on.** `.judge/inputs/pr-body.md` is scratch
and gitignored, and it now holds the body that names `4adf1c9`: the bytes both rounds judged are gone. The
record cannot recover them, so it names them: round 1 was 30 lines, sha256
`ce6e1360d4bb339d873715c3aeff0fcb9db46de029dc462fd57428234be5c54a`; round 2 was 35 lines, sha256
`9760c005029ade114c86567cee07b754b793ab7107657280cbeeb39088e60906`. A hashed artifact that is later
overwritten leaves a citation of a hash, and this Log says exactly that instead of implying otherwise. J1's
rounds survive the same question because they froze *this* document, which is versioned.

**Won — six advisory findings and no destination.** They are #643 now, each with its location and what it
costs, so "later work" has an address instead of a wish.

`J3` is closed: every `S#` is answered by a row, every row that answers work no `S#` names is declared in
`L6`, and the tree that merged as `a93f9e8` was green on every gate this batch touched — suite, self-scan,
the drift leg, and the native review.
