/**
 * `start` (record 0003, 11.7): the ordered path from an empty directory to a first scan.
 *
 * Read-only (S2). It runs the same collection and the same write plan `scan` and `init` use (S3) and
 * names the commands only a human can run: nothing here writes, installs or touches the machine.
 * It exits `0` whatever the state is, because it is guidance and not a gate; `2` stays a usage error
 * and the CLI owns it.
 *
 * The path is ordered by cause (S4) and only the steps that still apply are printed: a block has to
 * exist before the install that reads it, and a lockfile can only exist after the first add. A
 * repository another manager generated is read from the presence list the collector already resolved
 * (L10): the block is written **first**, then the human resolves once under it, then the foreign
 * lockfile goes, because `migrate --apply` refuses to remove the only lockfile and `pnpm-lock.yaml` is
 * what the install writes. The old order — migrate before the block — was structurally unable to
 * honour that: the first resolve of every migration happened before the policy that governs it.
 * A `pnpm-lock.yaml` that appears during the migration is the migration's business, not this step's. A
 * repository past the start is told so in one line instead of being handed a stale checklist.
 */

import { commitWritesStep, declaredPaths, derivePlan, dirtyPaths, writtenPaths, START_STEP } from '../lib/plan.js';
import {
  FOREIGN_PIN_FLAG,
  declaredForeignManager,
  declaredPackageManager,
  pnpmDirFlag,
  pnpmFlag,
  resolveLockfileStep,
} from '../lib/foreign-pin.js';
import { statusPorcelain } from '../lib/git.js';
import { parseLockfile } from '../lib/lockfile.js';
import { pinManifestPaths } from '../lib/pins.js';
import { notRunLines, offByPolicy } from '../lib/render-human.js';
import { resolvePolicy } from '../lib/policy.js';
import { createCollector } from '../lib/probes.js';
import { pathsAtCwd, sameDirectory } from '../lib/paths.js';
import { collectScan } from '../lib/scan.js';
import { FOREIGN_LOCKFILES } from '../lib/targets.js';
import { catalog as defaultCatalog } from '../rules/index.js';

/** The preset this command recommends (S5): the last step names it, and the honesty line states it. */
const START_PRESET = 'starter';
/** The step that always closes the path, and the preset it names. */
const SCAN_STEP = `funky-secure scan --preset ${START_PRESET}`;

/**
 * The commit step, printed before the block is written over an uncommitted tree.
 *
 * `init --apply` refuses to write over uncommitted changes — a security tool does not mix its edits
 * with a stranger's — and every freshly generated project is in exactly that state. `start` used to
 * tell the reader to run `init --apply` first, so the canonical first-run path could not be completed
 * by running its own steps. The commit is what makes the next step possible; the message is
 * deliberately dull, because it belongs to the repository and not to this tool.
 */
const COMMIT_MESSAGE = 'chore: baseline before funky-secure';
const COMMIT_STEP = `git add -A && git commit -m "${COMMIT_MESSAGE}"`;
/** The step that asks a second time, printed where no repository exists yet. */
export const START_AGAIN_STEP = START_STEP;

/** Why the path stops there: the plan is a measurement, and only a repository can be measured. */
const WHY_START_AGAIN =
  'the plan is derived from a repository: the ignore rule and the clean-tree question are answered only by git';

/**
 * One printed step: the line the reader runs, and the unnumbered line it may carry.
 *
 * The note travels inside the entry that owns it, so the renderer never recognises a step by its
 * text: a rewritten constant, an added flag or a formatter change cannot separate the two (R2-001,
 * 11.7). The indentation is the renderer's business, because only it knows the index.
 *
 * @typedef {{ text: string, note?: string }} PlanStep
 */

