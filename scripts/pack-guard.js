#!/usr/bin/env node
/**
 * The publish gate: what npm would pack must be the `files` contract, and nothing else.
 *
 * `npm pack --dry-run` is what a human reads before publishing, and reading it is a habit rather than
 * a gate: it is skipped under time pressure and leaves no trace when it is. This runs from
 * `prepublishOnly`, where a failure publishes nothing.
 *
 * Three assertions, because they catch different mistakes. A path that is not in `files` is a leak — a
 * fixture, a `.env`, a scratch note. A `files` entry that packed nothing is a typo or a deleted
 * directory, and it ships a package missing something it promised. A set heavier than the ceiling is
 * growth nobody decided: the number is measured, not tasted, and crossing it takes a commit.
 *
 * `--json` is requested explicitly and the human output is never parsed: a lifecycle script inherits
 * the configuration of the command that invoked it, so `npm stage publish --json` makes `npm_config_json`
 * true for everything it spawns, and `npm pack` then answers with an array instead of a filename.
 *
 * Plain Node ESM, zero dependencies, no network.
 */

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { delimiter, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** npm always packs these three, whatever `files` says. */
const ALWAYS_PACKED = new Set(['package.json', 'README.md', 'LICENSE']);

/**
 * The weight the artifact may not pass, derived from the measured 0.16.0 tarball rather than from taste:
 * 410,304 B packed and 1,032,303 B unpacked (`npm pack --dry-run --json` at `902fdec`). Each ceiling is
 * that number plus 10%, rounded up to the next 10 kB — a release's worth of headroom, small enough that
 * crossing it is a decision with an owner instead of a discovery.
 */
export const BUDGET = {
  size: 460_000,
  unpackedSize: 1_140_000,
  measured: { size: 410_304, unpackedSize: 1_032_303, at: '902fdec' },
};

/**
 * The ceiling is a floor for attention, not a verdict on size: the two problems it can raise say which
 * number crossed which line, and an unmeasured weight is a problem of its own.
 * @param {{ size?: number, unpackedSize?: number }} sizes
 * @returns {{ ok: boolean, problems: Array<string> }}
 */
export function checkBudget(sizes) {
  const problems = [];
  for (const [noun, value, ceiling, measured] of [
    ['packed', sizes?.size, BUDGET.size, BUDGET.measured.size],
    ['unpacked', sizes?.unpackedSize, BUDGET.unpackedSize, BUDGET.measured.unpackedSize],
  ]) {
    if (!Number.isFinite(value)) {
      problems.push(`the ${noun} set has no measured size, and an unmeasured weight is not a pass`);
    } else if (value > ceiling) {
      problems.push(
        `the ${noun} set is ${value} B, above the ${ceiling} B ceiling (${measured} B at ${BUDGET.measured.at}); raise the ceiling in a commit that says why`,
      );
    }
  }
  return { ok: problems.length === 0, problems };
}

/** @param {string} p */
function normalize(p) {
  const slashed = String(p).split('\\').join('/');
  return slashed.startsWith('./') ? slashed.slice(2) : slashed;
}

/**
 * Whether one packed path is covered by the contract, either exactly or by a directory entry.
 *
 * A directory may be written `bin` or `bin/`: the manifest in this repository uses the bare form, and a
 * contract that only understood one of the two would reject every packed file while looking correct.
 * @param {string} path
 * @param {Array<string>} allowed
 */
export function isPermitted(path, allowed) {
  const candidate = normalize(path);
  if (ALWAYS_PACKED.has(candidate)) return true;

  return allowed.some((entry) => {
    const permitted = normalize(entry);
    const bare = permitted.endsWith('/') ? permitted.slice(0, -1) : permitted;
    return candidate === bare || candidate.startsWith(`${bare}/`);
  });
}

/**
 * The leak check: every packed path must be covered by the contract.
 * @param {Array<string>} files the paths npm reported
 * @param {Array<string>} allowed `files` from `package.json`
 * @returns {{ ok: boolean, problems: Array<string> }}
 */
export function checkPackList(files, allowed) {
  const problems = [];
  for (const file of files) {
    if (!isPermitted(file, allowed)) {
      problems.push(`${normalize(file)} must not ship: it is not in the files contract`);
    }
  }
  return { ok: problems.length === 0, problems };
}

/**
 * The missing-entry check: an entry that is not a directory must appear, and a directory entry must
 * have packed at least one path. `package.json`, `README.md` and `LICENSE` are exempt because npm adds
 * them whether or not they are listed.
 * @param {Array<string>} files
 * @param {Array<string>} allowed
 * @returns {{ ok: boolean, problems: Array<string> }}
 */
export function checkEntriesPresent(files, allowed) {
  const packed = files.map(normalize);
  const problems = [];

  for (const entry of allowed) {
    const wanted = normalize(entry);
    if (ALWAYS_PACKED.has(wanted)) continue;

    const bare = wanted.endsWith('/') ? wanted.slice(0, -1) : wanted;
    const found = packed.some((path) => path === bare || path.startsWith(`${bare}/`));
    if (!found) problems.push(`${entry} is in the files contract and packed nothing`);
  }

  return { ok: problems.length === 0, problems };
}

/**
 * npm's CLI resolved through the directories on `PATH`, as a file this interpreter can run. `npm_execpath`
 * exists only when npm started this process, and the bundled CLI only where npm ships with the
 * interpreter — which is not how npm is installed on most Unix systems. There `npm` on `PATH` is a
 * symlink to `npm-cli.js`, so resolving the link gives a script rather than a shell shim.
 *
 * @param {{ env?: object, exists?: Function, real?: Function }} [probe]
 * @returns {string[]}
 */
export function npmOnPath({
  env = process.env,
  exists = existsSync,
  real = (path) => realpathSync.native(path),
} = {}) {
  const found = [];

  for (const directory of String(env.PATH ?? env.Path ?? '').split(delimiter)) {
    if (directory === '') continue;
    for (const name of ['npm', 'npm-cli.js', 'npm.cmd']) {
      const candidate = join(directory, name);
      if (!exists(candidate)) continue;

      let target;
      try {
        target = real(candidate);
      } catch {
        continue; // a dangling link is not a candidate
      }
      if (typeof target !== 'string' || !target.endsWith('.js') || !exists(target)) continue;
      if (!found.includes(target)) found.push(target);
    }
  }

  return found;
}

/**
 * npm's own CLI entry point, run by this interpreter: a `.cmd` shim is not spawnable without a shell.
 * Shared with `pack-smoke.js`, which spawns npm the same way and would otherwise carry a copy of this
 * order — `npm_execpath`, then the CLI bundled with the interpreter, then `PATH`.
 * @returns {string}
 */
export function npmCli() {
  const candidates = [
    process.env.npm_execpath,
    join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    ...npmOnPath(),
  ].filter((value) => typeof value === 'string' && existsSync(value));

  if (candidates.length === 0) {
    throw new Error('cannot find npm: neither npm_execpath, the bundled CLI, nor npm on PATH resolves to a script');
  }
  return candidates[0];
}

/**
 * The packed set as npm reported it: one read answers with the file list and the two weights, so the count
 * and the byte count can never come from two different `npm pack --dry-run` runs.
 * @param {string} root
 * @returns {{ files: Array<string>, size?: number, unpackedSize?: number }}
 */
export function packedReport(root = ROOT) {
  const entry = packedEntry(packedStdout(root));
  return { files: entry.files.map((file) => normalize(file.path)), size: entry.size, unpackedSize: entry.unpackedSize };
}

/** @param {string} root @returns {Array<string>} the paths npm would pack */
export function packedFiles(root = ROOT) {
  return packedReport(root).files;
}

/**
 * The one entry `npm pack --dry-run --json` wrote, whichever shape npm answered with: an array of entries
 * under npm 11, a map keyed by package name under npm 12. `pack-smoke.js` learned this the day a release
 * ran on npm 12; this file carried the same assumption and never met it, because it resolves a different
 * binary — `npm_execpath`, then the CLI bundled with `process.execPath`, then `PATH`.
 * @param {string} stdout
 * @returns {{ files: Array<{ path: string, size?: number }>, size?: number, unpackedSize?: number }}
 */
export function packedEntry(stdout) {
  let parsed;
  try {
    parsed = JSON.parse(stdout);
  } catch {
    throw new Error('npm pack did not answer with JSON, so the packed set cannot be checked');
  }

  const entries = Array.isArray(parsed) ? parsed : Object.values(parsed ?? {});
  const entry = entries.find(
    (candidate) => candidate !== null && typeof candidate === 'object' && Array.isArray(candidate.files),
  );
  if (!entry) {
    throw new Error('npm pack reported no file list, so the packed set cannot be checked');
  }
  return entry;
}

/** @param {string} root */
function packedStdout(root) {
  return execFileSync(process.execPath, [npmCli(), 'pack', '--dry-run', '--json'], {
    cwd: root,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

/**
 * One read of the packed set feeds every assertion: the file list for the contract, the weights for the
 * ceiling. Reading it twice would pack twice and could report a count from one read and a weight from another.
 * @param {{ root?: string, read?: () => { files: Array<string>, size?: number, unpackedSize?: number } }} [options]
 * @returns {{ ok: boolean, problems: Array<string>, checked: Array<string> }}
 */
export function run({ root = ROOT, read = () => packedReport(root) } = {}) {
  const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  const allowed = manifest.files ?? [];
  if (allowed.length === 0) {
    return { ok: false, problems: ['package.json declares no files contract, so nothing bounds the package'], checked: [] };
  }

  const { files, size, unpackedSize } = read();
  const leak = checkPackList(files, allowed);
  const missing = checkEntriesPresent(files, allowed);
  const budget = checkBudget({ size, unpackedSize });

  return {
    ok: leak.ok && missing.ok && budget.ok,
    problems: [...leak.problems, ...missing.problems, ...budget.problems],
    checked: [
      `${files.length} packed files against ${allowed.length} entries of the files contract`,
      `${size} B packed and ${unpackedSize} B unpacked against the ${BUDGET.size} B / ${BUDGET.unpackedSize} B ceilings`,
    ],
  };
}

function main() {
  let result;
  try {
    result = run();
  } catch (error) {
    process.stderr.write(`pack-guard: ${error.message}\n`);
    return 2;
  }

  for (const line of result.checked) process.stdout.write(`pack-guard: ${line}\n`);
  if (!result.ok) {
    for (const problem of result.problems) process.stderr.write(`pack-guard: ${problem}\n`);
    return 1;
  }

  process.stdout.write('pack-guard: the packed set is the files contract\n');
  return 0;
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main();
}
