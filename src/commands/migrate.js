/**
 * `migrate` (RFC 11.3, 4.6): the five-step plan for leaving npm or yarn behind.
 *
 * The tool never runs steps 1-3 or 5. `--apply` performs step 4 only: it removes the foreign
 * lockfile(s) after re-checking every precondition (RFC 11.5 point 4), and refuses with the action a
 * human must take first, followed by the reason (S5) — never a silent no-op.
 */

import { lstat, rm } from 'node:fs/promises';
import { join } from 'node:path';

import { ConfigError, RefusalError } from '../lib/errors.js';
import {
  FOREIGN_PIN_FLAG,
  declaredForeignManager,
  declaredPackageManager,
  pnpmFlag,
  IMPORT_STEP,
} from '../lib/foreign-pin.js';
import { defaultBranch, statusPorcelain } from '../lib/git.js';
import { renderPath, substituteHome } from '../lib/render-path.js';
import { dirtyPaths } from '../lib/plan.js';
import { validateWriteTarget } from '../lib/paths.js';
import { collectScan } from '../lib/scan.js';
import { FOREIGN_LOCKFILES } from '../lib/targets.js';
import { catalog as defaultCatalog } from '../rules/index.js';

/** 10.3: no rendered line but a command exceeds 96 columns, and a removal line is not a command. */
const WIDTH = 96;
const REMOVE_PREFIX = 'remove  ';

/** `.npmrc` keys pnpm no longer reads, and where the same decision does work (RFC 1.3, 4.1, E8). */
const REPORT_ONLY_KEYS = Object.freeze([
  {
    key: 'minimum-release-age',
    works: 'minimumReleaseAge in pnpm-workspace.yaml (or the pnpm global config)',
  },
  {
    key: 'save-exact',
    works: 'saveExact in the pnpm global config (pnpm config set save-exact true --location=global)',
  },
  {
    key: 'ignore-scripts',
    works: 'ignoreScripts in pnpm-workspace.yaml (or the pnpm global config)',
  },
]);

