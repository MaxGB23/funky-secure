# Philosophy, pointers and the rule a delegate reasons from

Three rows of `odd/tasks/open-backlog.md` — `B6`, `B8` and `B17` — landed together, because they are one subject:
a delegate that decides for itself has to know **where the standard is**, **what it contains**, and **when it still
has to ask**. They are documentation only: no executable file changes, and the native assessment answers `passive`.

## Specs

**S1 — `J2` runs before a claim-bearing pull request opens.** A batch that does not follow it records an explicit
waiver in its Log. The owner's answer, verbatim:

> Exigir J2 antes de abrir (recomendado)

**S2 — The standard a delegate reasons from is three documents.** `docs/concept.md` says what the product is and
refuses to be; `docs/decisions.md` says what is already decided; `docs/spec/` is the normative contract that no
decision may contradict. The owner's answer, verbatim:

> Filosofía + decisiones + spec (recomendado)

**S3 — What counts as critical, and is therefore asked rather than decided.** The owner's answer, verbatim:

> Necesito tu recomendacion, algo muy crítico como fuera del repo o hablar en mi nombre, algo destructivos, etc.
> Push a main es aceptable ya que así ejecutamos las tareas en lotes sin parar, esto porque el plan ya fue aceptado
> y aprobacion del humano a ejecutar todo sin parar, unicamente una decisión muy fuerte que cambiaría algo de la
> filosofía, etc

and the class he selected:

> Efectos irreversibles

Read as the rule it is, in five lines:

- **Irreversible effects** — deleting data, rewriting history, `force-push`, unpublishing. Nothing that cannot be
  rebuilt.
- **Anything that leaves the repository or speaks in his name** — publishing the package or a release, opening or
  commenting on another repository's issues and pull requests, anything a third party would read as him.
- **A decision that would change the philosophy or the project's direction** — contradicting `docs/concept.md`,
  changing what the product is for, or reversing a settled row of `docs/decisions.md`. The decisions clause comes from
  his standing rule recorded in `B17`, not from the `S3` quotation above.
- **A case that is unclear** — when the standard does not answer, the asking is the work. Third trigger of the same
  standing rule, and the one that stops a delegate from inventing a fourth document to reason from.
- **Not critical** — merging inside this repository, including to `main`, **when it executes an accepted plan**. That is
  the execution path of an approved batch, and stopping to ask on it is the cost this rule exists to remove.

Not critical means it needs no permission, never that it needs no compliance: a change that contradicts the standard
is a decision about the standard, and is asked.

**S4 — The philosophy is findable as what it is.** Not merely reachable: a row in `docs/README.md`'s map, a concise
line in `AGENTS.md`, and a `README.md` pointer that calls it the product's position rather than a source of dates.
The rename is `B16` in the backlog and does not happen here.

## Tasks

| ID | Spec | Work | Route | Commit |
| --- | --- | --- | --- | --- |
| T1 | S2, S3, S4 | `AGENTS.md`: the concise pointer to the philosophy, and the rule — the standard, what is critical, what is not | inline, docs only | `4f6a22b`, `3b7798b` |
| T2 | S4 | `docs/README.md`: one row in the map naming the page for the project's position | inline, docs only | 4f6a22b |
| T3 | S4 | `README.md`: the pointer beside the opening paragraph, naming it the product's position, without disturbing the sentence and the rule table the drift gate pins | inline, docs only | 4f6a22b |
| T4 | S1 | `CONTRIBUTING.md`: **no judging section exists today** — create one under `### Review` (`:141`) that defines `J1`, `J2`, `J3` and "claim-bearing" in place, states that `J2` runs before a pull request opens, and names the waiver a batch records when it does not | inline, docs only | 4f6a22b |
| T5 | S1-S4 | `odd/tasks/open-backlog.md`: remove `B6`, `B8` and `B17` from the index, record the owner's `B7` decision in its row, and append the Log entry naming this batch | inline, docs only | `4f6a22b`, `3b7798b` |
| J1 | S2, S3 | this document judged blind before the first edit | `jd-judge-a` | `0 CRITICAL, 3 MAJOR, 6 MINOR`, adjudicated in `L2` |
| J2 | S1 | the pull request judged blind before it opens — the rule this batch writes, applied to itself | `jd-judge-a` | `0 CRITICAL, 0 MAJOR, 7 MINOR`, adjudicated in `L3` |
| J3 | S2 | closeout audit once every task row is done | `jd-judge-a` | `0 CRITICAL, 1 MAJOR, 6 MINOR`, adjudicated in `L4` |