/**
 * The steps printed in a directory that is not a repository yet.
 *
 * Nothing past `git init` is derivable there: R7 `sensitive-ignored` declares `outside git, skip`, so W2
 * is not planned until a repository exists, and the dirty-tree question has no git to answer it. A plan
 * printed from this directory is one that `init --apply` contradicts one step later (0031).
 *
 * @param {{ repo: object | null }} state
 * @returns {PlanStep[]}
 */
function pendingBootSteps({ repo }) {
  /** @type {PlanStep[]} */
  const steps = [{ text: 'git init' }];
  if (repo?.files?.packageJson === null || repo?.files?.packageJson === undefined) {
    steps.push({ text: 'pnpm init' });
  }
  steps.push({ text: START_AGAIN_STEP });
  return steps;
}

/** The commit that puts the lockfile under version control, which is what the last scan reads. */
const TRACK_MESSAGE = 'chore: track the lockfile';
/**
 * The commit that names the pin, so `git log --grep` finds it months later (0028).
 *
 * `pin --apply` leaves the manifest dirty and the next writer refuses that state, so the path prints
 * the command that produces the clean tree the steps after it require. It stages the manifests step 8
 * writes and nothing else, for the reason 0016 gives: a generated repository's untracked tool cache
 * stays out. The list comes from `pinManifestPaths`, the same read the note above names, so the commit
 * covers every manifest the pin step writes — a workspace member included, and a member the resolve
 * before it records — and names no manifest that carries nothing to write, because staging one would
 * carry unrelated work in that file under this message (review R2-001, R3-001, R4-001, R4-002).
 */
const PIN_MESSAGE = 'chore: pin the ranges';
/** The importer `pnpm-lock.yaml` records for the repository root: one of the ones `pin` writes. */
const ROOT_IMPORTER = '.';
/**
 * The manifest every path writes, and the one a step names when the plan has no other to name.
 *
 * It is a fallback and not a default: `pinManifestPaths` returns no manifest when the root one cannot
 * be read, and the pin step still prints — the commit it leaves for the reader then names the file the
 * baseline named, instead of staging nothing.
 */
const PACKAGE_JSON = 'package.json';
const PIN_STEP = 'funky-secure pin --apply  pin the ranges package.json declares';
/**
 * The pin's own commit (0028).
 *
 * It runs after the resolve, which rewrites `pnpm-lock.yaml` so the specifiers the manifest now
 * records are the ones it holds. When that lockfile is already tracked, that rewrite belongs to this
 * commit, because the step that tracks a lockfile prints only for one that is not committed — a
 * repository that tracks its own never sees it, and the rewrite is left in the tree the path calls
 * closed (field round 4: ` M pnpm-lock.yaml`, seven specifier lines, on the pnpm path only). When the
 * lockfile is absent or untracked it is first recorded by the step that tracks it, so this commit
 * stages the manifest alone and does not claim a file that step owns.
 *
 * Both names are the repository's own, so they are spelled where the reader pastes them (#535).
 *
 * @param {boolean} trackedLockfile
 * @param {(names: string[]) => string[]} spell the same list, spelled where the reader pastes it
 * @param {string[]} [manifests] the manifests the pin step writes, root first
 * @returns {string}
 */
function pinStep(trackedLockfile, spell, manifests = [PACKAGE_JSON]) {
  const stage = manifests.length > 0 ? [...manifests] : [PACKAGE_JSON];
  // The manifests first, one path each, and the lockfile the resolve rewrites after them: a repository
  // with a single manifest prints the line it always printed, and the wider scope names one more path
  // instead of reordering the ones a reader already knows.
  if (trackedLockfile && !stage.includes('pnpm-lock.yaml')) stage.push('pnpm-lock.yaml');
  return `git add ${spell(stage).join(' ')} && git commit -m "${PIN_MESSAGE}"`;
}
/**
 * The commit that records the first dependency, immediately after the add that wrote it (11.7 row 13).
 *
 * `pnpm add` records the dependency in the manifest and leaves it dirty, so the very next writer on the
 * path — `pin --apply` — refuses that state, and a path with no range to clear ended with ` M
 * package.json` under a closing commit that stages only the lockfile. It stages the manifest and
 * nothing else, because the lockfile the add also writes is carried by the closing commit, which
 * already names it (0016).
 *
 * The path it stages is the repository's manifest and not the reader's: `pnpm add` acts on the nearest
 * project manifest at or above the directory it runs in, and the step above names the repository root
 * with `-C`, so a bare name here would commit a member's manifest while the one the add wrote stays
 * modified (#535).
 *
 * @param {(names: string[]) => string[]} spell the same list, spelled where the reader pastes it
 * @returns {string}
 */
