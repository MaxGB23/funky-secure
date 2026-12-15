# The open backlog — what is pending, why, and how we would know it is done

The living list the batch documents cannot be: `defect-backlog.md` and `open-task-ledger.md` decided a set of
defects and closed with them, and a feature document that never closes stops being a record. This one is the
opposite object — work that is **not** scheduled, each row carrying what admits it, why it ranks where it does, and
the criterion that closes it. Nothing here is a plan to execute all of it.

## How this list is worked

- **A row is admitted by a measurement, a named experiment, or a decision only the owner can take.** A command and
  its output, a path and a line, or an explicit "this cannot be measured until it runs" — never "it would be nice",
  which is a conversation and belongs in the Log.
- **Every row states a success criterion a reader could check without asking us.** If the criterion is "it feels
  better", the row is not ready.
- **Each batch gets its own `odd/tasks/<feature>.md`**, with numbered specs, a task table and its own Log. This page
  names the batch and points at it; it never carries the specs of a batch in progress.
- **A batch is judged before its first source write** (`J1`), each claim-bearing pull request before it opens
  (`J2`), and the closeout once every task row is done (`J3`). A row leaving this list takes that machinery with it.
- **A row is removed only by landing it or by the owner's word**, and the Log says which. A row that goes quiet is
  still a row.
- **Every row names the pages it would modify or create**, so a batch can be sized before it starts.
- **A batch that changes a rule's detection names the `docs/validation.md` rows it invalidates**, in its own
  document, so the obligation lives with the batch instead of being remembered by everyone.
- **A diagram only when it carries something the prose cannot.** This document has none: its rows are independent
  and a drawing would restate the table in a worse medium. A batch document draws one when a flow, an order or a
  state machine is the thing being argued, never to decorate a list.
- **Evidence carries an age.** Any row that generates a measurement states the commit and the date it was taken and
  the condition that makes it stale, because the failure this repository has already paid for twice is a table that
  nobody can tell is out of date.

## Index

| ID | Pending work | Blocked by | Trigger to act | Batch type |
| --- | --- | --- | --- | --- |
| `B1` | Ship the next release once the accumulated packed changes are worth a number | — | the owner's words, plus a batch worth a number | owner's |
| `B4a` | The field harness: clone at pinned commits, `--only`, and the trigger map | — | a batch that changes a rule's detection | field |
| `B4b` | The generated measurement: both photo classes, byte-identical reruns, a stale-by stamp | `B4a` | with `B4a` | field |
| `B7` | Carry the decided emphasis — auditor first — spec-first, after the tag | `B1` (it edits packed text) | after the tag | owner's |
| `B9` | Revisit `pack-smoke`'s pack-stage catch | — | a defect misreported from it | hardening |
| `B10` | Fix the legend in `docs/guide.md:76` | — | the next `docs/guide.md` touch | docs |
| `B11` | The per-rule in-depth loop, one document per rule | `B4a` | the first rule change after this list | rules |
| `B12` | Land `#333` and `#334`, decided and unexecuted | — | the next `docs/spec/report.md` edit | report |
| `B14` | Point at the product defers, or say this list never carries them | — | the next `docs/spec/rules.md` edit | spec |
| `B15` | Reconcile the two binaries that answer to one `pnpm` name | — | the next measurement that trusts a `--version` | field |
| `B16` | Rename `docs/concept.md` to a name that carries its own meaning | `B1` | after the tag | docs |
| `B18` | Land the `rfcs/0041` errata and its amendment row | — | the next `docs/spec/` or `rfcs/` edit | spec |
| `B19` | The shell matrix: `cd`, `cd /d`, `pushd` and `-C` per shell and root shape | — | the worker returns, or the owner retires it | field |
| `B28` | A remediation command keeps the absolute root, so a capture taken from below it still carries the account | — | the next edit to the command spelling | delivery |
| `B29` | The command block contradicts the page's own doctrine: the line a reader copies first is the only one without a version | — | the next `README.md` edit | docs |
| `B30` | An issue body is where a user pastes their first real terminal, and no gate reads it | — | the next issue-template edit | delivery |
| `B27` | The redirect that isolates the machine configuration is never asserted, so its regression is invisible | — | the next pnpm major bump, or the next quarantine test edit | delivery |
| `B39` | The owner's machine: prompt injection through web search, not depending entirely on funky-secure | — | the next web search the owner runs | owner's |
| `B40` | `test-macos` cancelled in the queue against `timeout-minutes: 30` | — | the next `test-macos` cancellation with `steps=0` | delivery |

**Nothing that writes a packed path lands between the owner's release word and the tag.** `B7` and `B10` still
touch packed files (`README.md`, `docs/guide.md`), so a release either waits for them or enumerates every packed file
it changed.

## B1 — Ship `0.16.1`

**Problem.** The packed set differs from `v0.16.0` in exactly **two** files. `src/lib/render-human.js` (+9/-3) is the
behavioural one — the collapsed skip line that counted findings and called them rules — and `docs/cli.md` (+4/-4) is
the bullet that restates it; both landed in #656, and both are packed (`package.json` `files` lists `docs/cli.md`). `CONTRIBUTING.md`, `.agents/` and
`scripts/` are outside the 83 packed paths, so the flow fixes of the debts batch publish nothing. But a version bump
is not one file: `README.md:22` (`pnpm dlx funky-secure@0.16.0`), `docs/guide.md:265`
(`pnpm add -D funky-secure@0.16.0 --save-exact`) and `skills/funky-secure/SKILL.md:3` (`version: 0.16.0`) all carry
the number, and `tests/docs-contract.test.js:343` refuses a skill file whose frontmatter disagrees with the manifest.
All four are packed.

**Justification.** Every report with two skips of one rule prints `2 rules not verified` and names the same label
twice. The fix is merged and unreleased, which is the one state a release exists to leave.

**Success criterion.** A `v0.16.1` tag whose tarball contains the deduping renderer and whose four version strings
agree; `node scripts/pack-guard.js` green on the release commit; release notes naming the two changed packed files
and the four that carry the version.

**What it cannot promise.** The only real test of a publish is the publish. A wrong one is irreversible for 24 hours
by the registry's own lock, which is what `B3` exists for.

**Trigger.** The owner's words — it is the only row he alone can start.

**Docs.** Modifies `package.json`, `README.md`, `docs/guide.md`, `skills/funky-secure/SKILL.md`; creates the GitHub
Release for `v0.16.1`, whose notes come from the transient `RELEASE_NOTES.md` the release skill defines — the page is
not a path in this tree, so this row names the skill rather than inventing a file. `CHANGELOG.md` does not exist and
this row does not create one.

## B4a — The field harness

**Problem.** `docs/validation.md:34` records the ten clones gone since 2026-12-08 (`ls -d M:/pruebas/real` answers
`No such file or directory`, exit `2`) and `:129` states what restoring one measurement would take. Nothing in the
tree can re-take the photo.

**Justification.** Evidence that cannot be re-run decays into anecdote, and a rule change today cannot say which rows
it invalidated.

**Success criterion.** One command that clones repositories at pinned commits and runs `scan --only <ids>` against
them, plus a **trigger map** — a table from a touched rule or command to the clones and rows it invalidates — plus a
partial mode (`field-round --only <id>`) so a batch runs the slice its diff owes and never the whole set. The map is
the deliverable the owner's "only when required" needs; prose is not a map.

