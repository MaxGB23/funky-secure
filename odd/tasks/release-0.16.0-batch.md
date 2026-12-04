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

- **The refusal.** `src/lib/lockfile.js:38-42` carries two lists, and `patchedDependencies` is the only entry in
  `REFUSED_SECTIONS`, with this reason in the file: "Top-level sections that would change what a specifier
  resolves to, so the comparison is unsound". The refused branch is `:612-613`; the ignored branch it would join
  is `:614-618`, which accepts a map and reads nothing inside it.
- **What the spec says today.** `docs/spec/rules.md:201-203` names `patchedDependencies` as part of the shape
  that returns `skip: unsupported-lockfile-shape`, and `:215-219` defines the ignored sections and why they are
  safe: "A list as the value of a key inside one of them is legal and cannot affect a specifier".
- **The suffix already handled.** `docs/spec/rules.md:198-200`: a recorded version drops everything from the
  first `(`, because pnpm appends a peer suffix that names the snapshot. A patch hash is the same shape.
- **The tests that pin the refusal.** `tests/lockfile.test.js:325-342` and `tests/rules/exact-versions.test.js:811-823`.
- **The declared limit this batch also closes.** `docs/spec/rules.md` R5's Remediation and `pin`'s own output say
  `pin` writes the root importer only; the 0.15.1 round measured `2 lockfile importers not pinned (packages/a, packages/b)`.
- **The hypothesis, measured on 2026-12-04 — and corrected by the measurement.** A patch does **not** leave the
  importer block identical: the recorded version gains a suffix, `version: 3.0.1(patch_hash=37944a5d…)`. What
  makes the change sound is the rule the reader already carries — everything from the first `(` is dropped
  (`docs/spec/rules.md:198-200`), the same rule that handles pnpm's peer suffix. Measured with the section
  ignored: the finding's remediation prints `pnpm -C packages/a pkg set dependencies.is-odd=3.0.1 && pnpm -C
  packages/a install`, both commands exit `0`, the lockfile keeps its `patch_hash`, and the rescan is
  `{"error":0,"warn":0,"pass":1,"skip":0}`. The code's stated reason for refusing — "would change what a
  specifier resolves to" — is refuted: the specifier is untouched and the version denotes the same release.

## Tasks

| ID | S# | Route | Work | Acceptance | Commit |
|---|---|---|---|---|---|
| T1 | S3 | inline | **Done.** Measure whether a patch changes resolution: one monorepo installed twice, with and without `patchedDependencies`, comparing the recorded version per importer | Written in L5: the blocks differ by the patch suffix and not by the resolution, the reader strips it, and the printed route closes the finding. U1 holds on the corrected premise; the first three measurements were empty patches and are recorded as mine | `3258fc4` |
| T2 | S1 S3 | worker | **Done.** U1: the reader accepts a lockfile carrying `patchedDependencies` | RFC 0044 `accepted`, `I-104`, the spec sentence and the amendment row, the key moved with its map check, the two tests flipped to the acceptance plus the case that pins the refusal that remains, and four pages corrected. `node --test` 1038/1037/0/1; PR #610, issue #609 | `ecf912c` · `309e244` |
| T3 | S1 S3 | worker | U4: `pin` reaches every importer, not only the root | A design decision written before code (a flag, or the default, and why); R5 and §11.9 sentences; RED first in `tests/rules/*` and `tests/pin.test.js`; the root-only case keeps its current bytes | — |
| T4 | S1 S3 | inline | U2: every page that quotes a message this batch or 0.15.1 changed says the new one, and R12 gains the sentence that `workflow-permissions-missing` anchors at the file's first line | `docs/rules/workflow-permissions.md`, `docs/learn/commands/{scan,start,pin}.md`, `docs/cli.md` checked one by one against the printed output; suite green | — |
| T5 | S3 | owner's agent | U3: the verification round before the release — the three flows on pnpm 12.3.4 / npm 12.2.3, the `patchedDependencies` fixture executed, and the new reader on a real patched repository | One evidence file per round, `cwd` + command + literal output + `exit` per claim; the numbers land in `docs/validation.md` only where a measured number moved | — |
| T6 | S2 S4 | owner | The release itself | `.agents/skills/release/SKILL.md`, staged candidate, maintainer 2FA; notes name 0.16.0, the three fixes, and the repositories that gain findings | — |
| J1 | S1 | funky-judge `PAIR` | Blind round over this plan, **run after the first source write**: T2 was merged at `309e244` before this checkpoint, and this row says so rather than pretending the order held | Two verdicts; adjudication below | — |
| J2 | S1 | funky-judge `PAIR` | Blind round over each unit's claims | Two verdicts per round; adjudication beside the claim | — |
| J3 | S1 | funky-judge `SINGLE` | Closing audit before the release | One verdict; every S# accounted for | — |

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