export const ADD_MESSAGE = 'chore: add the first dependency';
function addStep(spell) {
  return `git add ${spell(['package.json']).join(' ')} && git commit -m "${ADD_MESSAGE}"`;
}
/**
 * The one line the plan prints for a step whose outcome depends on a choice it cannot see (11.7). The
 * dependency is a placeholder, so whether the add rewrote the manifest is the reader's pick, and a
 * commit with nothing staged exits `1`. It names the other way instead of promising a state.
 */
const ADD_STEP_NOTE = 'if the manifest already declares the package, this commit has nothing to do and exits 1';

/** The branch the migration step names. A step that requires a state prints how to reach it (0018). */
const FEATURE_BRANCH = 'chore/supply-chain-bootstrap';

/**
 * Why the same step appears twice, and what each appearance is for.
 *
 * One before `init --apply`, because the writer refuses to land on work someone else left uncommitted.
 * One after it, because the writer has just made exactly that state, and the next writer — `pin` —
 * refuses it too. `start` promised a path whose own steps could not be completed in order: a
 * `create-next-app` manifest carries carets, `pin` is the verb that clears them, and running `start`
 * literally left the reader with warnings and no route (0015).
 */
const WHY_COMMIT_AFTER =
  'a writer refuses a tree with uncommitted work, so the commit after the writes is what lets the next one run';
/**
 * The one line the pin step carries where the plan reaches importers beyond the root (11.7 row 8).
 *
 * `pin` writes them by default (RFC 0045), so the note names what the next step writes rather than what it
 * leaves: a reader learns the scope before it runs, not after. `pin` prints the same set when it runs,
 * and a reader who meets that sentence at the end of the path instead of in its plan has been told the
 * plan was complete when it was not. It names the files and never what they hold: which specifier each
 * one carries is `exact-versions`' question. The set is the one `pinManifestPaths` reads — the importers
 * the command writes, plus the members the resolve before it records — so a manifest that carries
 * nothing to write, or one it cannot read, is not named: the step promises what the command does, and
 * the baseline sentence was true in exactly that state (review R2-001, R3-001, R4-001, R4-002).
 * It carries no count, for the reason the step names none — the number that matters is what the
 * write finds, which is a fact of the lockfile's contents and not of its keys (#473).
 *
 * @param {string[]} importers
 * @returns {string}
 */
function pinNote(importers) {
  const noun = importers.length === 1 ? 'importer' : 'importers';
  return `pin writes the lockfile ${noun} ${joinNames(importers)}`;
}

