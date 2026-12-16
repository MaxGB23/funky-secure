# Command line

`funky-secure` is a supply-chain auditor for Node repositories: one binary with seven commands,
`start`, `scan`, `init`, `pin`, `migrate`, `explain` and `skill`.
Every command is defined by the contract in [`spec/report.md`](spec/report.md) and
[`spec/commands.md`](spec/commands.md) — the record behind them is
`rfcs/0001-funky-secure-v1/rfc.md`, sections 10 and 11, amended by records 0002 and 0003. This page is
the operating manual, not a second specification.

The flow of each command is drawn in [`architecture.md`](architecture.md#command-flows).

```text
funky-secure <command> [options]
funky-secure --help
```

`--help` and an invocation with no command print the static help and exit `0`. The help text is
generated from the same command and flag tables the parser uses, so it cannot describe a previous
release (RFC 13.1, 13.3).

## Commands

### `start`

```text
funky-secure start [--help]
```

Read-only, always: no file written, nothing installed, nothing touched on the machine. This is the
entry point for a repository that has nothing yet. It prints the steps that still apply, numbered from
`1`, in the order that makes them work, and it exits `0` whatever state the repository is in — it is
guidance, not a gate. `--help` is the only flag it accepts; a `--preset` on `start` is a usage error
(exit `2`), because the preset it recommends is named in the answer.

The steps are `git init`, `pnpm init`, `funky-secure init --apply` with the number of writes it is
holding, `pnpm import` and `funky-secure migrate --apply` when another manager's lockfile is still
there, `funky-secure pin --apply` with the resolve that re-syncs the lockfile and the commit that
carries its rewrite of the manifest when the repository still has a range, `pnpm add <your first
dependency>` with the commit that carries its rewrite of the manifest when it is not, and
`funky-secure scan --preset starter` last. Each one prints only while
its condition holds: a repository that already has a manifest, a lockfile and a commit, but no managed
block, is told to run `init --apply` and then `scan`, numbered from `1`.

pnpm does not ship with Node, and most of those steps run it. So when the printed list carries any step
that begins with `pnpm` — `pnpm init`, `pnpm import`, the resolve that follows `pin`, the first add — the
list is followed by one unnumbered line saying that pnpm does not come with Node, and naming
`https://pnpm.io/installation` for the case where pnpm is not on the reader's `PATH`. It is a reference
and not a command: the only command that would produce pnpm is an installation, and this tool does not
choose one for the reader (RFC 0033). The condition is the printed steps and nothing else — nothing is
probed — so a path that needs no pnpm step prints no line, and a reader whose pnpm comes from a version
manager is never told they do not have it. The line names the condition it answers rather than stating
the fact alone, because a URL at the foot of a plan reads as a remedy for an unmet prerequisite, and a
reader who already has pnpm on the `PATH` should read the line as not addressed to them.

When `package.json` declares a package manager other than pnpm — the `npm@11.13.0` a `create-t3-app`
project writes — every pnpm step carries `--pm-on-fail=ignore`, and `why this order` gains one line
naming the declaration: pnpm refuses every command under such a pin, and the tool never rewrites a
declaration a human made. A manifest that declares pnpm, and one that declares nothing, print the same
steps without the flag.

The workspace root is the one thing the path does not predict, because the path changes it. A project
with no `pnpm-workspace.yaml` of its own sits below whatever directory does, but the first step is
`init --apply`, and that writes this project's own `pnpm-workspace.yaml` — which makes this project the
root before any install runs, so the install writes this project's own lockfile. No line names an
ancestor, and the tool reads nothing above the repository root — the walk that answered it is gone,
not merely unused (issues 144, 148); a lockfile missing from disk is
`scan`'s finding to report from the bytes it read, not something an install is predicted to do
(issue 144).

The plan describes the repository's project from wherever it is read. `start` reads every fact at the
repository root, and `init --apply` and `pin --apply` write the root whatever directory they are asked
from, so a step that names a path or a project says which directory it is read in: every `git add` is
spelled against the directory the step is pasted in — from `apps/web`, the manifest's commit prints
`git add ../../package.json && git commit -m "chore: add the first dependency"` — and every pnpm command
names the root with `-C <the repository root, from here>`, so the add prints `pnpm -C ../.. add <your
first dependency>`. The flag is not decoration: a pnpm command acts on the nearest project manifest at
or above the directory it runs in, so without it the add writes `apps/web/package.json` while the plan's
own writes land in the root's. At the repository root nothing is added and no step is rebased, and the
block printed there is byte-identical to the one above. A report answers the same question the same
way: below the repository root its rendering prefixes each command it prints with the distance from
the reader's directory to the root that command runs in, as `(cd "../.." && <command>)`, at both
places it prints one, and at the root it adds nothing (10.3). The prefix assumes a shell that can reach the repository's volume,
and the tool renders it only for a reader standing below the repository root — both the root and that
directory come from one invocation, and no flag, positional or config key carries a root — so the root and the reader's directory are on one volume whenever the invocation is not an alias; an alias that resolves one directory on another letter is a limit the contract states rather
than measures. The commands inside the report body keep their
repo-relative spelling, because a report that changed with the directory `scan` ran in would not be the
same report about the same repository (10.1).

One state is the exception to "the same project": a directory the plan was asked from whose own
`package.json` the workspace this plan creates does not cover. A repository whose root carries no manifest
is the shape — `start` from `project` plans the root, and the first two steps make the root the project:
`pnpm init` writes the root's manifest there, and the block makes that root the workspace, so
`project/package.json` is never an importer. Nothing writes its ranges and nothing scans them, and the
closing scan passes over it. The plan says so in one line, before the numbered steps, and the steps
themselves keep their bytes, their order and their numbering:

```text
funky-secure start  ·  guidance, nothing is written

project/package.json is not covered by the workspace this plan creates at the repository root

  1  pnpm -C .. init
  2  funky-secure init --apply  plan the 2 writes
  3  git add ../pnpm-workspace.yaml ../.gitignore && git commit -m "chore: apply funky-secure"
  4  pnpm -C .. add <your first dependency>
  5  git add ../package.json && git commit -m "chore: add the first dependency"
  6  git add ../pnpm-lock.yaml && git commit -m "chore: track the lockfile"
  7  funky-secure scan --preset starter
```

The line is a statement and not a step: it carries no number, it names the directory the way the
repository names it, and the list below it is exactly the list the root prints. It is never printed
below a root that carries the manifest — there the plan's project is the reader's, and every byte is
what it was (RFC 0043 D3).

A directory that is not a repository yet is the exception, and it is deliberate: the write plan is
derived from facts only a repository can answer — the ignore rule asks `git check-ignore` and skips
outside one, and the clean-tree question has no git to ask — so the first run prints only the steps that
create the state, and ends by asking again. An empty directory, from a real run:

```text
funky-secure start  ·  guidance, nothing is written

  1  git init
  2  pnpm init
  3  funky-secure start

  pnpm does not come with Node; if it is not on your PATH, see https://pnpm.io/installation

  the plan is derived from a repository: the ignore rule and the clean-tree question are answered only by git

not run  7 of 13 rules; off by policy: Environment files, Pinned actions, Bot
         auto-merge, CI install flags, pull_request_target, Workflow permissions,
         Workflow run artifact
         a policy decision, not a skip or a missing rule; --preset strict turns none
         off by itself; the starter preset asks only the day-zero questions
```

A repository a generator left behind turns the order on, in both of its shapes. With a foreign lockfile
present, the migration resolves once under the block the first step writes, and the ranges the generator
brought are cleared before the foreign lockfile goes; the branch is named in the step, because that is
where the refusal would have taught it. From a real run:

```text
funky-secure start  ·  guidance, nothing is written

  1  git add -A && git commit -m "chore: baseline before funky-secure"
  2  funky-secure init --apply  plan the 4 writes
  3  git add package.json pnpm-workspace.yaml .gitignore && git commit -m "chore: apply funky-secure"
  4  pnpm import
  5  funky-secure pin --apply  pin the ranges package.json declares
  6  pnpm install --lockfile-only
  7  git add package.json && git commit -m "chore: pin the ranges"
  8  git switch -c chore/supply-chain-bootstrap
  9  funky-secure migrate --apply  on a feature branch: it refuses to remove a lockfile on main
  10  git add pnpm-lock.yaml package-lock.json && git commit -m "chore: track the lockfile"
  11  funky-secure scan --preset starter

  pnpm does not come with Node; if it is not on your PATH, see https://pnpm.io/installation

why this order
  the workspace block has to exist before the install that reads it, and a lockfile can
  only exist after the first add
  a writer refuses a tree with uncommitted work, so the commit after the writes is what lets the next one run
  the workspace block governs the dependencies added next, and pin is what clears the ranges already in the manifest
  migrate comes after the install, because the install is what writes the lockfile it keeps

not run  7 of 13 rules; off by policy: Environment files, Pinned actions, Bot
         auto-merge, CI install flags, pull_request_target, Workflow permissions,
         Workflow run artifact
         a policy decision, not a skip or a missing rule; --preset strict turns none
         off by itself; the starter preset asks only the day-zero questions

  if a writer refuses, funky-secure explain <rule> names the reason; pass --allow-dirty only when you understand it
```

Two details in that list are deliberate. The commit appears **twice** in a repository whose tree already
carries work: once before the writer, which refuses to land on someone else's uncommitted state, and once
after, because the writer has just produced that state and the next one refuses it too. And `pin` is
printed only when the report carries a floating range, so a repository already at exact versions is
never told to run a step that would change nothing.

A repository whose lockfile records importers beyond the root gets one line more, under the pin step,
because that step writes them (RFC 0045):

```text
  4  funky-secure pin --apply  pin the ranges package.json declares
     pin writes the lockfile importers packages/a, packages/b and cli/template/base
```

The names are the lockfile's importer keys, the same set `pin` reads when it runs, so the plan and the
command cannot disagree about the scope; `packages/c` is absent because it is a workspace member the
lockfile never recorded, and `cli/template/base` is named because it is an importer that no workspace
member covers. The line names importers and not what they hold — whether one of them carries a range is a
question for `scan`'s range rule — and it carries no count, because how many ranges the write finds is a
fact of the lockfile's contents. A lockfile with no importer beyond the root, or none at all, prints the
step exactly as the sample above does.

Three more exist because following the list as printed is the whole point. `pnpm install --lockfile-only`
comes right after `pin`, because exact specifiers over a lockfile that recorded a range are a desync by
construction; without it the last scan reads a stale lockfile. `git switch -c chore/supply-chain-bootstrap`
comes right before the migration, because `migrate --apply` refuses on the default branch and a step that
requires a branch has to say how to reach it. And the closing commit stages the lockfile the migration
removed beside the one it tracks, because a commit that leaves a deletion in the index has left the tree
dirty — which is what the previous release did, while reporting green.

The pin has a commit of its own. `pin --apply` rewrites `package.json`, so the tree stays dirty until
the `pnpm install --lockfile-only` step and the commit printed right after it: that commit is what
produces the clean tree the steps below it require, while the dirty window in between blocks nothing —
`migrate` refuses only on the foreign lockfiles — and explains nothing. It stages the manifests the
pin step writes — the root and every lockfile importer `pin` can read, plus a lockfile the tree already
tracks — and no other path, so a generated repository's untracked tool cache stays out of the commit,
and its message
names the pin: months later, in `git log`, the commit that cleared the ranges is `chore: pin the ranges`
and not a lockfile commit that happened to carry a manifest. For the same reason the closing commit
stages the lockfile and the removed foreign lockfile, never `package.json`: the pin's own commit and
the add's own commit are what record the manifest's rewrites, so a manifest in that `git add` would be
a path staged but never changed.

One addition to the pin's commit, measured on the pnpm path in field round 4: when the repository already
tracks a `pnpm-lock.yaml`, the resolve above it rewrites that lockfile's specifiers, and the step that
records a lockfile prints only for one that is not committed — so the pin's commit stages both
`package.json` and `pnpm-lock.yaml`. Without it the path ended green with ` M pnpm-lock.yaml` in a tree
it had just called closed. When the lockfile is absent or untracked, the tracking step owns it and the
pin's commit stages the manifest alone.

The add has a commit of its own for the same reason. `pnpm add` records the dependency in
`package.json`, so a scaffold that carries a manifest and no lockfile reaches `pin --apply` with the
manifest dirty: the pin refuses to write over uncommitted changes, and a repository with no range to
clear used to end with the manifest uncommitted under a closing commit that stages only the lockfile.
The commit printed right after the add is what produces the clean tree — `git add package.json && git
commit -m "chore: add the first dependency"` — and it stages the manifest and nothing else, because
the `pnpm-lock.yaml` the add also writes is carried by the closing commit, which already names it. It
prints only where the add prints, so a repository that already carries its lockfile gains no step.

The dependency is a placeholder, so this is the one step whose outcome the plan cannot see: when the
manifest already declares the package, the add writes nothing and the commit stages nothing. One
unnumbered line under the step says so — if the manifest already declares the package, this commit has
nothing to do and exits 1 — and the path promises no tree state it cannot see.

`why this order` is the reason the sequence is not a list: the managed block has to exist before the
install that reads it, a lockfile can only exist after the first add, and a migration puts the block
first because the install it needs has to read one. The `not run` block is the same line the report prints (RFC
10.3), describing `starter` — the preset the last step runs — so the reader knows what the recommended
preset does not check before running it. A repository past the start is told so in one line in place
of the list, `the repository is past the start; the next step is funky-secure scan --preset starter`,
never handed a stale checklist; `why this order` and the `not run` block follow either way, because
they describe the command and the preset rather than the repository.

`start` derives everything from the same collection and the same write plan `scan` and `init` use, so
it cannot contradict the report about the same repository (RFC 11.7). It reads nothing above the
repository root. Exit `0` in every state, including a repository at policy; `2` only for a usage error.

```text
funky-secure --version
```

Prints the version of the installed package and exits 0. It answers from the shipped `package.json` and
reads nothing else, so it is the check to run after installing the tarball.

### `scan`

```text
funky-secure scan [--scope auto|repo|machine|all] [--preset baseline|strict|starter]
                  [--format human|json] [--fail-on error|warn|info|none]
                  [--only <ids>] [--ignore <ids>] [--strict-probes] [--require-verified]
                  [--with-timestamp] [--verbose]
```

Read-only audit. It resolves targets, runs the active rules and renders one report. Defaults are
`--scope auto`, `--format human`, `--fail-on error`, and the preset from `funky-secure.config.json`
or `baseline`.

- `--only` and `--ignore` take comma-separated rule ids and accumulate across repeats;
  `--ignore` wins over `--only` (RFC 9.2).
- `--strict-probes` turns an unavailable required probe from `skip` into `error`; CI uses it to
  refuse a green build that measured nothing.
- `--require-verified` makes an unverified rule a failing verdict, not only a count: the run exits 1
  and the verdict says `fail`. Without it a skip never fails the gate, because not knowing is not a
  violation; a CI that wants coverage to be part of the gate passes this flag (RFC 0023).
- `--with-timestamp` adds `generatedAt` to the JSON document. It is the only non-deterministic field
  and is excluded from golden tests by construction.
- `--verbose` restores what the default human report leaves out: every rule id, the ids of the
  passing rules, the reason and the verifying command of each skipped rule, and the machine block's
  full binary path. The JSON document is byte-identical with and without it (RFC 11.1).

#### Human output

A human report is presentation, not contract: the JSON document below is the contract, and this text
may change in a minor release as long as it remains valid on its own (RFC 10.3). It is written to be
read without the rule catalog, and it answers three questions in the order a reader asks them — what
is wrong, in which file, and what command fixes it.

The header is the title line, the `provenance` line, `summary`, `verdict`, then a separator of 90
`─`. Both labels keep their names and their nine-character gutter, so a script that greps `summary`
or `verdict` still lands on them; only their position moved, from the bottom of the report to the top.
Then one block per target, and the `next` block last:

```text
funky-secure scan  ·  preset baseline  ·  scope repo
provenance  preset baseline (default)  ·  quarantine not verified (machine excluded)  ·  machine
            excluded
summary  2 errors · 0 warnings · 0 info · 4 passing · 6 skipped
verdict  FAIL (threshold: error · 6 rules not verified: package-manager-pin, quarantine, exact-versions, ci-no-safety-overrides, pull-request-target, workflow-permissions)
──────────────────────────────────────────────────────────────────────────────────────────

REPO-ROOT
  ✖  Lockfile  ·  pnpm-lock.yaml
     pnpm-lock.yaml is missing from the repository root; installs are not reproducible
     without it
     → pnpm install

  ✖  Sensitive files  ·  .gitignore
     .env, .env.local, .env.production, secrets.pem, server.key, .npmrc are not ignored by
     git
     → funky-secure init --apply

  –  2 rules not verified: Package manager, Quarantine
     → funky-secure scan --verbose, each names what was not verified and how to verify it

CI
  –  3 rules not verified: CI install flags, pull_request_target, Workflow permissions
     → funky-secure scan --verbose, each names what was not verified and how to verify it

next     funky-secure init  plan the 1 fix it can make (nothing is written)
         funky-secure explain lockfile-committed   what this rule wants, and why
```

- **One finding is three lines.** The heading carries the severity symbol, the rule's short label from
  the catalog (`Lockfile`, `Sensitive files`) and the location, `path` or `path:line`. The message
  hangs five columns in and wraps with a hanging indent. The last line is the action,
  `→ <command>`, at the same five columns. No finding shares its line with another finding or with a
  rule id.
- **The rule id is not printed.** It names a rule for the tool, not a finding for a person: it stays
  in the JSON document, in `--help`, in `explain`, and in `scan --verbose`.
- **The label comes from the catalog**, beside the rule's `title`, so there is no second list to keep
  in sync. `title` stays where a rule is explained (`--help`, `explain`) because it is a statement
  about the repository, and a heading needs the subject of the finding instead.
- **The target kind is the heading of its block**: `REPO-ROOT`, `IMPORTER <path>`, `CI`, `MACHINE`.
- **A reduced preset states its own coverage.** When the effective policy turns at least one rule
  `off`, one `not run` line sits between `verdict` and the separator, in the gutter, naming how many
  rules the policy turned off and which ones they are, in catalog order. It closes with one
  continuation saying the rules were turned off by a policy decision, not skipped and not missing, and
  that `--preset strict` turns none off by itself: the flag is one lever, and a repository whose config
  `rules` map sets a rule `off` wins under every preset, so `by itself` is the claim. `--only` and
  `--ignore` never produce it,
  because narrowing one run is not a policy change, and the JSON document gains nothing (RFC 10.3).
  The same line for the `starter` preset:

```text
not run  7 of 13 rules; off by policy: Environment files, Pinned actions, Bot
         auto-merge, CI install flags, pull_request_target, Workflow permissions,
         Workflow run artifact
         a policy decision, not a skip or a missing rule; --preset strict turns none
         off by itself; the starter preset asks only the day-zero questions
```

- **A clean target is two lines.** The heading, then `all 6 rules pass` at the same five columns a
  finding hangs from, never one line per rule: the passes are counted in `summary`. A repository at
  policy, from a different run:

```text
funky-secure scan  ·  preset strict  ·  scope repo
provenance  preset strict (funky-secure.config.json)  ·  quarantine not verified (machine
            excluded)  ·  machine excluded
summary  0 errors · 0 warnings · 0 info · 8 passing · 4 skipped
verdict  PASS (threshold: error · 4 rules not verified: package-manager-pin, quarantine, env-not-tracked, sensitive-ignored)
──────────────────────────────────────────────────────────────────────────────────────────

REPO-ROOT
  –  4 rules not verified: Package manager, Quarantine, Environment files, Sensitive files
     → funky-secure scan --verbose, each names what was not verified and how to verify it

CI
     all 6 rules pass

next     nothing to do: everything at or above the policy passes
```

- **The `summary` counters count findings, and they are not coverage.** `4 passing · 6 skipped`
  says four passing findings and six that answered `skip`; a rule at `off` moves none of them, and so
  does a rule dropped by `--only` or `--ignore`. What a run covered is the `not run` line and nothing
  else, and that line speaks for the policy, never for a flag. A clean
  `scan --scope repo --preset starter` reads `PASS` beside `3 passing · 3 skipped` and `7 of 13 rules`
  and is telling the truth: seven rules never ran, and three of the six that did verified nothing.
- **A verdict over zero counters says so.** A configuration that turns every rule `off` leaves all
  five counters at zero, and `PASS` alone there would claim a measurement nobody made. The verdict
  then carries a second decoration inside the parenthesis, after the threshold, in the grammar the
  unverified count already uses: `PASS (threshold: error · nothing ran)`. It is the five counters that
  decide it, never the catalog, and `nothing ran` says a run measured nothing, not how much it
  covered — that stays the `not run` line and nothing else. A run with a single counted outcome, a
  pass or a skip or a finding, prints the verdict it always did, and the exit code does not move: a
  run that measured nothing is still `0` (RFC 0038).
- **Skips collapse by target.** Two or more skipped findings print one `–` line naming the rules
  that were not verified, each once, and the command that expands them; the JSON is untouched.
  Exactly one skipped finding keeps its own block — symbol `–`, the reason, and the command that
  verifies it — because a single reason costs three lines and no flag.
- **No rendered line exceeds 96 columns, except a command, a write's ledger line and a plan item's reason.** Messages wrap,
  never truncate; a command that states the directory it runs in is printed on one line however long it
  is, because a group split across lines is not a command on `cmd` or on `bash` (the spec's 10.3 states
  the rule). The ledger line of a write is exempt for its own reason: it carries the path, the operation
  and the SHA-256 of the bytes, and a digest is 64 fixed characters, so shortening a path around one
  would misrepresent both — the path is printed whole there, substituted and never cut. The
  values shortened are machine paths — the executable in the `MACHINE` block, the store, a finding's
  location, a plan item, a removal line — cut in the middle with `…` when they do not fit, because their length is
  not ours to bound and a fixed cut point stays deterministic.
- **A home directory renders as `<user>`.** A segment after `Users` or `home` is replaced whatever its
  length and whatever the flag, on every line that prints a path:
  `C:\Users\<user>\AppData\Lo…pnpm.exe`, never the account. `--verbose` restores the length, not the
  account, and the JSON keeps the path whole. A remediation command carries no account either: the
  directory it runs in is the distance from the reader's directory, so the line stays pasteable.
- **`--verbose` is the escape hatch.** It restores the rule id under each finding (`     ·  <id>`),
  the reason and the verifying command of every skipped rule instead of the collapsed line, the ids
  of the passing rules in one `passing` line, and the machine block's paths unshortened — with the
  home segment still `<user>`. It changes
  no count, no ordering and no JSON byte (RFC 11.1). The same run as the capture above with it on:

```text
funky-secure scan  ·  preset baseline  ·  scope repo
provenance  preset baseline (default)  ·  quarantine not verified (machine excluded)  ·  machine
            excluded
summary  2 errors · 0 warnings · 0 info · 4 passing · 6 skipped
verdict  FAIL (threshold: error · 6 rules not verified: package-manager-pin, quarantine, exact-versions, ci-no-safety-overrides, pull-request-target, workflow-permissions)
──────────────────────────────────────────────────────────────────────────────────────────

REPO-ROOT
  ✖  Lockfile  ·  pnpm-lock.yaml
     pnpm-lock.yaml is missing from the repository root; installs are not reproducible
     without it
     → pnpm install
     ·  lockfile-committed

  ✖  Sensitive files  ·  .gitignore
     .env, .env.local, .env.production, secrets.pem, server.key, .npmrc are not ignored by
     git
     → funky-secure init --apply
     ·  sensitive-ignored


  –  Package manager  ·  package.json
     skipped: the machine is out of scope, so the declared packageManager pin was not
     compared with the pnpm that answers; run funky-secure scan --scope all to verify it
     ·  package-manager-pin

  –  Quarantine
     skipped: the quarantine was not verified because the machine configuration is out of
     scope; run funky-secure scan --scope all to verify the release-age gate
     ·  quarantine

CI

  –  CI install flags
     skipped: there is no workflow and no root .npmrc, so no CI install fact exists
     ·  ci-no-safety-overrides

  –  pull_request_target
     skipped: there is no workflow file, so no workflow can declare a trigger
     ·  pull-request-target

  –  Workflow permissions
     skipped: there is no workflow file, so no workflow can declare permissions
     ·  workflow-permissions

passing  4 rules (foreign-lockfile, env-not-tracked, actions-pinned-sha, no-bot-auto-merge)

next     funky-secure init  plan the 1 fix it can make (nothing is written)
         funky-secure explain lockfile-committed   what this rule wants, and why
```

**The `next` block** names exactly one command, and it has one of six shapes, decided by the report
and by the effective policy, and read in this order:

- at least one failing finding carries an `auto` remediation: `funky-secure init`, the number of
  fixes it can plan, and the fact that nothing is written yet, followed by one
  `funky-secure explain <rule>` line. `<rule>` is the highest-severity failing finding, ties broken by
  catalog order, so the same state names the same rule on every run.
- the verdict is `pass` and a finding names a command the reader can run: that command. A pass is a
  statement about the threshold, not about the findings: a `warn` below it still prints its action
  above this block, so the block repeats the command rather than closing with `nothing to do`. When
  more than one finding names a command, the highest-severity one wins, ties broken by catalog order,
  exactly as the `explain` line above chooses its rule.
- the run emitted no finding at all — five zero counters, whether a policy set every rule `off` or
  `--ignore` named every rule: `nothing ran, so there is nothing to do: turn a rule back on to measure
  something`. It restates what the `verdict` line already says beside its threshold, and it names the
  act rather than the coverage, because the block is the last thing a reader sees and must stand alone
  over a run that measured nothing.
- the verdict is `pass`, the run measured something, and the effective policy sets a rule `off`:
  `nothing to do among the rules that ran`. The unscoped sentence would be a claim about rules the
  policy did not run.
- the verdict is `pass`, the run measured something, and no rule is off: `nothing to do: everything at
  or above the policy passes`.
- the verdict is `fail` and no finding is automatic: `manual: each finding names the file, its line,
  and the action`.

The second shape is the one that used to contradict itself: a foreign lockfile that stands alone is a
`warn`, so the run passes while the finding names the route that clears it. From `--only
foreign-lockfile`:

```text
REPO-ROOT
  ⚠  Foreign lockfile
     package-lock.json is still present; another package manager still shapes this
     repository
     → pnpm import && funky-secure migrate --from npm --apply

next     pnpm import && funky-secure migrate --from npm --apply
```

The block is human output only: the JSON document of RFC 10.2 gains no field for it, because a
reader that wants the plan runs `init` for it. The rule it names is an id, never a label, because it
is an argument to `explain` and ids are the names a command accepts (RFC 11.4). Since the block
carries no path, timestamp or machine value, two runs over the same state print the same bytes.

### `init`

```text
funky-secure init [--preset baseline|strict|starter] [--format human|json] [--apply] [--allow-dirty]
```

Default is a plan: it runs the same scan, derives the writes that would fix the fixable findings,
prints them and exits `0`. A plan is an offer, not a verdict, so `init` uses the `--fail-on none`
semantics internally and does not accept that flag. An empty plan prints `nothing to apply` and writes
nothing.

With `--apply` it performs exactly these writes, in this order (RFC 11.2). Every write is printed to
the ledger with its absolute path — whole and never shortened, because the SHA-256 beside it is 64 fixed
characters (10.3) — its operation and the SHA-256 of the exact bytes before it
happens.

| Write | Target | Content |
|---|---|---|
| W1a | `pnpm-workspace.yaml` | `minimumReleaseAgeStrict: true` in the managed block: the gate flip (D-16) |
| W1b | `pnpm-workspace.yaml` | `minimumReleaseAge: 1440`, or `4320` under `--preset strict`, in the same block: the age, always written (D-18, 0017) |
| W1c | `pnpm-workspace.yaml` | `savePrefix: ''` in the same block: stops a later `pnpm add` from saving a caret (D-18) |
| W2 | `.gitignore` | the managed block with the entries `sensitive-ignored` requires: `.env`, `.env.*`, `!.env*.example`, `*.pem`, `*.key`, `node_modules/`, and `.npmrc` unless the repository tracks a root `.npmrc` without a token |
| W3 | `package.json` | `packageManager: pnpm@<version pnpm --version reported>`; only when the pin is missing, and withheld from the plan when the manifest declares a `devEngines.packageManager` this plan will not match — then both items are `conflict` and no bytes are written, so the two declarations are never written disagreeing (#353) |
| W3b | `package.json` | `devEngines.packageManager: { "name": "pnpm", "version": "<the version the pin establishes>" }`, and never `onFail`: npm treats the absent value as `error`, pnpm's default is its own version switch, and any explicit value is a regression for one of the two managers (0030). Written whenever a versioned pnpm pin is established and the manifest declares no guard — whether the pin is the one W3 writes in this plan or the one the manifest already declares — as its own plan item beside W3, so the plan reports it separately. Every other key of `devEngines` and of the manifest is preserved; a field whose `name` and `version` already match is already at policy (whatever its `onFail` says, which is never rewritten), and a field that differs or cannot be interpreted is a `conflict` |
| W4 | `funky-secure.config.json` | `{ "preset": "strict" }` so CI agrees with the run; `--preset strict` only |

It refuses — exit `3`, naming the file or the reason, and writing nothing:

- a target with uncommitted changes, unless `--allow-dirty` is passed.
- a plan that performs no write and carries at least one conflict: it understood the repository and refused every
  item it was asked to write, and exit `0` would report a success that did not happen (0037).

Two situations it cannot answer, which exit `2` and also write nothing: a working tree
`git status --porcelain -z` cannot report, so the dirty check above cannot be made; and a plan item
whose content changed between planning and writing, or that carries no content — the plan is stale
or incomplete, and writing it is not an answer to it.

It never overwrites a value it did not write. A value that exists and differs is a `conflict`: it is
printed in the plan, left untouched, and is not a write. That covers a conflicting `packageManager`, a
`devEngines.packageManager` naming another manager or another version, a `minimumReleaseAge` or
`minimumReleaseAgeStrict` declared outside the managed block, an unparseable or
differently-configured `funky-secure.config.json`, and a config file discovered somewhere other than
the repository root. A `conflict` inside a plan that writes something does not change the exit code: the command
wrote what it was asked to write, and the conflict is printed in the plan (I-58). A plan that writes nothing and
carries at least one conflict is the refusal above — exit `3`, ending with a `reason:` line — because exit `0`
would report a success that did not happen (0037). A second `--apply` over the same state performs zero writes.

W3 and W3b are two items over one file on purpose. The plan is the only place a human sees what will
be written before it is, so a writer that reports one path and changes two keys would hide half of
its own edit. The guard's version is the one the pin establishes, never a second opinion — the version
the manifest ends up declaring, which is the pin the plan writes when it writes one and the pin the
manifest already carries when it does not. A plan whose pin is a conflict establishes no version and
plans no guard, so the two declarations can never be written disagreeing with each other; and a
repository that already carries both gets no `package.json` item at all.

A human plan ends with the steps `init` will not take: `funky-secure migrate --apply` when a foreign
lockfile coexists with the pnpm one, the commit that stages the paths it wrote and records them
(`git add <paths> && git commit -m "chore: apply funky-secure"`), and `funky-secure start` last. The
commit is the command `start` prints, built from the same constant and the same list of written paths,
because a block that stages without committing hands the reader to `start` holding the state the next
writer refuses (issue 145). It names **no** install command, because the resolve a reader needs next
depends on facts `init` does not own — a foreign lockfile, a manifest with no lockfile, a range the
`pin` step has to clear first — and
`start` derives that step from the same report, so the plan it prints is the plan `init` applied
(RFC 11.2.2, issue 132). A plan with no human step prints no `next steps` heading, and `--format json`
carries no prose at all.

### `pin`

```text
funky-secure pin [--format human|json] [--apply] [--allow-dirty] [--root-only]
```

The complement of `exact-versions`: it takes the specifiers that float and writes the version
`pnpm-lock.yaml` already records for each, so the same install resolves to the same tree without
anyone retyping `pnpm pkg set` once per finding. Running the command is the approval; the `--apply`
split is the family convention, so nothing is written on the first invocation.

Default is a plan: it names each manifest it would write, the number of specifiers and the line list,
and exits `0`.

```text
$ funky-secure pin
funky-secure pin  ·  preset baseline  ·  plan only (nothing has been written)

would write
  /repo/package.json
    set exact versions   (pins 3 specifiers to the version pnpm-lock.yaml records)

summary  1 write · 0 already at policy · 0 conflicts

next steps
  pnpm install --lockfile-only

pins
  dependencies.left-pad  ^1.3.0 → 1.3.0
  dependencies.is-odd  ^3.0.1 → 3.0.1
  devDependencies.typescript  ~5.9.2 → 5.9.2
```

Under a `packageManager` that names another manager — the `npm@11.13.0` a `create-t3-app` project
writes — that line is `pnpm install --lockfile-only --pm-on-fail=ignore`. It is the command `start`
prints, from the same predicate, because pnpm exits `1` with `ERR_PNPM_OTHER_PM_EXPECTED` under such a
pin and the tool never rewrites a declaration a human made (RFC 11.2.2, 0018). A manifest that declares
pnpm, and one that declares nothing, print the line unchanged.

Three properties are the whole contract:

- **The version comes from the lockfile or is not written.** A floating range with no recorded
  resolution is listed under `not pinned` with its reason; the tool never guesses a version (RFC 4.9).
- **One write per file**, because a plan item carries the whole rewritten manifest. Indentation, key
  order and line endings survive; nothing but the specifiers changes.
- **Every importer the lockfile records** (RFC 0045). The root `package.json` and each member whose
  manifest declares a range are written, one write per manifest, because the manifest that declares the
  range is the one to change. The paths come from `pnpm-lock.yaml`'s importer keys — the same fact
  `start`'s pin step reads — and never from the workspace's members, which differ in both directions: a
  template's `cli/template/base` is an importer and not a member. An importer with no manifest on disk
  declares no range, so there is nothing to write there and nothing to report. `--root-only` is the
  declared narrower scope: the root manifest alone, with the importers it did not write named under
  `not pinned` with their count. `start` reads those same keys, so its pin step names the identical set
  under one unnumbered line rather than leaving the reader to meet it at the end of the path.

A plan over more than one manifest names the file each pin was written to, because two members can
declare the same dependency with two recorded versions:

```text
pins
  package.json
    dependencies.left-pad  ^1.3.0 → 1.3.0
  packages/a/package.json
    dependencies.left-pad  ^1.3.0 → 1.3.0
  packages/b/package.json
    dependencies.is-odd  ^3.0.1 → 3.0.1
```

A plan over one manifest — the single-package repository, and `--root-only` — keeps the flat block
above.

A `catalog:` or `catalog:<name>` reference is left alone and counted apart. It is not floating, because
it resolves to the one version the catalogue in `pnpm-workspace.yaml` holds, and it is not exact either:
writing a version over it would delete the reference and freeze one dependency out of a catalogue its
siblings still read (RFC 0026). The plan says how many it left alone.

It refuses — exit `3`, writing nothing — on uncommitted changes to **any** of the manifests it would
write, unless `--allow-dirty` is passed, exactly as `init --apply` does: the check runs over the plan's
whole target set before the first byte, so a dirty second member stops the root's write too, and the
reason names the file. A second `--apply` over the same state performs zero writes and still reports
every manifest as already at policy with the number of specifiers that already are.

Writing an exact specifier desyncs the lockfile on purpose: its `specifier` field still records the
range. `pin` never runs an install (RFC 11.6), so the plan ends with the step that re-records it —
`pnpm install --lockfile-only` — after which `scan --only exact-versions` is clean.

With `--format json` stdout carries the plan document and nothing else; the ledger of writes goes to
stderr. The `pins` and `not pinned` blocks are human presentation and never reach the document.

### `migrate`

```text
funky-secure migrate [--from npm|yarn|auto] [--apply] [--allow-dirty]
```

Prints the five steps of RFC 11.3 in order:

1. **evidence** — foreign lockfiles, `package.json` `packageManager`, `.npmrc` manager lines;
2. **report-only** — `.npmrc` keys pnpm no longer reads, each with where the setting does work;
3. **human step** — `pnpm import`, which reads the foreign lockfile and keeps its versions (never
   executed); `start` prints the same command, so a reader who followed the path has already run it and
   the line does not claim the step is still owed; re-running it rewrites `pnpm-lock.yaml` from those
   pins, so a version resolved from the manifest since the last import is replaced by the one the foreign
   lockfile records; under a
   `packageManager` naming another manager it is `pnpm import --pm-on-fail=ignore`,
   and a line below it names the declaration, because the tool does not rewrite one a human made;
4. **removal** — the foreign lockfile(s), only after `pnpm-lock.yaml` exists;
5. **CI follow-up** — workflow lines that mention npm or yarn, quoted as `file:line` suggestions.

`migrate` refuses outside a git repository, because step 4 needs a tree and a branch. `--apply`
performs step 4 only, and refuses — naming the reason — when `pnpm-lock.yaml` is absent (never delete
the only lockfile), when the tree is dirty for the files it would remove (unless `--allow-dirty`),
when the branch is the default one, when `HEAD` is detached, or when git cannot report the tree. Under
a declared npm or yarn pin the command it names carries the same flag. A repository with no foreign
lockfile prints `nothing to remove` and exits `0`. There is no `--format` for `migrate`; its output is
always the human plan.

### `explain`

```text
funky-secure explain [<rule-id>] [--format human|json]
funky-secure explain --list [--format human|json]
```

`explain <id>` prints the rule id and title, its friction and baseline/strict severities, and its
`question`, `detection`, `evidence`, `remediation`, `limits` and `docs` fields. A field the rule
module does not declare prints `(not documented)`. `--list` prints one line per catalog rule,
`id  baseline/strict  title`.

A rule whose severity follows the state of its finding states one `state` line under the severity
line: the state, the pair that state answers, and the evidence that selects it — generated from the
rule's `severityWhen`, so a second rule with a state table needs no second code path. `foreign-lockfile`
answers `warn / warn` alone and `error / error` in coexistence, and its page says so:

```text
friction 0 · severity warn / warn (baseline / strict)
state       coexistence error / error (baseline / strict) when pnpmLockfile is true
```

A rule that declares no state table prints exactly the lines it always printed.

A missing rule id is not an error. `explain` with no id prints the same catalog `--list` prints,
byte for byte, and exits `0`; `--list` stays as the explicit synonym, including under `--format json`,
where both routes print the same document. The catalog is what the command is for, and a human who
types the command alone is asking for it:

```text
$ funky-secure explain | head -6
package-manager-pin     error/error  package.json declares the pnpm that answers
lockfile-committed      error/error  pnpm-lock.yaml is present, tracked and not ignored
foreign-lockfile        warn/warn  No other package manager shapes this repository
quarantine              warn/error  Quarantine is a gate, not an approval list
exact-versions          warn/error  Dependency specifiers are exact
env-not-tracked         error/error  No environment file is committed
```

An unknown id, two ids, or `--list` together with an id is a usage error (exit `2`).

## Flags

Every flag below is in the closed list of `src/cli.js`, except `--version`, which is answered before
a command is resolved. A flag used with a command that does not
accept it is a usage error, never a silently ignored argument. Enumerated values are exact.

| Flag | Accepted by | Values | Meaning |
|---|---|---|---|
| `--version` | every command (answered before the command is resolved) | boolean | print the installed version and exit `0` |
| `--help` | every command | boolean | print the static help and exit `0` |
| `--scope` | `scan` | `auto`, `repo`, `machine`, `all` | target scope; default `auto` |
| `--preset` | `scan`, `init` | `baseline`, `strict`, `starter` | policy preset; default from config, else `baseline` |
| `--format` | `scan`, `init`, `pin`, `explain` | `human`, `json` | output format; default `human` |
| `--fail-on` | `scan` | `error`, `warn`, `info`, `none` | verdict threshold; default `error` |
| `--require-verified` | `scan` | boolean | a skipped rule fails the verdict (RFC 0023) |
| `--only` | `scan` | comma-separated rule ids | run only these rules; repeats accumulate |
| `--ignore` | `scan` | comma-separated rule ids | never run these rules; repeats accumulate |
| `--strict-probes` | `scan` | boolean | unavailable required probe becomes `error` |
| `--with-timestamp` | `scan` | boolean | add `generatedAt` to the JSON report |
| `--verbose` | `scan` | boolean | show rule ids, per-rule skip reasons and the machine binary path |
| `--apply` | `init`, `pin`, `migrate` | boolean | perform the write plan instead of only printing it |
| `--allow-dirty` | `init`, `pin`, `migrate` | boolean | allow writing over uncommitted target files |
| `--root-only` | `pin` | boolean | write the root `package.json` alone, naming the lockfile importers not written (RFC 0045) |
| `--from` | `migrate` | `npm`, `yarn`, `auto` | declared origin; default `auto` |
| `--list` | `explain` | boolean | list the catalog instead of explaining one rule |
| `--install` | `skill` | boolean | write the shipped skill instead of printing it |
| `--user` | `skill` | boolean | with `--install`: the home directory, not the worktree |
| `--force` | `skill` | boolean | with `--install`: replace a differing copy |
| `--keep` | `skill` | boolean | with `--install`: leave a differing copy alone |

`--flag value` and `--flag=value` are both accepted. A boolean flag with a value, an unknown flag, a
missing value, or a value outside its enum is a usage error naming the flag.

## Exit codes

The exit code is the stable contract for CI and for agents (RFC 10.4).

| Code | Meaning |
|---|---|
| `0` | No finding at or above `--fail-on`. Skips and infos do not fail. `--help`, no command, `start`, `skill`, and `init` without `--apply` also exit `0`. |
| `1` | At least one policy violation at or above `--fail-on`, and an unavailable required probe under `--strict-probes`, which is one of them. Never used for a tool failure. |
| `2` | The tool could not answer: bad usage, unknown command or rule id, malformed config, unreadable input. Fail closed. Never used for a probe that did not answer (#439). |
| `3` | The tool understood the situation and refused to act: the branch is the default one, the target is dirty, the foreign lockfile is the only one, the skill destination is a symbolic link. Nothing was written. |

There is one code per outcome and no code is reused: `0` is a report within the threshold, `1` is a
report past it, `2` is a question the tool could not answer, and `3` is a decision not to act. A refusal
is not a `2`: it is a policy outcome about a situation the tool read correctly, and a script that
branching on the exit code must be able to tell a decision from a crash. It is not a `1` either,
because no finding crossed the threshold and nothing about the repository was judged.

Codes `2` and `3` are two lines on stderr: `funky-secure: <the action to take>` and `reason: <the
internal diagnosis>`. The action comes first because the reader needs it first; the diagnosis is what
the tool knows and the human may not, and it is complete — there is no verbose mode to ask for more.

## JSON documents

### Scan report

`scan --format json` prints the report document of RFC 10.2. Field-by-field semantics, ordering and
the determinism rules live there; in outline:

```json
{
  "schemaVersion": 1,
  "tool": { "name": "funky-secure", "version": "0.16.0" },
  "scope": "all",
  "policy": { "preset": "baseline", "quarantineMinutes": 1440, "failOn": "error", "requireVerified": false },
  "provenance": {
    "preset": "baseline",
    "presetSource": "default",
    "quarantine": "not declared in this repository",
    "machine": "included"
  },
  "targets": [],
  "summary": { "error": 0, "warn": 0, "info": 0, "pass": 0, "skip": 0, "verdict": "pass" },
  "findings": []
}
```

Only `fail`, `skip` and `error` findings are serialized; passes are counted in `summary.pass`.
`--with-timestamp` adds `generatedAt`; nothing else varies between runs on the same repository state.

### Write plan

`init --format json` prints the plan document of RFC 11.2, not a scan report:

```json
{
  "schemaVersion": 1,
  "tool": { "name": "funky-secure", "version": "0.16.0" },
  "command": "init",
  "policy": { "preset": "baseline", "quarantineMinutes": 1440, "failOn": "none" },
  "plan": [
    {
      "target": "pnpm-workspace.yaml",
      "operation": "managed block",
      "path": "/absolute/path/to/pnpm-workspace.yaml",
      "digest": "<sha256 of the exact bytes>",
      "reason": "…",
      "state": "would-write"
    }
  ],
  "refused": []
}
```

`state` is `would-write`, `would-skip` (already at policy) or `conflict`. Plan paths are absolute and
carry a digest, because a write plan without them cannot be checked; the scan report body never
contains an absolute path (RFC 10.1, 11.5).

With `--format json`, stdout carries this document and nothing else. The ledger of a following
`--apply` — the `write  <path>  <operation>  <digest>` lines — goes to stderr, because a second
document on stdout would make the plan unparseable (F4, I-10). With `--format human` the ledger stays
on stdout, where the plan was printed.

### Rule list

`explain --list --format json` prints the catalog:

```json
{
  "schemaVersion": 1,
  "tool": { "name": "funky-secure", "version": "0.16.0" },
  "rules": [{ "id": "…", "title": "…", "friction": 0, "severity": { "baseline": "error", "strict": "error" }, "docs": "docs/rules/….md" }]
}
```

`explain <id> --format json` uses the same envelope with one rule and adds the rule's `question`,
`detection`, `evidence`, `remediation` and `limits` fields.

### `skill`

```text
funky-secure skill [--install [--user] [--force | --keep]] [--help]
```

Prints the agent skill this package ships, `skills/funky-secure/SKILL.md`, byte for byte on stdout —
no header, no wrapper, no trailing note — so `pnpm dlx funky-secure skill --install`, or a redirect, still produces that
file itself. stderr says that `--install` exists and names the two destinations:

```text
funky-secure skill: install it with funky-secure skill --install
funky-secure skill: .agents/skills/funky-secure/SKILL.md in this project, ~/.agents/skills/funky-secure/SKILL.md for every project
```

That path needs no install step, no agent product and no repository: the file is resolved relative to
the installed module, never from the working directory. An agent can read its own contract from the
version it is running.

#### `--install`

Writes the same bytes to `.agents/skills/funky-secure/SKILL.md`, and **no path is ever typed or
accepted**. Inside a worktree the destination is the worktree root, so the file travels with the
repository; outside one, or with `--user`, it is the home directory.

```text
$ funky-secure skill --install
✓  Installed  ·  .agents/skills/funky-secure/SKILL.md (0.13.0)
     commit it, so the repository carries the instructions its agents read
```

Nothing to do is a different line from something done, and it uses the symbol the report already uses
for "not run":

```text
$ funky-secure skill --install
–  Current  ·  .agents/skills/funky-secure/SKILL.md (0.13.0)
     nothing to do: it already carries this exact version
```

The file declares its version, so an install compares versions before bytes. That distinction is the
whole point: "the bytes differ" is three different situations.

```text
$ funky-secure skill --install < /dev/null          # an older copy is an upgrade
funky-secure: pass --force to replace it, or --keep to leave it as it is
reason: cannot ask whether to replace .agents/skills/funky-secure/SKILL.md: .agents/skills/funky-secure/SKILL.md is version 0.3.0; this binary ships 0.13.0 and stdin is not a terminal
```

```text
$ funky-secure skill --install < /dev/null          # same version, edited by hand
funky-secure: pass --force to replace it, or --keep to leave it as it is
reason: cannot ask whether to replace .agents/skills/funky-secure/SKILL.md: .agents/skills/funky-secure/SKILL.md carries local changes on version 0.13.0 and stdin is not a terminal
```

```text
$ funky-secure skill --install < /dev/null          # a newer copy is not downgraded
funky-secure: install the newer funky-secure to keep that version, or pass --force to downgrade the installed skill
reason: refusing to replace .agents/skills/funky-secure/SKILL.md: it is version 9.0.0, and this binary ships 0.13.0
```

With a terminal the command asks instead. The menu is numbered because a number is unambiguous on any
keyboard, each line states what the answer does, and the default is visible and safe:

```text
funky-secure skill: .agents/skills/funky-secure/SKILL.md carries local changes on version 0.13.0
funky-secure skill: replacing it discards whatever is there now

  1  keep it as it is, and change nothing
  2  replace it with version 0.13.0

funky-secure skill: choose 1 or 2 [1]:
```

The answer is forgiving on purpose: `1`, `k` and `keep` keep; `2`, `o`, `overwrite`, `replace`, `y` and
`yes` replace; an empty answer is the default, which keeps. Anything else is not guessed at — it is
asked again, up to three times, and then the file is kept.

Declining is reported, never silent:

```text
$ funky-secure skill --install --keep
ℹ  Kept  ·  .agents/skills/funky-secure/SKILL.md
     the file was not changed
```

`--force` replaces, `--keep` leaves it as it is, and `--user` chooses the home directory from inside a
repository. Any of the three without `--install` is a usage error, and so is `--force` with `--keep`.
The write is atomic and refuses a symbolic link destination, so a link is never written through.
