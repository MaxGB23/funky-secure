# start

`start` tells you what to type next in a folder. Not what is wrong with it - that is `scan`'s question. This page
is about the first command, and about the moment it has nothing left to say.

## What it answers

*What do I type next, in this folder?* One answer: the steps that still apply, numbered in the order that makes
them work. It does not say whether your project is good. It says which commands come next, and why that order is
the order.

## What it does

It reads the folder it stands in - whether this is a git repository, whether it has a commit, a manifest, a
lockfile, another manager's lockfile, a version that floats, the block `init` manages - and prints the steps that
are still missing. It writes nothing at all, installs nothing, and touches nothing on the machine. It accepts
`--help` and no other flag: a flag that belongs to another command is a usage error, and the two lines it prints
name the command that does take it. Where the list was derived from a repository it adds `why this order`; the three-step boot list does not get it,
because there is no order to justify yet. Then comes the coverage block of the preset its last step recommends,
and the closing line is what to read if a writer refuses a step. Every flag, and what each step means, is in
[`../../cli.md`](../../cli.md).

Inside a repository it answers for the repository, not for your folder: every path it prints is spelled from where
you stand, so one that points at the root starts with `../`. At the root no path needs one, and a folder that is not a
repository gets the short list that starts one.

## When you use it

- The first time you open a folder you have not set up. This is the command that tells you where to begin.
- After each step it printed. The list is read from the folder, so it changes as the folder changes, and a step
  you have finished is a step it no longer prints.
- When you do not know whether a folder is a repository, has a manifest, or has a lockfile. It answers all three
  in one look, in the order they have to be fixed.

## When it is superfluous

The command is read-only, so running it never costs more than a second - but harmless is not the same as useful,
and three facts make it the second one.

- **It cannot fail, so it is not a check.** It exits `0` in every state, including a repository that needs
  nothing: I ran it in two folders, one with seven steps left and one with none, and both left `$?` at `0`. A `0`
  from `start` means "I answered", never "your project is fine". If your question is whether the project is fine,
  this is the wrong command; `scan` is the one with a verdict.
- **Past the start, the whole answer is one line.** It says `the repository is past the start; the next step is
  funky-secure scan --preset starter` and prints no list at all (the second capture below). At that point it has
  nothing the report's own `next` block does not already say.
- **The last step of the repository plan is a scan.** `funky-secure scan --preset starter` closes the plan built
  from a repository - not the three-step boot list, which ends by asking you to run `start` again. So
  a reader who has just followed the plan and is now wondering whether to run `start` again is wondering whether
  to be told to scan a second time. And the failing report on [`scan.md`](scan.md) shows the `next` block naming
  `funky-secure init` for the fix it can make: the same advice, from the report itself.

The concrete case: you already followed the list, committed the writes, and `scan` prints `next  nothing to do`.
Then `start` prints its one past-the-start line, and you have learned nothing you did not already know.

## What you will see

This ran in a scratch repository in the system temp directory: `git init`, one commit, a `README.md`, and no
manifest. The plan starts at `pnpm init` because the two git questions are already answered.

```
funky-secure start  ·  guidance, nothing is written

  1  pnpm init
  2  funky-secure init --apply  plan the 2 writes
  3  git add pnpm-workspace.yaml .gitignore && git commit -m "chore: apply funky-secure"
  4  pnpm add <your first dependency>
  5  git add package.json && git commit -m "chore: add the first dependency"
     if the manifest already declares the package, this commit has nothing to do and exits 1
  6  git add pnpm-lock.yaml && git commit -m "chore: track the lockfile"
  7  funky-secure scan --preset starter

  pnpm does not come with Node; if it is not on your PATH, see https://pnpm.io/installation

why this order
  the workspace block has to exist before the install that reads it, and a lockfile can
  only exist after the first add
  a writer refuses a tree with uncommitted work, so the commit after the writes is what lets the next one run

not run  7 of 13 rules; off by policy: Environment files, Pinned actions, Bot
         auto-merge, CI install flags, pull_request_target, Workflow permissions,
         Workflow run artifact
         a policy decision, not a skip or a missing rule; --preset strict turns none
         off by itself; the starter preset asks only the day-zero questions

  if a writer refuses, funky-secure explain <rule> names the reason; pass --allow-dirty only when you understand it
```

