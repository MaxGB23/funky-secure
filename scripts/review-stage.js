#!/usr/bin/env node
/**
 * The staged artifact, reviewed as the artifact it is instead of as the release notes describe it.
 *
 * `npm stage download <id>` writes `<name>-<version>-<id>.tgz` into the working directory and ignores a
 * destination argument, so the working directory is the only lever: this runs it from a scratch
 * directory outside the repository, because the tarball is not gitignored and a review that leaves it
 * behind is a file in somebody's next commit.
 *
 * Two comparisons, because they catch different mistakes. The artifact's `sha1` against the `shasum`
 * `npm stage list` reports for that id is the difference between having reviewed a tarball and having
 * reviewed *the* tarball the registry will serve. Its file set against the one `npm pack --dry-run`
 * reports is the difference between the recorded artifact and the tree — and the commit that tree is at
 * is printed, because what makes it the right tree is the release ritual's precondition (a clean tree
 * on `main`, a gate that was green for the commit the tag points at), never this script.
 *
 * The comparison itself is a pure function of one `(sha1, shasum)` pair and two file sets, so a
 * difference is testable without a session, a network or a package. Every mismatch names the side and
 * the entry it found, because "not equal" tells a maintainer nothing about what to reject.
 *
 * Plain Node ESM, zero dependencies. It reaches the network as maintainer tooling, on the same footing
 * as `open-pr.js` and `wait-for-ci.js`, which already run `gh`.
 */
