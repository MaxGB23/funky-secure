/**
 * The write plan (RFC 11.2): items, both renderings, and the only write path in the product.
 *
 * A plan item is derived from a rule that knows how to fix what it reported; the writer itself is
 * generic. Nothing here chooses *where* to write — the target comes from the closed catalog of the
 * RFC, and `paths.js` validates containment before the bytes leave the process.
 */

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, relative } from 'node:path';

import { ConfigError, RefusalError } from './errors.js';
import { resolveLockfileStep } from './foreign-pin.js';
import { statusPorcelain, repoRoot } from './git.js';
import { pathsAtCwd } from './paths.js';
import { renderPath, substituteHome } from './render-path.js';
import { FOREIGN_LOCKFILES } from './targets.js';

export const PLAN_STATES = ['would-write', 'would-skip', 'conflict'];

/**
 * The 96-column ceiling of 10.3, for the plan list: a plan item's path is shortened to fit the line it is
 * on rather than allowed to cross it. The apply line is the documented exception of 10.3 -- a ledger line
 * carries a 64-character digest, and shortening a path around it would misrepresent both the length of
 * the path and the identity the digest states -- so the ledger line is substituted and never shortened.
 */
const WIDTH = 96;
/** The two spaces a plan item hangs from its heading. */
const ITEM_PREFIX = '  ';
/** The `write  ` ledger prefix of the apply line. */
const APPLY_PREFIX = 'write  ';

/** The command that prints the rest of the path: the plan `start` derives from the same report (11.7). */
export const START_STEP = 'funky-secure start';

