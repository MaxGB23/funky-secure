# AGENTS.md

Where things live in this repository, and the rules that keep it honest. Two axes: a **record** of what
was decided (`rfcs/`, `odd/tasks/`) and the **present** state (`docs/`, code). A record is frozen once
settled; the present is edited freely, in its own pull request.

## Paths

| Path | What it is |
|---|---|
| `docs/spec/` | **The normative contract.** Where it and the record disagree, the spec wins. |
| `docs/README.md` | The map from a change to the page that must move with it. Start here. |
| `docs/concept.md` | **The product's position** — what it is and what it refuses to be. The standard a delegated decision reasons from. |
| `docs/learn/` | **The learning path**: seven concept pages and a page per command, for a reader who has never opened a terminal. Starts at `docs/learn/README.md`. |
| `docs/decisions.md` | The decision log, `D-n` product and `I-n` implementation, with the measurements. |
| `rfcs/` | The record: `rfcs/README.md` is the registry, and a settled RFC is never rewritten. |
| `odd/tasks/` | Feature records: specs, tasks and an append-only Log. |
| `src/` | The code, with the suite in `tests/` and the golden generator in `scripts/`. |
| `docs/testing.md` | When a test is required, when it is not, and what makes one admissible. |
| `docs/field-loop.md` | How a defect the suite could not see is found before a release; a finding becomes a test (11.4). |
| `CONTRIBUTING.md` | The hard rules, the issue and pull request ritual, and the local checks. |

## Working rules

- **A delegated decision reasons from the standard: [`docs/concept.md`](docs/concept.md) for what the product is,
  [`docs/decisions.md`](docs/decisions.md) for what is already decided, [`docs/spec/`](docs/spec/README.md) for the
  contract it may not contradict.** Record the decision in the pull request that carries it. Ask only when the answer
  is irreversible, leaves this repository or speaks in the owner's name, would change the product's direction, or the
  standard does not answer it; merging here, including to `main`, is none of those while the batch executes an
  approved plan. Not critical means no permission is needed, never that the standard may be broken: a change that
  contradicts the standard is a decision about the standard, and is asked.
- **A behaviour change starts in `docs/spec/`**, in its own pull request. Behaviour the record never
  decided starts with the next numbered RFC under `rfcs/`, opened as `draft`.
- **The record is append-only.** A settled RFC is corrected by a dated `## Errata` or the next record;
  the Log of an `odd/tasks/` document is evidence and is only ever appended to.
- **Zero runtime and zero dev dependencies, no network, no machine writes as a side effect.** Every
  write inside the repository goes through `validateWriteTarget`; the one outside it is
  `skill --install` (11.5 point 7).
- **CLI output carries symbols (`✖ ⚠ ℹ ✓ –`), never emoji** — double-width glyphs break alignment and
  determinism. Color only on a TTY.
- **The JSON report is the machine contract; the human text is presentation and may change.**
- **A pull request is `node scripts/open-pr.js`, never a sequence written by hand**: it refuses a red
  suite, a red packed set and a policy violation, then creates a labelled pull request that is ready
  from birth. The three facts it checks, and what a red `pr-policy` means, are in
  [`CONTRIBUTING.md`](CONTRIBUTING.md).
- **A pull request merges only on `gh pr checks <n> --json state`, with no state outside `SUCCESS`,
  `SKIPPED` and `NEUTRAL`.** `gh pr checks --watch` is not that gate. When the state says `IN_PROGRESS`
  and `gh run view <run> --json jobs` says `success`, the conclusion is the authority. A leg that
  concludes `cancelled` after executing no step is not a pass — `wait-for-ci` answers `2`; the
  maintainer re-runs the run once (`gh run rerun <id>`), and a second cancellation is a human decision
  recorded in the pull request (`I-127`).
- **Waiting for CI is `node scripts/wait-for-ci.js <commit>`.** Exit `0` passed, `1` failed, and **`2`
  never means failure** — no run yet, still running, the timeout ran out, or a job that never answered
  (`cancelled`, `action_required`, `stale`, a missing conclusion). It reads every run of the commit and
  the matrix, not the newest run nor the run summary; on a push to `main` the pull request steps are skipped and the commit-message check runs, so a
  `pr-policy` conclusion there is a real verdict on the messages and not a formality.
- **A `pr-policy` failure is read before it is re-run.** `gh run rerun --failed` replays the event
  payload, so a label missing from that snapshot stays missing, and the cure is a fresh event. A body
  that links no issue, or a branch outside `type/description`, is cured by no retry.
- **Publishing needs a maintainer's approval and is always the last step.** A plan row, a todo item or a
  finished batch is not that approval: stop and ask.

## Commands

```sh
node --test                    # the suite; fewer tests than the last run has not run faster
node scripts/gen-golden.js     # regenerate goldens after an intended report change
node scripts/pack-guard.js     # the packed set against the `files` contract (`npm run pack:check`)
node bin/funky-secure.js scan --scope repo --fail-on warn   # self-scan, what CI runs
PR_BODY="$(cat body.md)" PR_TITLE="$(git log -1 --format=%s)" PR_LABELS=type:docs \
  PR_HEAD_REF="$(git branch --show-current)" node scripts/check-pr-policy.js   # the policy, before the push
```
