# Delivery and release

> Normative. Extracted verbatim from RFC 0001 section 17 (revision 7). The record is at
> [`../rfcs/0001-funky-secure-v1/rfc.md`](../rfcs/0001-funky-secure-v1/rfc.md); this file is
> what the pipeline owes. Change this file, not the record.

## 17. Delivery and release

Added in revision 4; normative from `0.2.0` on. Section 4.5 says the product never mutates the
machine it inspects. This section is the other half of that posture: the product must not become the
weak link in the chain it asks others to fix. Every property below is one a hardened repository
would demand of a dependency, applied to itself.

### 17.1 The publication path is a supply-chain surface

Three things can go wrong between a green suite and a tarball on a registry: the credential that
publishes is stolen, the tag that identifies the release moves, and the artifact that ships is not
what was tested. Each has a structural answer, and none of them is a policy document.

### 17.2 Trusted publishing over OIDC, stage-only, and no long-lived token

- Publication runs through npm Trusted Publishing: the release job presents a GitHub OIDC identity
  and receives a short-lived credential for that run.
- `id-token: write` is granted to the release job and to nothing else. No other workflow declares it.
- No `NPM_TOKEN`, `NODE_AUTH_TOKEN` or npm credential of any kind exists in the repository, its
  `.npmrc`, or its Actions secrets. A long-lived token in a repository is exactly the finding R7
  reports in someone else's, so the product does not carry one.
- The trusted publisher is granted **`npm stage publish` only**. `npm publish` is not among its
  allowed actions, so a compromised workflow can queue a release and cannot make one installable. No
  OIDC token can run `npm stage approve` either; npm reserves approval for a human with 2FA.
- Provenance is generated when the registry supports it. npm attests a public source repository only,
  so a private repository makes provenance impossible: publicity is a delivery requirement, not a
  marketing choice (`odd/tasks/funky-secure-v0.2.md`, L4). Whether an attestation survives a staged
  approval is **unmeasured**, so no release note promises a provenance badge until
  `npm view <name>@<version> dist.attestations` returns one.
- The account requires 2FA for writes, and the package is set to "Require two-factor authentication
  and disallow tokens". The OIDC path never uses an interactive session.
- A local session is a **two-hour** credential that expires on its own and appears in no token list.
  There is no logout step, because there is nothing left behind to log out of.
- The release job installs npm explicitly: `npm stage` exists from npm 11.15.0, and that is the floor the
  job installs at or above. The npm bundled with Node 24.16 is 11.13.0, which is why the job installs one
  at all. `tests/release-workflow.test.js` reads the floor out of that sentence by the phrase
  `exists from npm`, so rewording it breaks the test rather than a reader.
- The version it installs is exact, not a range. `npm@^11.15.0` resolved to whatever 11.x was newest
  on the day, so two releases could be packed by two npms; the pin is the npm that built the previous
  artifact — 11.21.3 built 0.16.0, whose run printed `npm: 11.21.3` — and `tests/release-workflow.test.js`
  refuses a range, because an npm that changes an output shape between two releases is exactly what cost
  a gate step in 0.16.0.