/** @param {string} content */
export function digestOf(content) {
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

/**
 * @param {{ target: string, operation: string, path: string, relative?: string | null, content?: string | null, state?: string, reason?: string }} item
 */
export function planItem({ target, operation, path, relative = null, content = null, state = 'would-write', reason = '' }) {
  return {
    target,
    operation,
    path,
    relative,
    digest: content === null ? null : digestOf(content),
    reason,
    state,
    content,
  };
}

/**
 * Collects the plan items of every active rule that can plan (RFC 11.2).
 * @param {{ ctx: object, policy: object, catalog: Array<object>, report?: object }} options
 */
export function derivePlan({ ctx, policy, catalog = [], report }) {
  const items = [];
  for (const rule of catalog) {
    if (!policy.active.includes(rule.id)) continue;
    if (typeof rule.plan !== 'function') continue;
    for (const item of rule.plan(ctx, { policy, severity: policy.severities[rule.id], report })) {
      items.push(item);
    }
  }
  return items;
}

function serializable(item) {
  // `relative` is the name the catalog declared, kept so the plan can print a path a reader can paste
  // from the repository root. The published document names an absolute path and nothing else.
  const { content, relative, ...rest } = item;
  return rest;
}

/**
 * @param {{ tool: { name: string, version: string }, command: string, policy: object, plan: Array<object>, refused?: Array<object>, timestamp?: string }} options
 */
export function renderPlanJson({ tool, command, policy, plan, refused = [], timestamp }) {
  const document = {
    schemaVersion: 1,
    tool,
    command,
    policy: { preset: policy.preset, quarantineMinutes: policy.quarantineMinutes, failOn: policy.failOn },
    plan: plan.map(serializable),
    refused,
  };
  if (timestamp !== undefined) document.generatedAt = timestamp;
  return `${JSON.stringify(document, null, 2)}\n`;
}

/**
 * The `git status` entries that name one of these repository-relative paths.
 *
 * Both sides are already in the repository's own coordinate system, so this is a set intersection and
 * no path arithmetic. Windows keeps one file under more than one spelling, so the comparison folds
 * case there and only there: on a case-sensitive filesystem two names are two files (issue 210).
 *
 * @param {string[]} entries porcelain entries, `XY <root-relative path>`
 * @param {string[]} paths repository-relative paths
 * @returns {string[]} the entries that name one of those paths
 */
export function dirtyPaths(entries, paths) {
  const folded = process.platform === 'win32';
  const wanted = new Set(paths.map((path) => (folded ? path.toLowerCase() : path)));
  return entries.filter((entry) => {
    const path = entry.slice(3);
    return wanted.has(folded ? path.toLowerCase() : path);
  });
}

/**
 * The repository-relative names the plan declares, one per written file.
 *
 * These are the names the catalog wrote down, not a value computed by subtracting a root from a path.
 * A Windows volume can spell one directory two ways, and a subtraction between two spellings answers
 * `../../../..` instead of a name - which is what printed paths nobody can paste (issue 210).
 *
 * @param {Array<object>} plan
 * @returns {string[]}
 */
export function declaredPaths(plan) {
  const paths = [];
  for (const item of plan) {
    if (item.state !== 'would-write') continue;
    if (typeof item.relative !== 'string' || item.relative === '') continue;
    const name = item.relative.replaceAll('\\', '/');
    if (!paths.includes(name)) paths.push(name);
  }
  return paths;
}

/**
 * The paths a plan writes, relative to the repository root and in plan order, one entry per file
 * (RFC 11.2.2). A plan item that is already at policy or refused writes nothing, so it is not staged
 * either, and two items over one file — W3 and W3b, or W1a and W1c if they were ever split — name the
 * file once: `git add` takes a path, not a plan item.
 *
 * `init`'s next steps and `start`'s commit line both read this, so the two commands cannot spell the
 * same plan differently.
 * @param {Array<object>} plan
 * @param {string | null} root
 * @returns {string[]}
 */
export function writtenPaths(plan, root) {
  const paths = [];
  for (const item of plan) {
    if (item.state !== 'would-write') continue;
    if (typeof item.path !== 'string' || item.path === '') continue;
    const path = typeof root === 'string' ? relative(root, item.path) : item.path;
    const normalized = path.split('\\').join('/');
    if (!paths.includes(normalized)) paths.push(normalized);
  }
  return paths;
}

/**
 * The message the commit that closes the writes carries. It is deliberately dull and deliberately
 * shared: `init`'s next steps and `start`'s step print one string, so the two commands cannot spell the
 * same commit differently (11.2.2, 11.7 row 5).
 */
export const APPLY_MESSAGE = 'chore: apply funky-secure';

/**
 * The command that closes the writes: a `git add` of the paths the plan wrote, and the commit that
 * records them.
 *
 * It is one command and not two steps. `git add` alone is the staging half of a commit, and a reader
 * who follows a block that stops there leaves the tree in exactly the state `applyPlan` refuses — so
 * the writer reached next refuses the writes the block just told the reader to leave behind (issue 145).
 * The paths are the plan's own (the catalog's declared names), one entry per file and in plan order, so
 * an untracked tool cache beside them stays out of the commit and every file the plan wrote is staged,
 * including a `package.json` that two items touch.
 *
 * @param {string[]} paths
 * @returns {string}
 */
export function commitWritesStep(paths) {
  return `git add ${paths.join(' ')} && git commit -m "${APPLY_MESSAGE}"`;
}

/**
 * The steps only a human can run (RFC 11.2.2), in the order they must run. This tool never runs an
 * install, never migrates and never stages (RFC 11.6), so each step is printed and left alone.
 *
 * `init` names **no** install command, because it cannot derive one. The resolve a reader needs next
 * depends on facts `init` does not own — a foreign lockfile, a manifest with no lockfile, a range the
 * `pin` step has not cleared yet — and a subcommand's own line that contradicts the ordered path it
 * was reached from leaves the reader with two commands and no way to tell which is authoritative
 * (issue 132). The block therefore ends by naming `start`, which prints the plan it derives from the
 * same report and the same write plan (0003, 0018).
 *
 * `--from` is deliberately omitted from the migrate step: the plan names the command, and `migrate`
 * names the manager it actually finds. A `yarn.lock` needs `pnpm import`, not `pnpm install`, so
 * pinning `--from npm` here would force the wrong step on a yarn repository (RFC 11.2.2, 11.3).
 *
 * @param {{ plan?: Array<object>, repo?: object | null, cwd?: string | null }} [options]
 * @returns {string[]}
 */
export function deriveNextSteps({ plan = [], repo = null, cwd = null } = {}) {
  if (repo === null || repo === undefined) return [];
  const present = Array.isArray(repo.present) ? repo.present : [];
  const hasLockfile = present.includes('pnpm-lock.yaml');
  const foreign = present.filter((name) => FOREIGN_LOCKFILES.includes(name));

  const steps = [];
  if (hasLockfile && foreign.length > 0) steps.push('funky-secure migrate --apply');

  // The commit stages what the plan wrote, and `init` reads the repository root whatever directory it
  // was asked from: the names are the catalog's own, spelled against the directory the reader pastes
  // the commit in, so a member's manifest is never committed in the root's place (issue 535). At the
  // root the guard inside `pathsAtCwd` returns them unchanged (#210).
  const written = pathsAtCwd(declaredPaths(plan), repo.root ?? null, cwd);
  if (written.length > 0) steps.push(commitWritesStep(written));

  // The install this repository needs is derived from the facts above, so the block names the command
  // that derives it instead of guessing one: a plan with no human step still prints no heading.
  if (steps.length > 0) steps.push(START_STEP);

  return steps;
}

/**
 * `pin`'s next step (11.9): the resolve that re-records the `specifier` field the write desynced, and
 * the flag the manifest's own declaration requires. It is the same string `start` prints in its path
 * (11.7 step 8), read from the same module, because two spellings of one step ten lines apart is the
 * defect issue 132 reports.
 *
 * @param {{ repo?: object | null, cwd?: string | null }} [options]
 * @returns {string[]}
 */
export function derivePinNextSteps({ repo = null, cwd = null } = {}) {
  if (repo === null || repo === undefined) return [];
  return [resolveLockfileStep(repo, cwd)];
}

/**
 * @param {{ command: string, preset: string, plan: Array<object>, refused?: Array<object>, nextSteps?: string[] }} options
 */
export function renderPlanHuman({ command, preset, plan, refused = [], apply = false, nextSteps = [] }) {
  const mode = apply ? 'applying the plan below' : 'plan only (nothing has been written)';
  const lines = [`funky-secure ${command}  ·  preset ${preset}  ·  ${mode}`, ''];

  if (plan.length === 0) {
    lines.push('nothing to apply', '');
  } else {
    const groups = [
      ['would write', 'would-write'],
      ['would not write', 'would-skip'],
      ['conflicts', 'conflict'],
    ];
    for (const [heading, state] of groups) {
      const items = plan.filter((item) => item.state === state);
      if (items.length === 0) continue;
      lines.push(heading);
      for (const item of items) {
        // The reason is a sentence the writer built around a path — `a config already exists at <path>; …` —
        // so it is substituted too and never shortened (`S1`, `S2`): a sentence has no column bound, and the
        // account is never its subject. The JSON keeps the reason whole (S5).
        const reason = item.reason === '' ? '' : `   (${substituteHome(item.reason)})`;
        // The plan names an absolute path, and the account is never part of it (`S1`, `S3`): it is
        // substituted first and shortened only when it does not fit the ceiling of 10.3.
        lines.push(
          `${ITEM_PREFIX}${renderPath(item.path, WIDTH - ITEM_PREFIX.length)}`,
          `    ${item.operation}${reason}`,
        );
      }
      lines.push('');
    }
  }

  for (const refusal of refused) lines.push(`refused  ${refusal.reason}`, '');

  const writes = plan.filter((item) => item.state === 'would-write').length;
  const skips = plan.filter((item) => item.state === 'would-skip').length;
  const conflicts = plan.filter((item) => item.state === 'conflict').length;
  lines.push(`summary  ${writes} write${writes === 1 ? '' : 's'} · ${skips} already at policy · ${conflicts} conflict${conflicts === 1 ? '' : 's'}`);

  if (nextSteps.length > 0) {
    lines.push('', 'next steps');
    for (const step of nextSteps) lines.push(`  ${step}`);
  }

  return `${lines.join('\n')}\n`;
}

/**
 * A refusal that leads with the action (S5): `cli.run` prints `action` first and the diagnosis after
 * a `reason:` label, so the diagnosis stays the error message.
 *
 * A refusal is a decision, not a failure to answer: it exits 3 (RFC 10.4), while a question the tool
 * could not resolve exits 2. The write path only ever refuses.
 * @param {string} action what the human must do first
 * @param {string} message the internal diagnosis
 * @returns {RefusalError}
 */
function refusal(action, message) {
  return new RefusalError(message, action);
}

/**
 * The only place in the product that writes a file (RFC 11.2, 11.5).
 *
 * A dirty target is refused unless `--allow-dirty`: a security tool does not mix its edits with a
 * stranger's. Every write is printed before it happens, with its digest, in the same run.
 *
 * The dirty check is a set intersection between the names the plan declares and the entries `git status`
 * answers with, both root-relative, and the probe runs from the root git reports (issue 567, I-71).
 * Subtracting the cwd from an already-canonical absolute path was arithmetic between two spellings of
 * one directory: through a junction on win32 or a symlink on POSIX the answer was `../repo/package.json`,
 * which matches no root-relative entry, so a dirty target was written over instead of refused.
 *
 * @param {{ plan: Array<object>, allowDirty?: boolean, collector: object, stdout: object }} options
 * @returns {Promise<number>} exit code
 */
export async function applyPlan({ plan, allowDirty = false, collector, stdout }) {
  const writes = plan.filter((item) => item.state === 'would-write');
  if (writes.length === 0) {
    stdout.write('nothing to apply\n');
    return 0;
  }

  // The guard asks git about the name the catalog declared, so an item that declares none is a broken
  // item rather than an item nothing writes: it used to be left out of the probe and written anyway
  // (issue 567 review). The check runs before the first write, so a plan that cannot be checked leaves
  // the tree exactly as it found it. An item that is not written is not asked about.
  //
  // The path a diagnosis names is substituted and never shortened (`S1`, `S2`): these are sentences on
  // stderr, and the account is never the subject of one.
  for (const item of writes) {
    if (typeof item.relative !== 'string' || item.relative === '') {
      throw new ConfigError(`plan item for ${substituteHome(item.path)} carries no repository-relative name`);
    }
  }

  if (!allowDirty) {
    // The repository's own coordinate system, twice: `declaredPaths` names the files the catalog wrote
    // down, `repoRoot` is the spelling git reports the worktree by - and it runs from the invocation
    // directory, which is where the question `which root is this?` has to be asked. The root is not
    // optional: the names are relative to it and a pathspec is read relative to the directory git runs
    // in, so a root the tool could not name would be probed from the invocation directory, answer
    // nothing, and call a dirty tree clean. A missing fact is refused, never rewritten as a pass.
    const paths = declaredPaths(plan);
    const root = await repoRoot(collector);
    const dirty = root === null ? null : await statusPorcelain(collector, paths, root);
    if (dirty === null) {
      throw refusal(
        'pass --allow-dirty, or fix git so git status answers, then re-run',
        'cannot check the working tree: git status failed',
      );
    }
    const touched = [...new Set(dirtyPaths(dirty, paths).map((entry) => entry.slice(3)))];
    if (touched.length > 0) {
      const named = touched.join(', ');
      throw refusal(
        `commit ${named} or pass --allow-dirty, then re-run`,
        `refusing to write over uncommitted changes: ${named}`,
      );
    }
  }

  for (const item of writes) {
    if (typeof item.content !== 'string') {
      throw new ConfigError(`plan item for ${substituteHome(item.path)} carries no content`);
    }
    if (digestOf(item.content) !== item.digest) {
      throw new ConfigError(`plan item for ${substituteHome(item.path)} changed after it was planned`);
    }
    // The ledger line names the path whole and never shortened: the line carries a 64-character digest,
    // so a middle cut around it would misrepresent both the path and the digest (10.3).
    stdout.write(`${APPLY_PREFIX}${substituteHome(item.path)}  ${item.operation}  ${item.digest}\n`);
    await mkdir(dirname(item.path), { recursive: true });
    await writeFile(item.path, item.content, 'utf8');
  }

  return 0;
}
