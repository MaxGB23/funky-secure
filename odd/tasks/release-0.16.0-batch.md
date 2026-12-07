<!-- mirror: funky-secure/release-0160-batch/tasks -->

# The 0.16.0 release batch

Four units, chosen so one release ritual carries more than three patches: the lockfile reader stops refusing a
shape it does not need to refuse, `pin` reaches every importer, the documentation catches up with what the
product now prints, and a verification round re-measures the flows on the versions the owner runs today.
The first unit is a hypothesis until T1 measures it; if it fails, the batch is three units and the reason is
written here.

## Specs

**S1 — The batch.** Owner: "lote de 4".

**S2 — Why a batch.** Owner: "no quiero lanzar tal cual 0.15.2, quiero que traiga mas cambios, ya que el proceso de release es tiempo".

**S3 — Evidence.** Owner: "no me gusta dejar pendientes ni nada abierto, siempre quiero tener todo con evidencia y justificado".

**S4 — Version consequence.** A release that makes an existing repository report findings it did not have is a
minor, not a patch: 0.16.0, and the notes say which repositories gain findings and why.

## Premises measured before this plan

**These premises were read at `bb870dd`, before T2 landed.** T2 moved the very lines they cite — the reader's
lists, the spec's paragraph and the two tests — so they are kept as the plan's own snapshot instead of being
rewritten; the T2 row names the commits that moved them, and RFC 0044 carries the current text.

- **The refusal.** `src/lib/lockfile.js:38-42` carries two lists, and `patchedDependencies` is the only entry in
  `REFUSED_SECTIONS`, with this reason in the file: "Top-level sections that would change what a specifier
  resolves to, so the comparison is unsound". The refused branch is `:612-613`; the ignored branch it would join
  is `:614-618`, which accepts a map and reads nothing inside it.
- **What the spec says today.** `docs/spec/rules.md:201-203` names `patchedDependencies` as part of the shape
  that returns `skip: unsupported-lockfile-shape`, and `:215-219` defines the ignored sections and why they are
  safe: "A list as the value of a key inside one of them is legal and cannot affect a specifier".
- **The suffix already handled.** `docs/spec/rules.md:198-200`: a recorded version drops everything from the
  first `(`, because pnpm appends a peer suffix that names the snapshot. A patch hash is the same shape.
- **The tests that pin the refusal, cited by name.** `still refuses a patchedDependencies section` in
  `tests/lockfile.test.js` and `a floating range whose version could not be read names the reason and the manifest
  edit (#601)` in `tests/rules/exact-versions.test.js` — line ranges move under a change like T2's, a test name
  does not.
