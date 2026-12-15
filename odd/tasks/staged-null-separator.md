# B32 — The separator git already prints

Branch `fix/staged-null-separator`. The row is `B32` of `odd/tasks/open-backlog.md`.

## Specs

- S1 — `GREP_ARGS` in `scripts/check-staged.js` adds `-z`, and `parseGrep` reads the shape `git grep -z -n` prints:
  `path`, NUL, `line`, NUL, `content`, newline, per record — measured on the index with the reader's own flags. A
  staged path carrying a colon is reported at its real path and its real line.
- S2 — the declared limitation leaves the module (`scripts/check-staged.js:46-53` comment) and the case that pins it
  (`tests/githooks.test.js:426-445`, the truncated name at line 0) expects the real path and the real line instead.
- S3 — no other record shape changes: a record missing either NUL delimiter still counts as `unparsed` and refuses
  the commit (its case at `tests/githooks.test.js:626-635`), the trailing carriage return is still stripped
  (`:454-479`), a carriage return inside content stays content (`:481-490`), and the pinned `-c` config
  (`tests/githooks.test.js:599-619`) stays.

## Tasks

| ID | Spec | What | Route | Commit |
|---|---|---|---|---|
| T1 | S1, S2 | `scripts/check-staged.js`: `-z` in `GREP_ARGS`; `parseGrep` reads records at NUL (path, line, content trimmed of one line terminator); the limitation comment becomes the shape the reader reads | inline | — |
| T2 | S2, S3 | `tests/githooks.test.js`: the colon-path case expects the real path and line in the `-z` shape; the unparsed-shape case keeps refusing; the CRLF cases stay green | inline | — |
| T3 |  | closeout after the merge: the `B32` row and section leave `odd/tasks/open-backlog.md` with a Log entry of that page recording the batch, and this document's Log gains its closeout entry | inline | — |
| J1 | plan | `PAIR`, two blind judges | inline | — |
| J2 | PR body | `SINGLE` | inline | — |

The `Commit` cells are a snapshot: each fills with the commit that lands its task as the branch moves.

## Log

- L1 — «esto me dijiste anteriormente, continuemos, siempre jueces y rdd: " Backlog en 23 filas. Pendientes
  recomendados en orden: B37, B36, B34 (la regla de los marcadores), y B35 junto a B5 → B4a → B4b; B32 sigue
  esperando. La release sigue siendo tu palabra: nada de lo que cambió está dentro de files (la compuerta y el script
  no se empaquetan)."»
