# 0043 — The printed route is followable

| **Status** | `accepted` |
|---|---|
| **Date** | 2026-12-04 |
| **Amends** | `docs/spec/rules.md` §8.2 R5 and R9 · `docs/spec/commands.md` §11.7 |
| **Raised by** | The owner's field round of `funky-secure@0.15.1`, report `M:/pruebas/funky-secure-report/ronda-0.15.1.md` (761 lines), findings A and B, and the nested-`start` session of 2026-11-26 |

## Context

Three states print something a reader cannot use, and the record decides none of them. Each was measured
before this body was written; the measurements are in the Evidence section, and none of them is recalled.

The maintainer accepted the three amendments in words on 2026-12-04, before this body existed. This body is
the wording of that decision; a sentence the maintainer rejects is corrected by an errata, never by editing a
settled body.

The record is amended, not replaced: `docs/spec/` keeps the section headings, gains one sentence per section,
and the amendments table in `docs/spec/README.md` names this record for §8.2 R5, §8.2 R9 and §11.7.

## Decision

### D1 — A finding whose version could not be read does not print a resolve step

R5's Remediation says the command carries "the version the lockfile records (S4)". When the lockfile reader
refuses the shape — `skip: unsupported-lockfile-shape`, which the record already names for
`patchedDependencies` — no version was recorded, so there is no such command to print.

**The sentence the spec gains:** *When the comparison did not run, no version was recorded, so the finding
names the reason and the manifest edit; it never prints a resolve step, because the resolve cannot make the
reader read the file it refused.*

Concretely, for a floating range whose version could not be read:

- the message keeps the range and adds that the version could not be read because `pnpm-lock.yaml` was not
  compared;
- `remediation.kind` stays `manual`, because the finding is a `fail` and `report.md` §10.1 requires one
  (I-20 reserves `none` for `pass` and `skip`);
- the command is the manifest edit, in the same prose form the catalogue finding already prints.

The resolve route stays where it is true: a range the lockfile never recorded in a file the reader *did* read,
and the desync `pin` creates. Those two pages keep their text and gain the condition.

### D2 — The remediation never repeats the message

R9's Remediation says "none automatic. The message states the rule: an update is merged by a person after
reading the diff and running the gate." The code prints that same sentence in `message` and in
`remediation.command`, so the human rendering prints it twice.

**The sentence the spec gains:** *The message states the rule and the remediation names the action in its own
words; the same sentence is never printed twice.*

`remediation.kind` stays `manual` for the same reason as D1: this is a `fail` finding.

### D3 — The plan says when the directory it was asked from is not covered

§11.7 says a plan asked from a directory below the root describes "the same project". That holds when the
repository root carries the manifest. It does not hold for a directory that git reports inside a worktree whose
root carries no manifest: the plan then describes the root's project, creates a workspace there, and the
manifest of the directory the reader ran it from is never an importer — never pinned, never scanned, and the
closing `scan` prints PASS over it.

**The sentence the spec gains:** *When the directory the path was asked from carries a manifest that the
workspace this plan creates does not cover, the path prints one line naming that directory, before the numbered
steps; nothing else in the plan changes.*

The line is a statement, not a new step: the numbered plan keeps its bytes, and the reader learns that the
project they asked about is not the one being planned.

## Evidence

Every claim below was produced by a run or a read for this record.

**D1.** A monorepo fixture with `patchedDependencies: is-odd@3.0.1` and `packages/b` declaring
`is-odd ^3.0.0` and `left-pad ^1.3.0`. `scan --preset starter` printed both ranges with
`→ pnpm install --lockfile-only && funky-secure scan --only exact-versions`, and the skip
`top-level "patchedDependencies" section is outside the supported importer subset (line 193)`. The printed line
was run literally: `pnpm install --lockfile-only` → `Done in 10ms using pnpm v12.23.0`, then
`scan --only exact-versions` → the same two warnings, `git status --porcelain` empty. The contrast is the same
fixture without `patchedDependencies`: it prints per-importer `pnpm -C packages/b pkg set …` commands, which
close the findings. Code: `src/rules/exact-versions.js:491` chooses the generic route when the version is not a
string; `src/lib/lockfile.js:613` is the refusal.

