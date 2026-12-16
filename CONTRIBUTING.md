# Contributing

This repository ships one package, `funky-secure`, whose only job is to tell the truth about a pnpm
repository's supply-chain posture. Every contribution is judged by that: a wrong finding is worse
than no finding, and a written file is worse than a refused plan.

Read [`docs/concept.md`](docs/concept.md) for what the tool is, and
[`docs/spec/`](docs/spec/README.md) for the normative contract. **When a change disagrees with the
spec, the spec changes first, in its own pull request** — it is the one document that describes what
is true now. Decisions already made are listed in [`docs/decisions.md`](docs/decisions.md); do not
reopen one with code.

RFCs under [`rfcs/`](rfcs/README.md) are the **record** of those decisions, not the description of
the product: once a record is `implemented` or `closed` its body is frozen, and a change of direction
opens the next numbered record instead of editing it.

## Hard rules

These are not style preferences. A pull request that breaks one is not merged, however good it is.

1. **Zero dependencies.** No `dependencies`, no `devDependencies`, no build step, no bundler, no
   TypeScript. The package runs on Node `>= 22` with ESM and nothing else. Adding one dependency
   is an RFC change, not a dependency update.
2. **The tool never reaches the network and never installs.** No registry client, no resolution, no
   lifecycle script, no telemetry.
3. **A rule is a pure function.** `detect(ctx, { policy, severity })` reads resolved facts only: no
   `fs`, no `child_process`, no `Date`, no ambient `cwd`. A missing fact degrades to `skip` with
   `probeUnavailable`; it never becomes a `pass`.
4. **Every write goes through the guard.** A planned write passes `planItem` →
   `validateWriteTarget` (RFC 11.5) before touching disk. A refused guard becomes a `conflict` in the
   report, never a write and never a silent skip. The single exception is `skill --install` (11.5
   point 7, record 0005): one constant target outside the repository, no path input, refused on a
   symbolic link, replaced only after an explicit answer. Adding a second one is an RFC, not a patch.
5. **The catalog is the single source of truth.** A rule's `id`, severity, friction and `docs` path
   live in `src/rules/index.js` and are rendered into `--help`, `explain` and `docs/rules/<id>.md`.
   The drift gate fails when they disagree; never edit a rendered page by hand without the catalog.
6. **No `Co-Authored-By` trailers** in commits, and conventional commits only (see below).

## Issue first

Every pull request closes an issue. Open the issue before the branch; a bug report and a feature
request have different checklists because they need different evidence.

### Bug report checklist

- [ ] One sentence naming what `funky-secure` did and what it should have done.
- [ ] The exact command, its full output with every account segment written `<user>`, and the exit code (`0`, `1`, `2` or `3`).
- [ ] The rule id (`explain --list`) and whether `--format json` shows the same verdict.
- [ ] A minimal reproduction: the smallest repository layout that still fails, not your real project.
- [ ] Environment: `node --version`, `pnpm --version`, operating system, and whether the repository
      is a pnpm workspace.
- [ ] If a file was written, the original bytes and the bytes after the run.
- [ ] Confirmed the finding is not a documented deviation (spec 8.2 and
      [`docs/decisions.md`](docs/decisions.md)).

### Feature request checklist

- [ ] The problem, not the solution: what question about a repository this tool cannot answer today.
- [ ] Which of the thirteen rules it touches, or the argument for a fourteenth (spec 8.3 is the intake).
- [ ] The facts it needs and where they come from (`ctx.repo`, `ctx.machine`, a collector probe).
- [ ] What it does when that fact is missing: the `skip` code and its message.
- [ ] Severity in `baseline` and `strict`, friction, and the single command that fixes it — or why it
      is unfixable by design.
- [ ] The spec section that must change before the code does, or the argument that this needs its
      own RFC record.

### Issue acceptance

An issue is workable when a maintainer labels it `status:approved`. Issues without that label are
discussion, not a queue. Labels: exactly one `type:*` (`type:bug`, `type:feature`, `type:docs`,
`type:refactor`, `type:chore`, `type:breaking-change`) plus `status:approved` when accepted.

