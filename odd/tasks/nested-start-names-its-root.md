# The test Finding A never got, and a field finding the record refutes

Two blind rounds refuted two drafts of this plan. What survived is smaller than what either draft promised:
one missing test, and one field finding that the repository's own record answers against itself. The nested
output question that both drafts wanted to turn into an RFC is **the owner's**, and it is asked, not
decided here.

## Specs

**S1 — how the work runs.** The owner, 2026-12-06: «Empecemos, apoyate de jueces para planes y
afirmaciones, J en odd, etc». A blind plan judge runs **before the first write of this feature**; it ran two
rounds and refuted both drafts (L5, L6).

**S2 — nothing stays open without evidence.** The owner, standing: «no me gusta dejar pendientes ni nada
abierto, siempre quiero tener todo con evidencia y justificado». A pending closes with a measurement or a
record; silence is not a closure.

**S3 — Finding A, as the 0.15.1 round stated it.** «con `patchedDependencies`, el aviso de rango flotante
imprime `pnpm install --lockfile-only && funky-secure scan --only exact-versions`; ejecutado literalmente
deja los mismos 2 avisos y árbol limpio (no-op)».

**S4 — what closes it.** `src/rules/exact-versions.js:525` returns `unreadableRoute` **before** the generic
resolve at `:526-530`, so a lockfile the reader refused never prints the dead resolve — that is issue #601's
fix, pinned by `tests/rules/exact-versions.test.js:810`. And `0044` made the section readable
(`src/lib/lockfile.js:39`), so the refusal S3 measured no longer exists here; `I-104` records it. The one
thing no test pins is the case where the version **was** read with a patch suffix: it must take the
per-importer route of `exact-versions.js:532`, not the generic one. The T5 round proves that route works
(`M:/pruebas/funky-secure-report/ronda-dc546fc.md:136-149`, 2 warnings → 1, `patch_hash` unchanged) but it
ran in `$TEMP/fs-t5-patch` (`:98`), and its own closing line calls it «la fixture desnuda» (`:157`), so it is
not what closes S3.

**S5 — the nested case, as the 0.15.0 field round stated it.** `start` asked from a directory inside a
repository roots its plan at the repository's root, prints paths carrying `../`, writes
`pnpm-workspace.yaml` at that root, and — the report adds — step 2's `git add -A && git commit` is
"cwd-scoped". Source: Engram observation 1859.

**S6 — the record that answers it, sentence by sentence.** (a) `docs/spec/commands.md:304-316` states the
rebase in words — rows 5, 10, 14 and 15 rebase every `git add` path, rows 2, 6, 7, 9 and 13 carry
`-C <the repository root, from here>` — and says of rows 1, 3, 4, 8, 11, 12 and 16 — including row 3 — that
they «print the same bytes wherever they are asked from», because «row 3 stages the whole tree». The
"cwd-scoped" step is therefore recorded as conforming, not as mixed scope. (b) `rfcs/0043-the-printed-route-is-followable/rfc.md:90-97`
measured this exact run: «A git repository at the ancestor with zero commits and one manifest one level
down. `start` from the child printed seven steps rooted at the ancestor, the first being `pnpm -C .. init`.
All seven were executed where a reader pastes them … each exited `0`». (c) `src/commands/start.js:324`
prints `git init` only when `repo?.inGit !== true`, so a nested directory owes none. What no record states is
whether the plan should **say in words** which root its `../` paths are relative to — a wording question,
not a defect, and 0043 D3 chose not to.

**S7 — the rule a behaviour change follows here.** `AGENTS.md`: a behaviour change starts in `docs/spec/`, in
its own pull request; behaviour the record never decided starts with the next numbered RFC under `rfcs/`,
opened as `draft`, and becomes `accepted` when the owner agrees (`rfcs/README.md:97`).

**S8 — the companion claim, and where it came from.** `src/lib/render-human.js:637` is «The block a human
`scan` ends with», built at `:658` and reached only from `src/commands/scan.js` (imported at `:1`, called at
`:47`); `src/lib/plan.js:261` is
`init`'s summary (also `pin`'s, `src/commands/pin.js:71`). Both lines already name their noun — «fix» and
«writes» — and the field record at `odd/tasks/field-round-4.md:182` compares one command's fixes against
another command's writes and attributes the `next` line to `init`. No output is owed; the finding is the
reader's conflation, and the record is the thing that misstates it.

