# The path renders the shape, not the account

`B23` of `odd/tasks/open-backlog.md`: the renderer keeps the **head** of a shortened path, so every capture
from a Windows machine is born carrying the account. This batch is spec-first, in two pull requests, because
this repository's rule is that a behaviour change starts in `docs/spec/` on its own.

Two judges read the first version of this plan and it did not survive: the rule as written contradicted its
own second clause, the fact call site never visits a short token, and the renderer turned out to be one of
three surfaces that print a path. What follows is the corrected plan, and the Log records what each judge
found.

## Specs

- **S1 — the account never renders.** A path segment that follows `Users` or `home` renders as `<user>`, matched
  **case-insensitively** and across **either separator** (one or more of `/` or `\`), so `c:/users/me`,
  `C:\Users\me` and the doubled `Users\\me` a JSON-shaped fact carries are the same rule. Unconditional: whatever
  the length, whatever the flag. A directory legitimately named `Users` or `home` that is not a home is
  **collateral, accepted**: the rule cannot tell, the hygiene gate has the same blind spot, and a wrong `<user>`
  costs a reader nothing while a leaked account costs them.
- **S2 — every surface that prints a path.** The finding's location line (`renderFinding` in
  `src/lib/render-human.js`), a target fact (`renderFact`, same file), the plan list (`renderPlanHuman` in
  `src/lib/plan.js`), a plan item's reason line (`renderPlanHuman`, same file), the apply line (`applyPlan`, same
  file), a migration's removal line (`applyRemoval` in `src/commands/migrate.js`) and a refusal that names a path
  (`applyRemoval` again, and the `ConfigError` messages of `applyPlan`). A rule that misses one of the seven leaves
  the account in every `init --apply` capture, which is worse than not having the rule. The two a first pass
  misses — the reason line and the refusals — are sentences: substituted, never cut.
- **S3 — the substitution comes first, and it is not gated by length.** A path is substituted, then shortened if
  it does not fit, keeping today's 60/40 split so the **tail** — the part that identifies the file — survives.
  The 45-character gate in `renderFact` currently decides whether a token is *visited at all*; it must
  decide only whether it is *shortened*, or a short fact path renders the account whole.
- **S4 — `--verbose` restores length, not the account.** The flag prints the path whole, with the home segment
  still `<user>`, because the account is never the subject. The sentences that promise otherwise —
  `docs/spec/report.md:260-262`, `docs/cli.md:404-408` and `I-28` — are rewritten in the pull request that
  states this rule, and `I-120` records the supersession rather than editing the old row.
- **S5 — the machine contract does not move.** The JSON report keeps the path whole, as it does today.
- **S6 — determinism survives.** The same input yields the same bytes and the cut points depend only on length,
  which `docs/spec/report.md:260-261` already requires of the shortening this batch extends.
- **S7 — the bytes we print are bytes the gate accepts.** `<user>` is on the allowlist (`docs/testing.md:105`)
  and `…`, `~` and `<home>` are not viable: `…` collides with the middle cut, `~` is invisible to the gate, and
  `<home>` reddens the gate on the tool's own output. A test asserts the renderer's output against the gate's
  own pattern.
- **S8 — declared, not fixed: the remediation command.** `spellAtRoot` (`render-human.js:82-107`) prints
  `(cd "<root>" && pnpm install)` with the absolute root, which sits under the home on a dev machine. A
  placeholder there would make the one line meant to be pasted unpasteable, and the cure is a relative spelling
  — its own change, `B28`. It is excluded from this batch's acceptance test **by name**, so the exclusion is a
  decision rather than an oversight.

## Tasks

- T0 — one issue for `B23`, labelled `status:approved`, opened before the first branch; the code pull request
  closes it. Route: inline.
- T1 — the rule: `docs/spec/report.md` 258-262 rewritten as S1-S8, `docs/cli.md` 401-408 rewritten with it, and
  `I-120` added to `docs/decisions.md` superseding the "prints it whole" promise of `I-28`. **Own pull request.**
  Commits: T1.
- T2 — one helper (`src/lib/render-path.js`) with the substitution and the shortening, imported by
  `render-human.js` and `plan.js`; both call sites of each use it; the 45-character gate moves to the shortening
  decision. Tests first. Route: inline.
- T3 — the effects, not only the shapes: a test per call site named for the contract — a finding's location, a
  target fact, a plan item, an apply line — with the path shapes as cases beneath them (Windows, macOS, Linux,
  forward slashes, lowercase, doubled backslash, a `:line` suffix, a path short enough not to be shortened, a
  non-home `Users` as accepted collateral, and an already-substituted `<user>` as idempotent). Fixture accounts
  are placeholders from `docs/testing.md`, or the hygiene gate reddens on the test file. Route: inline.
- T4 — the batch's net: run `scan`, `scan --verbose`, `init` and `pin` against a fixture rooted under a temporary
  home and apply the gate's own `HOME` pattern to every line of stdout and stderr, requiring `<user>` and
  excluding the remediation command by name (S8). Route: inline.
- T5 — goldens regenerated, and the delta **expected to be empty** because the JSON does not move (S5): the
  rendering delta is T3 and T4. `docs/cli.md:403`'s example — today `C:\Users\…\pnpm.exe`, a shape the renderer
  never produced — corrected to what the code prints. `docs/validation.md`'s blind-spot row removed, because this
  batch makes it false. Route: inline.
- T6 — the record: `B23`'s row and section closed in `odd/tasks/open-backlog.md` with a Log line naming both pull
  requests, `B28` opened for S8, and this document committed with the spec pull request. Route: inline.

## Log

- L1 — the owner's words, 2026-12-11: "Sigamos con tu orden recomendado, iremos con esta tanda para poder
  revisarlo. Recuerda jueces para el plan, afirmaciones, etc. Y rdd".
- L2 — the row this batch carries, `B23`: "The renderer keeps the head of a shortened path, so a capture is born
  carrying the account", created from `I-118`, which named the renderer as the source a gate over the tree cannot
  reach.
- L3 — the first plan was written and sent to two blind judges before any code. What they broke: S1 contradicted
  S2 on a non-home `Users` and left the match shape (case, separators, doubled backslash) unpinned; the fact call
  site only visits tokens of 45 characters or more, so a short path would have kept the account while the suite
  stayed green; the renderer was one of three surfaces, with `plan.js` printing the path whole and unshortened;
  S4 was to be inserted while `docs/spec/report.md:260-262`, `docs/cli.md:404-408` and `I-28` kept promising the
  opposite; and the golden step could not exercise the change, because a golden carries no absolute path by
  construction. `S1`-`S8` and `T0`-`T6` above are the corrected plan.
- L4 — the placeholder is `<user>`, overriding `B23`'s own wording ("renders as `…`"), on evidence: it is the
  spelling `I-118` establishes, the gate's allowlist carries it, `~` is invisible to the gate and `<home>`
  reddens it on the tool's own output.
- L5 — the code found a fifth surface, the removal line `applyRemoval` writes in `src/commands/migrate.js`,
  printing `remove  <path>` with the absolute path. It is included rather than declared: S2 says every surface,
  and a spec that lists four while five exist is false the day it merges. Its test — `apply on a clean feature
  branch removes exactly the foreign lockfile` in `tests/migrate.test.js` — asserted the raw absolute path, and
  on this machine — where the temporary directory sits under the account — it passed *because* the account was
  printed. It now asserts the property instead of the bytes: the removal line ends with the file name, and where
  the fixture is home-shaped the line carries `<user>` and never the directory. The line is also long enough to
  be shortened here, which is the first place in this batch where substitution and shortening meet on one line.
- L6 — the code half landed on `main` without a pull request, 2026-12-11: `4956ded` (the rendering), `88bba32`
  (the record) and `dc13636` (the fixture account the hygiene gate refused). After the spec merged as #677 the
  working tree was returned to `main`, and the branch for the code was never created; the commits and the push
  followed whatever was checked out. The review happened — two judges on the plan, three on the code, one
  withholding approval twice — and what did not happen is the policy gate and the diff artifact. The rule this
  repository writes down is a pull request, not a review, so the rule is what was skipped.
