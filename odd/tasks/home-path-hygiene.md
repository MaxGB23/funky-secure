# home-path-hygiene — take the account name out, and make the next one impossible to paste in

Executes `B21` of `odd/tasks/open-backlog.md`. Measured on `563f9fe`, 2026-12-11. Two `J1` judges rejected the
first version of this plan; both verdicts are kept under `## Log`, and what survived is smaller and correct where
that one was wrong.

## Specs

**S1 — the exposure, measured over every tracked file rather than over the markdown.** The maintainer's account name
appears **20 times on 19 lines across 7 tracked files** — `odd/evidence/e1-e8.md` 6, `docs/learn/commands/init.md` 5,
`odd/tasks/post-release-debt.md` 5 on 4 lines, `odd/tasks/repository-debts-closeout.md` 1,
`odd/tasks/open-backlog.md` 1 (a verbatim quote of the owner), `odd/tasks/gate-advisories-closeout.md` 1,
`docs/learn/commands/migrate.md` 1 — and **17 commits** introduced or removed it. Six of those occurrences ship inside `v0.16.0`'s
tarball, because `docs/learn/` is in the `files` contract. Four of the 19 lines spell it inside JSON, as
`Users\\<user>`, which is why a naive pattern misses the form that already leaked.

**S2 — there is more than one segment in the tree, and the first plan counted five.** Measured over `git ls-files`:
the account name 19, `me` 5 (`tests/probes.test.js`), `you` 2, `…` 2, `someone` 1 (`tests/report.test.js`),
`runneradmin` 1 and `...` 1. `me` and `someone` are placeholders already; `runneradmin` is GitHub's runner account,
captured from a real run, and it is a real name in the sense that matters here. The fix applies the convention the
repository already carries — `docs/cli.md:403` prints `C:\Users\…\pnpm.exe` — and it does not invent a second one:
**`<user>` replaces every occurrence**, because it is ASCII, copyable, and unambiguous inside a JSON string.

**S3 — the pattern is pinned here, and it knows where a segment ends.** The gate matches
`/Users[\\/]+(<[A-Za-z0-9_-]+>|[A-Za-z0-9_….-]+)/i`: case-insensitive, because Windows paths are and
`c:/users/<name>/` is an ordinary way to write one; one or more separators, so the doubled backslashes of JSON are
eaten rather than missed; a placeholder in angle brackets is its own alternative, so `<user>` inside a JSON string
is captured whole instead of splitting at `>`; and a bare segment stops at `>`, which is what makes `C:\Users\you>`
yield `you` rather than `you>` and the rest of the sentence. The first pattern written here failed exactly there, on two
lines that were correct, which is why the two alternatives are named rather than left to a character class. A line is read on its own and a match may not cross a line
break. The accepted segments are `…`, `...`, `you`, `me`, `someone`, `<user>`, `<name>` and `<username>`, compared
for equality with the capture — not by prefix, so `members` is not `me`. **A hit whose capture ends at a character
that is not a path byte, or that reaches the end of the line, is a defect in this gate: it is reported, never
answered by widening the list.** That is the rule which keeps the list from acquiring its first real value, which is
exactly what `runneradmin` did when the first version of this plan blessed it.

**S4 — the obligation is a human's, and the list's home is where the gate is explained.** `docs/README.md` opens by
calling itself "a map, not a contract", so the allowlist goes to `docs/testing.md` beside the admission rule, and to
`I-118`; the map stays a map. The list may grow only with a **placeholder** — ASCII, copyable, inside markup or an
ellipsis, never a plausible account string — and `me` and `someone` are entries this batch justifies in writing or
replaces with `<user>`, because they have that shape and no markup. A real account is never an entry: it becomes
`<user>`. The gate cannot enforce that distinction — `someone` is an ordinary word and so is any account name — and
this plan does not claim it can: the rule goes into `CONTRIBUTING.md`'s checklist, where a person is the mechanism,
and the page exists so a blocked contributor finds the answer without opening a test.
**S5 — the owner's own words are corrected, by his instruction, and the correction is marked.** `L14` quotes him
saying the name. It still reaches upstream, `odd/` or not, and his ruling of 2026-12-11 is that the word becomes
`mi usuario` and that being this strict about a real Windows account in a record is not warranted. The spot is marked
`[redacted]`, and a new Log entry carries the instruction and the override: this is the one case where the
append-only rule yields, and it yields visibly and in writing.

**S6 — the source is out of scope and named as the ceiling.** `src/lib/render-human.js` shortens a long path by
keeping its **head**: `C:\Users\<user>\AppData\Local\pnpm\bin\pnpm.exe` renders as
`C:\Users\<user>\AppData\Lo…pnpm\bin\pnpm.exe`, so the account survives the shortening and every future capture from a
Windows machine is born carrying it. That is a behaviour change with a spec behind it (`docs/spec/report.md` 10.3
says only "shortened in the middle with `…`"), so it does not ride in this batch: it becomes `B23`, and this plan
says so rather than claiming the tree is now clean by construction.

## Tasks

**PR 1 — the redaction, and nothing else.** Green on its own, reviewable by eye, no lint in it.