## Tasks

| ID | S# | Route | Work | Acceptance | Commit |
|---|---|---|---|---|---|
| T1 | S3 S4 | inline | The test the closure never got: a lockfile the reader **read**, carrying `patchedDependencies` and a version with a `(patch_hash=…)` suffix, takes the per-importer route and not the generic resolve | The test is red when `'patchedDependencies'` is removed from `IGNORED_SECTIONS` (`src/lib/lockfile.js:39`) and green on this tree; it asserts the route, not the reader. One pull request through `node scripts/open-pr.js`, one issue, one `type:*` label. No production code and no new decision — `I-104` and #601 already carry the closure | `2647e98`, #624 |
| T2 | S2 S5 S6 | inline | Close the field finding on the record, sentence by sentence, in this document's Log — and one sentence in `docs/learn/commands/start.md`, because the owner accepted option (b) on 2026-12-06 (L10): the page says `start` describes the repository | Every claim of S5 has a `path:line` or is named unowned; no code and no RFC, because the record already measured the run. If a claim does contradict S6 when checked against a fresh run, it becomes an issue with the bytes — not a fix | `7bfcde1`, #626 |
| J1 | S1 | funky-judge `PAIR` | Blind round over this plan, **before the first write of this feature** | Two rounds, both refuted by both instruments; the adjudication and every correction are L5 and L6. No third round: the protocol allows two | — |
| J2 | S1 | funky-judge `PAIR` | Blind round over each unit's claims **before its pull request** — T1, then T2 | Two instruments per round, enumerated questions, parent adjudication; a claim without a measurement is a defect of the unit. Both rounds refuted, and both corrections are in the merged units | — |
| J3 | S1 | funky-judge `SINGLE` | Closing audit | One verdict; each row's acceptance holds; the `.judge/` hashes stay in the record | — |

**Not in this document, on purpose.** The statement line — whether `start` names the root its `../` paths are
relative to — was asked of the owner with three options (L7), and the owner accepted option (b), no statement
line, on 2026-12-06 (L10). If that changes, it is a new feature: RFC `0046`, then the spec sentence in its own
pull request, then code, exactly as S7 requires. Writing it here would have decided the owner's question
inside a plan that has no mandate for it.

## Log

**L1 — 2026-12-06, the owner:** «Empecemos, apoyate de jueces para planes y afirmaciones, J en odd, etc».

**L2 — scope, decided before this document existed.** Five pendings came out of the ledger: Finding A, the
nested `start`, its cosmetic companion, the environment-drift probes, and housekeeping. Branch cleanup needs
the owner's permission and is not work of this document. The `.judge/` inputs are the frozen evidence this
Log cites, so their hashes are recorded rather than the files deleted — the record is append-only
(`AGENTS.md`).

**L3 — the reading that changed the shape of the work, and its correction.** The 0.15.0 report was triaged
as a defect; S6 shows the contract derives the nested projection in words and RFC 0043 measured it as
followable. What is genuinely open is whether the plan **states** the root, and that is the owner's.

**L4 — J1 precedes every write of this feature.** L6 of `release-0.16.0-batch.md` records the opposite
mistake: J1 ran after T2 had already merged. Here the plan is frozen and judged before T1 touches a test.

**L5 — J1, round 1: refuted.** Two blind instruments over `.judge/j1-0170/plan.md`
(`sha256:b7733acd27d0d69654a83c9b48aadc127837dd86a520d63fd726fcd8544d1a06`), twelve questions, nine refuted
and all accepted at the time: S4 cited a `$TEMP` fixture as a real repository; S4 explained the closure with
a mechanism the code contradicts (`:525` precedes the generic resolve); S6 said the contract never names the
repository root; S6 narrowed a general ban; T2's third option was dead against `start.js:324`; T6 was said to
attribute `init`'s two lines to `scan`; T5's fixture did not exist; T1 promised a decision `I-104` already
took; T4 could run before T3's spec.

