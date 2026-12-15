# B34 — the markers read a segment where the shape is not a home

Branch `fix/home-markers`. The row is `B34` of `odd/tasks/open-backlog.md`.

## Specs

- S1 — the tilde after a separator and in a URL is **refused, with the reason written down and cases**: `path/~<name>/x`
  and `https://host/~<name>/repo` stay offences and enter `OFFENDING_FAMILIES`, because a `~<name>` segment is a web
  home spelling and cannot be told apart from an account name in a path; the shared boundary keeps `/` on purpose.
- S2 — a capitalised `Home` component is **accepted, with fixtures**: the `i` flag goes from the gate `HOME` — and
  never from `HOME_SHAPED`, the rendering shape, which `docs/spec/report.md:267` requires to stay case-insensitive —
  so each marker states its own case: `Users` keeps every casing by its own classes (a Windows path is
  case-insensitive), `/home` is lowercase because a POSIX path is case-sensitive, and the tilde takes its name in
  either case by its class. `/Home/<name>/x`, `/HOME/<name>/x` and `C:/Home/<name>/file.js` answer zero and enter
  `ACCEPTED_FAMILIES`.
- S3 — the boundary lookbehind has one spelling for both alternatives: the shared class is written once in front of a
  group holding the `/home` and `~` markers, and the `Users` marker stays without a boundary.
- S4 — the case matrix carries the colon boundary (`PATH:/home/<name>/bin`, refused), the backslash marker
  (`C:\home\<name>`, accepted) and a tilde after a redirect (`echo >>~<name>/x`, refused).
- S5 — the comment names which guard excludes which fixture: the letter rule excludes `~5.9.2`, `~400` and
  `~~struck~~` (the boundary opens at the line start and the letter rule rejects the second character); the boundary
  excludes `RUNNER~1` (a digit after the tilde, so either guard would) and `1.0.0~rc1` (the boundary is the only
  guard there); the module comment that calls `g` and `i` flags part of the rule is rewritten to state the
  per-marker case rule; `docs/validation.md` states the disposition of S1 and S2, `docs/testing.md` describes the
  boundary once for both alternatives and the case rule, and `docs/decisions.md` records the decision as `I-128`
  with the new fixture counts.

## Tasks

| ID | Spec | What | Route | Commit |
|---|---|---|---|---|
| T1 | S2, S3 | `scripts/home-path.js`: the `i` flag goes from `HOME` only, never from `HOME_SHAPED`; `Users` carries its casings in its own marker; the boundary is one lookbehind before a group of the two markers | inline | 78c04ea |
| T2 | S4 | `tests/docs-contract.test.js`: `ACCEPTED_FAMILIES` gains `/Home/<name>/x`, `/HOME/<name>/x`, `C:/Home/<name>/file.js` and `C:\home\<name>`; `OFFENDING_FAMILIES` gains `PATH:/home/<name>/bin`, `path/~<name>/x`, `https://host/~<name>/repo` and `echo >>~<name>/x`; every fixture is assembled with `join()` inside the capture, the rule at `:702-705`; the count claims at `:707`, `:782` and `:801` move from six and eleven to ten and fifteen | inline | 78c04ea |
| T3 | S5 | `scripts/home-path.js` comments: which guard excludes which fixture, the boundary once, the tilde decision, and the `g`/`i` sentence rewritten to the per-marker case rule | inline | 78c04ea |
| T4 | S5 | `docs/validation.md` and `docs/testing.md`: the disposition and one boundary description; `docs/decisions.md`: `I-128` records the decision with the new counts | inline | 78c04ea |
| J1 | plan | `PAIR`, two blind judges | inline | — |
| J2 | PR body | `SINGLE` | inline | — |

The `Commit` cells are a snapshot: each fills with the commit that lands its task as the branch moves.

## Log

- L1 — «esto me dijiste anteriormente, continuemos, siempre jueces y rdd: " Backlog en 23 filas. Pendientes
  recomendados en orden: B37, B36, B34 (la regla de los marcadores), y B35 junto a B5 → B4a → B4b; B32 sigue
  esperando. La release sigue siendo tu palabra: nada de lo que cambió está dentro de files (la compuerta y el script
  no se empaquetan)."»
- L2 — J1 on the plan, two rounds (the cap): r1 (`64aa045`, blob `e0885053…`) returned ten rows, all confirmed — the
  guard attribution for `~~struck~~` was false (the boundary opens at the line start; the letter rule rejects the
  second character), `T1` had to say `HOME` only (`HOME_SHAPED` keeps `gi` by `docs/spec/report.md:267`), the module
  `g`/`i` sentence had to be rewritten, `I-128` had to record the decision, the six/eleven counts had to move, and
  fixtures stay assembled with `join()`. r2 (`83858c9`, blob `1db3ec6e…`) returned zero rows. Corrections applied
  before the first source write.
- L3 — T1..T4 land in `78c04ea`, implemented by `gentle-ai-worker`: `HOME` states its case per marker (`Users` any casing
  by its classes, `/home` lowercase only, tilde name either case) with one boundary lookbehind before the group of
  the two markers and `HOME_SHAPED` untouched; four accepted and four refused fixtures entered (ten and fifteen, the
  counts named); the comments, `docs/validation.md`, `docs/testing.md` and `I-128` carry the decision. Measured:
  `docs-contract` RED 21 pass / 1 fail then GREEN 22/22; suite 1160 tests, 1159 pass, 0 fail, 1 skip; self-scan green.
- L4 — the closeout: the `B34` row and section left `odd/tasks/open-backlog.md`, `L40` records the batch, and the
  merge is `#700` into `daed006`. J2 returned zero rows; the native review `review-646e27e804082388` was approved and
  burned after an escalation on rubric item 2, because the change alters what the guard refuses.
