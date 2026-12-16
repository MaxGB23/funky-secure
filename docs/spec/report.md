# Report contract

> Normative. Extracted verbatim from RFC 0001 section 10 (revision 7). The record is at
> [`../../rfcs/0001-funky-secure-v1/rfc.md`](../../rfcs/0001-funky-secure-v1/rfc.md); this file is
> what the code owes. Change this file, not the record.

## 10. Report contract

### 10.1 Finding

```
{
  rule:       "exact-versions",           // stable id
  status:     "fail" | "pass" | "skip" | "error",
  severity:   "error" | "warn" | "info" | "off",   // effective, after policy
  code:       "lockfile-desync",          // optional, stable within the rule
  scope:      "repo" | "machine",
  target:     "importer",                 // target kind
  path:       "packages/api/package.json",// repo-relative, POSIX separators, no absolute paths
  line:       14,                          // 1-based, omitted when not applicable
  message:    "yaml@^2.9.0 is a floating range",
  evidence:   { specifier: "^2.9.0", resolved: "2.9.0" },
  remediation:{ kind: "manual" | "auto" | "none", command: "pnpm add --save-exact yaml@2.9.0" },
  doc:        "funky-secure explain exact-versions"
}
```

Absolute paths never appear in a report body; they appear only in `--scope machine`'s binary/store
evidence, because there the absolute path *is* the fact. The same holds for a write plan, which is a
separate document (11.2). A relative `path` is relative to the repository root, and so is a relative
`remediation.command`: the command is written for the repository root — the directory every command in
a report body is meant to run in — because the rules build it from facts they read there. That is the
fact the human rendering relies on: it states the directory rather than changing the command (10.3).

`code` is optional and, when present, stable: one rule may produce findings for different reasons
(`exact-versions` → `floating-range`, `lockfile-desync`) and a consumer must be able to tell them
apart without parsing a message. Rule ids are the public contract (6.2); codes are too. `no-repo`
means no repository facts in this scope: the scope excluded the repository, or nothing resolved one,
and the rule's message names which of the two it was rather than asserting an absence it never
measured. The code stays `no-repo` for both causes: a caller that passed `--scope machine` already
holds the exclusion.

**What is serialized.** `findings[]` carries the `fail`, `skip` and `error` findings only. `pass`
findings are counted in `summary.pass` and never listed: a repository with thirteen passing rules does
not print thirteen lines of reassurance. A rule set to `off` (9.2) contributes nothing at all — no
finding and no count.

**Naming a rule that answered silently.** Because a passing finding is never listed, a rule that answered and
emitted nothing is absent from `findings[]`, and it is named by the set difference against the complete catalog
`explain --list`. `summary.pass` counts findings and never rules, so the two are not interchangeable: a run with
one passing machine rule and twelve excluded repository rules reports `"pass": 1, "skip": 12`, lists only the
twelve skips, and the thirteenth id is the rule that answered. `provenance` speaks about what was verified of
the **repository**; a `not verified (repository excluded)` line there says the repository's declaration was not
read, never that the rule did not run.

### 10.2 JSON output

```json
{
  "schemaVersion": 1,
  "tool": { "name": "funky-secure", "version": "0.16.0" },
  "scope": "all",
  "policy": {
    "preset": "baseline",
    "quarantineMinutes": 1440,
    "failOn": "error",
    "requireVerified": false
  },
  "provenance": {
    "preset": "baseline",
    "presetSource": "funky-secure.config.json",
    "quarantine": "declared in pnpm-workspace.yaml",
    "machine": "included"
  },
  "targets": [
    { "kind": "machine", "detail": "pnpm 12.3.4" },
    { "kind": "repo-root", "path": "." },
    { "kind": "importer", "path": "." }
  ],
  "summary": { "error": 1, "warn": 2, "info": 0, "pass": 6, "skip": 3, "verdict": "fail" },
  "findings": [ /* Finding[] */ ]
}
```

Determinism rules: no timestamp field; ordering is `scope` (machine, repo) → `target` (root, then
importers sorted by path) → `rule` (catalog order) → `path` → `line`; numbers are integers; strings
are NFC; JSON is 2-space indented with a trailing newline. `--with-timestamp` adds `generatedAt` and
is excluded from golden tests by construction.

