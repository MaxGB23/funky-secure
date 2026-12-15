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
| T1 | S1, S2 | `scripts/check-staged.js`: `-z` in `GREP_ARGS`; `parseGrep` reads records at NUL (path, line, content trimmed of one line terminator); the limitation comment becomes the shape the reader reads | inline | — |
| T2 | S2, S3 | `tests/githooks.test.js`: the colon-path case expects the real path and line in the `-z` shape; the CRLF cases `:454-479` and `:481-491` reshape their inputs to the `-z` shape keeping their assertions; the `:626-634` unparsed case keeps refusing; a named case pins a one-NUL record as unparsed; a case pins a path carrying a newline | inline | — |
| T3 |  | closeout after the merge: the `B32` row and section leave `odd/tasks/open-backlog.md` with a Log entry of that page recording the batch, and this document's Log gains its closeout entry | inline | — |
| T4 | S1 | `docs/decisions.md`: `I-129` (next after `I-128`) records the switch and the reader's command with `-z`, naming `I-122`'s present-tense command as superseded by number | inline | — |
| J1 | plan | `PAIR`, two blind judges | inline | — |
| J2 | PR body | `SINGLE` | inline | — |
| J3 | closeout | `SINGLE`, `jd-judge-a`, when the task rows are done | inline | — |

The `Commit` cells are a snapshot: each fills with the commit that lands its task as the branch moves.

## Log

- L1 — «esto me dijiste anteriormente, continuemos, siempre jueces y rdd: " Backlog en 23 filas. Pendientes
  recomendados en orden: B37, B36, B34 (la regla de los marcadores), y B35 junto a B5 → B4a → B4b; B32 sigue
  esperando. La release sigue siendo tu palabra: nada de lo que cambió está dentro de files (la compuerta y el script
  no se empaquetan)."»