**Measured before it is written.** Taken at `126938a` on 2026-12-15 (the branch tip whose `bin/funky-secure.js` ran;
`src/` is `main`'s at `d455ecd`), stale after the first rule change since that commit: **N = 7** repositories cloned
depth 1 at their pins — the five `docs/validation.md` names among the ten plus `ts-safeql/safeql` and
`cloud-bulldozer/benchmark-operator`; the ten cannot be restored (`repro-steps-indent` has no slug, the rest are
unnamed) — **39.4 s** of cloning and **494 MiB** of disk (`du -sm`, MiB), plus the scans that ran under
`docs/field-loop.md`'s boundary: this host has no container engine, so the host's credentials were reachable and that
limit is recorded; 4 of the 7 carry a pnpm declaration (`t3` pnpm@10.8.0, `primevue` pnpm@9.6.0, `shadcn-ui/ui`
pnpm@10.33.4, `safeql` pnpm@11.4.0) and were named, not scanned, and the other 3 (`yarnpkg/berry`,
`vercel/nextjs-subscription-payments`, `cloud-bulldozer/benchmark-operator`) were scanned in **1.8 s** total (670,
604 and 546 ms, exit 1 each). One full run: **about 41.2 s wall clock and 494 MiB**, pins `berry` `86656ff3…`, `t3`
`4709861f…`, `vercel` `bdd08132…`, `primevue` `9e17144e…`, `shadcn` `e6e247e8…`, `safeql` `d8749d96…`,
`benchmark-operator` `ff7d7afb…` (the older recorded pins were `berry` `8f638c0` and `shadcn` `96da9cc`).

**Trigger.** A batch that changes a rule's detection, read through the map.

**Docs.** Creates the harness under `scripts/`; its header repeats the rule of `docs/field-loop.md`, because the person running it reads the script, and this row does not rewrite the page.

## B4b — The generated measurement

**Problem.** `docs/validation.md` holds two different photos and they age differently: the ten-clone totals table
(`:28`, `:34`, `:69`) and the four-repository `workflow-run-artifact` measurement (`:129`, "None of the four is on
disk", naming the command and the fixture state that would restore it).

**Justification.** A table written by hand is a table nobody can date, and the one measurement whose rule changed is
the one nobody re-ran.

**Success criterion.** The measured section regenerates between markers from `B4a`'s output, with `--only
workflow-run-artifact` covering the four-repository row separately; two runs on the same state produce byte-identical
output; the section states `measured at <commit> on <date>` and the staleness condition — stale after the first rule
change since that commit.

**Trigger.** With `B4a`.

**Docs.** Modifies `docs/validation.md`, the measured section only, plus the pinned commits beside the table.

## B7 — Decide the product's emphasis, then carry it spec-first

**Problem.** The tagline reads "supply-chain auditor and initializer" in `docs/cli.md:3` and in `package.json:4` —
which is what the registry shows — and `start`, "the ordered steps to a first scan", is the first of the seven
commands. The owner's own words put the accent on initialising a project and call the rest optional.

**Justification.** The first sentence a reader meets decides what they believe the tool is for, and three shipped
surfaces disagree with the owner's sentence.

**Success criterion.** The decision recorded; then the tagline, the opening of `docs/concept.md`, the `--help` order,
`package.json`'s description and `docs/cli.md:3` all stating the same emphasis, with the tagline pinned by a test so
it cannot drift silently.

**Decided 2026-12-11 — the auditor is the identity.** The owner chose the audit as what the product *is*, with
initialization as the route in for a repository that is starting. `start` stays the first command, because being the
entry point and being the identity are different things; the tagline stops calling the product an initializer, and
the wording that carries it is part of this row rather than of the batch that recorded the decision. The reasoning
that settled it: the question `docs/concept.md:3` opens with is an audit question; `start` is read-only and writes
nothing; and the four refusals — not an installer, not a network client, not stateful, not a writer except when asked
— make "initializer" a promise of scaffolding the tool does not keep.

**Two rows, not one.** The decision is the owner's; carrying it is a behaviour change that starts in `docs/spec/` in
its own pull request, per `AGENTS.md`. They do not land together.

**Trigger.** The owner's word.

**Docs.** The decision touches `docs/decisions.md`. The carrying PR modifies `src/cli.js:271` (the tagline),
`docs/concept.md:3`, `docs/cli.md:3` (the seven commands and their order), `package.json`'s description and
`README.md`'s opening paragraph — which says something else today — plus `docs/spec/identity.md` if the position is
identity rather than presentation. It **creates** the test that pins the tagline: none exists, and
`grep -rn "supply-chain auditor and initializer" tests/` finds only fixture descriptions.

## B9 — Revisit `pack-smoke`'s pack-stage catch

**Problem.** `catch (error) { fail(error.message); }` turns any error from the pack call into a one-line check
failure without a stack. `I-113` accepted it as pre-existing, because `packedFilename`'s own failures are the case
the catch exists for.

**Justification.** A defect caught there reads as a clean gate failure — the class of bug that hides for months and
then closes a release for the wrong reason.

**Success criterion.** The catch distinguishes `packedFilename`'s own message from anything else — the second keeps
its stack and its status — with a test that drives a foreign error through it; or a decision row states the accepted
risk in one sentence, which is a decision and not a silence.

**Trigger.** A defect ever being misreported from that line.

**Docs.** Modifies `scripts/pack-smoke.js` and `tests/pack-smoke.test.js`; if accepted instead, one row in
`docs/decisions.md` and no code.

## B10 — Fix the legend in `docs/guide.md:76`

**Problem.** "read the reason: it says why and what would verify it" is imprecise for a collapsed skip line, which
hides its reasons behind `--verbose`. Found by `J2` while judging the skip-collapse spec; the record of that batch does
not carry the finding (`grep -n "legend" repository-debts-closeout.md` finds nothing), so it is recorded here rather
than cited there.

**Justification.** A legend that points at text which is not printed sends the reader to the wrong place, in the page
written for the reader who needs the legend most.

**Success criterion.** The legend is true for both shapes — its own block and the collapsed line — or it names
`--verbose` the way the collapsed line does.

**Trigger.** The next `docs/guide.md` touch; the file is packed, so the release rule applies.

**Docs.** Modifies `docs/guide.md`, its legend line only.

## B11 — The per-rule in-depth loop

**Problem.** `odd/tasks/post-release-debt.md` defers it explicitly — "each rule's four sides — fails, passes, skips for
want of a fact, off by policy — with its own fixture, its own parity check and the truth of its remediation… its own
feature with its own document, one task per rule" — "until this batch lands". The batch landed (`9bcb48b`). Nothing
else carries it; `B4a` measures repositories, not rules.

**Justification.** A rule that has only been seen failing is half-tested, and the half nobody wrote is the one a
release changes.

**Success criterion.** One `odd/tasks/rule-sides.md` per rule, each with its four fixtures and its parity assertions,
and the set of rules that have one naming the set that does not.

**Trigger.** The first rule change after this list.

**Docs.** Creates one document per rule under `odd/tasks/`; modifies `docs/testing.md` if the admission tests move.

## B12 — Land `#333` and `#334`

**Problem.** `odd/tasks/post-release-debt.md:216-217`: "Two of `T5b`'s findings carry a recorded decision and no commit
yet: **#333**, whose cure is a paragraph in the report spec, and **#334**, whose cure is the skip message naming the
exclusion." `docs/validation.md:237` still records `#333` as the open cure for the unserialized `quarantine` pass.

**Justification.** This is the exact class the page exists for: decided, unexecuted, and forgotten the moment a batch
closed.

**Success criterion.** Both issues closed by the committed text they name, with the test or golden that pins each.

**Trigger.** The next `docs/spec/report.md` edit.

**Docs.** Modifies `docs/spec/report.md` and the skip-message surface in `src/rules/`, plus the golden it renders.

## B14 — Point at the product defers

**Problem.** `docs/spec/rules.md:588` is "What is still deferred, in the order of expected value" — six rules, with
`hook-drift` "out of every release until a decision admits it" — and `docs/decisions.md` `I-94` closes with an
un-taken decision about whether the report becomes cwd-dependent. A living list that carries only maintainer chores
would be a fiction about scope.

**Justification.** Either this page is the single place a pending thing can be found, or it must say plainly which
pendings live elsewhere and where.

**Success criterion.** One row, or one sentence in this header, naming `docs/spec/rules.md:588` and `I-94` as the
homes of product defers — and a reader who arrives here and does not find their item knowing where to go next.

**Trigger.** The next `docs/spec/rules.md` edit.

**Docs.** Modifies this page, or `docs/spec/rules.md` if a decision admits a rule.

## B15 — Two binaries answer to one name

**Problem.** `odd/tasks/release-0.16.0-batch.md:242-244` records it and leaves it unfixed: inside a fixture,
`pnpm patch-commit` reports `v12.23.0` while `pnpm --version` on the PATH says `12.3.4`, so two binaries answer to one
name depending on where the call is made.

**Justification.** Every measurement in this repository trusts a version string. One that depends on the directory it
was called from is a measurement that can be wrong without failing — the same class as the dated photo, one layer
down.

**Success criterion.** Either the two paths are reconciled into one answering version, recorded, or every place that
reads a package manager's version states which binary it reads and why that one is the truth.

**Trigger.** The next measurement that trusts a `--version` string; `B4a` is one.

**Docs.** Modifies `docs/validation.md` if its rows name a manager version, and `docs/field-loop.md` if the recipe must
say which binary to trust.

## B16 — Rename `docs/concept.md`

**Problem.** "Concept" is a weak retrieval cue: a reader looking for the philosophy types *philosophy*, *position* or
*principles*, and the page is reachable today only by someone who already knows it is there. The pointers landed with the
philosophy batch; the name remains.

**Justification.** A name is the first pointer, and this one does not carry its own meaning.

**Success criterion.** One name that says what the page is; every link to it updated; the map and `AGENTS.md` naming it
in the same words; and the old name absent from the next tarball, since the file is packed.

**Trigger.** After `B1`. Packed-path churn is cheapest immediately after a tag, and a rename inside the release window
would make the notes describe a move nobody asked for.

**Docs.** Creates the new page and removes the old one; modifies every page that links it (`README.md` twice,
`CONTRIBUTING.md`, `docs/README.md`, `AGENTS.md`) and `package.json`'s `files` list if the path is named there.

## B18 — Land the `rfcs/0041` errata and its amendment row

**Problem.** `odd/tasks/the-prefix-crosses-the-drive.md` `T4` names two items that never landed, and its own closeout
(`L8`, 2026-12-11) records it as that batch's CRITICAL: `rfcs/0041-the-report-says-where-it-runs/rfc.md` carries exactly
one errata — the 96-column one of the earlier #518 work — and says nothing about a shell that can reach the
repository's volume; `docs/spec/README.md:120`, the 0041 amendment row, was never edited for it.

**Justification.** `docs/spec/report.md:307`, `docs/cli.md:82` and `docs/validation.md:105` land S8 in three of its four
places, and the fourth is the record the limit came from. A reader who follows the citation lands on a page that does
not say it.

**Success criterion.** A dated `## Errata` paragraph in 0041 naming what the prefix assumes and what it does not claim,
with the amendment row referencing it — or one appended sentence in that batch's Log recording that §10.3 and `cli.md`
were judged sufficient and the errata was consciously dropped. Either way the CRITICAL stops being silent.

**Trigger.** The next `docs/spec/` or `rfcs/` edit.

**Docs.** Modifies `rfcs/0041-the-report-says-where-it-runs/rfc.md` and `docs/spec/README.md`; or the batch Log only.

## B19 — The shell matrix

**Problem.** `odd/tasks/the-prefix-crosses-the-drive.md` `T5` waited on a measurement worker that never returned, and no
matrix of `cd`, `cd /d`, `pushd` and `-C` per shell and root shape exists anywhere in the tree — at `82f14cc`, `pushd` appears only in that document. The same closeout records it as that batch's MAJOR: open, and owned by nothing.

**Justification.** The prefix rule §10.3 states depends on which shell resolves it and from which drive; the four forms
were named as needing measurement, and an unmeasured claim in a normative page is the kind this repository pins.

**Success criterion.** The matrix measured on this host for `cmd`, `bash` and `pwsh` across drive-absolute, UNC and
relative roots, recorded where §10.3 can cite it — or the owner's word retiring the row, with one sentence in that Log
saying the limit stands as measured for the shapes that were tested.

**Trigger.** The measurement worker returns, or the owner retires it.

**Docs.** Modifies `docs/spec/report.md` §10.3 and `docs/validation.md`; creates nothing else.

## B27 — The redirect that isolates the machine is itself untested

**Problem.** `tests/rules/quarantine.test.js` now points `LOCALAPPDATA`, `XDG_CONFIG_HOME` and `APPDATA` at one
empty directory, so a machine that sets a release-age policy outside the project stops leaking into the fixtures.
Nothing asserts that the redirect works. Delete those three lines and CI stays green, because the CI machine has
no such file; on a developer machine the two tests go red again, three commits later, with no clue pointing here.

**Justification.** A fixture that silently depends on nothing is the same defect as one that silently depends on
the machine, only quieter. The fix was made because a leak was measured; the guard should be a measurement too.

**Success criterion.** A test that writes a global pnpm configuration into the sandbox and asserts the probe reads
it back — proving both that the redirect points where this pnpm version looks, and that machine facts still reach
`evidence` when they exist.

**Cost, honestly.** The file pnpm reads is `config.yaml` in 12 and `rc` in 11, and CI answers with 11, so the test
must either branch on the major or assert the pair; that branch is the work, not the writing.

**Trigger.** The next pnpm major bump, or the next edit to `tests/rules/quarantine.test.js`.

**Docs.** Modifies `tests/rules/quarantine.test.js`; records the answer in `docs/decisions.md` under `I-119`.

## B28 — A remediation command carries the absolute root

**Problem.** `spellAtRoot` prints `(cd "<root>" && pnpm install)` with the absolute root, because a relative
spelling after a grouped `cd` resolves one level above it and never runs. When the repository sits under the
home directory — the common case on a developer machine — that line carries the account, in the default report
and behind `--verbose` alike, and it is the one line whose purpose is to be pasted.

**Justification.** Every other surface now substitutes `<user>` (`B23`). This one cannot: a placeholder inside a
command is not a command. The batch that closed the account everywhere declared this surface and excluded it by
name from its acceptance test, rather than leaving a silence that reads as an oversight.

**Success criterion.** The command names the root without the account — the distance `pathsAtCwd` already
computes, or an explicit `--root` — and stays pasteable on `cmd` and on `bash`, with one test that pastes it and
one that proves no home segment reaches stdout.

**Cost, honestly.** Small code, real risk: the absolute spelling is idempotent and the relative one is not, which
is why it was chosen. The change has to prove both shells and both root shapes, or it trades a leak for a command
that silently runs in the wrong directory.

**Trigger.** The next edit to the command spelling, or the owner's word.

**Docs.** Modifies `src/lib/render-human.js` (`spellAtRoot`), `tests/report.test.js`, `docs/spec/report.md` 10.3.

## B29 — The command block says three things about the version and the count

**Problem.** Three lines, three stories. `npx funky-secure start` carries no version and is the line a reader
copies first; `pnpm dlx funky-secure@0.16.0 start` carries the pin although it is the secondary spelling, the one
for a reader who is already on pnpm; and `npx funky-secure scan --preset starter` says "the same rules as
findings" where the preset runs **six** of thirteen — the same six `start` used, which is the reason the line
exists at all.

**Justification.** The page states its own doctrine thirty lines below: "For anything repeatable — CI, a gate, a
script — pin it, exactly as the tool asks of the repositories it audits" (`README.md:106-107`). The reader meets
the unpinned command before the sentence that argues against unpinned commands, and an auditor's version decides
which rules it ran. The count matters for the same reason: "the same rules" invites a reader to expect thirteen and
then to distrust the tool when six appear.

**Success criterion.** The pin sits on the line a reader copies first; the block still carries the version exactly
once, so `README.md:103` stays true and a release still edits one README line and the one in `docs/guide.md`; the
third line names the count it means; and the drift test that pins the opening's order and its word budget is
unchanged and green.

**Cost, honestly.** Minutes, and one thing to get right: moving the pin means the `pnpm` line must say "the same
command, at the same version" or its reader loses the number. That is a word more, not a fact more.

**Trigger.** The next `README.md` edit.

**Docs.** Modifies `README.md` (packed); the drift test already pins the order.

## B30 — The issue body is the one surface nothing reads

**Problem.** `CONTRIBUTING.md`'s bug checklist asks for "the exact command, its full output, and the exit code" —
so the canonical first paste of a real terminal, with the user's own account in it, is an issue body. No workflow
reads it, and `B25` covers the pull request body, the title and the commit messages, not this.

**Justification.** It is the surface a stranger reaches first and the one the project cannot edit for them. It is
also editable in place, which is the difference that makes a gate less useful here than a habit: a maintainer can
fix an issue in one click, and the checklist is where the habit is written.

**Success criterion.** The bug checklist demands `<user>` for pasted output, beside the sentence that asks for the
output at all; and an issue template field says it in the form itself, where a person is filling it in. A gate is
the alternative if the habit is not enough, and it needs an `issues` workflow and a maintainer who can run it.

**Cost, honestly.** Minutes for the template and the checklist; a gate over every issue is a workflow, a token and
a bot comment, which is a different product decision.

**Trigger.** The next edit to the issue templates, or the next issue that pastes a real path.

**Docs.** Modifies `.github/ISSUE_TEMPLATE/bug_report.yml` and `CONTRIBUTING.md`.

## B39 — The owner's machine against prompt injection through web search

**Problem.** The owner uses a web search tool to stay current, and every page it returns was written by someone
else: content that can carry instructions addressed at the agent reading it. `B35` closed that boundary for the
funky-secure field loop only; the searches happen in the owner's general work, so the protection must not depend
entirely on funky-secure.

**Justification.** The owner's words: "cómo me protejo de posibles prompt injections al usar la tool de busqueda
web, eso dejalo anotado en backlog, es en general para mi maquina sin depender al 100 de funky secure". The rule
`B35` wrote is the field loop's, not the host's.

**Success criterion.** A practice the owner can check on his own machine, not depending entirely on funky-secure: where fetched
content is treated as data and never as an instruction, what the search tool may influence, and what the owner
checks when a result steers a command — naming the mechanism (the harness or client setting that enforces it) so a
reader can verify the setting exists or the check is written.

**Trigger.** The next web search the owner runs, or the next change to the owner's agent configuration.

**Docs.** Outside this repository — the owner's machine and agent configuration; this list only carries the row.

## B40 — The macOS leg is cancelled in the queue against a thirty-minute ceiling

**Problem.** Run `49652715497` (`d455ecd`, push to `main`, 2026-12-15T21:33Z) failed only on `test-macos (macos-26 arm64,
node 24)`: conclusion `cancelled`, created 21:33:01Z and completed 21:48:03Z (15m02s = 902 s), `steps=0`, `runner=none` —
the job never got a runner, against `timeout-minutes: 30` (`ci.yml:68`). It is the only non-success among the last 40
`ci` runs, and the owner reports the failure recurring: «el ci de macos sigue fallando por timeout, eso hay que
resolverlo cuando toque, para no distraernos, ultimamente sucede esto».

**Justification.** `B36` sized the 30-minute ceiling on a measured 606 s queue plus 52 s run (`I-127`), and `AGENTS.md`
carries the disposition: a `cancelled`-with-no-step leg is not green, `wait-for-ci` answers `2`, one full re-run per
commit, a second cancellation is a human decision. A cancellation at 902 s with the runner still absent is the same
shape the two `B36` cancellations measured (902 s against `timeout-minutes: 15`), so the ceiling was not the cause; the
cause of a queued macOS job being cancelled at about 15 minutes is unmeasured.

**Success criterion.** A named run id and job id, the queue span and the runner field of at least two occurrences, and a
measured cause; then either the workflow/disposition updated (`ci.yml`, `AGENTS.md`, `CONTRIBUTING.md`, the successor to
`I-127`) or the decision recorded that the current disposition holds with the cause named.

**Trigger.** The next `test-macos` cancellation with `steps=0`.

**Docs.** `AGENTS.md` (the cancelled-no-step paragraph), `docs/decisions.md` (the successor to `I-127` or an errata),
`CONTRIBUTING.md`, and `ci.yml`'s comment if the cause is a setting.

## Waiting on the owner

- `B1` — the release, and only he can start it. On 2026-12-11 he chose **not yet**: the batch that would have
  shipped `0.16.1` moved 177 bytes, so a version is worth cutting when the set is worth a number, not when a file moved.
- **The escalated lineages** — `odd/tasks/the-prefix-crosses-the-drive.md:143-149` records provider-authority work that
  "no agent may clear" (the phrase is `odd/tasks/post-release-debt.md:4`); `L9` re-read the native state on 2026-12-11
  and found **five** entries carrying state `escalated`, not the two the record names: `review-dfb9b75f4dfc1b19`
  (status `superseded`), `review-640d5f082edbc13e` (status `recovered`), `review-be60ea5646d0c7df` (escalated again
  after its successor burned), `review-d0d20c0eca69eb78` and `review-106c77551b04a4ad` — the last two owned by no row.
  They are inert while no review of their target is due; `reclaim` is refused by construction and `repair --preflight`
  answers `unsupported`; only a maintainer-authorized `recover` or `abandon` clears them, and both are owner-only. The two **active** ones are owner-only for the same reason:
  `review-4bde784c5bbb85fe` (`correction_required`) and `review-d7a91b78bd760d01` (`reviewing` with no
  lens results at all), and no batch can absorb them either.

## Deferred, and not settled

- **The mutation campaign** — deferred by `open-task-ledger.md` `S7`, not decided against. `docs/validation.md`
  records why it is live: two of the five surviving mutation findings are "held by exactly one test each… a mutation
  one test holds dies with the next refactor of that test."

## Settled, and not coming back

- **The portfolio** — out of every batch by the owner's standing rule.
- **The 183 older merged branches** — the owner's word was "LAS VIEJAS SE QUEDAN"; only a batch's own branches are
  pruned when they merge. (`repository-debts-closeout.md` `L17` carries the count as an erratum: `187 - 4`.)
- **`docs/validation.md`'s clone rows** — a dated photo since 2026-12-08, declared as one; `B4b` replaces it.
- **Seven claims in `repository-debts-closeout.md` `L15`** are `UNVERIFIED` by nature — wall-clock timings,
  pre-change outputs nobody re-ran, and facade metadata the tree cannot hold. They will never become checkable, and
  that is recorded rather than pending.

## Log

- L1 — the owner's request, verbatim:

  > Crea un mega doc de pendientes, ya que tenemos Varios y debemosndocumentarlos para no olvidarlos, ya que
  > iremos implementando en lotes, odd dedicados para no abrumarnos de lanzar todo de golpe, requiere revisiones,
  > jueces, planes, afirmaciones, etc. Todo a su tiempo.

  and, in the same message, what he wants automated and when:

  > eso de Clonar repos a un commit es increíble, automatiza todo, tener un flujo bien pensado únicamente cuando
  > sea requerido, cuando una feature toque cierto comando o funcioalidad para no correr todo, es carisimo, ademas
  > de estrategia para no clonar malware, somo anti supply chain e infectarnos sería el colmo.

- L2 — the list's first state, written the day the debts batch closed: ten rows.
- L3 — corrected before the first commit, on the owner's word: every row gained problem, justification, success
  criterion, trigger and the pages it touches, because a row without a checkable criterion can only be forgotten.
- L4 — two rules added on his word: a diagram only where it carries what prose cannot, and every row naming the
  documents it modifies or creates.
- L5 — rewritten after the first blind judge, who was right on every load-bearing count: a version bump touches four
  packed files, not one (`README.md:22`, `docs/guide.md:265`, `skills/funky-secure/SKILL.md:3`, and the manifest the
  contract test binds them to); `scan` already runs `pnpm config list --json` **inside** the scanned repository
  (`src/lib/probes.js:17`), so the clone rule has one exception and it is shipped; `B5` could not land first with an
  acceptance criterion that needed `B4a`'s code; `B4` was three batches under one ID and is now `B4a`/`B4b`; the
  mutation campaign was misfiled as settled when `open-task-ledger.md` defers it. Four rows were missing and are now
  here: the per-rule loop (`B11`), `#333`/`#334` decided and unexecuted (`B12`), a `J3` recorded as pending in a
  closed record (`B13`), and the product defers of `docs/spec/rules.md:588` (`B14`). The index also gained a
  `Blocked by` column, because the interaction that bites — a release shipping before its own gate is proven — was
  left in prose.
- L6 — rewritten again after the second judge, whose CRITICAL was a measurement error of mine: `docs/cli.md` is packed
  (`package.json` `files`) and changed +4/-4 in #656, so a version bump carries **two** changed packed files, not one —
  the first draft had excluded `docs/` while measuring and reported the consequence as a fact. Three more were his and
  all true: `B2` claimed an experiment had never run when `I-69` (`docs/decisions.md:114`) measured
  `npm stage publish` running `prepublishOnly` at `v0.10.2`, so the row now asks what is actually unpinned — the same
  behaviour on the npm of today; `B6` said no README pointer existed when `README.md:51` and `:218` both link the page;
  and `B7` described editing a tagline in `README.md`, which does not carry one, and a test that pins it, which does
  not exist. `B3` also narrowed: `docs/delivery.md` §17.2 already holds the immutability and the measured recovery, so
  the gap is the ordered procedure and nothing else. `B15` is new — the `pnpm` drift recorded and never fixed in
  `release-0.16.0-batch.md:242`, which corrupts measurements rather than features.
- L7 — decided by the owner on 2026-12-11, after asking whether the philosophy page had been easy to find: **the cheap
  fix, not the rename**. `B6` is now the three pointers and says so; `B16` carries the rename and is blocked by `B1`,
  because a packed path should not move inside the release window and the old name leaving the tarball is cheapest
  right after a tag. He also supplied the reason the pointer is structural and not cosmetic, verbatim: whenever a
  decision is taken for an issue or a pull request the question is whether it goes against the philosophy, and a
  delegate given permission to decide must reason from it instead of asking at every step — consulting him only when
  the case is unclear, when the answer could change the project's direction, or when it is critical. That rule is
  `B17`, and it lands with `B6` because the pointer and the rule are one edit apart.
- L8 — `B6`, `B8` and `B17` left this list on 2026-12-11, landed as one documentation batch
  (`odd/tasks/philosophy-and-delegation.md`): the philosophy gained a row in the map, a line in `AGENTS.md` and a
  pointer in `README.md` that calls it the product's position; `CONTRIBUTING.md` gained the judges' paragraph the
  repository had been running without; and the rule a delegate reasons from names the standard, the four asks, and the
  sentence that keeps "not critical" from becoming licence to break the contract. `B7` was decided the same day and
  stays on this list: the auditor is the identity, the wording moves after the tag.
- L9 — `B13` left this list on 2026-12-11, discharged rather than dropped: the audit it promised ran and answered
  `1 CRITICAL, 1 MAJOR, 2 MINOR` against `the-prefix-crosses-the-drive.md`, whose `J3` cell now reads `done — T4 short
  of two items, T5 open` and whose Log carries the verdict the judge wrote. The two orphans it found are `B18` (the
  `rfcs/0041` errata and its amendment row — the CRITICAL) and `B19` (the shell matrix — the MAJOR), so nothing it
  uncovered is owned by nobody any more.
- L10 — two facts recorded on 2026-12-11: the first from the owner's own words, the second from the audit
  `L9` records. **The release waits**: he chose to accumulate
  packed changes until the set is worth a number, so `B1` is no longer triggered by his word alone — the batch that would
  have shipped `0.16.1` moved 177 bytes, and a version is not worth cutting because a file moved. **The lineages are
  inert, not pending**: a read-only audit of the native state (`the-prefix-crosses-the-drive.md` `L9`) recovered both
  ids — `review-dfb9b75f4dfc1b19` is superseded by an escalated successor, `review-be60ea5646d0c7df` escalated again
  after its successor burned — and found `reclaim` refusing an entry that held authority, `repair --preflight` answering
  `unsupported`, and only a maintainer-authorized `recover` or `abandon` able to clear them. Nothing was disabled: `rdd`
  still reads `on`, because a gate that catches real defects is the last thing this repository should switch off to tidy
  a record.
- L11 — the owner's words, 2026-12-11: "Hubo cambios en el readme del repo principal? Veo que se añadió la linea de
  filosofia de concept.md, y lo qie queremos es que haya poco contenido al inicio, para que la imagen aparezca antes,
  esto es el enganche a los users, es lo mas llamativo". The line was `4f6a22b` (#663), and the complaint is about
  position rather than content: the image now sits at `README.md:11` and the pointer after it. `B7` inherits the rule —
  the opening is the hook, the prose is context.
- L12 — the owner's words, 2026-12-11: "El readme aun no me convence, revisa la version de npm, es la ultima publicada,
  los comandos y luego imagen creo que era mejor, te introduce mejor. Ademas no sé si agregar en ese lugar la filosofia,
  debemos ser concisos para no inundar el readme, y con posicion estrategica, cuando acabes tus pendientes, delega un
  subagente a que revise el readme y te de opiniones". It narrows `L11`: the picture belongs after the runnable example,
  not before it, and the opening stays short. `B7` carries both, and the README review is delegated once this batch
  closes.

- L13 — `B2` and `B3` landed in the `delivery-truth` batch (commits `fa9c3d7`, `1ae778b`, `a65aed6`,
  `955d8ec`): `prepublishOnly` was measured running under `npm stage publish` on both npms, `ignore-scripts=true`
  was measured skipping it in one second with exit 0, and the cure went where it can fail — `pack-smoke` refuses a
  dry run in one line, and `stage-report` refuses a report that carries no gate output. The prose carries what the
  tree never named: `npm deprecate` and `npm stage reject`. `B7` stays blocked: its block is the release-window rule
  and `L8` decided the wording moves after the tag, so whether it unblocks is the owner's answer, not a batch's.
- L14 — the owner's words, 2026-12-11: "Mi user no es critico, es mi usuario [redacted], lo tengo oculto por esto, pero si son
  necesarias todas las medidas que dices. Añadelo al backlog para no distraernos, tenemos este y lo del readme y
  juez, son dos hallazgos nuevos que se ejecutaran despues". `B21` and `B22` are those two findings: the account
  name measured at 20 occurrences with six inside `v0.16.0`'s tarball, and the README opening that `L11` and
  `L12` keep rejecting. Neither is scheduled, and each names the sentence that closes it.
- L15 — `J3` found that `B21` quoted the batch's own count, and the correction is a second measurement rather than
  an edit of the first: 18 across 6 files at `6e05d1d`, 19 across 7 on `main` at `a8e1b2d`, 20 across 8 at
  `1a23622`. It also found `L13` claiming the tree "never named" `npm stage reject`, which is false — it was named
  twice before this batch — and that `L13` and `L4` named four commits of eight. The corrections live here and in
  `L6` of the batch document; the lines they correct are left as they were written, because a record that edits
  itself cannot be cited.
- L16 — the owner's ruling, 2026-12-11, on the one Log line that carried his account name: "esto no tiene sentido,
  debes reemplazar la palabra por 'mi user' o algo así, esto sigue llegando a upstream. Aunque sea odd, mis palabras
  se deben corregir tambien, es entendible 'mi user' u otra cosa, no hay que ser tan detallados ni estrictos en algo
  sensible de un user real de windows". `L14` now reads `mi usuario [redacted]`, and this entry is the override it
  needs: the append-only rule yielded once, for one word, inside the owner's own quotation, by his instruction and
  visibly. It also answers the doctrine `L15` wrote — that a record which edits itself cannot be cited — by making
  this entry the citation: `L14` is cited through `L16` from here, which is why the spot is marked rather than silently
  clean. Every other occurrence in the tree became `<user>`, and `runneradmin` — a real captured account the first
  allowlist would have blessed — its `Users` position became `<user>`; its bare mentions, with no `Users` in front, remain and are the gate's
  declared blind spots.
- L17 — `B21` landed in the `home-path-hygiene` batch: `0234df7` the redaction (merged as `fdd9adc`, #670), and
  `39982a2` the gate with its allowlist in `docs/testing.md`, `.gitattributes`' false binary sentence, the
  `CONTRIBUTING.md` row and `I-118`; `7eab1a7` the mutation record in `docs/validation.md`; `238f55e` `B23`'s
  admission; `5cceeaf` the red path the first version of the gate never exercised (merged as `088bf31`, #671). The
  account-name search returns nothing, and the gate is green over 376 text files with 2 binaries skipped, against the
  eight placeholders it accepts. The artifact grew about 6 B, which corrects this row's own "shrinks". Two numbers in
  it were edited in place before the merge rather than superseded — the commit count, from 14 to the measured 17, and
  the placeholder list — and this entry is where they are marked, which is the form `L15` asked for and this batch
  failed to follow twice.
- L18 — the owner's question, 2026-12-11: "donde se atrapa esto, antes de un push, commit, ci. Deberíamos dar soporte
  para cualquier manera que pudiera colar un user? suelo usar windows y linux en varias distros, macos no pero está
  bien que cualquier contribuidor tenga su seguridad." The answer, measured: the gate is a test, so it runs in CI and
  in `prepublishOnly`, and nowhere earlier — there is no hook. `B24`, `B25` and `B26` are the work that answer orders:
  the renderer first (`B23`, the only one that prevents rather than catches), then the vectors no gate can see
  (`B25`), then the spellings (`B24`), then the moment (`B26`). What no gate closes — a log, a screenshot, the
  history, `v0.16.0`'s immutable tarball — stays declared rather than promised away.
- L19 — `B22` landed, 2026-12-11, in #673 (`dd57120`) — closed by landing, per this page's rule, and the commits
  are named here: `70f5ac3` (the fixture owns the machine) and `7853407` (the opening, amended once to correct its
  own arithmetic). A delegated review returned three openings; the owner chose the first and refused to cut a badge:
  "no quitamos badges", adding that `What you get` must not carry the text moved down. Measured before writing:
  the opening held 163 words of prose around the diagram (87 + 25 + 51) and **112 were deleted rather than moved**,
  because four of the five sentences already existed as bullets of `What you get` and as the `start` row of the
  commands table, and the fifth differed by four words. The other 51 sit below the picture. The catalog size moved
  to the bullet that already stated it, so the drift gate still reads exactly one numbered mention. Two judges then
  found what the batch had wrong: the prose budget ignored every fenced region (a paragraph in a ```text fence
  escaped it), it stopped at the picture (300 words after it were invisible), it pinned the block's language (```sh
  to ```bash was a false red), and the commit message counted 138 words where the diff carried 163. All four are
  fixed and mutation-checked. Two things stay declared: the redirect is unasserted (`B27`) and the fixtures stopped
  being red on a machine that sets a release-age exclusion outside the project (`I-119`).
- L20 — `B23` landed, 2026-12-11, in #677 (`1773623`, the rule) and the pull request that carries this line. The
  batch closed seven surfaces, not the four the plan first named: a plan item's reason line and a refusal joined
  the finding location, the target fact, the plan list, the apply line and a migration's removal line, and both
  were found by a judge after the code existed. Two judges read the plan before any code and broke it; two read
  the code and one withheld approval twice, once for a home segment containing a space and once for a reason line
  that printed the path raw. Every finding is fixed and mutation-checked. `B28` carries the one surface this batch
  declares rather than fixes: a remediation command keeps its absolute root, because a placeholder inside a
  command is not a command.
- L21 — `L20` says the batch landed "in #677 and the pull request that carries this line". The second half is
  false: `#677` carried the rule, and the code landed directly on `main` (`dc13636`) with no pull request, because
  the tree was returned to `main` after the spec merged and the branch for the code was never created. The review
  did happen — four judge rounds, one withholding approval twice — but the policy gate and the diff artifact did
  not, and the rule that was skipped is the one this repository writes down. Corrected here rather than rewritten,
  because the Log is append-only and an entry that edits itself cannot be cited.
- L22 — the owner's question, 2026-12-12: "el readme en el comando de start aparece normal en npx, pero en pnpm
  sale la version exacta, esto debe ser así?" and then "el comando de scan starter, aunque creo que el comando
  start ya trae un scan si no mal recuerdo, aunque no sé el preset starter qué haga". Measured: `start` does scan
  (`src/commands/start.js` calls `collectScan`) but prints a numbered plan, and its **last step is literally**
  `funky-secure scan --preset starter`; `starter` runs six rules at their baseline severity and turns every other
  catalog rule off (`src/lib/policy.js`, `PRESET_SEVERITY`). The pin is deliberate — `README.md:103` keeps one
  editable place for a release — but it landed on the secondary line. `B29` records both, with the split that
  keeps one edit: pin the line a reader copies first, and name the count the preset actually runs.
- L23 — `B25` and `B26` were written from `L18`, and the batch that carries them found the family larger than the
  two rows said: the pull request title (GitHub writes it into the merge commit message), the reviewer's comment,
  the release note, a direct push to `main`, and the issue body. The first four are now covered or declared; the
  issue body is `B30`, because it is the one a stranger writes and a maintainer can edit in place, which makes a
  checklist a better mechanism than a workflow.
- L24 — `B25` and `B26` landed, 2026-12-12: `#680` (`49ecac2`, the gate) and the pull request that carries this
  line (the hook). One scanner now serves four readers — the tree gate, the pull request policy (body and title),
  the message check and the pre-commit hook — and the hook judges the **index**, because a staged blob cleaned
  afterwards would commit the leak through a green hook. Two judges broke the first plan and two broke the code:
  an unpinnable message check over a range the checkout could not see, a hook git would have skipped on POSIX, a
  CRLF line ending that silently accepted the paste the rule refuses, and an exit code nothing asserted. The issue
  body is `B30`, and the family is enumerated in `odd/tasks/what-no-gate-sees.md` so the next reader knows what was
  waived on purpose.
- L25 — `B25` and `B26` landed and the review approved: `#680` (`49ecac2`, the gate) and `#682` (`26f3b08`, the hook
  and its correction). The refuter found a BLOCKER the branch shipped — the staged scanner assumed `git grep`'s
  format and dropped what it could not parse, a green hook over the leak — and the correction pins the shape on the
  command line and refuses an answer it cannot read. Getting there cost a provider detour worth recording: the
  correction-plan slot was rejected with the binding the state itself published until `managed_assets_outdated` was
  found and `gentle-ai sync` run; the plan then entered through the provider verb, and `gentle_review_run` resumed
  the lineage through validation and acknowledgement. The seven advisories the validator left are `B31`, where the
  CRLF false negative is a defect and the rest is record-keeping.

- L26 — `B31` landed, 2026-12-13 (UTC): the pull request that carries this line, whose two commits are
  `fix(b31): read a line terminator as a terminator, not as content` and `docs(b31): the count a landing defines,
  and the row that owns the -z switch`. `L24` said "landed, 2026-12-12" with no offset, so a reader in UTC dated the
  landing a day early: `#680` merged `2026-12-13T02:23:35Z`, `#682` `2026-12-13T04:45:12Z`, the commits authored
  `2026-12-12T20:23:35-06:00` .. `2026-12-12T22:18:07-06:00`; each value is one `gh pr view <n> --json mergedAt` or
  one `git log -1 --format=%cI <sha>`. Three judge rounds refuted the plan 33 times and never the change: the
  trigger was a CRLF blob `.gitattributes:4` never stages, the fixture named a host no CI leg is, the count was
  pinned to a commit that did not exist yet, and the gate's own fix was untestable where it was placed. What
  landed: one terminator stripped in `parseGrep`, the same rule as a pure `scanText` the tree gate calls, a
  `PATH`-free no-node fixture, and four sentences about what each reader imports. It closes `#684`, and the seven
  findings the validator left — `R4-001` (the CRLF false negative), `R2-004` (the count), `R2-002` (the import
  sentences), `R2-001` (the colon limitation), `R2-003` (this date), `R3-002` and `R4-002` (the fixture and its
  probe) — are recorded here because the row that defined them left the table on landing. `B32` owns the `-z` switch that
  would remove the colon limitation.

- L27 — `B31` was merged red on `2026-12-13`: `#685` (`89598a3`) carries a `test-macos` failure, and the merge
  went through because two things answered wrong. The parent's own gate printed `no-ok=3` and merged anyway; and
  `scripts/wait-for-ci.js` had reported `passed` from the `drift` run of the same commit while the `ci` run was
  red (`B33`). The macos leg itself is a third correction of one fixture: `GIT_INDEX_FILE` at junk, at a
  directory, and under a regular file are hard failures on Windows and Linux and a silent empty index on macOS, and
  `GIT_DIR` at a directory answers "not a git repository" on Windows while macOS exited 1 with nothing on stderr.
  No fixture built from git's behaviour is portable, so `run()` now takes the reader and the case injects a
  refusal: the subject was always the refusal, never git. Fixed forward rather than rewritten, because the merge
  is public and the branch is the record.

- L28 — `B24` landed, 2026-12-13: the gate learns the two families that carry a name and decides the three that do
  not. The row is gone from the table and this section goes with it. **The plan took two `PAIR` rounds and the
  first one refuted its own pattern.** The tilde class inherited from `Users` admits digits, and the judges measured
  it: 32 offences across 29 tracked lines (`~5.9.2`, `~400`, `~1m42s`). The cure is the rule the row called hard,
  answered in one sentence — a name after `~` starts with a letter — and measured again: 0 offences over 386 tracked
  text files, and not one tilde capture in the tree. The same round found the tree count itself was an
  artifact: `git grep -e '/home/'` on Git Bash answers 0 over a tree of ten, because MSYS rewrites an argument
  shaped like a POSIX path. Every tree claim in this batch is now a pattern run over `git ls-files`, or a `git grep`
  with `MSYS_NO_PATHCONV=1` and a control that proves the instrument sees.
  **The second round found the readers.** Two test helpers held their own copy of a wider pattern, so the renderer
  and the gate were two rules; the module now exports `HOME_SHAPED` beside `HOME` and both copies are imports. The
  round also refused the first version of that fix — making the helpers import `HOME` would have left them seeing
  zero captures on POSIX, because the gate deliberately ignores a relative `.../home/<user>/...` and the helpers
  exist for exactly that shape.
  **Six mutations, each with its blast radius, and one prediction corrected by measurement**: dropping the `/home`
  boundary does not redden the redirect case (removing a boundary can only add matches); removing `>` from the
  boundary class is what reddens it. Dropping the `~` boundary reddens 17 tracked lines in 8 files, and widening the
  tilde class reddens 47 in 19 — which is why the mutation record carries the blast radius and not only the case.
  One shape stays declared: a path that stops at the separator. A `file:///home/...` URL used to be the other, and the
  boundary now admits a separator because a slash before the marker does not readmit the directory merely named
  `home` — the letter in front of it does that already.
  **Two defects of this batch are recorded rather than excused.** The worker wrote the module before the cases, so
  the red was observed against the previous module in a temp copy — a real failure, attributed, but not test-first;
  and it left a scratch file at the root of the user profile, which the parent removed after printing its contents.
  Measured: 1141 to 1144 tests (+3, seventeen fixtures inside them), goldens unchanged, packed set unchanged at 84.
  `I-124` supersedes the spelling clause of `I-118`.
- L29 — `J2` closed, and the defect was the cure. Round 2 measured the body's mutation paragraph and found four
  numbers false at the branch head: `four fixtures` is five in three failing tests (the cure's own `file:///` case is
  the fifth), dropping the `~` boundary reddens **16 offences across 15 lines in 8 files** rather than "seventeen
  lines in eight files", widening the tilde class **45 offences across 33 lines in 19 files** rather than
  "forty-seven lines in nineteen" (47 is the offence count the last amendment deleted), and "83 hits at the code
  commit" pinned no commit: `c40d147` answers 83 and the head `319e2b5` answers 86 (78 `Users`, 8 `/home`, 0 tilde).
  Round 3, `B` alone on `864ffd8a`, refuted three more sentences: "`~` at the start of a word" (the rule is a set —
  `x|~<name>`, `x-~<name>` and `C:\~<name>` answer nothing while `=~<name>` and `>>~<name>` answer one), "Two
  shapes, two places" against three tracked regexes (`HOME`, `HOME_SHAPED`, `HOME_SEGMENT`, the middle one carrying
  no boundary and matching `myhome/<name>`), and `L6`/`L29` themselves, announced in the body before they existed.
  All three are fixed in this entry's commit.
  **The rewrite was the defect, and it is the reason this entry exists.** `319e2b5` edited `L3` and the entry above in
  place and replaced the `I-124` row, against `S5` and `AGENTS.md`; four false numbers entered the Log in the same
  move that deleted `L3`'s sentence naming their commit. This entry and `L6` are new, `I-125` supersedes the row's
  counts by number, and the false radii stay visible above as what a rewrite costs. `B` round 2 was cancelled by the
  owner, so the pair has one instrument per round after the first; the third round exceeds the two-round cap this
  family holds, by the owner's instruction and with the instrument changed, which is recorded rather than smoothed.
  The published body is `3d2b68af…` (sha256, 122 lines).

- L33 — `B24` is merged, and the record says so where it belongs: `#688` into `b371078` on `2026-12-14`, eight
  commits from `7d7b9c6`, every check terminal and green. The closeout is `L32` of
  `odd/tasks/home-path-families.md`; the five advisories the two native reviews left open are `B34`, and the one
  finding that was a false explanation the batch itself introduced is fixed in `07b6917`. `L28` said the batch had
  landed when it was six unpushed commits and no pull request; this entry is what makes that sentence true rather
  than what rewrites it.

- L35 — `L33` counts "the five advisories the two native reviews left open", and five is the second review's
  noun, not the pair's. The two reviews left **eleven** findings: six (`review-7bd267e9df0fd689`) and five
  (`review-783e30d6e979ea8e`). Of those, one is fixed (the first review's `R2-001`, the backslash explanation, in
  `07b6917`), one is answered in the record (its `R2-002`, the fixture count, which `L30` pins to `1e004a7` and the
  head), one is the hole `docs/validation.md` declares rather than a row (the second review's `R1-001`, a home
  under a parent directory), and **eight ids — six families — are `B34`**: the tilde after a separator (the second
  review's `R2-001` and `R3-001`), the `i` flag on `/Home/` (the first's `R3-001`), the comment that groups two
  guards into one (the second's `R2-002`), the page documenting the boundary for one alternative only (the first's
  `R2-004` and the second's `R2-003`), the lookbehind written twice (the first's `R2-003`), and the matrix's three
  unproved shapes (the first's `R3-002`). `J3` refuted the sentence that stopped a reader early, and `L34` of
  `odd/tasks/home-path-families.md` adjudicates it.

- L36 — `B33` landed: `wait-for-ci` reads every run of the commit, joins them (a failure fails, an undecided run is
  unknown), reads the list twice before deciding, and treats a job that never answered as unknown instead of as a
  failure — the sibling defect the row did not name. `I-126` carries the decision and
  `odd/tasks/wait-for-ci-truth.md` the batch; the row and its section leave the table, and `B35` (the harness reads
  what a stranger wrote) entered in the same branch. Measured: 1144 to 1152 tests; the pull request closes `#690`.

- L37 — `B33` landed as `#691` into `e30cf6f`, and the count `L36` left at 1152 is 1158: `1144` → `1158` tests
  (`+14`), `1157` passing, `0` failing, `1` skipped, `tests/wait-for-ci.test.js` at 35 cases. The batch went through
  two native-review lineages: `review-c564505b34910b0a` stopped (`native_stop_required`, `R3-001`, unknown
  causality) and was left as diagnostic, and `review-fdeb8281791b59b7` required one bounded correction — `d5d1719`,
  an unreadable `gh run view` answering nothing rather than a synthetic empty job list — approved by the targeted
  validator and burned. Its five non-blocking findings are `B37`.

- L38 — `B37` closed in `#694` (merge `8a9ecb0`), the five advisories of `review-fdeb8281791b59b7` with the batch in
  `odd/tasks/wait-for-ci-advisories.md`: `R2-001` the page states the set-level condition for the at-once return and
  the extra read before `passed` with its residual window; `R2-002` the local is `selected`; `R2-003` the sets are
  `FAILED_STATE` and `TERMINAL_STATE`, one table for jobs and runs; `R2-004` `L36`'s 1152 is corrected by `L37`'s
  1158 and named here — no failing case is admissible for a page sentence, a rename or a record edit
  (`docs/testing.md`), and that is the refusal arm for S1, S2, S3 and S4; `R3-002` `query` reads the list once more
  before a passing answer and never beside a failure, with a case that failed before the fix and the two call-count
  cases moved 4→5 and 6→7. Measured: 1158 → 1160 tests, 1159 passing, 0 failing, 1 skipped, 37 cases in
  `tests/wait-for-ci.test.js`. J1 two rounds (nine rows confirmed, r2 zero), J2 two rounds (two rows confirmed, r2
  zero), native review `review-3b05f1083ecd8085` approved and burned.

- L39 — `B36` closed in `#697` (merge `798c8e9`), the batch in `odd/tasks/macos-leg-timeout.md`: measured over the 40
  `test-macos` jobs of the 2026-12-15T00:55Z listing (38 ran, queue ≤5 s for 33, five at 304/304/305/306/606 s,
  median 3.5 s, duration 24–52 s, median 36.5 s; two cancellations 902 s with zero steps — jobs `151644059689` and
  `151605014066`); `test-macos` now takes `timeout-minutes: 30` and the pin at `tests/ci-coverage.test.js` moved 15 → 30
  with a failing case before the workflow edit; `I-127` records the bound, the refusal that no step can hold the
  runner wait, and the disposition (gate blocking, `wait-for-ci` answers 2; one full re-run `gh run rerun <id>` per
  commit, the cure measured on `49275654342` attempt 2; a second cancellation is a human decision); `I-99` stays.
  J1 two rounds (11 + 6 rows confirmed, cap spent), J2 two rounds (1 + 1 rows confirmed, cap spent), native review
  `review-efb5b500499bfbb0` approved and burned; its two advisories are `B38`.

- L40 — `B34` closed in `#700` (merge `daed006`), the batch in `odd/tasks/home-markers.md`: the tilde after a
  separator and in a URL refused on purpose with fixtures (`path/~<name>/x`, `https://host/~<name>/repo`); a
  capitalised `Home` accepted with fixtures (`/Home/<name>/x`, `/HOME/<name>/x`, `C:/Home/<name>/file.js`) because the
  `i` flag left the gate `HOME` — `HOME_SHAPED` keeps `gi` by `docs/spec/report.md:267` — so each marker states its
  own case; one boundary lookbehind before the group of `/home` and `~` with `Users` boundary-free and group 1; the
  matrix carries the colon boundary, the backslash marker and the tilde after a redirect, six → ten refused and
  eleven → fifteen accepted; comments, `docs/validation.md`, `docs/testing.md` and `I-128` carry the decision.
  Measured: `docs-contract` RED 21 pass / 1 fail then GREEN 22/22; suite 1160 tests, 1159 passing, 0 failing, 1
  skipped; self-scan green. J1 two rounds (10 rows confirmed, r2 zero, cap spent), J2 one round zero rows, native
  review `review-646e27e804082388` approved and burned (escalated on rubric item 2 — the change alters what a guard
  refuses).

- L41 — `B38` closed in `#703` (merge `fae04e5`): the `test-macos` timeout comment in `.github/workflows/ci.yml` now
  separates the sampled 40 runs (queue 606 s, longest run 52 s, 658 s of 900 s, one job cancelled 902 s with zero
  steps) from the extra cancellation (attempt 1 of run `49275654342`, re-run since), and `L7` of
  `odd/tasks/macos-leg-timeout.md` appends the pin's post-edit line 432 with 428 the comment; no existing entry
  rewritten. J1 two rounds (2 + 1 rows confirmed, cap spent), J2 two rounds (1 row confirmed, r2 zero), native review
  `review-0663892a7368cf7d` approved and burned.

- L42 — `B32` closed in `#706` (merge `378bdf0`), the batch in `odd/tasks/staged-null-separator.md`: the staged reader's
  `GREP_ARGS` carries `-z` and `parseGrep` reads the record in order — the path to the first NUL (verbatim, a newline
  inside it belongs to the path), the line field inside the record's own newline (NUL-terminated as git 2.56.1 prints,
  or colon-separated after the path NUL as the documented `-z` leaves it), the content to the newline; a record with
  neither delimiter inside its newline is `unparsed` and cannot swallow the neighbour; an empty path counts
  `unparsed`; the colon-path and CRLF cases moved to the `-z` shape and a one-NUL record, a newline path and an
  empty-path record gained named cases; `I-129` records the switch and names `I-122`'s command superseded. The native
  review `review-b2a2ba9a376b404c` (high) required one bounded correction — `6b7d2e2`, 79 diff lines of a budget of 92,
  approved by the targeted validator and burned — and its two advisories were fixed in `de17b3e`. J1 two rounds (10
  + 0 rows), J2 two rounds (2 extras + 0), J3 on the closeout. Measured: `tests/githooks.test.js` 24/24; suite 1164
  tests, 1163 pass, 0 fail, 1 skip; self-scan green.
- L43 — J3 on the `B32` closeout returned two rows, both confirmed: `I-129` (merged in `#706`) still stated three
  sentences of the pre-correction reader, and `L42` counted a `J2` r2 zero the Log never recorded. `0a264d8`: `I-130`
  supersedes those sentences by number, `L7` records the `J2` r2 zero. J3 r2 returned zero rows.
- L44 — `B35` and `B5` closed in `#709` (merge `d7d5de7`), the batch in `odd/tasks/field-loop-boundary.md`: `docs/field-loop.md`
  gains the section "Where the loop runs, and what it may read" — a sandbox or container without the host's credentials or
  a push-capable remote; a fetched page or a cloned repository may influence data and never instructions; the trusted
  sources (tools' own release notes, changelogs and docs; the GitHub Advisory Database and changelog; security-vendor and
  government disclosures, cited as the publisher's report, and press coverage likewise; the repository's two axes, `rfcs/`
  and `odd/tasks/` for the record, `docs/spec/` and `docs/decisions.md` for the present); the clone recipe; the one
  exception `pnpm config list --json` with its measured boundary; and the third step pointed at for finding-to-test. The
  two rows and sections leave the table; `B4a`'s blocked-by cell is `—` and its Docs line carries the harness-header
  obligation. J1 two rounds (r1 7 rows, r2 1 row; cap spent, r2's correction unjudged), J2 zero rows, J3 on the closeout.
  Measured: `tests/docs-contract.test.js` 22/22; suite 1164 tests, 1163 pass, 0 fail, 1 skip.
- L45 — J3 on the `B35`/`B5` closeout: r1 returned two rows (both fixed in `f39a6e8`: the two `docs/field-loop.md`
  citations to `open-backlog.md:112` stopped resolving once `L44` removed the `B35` section, so the page now
  attributes the Unit 42 report inline, and the plan's moved citations were recorded in `L7`); r2 returned two
  more, both confirmed and recorded in `L8` unjudged (cap spent): `L7` omitted the moved `:106`, and said `L44`
  removed the section instead of the closeout commit `d6dfd4a`. The closeout pull request merges this entry.
- L46 — `B39` entered on the owner's word: the protection against prompt injection through web search belongs to his
  machine in general and must not depend entirely on funky-secure. It is an `owner's` row that ships outside this repository.
- L47 — `B40` entered on the owner's word: the macOS leg keeps failing (recorded: run `49652715497`, `d455ecd`, 2026-12-15,
  `test-macos` `cancelled` in 15m02s with `steps=0` and `runner=none` against `timeout-minutes: 30`), to be resolved
  when its trigger fires rather than in this batch.
- L48 — the single round on `B39` returned one suggestion, confirmed: the row turned the owner's «sin depender al 100
  de funky secure» into absolute independence. The index row, the Problem, the Success criterion and `L46` now say
  "not depending entirely on funky-secure".
- L49 — the `B4a` cost measurement landed: `126938a`, 2026-12-15, 7 repositories cloned depth 1 at their pins at
  N = 7 (39.4 s, 494 MiB), 3 scanned (1.8 s) and 4 pnpm-declaring clones named and skipped on this host (the
  boundary limit: no container engine); the batch is `odd/tasks/field-harness-measurement.md`.
