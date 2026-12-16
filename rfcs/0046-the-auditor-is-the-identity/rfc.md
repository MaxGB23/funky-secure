# 0046 — The auditor is the identity

| **Status** | `accepted` |
|---|---|
| **Date** | 2026-12-11 |
| **Amends** | `docs/spec/identity.md` §6.1 |
| **Raised by** | The owner's decision recorded as `D-18` in `docs/decisions.md`; the `B7` row of `odd/tasks/open-backlog.md` |

## Context

RFC 0001 §6.1 decided the name `funky-secure`, and said only that it reads correctly in both registers
the product needs, with `scan` glossed "auditor: what is wrong" and `init --apply` glossed "initializer:
make it right". It never decided which of the two is what the product *is*.

The shipped surfaces read as though both were peer identities: the tagline `src/cli.js` prints,
`package.json`'s description, `docs/concept.md`'s opening and `README.md`'s opening call the product a
"supply-chain auditor and initializer", and the seven-command list opens with `start`. The owner decided
on 2026-12-11 that the auditor is the identity, with starting a repository as the same audit at step
zero, and that `start` stays first because being the entry point and being the identity are different
things. That decision is recorded as `D-18` in `docs/decisions.md`; this record is the one
`docs/spec/README.md`'s amendment rule requires so §6.1 can state it.

## Decision

**The auditor is the identity; starting a repository is the same audit at step zero, and `start` stays
the first command.**

- The product's self-description — the tagline `src/cli.js` prints for `--help`, `package.json`'s
  description, `docs/cli.md`'s opening, `docs/concept.md`'s opening and `README.md`'s opening — states
  the audit as what the product is, and never calls the product an initializer.
- The seven-command order is unchanged: `start` remains the first command in `--help` and in
  `docs/cli.md`, as the entry point for a repository that is starting.
- A test pins the tagline, so the emphasis cannot drift silently.

## Consequences

- **Presentation only, plus one gate.** No command, flag, exit code, rule or report byte moves. The
  wording of the tagline, the package description, `docs/cli.md`'s opening, `docs/concept.md`'s opening
  and `README.md`'s opening changes, and the new test pins the tagline. The words are the carrying
  slice's to choose; the emphasis above is the contract.
- **Version:** 0.16.1 or later. The carrying edits touch packed paths (`src/cli.js`, `package.json`,
  `docs/cli.md`, `README.md`), so they land before the owner's release word and never between that word and the
  tag; the release word is last in the `odd/tasks/backlog-delivery.md` wave.
- **Risk it carries:** the first sentence a reader meets is the one no gate compared, which is how the
  emphasis drifted in the first place. The tagline test is what bounds it.

## What this record does not decide

- The exact sentence the tagline or any opening uses. The emphasis is fixed; the words are not.
- `docs/concept.md`'s future name. `B16` tracks that rename; this record names the page as it is called
  today.
