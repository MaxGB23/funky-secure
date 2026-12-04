# pin

`pin` writes the versions your lockfile has already resolved into `package.json`, so a floating range becomes one
version. It is the first command on this path that changes a dependency line, and the only one that exists to
remove a freedom rather than a file.

## What it answers

*Which of my floating ranges can be made exact right now, and to which version?* The answer is a list of
`from → to` pairs, and every `to` is a version `pnpm-lock.yaml` already records - the tool never guesses one. It
answers the other half in the same breath: the ranges it cannot pin appear under `not pinned`, with the reason.
Nothing here is judged: there is no verdict, no severity and no report.

## What it does

With no flag it plans and stops. It reads `pnpm-lock.yaml` and the `package.json` of every importer that lockfile records - the root and each member, which is the same set the `exact-versions` rule compares against - and prints a plan whose title line says `plan only (nothing has been written)`. With `--apply` it rewrites **every one of those manifests that declares a range**, one write per manifest, and prints the absolute path and the SHA-256
of the bytes it wrote for each, as `write  <path>  set exact versions  <digest>`. One write per file is the shape of the
change: indentation, key order and line endings survive, and only the specifiers move. The set of files is the
lockfile's importer keys, never the workspace's members: a template's `cli/template/base` is an importer and not a
member, and it is written or not written by the same rule as the rest. An importer with no `package.json` on disk
declares no range, so it has nothing to write and nothing to report. `--root-only` is the narrower scope on purpose:
the root manifest alone, and the importers it did not write named under `not pinned` with their count. The plan's
`next steps` is always `pnpm install --lockfile-only`, because an exact specifier leaves the lockfile recording the
range it replaced, and the tool never runs an install itself. It refuses, exit `3`, writing nothing, when **any** of
the manifests it would write carries uncommitted changes - the check runs over the whole target set before the first
byte, so a dirty second member stops the root's write too - and when it cannot read the working tree at all. Outside a
git repository that refusal arrives with `pass --allow-dirty` as the action, and nothing is written either. Every
flag, and the cases it deliberately leaves alone, are in [`../../cli.md`](../../cli.md).

## When you use it

- When `start` prints it. In a folder with four floating ranges, step 4 of `start`'s plan was
  `funky-secure pin --apply  pin the ranges package.json declares`. In a workspace whose lockfile records
  importers other than the root, that step is the same one, with an unnumbered line under it naming them:
  `pin writes the lockfile importers packages/a and packages/b`. Those are the manifests the next step
  writes - the root one and theirs - not a limit to read afterwards.
- After a report shows `⚠  Dependency ranges`. The report prints one `→ pnpm pkg set ...` line per finding, and
  this is that change once, for all of them.
- Before the commit, not after. The plan is the diff, so the moment to read it is before `--apply`, and the commit
  line `start` prints is what records the result.
- When the answer is no. `not pinned` is the plan telling you a range needs an install first, which is a fact
  about your lockfile and cheaper to read than to discover halfway through a release.

## When it is superfluous

- **Once the manifest is exact, the plan is one line and zero writes.** I ran `--apply` twice in a row; the second
  run printed `would not write` for the same file under `keep exact versions   (3 specifiers are already exact)`,
  `summary  0 writes · 1 already at policy · 0 conflicts`, and exited `0`.
- **A range the lockfile never recorded cannot be pinned.** I added `lodash@^4.17.21` to the manifest with no
  record for it. `pin` pinned the other three, printed `lodash (dependencies) floats and the lockfile records no
  version, so it is not pinned`, and exited `0`. The route there is an install first, and it is the report's own
  line: `pnpm install --lockfile-only && funky-secure scan --only exact-versions`. That route needs a lockfile the
  scan can read: when the reader refuses the file's shape — an unsupported `lockfileVersion` is one — the
  install leaves you where you started, so the finding names the manifest edit instead of printing a step that
  cannot clear it (RFC 0043).
- **Its exit code is not a check.** I never saw a `1` from it. The outcomes were `0` (a plan holding one write),
  `0` (the write, on a clean tree), `0` (nothing left to write) and `3` (refused) - so a pipeline that gated on
  `pin` would be green in every state, including the state where there was nothing to pin. The check is
  `scan --only exact-versions`, which is also the command that names the install after the write.