**First publication, measured 2026-10-31.** A trusted publisher is configured on a package, and a
 package only exists after a first publish, so the first version cannot be staged by a trusted
 publisher (npm/cli#8544, open). Staged publishing narrows that gap without closing it: staging a name
 that does not exist publishes a public placeholder `0.0.0-stage`, which claims the name. The
 bootstrap is therefore stated as a sequence instead of assumed:

1. The owner stages the **first** version once from a local session: `npm login`, then
   `npm stage publish --access public --ignore-scripts=false`. That stage carries
   `--ignore-scripts=false`, the flag that buys the gate running instead of being skipped. This claims
   the name and queues the version. A local session cannot produce provenance, which is what makes
   step 3 safe.
2. The owner configures the trusted publisher for the package: GitHub Actions, repository
   `MaxGB23/funky-secure`, workflow `release.yml`, `npm stage publish` only. The session expires on its
   own within two hours; no step removes it.
3. The **next** version is staged by the release workflow over OIDC and approved with 2FA. The
   candidate from step 1 is **not** rejected before that. Rejecting the only content of a
   placeholder-only package unpublishes the package and takes its trusted publisher with it: measured
   on 2026-10-31, where a reject at `20:17:24Z` left `npm view funky-secure` answering
   `404 Unpublished on 2026-10-31T20:17:24.166Z` and the next tagged run failing with
   `E401 Unable to authenticate`. The leftover candidate is rejected only once a real version is
   published, and that reject then frees a version slot and nothing else.
4. If the trusted-publisher page does not appear for a package whose only version is the placeholder,
   step 3 is unavailable: the candidate from step 1 is approved with 2FA instead. That version is then
   the one release in this project's history published without OIDC, it carries no tag, and the tag
   convention starts at the next version.

**What the registry does not forgive.** `name@version` is immutable even after an unpublish, and an
 unpublish locks the whole name: `403 "<name>" cannot be republished until 24 hours have passed`.
 Measured 2026-10-31. A first publication is therefore one attempt with a recovery window, not a
 retry loop, and the claim in step 1 is made from a tag that already exists so that a failed attempt
 costs no version number.

Re-staging a rejected version is not guaranteed when the rejected candidate carried a provenance
attestation: the number can be burned. Step 1 carries none, which is why the sequence is safe, and the
fallback in step 4 costs at most the number nobody could download yet.

**Recovery measured 2026-11-07.** The unpublish does not tombstone the name for ever. Once the
24-hour window closed, `npm stage publish` from a worktree of the existing `v0.10.1` tag recreated the
public `0.0.0-stage` placeholder and staged `0.10.1`, which restored the package page and made the
trusted publisher configurable again. Two staging rules make that claim safe, and both are stated here
because the bootstrap depends on them: a staged version occupies the same semver unique index as a
published one, so the throwaway claim rides on an old tag whose number is already spent and never on the
release version; and staged candidates coexist for one package while normal publishing still works, so
a pending claim does not block the CI stage. `npm stage reject` asks for 2FA exactly like `approve`,
and the tag of a staged candidate is immutable, so a candidate staged with `latest` needs no re-stage.

### 17.3 Tag-driven, immutable releases, approved by a human

- A release is triggered by pushing a `vX.Y.Z` tag. The tag string and `package.json` `version` must
  be identical; a mismatch exits `2` and publishes nothing.
- The release workflow runs on `push: tags: ['v*']` only. It is never reachable from `pull_request`
  or from a branch push, which is why a malicious pull request cannot reach the publish job even
  after it merges (the subject of R9, applied here).
- The workflow stages; it does not publish. `npm stage publish` queues the tarball and the job ends
  with the stage id in its step summary, because approval happens after the job. The release is reviewed
  with `npm stage list` and `npm stage download` — `scripts/review-stage.js` performs that comparison
  mechanically, exits `1` on a difference and `2` when the review could not be made at all — and published
  with `npm stage approve <id>` under 2FA.
  Until that approval the version is not installable. A report step that fails does not
  undo the stage: the candidate is still queued, `npm stage list` returns its id, and the tag is never
  re-pushed — it does not move, and the version it names is already spent.
- The ordering is fixed: green gate on the commit, then the tag, then the staged candidate, then the
  approval. A red gate means no tag, and a tag is never moved afterwards — a correction is a new patch
  version. A rejected candidate leaves its tag in place as the record of what was not released.
- The release body records the commit the tag points at, the `dist.integrity` the registry returns and,
  when the registry returns one, the provenance URL, so a later audit can bind the published bytes to
  the commit without trusting this document. Measured 2026-11-07 on `0.10.2`: the attestation survives
  staged approval and names what the job built from — `resolvedDependencies` carries
  `git+https://github.com/MaxGB23/funky-secure@refs/tags/v0.10.2` and its `gitCommit` — so the URL is a
  fact rather than a hope, and a provenance badge may be promised for a staged package.
- The stage id is read by `scripts/stage-report.js`, never by a heredoc inside the workflow. Both
  defects met while shipping `0.10.2` lived in that read — the `--json` envelope is keyed under the
  package name, and the gate npm runs inside `prepublishOnly` shares that same stdout — and neither was
  reachable by a test while it was inline. A reporting step that fails after a successful stage spends
  the tag on a candidate nobody can approve. The registry publishes `dist.integrity` (SHA-512 SRI) and
  `dist.shasum` and never a `sha256` of the tarball, so no such hash is claimed.
- The GitHub Release is created **after** the approval, never by the workflow that
  staged, and the repository enables release immutability so the tag of a released version cannot be
  moved or deleted.

The steps are the runbook at
[`../.agents/skills/release/SKILL.md`](../.agents/skills/release/SKILL.md); 17.6 says which of them need
the owner's hands.

**A published version is not an indexed one.** Measured 2026-11-11: a package live for four days, with
a complete description, five keywords, a `repository` and a 7.9 kB README in the registry document,
returned **no result** for its own exact name among the first 250 of the registry's search, while a
sibling published earlier the same day through the same staged path stood first for its own. One later
publish created the missing index document and the package returned as the first result. The index can
therefore miss a publication outright — most plausibly when a name claimed minutes earlier is published
from CI — and its absence is not evidence that the metadata, the README or the name is wrong. This is
not a step of the sequence above and changes nothing in it: it is what to measure first when a package
seems invisible, and publishing again is the remedy that was measured before any metadata gets
rewritten.

### 17.4 The prepublish gate is the product running on itself

`prepublishOnly` runs, in this order: the full `node --test` suite, where the drift gate lives; the
self-scan at `--fail-on warn`; `release-guard`; `pack-guard`; and `pack-smoke`. A package that fails its
own audit cannot be published, by construction rather than by discipline, wherever npm may run lifecycle
scripts.

The packed-file check compares the `npm pack --dry-run --json` file list with the `files` contract of
section 14: `bin/`, `src/`, `skills/`, `docs/cli.md`, `docs/guide.md`, `docs/concept.md`,
`docs/rules/`, `docs/learn/`, `docs/images/diagram.jpg`, `./README.md`, `LICENSE` and `package.json`.
Any other entry fails the release. The `./` anchor is not cosmetic: npm reads a bare `README.md` as a
basename glob and packs `docs/README.md` with it. A fixture, a golden, a stray note or a `.env` that
reached the tree is a defect the release must not discover in public.

Staging does not weaken this gate: `npm stage publish` is `npm publish` with `static stage = true`, so
`prepublishOnly` runs exactly as it does for a direct publish. The suite, the self-scan, the guard and
the smoke test all run before anything is queued.

The smoke test reads the tarball name from `npm pack --json`, never from npm's human output. A
lifecycle script inherits the npm configuration of the command that invoked it, and
`npm stage publish --json` exports `npm_config_json=true`: `npm pack` then prints a JSON array, and a
parser of the human output looked for a file named `]`.

**The skip is silent, measured 2026-12-11.** This maintainer's machine answers `npm config get
ignore-scripts` with `true`, and under it `npm stage publish` on npm 12.2.3 finished in one second,
exited `0`, named `prepublishOnly` zero times, and ran the suite, the self-scan and the three guards not
once. Nothing in that run says so: the candidate is queued and the exit is `0`, and the only witness is
the report, which is why the step that reads one refuses a report carrying none of the gate's own lines.

Two rules bound the artifact rather than only its file list.

- **A separate workflow runs the same sequence on the newest tools.** `npm@latest` and `pnpm@latest`,
  nightly, on demand, and on a pull request that touches `scripts/`, `bin/`, `tests/`, `package.json` or
  the workflows. It exists because the gate ran red on npm 12.2.3 while every workflow here was green on
  npm 11: the difference was a tool version nobody tested, not a script. `tests/ci-coverage.test.js`
  asserts the leg runs every command `prepublishOnly` runs, and no `node` command that the gate does not.
- **The packed set has a weight ceiling.** 460,000 B packed and 1,140,000 B unpacked, each derived from
  the measured 0.16.0 artifact (410,304 B / 1,032,303 B at `902fdec`) plus 10%, rounded up to the next
  10 kB. `pack-guard.js` prints both numbers and refuses a set above either; an unmeasured weight is a
  problem of its own, and raising a ceiling is a commit that says why, never a quiet edit.

### 17.5 Version and release notes

- Semantic versioning. `0.x` may break in a minor, and a break is declared with the
  `type:breaking-change` label and a migration note in the release body.
- The release body is the changelog of that version: it names every rule added, changed or removed,
  every severity deviation from 9.1, and every user-visible message that changed.
- The body lives at release time: it is written after the approval and it becomes the
  GitHub Release body. This repository keeps no `CHANGELOG.md`, because npm embeds nothing from the
  tree and an accumulated file would need a commit after the tag, outside the version it describes.
- `version` and the tag are checked against each other, and the tag is the only source of the
  published version string.
- **A version is defined by the commit its tag points at.** Before that tag exists, the number in
  `package.json` is a name for work in progress and may move under it; after the tag, it names one
  byte sequence and never moves again. Two consequences that a field session met and no flow test can
  see: a source change landing after a version's number was set is part of that version only if the
  tag comes after it, and a tarball built before the tag is **not** that version — rebuild it from the
  tagged commit, and reinstall any local copy from that tarball, before checking what a user will get.

### 17.6 What automation does not decide

Publication is a human decision with a mechanical precondition. The owner decides that a version ships
and performs **two steps and only two**: `npm login`, because the session is the credential, and
`npm stage approve <id>` under 2FA, because that is the point where a candidate becomes installable.
Every other step is run for them and reported with its evidence — the gate, the tag, watching the stage,
reviewing the artifact against the tree at the tag, the release body and the Release itself. A doubt
about one of those is settled by reading its evidence; it is never a reason to hand the step back, and
no step waits for a second operator. The pipeline decides whether the tag may produce a tarball. A stage
run from a local session carries `--ignore-scripts=false`, which is what makes the gate run instead of
being skipped. Provenance proves who built what from which commit, never that the code is safe — and
this document says so explicitly, because a supply-chain auditor that overclaims its own guarantees is
making the mistake it reports.

### 17.7 The release path is tested

A test asserts the workflow's shape (15.4): it triggers on tags only, it never runs on
`pull_request`, `id-token: write` appears in the release job and nowhere else, and no token name
appears in the file. A delivery contract that no test reads is a comment.

### 17.8 A red gate and a bad publication have two different recoveries

Recovery is two cases, and the difference is whether a candidate exists: one costs time, the other
costs a version number.

**A red gate, before a candidate exists.** Nothing is staged, so nothing can be approved, and the tag
stays where it is as the record of what was not released (17.3): a tag never moves. No version is
burned, because `name@version` was never published — the immutability facts below belong to the other
case — and the correction is a patch cut from `main` after the tagged commit.

**A defect found after the version is approved.** The version is burned, because `name@version` is
immutable even after an unpublish and an unpublish locks the name for 24 hours. The cure is a patch,
`+1`, and the failure becomes a test before the next stage, so the same defect cannot reach a candidate
twice. The wrong published version is deprecated with `npm deprecate <name>@<version>`, never
unpublished: a deprecation warns every installer and leaves the tag and the bytes where they are, while
an unpublish destroys the record and locks the name. A leftover candidate is rejected with
`npm stage reject <id>`, and only once a real version is published, because rejecting a package whose
only content is the placeholder unpublishes it and takes its trusted publisher with it (17.2).

---