/** `a`, `a and b`, `a, b and c`: the shape a sentence about a set of names is built from. */
function joinNames(names) {
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** The one line `pin` adds: the block governs the next add, and something has to govern the ranges already here. */
const WHY_PIN =
  'the workspace block governs the dependencies added next, and pin is what clears the ranges already in the manifest';

/**
 * Two lines of cause, printed on every run. The order is the whole point of the command: without
 * them the steps read as a list of commands rather than a sequence.
 */
const WHY_ORDER = [
  'the workspace block has to exist before the install that reads it, and a lockfile can',
  'only exist after the first add',
];
/**
 * The one line a path that runs pnpm earns: the condition it answers, named and never chosen.
 *
 * pnpm does not ship with Node, and `pnpm init` is the first step a reader without it meets, so the
 * line names the condition — pnpm not being on the PATH — before it names where the installation is
 * documented, and a reader who already has pnpm reads it as not addressed to them. Naming the fact
 * alone read as an unmet prerequisite at the foot of a plan, where a URL reads as a remedy (0033, with
 * its errata). It is a reference and not a command because the only command that produces this state
 * is an installation, and this tool does not choose one for the reader; the condition is the printed
 * step list and not a probe, so two machines that see the same repository print the same bytes (0033,
 * which narrows 0018 here).
 */
const PNPM_REFERENCE =
  'pnpm does not come with Node; if it is not on your PATH, see https://pnpm.io/installation';
/** The one line a foreign lockfile adds to `why this order` (L10): one short sentence, never a block. */
const WHY_MIGRATE_AFTER =
  'migrate comes after the install, because the install is what writes the lockfile it keeps';
/**
 * The one line a refusing writer earns, printed last and only when a printed step writes.
 *
 * A writer refuses with exit `3` and its own sentence names the way out (`commit X or pass
 * --allow-dirty`), so this line is not the error message: it is what to read before taking that way
 * out. The path teaches how to start; a reader who meets a refusal here would otherwise have nothing
 * but the refusal's own advice, and `--allow-dirty` is an escape a stranger can misuse (a field
 * session asked for exactly this pointer: it knew how to start and not how to react).
 */
const WHEN_A_WRITER_REFUSES =
  'if a writer refuses, funky-secure explain <rule> names the reason; pass --allow-dirty only when you understand it';

/**
 * The one line a foreign pin adds: why a pnpm step carries a flag. A step that needs a state prints the
 * command that produces it (0018), and a declaration a human made is never rewritten to make it pass.
 *
 * @param {string} declared
 * @returns {string}
 */
function whyForeignPin(declared) {
  return `package.json declares ${declared}, and the tool never rewrites it, so the pnpm steps carry ${FOREIGN_PIN_FLAG}`;
}

function plural(count, singular, pluralForm) {
  return `${count} ${count === 1 ? singular : pluralForm}`;
}

/**
 * The lockfiles another package manager produced, read from the presence list the collector already
 * resolved (L10). No probe is added: the fact is the one `foreign-lockfile` reports from.
 *
 * @param {object | null} repo
 * @returns {string[]}
 */
function foreignLockfiles(repo) {
  const present = Array.isArray(repo?.present) ? repo.present : [];
  return present.filter((name) => FOREIGN_LOCKFILES.includes(name));
}

/**
 * The steps of S4, in cause order, and only the ones that still apply. Every fact is one the
 * collector already resolved — the repository facts and the plan — so `start` measures nothing of its
 * own and cannot contradict the report about the same repository (S3).
 *
 * Every command in the path is read twice: the fact it acts on is the repository's, which is where
 * `init --apply` and `pin --apply` write, and the directory it acts from is the reader's. A path that
 * does not say so is one a reader below the root cannot paste (issue 535).
 *
 * @param {{ repo: object | null, ctx?: object | null, collector?: object, writes: number, cwd?: string | null }} state
 *   `ctx` and `collector` are what the pin step is read from: the manifests `pin` writes are read through
 *   the same collector the scan used, so the note and the commit name one set.
 * @returns {Promise<PlanStep[]>}
 */
async function pendingSteps({ repo, ctx = null, collector = undefined, writes, uncommitted = false, pins = 0, paths = [], trackLockfile = false, cwd = null }) {
  const present = Array.isArray(repo?.present) ? repo.present : [];
  const foreign = foreignLockfiles(repo);
  // A commit stages what git resolves from where the reader stands, so a name the repository declared
  // is rebased; a pnpm command acts on the nearest manifest at or above that directory, so the project
  // the plan is about is named with `-C`. At the repository root both are no-ops, by construction: the
  // guard in `pathsAtCwd` is what keeps a Windows volume's second spelling out of a root plan (#210).
  const spell = (names) => pathsAtCwd(names, repo?.root ?? null, cwd);
  const dir = pnpmDirFlag(repo, cwd);
  /** @type {PlanStep[]} */
  const steps = [];
  // A step and the one line it may carry are created together, so no later reader has to match the
  // step's text to learn whether it owns a note (R2-001).
  const push = (text, note) => steps.push(note === undefined ? { text } : { text, note });
  // A manifest that declares another manager blocks every pnpm command, so each one carries the flag
  // that runs it under that declaration. A pnpm pin and no pin at all print the plain commands.
  const flag = pnpmFlag(repo);
  const tracked = (paths ?? []).filter((path) => typeof path === 'string' && path !== '');
  // The paths are the plan's own, and the command is the one `init`'s next steps print: both come from
  // `commitWritesStep`, so neither can stage without the commit the next writer requires (issue 145).
  const commitWrites = tracked.length > 0 ? commitWritesStep(tracked) : COMMIT_STEP;
  // The closing commit names what it covers: the lockfile the install writes and the foreign one the
  // migration removes. It stages no manifest: the pin and the add each have a commit of their own, and
  // a commit that stages nothing is not a step (0016, 0028).
  const lockfileAtEnd = foreign.length > 0 || trackLockfile;
  const trackFiles = ['pnpm-lock.yaml', ...foreign];
  const trackStep = `git add ${spell(trackFiles).join(' ')} && git commit -m "${TRACK_MESSAGE}"`;

  if (repo?.inGit !== true) push('git init');
  if (repo?.files?.packageJson === null || repo?.files?.packageJson === undefined) {
    push(`pnpm${dir} init`);
  }
  // The block can only be written over a committed tree, so the commit is a step and not a footnote.
  if (writes > 0 && uncommitted) push(COMMIT_STEP);
  // The block first, then one resolve under it, then the foreign lockfile: `migrate --apply` refuses to
  // remove the only lockfile, so it needs the `pnpm-lock.yaml` the install writes, and the install has
  // to read a block that already exists.
  if (writes > 0) {
    push(
      `funky-secure init --apply  plan the ${plural(writes, 'write', 'writes')}`,
    );
    // `init --apply` leaves the manifest dirty, and `pin --apply` refuses that state. The commit names
    // the files the plan wrote, so an untracked tool cache beside them is not swept in.
    push(commitWrites);
  }
  if (foreign.length > 0) {
    // `pnpm import` reads the foreign lockfile and writes `pnpm-lock.yaml` with the versions it
    // recorded. `pnpm install` never reads it: it resolves from the manifest, so the pins the user
    // migrated from are gone before `migrate` deletes the file that held them (0021).
    push(`pnpm${dir} import${flag}`);
  }
  // Never asked for while another manager's lockfile is present: the add would write a second one.
  if (foreign.length === 0 && !present.includes('pnpm-lock.yaml')) {
    push(`pnpm${dir} add${flag} <your first dependency>`);
    // The add records the dependency in the manifest and the next writer refuses that state, so the
    // commit that produces the clean tree follows it (0018). It prints only where the add printed, and
    // the note is the one line 11.7 defines for a step whose outcome the plan cannot see.
    push(addStep(spell), ADD_STEP_NOTE);
  }
  // `pin` copies the version it writes from `pnpm-lock.yaml`, so a lockfile that records none gives it
  // nothing to copy and the path would announce the ranges and write none of them (0034). The resolve
  // prints before the pin for the same reason it prints after it: this is the command that records a
  // version. It is printed only where a lockfile is already present — without one the add above is the
  // resolve, and a foreign lockfile was resolved by `pnpm import` — so the step answers the state the
  // field measured, a lockfile whose only entries are the managed pnpm and its platform packages.
  if (pins > 0 && foreign.length === 0 && present.includes('pnpm-lock.yaml')) {
    push(resolveLockfileStep(repo, cwd));
  }
  // The ranges already in the manifest are the second debt: the workspace block governs the next
  // `pnpm add`, and only `pin` touches what is in `package.json` today.
  // The step names the command and no count: how many ranges `pin` can write is a fact of what the
  // lockfile records, and `start` reads its presence and its importer keys and nothing those importers
  // hold. A count here announced four pins over a manifest whose fourth range no lockfile resolved
  // (#473). The keys are what the note below is built from, and nothing else (#519, 0045).
  // The manifests the pin step writes, read once: the note names them and the commit stages them, and a
  // second read could answer differently from the step it describes (review R4-001, R4-002). The set is
  // the command's own writes plus the declared members the resolve above records, so the commit covers
  // the manifests that resolve grows the lockfile with and stages nothing that carries no pin.
  const pinTargets =
    pins > 0 ? await pinManifestPaths({ ctx, collector }) : { manifests: [], importers: [] };
  if (pins > 0) {
    push(PIN_STEP, pinTargets.importers.length > 0 ? pinNote(pinTargets.importers) : undefined);
  }
  if (pins > 0) {
    push(resolveLockfileStep(repo, cwd));
    // The pin has a commit of its own, immediately after the resolve it requires: it leaves the
    // manifest dirty and the next writer refuses that state (0028). It prints only where `pin`
    // printed, because a commit that stages nothing is never printed.
    // The step that tracks a lockfile prints for one that is not committed; a repository that
    // already tracks its own has no such step, so this commit is the only one that can carry the
    // resolve's rewrite of it.
    push(pinStep(present.includes('pnpm-lock.yaml') && !trackLockfile, spell, pinTargets.manifests));
  }
  if (foreign.length > 0) {
    push(`git switch -c ${FEATURE_BRANCH}`);
    push(
      'funky-secure migrate --apply  on a feature branch: it refuses to remove a lockfile on main',
    );
  }
  // The last scan reads a tracked lockfile. Whether one will exist is knowable here — the install above
  // writes it, or it is already present — so the step is printed from a fact and not from a guess.
  if (lockfileAtEnd) push(trackStep);

  return steps;
}

/**
 * Whether the plan's own targets carry uncommitted work, which is the state `init --apply` refuses.
 *
 * The same probe `applyPlan` runs, over the same paths, so `start` cannot promise a step the next
 * command will refuse: a failed `git status` is not dirty, because this is guidance and not a gate.
 *
 * @param {{ plan: Array<object>, ctx: object, collector: object }} options
 * @returns {Promise<boolean>}
 */
async function hasUncommitted({ plan, ctx, collector }) {
  const root = ctx?.repo?.root;
  if (typeof root !== 'string' || root === '') return false;
  // The names the catalog declared are repository-relative, which is the coordinate system `git status`
  // answers in, and the probe runs from the root so its pathspec means the same thing. Subtracting the
  // cwd from an absolute path mixed two spellings of one directory and lost the fact that the tree
  // carried work (issue 210).
  const paths = declaredPaths(plan);
  if (paths.length === 0) return false;
  const dirty = await statusPorcelain(collector, paths, root);
  if (dirty === null) return false;
  return dirtyPaths(dirty, paths).length > 0;
}

/**
 * @param {{ off: string[], catalog: Array<object>, pending: PlanStep[], migrate: boolean, foreignPin?: string | null, boot?: boolean, uncovered?: { dir: string, name: string } | null }} options
 * @returns {string}
 */
function renderStart({ off, catalog, pending, migrate, foreignPin = null, boot = false, uncovered = null }) {
  const lines = ['funky-secure start  ·  guidance, nothing is written', ''];

  // The one statement the plan owes a reader whose own manifest its workspace does not reach (0043 D3).
  // The numbered steps below are about the repository's project, and a reader who followed them would
  // have audited neither: the directory was never an importer, so `pin` never wrote it and the closing
  // scan passes over it. It is a line and not a step, so the numbering keeps its bytes and the reader
  // learns which project is not the one being planned (issue 603).
  if (uncovered !== null) {
    lines.push(
      `${uncovered.name}/package.json is not covered by the workspace this plan creates at the repository root`,
      '',
    );
  }

  if (pending.length === 0) {
    lines.push(`the repository is past the start; the next step is ${SCAN_STEP}`);
  } else {
    // The steps are numbered as printed, so a repository missing only the lockfile starts at 1. A
    // directory that is not a repository stops at the step that asks again, so it appends no scan.
    const printed = boot ? pending : [...pending, { text: SCAN_STEP }];
    for (const [index, entry] of printed.entries()) {
      lines.push(`  ${index + 1}  ${entry.text}`);
      // A step whose outcome depends on a choice the plan cannot see carries one unnumbered line under
      // it, and step 14 is today's only case (11.7). The line arrives with the entry, so no rewrite of
      // the step's own text can drop it, and the width is computed here because only this loop knows
      // the number it has to sit under.
      if (entry.note !== undefined) {
        lines.push(`${' '.repeat(String(index + 1).length + 4)}${entry.note}`);
      }
    }

    // Every pnpm step begins with `pnpm `, so the reference is derived from the list that was just
    // printed: no probe decides it, and a path that needs no pnpm step argues for nothing (0033).
    if (printed.some((entry) => entry.text.startsWith('pnpm '))) lines.push('', `  ${PNPM_REFERENCE}`);

    if (boot) {
      lines.push('', `  ${WHY_START_AGAIN}`);
    } else {
      // `why this order` explains an order, so it is printed only when there is one to explain.
      lines.push('', 'why this order', ...WHY_ORDER.map((line) => `  ${line}`));
      // Each reason is printed only when its step is, so the block never argues for a step that is absent.
      if (pending.some((entry) => entry.text.includes('git commit'))) lines.push(`  ${WHY_COMMIT_AFTER}`);
      if (pending.some((entry) => entry.text.includes('pin --apply'))) lines.push(`  ${WHY_PIN}`);
      if (migrate) lines.push(`  ${WHY_MIGRATE_AFTER}`);
      // The reason is printed only where a step carries the flag, so the block never argues for a
      // condition no printed command meets.
      if (foreignPin !== null && pending.some((entry) => entry.text.includes(FOREIGN_PIN_FLAG))) {
        lines.push(`  ${whyForeignPin(foreignPin)}`);
      }
      // No line predicts which root an install resolves to. The project's own `pnpm-workspace.yaml` is
      // what makes it the workspace root, and a project that carries none is one whose own plan writes
      // it before any step that writes a lockfile — so that write decides the answer, not the walk that
      // read the tree. Predicting it from the tree was false in every field session that watched
      // `pnpm add` write this repository's own lockfile (issue 144); `scan`'s lockfile finding reports
      // what is on disk instead.
    }
  }

  // The same sentence the report prints (S6), from the same helper, so the two cannot disagree about
  // what the starter preset left unrun. `start` re-resolves the policy with no config, so every rule in
  // this set is the preset's and the block always names that cause.
  const notRun = notRunLines({ off, catalog, preset: START_PRESET });
  if (notRun.length > 0) lines.push('', ...notRun);

  // A refusal is the one thing the path cannot demonstrate, so it names what to read instead. It is
  // printed only where a step writes, for the same reason every other reason is: a line that argues
  // for a step the reader does not have is a line about nothing.
  if (pending.some((entry) => entry.text.includes('--apply'))) lines.push('', `  ${WHEN_A_WRITER_REFUSES}`);

  return `${lines.join('\n')}\n`;
}

/**
 * @param {object} options
 * @param {string} options.cwd
 * @param {object} options.env
 * @param {object} options.stdout
 * @param {string} [options.preset] the preset the plan is derived under; the repository's own by default
 * @param {Array<object>} [options.catalog]
 * @param {object} [options.collector]
 * @returns {Promise<number>} exit code, always 0
 */
export async function run({ cwd, env, stdout, preset, catalog = defaultCatalog, collector }) {
  const { report, ctx, policy, probes } = await collectScan({
    cwd,
    env,
    scope: 'all',
    preset,
    failOn: 'none',
    catalog,
    collector,
  });

  // A directory that is not a repository yet has no plan to print: R7 declares `outside git, skip`, so
  // W2 is not planned until one exists, and the dirty-tree question has no git to answer it. Printing a
  // plan from here is what the field loop met as a count that `init --apply` contradicted one step
  // later, so the path stops at the step that asks again (0031).
  if (ctx.repo?.inGit !== true) {
    const bootStarter = resolvePolicy({ catalog, presetFromFlag: START_PRESET, failOn: 'none' });
    stdout.write(
      renderStart({
        off: offByPolicy(bootStarter),
        catalog,
        pending: pendingBootSteps({ repo: ctx.repo }),
        migrate: false,
        boot: true,
      }),
    );
    return 0;
  }

  // The same plan `init` derives: one number for the steps, and the paths whose state decides whether
  // the write would land over uncommitted work.
  const plan = derivePlan({ ctx, policy, catalog, report }).filter(
    (item) => item.state === 'would-write',
  );
  const writes = plan.length;
  // A real run has no injected collector: `start` asks git one question and reads the manifests the pin
  // step names, so it uses the collector the scan already built — the one with `read` — instead of a
  // second one that would answer the same question differently (review R4-001).
  const probe = probes ?? collector ?? createCollector();
  const uncommitted = writes > 0 && (await hasUncommitted({ plan, ctx, collector: probe }));
  // The ranges the manifest already carries: `start` is guidance, so it names the verb that clears them
  // instead of counting them again. A finding is enough — the count is what the step says.
  const floating = (report.findings ?? []).filter((finding) => finding.code === 'floating-range').length;

  // The honesty line describes the preset this command recommends, not the repository's own policy:
  // S4's last step runs `scan --preset starter`, so that is the coverage the reader will get.
  const starter = resolvePolicy({ catalog, presetFromFlag: START_PRESET, failOn: 'none' });

  const pending = await pendingSteps({
    repo: ctx.repo,
    ctx,
    collector: probe,
    writes,
    uncommitted,
    pins: floating,
    // The directory every printed step is pasted in: the plan describes the repository's project, and
    // the commands are read where the reader stands (issue 535).
    cwd: ctx.cwd ?? ctx.repo.root,
    trackLockfile: (report.findings ?? []).some(
      (finding) => finding.rule === 'lockfile-committed' && finding.status !== 'pass',
    ),
    // The plan's own targets, spelled the way git wants them: the same paths `applyPlan` writes, one
    // entry per file. Two plan items over one file (W3 and W3b) are one path to stage, which is why
    // this is `writtenPaths` and not a map over the items.
    // A step a reader pastes has to work where the reader stands. At the repository root the names the
    // catalog declared are already pasteable and do not depend on how the directory is spelled; below
    // it, the path is computed against the cwd, because `../` is what works there (issue 210).
    paths: sameDirectory(ctx.cwd ?? ctx.repo.root, ctx.repo.root)
      ? declaredPaths(plan)
      : writtenPaths(plan, ctx.cwd ?? ctx.repo.root),
  });
  const migrate = foreignLockfiles(ctx.repo).length > 0;
  stdout.write(
    renderStart({
      off: offByPolicy(starter),
      catalog,
      pending,
      migrate,
      foreignPin: declaredForeignManager(declaredPackageManager(ctx.repo)),
      // The manifest the plan does not reach, when the plan was asked from below it (0043 D3).
      uncovered: ctx.repo?.uncoveredManifest ?? null,
    }),
  );
  return 0;
}