| ID | Spec | What | Commit |
|---|---|---|---|
| T1 | S1, S2, S5 | `<user>` in the 20 occurrences across the 7 files, the captured runner path in the task record → `C:/Users/<user>/`,
`L14`'s quotation corrected to `mi usuario` and marked `[redacted]`, and one appended Log entry in
`open-backlog.md` carrying the owner's instruction and the override. This plan document is the eighth file: its own
examples are written in placeholders for the same reason | 1 |

**PR 2 — the gate, judged on its doctrine rather than on the diff it was tuned to.** No substitution rides with it.

| ID | Spec | What | Commit |
|---|---|---|---|
| T2 | S3, S4 | One assertion in `tests/docs-contract.test.js`: it calls `trackedFiles(createCollector(), ROOT)` from
`src/lib/git.js` — the helper that already runs `ls-files -z` from the repository root and answers `null` instead of
throwing — inside the test body and never at module scope, so a git refusal reddens one test instead of unloadable
the file. It asserts `files.length >= 300` and, against a fixture built by concatenation, that a known hit is found,
because a gate that compares nothing is green for ever. Binary files are skipped through
`git check-attr --stdin -z binary`, not a hand-kept extension list. The file header says it "never spawns a process"
and `docs/testing.md:78` names absolute reads as its only exception: both are amended in this commit, and so is
`.gitattributes:6`'s "Nothing here ships a binary today", which `docs/images/diagram.jpg` contradicts. The allowlist
and its justification live in `docs/testing.md`; `I-118` is free and carries the decision | 1 |
| T3 | S3 | Eight mutations in a scratch checkout, each recorded with its output: a pasted `Users\<user>`, a
doubled-backslash JSON path, `c:/users/<user>` in lowercase, `<user>` inside a JSON string, a segment followed by
`.`, a path wrapped across a line break, the same command launched from `src/`, and a hit reported for every line
rather than the first. The message prints location, column, hit count, capture length and whether the match crosses a
line break — never a byte of the segment | 2 |
| T4 | S3 | `docs/validation.md`: the blind spots (`/home/`, `%USERPROFILE%`, `~`, a name in prose with no `Users` in
front) and the mutation table, written after T3 ran, in the shape that page already uses for the learn-path gate | 2 |

**PR 3 — one row, no work.** `B23` in the backlog: the renderer keeps the account name in the head of a shortened
path, spec-first, not scheduled.
## Checks

Per PR: `node --test`, `node bin/funky-secure.js scan --scope repo --fail-on warn`, `node scripts/pack-guard.js`.
PR 1 states the packed delta honestly: the six packed occurrences sit inside fenced blocks, so `<user>` (6 characters)
for the name (5) makes the artifact **about 6 B larger**, and no ceiling moves — the first plan said "shrinks", which
is false. PR 2's gate is green at the tip and red on every mutation.

## Log

- L1 — the owner's words, 2026-12-11: "vamos con el nombre, qué te parece, el nombre lo eliminamos rapidamente, es
  sencillo, el gate requiere ser cuidadosos, debe funcionar. No metemos en cola mas cambios para poder revisarlos
  bien". This batch is the name and the gate, and nothing else.
- L2 — both `J1` judges rejected the first plan, and the record keeps what they found. It measured only markdown, so
  five `me` segments and one `someone` in `tests/` would have kept the gate red on files it never named; its pattern
  would have missed the doubled backslashes that already leaked, four times; it made the gate fail on its own
  document, which quoted a sample segment; it walked the filesystem instead of `git ls-files`, so untracked scratch
  would decide a committed gate; it inherited a "shrinks" that is false; and it would have redacted a Log line with
  no authority. Both judges independently named the same first finding, which is why this version measures over
  `git ls-files` and normalises the backslashes.
- L3 — the owner's ruling on the Log line, 2026-12-11: "esto no tiene sentido, debes reemplazar la palabra por 'mi
  user' o algo así, esto sigue llegando a upstream. Aunque sea odd, mis palabras se deben corregir tambien, es
  entendible 'mi user' u otra cosa, no hay que ser tan detallados ni estrictos en algo sensible de un user real de
  windows". `S5` is that ruling, and the append-only rule yields once, visibly, in writing.
- L4 — both judges reviewed the redaction and the gate design. The gate design judge measured what the stated
  pattern actually does and found it red on the tree it was written for: `C:\Users\you>` had no segment terminator
  and swallowed the rest of the sentence, and `<user>` inside JSON split at `>`. Both are now pinned by the pattern in
  `S3`, and the rule that a hit ending outside a path byte is a defect in the gate — reported, never answered by
  widening the list — exists because that is how an allowlist acquires its first real value. It also found that
  `docs/README.md` calls itself a map rather than a contract, so the allowlist moved to `docs/testing.md`; that the
  spawn belongs inside the test body through the existing `trackedFiles` helper, because a git refusal must redden one
  test and not unload the file; and that `docs/validation.md` records an act that has happened, so it is written after
  the mutations run rather than promised in the same commit.
- L5 — landed as #670 (`fdd9adc`) and #671 (`088bf31`), six commits in all: `0234df7`, `39982a2`, `7eab1a7`,
  `238f55e`, `5cceeaf`, and the merges that carried them. When this Log was written it named none of them, and the
  previous batch's `L15` had already called that a defect; this entry closes it. The gate stands at 376 text files,
  46 hits and 0 offences, and its red path is proved by mutation — deleting the line that records an offence reddens
  the test — rather than by the memory of a mutation someone ran once.