import { execFileSync, execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { packedFiles } from './pack-guard.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * A stage id is a UUID, and npm refuses anything else: the one argument this script passes to a shell.
 * Lowercase, because the listing lookup that finds the id is case-sensitive and the ids this repository
 * has seen are lowercase; the second form carries the `i` flag only to say which of the two refusals
 * applies.
 */
const STAGE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const STAGE_ID_ANY_CASE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `dist.shasum` is a sha1 hex string, so anything else is a listing this script cannot read. */
const SHA1 = /^[0-9a-f]{40}$/;

/** npm colours a listing on a TTY, and the colour is not part of the answer. */
const COLOUR = /\u001b\[[0-9;]*m/g;

/** The tarball's own root, which is a layout fact and not a difference in the file set. */
const TARBALL_ROOT = 'package/';

export const USAGE = 'node scripts/review-stage.js <stage-id>';

/**
 * The stage id, or the refusal naming what was measured: the listing lookup is case-sensitive, so an
 * uppercase id is refused for its case, and anything that is not a UUID for its shape. Pure, because
 * every command this script builds takes this id and the guard has to answer before the first spawn.
 *
 * @param {string} id
 * @returns {string} the id, unchanged
 * @throws {Error} when the id is not a stage id
 */
export function stageId(id) {
  if (STAGE_ID.test(id)) return id;
  if (STAGE_ID_ANY_CASE.test(id)) {
    throw new Error(`"${id}" is not a stage id; npm stage ids are lowercase and the lookup is case-sensitive`);
  }
  throw new Error(`"${id}" is not a stage id; npm stage ids are UUIDs`);
}

/**
 * The verdict on a staged artifact: one `(sha1, shasum)` pair and two file sets, and nothing else.
 * Pure on purpose — the download needs a session and a network, and a comparison that can only run
 * beside them is a comparison no test can reach.
 *
 * @param {{ sha1?: unknown, shasum?: unknown }} hashes the artifact's sha1, and the shasum the registry reports
 * @param {Array<string>} artifact the paths inside the downloaded tarball
 * @param {Array<string>} packed the paths `npm pack --dry-run` reported
 * @returns {{ ok: boolean, problems: Array<string> }}
 */
export function compareStage({ sha1, shasum }, artifact, packed) {
  const problems = [];

  const measured = sha1Of(sha1);
  const reported = sha1Of(shasum);
  if (measured === null) {
    problems.push('the artifact carries no sha1, and an unmeasured hash is not a pass');
  }
  if (reported === null) {
    problems.push('npm stage list reports no shasum, so there is no hash to compare the artifact with');
  }
  if (measured !== null && reported !== null && measured !== reported) {
    problems.push(
      `the artifact's sha1 ${measured} is not the shasum ${reported} npm stage list reports: these are not the bytes the registry will serve`,
    );
  }

  const fromArtifact = setOf(artifact);
  const fromPack = setOf(packed);
  if (fromArtifact.size === 0) problems.push('the artifact lists no files, and an empty file set is not a pass');
  if (fromPack.size === 0) problems.push('npm pack --dry-run reports no files, and an empty file set is not a pass');

  for (const path of [...fromArtifact].sort()) {
    if (!fromPack.has(path)) problems.push(`${path} is in the artifact and not in npm pack --dry-run at this commit`);
  }
  for (const path of [...fromPack].sort()) {
    if (!fromArtifact.has(path)) {
      problems.push(`${path} is in npm pack --dry-run at this commit and not in the artifact`);
    }
  }

  return { ok: problems.length === 0, problems };
}

/**
 * The stage `npm stage list` reported, found by id, out of whichever shape npm answered with. The
 * document is searched rather than indexed: npm 12.2.3 writes the `/-/stage` items themselves under
 * `--json` (`id`, `packageName`, `version`, `status`, `shasum` — `lib/utils/key-values.js` prints
 * exactly those), and without it one block of `key: value` lines per stage, a blank line between them.
 *
 * @param {string} text what `npm stage list` printed
 * @param {string} id the stage id under review
 * @returns {Record<string, unknown> | null}
 */
export function stageItem(text, id) {
  const wanted = String(id ?? '');
  const plain = String(text ?? '').replace(COLOUR, '');

  const parsed = parse(plain);
  if (parsed !== undefined) {
    const matching = objects(parsed).filter((item) => String(item.id ?? item.stageId ?? '') === wanted);
    return matching.find((item) => sha1Of(item.shasum) !== null) ?? matching[0] ?? null;
  }

  for (const block of plain.split(/\r?\n\s*\r?\n/)) {
    const lines = block.split(/\r?\n/).map((line) => line.trim());
    if (!lines.includes(`id: ${wanted}`)) continue;
    const line = lines.find((candidate) => candidate.startsWith('shasum:'));
    return { id: wanted, shasum: line === undefined ? null : line.slice('shasum:'.length).trim() };
  }

  return null;
}

/**
 * The shasum the registry reports for a stage id, which is what the downloaded bytes are compared with.
 * A listing that does not carry the id, or carries no shasum for it, is refused rather than guessed: a
 * review against a hash nobody verified is the defect this script exists to prevent.
 *
 * @param {string} text what `npm stage list` printed
 * @param {string} id
 * @returns {string} the shasum, lowercase
 */
export function stageShasum(text, id) {
  const item = stageItem(text, id);
  if (item === null) throw new Error(`npm stage list reports no stage ${id}`);

  const shasum = sha1Of(item.shasum);
  if (shasum === null) throw new Error(`npm stage list reports no shasum for stage ${id}`);
  return shasum;
}

/**
 * Review one staged artifact from a scratch directory, and say what was measured before saying whether
 * it holds. Output goes through the streams passed in so a caller can read the verdict as text; the
 * return value is the exit code: `0` the artifact is the one the registry lists and packs this tree,
 * `1` a difference.
 *
 * @param {string} id
 * @param {{ root?: string, out?: { write: Function }, err?: { write: Function } }} [options]
 * @returns {number} `0` when the artifact holds, `1` when a difference was found
 * @throws {Error} when the id is not a stage id, or git and npm answer with something this cannot read:
 *   `main` turns a throw into exit `2`
 */
export function review(id, { root = ROOT, out = process.stdout, err = process.stderr } = {}) {
  // First, ahead of the first spawn and the first line printed: a guard anywhere later runs after the
  // network, and an id that never reaches a shell is the whole point of this function.
  const wanted = stageId(id);
  const say = (line) => out.write(`${line}\n`);
  const commit = git(root, ['rev-parse', 'HEAD']).trim();
  say(
    `ℹ the worktree this measures is ${commit}; that it is the tree the tag points at is the ritual's ` +
      'precondition, and this script cannot know it',
  );

  const shasum = stageShasum(npm(root, ['stage', 'list', '--json']), wanted);
  say(`ℹ npm stage list reports shasum ${shasum} for stage ${wanted}`);

  // `npm stage download` writes into the working directory and ignores a destination argument, so a
  // directory this script owns is the only way to keep the tarball out of the repository.
  const scratch = mkdtempSync(join(tmpdir(), 'funky-secure-stage-'));
  try {
    npm(scratch, ['stage', 'download', wanted]);
    const tarball = downloadedTarball(scratch, wanted);
    const sha1 = hashOfFile(tarball);
    const artifactFiles = tarballFiles(tarball);
    const packFiles = packedFiles(root);
    say(
      `ℹ the artifact carries sha1 ${sha1} across ${artifactFiles.length} files, and npm pack --dry-run ` +
        `at ${commit} reports ${packFiles.length}`,
    );

    const verdict = compareStage({ sha1, shasum }, artifactFiles, packFiles);
    for (const problem of verdict.problems) err.write(`✖ ${problem}\n`);
    if (!verdict.ok) return 1;

    say(`✓ the staged artifact is the tarball the registry lists, and its file set is the one npm pack --dry-run reports`);
    return 0;
  } finally {
    // The tarball is inside the scratch directory, so one removal covers both on every exit path.
    rmSync(scratch, { recursive: true, force: true });
  }
}

/**
 * One npm command, as a single shell command line: npm is a `.cmd` shim on Windows, which Node refuses
 * to spawn without a shell, and the only argument that travels is a stage id validated as a UUID.
 * @param {string} cwd
 * @param {string[]} args
 * @returns {string} stdout
 */
function npm(cwd, args) {
  const command = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  return execSync([command, ...args].join(' '), { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/**
 * One git or tar command, spawned directly: both are real executables on every platform this runs on.
 * @param {string} cwd
 * @param {string[]} args
 * @returns {string} stdout
 */
function git(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
}

/** The tarball `npm stage download` wrote, which is the only one in a directory this script made. */
function downloadedTarball(scratch, id) {
  const tarballs = readdirSync(scratch).filter((name) => name.endsWith(`-${id}.tgz`));
  if (tarballs.length !== 1) {
    throw new Error(
      `npm stage download wrote ${tarballs.length} files named <name>-<version>-${id}.tgz into the scratch directory, not one`,
    );
  }
  return join(scratch, tarballs[0]);
}

/** `tar -tzf <tarball>`: the paths inside the artifact, as the archive itself lists them. */
function tarballFiles(tarball) {
  return execFileSync('tar', ['-tzf', tarball], {
    cwd: dirname(tarball),
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
}

/**
 * The sha1 of the downloaded bytes, hashed here rather than with `shasum`: that is a Unix tool, and this
 * script runs on the maintainer's machine, whatever it is.
 * @param {string} file
 * @returns {string}
 */
function hashOfFile(file) {
  return createHash('sha1').update(readFileSync(file)).digest('hex');
}

/**
 * The sha1 a value names, lowercase, or `null`: the artifact's hash and the registry's shasum are the
 * same kind of value, and one that is not 40 hex characters is not a hash at all.
 * @param {unknown} value
 * @returns {string | null}
 */
function sha1Of(value) {
  const text = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return SHA1.test(text) ? text : null;
}

/**
 * A file set, normalized: either side may root a path at `package/` or `./`, write a separator the other
 * way, or list a directory with a trailing slash, and none of those is a difference in the file set.
 * @param {Array<string>} list
 * @returns {Set<string>}
 */
function setOf(list) {
  const found = new Set();
  for (const entry of Array.isArray(list) ? list : []) {
    const path = pathOf(entry);
    if (path !== '') found.add(path);
  }
  return found;
}

/** @param {unknown} entry @returns {string} */
function pathOf(entry) {
  let path = String(entry ?? '')
    .split('\\')
    .join('/');
  if (path.startsWith('./')) path = path.slice(2);
  if (path.startsWith(TARBALL_ROOT)) path = path.slice(TARBALL_ROOT.length);
  return path.replace(/\/+$/, '');
}

/** @param {string} text @returns {unknown} the document, or `undefined` when it is not one */
function parse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

/**
 * Every object in a JSON document, wherever npm nested it: the entries of a listing have sat under an
 * array, under the package name and under a field, and the reader is not the place to decide which.
 * @param {unknown} value
 * @param {Array<Record<string, unknown>>} [found]
 * @returns {Array<Record<string, unknown>>}
 */
function objects(value, found = []) {
  if (value === null || typeof value !== 'object') return found;
  if (Array.isArray(value)) {
    for (const child of value) objects(child, found);
    return found;
  }
  found.push(value);
  for (const child of Object.values(value)) objects(child, found);
  return found;
}

/** The first line something failed with, so a report names a cause instead of only a failure. */
function reason(error) {
  const said = String(error?.stderr ?? '')
    .trim()
    .split('\n')[0]
    .trim();
  return said !== '' ? said : String(error?.message ?? error);
}

export function main(argv) {
  const id = argv[0] ?? null;
  if (id === null || id.startsWith('-')) {
    process.stderr.write(`✖ review-stage: ${USAGE}\n`);
    return 2;
  }
  // A second argument is refused rather than dropped: a review that silently covers the first id while the
  // maintainer asked about another is an exit 0 nobody can audit.
  if (argv.length > 1) {
    process.stderr.write(
      `✖ review-stage: expected one stage id, got ${argv.length}: ${USAGE}\n`,
    );
    return 2;
  }

  // The shape of the id has one owner, `stageId`, and it is `review`'s first statement: a second guard
  // here would let that ordering go unproven while answering for it.
  try {
    return review(id);
  } catch (error) {
    process.stderr.write(`✖ review-stage: ${reason(error)}\n`);
    return 2;
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.exitCode = main(process.argv.slice(2));
}