- **The step after the write is printed twice anyway.** Immediately after a successful `pin --apply`,
  `scan --only exact-versions` reported three warnings - `left-pad is 1.3.0 in package.json but ^1.3.0 in
  pnpm-lock.yaml` - and its `next` line was `pnpm install --lockfile-only`: the same string `pin`'s own
  `next steps` had just printed. `pin` removes the typing, not the step.
- **A dirty target is a stop, not a wait.** `funky-secure: commit package.json or pass --allow-dirty, then re-run`
  and `reason: refusing to write over uncommitted changes: package.json`, exit `3`, nothing written. In a workspace
  the refusal covers every manifest the plan would write, so a dirty `packages/b/package.json` prints
  `commit packages/b/package.json or pass --allow-dirty, then re-run` and stops the root's write too. Running it
  again prints the same two lines; the cure is a commit, and the plan could not make that decision for you.

So the command is superfluous in exactly the two states its own summary names: `0 writes · N already at policy`,
and `not pinned` with no write at all. Both end in one printed line and exit `0`.

## What you will see

Five runs. The first four are a single-package scratch repository in the system temp directory - a `package.json`
declaring `left-pad@^1.3.0`, `is-odd@^3.0.1` and `typescript@~5.9.2`, a `pnpm-lock.yaml` recording all three, and one
commit - and the fourth is the same repository with one dependency added to the manifest and no version recorded for
it. The fifth is a workspace. The plan, with nothing written (`git status --porcelain` printed nothing afterwards):

```
funky-secure pin  ·  preset baseline  ·  plan only (nothing has been written)

would write
  C:\Users\cb147\AppData\Local\Temp\gp3qojzH\ga0ZQddv\fs-learn-capture-40407\pin-a\package.json
    set exact versions   (pins 3 specifiers to the version pnpm-lock.yaml records)

summary  1 write · 0 already at policy · 0 conflicts

next steps
  pnpm install --lockfile-only

pins
  dependencies.left-pad  ^1.3.0 → 1.3.0
  dependencies.is-odd  ^3.0.1 → 3.0.1
  devDependencies.typescript  ~5.9.2 → 5.9.2
```

Exit `0`. The same command with `--apply`, in the same folder:

```
funky-secure pin  ·  preset baseline  ·  applying the plan below

would write
  C:\Users\cb147\AppData\Local\Temp\gp3qojzH\ga0ZQddv\fs-learn-capture-40407\pin-a\package.json
    set exact versions   (pins 3 specifiers to the version pnpm-lock.yaml records)

summary  1 write · 0 already at policy · 0 conflicts

next steps
  pnpm install --lockfile-only

pins
  dependencies.left-pad  ^1.3.0 → 1.3.0
  dependencies.is-odd  ^3.0.1 → 3.0.1
  devDependencies.typescript  ~5.9.2 → 5.9.2
write  C:\Users\cb147\AppData\Local\Temp\gp3qojzH\ga0ZQddv\fs-learn-capture-40407\pin-a\package.json  set exact versions  23acc4591b730849925b7a0dd091130f3adbe7a9bc0a432e50681c55b22bca53
```

Exit `0`, and `git diff` in that folder showed three lines changed and nothing else: `"left-pad": "^1.3.0"` became
`"left-pad": "1.3.0"`, and the two others the same way. The plan is printed before it is performed, and the title
line and the one `write` line are the only difference between the two runs above.

Running `--apply` a second time, on the state the first one produced:

```
funky-secure pin  ·  preset baseline  ·  applying the plan below

would not write
  C:\Users\cb147\AppData\Local\Temp\gp3qojzH\ga0ZQddv\fs-learn-capture-40407\pin-a\package.json
    keep exact versions   (3 specifiers are already exact)

summary  0 writes · 1 already at policy · 0 conflicts
```

Exit `0`, and no `next steps`: there is no step after nothing.

The fourth run is a different scratch repository, identical except for one dependency added to the manifest that
the lockfile never recorded:

```
funky-secure pin  ·  preset baseline  ·  plan only (nothing has been written)

would write
  C:\Users\cb147\AppData\Local\Temp\gp3qojzH\ga0ZQddv\fs-learn-capture-40407\pin-c\package.json
    set exact versions   (pins 3 specifiers to the version pnpm-lock.yaml records)

summary  1 write · 0 already at policy · 0 conflicts

next steps
  pnpm install --lockfile-only

pins
  dependencies.left-pad  ^1.3.0 → 1.3.0
  dependencies.is-odd  ^3.0.1 → 3.0.1
  devDependencies.typescript  ~5.9.2 → 5.9.2

not pinned
  lodash (dependencies) floats and the lockfile records no version, so it is not pinned
```

