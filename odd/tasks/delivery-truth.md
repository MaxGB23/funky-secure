# delivery-truth — the gate under the path that actually publishes

Executes `B2` and `B3` of `odd/tasks/open-backlog.md`. Every claim below was measured read-only at `6e05d1d`
on 2026-12-11, `npm 12.2.3` locally and `next 11.21.3` in the release run `47771025133`; each is stale when
either npm moves. Nothing here staged or published anything: the probes are reads of npm's own source and of
a completed CI log, plus one rehearsal that never reached the registry.

Both `J1` judges found this plan's first version wrong in ways recorded under `## Log`, and the tasks below are
what survived.

## Specs

**S1 — `prepublishOnly` runs under `npm stage publish`, and the proof is not greppable from a rehearsal.** The
installed npm states it structurally: `lib/commands/stage/publish.js` is
`class StagePublish extends Publish { static stage = true }`, and `lib/commands/publish.js` raises
`prepublishOnly` at `:103-111` — guarded only by `spec.type === 'directory' && !ignoreScripts` — before the
`if (!dryRun)` at `:205` that uploads. Measured on 12.2.3:
`npm stage publish --dry-run --force --ignore-scripts=false --access public` printed
`npm notice run funky-secure@0.16.0 prepublishOnly`, the chain, `ℹ tests 1087 / 1086 pass / 1 skipped`,
`release-guard: the tag and the packed files agree with the contract` and
`pack-guard: 83 packed files ... the packed set is the files contract`, then **exited 1** in `pack-smoke` for
the reason S3 names. Measured in the wild on 11.21.3: release run `47771025133`, step
`stage the version and report the stage id`, printed `> funky-secure@0.16.0 prepublishOnly`, the same chain,
`npm: 11.21.3` and `npm notice Staging to https://registry.npmjs.org/ with tag latest and public access`.

**S2 — the skip is silent, and nothing in the release job notices.** This machine answers
`npm config get ignore-scripts` with `true`, set in the user's npmrc; the repository has no `.npmrc`,
and the release runner points `NPM_CONFIG_USERCONFIG` at a runner temp file with no such key. Under it,
`npm stage publish --dry-run --force --access public` finished in **1 second**, **exit 0**, printed the tarball
contents and named `prepublishOnly` **zero** times. On the release path the same condition is worse, not
smaller: `scripts/stage-report.js` reads the report, finds the stage id and exits 0 for a report that carries
**no gate output at all**, so a runner with `ignore-scripts` on would ship a queued, ungated candidate and a
green job.

**S3 — a `--dry-run` stage cannot be rehearsed, and the failure disguises itself.** Under
`npm_config_dry_run=true`, `npm pack --json` exits 0, reports a `filename`, and writes no file;
`npm install <tgz>` exits **0** printing `added 1 package` and writes no `node_modules`; the installed binary
is then missing and `scripts/pack-smoke.js` throws a module error. Neutralising only the pack moves the failure
one step later. This is the second instance of the class `I-67` records for `npm_config_json`.

**S4 — a red gate and a bad publication are two different recoveries, and neither is written down.** Case A,
the gate fails before the candidate exists: nothing is staged, no approval can happen, the tag stays where it is
as the record of what was not released (`docs/delivery.md:110-113`), and the correction is a patch cut from
`main` after the tagged commit. Case B, a defect is found after approval: the version is burned because
`name@version` is immutable even after an unpublish and an unpublish locks the name for 24 hours
(`docs/delivery.md:74`, measured 2026-10-31); the cure is a patch `+1`, the failure becomes a test before the
next stage, the wrong published version is **deprecated, never unpublished**, and a leftover candidate is
rejected **only once a real version is published**, because rejecting a placeholder-only package unpublishes it
and destroys its trusted publisher (`docs/delivery.md:82-90`). No page states either case, and the tree names
neither `npm deprecate` nor `npm stage reject`.

**S5 — one published sentence is falsified by S2 and must be amended, not supplemented.**
`docs/delivery.md:146-147` reads *"A package that fails its own audit cannot be published, by construction
rather than by discipline."* That is true only where npm may run lifecycle scripts. A paragraph added below it
would leave the false sentence standing and repeat what `docs/delivery.md:156-157` and
`.agents/skills/release/SKILL.md:71` already say.

## Tasks