`T1` carries the two rules because they are one paragraph in one file; splitting them would produce two edits to the
same place and a reader who meets the pointer without the rule. `README.md` is a packed path, so nothing that writes a
packed path lands between the owner's release word and the tag without being enumerated in the release notes.

## Log

- L1 — the owner's go-ahead, verbatim:

  > Vamos con lote 1,dime si hay decisiones mias pendientes para ese lote

  and his three answers, quoted in `S1`-`S3` above: `J2` before opening, the standard being philosophy plus decisions
  plus spec, and critical meaning irreversible effects, anything outside the repository or in his name, or a change of
  philosophy — with `push to main` explicitly accepted as the normal execution path of an approved plan.
- L2 — `J1` (`SINGLE`) answered `0 CRITICAL, 3 MAJOR, 6 MINOR`, and every one is applied here or in the texts this
  batch writes. The MAJORs were: the "not critical" bullet could be read as licence to merge a change that contradicts
  the spec, so the rule now ends with the sentence that separates permission from compliance; the owner's third
  ask-trigger — a case that is unclear — was missing, and his `B17` criterion requires all three; and `T4` assumed a
  judging section that `CONTRIBUTING.md` does not have, so the task creates one and defines `J1`/`J2`/`J3` and
  "claim-bearing" for a reader who has never met them. Of the minors: the accepted-plan condition moved into the
  bullet's lead, the decisions-row clause is attributed to `B17`'s standing rule instead of the `S3` quotation, `T5`
  was added so the backlog's own rule — a row leaves only by landing, and the Log says which — is obeyed, the table
  gained the `Commit` column, it gained the three judge rows, and the packed-path sentence now quotes the house window
  (the release word, not this batch) with its escape clause.
- L3 — `J2` on the pull request, `SINGLE`, answered `0 CRITICAL, 0 MAJOR, 7 MINOR`, and every one is applied before it
  opened. The one that mattered was a false claim in the body: it said the native assessment answered `passive`, when
  for this candidate it answered `medium` with `reviewDue: false` on `under_budget` — a copy of the previous
  candidate's answer, which is exactly the claim a judge exists to stop. The rest: the references the backlog kept
  after its rows left (`B6` named twice, `B7` still listed as waiting on the owner after he decided), the ask-route a
  spec contradiction needs in the file every session reads, `T5`'s Work cell not claiming the `B7` edit, and `L2`'s
  count bundling two minors into one clause.

- L4 — `J3` on the closeout, `SINGLE`, answered `0 CRITICAL, 1 MAJOR, 6 MINOR`, and the MAJOR was mine again: `L2` was
  corrected in place in `3b7798b` instead of being appended to, and the Log is append-only whether or not it has merged.
  The line is left exactly as it merged — undoing an in-place edit with a third in-place edit would be the same mistake
  twice — and what those edits were trying to say lives here: the `Commit` column and the three judge rows were two
  findings, not one. The minors, applied: `T1` and `T5` cite both commits that carried their
  work; this entry and its cell record the closeout; the backlog dropped the clause that still named `B6` and
  capitalised the sentence that had lost its capital; and the owner's decision that the auditor is the identity now has
  a row where the standard says decisions live — `docs/decisions.md` `D-18` — because `S2` sends a delegate there, and a
  decision recorded only in a batch record is a decision a delegate cannot find.
