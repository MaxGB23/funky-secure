# Backlog delivery wave — the release carries everything

One wave lands every open backlog row that can be delivered before the next tag under the no-judge delivery strategy
(strategic exploration, verifier for code and risk, RDD always per candidate), with the release last.

## Specs

- S1 — the owner's scope, verbatim: "El release debe entregar todo." Every row open in
  `odd/tasks/open-backlog.md:35-51` is in scope: `B1`, `B7`, `B9`, `B10`, `B11`, `B12`, `B14`, `B15`, `B16`, `B18`,
  `B19`, `B27`, `B28`, `B29`, `B30`, `B39`, `B40`. A row leaves the list only by landing its stated success criterion
  below or by the owner's word; no row is called delivered without its evidence.

- S2 — the adopted strategy, the owner's words verbatim: "Podemos dejar de lado la estrategia de jueces que quita
  tiempo, y enfocarnos en usar exploraciones estratégicas y verifiers." and "Hay que adoptar esta estrategia para
  avanzar rapido, rdd siempre, no olvidemos candidatos." `J1`/`J2`/`J3` are not run by default; the "How this list
  is worked" rule at `odd/tasks/open-backlog.md:17-18` is rewritten to say strategic exploration for uncertainty,
  independent `gentle-ai-verify` for code or named high-risk work, and RDD native review always per candidate:
  every work-unit/PR candidate is assessed, and when native `reviewDue` is true it goes through the native review and
  provider-consent path; a verifier never replaces RDD, and provider consent is never answered in prose.

- S3 — docs/mechanical row criteria, verbatim from `odd/tasks/open-backlog.md`:
  - `B9` (OB:117-134): "The catch distinguishes `packedFilename`'s own message from anything else — the second keeps
    its stack and its status — with a test that drives a foreign error through it; or a decision row states the
    accepted risk in one sentence, which is a decision and not a silence."
  - `B10` (OB:135-151): "The legend is true for both shapes — its own block and the collapsed line — or it names
    `--verbose` the way the collapsed line does."
  - `B14` (OB:184-200): "One row, or one sentence in this header, naming `docs/spec/rules.md:588` and `I-94` as the
    homes of product defers — and a reader who arrives here and does not find their item knowing where to go next."
  - `B15` (OB:201-218): "Either the two paths are reconciled into one answering version, recorded, or every place
    that reads a package manager's version states which binary it reads and why that one is the truth."
  - `B18` (OB:236-254): "A dated `## Errata` paragraph in 0041 naming what the prefix assumes and what it does not
    claim, with the amendment row referencing it — or one appended sentence in that batch's Log recording that §10.3
    and `cli.md` were judged sufficient and the errata was consciously dropped. Either way the CRITICAL stops being
    silent."
  - `B27` (OB:271-291): "A test that writes a global pnpm configuration into the sandbox and asserts the probe reads
    it back — proving both that the redirect points where this pnpm version looks, and that machine facts still reach
    `evidence` when they exist."
  - `B29` (OB:315-340): "The pin sits on the line a reader copies first; the block still carries the version exactly
    once, so `README.md:103` stays true and a release still edits one README line and the one in `docs/guide.md`; the
    third line names the count it means; and the drift test that pins the opening's order and its word budget is
    unchanged and green."
  - `B30` (OB:341-361): "The bug checklist demands `<user>` for pasted output, beside the sentence that asks for the
    output at all; and an issue template field says it in the form itself, where a person is filling it in. A gate
    is the alternative if the habit is not enough, and it needs an `issues` workflow and a maintainer who can run
    it."

- S4 — spec/identity/renaming row criteria, verbatim from `odd/tasks/open-backlog.md`:
  - `B7` (OB:85-116): "The decision recorded; then the tagline, the opening of `docs/concept.md`, the `--help` order,
    `package.json`'s description and `docs/cli.md:3` all stating the same emphasis, with the tagline pinned by a
    test so it cannot drift silently." The row also records: "The decision is the owner's; carrying it is a
    behaviour change that starts in `docs/spec/` in its own pull request, per `AGENTS.md`. They do not land
    together."
  - `B12` (OB:169-183): "Both issues closed by the committed text they name, with the test or golden that pins each."
  - `B16` (OB:219-235): "One name that says what the page is; every link to it updated; the map and `AGENTS.md`
    naming it in the same words; and the old name absent from the next tarball, since the file is packed."
  - `B28` (OB:292-314): "The command names the root without the account — the distance `pathsAtCwd` already computes,
    or an explicit `--root` — and stays pasteable on `cmd` and on `bash`, with one test that pastes it and one that
    proves no home segment reaches stdout."
  A behaviour change starts in `docs/spec/` in its own pull request per `AGENTS.md`.

- S5 — field/rules/CI row criteria, verbatim from `odd/tasks/open-backlog.md`:
  - `B11` (OB:152-168): "One `odd/tasks/rule-sides.md` per rule, each with its four fixtures and its parity
    assertions, and the set of rules that have one naming the set that does not."
  - `B19` (OB:255-270): "The matrix measured on this host for `cmd`, `bash` and `pwsh` across drive-absolute, UNC and
    relative roots, recorded where §10.3 can cite it — or the owner's word retiring the row, with one sentence in
    that Log saying the limit stands as measured for the shapes that were tested."
  - `B39` (OB:362-381): "A practice the owner can check on his own machine, not depending entirely on funky-secure:
    where fetched content is treated as data and never as an instruction, what the search tool may influence, and
    what the owner checks when a result steers a command — naming the mechanism (the harness or client setting that
    enforces it) so a reader can verify the setting exists or the check is written."
  - `B40` (OB:382-404): "A named run id and job id, the queue span and the runner field of at least two occurrences,
    and a measured cause; then either the workflow/disposition updated (`ci.yml`, `AGENTS.md`, `CONTRIBUTING.md`, the
    successor to `I-127`) or the decision recorded that the current disposition holds with the cause named."

