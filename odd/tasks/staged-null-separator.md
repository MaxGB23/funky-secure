# B32 — The separator git already prints

Branch `fix/staged-null-separator`. The row is `B32` of `odd/tasks/open-backlog.md`.

## Specs

- S1 — `GREP_ARGS` in `scripts/check-staged.js` adds `-z`, and `parseGrep` reads the shape `git grep -z -n` prints:
  `path`, NUL, `line`, NUL, `content`, newline, per record — measured on the index with the reader's own flags. The
  record is read in that order: the path runs to the first NUL (a path is printed verbatim, so a newline inside it
  belongs to the path and a newline-first split is wrong), the line number to the next NUL, and the content to the
  following newline; a record missing either NUL is `unparsed`. A staged path carrying a colon is reported at its
  real path and its real line.
- S2 — the declared limitation leaves the module (`scripts/check-staged.js:46-53` comment) and the case that pins it
  (`tests/githooks.test.js:426-445`, the truncated name at line 0) expects the real path and the real line instead.
- S3 — no other rule changes: a record missing either NUL counts as `unparsed` and refuses the commit (the case at
  `tests/githooks.test.js:626-634`, plus a named case for a record with one NUL only, `path`, NUL, `line:content`,
  which is `unparsed` and never read through the old colon split); the trailing carriage return is still stripped and
  a carriage return inside content stays content (cases at `:454-479` and `:481-491`, whose inputs move to the `-z`
  shape and whose assertions stay); the pinned `-c` config (`:599-619`) stays.

## Tasks

| ID | Spec | What | Route | Commit |
|---|---|---|---|---|
| T1 | S1, S2 | `scripts/check-staged.js`: `-z` in `GREP_ARGS`; `parseGrep` reads records at NUL (path, line, content trimmed of one line terminator); the limitation comment becomes the shape the reader reads | inline | 2817609 |
| T2 | S2, S3 | `tests/githooks.test.js`: the colon-path case expects the real path and line in the `-z` shape; the CRLF cases `:454-479` and `:481-491` reshape their inputs to the `-z` shape keeping their assertions; the `:626-634` unparsed case keeps refusing; a named case pins a one-NUL record as unparsed; a case pins a path carrying a newline | inline | 2817609 |
| T3 |  | closeout after the merge: the `B32` row and section leave `odd/tasks/open-backlog.md` with a Log entry of that page recording the batch, and this document's Log gains its closeout entry | inline | — |
| T4 | S1 | `docs/decisions.md`: `I-129` (next after `I-128`) records the switch and the reader's command with `-z`, naming `I-122`'s present-tense command as superseded by number | inline | 2817609 |
| J1 | plan | `PAIR`, two blind judges | inline | — |
| J2 | PR body | `SINGLE` | inline | — |
| J3 | closeout | `SINGLE`, `jd-judge-a`, when the task rows are done | inline | — |

The `Commit` cells are a snapshot: each fills with the commit that lands its task as the branch moves.

## Log

- L1 — «esto me dijiste anteriormente, continuemos, siempre jueces y rdd: " Backlog en 23 filas. Pendientes
  recomendados en orden: B37, B36, B34 (la regla de los marcadores), y B35 junto a B5 → B4a → B4b; B32 sigue
  esperando. La release sigue siendo tu palabra: nada de lo que cambió está dentro de files (la compuerta y el script
  no se empaquetan)."»
- L2 — J1 on the plan, two rounds (the cap): r1 (`65b1453`, blob `a8db563d…`) returned ten rows, all confirmed — the
  CRLF cases call `parseGrep` with colon-shaped fixtures the `-z` parser would reject, the parse order had to be
  stated (path to the first NUL before any newline), `I-129` had to record the command, a one-NUL record needed a
  named case, the cited ranges were one line long, and the closeout needed its `J3` row. r2 (`c025bf1`, blob
  `436a3a5a…`) returned zero rows. Corrections applied before the first source write.
- L3 — T1, T2 and T4 land in `2817609`, implemented by `gentle-ai-worker`: `GREP_ARGS` carries `-z` and `parseGrep` reads
  the path, the line and the content in order, with a record missing either NUL counted `unparsed` and never read
  through the colon split; the colon-path and CRLF cases moved to the `-z` shape and a one-NUL record and a newline
  path gained named cases; `I-129` records the switch and names `I-122`'s command superseded. Measured:
  `tests/githooks.test.js` RED 18 pass / 4 fail then GREEN 22/22; suite 1160 → 1162 tests, 1161 pass, 0 fail, 1 skip;
  self-scan green.
- L4 — J2 on the pull-request body: r1 answered Q1..Q6 with no row and raised two extras, both confirmed —
  `J2-E1`, an empty-path record was `continue`d in silence instead of counted `unparsed`; `J2-E2`, the one-NUL
  fixture carried one colon, so the old colon split would have refused it too and the pin proved nothing. Both are
  fixed in `d469062`: the empty-path record counts `unparsed` with a case of its own, the one-NUL fixture carries two
  colons; `tests/githooks.test.js` 23/23, suite 1163 tests, 1162 pass, 0 fail, 1 skip. r2 runs on the corrected body
  (the cap spent).
- L5 — native review `review-b2a2ba9a376b404c` (high tier) required a bounded correction for two findings: `R3-001`,
  the search for the line field's NUL crossed newline record boundaries and could merge a malformed record with the
  next; `R4-001`, the documented `-z` terminates only the pathname and leaves `line:content`, while git 2.56.1
  prints `path`, NUL, `line`, NUL, `content` (measured, and `node scripts/check-staged.js` over the real index reads
  78460 staged lines and exits 0). The correction, 79 diff lines of a budget of 92, is `6b7d2e2`: a record ends at
  its newline, a delimiter outside it is none, and the line field is read either NUL-terminated or colon-separated
  after the path NUL; a record with neither inside its newline is unparsed and cannot swallow the neighbour. The
  targeted validator approved and the receipt burned. Its two advisories were fixed before the merge in `de17b3e`
  (`I-129` names the final 24-case surface; one assertion message no longer describes the colon shape). Measured:
  `tests/githooks.test.js` 24/24; suite 1164 tests, 1163 pass, 0 fail, 1 skip.
- L6 — T3 lands here: the `B32` row and section left `odd/tasks/open-backlog.md`, `L42` records the batch, and the
  merge is `#706` into `378bdf0`. The J3 round on this closeout is recorded in the backlog Log entry.
- L7 — J2 r2 on the corrected body returned zero rows (the cap spent; J3 appended this so the count L42 states rests on the Log).
