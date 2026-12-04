# 0044 — The lockfile that carries patches is read

| **Status** | `accepted` |
|---|---|
| **Date** | 2026-12-04 |
| **Amends** | `docs/spec/rules.md` §8.2 R5 |
| **Raised by** | The 0.16.0 batch (owner: "lote de 4"), whose first unit was a hypothesis until it was measured |

## Context

`src/lib/lockfile.js` refuses a lockfile whose top level carries `patchedDependencies`, and it is the only
section it refuses: `REFUSED_SECTIONS = ['patchedDependencies']`, with this reason in the file — "Top-level
sections that would change what a specifier resolves to, so the comparison is unsound."

The refusal is a `skip: unsupported-lockfile-shape` for the whole document, so every importer of a pnpm
repository that patches a dependency answers "not verified" instead of its ranges. It is also the shape that
produced finding A of the 0.15.1 round: a `skip` that removed the recorded version, and a remediation printed
for a version nobody could read.

The premise behind the refusal does not survive measurement. A patch changes a package's bytes after it is
resolved; it does not change the version an importer declares or the version the lockfile records. What the
lockfile gains is a suffix — `version: 3.0.1(patch_hash=…)` — and the reader already drops everything from the
first `(` for the same class of reason: pnpm appends a peer suffix there that names the snapshot, not the
version (`docs/spec/rules.md:198-200`).

The maintainer authorized the batch this record belongs to in words on 2026-12-04 ("lote de 4"). This body is
the wording of that decision; a sentence the maintainer rejects is corrected by a dated errata, never by editing
a settled body.

## Decision

**`patchedDependencies` joins the ignored top-level sections.** It is validated like the four already there —
the section must be a map, its first level is checked, nothing inside it is read — and the comparison runs on
every importer as it does for a lockfile without patches.

The recorded version keeps the rule it already has: everything from the first `(` is dropped, so the patch hash
never reaches a remediation, a comparison or the JSON document. The suffix stays in the lockfile, untouched.

A repository that patches a dependency therefore **gains findings it did not have**: its floating ranges stop
being a `skip` and become the ranges they are. The release notes say so, and say which repositories those are.

## Evidence

Measured on 2026-12-04, `bb870dd`, pnpm 12.23.0, in `%TEMP%` fixtures removed after the run. The first three
runs produced a lockfile whose `patchedDependencies` value was `e3b0c442…` — the SHA-256 of the empty string —
because the patch file was empty: the package path was captured relative to the fixture and used after changing
directory. The fourth run is the one this record rests on.

- Fixture: a workspace root, `packages/a` declaring `is-odd: ^3.0.0`, and a real patch over the installed
  package's `package.json`.
- Patch: non-empty, `sha256 37944a5d6b415e2873b3369551cb34f7a7065c6914d72c8dd7dda8aa0ddff27f`.
- Lockfile: `patchedDependencies: is-odd@3.0.1: patches/is-odd@3.0.1.patch`, and the `packages/a` importer
  records `version: 3.0.1(patch_hash=37944a5d…)`.
- The shipped reader on that lockfile: `fail | is-odd@^3.0.0 is a floating range, and the version to pin it to
  could not be read because pnpm-lock.yaml was not compared`, plus
  `skip | top-level "patchedDependencies" section is outside the supported importer subset (line 7)`.
- The reader with the section ignored, everything else at `bb870dd`:
  `fail | is-odd@^3.0.0 is a floating range` →
  `pnpm -C packages/a pkg set dependencies.is-odd=3.0.1 && pnpm -C packages/a install`.
- That route executed: `pkg_set_exit=0`, `install_after_exit=0`; the importer then records
  `specifier: 3.0.1` with the `patch_hash` intact; the rescan is
  `{"error":0,"warn":0,"info":0,"pass":1,"skip":0}`.

What this refutes, and what it does not: it refutes "would change what a specifier resolves to" for this shape.
It does not claim that a patch cannot change behaviour — it claims the resolver's answer is the same, and the
version the reader uses is the same one it uses without patches.

## Consequences

- One sentence in §8.2 R5 and one row in the amendments table; the code moves one key between two lists and
  gains the map validation the ignored sections already have.
- The two tests that pin the refusal (`tests/lockfile.test.js:325-342`,
  `tests/rules/exact-versions.test.js:811-823`) become the tests that pin the acceptance, and a third asserts
  that a `(patch_hash=…)` recorded version produces the clean remediation.
- `docs/spec/rules.md` R5's limits sentence drops `patchedDependencies` from the unsupported shapes.
- **Version:** this is a minor, not a patch. 0.16.0.

## Not decided here

- Whether any other top-level section joins the ignored list. Only the one with a measurement behind it moves.
- Whether the patch's **content** is ever read. It is not: the section is validated and ignored, exactly as
  `settings` and `snapshots` are.
- Whether a resolved version that carries a suffix this reader does not recognize should be reported. The
  existing rule — drop from the first `(` — covers both suffixes the record knows.