- **The declared limit this batch also closes.** `docs/spec/rules.md` R5's Remediation and `pin`'s own output say
  `pin` writes the root importer only, and the round of `bb870dd` measured the consequence once:
  `2 lockfile importers not pinned (packages/a, packages/b)`
  (`M:/pruebas/funky-secure-report/ronda-0.15.1.md` §4.1, the only place that number is recorded; the two-name
  string in `docs/spec/commands.md:290` is the spec's illustrative message, not a reading).
- **The hypothesis, measured on 2026-12-04 — and corrected by the measurement.** A patch does **not** leave the
  importer block identical: the recorded version gains a suffix, `version: 3.0.1(patch_hash=37944a5d…)`. What
  makes the change sound is the rule the reader already carries — everything from the first `(` is dropped
  (`docs/spec/rules.md:198-200`), the same rule that handles pnpm's peer suffix. Measured with the section
  ignored: the finding's remediation prints `pnpm -C packages/a pkg set dependencies.is-odd=3.0.1 && pnpm -C
  packages/a install`, both commands exit `0`, the lockfile keeps its `patch_hash`, and the rescan is
  `{"error":0,"warn":0,"info":0,"pass":1,"skip":0}` — five keys, the width RFC 0044 quotes. The code's stated reason for refusing — "would change what a
  specifier resolves to" — is refuted: the specifier is untouched and the version denotes the same release.

## Tasks

| ID | S# | Route | Work | Acceptance | Commit |
|---|---|---|---|---|---|
| T1 | S3 | inline | **Done.** Measure whether a patch changes resolution: one monorepo installed twice, with and without `patchedDependencies`, comparing the recorded version per importer | Written in L5: the blocks differ by the patch suffix and not by the resolution, the reader strips it, and the printed route closes the finding. U1 holds on the corrected premise; the first three measurements were empty patches and are recorded as mine | `3258fc4` |
| T2 | S1 S3 | worker | **Done.** U1: the reader accepts a lockfile carrying `patchedDependencies` | RFC 0044 `accepted`, `I-104`, the spec sentence and the amendment row, the key moved with its map check, the two tests flipped to the acceptance plus the case that pins the refusal that remains, and four pages corrected. `node --test` 1038/1037/0/1; PR #610, issue #609 | `ecf912c` · `2746b96` · `309e244` |
| T3 | S1 S3 | worker | **Done.** U4: `pin` reaches every importer, not only the root | A design decision written before code (a flag, or the default, and why); R5 and §11.9 sentences; RED first in `tests/rules/*` and `tests/pin.test.js`; the root-only case keeps its current bytes | `c0e292a` (RFC 0045 + code), `a0c21ac` (the route stages what it writes), `29b9e8a` (the write set, 186 diff lines), `08e049b` (the three non-blocking findings), `1b4e9eb` (`I-105`), merged `3343fc5` · PR #612 · issue #611 |
| T4 | S1 S3 | inline | **Done.** U2: every page that quotes a message this batch or 0.15.1 changed says the new one, and R12 gains the sentence that the **workflow-level** `workflow-permissions-missing` anchors at the file's first line — a job-level finding stays at its declaration's line | `docs/rules/workflow-permissions.md`, `docs/learn/commands/{scan,start,pin}.md`, `docs/cli.md` checked one by one against the printed output; suite green | no code: `docs/rules/workflow-permissions.md:36` and `:78-79` already carried the R12 sentence, and the pages the batch moved landed with `c0e292a` and `08e049b` |
| T5 | S3 | owner's agent | **Done.** U3: the verification round before the release — the three flows (npm's 11 steps, pnpm's 7, yarn's 10) on the versions the owner runs today, the `patchedDependencies` fixture executed, and the new reader on a real patched repository | One evidence file per round, `cwd` + command + literal output + `exit` per claim; the run states the three tool versions it measured on, because no record in this repository carries them yet; the numbers land in `docs/validation.md` only where a measured number moved | the round of `dc546fc`, `M:/pruebas/funky-secure-report/ronda-dc546fc.md`: the yarn flow printed 10 steps and 13 invocations, every one exit 0, tree clean, `yarn.lock` removed, `scan --preset starter` PASS 6/6; the `patchedDependencies` fixture end to end with a real patch (`patch_hash=4853fcdd…`), the route executed literally (`pkg_set_exit=0`, `install_exit=0`), the floating-range finding closed 2→1 and the hash unchanged; and the reader on `47ng/nuqs`, a real patched repository, with zero `could not be read because pnpm-lock.yaml was not compared` |
| T6 | S2 S4 | owner | **Done.** The ritual ran with the owner's approval in the conversation (`iniciemos con la release`, 2026-12-07), in the order the skill fixes: gate green on the commit, tag, staged candidate, review, owner's 2FA approval, then the Release. **A row is not authorization** — the rule this row was written for still holds: publishing, tagging and the ritual need the owner's explicit approval every time, and a green gate or a finished batch authorizes nothing. | `v0.16.0` → `902fdec`; run `47771025133` staged `ee6ca53f-6586-4213-8e10-5aff8b09d133`; artifact reviewed (sha1 `ecf53461f02008238abeecd0841b36aa5428d8d5` == the registry `shasum`, 83 files set-identical to `npm pack` at the tag); approved under 2FA; `dist.integrity` `sha512-0pvIbAj1orfkVgoNB27fMTu59v0Fr8PLYHRrbimsIP2uA7scoQbRjIfi0XMiBEKuHOKgB29SBSPUheovlSjwnA==`; https://github.com/MaxGB23/funky-secure/releases/tag/v0.16.0 | `v0.16.0` (no commit: the row's product is the tag and the release) |
| J1 | S1 | funky-judge `PAIR` | **Done** by `fc1c578` — Blind round over this plan, **run after the first source write**: T2 was merged at `309e244` before this checkpoint, and this row says so rather than pretending the order held | Two verdicts; adjudication below | `fc1c578`, adjudication in L6 |
| J2 | S1 | funky-judge `PAIR` | **Done after the merge, which is the defect this row exists to prevent.** Blind round over each unit's claims | Two verdicts per round; adjudication beside the claim | `993b4e3` (L10), merged `dc546fc` · sixteen rows from two blind instruments (nine and seven), three defects fixed in #616 |
| J3 | S1 | funky-judge `SINGLE` | **Done — CLOSED.** `jd-judge-b` audited the frozen record (`.judge/j3-0160/batch.md`, sha256 `ddcd2c37…`): every commit cell resolves, the T6 figures are coherent, `scripts/` is absent from `files` as L12 says, J2's sixteen rows agree with L10, and S1–S4 are each answered by a row. Nothing false and no follow-up demanded. | One verdict; every S# accounted for | — (judged off-record: the frozen copy is the evidence) |

## Log

**L1.** Owner: "qué recomiendas, no me gusta dejar pendientes ni nada abierto, siempre quiero tener todo con evidencia y justificado"

**L2.** Owner: "no quiero lanzar tal cual 0.15.2, quiero que traiga mas cambios, ya que el proceso de release es tiempo. Recomiendas algo para cerrar los pendientes e incluirlos?"

**L3.** Owner: "lote de 4"

**L4.** Premises above, read in `src/lib/lockfile.js`, `docs/spec/rules.md`, `tests/lockfile.test.js` and
`tests/rules/exact-versions.test.js` at `bb870dd`. The hypothesis in the last bullet is the one T1 can kill.

**L5 — T1, four runs, and the first three were mine to blame.** Runs 1–3 produced a lockfile whose
`patchedDependencies` value was `e3b0c442…`, the SHA-256 of the empty string: the patch file was empty, because I
captured the package path relative to `mono/` and used it after changing directory. The shape was real in all
there; the content was not. Run 4, with an absolute path, a real patch over `package.json`, and the exits
captured instead of masked by a pipe:

- patch: non-empty, `sha256 37944a5d6b415e2873b3369551cb34f7a7065c6914d72c8dd7dda8aa0ddff27f`;
- lockfile: `patchedDependencies: is-odd@3.0.1: patches/is-odd@3.0.1.patch` and
  `version: 3.0.1(patch_hash=37944a5d…)` in the `packages/a` importer;
- reader with the section ignored: `fail | is-odd@^3.0.0 is a floating range` →
  `pnpm -C packages/a pkg set dependencies.is-odd=3.0.1 && pnpm -C packages/a install`;
- that route executed: `pkg_set_exit=0`, `install_after_exit=0`, lockfile `specifier: 3.0.1` with the patch
  hash intact, rescan `{"error":0,"warn":0,"pass":1,"skip":0}`.

**T1 verdict: the unit holds, on a corrected premise.** What is identical is not the block but the version the
block denotes; the suffix is data about the patched content, not about the resolution. U1 stays, and its spec
sentence says that, not "the blocks are identical".

**L6 — J1 adjudication (15 rows: 7 and 8, two instruments), run after T2 had already landed.** Every row won, and
none of them was a matter of taste:

- **The premises were written in the present tense and T2 moved the lines they cite** (A-001, B-001, B-002, B-003).
  The premise block now says it was read at `bb870dd` before T2, and points at the T2 row and RFC 0044 for the
  current text.
- **The importer count had no record in this repository** (A-002). It is cited to the round of `bb870dd`,
  `ronda-0.15.1.md` §4.1, and the plan says the two-name string in the spec is illustrative.
- **Two quotations of one measurement disagreed on a key** (A-004, B-004). The rescan is five keys wide, as RFC
  0044 has it.
- **The test citations were fragments of the tests they named** (A-005). Both are cited by name now, because a
  line range moves and a test name does not.
- **T2's commit cell omitted the commit that moved the key** (A-006). `2746b96` is the code commit; the cell now
  carries the record, the code and the merge.
- **T5 pinned an npm version no record in this repository carries** (A-007, B-006) and never enumerated the flows
  (B-005). It now names the three flows by their step counts and asks the run to state the versions it measured on.
- **T6 left the label `docs/delivery.md:158-159` requires undecided** (A-003). A `skip` that becomes a `fail` can
  break someone's gate, so the row now says T6 takes that decision instead of leaving it to the executor.
- **The R12 sentence did not scope itself** (B-007): only the workflow-level finding anchors at line 1.
- **T6's notes said "the three fixes" while the batch holds four units** (B-008). The row says four.

### L7 — the native review of T3 escalated, and the fix is `a0c21ac`

The first source commit (`c0e292a`) went to a native review (tier medium, lenses resilience, readability and
reliability: 13 paths, 901 changed lines, lineage `review-106c77551b04a4ad`, 3 lens runs + 1 refuter). It did not
close approved: it stopped at `escalated`, `cause: unknown_causality`, `finding_ids: ["R2-002"]`, with
`provider_refuter` reporting R4-001 and R4-002 `corroborated` and its proof as `probe unavailable on pi`.

Six findings, and the two critical ones are the gap `c0e292a` named in its own message and left open:

- **R4-001** (critical, deterministic, introduced): the pin step writes every importer, and step 10 staged the root
  manifest and the lockfile alone, so a workspace with a floating member ended with ` M packages/a/package.json`
  in the tree the path calls closed.
- **R4-002 = R2-002 = R3-003** (critical, seen by two lenses): the note said `pin writes` every importer beyond the
  root while `planPins` skips one whose manifest is absent.
- **R2-001 = R3-002** (warning): the loop turned an unreadable root manifest into a note and kept writing members.
- **R2-003** (warning, readability): `collector: probes` was an unexplained binding.
- **R2-004**, **R2-005** (suggestions): a contradiction at `docs/learn/commands/pin.md:75` and an absolute Windows
  temp path in the workspace examples.

**R3-001 is refuted, and this is the row that matters.** It read the gated derivation of the scope as dropping
importers an unsupported lockfile still carries. Measured: `parseLockfile` on `lockfileVersion: '99.0'` returns
`supported: false`, `importers: undefined`, reason `unsupported-lockfile-shape` — the keys are not there to drop, so
baseline and candidate derived the same empty list. No code was restored; the comment says what the measurement
says, and the test pins the parser's contract.

The fix (`a0c21ac`) makes one fact feed the note and the commit: `pinManifestPaths` reads the lockfile's importer
keys and the manifests it can open, `start` takes `importers` for the note and `manifests` for `git add`, and `pin`
fails fast when the root manifest cannot be read. Found while landing it, and caught by the existing issue-603
fixture: `PACKAGE_JSON` was referenced in `start.js` without a binding, so every pin step with an empty manifest set
threw and exited `2`.

Two assertions in the new tests were unobservable as written — `stepLines` filters numbered steps, and a note is an
unnumbered line — so they now read the rendering through the file's own `stepAndNote` helper. The lockfile moved
last in `pinStep`'s list, which leaves the single-manifest bytes unchanged (`tests/start.test.js:1019`).
Suite after the fix: **1049 tests / 1048 pass / 0 fail / 1 skip**; self-scan `PASS`.

### L8 — second review round: one bounded correction, then approved

The corrected candidate (`a0c21ac`) went to its own transaction (`review-d1cb85a09e782fd4`, 13 paths, 1218 lines,
tier medium). Three lens runs, then a refuter that corroborated two findings, then `correction_required`.

Four findings, one root: `pinManifestPaths` returned every *readable* manifest where `planPins` writes only a
manifest that carries a pin. An exact-only, catalogue-only or unparseable member was named by the note and staged
by the commit, so an unrelated edit in it would have ridden `chore: pin the ranges` (R2-001, R3-001, R4-002). And
the set was read from the pre-resolve lockfile, while the `pnpm install --lockfile-only` printed before the pin can
add importer keys (R4-001).

The correction is one predicate: planned = root, then the lockfile's recorded keys, then the workspace-declared
dirs; included when the manifest has a pin to write, or when it is declared-but-unrecorded and carries a floating
specifier. Submitted as 186 diff lines under the 200-line slot — the first draft measured 261 and had to be
compressed without dropping a finding's assertion. The targeted validator approved, the acknowledgement burned the
authority (`sha256:2243da3b…`), and the approved tree is `sha256:1a82ce26…` at `29b9e8a`.

Three non-blocking findings came back with the approval and are closed in `08e049b`: `pendingSteps` still declared
a synchronous `PlanStep[]` with the old inputs (R2-002), row 8 attributed `--root-only` to a `start` that has no
such flag (R2-003), and RFC 0045's importer-count evidence cited a path outside the repository (R2-004, closed by
an `## Errata` that cites the record inside it). `assess` on that commit: `reviewDue: false`, `under_budget`.


### L9 — T3 merged as #612, and the batch has four units closed

`feat/pin-reaches-every-importer` → PR **#612** (issue **#611**), eight checks `SUCCESS` across two runs,
`mergeStateStatus: CLEAN`, merged with a merge commit at **`3343fc5`**. `node --test` on `main` after the
merge: **1054 tests / 1053 pass / 0 fail / 1 skip**. T4 and T5 are closed by verification rather than by code,
and the rows now say which evidence closed each one. T6 stays with the owner: the label decision and the
second factor of the approval.

### L10 — J2 adjudication: two blind instruments, sixteen rows, three real defects

J2 was **not** launched before the batch merged; it ran after, over the two merged pull-request bodies frozen as
`.judge/inputs/j2-0160/pr-612.md` (`sha256 112cd927…`) and `pr-613.md` (`sha256 4bd9b8b5…`), against
`649c1ca`. `jd-judge-a` returned nine rows, `jd-judge-b` seven, and the parent verified each one against the tree.

**Won — three, and each becomes work rather than a note.**

- **The spec quoted a line the command never prints** (`JD-B-003`). Row 8 had
  `pin writes the root importer only: the lockfile importers … are not written by it`; `src/lib/pins.js:371`
  builds `2 lockfile importers not pinned (…): pin writes the root importer only`. Issue #614, fixed here.
- **The learn page still carried five absolute Windows temp paths** (`JD-B-006`). The `R2-005` finding named
  the workspace examples, the fix replaced those two blocks, and the `pin-a`/`pin-c` blocks kept the capture
  directory — a page that defines `<scratch>` and contradicts it nine lines earlier. Issue #615, fixed here.
- **T5 was marked done on evidence weaker than its own row** (`JD-A-005`, `JD-B-007`). The row asks for npm's
  eleven steps, pnpm's seven and yarn's ten, the `patchedDependencies` fixture executed and the new reader on a
  real patched repository; what was measured is npm's eleven and pnpm's nine, with no yarn and no patch fixture.
  The row is reopened and names what is owed.

**Won as claims about the record, corrected in the bodies rather than in code.** `JD-A-003`/`JD-B-002`: "eight
checks across two runs" mixes a count with its unit — eight distinct checks per run, sixteen check runs across
two runs. `JD-A-004`: `mergeStateStatus: CLEAN` was read before the merge and the API answers `UNKNOWN` after
it, so it is a fact about a moment and not a reproducible record. `JD-B-001`: `186` is
`git show --numstat 29b9e8a`, while the range `a0c21ac..29b9e8a` measures 222 — the body now names the recipe.
`JD-A-001`/`JD-B-005`: the bodies' "what moves" omitted `docs/validation.md`, `docs/spec/README.md`,
`rfcs/README.md`, `tests/pin.test.js` and `tests/start.test.js` of the fifteen files the range moves.
`JD-A-006`: "the notes say which repositories those are" was present tense about release notes that do not
exist, with T6 open.

**Lost — three, with the fact that decided each.** `JD-A-002`/`JD-B-004` said the "9 failures at the first
draft" is unverifiable, and that is true of the tree; it was a real observation of an uncommitted draft, so it
leaves the record instead of becoming a claim. `JD-A-007`: the `PACKAGE_JSON` story is the same shape and stays
as narrative, not evidence. `JD-A-008`: the review lineages live in `.git/gentle-ai`, which no clone carries;
the durable record is this Log and the decisions page, not the store.

**Kept as a nuance, not a defect.** `JD-A-009`: the one skip is `tests/skill.test.js` skipping on a host that
cannot create a symbolic link, so "1 pre-existing skip" is this host's reading and a host that can symlink reads
1054 pass. The bodies name the count, and the count is host-conditional.

### L11 — T5 closed on its own row, with the field round of `dc546fc`

J2 reopened T5 because it had been closed on npm's eleven steps and pnpm's nine where the row asks for three
flows, the `patchedDependencies` fixture and the reader on a real patched repository. The round ran and the
evidence lives in `M:/pruebas/funky-secure-report/ronda-dc546fc.md`, one block per claim with `cwd`, the literal
command, the literal output and the exit.

- **yarn**: `corepack yarn` resolves 1.22.22 on a host whose PATH has no `yarn`; the fixture with a real
  `yarn.lock` printed **ten steps**, every invocation exited `0` (thirteen, because three steps are
  `git add && commit`), the tree ended clean, `yarn.lock` was removed by the step that owns it, and
  `scan --preset starter` read `0 errors · 0 warnings · 0 info · 6 passing`.
- **the patch fixture**: a real patch over `is-odd@3.0.1` produced `version: 3.0.1(patch_hash=4853fcdd…)`, the
  reader read it instead of the old `could not be read` refusal, the printed route ran literally with both exits
  `0`, the finding closed and the hash did not move, and the patch is still applied in the store.
- **a real patched repository**: `47ng/nuqs` declares `@vitest/browser-playwright` under `patchedDependencies`
  and the scan emits **zero** occurrences of the refusal sentence. Read-only: nothing was installed.

Two pieces of drift are recorded and not fixed, because the row does not own them: `yarn` is absent from the PATH
(the flow went through corepack), and inside the fixture `pnpm patch-commit` reports `v12.23.0` while
`pnpm --version` on the PATH says `12.3.4` — two binaries answer to one name depending on where it is invoked.

With T5 closed, the only open row is **T6**, which is the owner's and deferred by their decision. **J3 fires when
T6 closes, not before**: its trigger is every `T*` row done.

### L12 — T6: 0.16.0 published, and the gate that had to go green before it

The owner said `iniciemos con la release`, and the ritual began at step 1 rather than at the tag. Step 1 found
**`pack-smoke.js` red on the machine running the release**: `npm 12.2.3` answers `npm pack --json` with a map
keyed by package name where npm 11 answers with an array, and the parser accepted only the array — the failure
I-67 was written about, one output over. It shipped as #635 → #636 (merge `902fdec`, I-106), with the RED
observed first. `scripts/` is not in `files`, so the packed bytes did not move: the same `shasum`
`ecf53461f02008238abeecd0841b36aa5428d8d5` before and after.

The tag names `902fdec`, not `95cbdad`, and that is the correction the gate forced: a tag over a red step would
have been the record of a release nobody could verify. Notes were judged at `462870e8…` (J4, two rounds, no
third); at creation time `docs/delivery.md` §17.3 required three facts the judged text could not carry — the
commit the tag points at, `dist.integrity` and the provenance URL, all three of which exist only after the
approval — and the append produced `e4122a8…`. Each of the three was measured, not assumed, and the judged
body above them is unchanged.

The candidate was read as the artifact it is: `npm stage download` into a scratch directory outside the repo,
sha1 against the registry's `shasum` (equal), 83 entries against `npm pack` at the tag (set-identical), the
internal `package.json` read for version, `bin`, `engines` and `files`, and the tarball deleted afterwards.
The owner approved under 2FA. The registry returns `dist.integrity` as above and 83 files.

Found while reading the notes against the tree, not caused by 0.16.0 and not carried here: `docs/delivery.md`
§17.4 enumerates the packed set without `docs/learn/`, which entered `files` in `653931f` and which 0.15.1
already shipped. It is a stale restatement of a source that is correct (`files`, and `pack-guard` reads it).