`policy` carries the effective `preset`, the `quarantineMinutes` floor it applies, the `failOn`
threshold and `requireVerified`, which records whether `--require-verified` made an unverified rule a
failure (0023). `provenance` is additive to `schemaVersion: 1` and carries no unmeasurable claim:
`preset` is the effective preset, `presetSource` is `--preset`, `default`, or the name of the config
file the preset was read from, `quarantine` states whether this repository's own `pnpm-workspace.yaml`
declares the age — or that the question was not verified because the scope excluded the machine or the
repository — and `machine` is `included` or `excluded`. It is a function of the resolved facts, so it
does not break determinism and changes no count. The human rendering of the same object is the
`provenance` line of 10.3.

`summary` counts findings, once each: `error`, `warn` and `info` count the failing findings by
their effective severity, and `pass` and `skip` count the findings at those statuses, so a rule that
emits a skip for each file it could not read contributes one per file. The counters are not a measure
of coverage: a rule at `off` contributes nothing at all (9.2), and a rule dropped by `--only` or
`--ignore` moves none either, so a run narrowed that way says nothing here about what it did not
consider. Coverage belongs to 10.3, which states it in the `not run` line and nowhere else, and that
line speaks for the policy only. A passing finding is never counted under its rule's severity, and
`info` is a severity, never a rendering of a pass (Appendix D.1 and D.2 follow this rule). `summary.verdict` is `fail` when at least one finding sits
at or above `policy.failOn`, and `pass` otherwise; with `--fail-on none` the verdict is always `pass`
and `policy.failOn` records `none`.

### 10.3 Human output

**Four shapes, four questions.** Human output is not one template with optional parts: each shape
answers a different question, and using another shape's scaffolding is how a two-line confirmation
ends up wearing a header and a verdict. A command either produces a document about a subject,
narrates what it just did, prints a plan to follow in order, or prints a table to look something up.

| Shape | Question | Who | Structure |
|---|---|---|---|
| document | *what is true about this target* | \`scan\`, \`init\` | header, findings, 90-\`─\` separator, \`next\` — the rest of this section |
| narration | *what just happened* | \`skill\` | one symbol, the fact, the destination; one indented consequence line; no separator, no verdict, no command prefix repeated |
| numbered plan | *what do I do, in what order* | \`start\`, the steps of \`migrate\` | a \`funky-secure <command>  ·  <subtitle>\` line, then numbered steps; \`migrate\` carries evidence columns under each step, \`start\` stays flat because its steps are commands |
| table | *what exists* | \`explain --list\` | aligned columns, one row per rule, no judgement and no summary |

Order is the reason the plan is not a narration: a symbol cannot carry sequence, and a plan whose
steps can be read out of order is not a plan. A table is not a document: it lists, and listing is not
reporting.

**Shared across all four:** the symbols \`✖ ⚠ ℹ ✓ –\` and no others, \`·\` as the field separator, a
96-column ceiling, colour only on a TTY, and no emoji. A narration line borrows the symbols and the
five-space indent of a finding and nothing else — \`✓\` marks something done, \`–\` something with nothing
to do, \`ℹ\` a decision that changed nothing, and a document never uses \`✓\`, because a document states
facts rather than accomplishments.

**Failure is the fifth shape but not a shape of the report:** exit \`2\` writes
\`funky-secure: <action>\` then \`reason: <diagnosis>\` and nothing else, never decorated, because a script
greps those two prefixes and a human reads them first.

### 10.3 (original text follows)


One header block, then one block per target, then the `next` block below. The header is the title
line, the `provenance` line, `summary`, `verdict`, then a separator of 90 `─`. `summary` and
`verdict` keep the names and the nine-character gutter they have always had; only their position
moved, so a reader or a script that greps either label reads the counts before the evidence and is
not broken by the move.

When the effective policy sets at least one rule `off`, the header gains exactly one `not run` line
between `verdict` and the separator, in the same nine-character gutter:

```
not run  7 of 13 rules; off by policy: Environment files, Pinned actions, Bot
         auto-merge, CI install flags, pull_request_target, Workflow permissions,
         Workflow run artifact
         a policy decision, not a skip or a missing rule; --preset strict turns none
         off by itself; the starter preset asks only the day-zero questions