## Pull requests

Use [`\.github/PULL_REQUEST_TEMPLATE.md`](.github/PULL_REQUEST_TEMPLATE.md). The body must carry the
issue reference, exactly one checked type, the evidence of what you ran, and the checklist below.

### Pull request checklist

- [ ] The branch is named `type/description` (for example `feat/quarantine-floor`) and matches
      `^(feat|fix|chore|docs|style|refactor|perf|test|build|ci|revert)/[a-z0-9._-]+$`.
- [ ] The body closes the issue (`Closes #N`, `Fixes #N` or `Resolves #N`) and the issue carries
      `status:approved`.
- [ ] Exactly one `type:*` label is applied, matching the commits.
- [ ] Every commit message is conventional (`type(scope): description`) and the history is a
      sequence of reviewable work units, not one commit per file.
- [ ] `node --test` passes, and the command and its counts are in the test plan.
- [ ] Behavior changes are test-first: the new test fails before the change and passes after it, and it is
      admissible by [`docs/testing.md`](docs/testing.md)'s five tests, and a finding from
      [`docs/field-loop.md`](docs/field-loop.md) lands in `tests/` as a case. Tests
      assert every observable effect (exit code, exact stdout and stderr, and that rejected input
      leaves stored files and counters untouched) through the public interface.
- [ ] No tracked file names a home directory that is not a placeholder: the segment after `Users` and a separator,
      after an absolute `/home/` — not a directory merely named `home` — or after `~` and a word that starts with a
      letter, is one of the eight listed in [`docs/testing.md`](docs/testing.md), and a real one becomes `<user>` —
      the list grows only with a placeholder, never with an account name, and a person is the mechanism (`I-118`).
- [ ] No pull request body, pull request title or commit message names one either (`I-121`). CI reads all three
      and refuses with the line the segment sits on, the capture's length and the cure — `write <user>` — and
      never the segment, because printing it publishes it a second time. A title is judged on its own: GitHub
      writes it into the merge commit's message on `main`. A **redacted paste must not end a line with the
      placeholder**: `<user>` with nothing after it is a capture that stopped where the redaction did. For a
      commit message the cure is `git rebase -i` (reword the offending commit), then
      `git push --force-with-lease`; a red with no way out is where a contributor stops.
- [ ] A rule or library change has its `docs/rules/<id>.md` page updated; a command, flag or message
      change has `docs/cli.md` and the help text updated.
- [ ] The drift gate passes: `node --test tests/drift.test.js` (help, `explain`, rule pages, README
      table and `docs/architecture.md` still agree with the catalog), and so does the documentation
      contract: `node --test tests/docs-contract.test.js` (the command and flag surface, the four
      exit codes, the version strings, the rule count and the `AGENTS.md` path map still describe
      the code).
- [ ] Goldens are regenerated only when the report was meant to change, with the intended diff read
      line by line: `pnpm golden`, then `git diff tests/golden/`.
- [ ] The repository still passes its own audit: `pnpm self`
      (`scan --scope repo --fail-on warn`) exits `0`.
- [ ] `pnpm pack --dry-run` still ships the expected files when `package.json` or the published
      directories change.
- [ ] The risk line is honest: `Risk: items 1-6 (reason)` or `Risk: none`, using the high-risk list
      in the RFC's delivery section. Anything touching credentials, permissions, stored data, CI
      delivery or a published contract is high risk and gets its own commit.
- [ ] New fixtures, goldens and tests are deterministic: no clock, no network, no machine state, no
      absolute paths.

### The ritual, never a sequence written by hand

`node scripts/open-pr.js --base main --title "<title>" --body-file <path> --label type:<t>` runs the
suite, the packed set and this policy, then creates a labelled pull request that is ready from birth
and waits for its runs. It refuses a red suite, a red packed set and a policy violation, and it adopts
the pull request of the head instead of failing on a creation that finds one already there.

`--timeout` is the budget of the whole delivery and not of one step: 600 seconds by default, with the
suite, the packed set and every `gh` child bounded by what is left of it. A step that does not answer
is `2` and never a red check — an unanswered gate is not a failed one.

