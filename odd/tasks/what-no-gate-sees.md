# What no gate over the tree can see

`B25` and `B26` of `odd/tasks/open-backlog.md`. The tree gate (`B21`) reads tracked files. A pull request body, a
pull request title, a commit message and the moment before a push are not the tree, and they are where a pasted path
survives longest: indexed, public and permanent. This batch is **two pull requests** — the gate (`B25`) and the hook
(`B26`) — because one changes CI and the other changes a contributor's ergonomics, and `CONTRIBUTING.md` asks for
one high-risk work unit each.

Two judges read the first version of this plan and refused it. What they broke is in the Log; what follows is the
corrected plan.

## Specs

- **S1 — one scanner, three readers.** `scripts/home-path.js` owns `HOME`, `PLACEHOLDERS` and `scanLine`, imported by
  `tests/docs-contract.test.js`, `scripts/check-pr-policy.js` and the message check. **The self-check fixtures stay
  in the test**: they are the proof that the pattern works, and moving them beside the pattern would let one edit
  weaken both in a file nothing can redden. `scripts/` is outside the packed set, so the tarball does not grow.
- **S2 — the body and the title are surfaces.** `check-pr-policy.js` refuses a body or a title carrying a home
  segment outside the allowlist, and the problem line names where it was found and never prints the segment. A title
  matters on its own: GitHub writes it into the merge commit message on `main`.
- **S3 — the message is a surface, and it blocks.** Every commit message in the pull request's range is checked by the
  same rule, in the same job. The red **blocks** the pull request, and `CONTRIBUTING.md` carries the cure — `git
  rebase -i` and a `--force-with-lease` push — because a blocking red with no documented way out is where a
  contributor stops.
- **S4 — the rule does not forbid prose about the rule.** Documentation examples carry placeholders; a **failing**
  fixture cannot, so it is assembled from parts at run time, the way the tree gate's own fixtures already are. The
  allowlist's authority stays `docs/testing.md`, and a test asserts the page's table and the module's array agree.
- **S5 — a red says what to do.** The message names the finding and the cure (`<user>`), and never echoes the
  captured segment: a check that prints the account has published it a second time.
- **S6 — before the commit, a hook that narrows and does not pretend.** `.githooks/pre-commit` runs the scanner over
  the **staged** blobs (`git grep --cached`, one process over the index), because the gate elsewhere reads the working tree and a staged file that
  was cleaned afterwards would commit the leak through a green hook. It is recorded mode `100755`, so git runs it on
  POSIX; `core.hooksPath` is documented with the one command, per clone and off by default; a missing `node` fails
  with a sentence rather than a bare 127; and `CONTRIBUTING.md` says plainly that `--no-verify` skips it. The hook is
  not a guarantee; CI still is.

**Out of scope, declared rather than silent.** An issue body is where a user pastes their first real terminal, and
`CONTRIBUTING.md`'s bug checklist asks for exactly that; it is editable in place and has no gate, so it stays owned
by `B30`. A review comment and a release note pass through the same hands and are covered only transitively; both are
named here so the family is enumerated, not sampled. A direct push to `main` skips the whole `pr-policy` job, which
is why `B25` also runs the message check on a push.

## Tasks

- T1 — `scripts/home-path.js` and the test importing it: `HOME`, `PLACEHOLDERS`, `scanLine` move; both fixtures and
  both red-path assertions stay. Suite counts identical. Commit: T1.
- T2 — `check-pr-policy.js`: the body and title rules, plus `tests/pr-policy.test.js` cases both ways — a redacted
  body whose line ends with the placeholder still fails, and the message names the line so a contributor knows which
  byte to move. Fixtures assembled from parts. Commit: T2.
- T3 — `scripts/check-commits.js`, the `fetch-depth: 0` on that job's checkout, a step for the push case
  (`github.event.before..github.sha`), and the rule that a range it cannot read fails the job instead of answering as
  if it were empty. Asserted in `tests/ci-coverage.test.js` the way the label read already is. Commit: T3.
- T4 — the record for `B25`: `docs/testing.md` (the list governs bodies, titles and messages; redacted pastes do not
  end a line with the placeholder), `CONTRIBUTING.md` (what a contributor sees, and the cure), `docs/validation.md`
  (the narrowed blind-spot row and one mutation per new surface), `docs/architecture.md` (the three new rows), and
  `I-121`. Commit: T4.
- T5 — `.githooks/pre-commit` on the staged blobs, mode `100755`, plus a test that spawns it against a small fixture
  with a planted path and observes **its own** red; `CONTRIBUTING.md` gains the one command and the honest sentence.
  Commit: T5.
- T6 — `I-122`, and both rows closed by landing with a Log line naming the two pull requests and `B30`.

## Log

- L1 — the owner's words, 2026-12-12: "es un nuevo dia, he regresado, quiero continuar con tu orden b25 - b26, para
  poder revisarlo antes de seguir con mas".
- L2 — the rows this batch carries: `B25` "Nothing reads a home path in a pull request body or a commit message" and
  `B26` "Nothing catches it before the commit; CI is the first look, after the push", both written from `L18`.
- L3 — two judges read the first plan and it did not survive. **The message check could not have worked**: the
  `pr-policy` job's checkout has no `fetch-depth`, so `base.sha..HEAD` fails or measures nothing and the step would
  be green over zero messages. **The hook would have been a no-op on POSIX**: a file created on Windows commits as
  mode `100644`, and git silently skips a hook that is not executable, while `CONTRIBUTING.md` told the contributor
  they were covered. **The hook would have judged the wrong tree**: it would run the gate that reads the working tree
  while the commit takes the index. **T1 would have moved the self-check** into the file it validates. **S4 as
  written forbade its own failing fixture.** And six surfaces of the same family were neither covered nor waived: the
  pull request title (which becomes the merge commit's message), the issue body, the reviewer's comment, the release
  note, a direct push to `main`, and the branch name. `S1`-`S6` and `T1`-`T6` above are the corrected plan.
- L4 — the batch is split into two pull requests because `CONTRIBUTING.md` asks for about 400 authored lines per unit
  and puts CI delivery in its own high-risk work, and because the two rows have different triggers: `B25` is a gate,
  `B26` is an ergonomics change the owner asked for by name.