Exit `0`: three ranges it can write, one it cannot, and the sentence that says which is which.

The fifth run is a workspace: a root manifest and two members, `packages/a` and `packages/b`, each declaring one
range the lockfile records. With no flag, one `pin --apply` writes all three manifests:

```
funky-secure pin  ·  preset baseline  ·  applying the plan below

would write
  C:\Users\cb147\AppData\Local\Temp\gpX53lCB\ga8uWcpJ\fs-0045-92PTaV\package.json
    set exact versions   (pins 1 specifier to the version pnpm-lock.yaml records)
  C:\Users\cb147\AppData\Local\Temp\gpX53lCB\ga8uWcpJ\fs-0045-92PTaV\packages\a\package.json
    set exact versions   (pins 1 specifier to the version pnpm-lock.yaml records)
  C:\Users\cb147\AppData\Local\Temp\gpX53lCB\ga8uWcpJ\fs-0045-92PTaV\packages\b\package.json
    set exact versions   (pins 1 specifier to the version pnpm-lock.yaml records)

summary  3 writes · 0 already at policy · 0 conflicts

next steps
  pnpm install --lockfile-only

pins
  package.json
    dependencies.left  ^1.3.0 → 1.3.0
  packages/a/package.json
    dependencies.left  ^1.3.0 → 1.3.0
  packages/b/package.json
    dependencies.right  ^2.0.0 → 2.0.1
write  C:\Users\cb147\AppData\Local\Temp\gpX53lCB\ga8uWcpJ\fs-0045-92PTaV\package.json  set exact versions  f12d1341f372d9bb669977c80bd934c0f58715bfef4f8a46d4b2eecc042ac976
write  C:\Users\cb147\AppData\Local\Temp\gpX53lCB\ga8uWcpJ\fs-0045-92PTaV\packages\a\package.json  set exact versions  f12d1341f372d9bb669977c80bd934c0f58715bfef4f8a46d4b2eecc042ac976
write  C:\Users\cb147\AppData\Local\Temp\gpX53lCB\ga8uWcpJ\fs-0045-92PTaV\packages\b\package.json  set exact versions  f64a7c5ba75f5d99850f6e085b9e21076e74d649e323042cea7490468d6d5d22
```

Exit `0`, one `write` line per manifest, and the `pins` block grouped under the file each pin was written to: two
members can declare the same name with two recorded versions, so a flat list could not say which line belongs to
which write. The root and `packages/a` carry the same digest because their bytes are identical. A second `--apply`
over that state is the summary `0 writes · 3 already at policy · 0 conflicts`, one `keep exact versions` line per
manifest - no writes and no `next steps`.

`--root-only` is the narrower scope, for a repository that wants it on purpose: the root manifest is written, the
members are not, and the limit is named with its count instead of being left to discover.

```
funky-secure pin  ·  preset baseline  ·  plan only (nothing has been written)

would not write
  C:\Users\cb147\AppData\Local\Temp\gpX53lCB\ga8uWcpJ\fs-0045-92PTaV\package.json
    keep exact versions   (1 specifier is already exact)

summary  0 writes · 1 already at policy · 0 conflicts

not pinned
  2 lockfile importers not pinned (packages/a, packages/b): pin writes the root importer only
```

That run is the state after the workspace above was written, which is why it plans no write; on a floating tree the
same flag prints the root manifest under `would write` and the same two importers under `not pinned`. The narrower
scope is narrower and never quieter.

## What you do next

Follow `next steps`, which is `pnpm install --lockfile-only`: between the write and that install,
`scan --only exact-versions` reports three warnings, one per specifier, and its `next` line is the same command.
[`../../cli.md`](../../cli.md) states the pin is complete only once the install has re-recorded the lockfile, and
that scan line is how you watch it happen. Commit with the line `start` prints for the commit
(`git add package.json pnpm-lock.yaml && git commit -m "chore: pin the ranges"`). When the plan says
`not pinned`, the install comes first and the pin second, in that order.

**Adds:** the moment the plan decides between a pin it will write and a range it cannot - three specifiers
written, one left under `not pinned` with the reason, `--apply` twice with `0 writes` the second time - plus the exit
codes that show `pin` is a repair and never a check, and the workspace run where one `--apply` writes three manifests
and `--root-only` writes one and names the two it did not.

---

Next: [migrate](migrate.md), the command that removes the other manager's lockfile.