```

The two numbers are how many catalog rules the policy turned off and how many the catalog has. The
line closes with one continuation that names the lever **and the reason**: the rules were turned off by
the policy this run used — a policy decision, not a skipped check and not a rule missing from the
catalog — and `--preset strict` turns none off by itself. `by itself` is the whole claim: a repository
whose config `rules` map sets a rule `off` wins under every preset (I-30), so a strict run can still
print this line, and a sentence promising that `--preset strict` runs all thirteen would hand the
reader a cure they had already used.

The continuation's last clause says **why** those rules are off, and it names the cause that actually
produced the set the line printed. The cause is per rule, not per run: `resolvePolicy` composes each
rule's severity from the config first and the preset second (I-30), so one run can carry both causes.
A rule is off *by the config* when its id is in `policy.overridden`, and off *by the preset* otherwise.
Three shapes cover every block, and no run prints two of them:

- **every off rule is the preset's** → `the starter preset asks only the day-zero questions`. True of
the preset by definition (9.1), and it is the reason: those rules are not day-zero questions, so the
preset does not ask them. It names no file class, because a sentence that enumerated what the seven
read would be wrong for `ci-no-safety-overrides`, which reads the root `.npmrc` as well as the
workflows, and `.npmrc` is a `repo-root` target and not a CI file.
- **every off rule is the config's** → `your config turns them off, and no preset overrides it`.
- **both** → `N by the preset, M by your config`, with the two counts, because one clause cannot be
true of a set with two causes.

The sentence counts nothing beyond those two counts, because the catalog size is the two numbers above
it. That continuation stands on its own, because `start` prints the same block from the same helper and
names the preset only in its last step; `start` re-resolves the policy with no config, so its block is
always the preset's and it always prints the first shape. A rule at `off`
does not run, is not counted and prints nothing (9.2), so the line states the coverage the verdict
actually has: a `PASS` under a reduced preset would otherwise claim rules nobody measured. The verdict
line states one fact of its own, and it is not a coverage: its count of unverified rules and when it
prints belong to 0008, and the condition of 0038 is the five counters. When every one of them is
zero — no finding was emitted at all — the verdict carries a second decoration, inside the
parenthesis and after the threshold, so the `(threshold: <value>` field every parser reads is
untouched:

```text
verdict  PASS (threshold: error · nothing ran)
```

The condition is the counters and never the catalog: each counter counts findings, so five zeros are
a run that emitted no finding, whatever its rules happen to do — a rule whose `detect` returns an
empty list would print the same. A run with a single counted outcome, a pass or a skip or a finding,
prints the line it always did, and a skip cannot stand beside the decoration because a skip is a
finding. Nothing else moves with it: the exit code stays `0` (10.4), `summary.verdict` stays `pass`,
and the JSON document of 10.2 keeps every key it has. This line remains the one place the coverage
is stated, and the decoration is not a second one — it says a run measured nothing, never how much it
covered. The labels are in catalog order (8.2, 13.1) and are the same labels a finding heading carries,
so the line names the rules exactly as the rest of the report would. The text wraps at 86 columns with
every continuation indented to the gutter — ten columns narrower than the rest of the report, because
this is a set the reader scans against the catalog rather than a sentence to be read. A policy that
disables nothing prints no such line, and its header is exactly what it was. Narrowing one run with
`--only` or `--ignore` never prints it: those flags choose what to look at in this run and do not claim
the policy checks less, so a coverage a flag made shorter is not a policy statement. The line is human
output only; the JSON document of 10.2 gains no field for it, because a machine reader already has
`policy.preset` and the counts that preset produced.

A finding is at most three lines, and no finding shares a line with another finding or with a rule
id:

```
  ✖  Sensitive files  ·  .gitignore
     .env, .env.local, .env.production, secrets.pem, server.key, .npmrc are not ignored by git
     → funky-secure init --apply
```

The heading carries the severity symbol, the rule's short human `label` and the location — `path`, or
`path:line` when one line is the subject; the message is indented five columns and wraps with a
hanging indent; the action is `→ <command>` at the same five columns, and every `fail` finding
carries one (4.6). A block's heading is the target kind in upper case: `REPO-ROOT`,
`IMPORTER <path>`, `CI`, `MACHINE`.

The rule id is not shown to a human by default. It is a public identifier (6.2) and a name for the
tool, so it stays in the JSON document (10.2), in `--help`, in `explain` and in `scan --verbose`
(11.1). The label is a second field of the same catalog entry (13.1), so the catalog stays the only
source and no second list of names exists to drift.

A target with nothing to report is two lines: the heading, and the count under it at the same five
columns a finding hangs from — `CI` then `     all 6 rules pass` — so a clean block reads like every
other block instead of like a sentence with a colon. Passing rules are counted in `summary` and never
printed one line each (10.1); `--verbose` restores their ids in a single `passing` line. A passing finding
whose `path` is absent is counted in the block of its target rather than dropped: when that target's
blocks are keyed by path, it gets one block of its own headed by the target kind alone, so the count a
block prints and the count `summary` prints name the same set from two directions (#134, T15b).

Skips collapse by target. Two or more skipped findings in one target print one `–` line naming the
rules that were not verified, each once, and the command that expands them, in place of one block per
skip: `funky-secure scan --verbose`. That line counts rules and never the findings behind them — a
rule that could not verify six files is one rule and one name — so its count and the labels it prints
agree. A target with exactly one skipped finding prints that finding's own block, symbol `–`: one
reason and its verifying command fit in three lines, and a human should not have to pass a flag to
read them. Two skips of one rule are not that case: they are two reasons, so they cost the six lines
the collapse exists to save. Neither shape changes the JSON document, and every skipped finding, its
reason and its command, stays behind `--verbose`: a collapse moves the obligation and never drops it. The verdict
counts the rules it did not verify once each and names them, so its count and its names agree even
when a rule could not verify several files: a rule counted twice would be a name the reader cannot
find. A run that emitted no
finding is the one state where that count has nothing to count, and the verdict says `nothing ran`
there instead (0038): the two decorations never share the line, because a skip is a finding and an
unverified rule is a skip.

No rendered line but a command, a write's ledger line and a plan item's reason sentence exceeds 96 columns, and the `not run` line above is
bounded more tightly still, at 86. Messages wrap, never truncate; a command does not wrap at all (10.3). The
ledger line is exempt for its own reason: it names the path, the operation and the SHA-256 of the bytes, and a
digest is 64 fixed characters, so shortening a path around one would misrepresent both — the path is printed
whole there, substituted and never cut. The shortened values are machine paths — the store and
the executable of the `MACHINE` block, whose absolute form is the fact (10.1), a finding's location, a plan item, a
migration's removal line — shortened in the middle with `…` when they do not fit, because their length is not ours
to bound and a fixed cut point keeps the rendering deterministic.

A path segment that follows `Users` or `home` renders as `<user>` — matched case-insensitively, across either
separator, whatever the length and whatever the flag — on every surface that prints a path: the finding's
location, a target fact, the plan list, a plan item's reason line, the apply line, a migration's removal line, and
a refusal that names one. The substitution happens before the shortening, and the threshold that decides whether a
value is shortened never decides whether it is substituted; a sentence, which is what a reason line and a refusal
are, is substituted and never cut, because it has no column bound of its own to fit. A directory
named `Users` or `home` that is not a home is accepted collateral: the rule cannot tell the difference, and a
wrong `<user>` costs a reader nothing while a leaked account costs them. `--verbose` restores length, not the
account, and the JSON keeps the path whole. The one exception is a remediation command, which keeps the absolute
root it needs to be pasteable; that is a known gap, not a licence.

Color is emitted only when `stdout` is a TTY and `NO_COLOR` is unset; the plain text is valid on its
own (Appendix D.1).

Immediately after the title line, one `provenance` line states the preset and its source, whether the
repository declares the quarantine key, and whether the machine was excluded — the same facts as the
JSON field of 10.2, in one line, never a claim about where an effective value came from.

A skipped rule states what was not verified and the command that verifies it, not only the contract
that excluded it: `--scope repo` omitting the machine is a fact a CI reader has to be able to act on
(7.2). When the skips of a target are collapsed — two or more of them — that sentence and its command
live behind `funky-secure scan --verbose`, which the collapsed line names; the obligation moves, it is
not dropped.

A human `scan` ends by naming the next command, not only the verdict. After `summary` and `verdict`, one
`next` block uses the same label gutter and says one of these, in this order, so a report that fits two
of them is never ambiguous: when at least one failing finding carries an `auto` remediation,
`funky-secure init` together with the number of fixes it can make and the fact that nothing is written
yet; when the verdict is `pass` and a finding names a command the reader can run, that command — a run
that lists an action never closes by saying there is nothing to do; when the run emitted no finding at
all, which five zero counters state and which both causes produce — a policy that sets every rule
`off`, and an `--ignore` that names all of them — exactly
`nothing ran, so there is nothing to do: turn a rule back on to measure something`: the fact the
`verdict` line states after its threshold, restated in the block a reader sees last, which names the
act rather than the coverage because there is no coverage to name; when the verdict is `pass`, the run
measured something, and the effective policy sets a rule `off`, exactly
`nothing to do among the rules that ran`, because the unscoped sentence would be a claim about rules
nobody measured and this one names the set it speaks for; when the verdict is `pass`, the run measured
something, and no rule is off, `nothing to do: everything at or above the policy passes`, in the bytes
it has always had; when the verdict is `fail` and no finding is automatic, that the work is manual and
each finding already names its file, line and action. When the block names `init`, a second line names one rule through
`funky-secure explain <rule>`, chosen as the highest-severity failing finding with ties broken by catalog
order, so the two runs over the same state produce the same bytes. The block is human output only: the
JSON document of 10.2 does not gain a field for it, because a reader that wants the plan asks for the
plan (10.5, 11.2.1).

The JSON document of 10.2 is the contract; the human text above is presentation. A minor release may
change that presentation, as long as the report remains valid on its own.

Where that text prints a command, the rendering says which directory the command runs in: when the
reader does not stand at the repository root, a command it prints is prefixed with the directory it
runs in — as `(cd "<the repository root>" && <command>)` — at both places it prints one, the finding's
action line and the `next` block, so one command has one spelling in one report; at the repository
root nothing is added; and a line that is not a command of a tool this tool prints commands for
(`pnpm`, `git`, `corepack`) is printed unchanged. The prefix assumes a shell that can reach the
repository's volume, because it is a `cd` into an absolute directory and not a change of volume. The
tool renders it only for a reader who stands below the repository root, and both the root and the
reader's directory come from one invocation — the root is that directory itself, or the git top level
that directory answers — so the root and the reader's directory are on one volume whenever the invocation is not an
alias: no flag, no positional and no config key carries a root. An alias that
resolves one directory on another letter — a `subst`, a junction, a disconnected UNC mapping — is a
limit this contract states rather than measures, and nothing here claims it safe. The directory is
absolute because on `cmd` a grouped `cd` is not a subshell: the first line would leave the reader at
the root, and a relative spelling in the second would resolve one level above it and never run. A
command is never wrapped, however long it is. The 96-column ceiling exists so a reader can follow a
line, and it yields to the one line whose purpose is to be pasted, because every way of splitting one
loses it: a line that opens with `&&` is a parse error on `cmd` and on `bash` alike, on `cmd` a line
that ends with it is fatal too, and a break inside the quoted directory is legal on `bash` — which
then runs the fragments instead of the command. So the ceiling governs every other line but the ledger line of a
write, which states the path whole beside a 64-character digest and is exempt above, and this one governs
itself. The breakage predates the directory, since a deep path already exceeded the ceiling;
stating the directory is what brought it to every command printed below the root.

### 10.4 Exit codes

| Code | Meaning |
|---|---|
| `0` | No finding at or above `--fail-on`. Skips and infos do not fail. |
| `1` | At least one policy violation at or above `--fail-on`, **and** an unavailable required probe under `--strict-probes`, which is an `error` finding like any other. |
| `2` | The tool could not answer: bad usage, unreadable input, malformed config. Never used for a policy violation, never used for a refusal, and never for a probe that did not answer: that is a finding, and a finding is `1` (I-83's neighbour, `#414`). |
| `3` | The tool understood the situation and refused to act: the branch is the default one, the target is dirty, the foreign lockfile is the only one. Nothing was written. |

`2` is the fail-closed code and `3` is the refusal: an exit code names exactly one thing, so a script
or an agent can tell a decision from a crash without parsing text. A refusal is a policy outcome, which
is why it cannot share the code the specification reserves for a question the tool could not answer; it
is not a `1` either, because no finding crossed the threshold and nothing about the repository was
judged. A CI job that only distinguishes zero from non-zero still behaves correctly, and a job that
cares can tell all four apart.

Exit codes are a machine contract, not a user interface. Every message a human reads — usage error,
config error, refusal, tool failure — leads with the action and puts the internal diagnosis after a
`reason:` label. A refusal that begins with the reason it could not check the
branch is a defect of the same class as a stale help text: it leaves the reader to translate.

### 10.5 `--fail-on`

`--fail-on error` (default) | `warn` | `info` | `none`. `none` is the pure-reporting mode: `init`'s
planning and `explain` use it internally and do not expose the flag (`scan` is the only command that
accepts it, 11.1). The flag changes the verdict only; every finding is always reported.

---