const SECRET_LINE = /(?:^|[\s"'=])(?:[A-Za-z0-9_]*?(?:TOKEN|SECRET|PASSWORD|_AUTH)[A-Za-z0-9_]*)\s*[:=]/i;

/**
 * The flag the printed pnpm commands carry, and the predicate that decides it, live in
 * `lib/foreign-pin.js`: `start`, `migrate` and the writers' next steps print one answer instead of
 * three (issue 132).
 */

/**
 * The branch names the RFC 11.3 fallback treats as a default branch when no remote HEAD can be read.
 * Matching one of them is a refusal, and the refusal says that the check is a fallback.
 */
const FALLBACK_DEFAULT_BRANCHES = Object.freeze(['main', 'master']);

/** Why a catalog path may not be removed here (RFC 11.5 points 2-4), in the user's words. */
const TARGET_REFUSALS = Object.freeze({
  'not-relative': 'the path is not a repository-relative path',
  'basename-mismatch': 'the resolved file name does not match the lockfile catalog entry',
  unresolvable: 'the file or its directory cannot be resolved',
  'outside-root': 'the file resolves outside the repository root',
});

/**
 * A refusal that leads with the action (S5). `cli.run` prints `action` on the first line and the
 * diagnosis after a `reason:` label, so the diagnosis stays the error message.
 *
 * The distinction this file has to make: a refusal (exit 3) is a decision about a situation the tool
 * understood — the branch is the default one, the tree is dirty, the only lockfile would be deleted.
 * An unanswered question (exit 2) is a situation it could not read, and `unanswered` below names those.
 * @param {string} action what the human must do first
 * @param {string} message the internal diagnosis
 * @returns {RefusalError}
 */
function refusal(action, message) {
  return new RefusalError(message, action);
}

/**
 * The other half of the same distinction: the tool asked git and git did not answer, so there was no
 * situation to decide about and nothing was refused (exit 2).
 * @param {string} action what the human must do first
 * @param {string} message the internal diagnosis
 * @returns {ConfigError}
 */
function unanswered(action, message) {
  const error = new ConfigError(message);
  error.action = action;
  return error;
}

/** The action of a branch precondition: the removal only makes sense on a feature branch (S5). */
const FEATURE_BRANCH_ACTION =
  'switch to a feature branch (git switch -c chore/supply-chain-bootstrap) and re-run migrate --apply';

function npmrcLines(text) {
  if (typeof text !== 'string') return [];
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#') && !line.startsWith(';'));
}

function npmrcKey(line) {
  const equals = line.indexOf('=');
  return (equals === -1 ? line : line.slice(0, equals)).trim();
}

/** The lockfile each named manager must leave behind, so `--from` can be checked against evidence. */
const LOCKFILE_FOR = {
  npm: { source: 'package-lock.json', test: (name) => name === 'package-lock.json' },
  yarn: { source: 'yarn.lock', test: (name) => name === 'yarn.lock' },
  bun: { source: 'bun.lock', test: (name) => name.startsWith('bun.lock') },
};

function resolvedOrigin({ from, foreign }) {
  if (from !== 'auto') return from;
  if (foreign.includes('yarn.lock')) return 'yarn';
  if (foreign.includes('package-lock.json')) return 'npm';
  if (foreign.some((name) => name.startsWith('bun.lock'))) return 'bun';
  return 'unknown';
}

function workflowSuggestions(workflows) {
  const suggestions = [];
  for (const workflow of workflows) {
    const lines = workflow.text.split(/\r?\n/);
    lines.forEach((line, index) => {
      if (!/\b(?:npm|yarn)\b/i.test(line)) return;
      if (SECRET_LINE.test(line)) return;
      suggestions.push({ path: workflow.path, line: index + 1, text: line.trim() });
    });
  }
  return suggestions;
}

/**
 * Step 4 (RFC 11.3): remove the foreign lockfile(s), or refuse with the reason.
 *
 * Every precondition is checked here, again, immediately before the removal (RFC 11.5 point 4), and a
 * refusal always writes nothing. The paths come from `ctx.repo.present` filtered by the fixed lockfile
 * catalog, never from an argument or from a repository string.
 *
 * @param {object} options
 * @param {string} options.root resolved worktree root
 * @param {string[]} options.foreign foreign lockfiles present at the root
 * @param {boolean} options.hasPnpmLock
 * @param {string | null} options.branch the current branch, as `repoFacts` resolved it
 * @param {boolean} options.allowDirty
 * @param {string} options.pnpmFlag the flag the printed pnpm commands carry, or the empty string
 * @param {object} options.collector
 * @param {object} options.stdout
 * @returns {Promise<number>} exit code
 */
async function applyRemoval({
  root,
  foreign,
  hasPnpmLock,
  branch,
  allowDirty,
  pnpmFlag = '',
  collector,
  stdout,
}) {
  if (foreign.length === 0) {
    // Nothing is at risk, so this is not a refusal: it is the honest answer for an already-migrated
    // repository. It is printed, so it is never a silent no-op.
    stdout.write('nothing to remove: no foreign lockfile is present\n');
    return 0;
  }

  const names = foreign.join(', ');

  if (!hasPnpmLock) {
    throw refusal(
      `create pnpm-lock.yaml first (run ${IMPORT_STEP}${pnpmFlag}), then re-run migrate --apply`,
      `refusing to remove ${names}: pnpm-lock.yaml is absent (never delete the only lockfile)`,
    );
  }

  if (!allowDirty) {
    // The names `ctx.repo.present` reported, which are repository-relative already, and a probe run from
    // the root those names are relative to: one coordinate system, so the answer is a set intersection
    // and no path arithmetic (issue 567, I-71). Subtracting the cwd from a canonical absolute path asked
    // git about `../repo/package-lock.json` through a junction or a symlink, which matches no
    // root-relative entry and turned a dirty lockfile into a git that could not answer.
    const dirty = await statusPorcelain(collector, foreign, root);
    if (dirty === null) {
      throw unanswered(
        'pass --allow-dirty, or fix git so git status answers, then re-run',
        `refusing to remove ${names}: git could not report the working tree status (git status --porcelain -z failed)`,
      );
    }
    const touched = [...new Set(dirtyPaths(dirty, foreign).map((entry) => entry.slice(3)))];
    if (touched.length > 0) {
      throw refusal(
        `commit ${touched.join(', ')} or pass --allow-dirty, then re-run`,
        `refusing to remove ${names}: uncommitted changes for ${touched.join(', ')} (git status --porcelain -z)`,
      );
    }
  }

  if (branch === null) {
    throw unanswered(
      'check out a feature branch and re-run migrate --apply',
      `refusing to remove ${names}: git could not resolve the current branch (git rev-parse --abbrev-ref HEAD failed)`,
    );
  }
  if (branch === 'HEAD') {
    throw refusal(
      'check out a branch and re-run migrate --apply',
      `refusing to remove ${names}: HEAD is detached`,
    );
  }

  const base = await defaultBranch(collector);
  if (base === null) {
    if (FALLBACK_DEFAULT_BRANCHES.includes(branch)) {
      throw refusal(
        FEATURE_BRANCH_ACTION,
        `refusing to remove ${names}: the current branch ${branch} matches the main/master check, which is a fallback because refs/remotes/origin/HEAD could not be read (the repository has no remote)`,
      );
    }
  } else if (branch === base) {
    throw refusal(
      FEATURE_BRANCH_ACTION,
      `refusing to remove ${names}: the current branch ${branch} is the default branch, read from refs/remotes/origin/HEAD`,
    );
  }

  const removed = [];
  const approved = [];

  // Validation runs over the whole set before the first deletion: a refusal on the third lockfile
  // must not leave the first two gone, because step 4 has no rollback (RFC 11.4).
  //
  // Every refusal below is a sentence a human reads, not a bounded line, so the path is substituted and
  // never shortened (`S1`, `S2`): the account is never the subject, and a refusal is exactly where a
  // reader pastes the path back into a terminal.
  for (const name of foreign) {
    const path = join(root, name);
    const target = validateWriteTarget({ root, relative: name, expectedBasename: name });
    if (!target.ok) {
      throw refusal(
        `remove ${name} by hand if it is the foreign lockfile you meant to delete`,
        `refusing to remove ${substituteHome(path)}: ${TARGET_REFUSALS[target.reason] ?? target.reason}`,
      );
    }
    let info;
    try {
      info = await lstat(path);
    } catch {
      throw refusal(
        're-run migrate --apply to re-read the lockfiles',
        `refusing to remove ${substituteHome(path)}: it disappeared before the removal`,
      );
    }
    if (!info.isFile()) {
      throw refusal(
        `remove ${substituteHome(path)} by hand if it is a lockfile you meant to delete`,
        `refusing to remove ${substituteHome(path)}: it is not a regular file (step 4 removes files only)`,
      );
    }
    approved.push({ name, path });
  }

  for (const { name, path } of approved) {
    stdout.write(`${REMOVE_PREFIX}${renderPath(path, WIDTH - REMOVE_PREFIX.length)}\n`);
    await rm(path);
    removed.push(name);
  }

  stdout.write(`step 4 complete: removed ${removed.join(', ')}\n`);
  return 0;
}

/**
 * @param {object} options
 * @param {string} options.cwd
 * @param {object} options.env
 * @param {object} options.stdout
 * @param {string} [options.from]
 * @param {boolean} [options.apply]
 * @param {boolean} [options.allowDirty] allow step 4 over uncommitted lockfile changes
 * @param {Array<object>} [options.catalog]
 * @param {object} [options.collector]
 * @returns {Promise<number>} exit code
 */
export async function run({
  cwd,
  env,
  stdout,
  from = 'auto',
  apply = false,
  allowDirty = false,
  catalog = defaultCatalog,
  collector,
}) {
  const { ctx, probes } = await collectScan({
    cwd,
    env,
    scope: 'repo',
    failOn: 'none',
    catalog,
    collector,
  });

  if (ctx.repo?.inGit !== true) {
    throw refusal(
      'run migrate inside a git worktree',
      'migrate needs a git repository: step 4 removes a tracked lockfile on a branch, and this directory is not inside one',
    );
  }

  const present = ctx.repo.present ?? [];
  const foreign = present.filter((name) => FOREIGN_LOCKFILES.includes(name));
  const packageManager = declaredPackageManager(ctx.repo);
  // A declaration naming another manager blocks every pnpm command, so the commands this plan prints
  // carry the flag that runs them under it. The declaration itself is never rewritten.
  const foreignPin = declaredForeignManager(packageManager);
  const flag = pnpmFlag(ctx.repo);
  const npmrc = npmrcLines(ctx.repo.files?.npmrc?.text ?? '');
  const managerLines = npmrc.filter((line) =>
    /^(?:package-manager|package_manager|packageManager)\b/i.test(line),
  );

  // `--from` names a manager the repository must actually hold. Without this it only changed the
  // header of the plan and recommended the detected manager anyway, which is a flag that lies about
  // what it did (0021).
  if (from !== 'auto') {
    const expected = LOCKFILE_FOR[from];
    if (expected !== undefined && !foreign.some((name) => expected.test(name))) {
      // The absence and the expectation are two clauses, never one sentence denying itself: the older
      // "it holds no foreign lockfile, not package-lock.json" was read as a contradiction (F3), because
      // "not package-lock.json" attaches to a noun the reader had just been told does not exist. So the
      // message states what is held — nothing at all, or the foreign lockfiles that are there — and then
      // what `--from` asked for.
      const held =
        foreign.length === 0
          ? 'there is no foreign lockfile here'
          : `the foreign lockfile here is ${foreign.join(' and ')}`;
      throw unanswered(
        `--from ${from} names a manager this repository does not hold: ${held}, and --from ${from} needs ${expected.source}`,
        `run migrate --apply without --from, so the detected manager decides`,
      );
    }
  }

  const hasPnpmLock = present.includes('pnpm-lock.yaml');
  const origin = resolvedOrigin({ from, foreign });
  const reportOnly = REPORT_ONLY_KEYS.filter((entry) =>
    npmrc.some((line) => npmrcKey(line).toLowerCase() === entry.key),
  );
  // Composite actions are CI too (S11): a `uses:` or a `run:` inside `.github/actions/**/action.yml`
  // is as followable as one in a workflow, and the rule already reads them. A file without a `runs:`
  // block is not an action, so it contributes no suggestion.
  const actionFiles = (ctx.repo.actionFiles ?? []).filter(
    (file) => typeof file.text === 'string' && /^runs:/m.test(file.text),
  );
  const suggestions = workflowSuggestions([...(ctx.repo.workflows ?? []), ...actionFiles]);

  const lines = [
    `funky-secure migrate  ·  from ${origin}${apply ? '  ·  apply' : '  ·  plan only (nothing has been written)'}`,
    '',
    '1. evidence',
    `   foreign lockfiles   ${foreign.length === 0 ? '(none present)' : foreign.join(', ')}`,
    `   packageManager      ${packageManager ?? '(not declared)'}`,
    `   .npmrc              ${managerLines.length === 0 ? '(no manager lines)' : managerLines.join(' / ')}`,
    '',
    '2. report-only .npmrc keys pnpm does not read',
  ];

  if (reportOnly.length === 0) {
    lines.push('   (none present)');
  } else {
    for (const entry of reportOnly) {
      lines.push(`   ${entry.key}  →  ${entry.works}`);
    }
  }

  lines.push(
    '',
    '3. human step (this tool never runs it)',
    // When a foreign lockfile exists, re-running the import is not a no-op: it rewrites `pnpm-lock.yaml`
    // from the foreign pins, so a version the manifest resolved since the last import is replaced by the
    // one the foreign lockfile records (measured; docs/validation.md, spec: commands.md migrate step 3).
    foreign.length > 0
      ? `   ${IMPORT_STEP}${flag}   # reads ${foreign[0]}, writes pnpm-lock.yaml; a re-run replaces what it recorded`
      : `   pnpm install${flag}   # resolves and downloads; writes pnpm-lock.yaml`,
  );
  // A lockfile that is already there is not evidence the step was performed, and running the import is
  // not evidence either: `pnpm import` (pnpm 12.3.4) recorded 4.18.1 for a manifest ranging `^4.17.21`
  // whose foreign lockfile pinned 4.17.20 — a version lodash never published, synthesised from the range
  // (D3, reproduced twice, offline, byte-identical). So the versions a `pnpm-lock.yaml` records are
  // pnpm's to decide, this plan compares no lockfile versions at all, and the one thing the reader owes
  // the foreign lockfile before step 4 deletes it is that comparison. The line claims no status (S9).
  if (foreign.length > 0 && hasPnpmLock) {
    lines.push(
      `   pnpm-lock.yaml is present; even after the import, the versions it records are pnpm's to decide, so compare them with ${foreign[0]} before step 4 removes it`,
    );
  }
  // A command that carries a flag says why it does, so the reader knows the declaration is a decision
  // the tool leaves to them and not a setting it failed to correct.
  if (foreignPin !== null) {
    lines.push(
      `   package.json declares ${foreignPin}, and the tool never rewrites it, so the pnpm commands carry ${FOREIGN_PIN_FLAG}`,
    );
  }
  lines.push(
    '',
    '4. removal (only after pnpm-lock.yaml exists)',
    `   pnpm-lock.yaml      ${hasPnpmLock ? 'present' : 'absent — finish step 3 first'}`,
    `   would remove        ${foreign.length === 0 ? '(nothing)' : foreign.join(', ')}`,
    '',
    '5. ci follow-up (suggestions only)',
  );

  if (suggestions.length === 0) {
    lines.push('   (no workflow mentions npm or yarn)');
  } else {
    for (const suggestion of suggestions) {
      lines.push(`   ${suggestion.path}:${suggestion.line}  ${suggestion.text}`);
    }
  }

  lines.push('');
  stdout.write(`${lines.join('\n')}\n`);

  if (!apply) return 0;

  return applyRemoval({
    root: ctx.repo.root,
    foreign,
    hasPnpmLock,
    branch: ctx.repo.branch ?? null,
    allowDirty,
    pnpmFlag: flag,
    collector: probes,
    stdout,
  });
}