| ID | Spec | What | Route | Commit |
|---|---|---|---|---|
| T1 | S3 | `scripts/pack-smoke.js` refuses loudly when `npm_config_dry_run` is set, through `main`'s `run` seam (`pack-smoke.js:125`) so the test drives it without spawning; the docstring at `:10-13` says why. A rehearsal that cannot pass by construction must say so instead of failing later. | inline | 1 |
| T2 | S2 | `scripts/stage-report.js` reports a problem when the report carries none of the gate's own strings (`release-guard: the tag and the packed files agree with the contract`, `pack-guard: the packed set is the files contract`), with one fixture in `tests/release-workflow.test.js`; the existing exact-argv assertions stay untouched | inline | 2 |
| T3 | S5, S1 | Amend `docs/delivery.md:146-147` with its condition, and add one paragraph **after** `docs/delivery.md:160` ("The smoke test reads the tarball name…", outside the slice `tests/docs-contract.test.js:461-478` polices) stating the measured skip and the `--ignore-scripts=false` the local stage needs; §17.2 bootstrap step 1 and §17.6 name the flag; `.agents/skills/release/SKILL.md:71` carries the condition | inline | 3 |
| T4 | S4 | New `§17.8` with both recoveries, `npm stage reject` and `npm deprecate`; a pointer from `.agents/skills/release/SKILL.md`; `I-116` | inline | 4 |
| T5 | — | Strike `B2` and `B3` from the backlog Index and append the Log entry naming this batch, as that page's own rule requires | inline | 5 |
| T6 | — | Add the two **active** lineages (`review-4bde784c5bbb85fe`, `review-d7a91b78bd760d01`, both unowned) to the existing "waiting on the owner" bullet. **`B7` stays blocked**: its block is the release-window rule, its files are packed, and `L8` decided the wording moves after the tag. The question is recorded, not answered | inline | 5 |

## Why no test can catch the silent skip

`tests/pack-guard.test.js:182` asserts that `package.json` declares the `prepublishOnly` string; no suite test
can observe npm declining to run it, because the suite is already running under the npm that would decline.
The cure is therefore structural and twofold: T1 turns the rehearsal's built-in failure into a sentence, and T2
makes the release job refuse a report with no gate in it. `docs/testing.md`'s admission rule is answered by the
two new tests being able to fail for the reason they name.

## Checks

`node --test` after each commit, `node bin/funky-secure.js scan --scope repo --fail-on warn`,
`node scripts/pack-guard.js` (83 files, 410,480 B, no packed path in this batch), and
`node scripts/open-pr.js --base main --label type:docs --body-file <file>` with `Refs #659`, because the policy
refuses a body that links no issue, one `type:*` label and a `type/description` branch.

## Log

- L1 — the owner's words, 2026-12-11: "Revisa la ultima memoria que guardamos, y arranca con lo que quedó,
  siempre usando jueces para planes, afirmaciones, etc. Rdd siempre, nunca decidir apagarlo." This batch runs
  `B2` and `B3` of the backlog.
- L2 — `J1` (both judges) rejected the first version of this plan, and the record keeps what it said. It proposed
  a §17.4 paragraph that repeated `docs/delivery.md:156-157` and left `:146-147`'s false sentence standing (S5);
  it fixed the nested `pack` while the nested `install` was the one that broke (S3); it would have unblocked
  `B7`, an owner's row, inside a batch that has no authority over the release trigger; it never struck `B2` and
  `B3` from the Index; it cited `I-69` for a class `I-67` owns; and it ordered one commit around two unrelated
  facts. Both judges independently named the same two: the wrong document, and the wrong nested call. The
  surviving plan is smaller and puts the cure in the two places that can fail.
- L3 — `J1-B` measured what this plan now says: a report with no gate output parses, yields a stage id and exits
  0 (`scripts/stage-report.js:23-47`), and `npm_config_dry_run=true npm install <tgz>` exits 0 printing
  `added 1 package` while writing no `node_modules`.
- L4 — landed on `fix/gate-under-stage` as `fa9c3d7`, `1ae778b`, `a65aed6`, `955d8ec`. T2 took `I-115` and T4
  landed on `I-116`: the row number follows the order the decisions were written, not the order the plan listed
  them. T5 and T6 landed too — `B2` and `B3` left the Index under `L13`, the two active lineages joined the
  owner's bullet, and `B7` was left blocked, because both judges were right that unblocking it is the owner's
  answer rather than a batch's.
- L5 — a second native review approved the corrections and named four advisories, all non-blocking. Two are acted on
  here: it caught that this batch's own `B21` row published the account name it exists to remove, and `S2` carried it
  too, so both now speak generically and `B21` lists the files it touches. Three are recorded and **not** done: the
  guard's case-insensitive name match, its whitespace-trimmed `false`, and `carriesGate` accepting one gate line have
  no test of their own. They are test coverage for behaviour that is already right, they belong with `B21`'s guard
  work, and adding them now would spend a third review of this candidate to prove what the code already does.
- L6 — `J3` audited the merged batch and found three things this Log had wrong or silent, and the record keeps them
  rather than tidying them. **The batch is eight commits, not four**: `fa9c3d7`, `1ae778b`, `a65aed6`, `955d8ec`,
  `1a23622`, `c4076af`, `286014c`, `cda8b95`. `L4` was written before `c4076af` existed, so it credits `fa9c3d7`
  with the dry-run guard when the nine-spelling measurement, the wider predicate, the gate-sentence drift test and
  the `§17.2` flag are all `c4076af`'s work. **S4 overclaims**: `npm stage reject` was already named twice before
  this batch, at `.agents/skills/release/SKILL.md:95` and `docs/delivery.md:91`; only `npm deprecate` was absent,
  and what the batch added is the ordered recoveries rather than the verb. `I-117` records that. **The first
  review's applied advisories had no Log entry**: the narrow guard, the bootstrap command that did not carry its
  flag, the refusal that read as advice to reject early and the absolute path in a decision row were applied at
  `c4076af` and existed only in its commit message. `L5` said two advisories were acted on where it meant one
  advisory in two files.
