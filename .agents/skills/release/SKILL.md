---
name: release
description: Ship a funky-secure version through a staged candidate, a human approval and a GitHub Release. Use when the owner says a version ships.
---

# Release

> **Ask for the approval message before anything else.** This file begins with the owner's explicit message
> that a version ships, and with nothing else. If you are reading it because a `todo` item, a plan row or a
> finished batch says "release", that is the moment to **ask for that message** — not to open the ritual.
> No tag, no staged candidate, no notes while the message is missing, and no "let's see if it is time".

Stage it, review it, approve it, then publish the notes. This file is the order a maintainer runs;
[`docs/delivery.md`](../../../docs/delivery.md) §17 is the contract it owes.

## Activation

Runs when the owner says a version ships. It never decides that a version ships, never approves a
candidate and never runs `npm publish`.

## Who runs what

The owner performs **two steps and only two**: `npm login`, because the session is the credential, and
`npm stage approve <id>`, because that is where a candidate becomes installable. Every other step in this
file — the gate, the tag, watching the stage, reviewing the artifact against the tag, the notes and the
Release — is run for them and reported with its evidence. A doubt about a step is settled by reading that
evidence, not by handing the step back.

Three consequences, each met in practice. The review in step 4 needs the owner's live session, so
`npm whoami` answering `E401` means "ask for a login", never "skip the review" — and once they have logged
in, the session is shared through the same `.npmrc`, so no other login is needed. The 2FA prompt never
travels through a chat. And `npm stage download <id>` writes `<name>-<version>-<id>.tgz` into the working
directory — it ignores a destination argument and appends the id, so `funky-secure-<version>.tgz` is a
name that does not exist.

## Preconditions

- A clean tree on `main`, and a gate that was green for the commit the tag will point at.
- `package.json` `version` equals the tag without its `v`; a mismatch exits `2` and stages nothing. The
  suite names every other place the version lives: bump the manifest, then let it fail until each copy
  agrees. In this repository that is fourteen occurrences across six documents plus the six golden
  reports, which is more than a maintainer finds by grepping from memory.
- `npm --version` is 11.15.0 or higher: `npm stage` does not exist before it.
- The account has 2FA enabled for writes.
- The trusted publisher for the package allows `npm stage publish` only.
- No unpublish in the last 24 hours: the registry locks the name and answers `403 "<name>" cannot be
  republished until 24 hours have passed`.

## First publication

One release in a package's life cannot follow the sequence below, because a trusted publisher is
configured on a package and a package exists only after a first publish.

1. From the commit the tag names, stage the first candidate locally: `npm login`, then
   `npm stage publish --access public`. This claims the name and queues a candidate.
2. Configure the trusted publisher, then let the session expire; it is a two-hour credential and there
   is nothing to log out of.
3. Stage the next version from CI over OIDC and approve it with 2FA. **Do not reject the candidate from
   step 1 first**: rejecting the only content of a placeholder-only package unpublishes the package and
   destroys its trusted publisher, and the next run then fails with `E401`. Reject it only after a real
   version is published, and remember that `reject` asks for 2FA like `approve`, so it needs a live
   two-hour session: log in again if the first one expired.
4. If the package was unpublished by that mistake, it is recoverable: after the 24-hour window, stage
   from a worktree of an **old tag whose number is already spent** — never the release version, which
   the claim would occupy — and the package page and trusted publisher come back.

## The sequence

1. **Green gate on that commit** — the agent. `node --test`,
   `node bin/funky-secure.js scan --scope repo --fail-on warn`, `node scripts/release-guard.js --tag
   vX.Y.Z`, `node scripts/pack-smoke.js`. All of it runs again inside `prepublishOnly` at stage time,
   wherever npm may run lifecycle scripts.
2. **Push the tag** — the agent, once the gate is green. `git tag vX.Y.Z && git push origin vX.Y.Z`, on
   the commit from step 1. `release-guard` compares the tag with `package.json`; a mismatch exits `2` and
   stages nothing.
3. **Stages the candidate** — the release workflow, on `push: tags: ['v*']` over OIDC with no
   credential. It prints the stage id in its step summary and ends. It does not publish.
   **A failed report does not undo the stage.** When the step that reads the id dies, the candidate
   exists: `npm stage list` returns it and `npm stage approve <id>` continues normally. Do not
   re-push the tag — it does not move, and the version is already queued — and do not reject the
   candidate to "clean up": on a package whose only content is the placeholder, a reject unpublishes
   the package and destroys its trusted publisher.
