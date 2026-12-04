# 0045 — `pin` reaches every importer

| **Status** | `accepted` |
|---|---|
| **Date** | 2026-12-04 |
| **Amends** | `docs/spec/commands.md` §11.9 and §11.7 |
| **Raised by** | The 0.16.0 batch (owner: "lote de 4"), unit U4 |

## Context

`pin` writes the **root importer only**, and the product says so in three places rather than hiding it: `start`'s
step carries the note `pin writes the root importer only: the lockfile importers packages/a and packages/b are
not written`, `pin`'s own `not pinned` block repeats it, and R5's Remediation states it. The round of `bb870dd`
measured the consequence on a two-member workspace: `2 lockfile importers not pinned (packages/a, packages/b)`
(`M:/pruebas/funky-secure-report/ronda-0.15.1.md` §4.1).

The limit is a property of the code, not of the product's intent. A monorepo's ranges live in its members, and a
command whose whole purpose is to make ranges exact that leaves every member floating has done a third of its job
and said so in a footnote. The fact the limit rests on — which importers the lockfile has — is already read:
`start`'s pin step names them from `Object.keys(parsed.importers)` (`I-92`), and R5's Remediation already prints
per-importer commands (`pnpm -C packages/b pkg set …`). Nothing is missing but the loop.

The maintainer authorized the batch this record belongs to in words on 2026-12-04 ("lote de 4"). This body is the
wording of that decision; a sentence the maintainer rejects is corrected by a dated errata.

## Decision

**`pin` writes every importer by default, and `--root-only` restores the old behaviour.**

- A member whose manifest declares a floating range is pinned in that manifest, with the command R5 already
  prints for it: `pnpm -C <dir> pkg set <section>.<name>=<version>`, one writer per manifest, and the merge into
  the lockfile stays the single `pnpm install --lockfile-only` the plan already ends with.
- `--root-only` is the declared limit as a flag, for a repository that wants the old scope on purpose.
- A `catalog:` reference is still left alone and counted apart, in every importer: the catalogue holds the
  version and the manifest line cannot be made exact.
- The refusal is unchanged: uncommitted changes to any target stop the run with exit `3` before a byte is
  written, and the reason names the file.

The alternative — a flag that adds the behaviour — is rejected because it makes the correct outcome opt-in. A
user who does not know the flag exists keeps a half-pinned monorepo, and the product would go on printing a note
that says so.

## Consequences

- `pin`'s output gains importers: the `pins` block names the file it wrote, and `not pinned` keeps its meaning for
  what it still cannot pin. The places that state the old scope move: §11.9 and `start`'s note in §11.7, which now
  names the importers the next step writes. R5's Remediation is untouched: it already prints one command per
  importer, with no `-C` for the root, which is the form this record relies on.
- **Version:** 0.16.0. The default changes what a command writes, which is a minor and is named in the notes with
  the repositories it affects: every monorepo whose members declare ranges.
- **Risk it carries:** one `pin --apply` can now touch several manifests at once. The dirty-tree refusal and the
  per-manifest writer are what bound it; the tests must prove that a refusal leaves every manifest untouched, not
  only the first.

## What this record does not decide

- Whether `init` should also reach into members. `init` writes the workspace block, the ignore file and the guard
  at the root; a member's manifest is not its surface.
- Whether the lockfile importers the workspace does not list should be written. `pin` reads the lockfile; the
  workspace's own `packages:` globs are the other source, and the two disagree in repositories this record has
  not measured. The lockfile is the fact the command already uses (`I-92`).

## Errata

**2026-12-04 — the evidence for the importer count cited a machine, not a record.**

The Context paragraph cites `M:/pruebas/funky-secure-report/ronda-0.15.1.md` §4.1 for the measured
`2 lockfile importers not pinned (packages/a, packages/b)`. That file lives outside this repository, so the
citation cannot be reproduced by another maintainer and the context is not self-contained. The measurement
is recorded inside the repository instead: `odd/tasks/release-0.16.0-batch.md` carries the sentence and the
two-member fixture it was taken on, and `docs/learn/commands/pin.md` prints the same block. The finding of
the native review that raised this (`R2-004`, lineage `review-d1cb85a09e782fd4`) stands; the citation moves.