`node scripts/wait-for-ci.js <commit>` answers `0` passed, `1` failed and `2` unknown, and `2` never
means failure: no run yet, still running, the budget ran out, a job that never answered — `cancelled`,
`action_required`, `stale` or no conclusion — or the commit is not in this clone and could not be resolved;
that last one is refused in one line instead of waiting out the budget. **Every run of the commit decides,
never the newest of any workflow** (`B33`, `I-126`): any run that failed fails the gate, else any undecided
run leaves it unknown, else it passed; the list is read twice per poll, because a commit's runs are created by
separate events and one read can answer `passed` over a run that does not exist yet, and a passing answer reads
the list once more, because a run created while the jobs were being read would otherwise be averaged into a pass
— a run created after that last read is the residual window every single read has. The matrix
is the gate and not the run summary; a job that answered a failure (`failure`, `timed_out`,
`startup_failure`) fails it, and so does a run that reports no job and concluded one of them. `action_required` and `stale` answer `2` at once when every undecided run is terminal,
because waiting does not change them — while another run is still in progress the wait keeps waiting;
`cancelled` waits, because a re-run is the cure. A full 40-character sha is passed to the API
unresolved, because the API matches it even for a merge commit this clone has not fetched, and the wait is on
the commit and never on the branch. On a push to `main`, `pr-policy` still runs: the
pull request steps carry no payload there and are skipped, and the job checks the pushed commit messages instead
(`I-121`). Letting it answer `skipped` for the whole job was what left a direct push to `main` unread.

Both print the number they were actually given rather than the number the command declared, so a line
that says `up to 584s` is a measurement and not a restatement.

### Size

Keep a pull request reviewable: about **400 authored lines** per work unit, with tests and docs
alongside the behavior they describe. A larger change is a chained sequence of pull requests, not one
bigger one. Generated files (goldens, lockfiles) do not count toward that budget, but the diff a
reviewer must read does.

### Review

This repository uses its own rules to review itself. A candidate that touches a high-risk area gets a
native review of the frozen candidate before merge, and the review never replaces the checks above:
tests, drift gate, goldens and the self-scan run either way. Expect findings to be fixed in a bounded
correction commit rather than argued away.

### Judges

A batch is judged before its first source write (`J1`), each **claim-bearing** pull request — one whose body asserts a
measurement, a count or a citation — before it opens (`J2`), and the closeout once every task row is done (`J3`). A
judge is blind: it receives the artifact and the tree, never the author's conclusion. A batch that does not judge
before opening records the waiver in its Log and names the pull requests that merged unjudged, because a judge after
merge can correct a claim and never stop one.

## Local checks

```sh
node --test                                   # the whole suite
node --test tests/drift.test.js               # catalog, docs and help agree
node bin/funky-secure.js scan --scope repo --fail-on warn   # the repository audits itself
node scripts/gen-golden.js                    # regenerate the golden reports, deliberately
node bin/funky-secure.js explain --list        # the catalog, in report order
git config core.hooksPath .githooks           # the pre-commit home-path check, this clone only
```

The hook is per clone and off by default: `git config core.hooksPath .githooks` is the one command, and a clone
that never runs it is a clone without a hook. It reads the index rather than the working tree, so a staged line
that was cleaned afterwards is still refused. `git commit --no-verify` skips it, and CI is the gate either way —
the hook narrows the window between the paste and the push, it does not close it.

CI runs the suite on three platforms — `ubuntu-24.04`, `windows-2025` and `macos-26` — at the declared
`engines.node` floor and at the Active LTS on the two supported ones, and at the Active LTS alone on
macOS, which is not a supported platform. The drift gate and the self-scan run only on Ubuntu and
Windows. A red check is a real failure, not a flake; if a check is flaky, fix the check.

## Commits and language

Conventional commits (`feat(scope): ...`, `fix(scope): ...`, `docs: ...`, `test: ...`,
`chore: ...`). One idea per commit, imperative mood, no trailers.

Code, comments, tests, fixtures, commit messages, documentation and pull request bodies are written in
English.