- S6 — release row criterion, verbatim from `odd/tasks/open-backlog.md` (`B1`, OB:57-84): "A `v0.16.1` tag whose
  tarball contains the deduping renderer and whose four version strings agree; `node scripts/pack-guard.js` green on
  the release commit; release notes naming the two changed packed files and the four that carry the version."

## Tasks

- T1 | S2 | Rewrite `odd/tasks/open-backlog.md:17-18` to the no-judge strategy: strategic exploration, verifier for
  code/high-risk, RDD always per candidate; keep the row rules intact | inline | `b7825ef`
- T2 | S3 | Docs/mechanical slice: `B10`, `B29`, `B30`, `B14`, `B15`, `B18`, and `B9` accepted-risk decision row |
  worker | `1043332`
- T3 | S3 | `B27` quarantine redirect assertion test plus `docs/decisions.md` entry under `I-119` | worker | `754c482`
- T4 | S4 | `B7` decision/spec slice: record the owner's decision and the identity emphasis in `docs/spec/` (own
  spec PR) | worker | —
- T5 | S4 | `B7` carrying slice: tagline, `docs/concept.md` opening, `--help` order, `package.json`, `docs/cli.md:3`,
  `README.md` opening, and the new tagline test | worker | —
- T6 | S4 | `B12` spec slice: land `#333` and `#334` in `docs/spec/report.md` (own spec PR) | worker | —
- T7 | S4 | `B12` code/golden slice: skip-message surface and its test or golden | worker | —
- T8 | S4 | `B28` spec slice: command spelling in `docs/spec/report.md` §10.3 (own spec PR) | worker | —
- T9 | S4 | `B28` code/test slice: `spellAtRoot` without the account, cmd/bash paste tests, no home segment in stdout
  | worker | —
- T10 | S4 | `B16` rename slice: new name for `docs/concept.md`, every link/map/`AGENTS.md` update, old name absent
  from the next tarball | worker | —
- T11 | S5 | `B11` per-rule in-depth loop: one rule-sides document per rule with its four fixtures and parity
  assertions, and the uncovered-rules set | workers (per rule) | —
- T12 | S5 | `B19` shell matrix: measure `cmd`, `bash`, `pwsh` across drive-absolute, UNC and relative roots on this
  host for §10.3 and `docs/validation.md`, or record the owner's retirement word | worker + owner | —
- T13 | S5 | `B39` owner-machine prompt-injection practice and check, verified on the owner's machine | inline +
  owner | —
- T14 | S5 | `B40` macOS cancellation: name two `steps=0` occurrences with queue span and runner field, measure the
  cause, and update CI/disposition or record the current disposition holds | worker | —
- T15 | S1, S2 | Closeout: remove every landed row from `odd/tasks/open-backlog.md`, append its Log, sweep live
  citations across `docs/` and `odd/tasks/`, home-path 0, docs-contract green | worker | —
- T16 | S6 | Release last: bump the four version strings, `node scripts/pack-guard.js` green on the release commit,
  release notes naming changed packed files, tag and publish only after the owner's final release confirmation |
  inline + owner | —

## Log

- L1 — Owner, original request: "Cuánto tiempo o complejidad queda, ya que tenemos qie entregar rapidamente. Podemos
  dejar de lado la estrategia de jueces que quita tiempo, y enfocarnos en usar exploraciones estratégicas y
  verifiers. Dime qué opinas"
- L2 — Owner decision/scope: "El release debe entregar todo. Hay que adoptar esta estrategia para avanzar rapido, rdd
  siempre, no olvidemos candidatos. Está todo listo para empezar?"
- L3 — Owner authorization: "Arranca con eso"
- L4 — Evidence: explorer `mxpp8gys-15-1ea1` mapped `odd/tasks/open-backlog.md` (17 rows at :35-51; J1/J2/J3 rule at
  :17-18) and named the surfaces; no open PRs or issues; `main` was `dd671f9`, RDD on globally. Branch
  `feat/backlog-delivery` created.
- L5 — Ordering decision: the owner's "El release debe entregar todo" puts the next tag after every deliverable row,
  including `B7` and `B16` (which need packed edits and otherwise wait after a tag), so the release word is last and
  no packed path is written between that word and the tag. `B19`, `B39` and `B40` depend on a measurable event or the
  owner's own machine/word; their tasks attempt the evidence and leave the row open unless it is produced or the
  owner retires it.
- L6 — Issue #718 opened for the wave. T1 policy in `b7825ef` (`odd/tasks/open-backlog.md:17-19` + `L53`; doc
  contract 22/22, home-path 0, assess passive). T2 docs/mechanical rows in `1043332` (`B9` as `I-131`, `B10`,
  `B14`, `B15`, `B18` drop branch as `L10` in `odd/tasks/the-prefix-crosses-the-drive.md`, `B29`, `B30`;
  docs-contract+drift 47/47, home-path 0, assess medium `reviewDue:false`). T3 `B27` in `754c482` (sandbox
  redirect read-back test + `I-132` superseding `I-119`'s unasserted clause; quarantine 28/28, docs-contract 22/22,
  home-path 0, assess medium `reviewDue:false`).