**L6 — J1, round 2: refuted again, and it corrected two of the round-1 verdicts.**
`.judge/j1-0170/round-2/plan.md` (`sha256:c26f233d4982d06c76e9257bfd7d8801fe9443912a54295bb6c50d88efcb475f`).
The parent verified each decisive point against the code before accepting it:

1. **The round-1 verdict on T6 was wrong, and accepting it inverted the truth.** `render-human.js:636` is
   «The block a human `scan` ends with» and its only importer is `scan.js:47`: the «plan the N fixes it can
   make» line is `scan`'s, as the first draft said. `plan.js:261` is `init`'s (and `pin`'s) summary. The
   original claim — `scan` counts fixes, `init` counts writes — was right; the "correction" that moved both
   into `init` was a judge's error, adopted without checking who renders the block.
2. **S5's fourth claim is refuted by `commands.md:313-315`**: row 3 «stages the whole tree» and rows 1, 3,
   4, 8, 11, 12 and 16 «print the same bytes wherever they are asked from». The "cwd-scoped step" is
   recorded as conforming.
3. **S5's "only record is Engram 1859" is false**: `rfcs/0043-the-printed-route-is-followable/rfc.md:90-97` measured the nested run and all
   seven steps exited `0` where a reader pastes them.

Both drafts promised an RFC on a finding the record answers. The RFC is withdrawn; S6 keeps the three
sentences that answer it, and only the wording question survives, as the owner's. **No third round**: the
protocol allows two, and the third would judge a different document.

**L7 — the owner's question, asked and not assumed.** Should `start`, asked from below the repository root,
print one statement line naming the root its `../` paths are relative to? Option (a) yes, reusing the
statement mechanism of `commands.md:321-323` — one line outside the numbered gutter, nothing else changes;
option (b) no, as 0043 D3 chose. The plan proceeds on (b) for everything except this question, and a "yes"
creates a separate feature rather than reopening T1 or T2.

**L8 — T2: the field finding, closed by the record.** S5 makes four claims; each is answered by a sentence the
repository already carried, and the fourth is answered by contradiction.

1. **The plan is rooted at the ancestor root — conforming, not a defect.** The contract states the principle:
   «The table states each command as it is printed at the repository root» (`docs/spec/commands.md:300`), and
   «Asked from a directory below the root, the plan describes the same project — every fact is read at the
   repository root» (`:300-303`). The rebase is the sentence after it, and it is cited for that alone
   (`:304-313`): the rows that name a path are rebased against the directory the step is pasted in, and the
   pnpm rows carry `-C <the repository root, from here>`. The code agrees on the one row where nesting could
   have invented a repository: `src/commands/start.js:324` prints `git init` only when `repo?.inGit !== true`,
   so a directory already inside a repository owes none.
2. **"Nothing tells the user" — the paths carry it, in the printed bytes.** The rebased `git add` rows
   (`docs/spec/commands.md:304-308`) and the `-C <the repository root, from here>` rows (`:308-313`) are what a
   reader pastes, and they say the direction: `pnpm -C ../.. add <your first dependency>` (`:310`) and
   `git add ../../package.json` (`:306`). `rfcs/0043-the-printed-route-is-followable/rfc.md:90-94` measured the
   run at **one level deep** — a child one directory below the ancestor, its first step `pnpm -C .. init` and
   its add `pnpm -C .. add is-odd@3.0.1`, which is not every depth the spec's examples show: seven steps rooted
   at the ancestor, «All seven were executed where a reader pastes them … each exited `0`», three commits, and
   the closing scan exited `0`.
3. **The writes land at the ancestor, and the contract rebases the rows that name a path — the residual is
   narrower than the write plan.** `docs/spec/commands.md:302-303` states that `init --apply` and `pin --apply`
   write the project «whatever directory they are asked from», and `:304-308` states the spelling of every
   `git add` path a row names: rebased against the directory the step is pasted in, so `:306` prints
   `git add ../../package.json` rather than the bare `package.json` of the table. What this Log does **not**
   measure is therefore one capture narrower: the `would-write` target strings `init` prints itself in a nested
   run. No capture in this document reads them, and 0043 D3 records the steps' pasteability, not that block.
   That is the residual, named rather than closed.
4. **"Step 2's `git add -A && git commit` is cwd-scoped" — refuted.** The row that stages the whole tree prints
   the same bytes wherever it is asked from: «Rows 1, 3, 4, 8, 11, 12 and 16 name no repository path and no
   project — row 3 stages the whole tree … so they print the same bytes wherever they are asked from»
   (`docs/spec/commands.md:313-316`). No relative path is left to resolve, so the step has no cwd scope to be
   wrong about.

The one question no record decides is whether the plan should **say in words** which root its `../` paths are
relative to — L7. The owner's answer, on 2026-12-06, was to accept L7's recommendation, option (b): no statement
line. That answer lives in L7 and this entry, not as a spec sentence. `docs/learn/commands/start.md` now says
what the command describes: the repository whose plan it prints, and the folder its steps are spelled from. No
code, no RFC.

**L9 — T1 and T2 closed, and the candidates RDD opened.** (a) **T1** in `2647e98` (PR #624, issue #623): one
test, 43 lines, asserting that a lockfile the reader **read**, carrying `patchedDependencies` and
`version: 3.0.1(patch_hash=…)`, takes the per-importer route; it also asserts the document was not refused, so
the red state fails on that sentence. J2 (`.judge/j2-0170-t1/claims.md`, `sha256:993deb82…`): instrument A
`stands`, every claim upheld and the red state reproduced independently in a scratch copy (59 pass / 1 fail);
instrument B `refuted` on evidence packaging, and both of its substantive points are in the merged test — the
claim narrowed to the combination, and the "not refused" assertion added. (b) **T2** in `7bfcde1` (PR #626,
issue #625): the field finding closed sentence by sentence in L8, the learning page stating what the command
describes, and the corrections the second J2 round demanded (`.judge/j2-0170-t2/claims.md`,
`sha256:97e0377a…`) — the over-promised page sentence, three citations that landed on the wrong lines, and two
further `rfcs/0043/rfc.md` citations naming a file that does not exist. (c) **RDD**: each unit opened a
candidate — `a5afe99`, then `de7c408`+`eca6edf` — and native assess answered `reviewDue: false`
(`under_budget`, medium, `writerSelfVerification` only, no independent verifier). No transaction was opened,
which is the tier doing its job rather than an omission. (d) Every `T*` row of this document is `done`; J3 is
the only checkpoint left.

**L10 — J3, the closing audit: closed with follow-ups, and each follow-up is closed here.** A blind auditor read
the merged artifacts (`2647e98`, `7bfcde1`), reproduced the red and the green of T1, ran the command in four
states to check the page sentence, and answered eight questions. Both units' acceptances hold; J1's two
refutations are recorded honestly; every claim of S5 has an answer or a named residual. It found the record
imprecise in three places, fixed above rather than excused:

1. **The owner's answer was asserted, not quoted.** It is quoted now. Asked with three options (L7), the owner
   answered «Dame una recomendación con respecto a la filosofía del proyecto, no implementamos nada por ahora»;
   received the recommendation — no statement line, because `commands.md:360-361` keeps the plan independent of
   the tree above the root, `rfcs/0043` measured the nested run as followable, and a page sentence reaches the
   reader before they run anything; and answered «Dale, seguimos tu orden, jueces y no olvidar candidatos de
   rdd» on 2026-12-06. That second message is the acceptance of option (b).
2. **`field-round-4.md:182` is disposed of.** Its sentence attributes `scan`'s `next` line to `init`;
   `render-human.js:637` and `:658`, reached from `src/commands/scan.js:1,47`, say the block is `scan`'s. No
   output is owed and that file is not edited: the correction lives here.
3. **Four citations were one line off** and are corrected above: `exact-versions.js:532`,
   `render-human.js:637`, `scan.js:1` for the import, and the `$TEMP/fs-t5-patch` pair split into `:98` for the
   cwd and `:157` for its own closing line. The table gained the J1 row it was missing, and J2 now names both
   rounds.

The feature ends here: two units merged, four checkpoint rounds run, no `T*` row open.