It exited `0`, and a `git status --porcelain` in that folder printed nothing afterwards: the title line promised
"nothing is written", and the folder agrees.

If you are standing in a subdirectory, the plan is the same plan and its paths are written for the folder you
are in. This is a repository with a manifest at its root and one member under `apps/web`, both committed, asked
from `apps/web`:

```
funky-secure start  ·  guidance, nothing is written

  1  funky-secure init --apply  plan the 3 writes
  2  git add ../../package.json ../../pnpm-workspace.yaml ../../.gitignore && git commit -m "chore: apply funky-secure"
  3  pnpm -C ../.. add <your first dependency>
  4  git add ../../package.json && git commit -m "chore: add the first dependency"
     if the manifest already declares the package, this commit has nothing to do and exits 1
  5  funky-secure pin --apply  pin the ranges package.json declares
  6  pnpm -C ../.. install --lockfile-only
  7  git add ../../package.json && git commit -m "chore: pin the ranges"
  8  git add ../../pnpm-lock.yaml && git commit -m "chore: track the lockfile"
  9  funky-secure scan --preset starter

  pnpm does not come with Node; if it is not on your PATH, see https://pnpm.io/installation

why this order
  the workspace block has to exist before the install that reads it, and a lockfile can
  only exist after the first add
  a writer refuses a tree with uncommitted work, so the commit after the writes is what lets the next one run
  the workspace block governs the dependencies added next, and pin is what clears the ranges already in the manifest

not run  7 of 13 rules; off by policy: Environment files, Pinned actions, Bot
         auto-merge, CI install flags, pull_request_target, Workflow permissions,
         Workflow run artifact
         a policy decision, not a skip or a missing rule; --preset strict turns none
         off by itself; the starter preset asks only the day-zero questions

  if a writer refuses, funky-secure explain <rule> names the reason; pass --allow-dirty only when you understand it
```

Two things in that list are worth knowing, and neither is a mistake. `../../` names a file two folders up,
because `git add` reads its paths from the folder you are standing in — and the files this plan writes are the
repository's, not the member's. And `-C ../..` is what makes `pnpm add` and `pnpm install` act on the root
manifest: pnpm takes the nearest manifest at or above your folder, which would be `apps/web/package.json`, and
the plan's own writes land at the root. At the repository root itself the list carries neither, and reads
exactly like the first one.

The same command in a folder where everything has been done - manifest, workspace block, ignore block, lockfile,
all committed:

```
funky-secure start  ·  guidance, nothing is written

the repository is past the start; the next step is funky-secure scan --preset starter

not run  7 of 13 rules; off by policy: Environment files, Pinned actions, Bot
         auto-merge, CI install flags, pull_request_target, Workflow permissions,
         Workflow run artifact
         a policy decision, not a skip or a missing rule; --preset strict turns none
         off by itself; the starter preset asks only the day-zero questions
```

Also exit `0`. One line of answer, then the coverage block, which describes the preset and not your
repository. The block's last line is the lever: those seven were switched off by a policy decision, not
skipped and not missing, and `--preset strict` turns none off by itself. `by itself` is the whole
claim: the flag turns nothing off on its own, and a repository whose own settings switch a rule off
keeps it off even under `strict`.

`start` takes no other flag, and the refusal is short:

```
funky-secure: drop --preset or pass it to scan or init
reason: --preset is not accepted by start (accepted by scan, init)
```

Exit `2`, and nothing was written either, because a usage error never reaches the folder.

The numbers are positions in this repository's list, not names: when a step drops out, the ones after it
move down, so the shorter list after the first step is numbered from 1 again. Read the line, not the number.

Beside the pin step the plan sometimes names manifests beyond the root: those are the ones that step writes,
and it names only the ones it will write — a member whose versions are already exact is not named. A
repository with nothing beyond the root prints no such line.

## What you do next

Run step 1, then run `start` again: the numbering is not decoration, and the shorter list after the first step is
the proof. When the answer is the one-line past-the-start version, the command has handed you to `scan`. Read
[`03-reading-the-output.md`](../03-reading-the-output.md) for the shape of that report, and [`scan.md`](scan.md)
for the command itself.

**Adds:** the decision in place of the description: two folders side by side, seven steps and one line, both
exit `0` - so the plan is advice to re-run after each step, never a check on your repository.

---

Next: [scan](scan.md), the audit the plan ends at.