4. **Reviews the candidate** — the agent, and **with a live `npm login` session the owner opened**:
   `npm stage` authenticates, so a review begun without one answers `E401`, and the two-hour session
   step 5 needs does not exist yet. `npm stage list`, `npm stage view <id>`, `npm stage download <id>` —
   which writes the tarball into the working directory, because it ignores a destination argument — then
   `tar -tzf <tarball>` and read the file set against the packed set of §17.4. **Compare the artifact's
   `sha1` with the `shasum` in `npm stage list`**: that is the difference between having reviewed a
   tarball and having reviewed *the* tarball the registry will serve. `node scripts/review-stage.js
   <stage-id>` makes both comparisons in one command, and its problems are the review's findings. A file that should not ship is a
   reject, not a note. The download lands in the working directory, so review it from a scratch
directory and delete the file afterwards: it is not gitignored.
5. **Approves or rejects** — **the owner, and only this step**, under 2FA. `npm stage approve <id>`
   publishes; nothing is installable before it. A fresh candidate reports `validating` before `staged`: approve only once it
   reads `staged`. And an unapproved candidate is not free — the semver index treats that version as
   taken — so decide: approve it, or reject it deliberately. `npm stage reject <id>` discards the
   candidate and leaves the tag in place.
   On a package whose only content is the bootstrap placeholder, a reject unpublishes the package and
   its trusted publisher with it: reject only once a real version is published.
6. **Verifies what users get** — the agent. `npm view funky-secure@<version>`,
   `npm view funky-secure@<version> dist.integrity`; the second value is what the body records. Check
   `dist.attestations` too: staged approval keeps the provenance, and its `resolvedDependencies` names
   the tag and commit the job built from, which is the only link between that commit and the bytes a
   user installs.
7. **Publishes the Release** — the agent, after the approval in step 5 and never before. Release
   immutability is enabled **first** (Settings → Releases), because GitHub applies it only to releases
   published after the setting is on. Write `RELEASE_NOTES.md`, run
   `gh release create vX.Y.Z --title "vX.Y.Z" --notes-file RELEASE_NOTES.md`, then delete the file.
   When the tag already exists, `gh release create` records `target_commitish` as the default branch
   rather than the commit: the binding an auditor should compare is the immutable tag and the
   provenance, both of which name the SHA.

A defect found after the approval is §17.8 of [`docs/delivery.md`](../../../docs/delivery.md): the
version is burned, the cure is a patch `+1`, and the published one is deprecated rather than unpublished.

A prerelease version is staged with `--tag next` and its Release takes `--prerelease`; both are off by
default.

## Release notes

The body **is** the changelog of that version. npm embeds nothing from the tree, so this repository
keeps no `CHANGELOG.md` and no `[Unreleased]` accumulator: the body is the only place a reader meets
the change of a version.

- Assemble it from `git log <last-tag>..HEAD` and the merged pull requests, in English.
- Group under `Added`, `Changed`, `Fixed`, `Docs`, `Removed`; drop a group that is empty.
- Carry the reason inside the entry, because `git log` keeps the what and loses the why.
- Record the commit the tag points at and the `dist.integrity` value in the body.

## Hard rules

- The Release is created after the approval: with release immutability enabled a release freezes its
  tag, so a premature one turns a rejectable candidate into a permanent record.
- `RELEASE_NOTES.md` is transient: passed with `--notes-file` so backticks survive the shell, never
  committed, deleted after success.
- A tag is never moved; a rejected candidate leaves its tag in place as the record of what was not
  released.
- `npm publish` is never used and no npm token exists anywhere, so a stolen workflow reaches a
  queued candidate and never an installable version.
- The integrity recorded is `dist.integrity`, never a sha256 hash of the tarball, which the registry
  does not publish.
- An unpublish is not reversible: `name@version` never comes back and the name is locked for 24 hours.
  A first publication is one attempt with a recovery window, not a retry loop.
- Enable "release immutability" in the repository settings, so the tag binding is enforced rather
  than promised.

## Output

When it finishes, report the version, the tag, the stage id, the approval, the `dist.integrity` value
and the Release URL. When it stops, report which step, why, and what is left pending — a rejected
candidate names its tag, which stays where it is.