**D2.** With `renovate.json` present, the human rendering prints
`automated updates configured (renovate.json); an update is merged by a person after reading the diff and
running the gate`, and directly under it `→ an update is merged by a person after reading the diff and running
the gate`. Code: `src/rules/no-bot-auto-merge.js:213-221` sets both fields from `MERGE_RULE`
(`no-bot-auto-merge.js:35`).

**D3.** A git repository at the ancestor with zero commits and one manifest one level down. `start` from the
child printed seven steps rooted at the ancestor, the first being `pnpm -C .. init`. All seven were executed
where a reader pastes them, with the placeholder substituted as it instructs (`pnpm -C .. add is-odd@3.0.1`):
each exited `0`, the tree ended with three commits, and `scan --preset starter` exited `0`. The tree also ended
with `?? project/`, and the scan's importer section read `all 1 rule pass` while that manifest declared
`^3.0.0`. Code: `src/lib/git.js:24-25` resolves the root with `git rev-parse --show-toplevel`;
`src/lib/targets.js:325-326` sets `inGit` from it; `src/commands/start.js:320-323` prints `pnpm -C .. init` when
the root has no manifest.

**What the record already decides, and this record does not touch.** The rebase of the rows below the root and
"row 3 stages the whole tree" (`docs/spec/commands.md:300-320`), the skip shape itself
(`docs/spec/rules.md:202`), and the requirement that a `fail` finding carries a remediation
(`docs/spec/report.md:225-226`, `docs/decisions.md:64`).

## Consequences

- Three sentences in `docs/spec/`, one amendment row each, and the code and tests that make them true. The
  spec PR is separate from this record and names it in the amendments table.
- `docs/learn/commands/pin.md` gains the condition its install-first route needs; `docs/cli.md` §`pin` keeps
  its post-write re-record, which is the opposite direction and stays as it is.
- No exit code, no report field and no rule id changes. `remediation.command` changes text for two findings;
  the human rendering loses one duplicated arrow and gains one line in the nested state.
- A repository that already worked — a directory below a root that carries the manifest — keeps every printed
  byte. The new line appears only where the root carries no manifest.

## Not decided here

- Whether the reader should be able to make a nested directory a workspace member from `start`. This record
  only says the silence is not acceptable.
- Whether the lockfile reader should support `patchedDependencies`. The record keeps it outside the supported
  subset (`docs/spec/rules.md:201-203`); D1 makes the refusal honest instead of expanding it.

## Errata

**2026-12-04 — three sentences this body got wrong, found by round J2 of the judges over the pull-request bodies
that shipped it.**

1. **The two amendment rows do not create the drift exemption.** `docs/spec/rules.md` and
   `docs/spec/commands.md` were already outside the verbatim comparison: page 8 through record 0007's two rows
   and page 11 through 0015 and 0016, and `amendedPages` reduces a dotted section to its integer part, so
   `11.7` already amended page 11. What the rows buy is the one thing the gate requires of a new amendment — a
   record that exists and is not still a `draft` (`tests/drift.test.js:354-375`). The Context sentence is
   withdrawn; the decision stands.
2. **The obligation that a `fail` finding carries a remediation is `docs/spec/report.md:226`, in §10.3**, not
   §10.1. §10.1 is the Finding shape; the sentence that decides is the one quoted, and the section number was
   never read. D1 and D2 cite it correctly now.
3. **"No version was recorded" is about the record, not about the finding's ability to carry an action.** A
   refused comparison leaves the finding a `fail`, and a `fail` carries a remediation: D1 keeps `manual` and
   prints the manifest edit. The sentence that reads as "the finding prints nothing" is the one this errata
   replaces.

The body above is frozen as it was accepted; these three sentences are what holds.

**2026-12-04 (second) — the errata's own claim.** Its second sentence said "D1 and D2 cite it correctly now", and
neither does: the frozen body keeps `§10.1` at line 37, D2 cites no section at all, and two code comments
repeated the wrong number. The frozen body is not rewritten — this paragraph is the correction — and the two
comments move to §10.3 in the same change. What a reader should take from the two paragraphs together: the
obligation is `docs/spec/report.md:226`, and nothing in this body, frozen or otherwise, was edited to say so.
