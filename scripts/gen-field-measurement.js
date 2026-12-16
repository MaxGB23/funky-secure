/**
 * Generated field measurement: the two marked blocks of `docs/validation.md`, computed from the
 * field harness's JSON (`B4b` of `odd/tasks/open-backlog.md`, `odd/tasks/generated-measurement.md`
 * S2–S4).
 *
 * A block is a photo of a state, not a promise: the stamp is the repository's own HEAD short sha and
 * committer date, read with git in the root that contains the target document. No wall clock, run
 * timestamp or random value enters the output, and the harness runs from that root twice — once for
 * the default measured run and once for the `workflow-run-artifact` slice — so the same HEAD and the
 * same harness JSON produce byte-identical blocks on any day.
 *
 * The target document is the only tracked path the generator may find modified: it refuses, before
 * measuring, when `git status --porcelain --untracked-files=no` names any other tracked path, and it
 * refuses a target document outside the root, not tracked in it, a symbolic link, or one whose real
 * path (checked with `lstatSync`/`realpathSync.native`) resolves outside the real repository root. It
 * rewrites only the text strictly between the two marker pairs, writes atomically through a temporary
 * file beside the document renamed over it (removing the temporary file on failure), preserving the
 * document's permission bits and refusing a target the current process cannot write, writes nowhere
 * else, never commits and never touches the network itself.
 */

import { spawnSync } from 'node:child_process';
import {
  accessSync,
  closeSync,
  constants,
  fchmodSync,
  lstatSync,
  openSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_DOC = resolve(HERE, '..', 'docs', 'validation.md');
const DEFAULT_HARNESS = resolve(HERE, 'field-round.js');
const GIT_TIMEOUT_MS = 120_000;
const HARNESS_TIMEOUT_MS = 900_000;

export const BLOCK_KINDS = Object.freeze(['totals', 'workflow-run-artifact']);

const MARKERS = Object.freeze({
  totals: {
    start: '<!-- field-measurement:totals:start -->',
    end: '<!-- field-measurement:totals:end -->',
  },
  'workflow-run-artifact': {
    start: '<!-- field-measurement:workflow-run-artifact:start -->',
    end: '<!-- field-measurement:workflow-run-artifact:end -->',
  },
});

class UsageError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UsageError';
  }
}

function usageText() {
  return [
    'usage: node scripts/gen-field-measurement.js [--check] [--doc <path>] [--harness <path>] [--help]',
    '',
    'Regenerate the measured blocks of docs/validation.md from the field harness JSON.',
    '',
    'options',
    '  --check            report drift without writing (exit 0 equal, 1 differs)',
    '  --doc <path>       target document (default: docs/validation.md beside the script)',
    '  --harness <path>   field harness script (default: scripts/field-round.js beside this script)',
    '  --help             print this usage and exit',
    '',
  ].join('\n');
}

function parseCli(argv) {
  const options = { help: false, check: false, doc: null, harness: null };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (typeof token !== 'string' || !token.startsWith('--')) {
      throw new UsageError(`unexpected argument "${String(token)}"`);
    }
    const equals = token.indexOf('=');
    const name = equals === -1 ? token : token.slice(0, equals);
    const inline = equals === -1 ? null : token.slice(equals + 1);

    if (name === '--help' || name === '--check') {
      if (inline !== null) throw new UsageError(`${name} takes no value`);
      if (name === '--help') options.help = true;
      else options.check = true;
      continue;
    }

    if (name === '--doc' || name === '--harness') {
      if (name === '--doc' && options.doc !== null) throw new UsageError('--doc may be given once');
      if (name === '--harness' && options.harness !== null) {
        throw new UsageError('--harness may be given once');
      }
      let value = inline;
      if (value === null) {
        const next = argv[index + 1];
        if (next === undefined || next.startsWith('--')) {
          throw new UsageError(`${name} needs a value`);
        }
        value = next;
        index += 1;
      }
      if (value === '') throw new UsageError(`${name} needs a value`);
      if (name === '--doc') options.doc = value;
      else options.harness = value;
      continue;
    }

    throw new UsageError(`unknown option "${name}"`);
  }

  return options;
}

/**
 * The stamp sentence both blocks carry (`S3`, `S4`).
 * @param {string} shortSha `git rev-parse --short HEAD`
 * @param {string} date `git show -s --format=%cs HEAD`
 * @returns {string}
 */
export function renderStamp(shortSha, date) {
  return `measured at \`${shortSha}\` on ${date}; stale after the first rule change since that commit.`;
}

/**
 * Counts one clone's findings (`S3`): every finding counts toward the total, and the skipped column
 * counts distinct `finding.rule` values among findings whose `status` is `skip`.
 * @param {{ scan: { report: { findings: Array<{ rule?: string, status?: string }> } } }} clone
 * @returns {{ totalFindings: number, distinctSkipped: number }}
 */
export function countClone(clone) {
  const findings = clone.scan.report.findings;
  const skipped = new Set();
  for (const finding of findings) {
    if (finding !== null && typeof finding === 'object' && finding.status === 'skip') {
      skipped.add(finding.rule);
    }
  }
  return { totalFindings: findings.length, distinctSkipped: skipped.size };
}

/**
 * Renders one marked block from accepted harness clones (`S3`). Pure and deterministic.
 * @param {'totals' | 'workflow-run-artifact'} kind
 * @param {string} stamp
 * @param {Array<object>} clones
 * @returns {string} the block, ending with one newline
 */
export function renderBlock(kind, stamp, clones) {
  if (!BLOCK_KINDS.includes(kind)) throw new Error(`unknown block kind "${String(kind)}"`);
  const lines = [
    stamp,
    '',
    '| clone | pin | total findings (rows in `--format json`) | distinct rules that skipped |',
    '|---|---|---|---|',
  ];
  for (const clone of clones) {
    const counts = countClone(clone);
    lines.push(
      `| \`${clone.slug}\` | \`${clone.pin}\` | ${counts.totalFindings} | ${counts.distinctSkipped} |`,
    );
  }
  lines.push('');
  lines.push(
    kind === 'totals'
      ? "The command behind the counted columns is `scan --scope repo --format json` in each clone; the pins are the trigger map's (`scripts/field-round-map.json`)."
      : 'The command behind the counted columns is `scan --scope repo --only workflow-run-artifact --format json` in each clone.',
  );
  return `${lines.join('\n')}\n`;
}

function gitOutput(cwd, args) {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: { ...process.env },
    timeout: GIT_TIMEOUT_MS,
  });
  if (result.error) return { ok: false, error: result.error.message };
  if (typeof result.status !== 'number') return { ok: false, error: 'git did not exit' };
  const stderr = typeof result.stderr === 'string' ? result.stderr.trim() : '';
  if (result.status !== 0) {
    return {
      ok: false,
      error: `git ${args.join(' ')} exited ${result.status}${stderr === '' ? '' : `: ${stderr}`}`,
    };
  }
  return {
    ok: true,
    stdout: typeof result.stdout === 'string' ? result.stdout : '',
    stderr,
  };
}

function requireGit(cwd, args, label) {
  const result = gitOutput(cwd, args);
  if (!result.ok) throw new Error(`${label}: ${result.error}`);
  return result.stdout;
}

function porcelainPath(raw) {
  if (raw.startsWith('"') && raw.endsWith('"')) {
    try {
      return JSON.parse(raw);
    } catch {
      return raw.slice(1, -1);
    }
  }
  return raw;
}

function relativeInside(root, target) {
  const rel = relative(root, target);
  if (
    rel === '' ||
    rel === '..' ||
    rel.startsWith(`..${sep}`) ||
    isAbsolute(rel)
  ) {
    return null;
  }
  return rel;
}

function repoRelativePath(root, realRoot, docPath) {
  const direct = relativeInside(resolve(root), resolve(docPath));
  if (direct !== null) return direct;

  const resolvedDoc = resolve(docPath);
  const ancestors = [];
  let current = dirname(resolvedDoc);
  for (;;) {
    ancestors.push(current);
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  ancestors.reverse();
  for (const ancestor of ancestors) {
    let real;
    try {
      real = realpathSync.native(ancestor);
    } catch {
      continue;
    }
    if (real === realRoot) return relative(ancestor, resolvedDoc);
  }
  return null;
}

function assertContained(root, docPath) {
  const realRoot = realpathSync.native(root);
  let stat;
  try {
    stat = lstatSync(docPath);
  } catch (error) {
    throw new Error(`cannot inspect target document ${docPath}: ${error.message}`);
  }
  if (stat.isSymbolicLink()) {
    throw new Error(`target document ${docPath} is a symbolic link; refusing to follow it`);
  }
  let realDoc;
  try {
    realDoc = realpathSync.native(docPath);
  } catch (error) {
    throw new Error(`cannot inspect target document ${docPath}: ${error.message}`);
  }
  const realRel = relativeInside(realRoot, realDoc);
  if (realRel === null) {
    throw new Error(`target document ${docPath} resolves outside the git repository root ${realRoot}`);
  }
  const relFromRoot = repoRelativePath(root, realRoot, docPath);
  if (relFromRoot === null) {
    throw new Error(`target document ${docPath} resolves outside the git repository root ${realRoot}`);
  }
  let current = realRoot;
  for (const part of relFromRoot.split(/[\\/]/)) {
    if (part === '' || part === '.') continue;
    current = join(current, part);
    let component;
    try {
      component = lstatSync(current);
    } catch (error) {
      throw new Error(`cannot inspect target document ${docPath}: ${error.message}`);
    }
    if (component.isSymbolicLink()) {
      throw new Error(
        `target document ${docPath} has a symbolic link component ${part}; refusing to follow it`,
      );
    }
  }
  return { realRoot, realDoc, realRel };
}

function guardTree(root, docRelPosix) {
  const tracked = gitOutput(root, ['ls-files', '--error-unmatch', '--', docRelPosix]);
  if (!tracked.ok) {
    throw new Error(`target document ${docRelPosix} is not tracked in the git repository at ${root}`);
  }

  const status = requireGit(
    root,
    ['status', '--porcelain', '--untracked-files=no'],
    'git status --porcelain --untracked-files=no failed',
  );
  const offenders = [];
  for (const line of status.split(/\r?\n/)) {
    if (line === '') continue;
    const entry = line.slice(3);
    const names = entry.includes(' -> ') ? entry.split(' -> ') : [entry];
    for (const raw of names) {
      const path = porcelainPath(raw);
      if (path !== docRelPosix) offenders.push(path);
    }
  }
  if (offenders.length > 0) {
    const unique = [...new Set(offenders)];
    throw new Error(
      `working tree has tracked changes outside the target document ${docRelPosix}: ${unique.join(', ')}`,
    );
  }
}

function runHarness(harnessPath, root, name) {
  const args =
    name === 'default'
      ? ['--format', 'json']
      : ['--only', 'workflow-run-artifact', '--format', 'json'];
  const invocation = `${name} harness run (${args.join(' ')})`;
  const result = spawnSync(process.execPath, [harnessPath, ...args], {
    cwd: root,
    encoding: 'utf8',
    env: { ...process.env },
    timeout: HARNESS_TIMEOUT_MS,
  });
  if (result.error) {
    const detail =
      result.error.code === 'ETIMEDOUT'
        ? `timed out after ${HARNESS_TIMEOUT_MS}ms`
        : result.error.message;
    throw new Error(`${invocation} failed: ${detail}`);
  }
  if (typeof result.status !== 'number') {
    const signal = typeof result.signal === 'string' && result.signal !== '' ? ` (signal ${result.signal})` : '';
    throw new Error(`${invocation} failed: harness did not exit${signal}`);
  }
  const stderr = typeof result.stderr === 'string' ? result.stderr.trim() : '';
  const stderrDetail = stderr === '' ? '' : `: ${stderr}`;
  if (result.status !== 0) {
    throw new Error(`${invocation} failed: harness exited ${result.status}${stderrDetail}`);
  }
  try {
    return JSON.parse(typeof result.stdout === 'string' ? result.stdout : '');
  } catch (error) {
    throw new Error(`${invocation} failed: harness stdout is not JSON (${error.message})${stderrDetail}`);
  }
}

function validateRun(run, { name, expectedSlice }) {
  const label = `${name} run`;
  if (run === null || typeof run !== 'object' || Array.isArray(run)) {
    throw new Error(`${label} is not a JSON object`);
  }
  const sliceMatches =
    expectedSlice === null
      ? run.slice === null
      : Array.isArray(run.slice) &&
        run.slice.length === expectedSlice.length &&
        run.slice.every((value, index) => value === expectedSlice[index]);
  if (!sliceMatches) {
    throw new Error(
      `${label} has slice ${JSON.stringify(run.slice)}, expected ${JSON.stringify(expectedSlice)}`,
    );
  }
  if (!Array.isArray(run.clones)) throw new Error(`${label} has no clones array`);
  for (let index = 0; index < run.clones.length; index += 1) {
    const clone = run.clones[index];
    if (clone === null || typeof clone !== 'object' || Array.isArray(clone)) {
      throw new Error(`${label} clone ${index} is not an object`);
    }
    const slug = typeof clone.slug === 'string' && clone.slug !== '' ? clone.slug : `#${index}`;
    if (clone.status !== 'cloned') {
      const errorDetail = Object.hasOwn(clone, 'error') ? `: ${String(clone.error)}` : '';
      throw new Error(
        `${label} clone ${slug} is not cloned (status ${JSON.stringify(clone.status)})${errorDetail}`,
      );
    }
    if (Object.hasOwn(clone, 'error')) {
      throw new Error(`${label} clone ${slug} carries error: ${String(clone.error)}`);
    }
    if (clone.scan === null || typeof clone.scan !== 'object' || Array.isArray(clone.scan)) {
      throw new Error(`${label} clone ${slug} has no scan`);
    }
    if (Object.hasOwn(clone.scan, 'error')) {
      throw new Error(`${label} clone ${slug} scan carries error: ${String(clone.scan.error)}`);
    }
    if (
      clone.scan.report === null ||
      typeof clone.scan.report !== 'object' ||
      Array.isArray(clone.scan.report) ||
      !Array.isArray(clone.scan.report.findings)
    ) {
      throw new Error(`${label} clone ${slug} has no scan.report.findings array`);
    }
  }
  return run;
}

function splitDocumentLines(text) {
  const lines = [];
  let position = 0;
  while (position < text.length) {
    const newline = text.indexOf('\n', position);
    if (newline === -1) {
      const content = text.slice(position).replace(/\r$/, '');
      lines.push({
        start: position,
        content,
        newlineEnd: text.length,
        hasNewline: false,
      });
      break;
    }
    const contentEnd = newline > position && text[newline - 1] === '\r' ? newline - 1 : newline;
    lines.push({
      start: position,
      content: text.slice(position, contentEnd),
      newlineEnd: newline + 1,
      hasNewline: true,
    });
    position = newline + 1;
  }
  return lines;
}

function locateMarkers(text) {
  const lines = splitDocumentLines(text);
  const indices = {};
  for (const kind of BLOCK_KINDS) {
    for (const part of ['start', 'end']) {
      const marker = MARKERS[kind][part];
      const found = [];
      for (let index = 0; index < lines.length; index += 1) {
        if (lines[index].content === marker) found.push(index);
      }
      if (found.length === 0) throw new Error(`missing marker ${marker}`);
      if (found.length > 1) throw new Error(`duplicated marker ${marker}`);
      indices[`${kind}:${part}`] = found[0];
    }
  }
  for (const kind of BLOCK_KINDS) {
    const startIndex = indices[`${kind}:start`];
    const endIndex = indices[`${kind}:end`];
    if (startIndex > endIndex) {
      throw new Error(
        `reversed marker pair for ${kind}: ${MARKERS[kind].end} precedes ${MARKERS[kind].start}`,
      );
    }
    if (!lines[startIndex].hasNewline) {
      throw new Error(`marker ${MARKERS[kind].start} is not followed by a newline`);
    }
  }
  return { lines, indices };
}

function regionsOf(text, located) {
  const regions = {};
  for (const kind of BLOCK_KINDS) {
    const startLine = located.lines[located.indices[`${kind}:start`]];
    const endLine = located.lines[located.indices[`${kind}:end`]];
    regions[kind] = text.slice(startLine.newlineEnd, endLine.start);
  }
  return regions;
}

/**
 * Replaces only the text strictly between each marker pair (`S3`).
 * @param {string} text the whole document
 * @param {{ totals: string, 'workflow-run-artifact': string }} blocks
 * @returns {string}
 */
export function applyBlocks(text, blocks) {
  const located = locateMarkers(text);
  const spans = BLOCK_KINDS.map((kind) => ({
    kind,
    startLine: located.lines[located.indices[`${kind}:start`]],
    endLine: located.lines[located.indices[`${kind}:end`]],
    block: blocks[kind],
  }));
  spans.sort((left, right) => left.startLine.start - right.startLine.start);
  let output = '';
  let cursor = 0;
  for (const span of spans) {
    if (span.startLine.start < cursor) {
      throw new Error(`overlapping marked regions at ${span.kind}`);
    }
    output += text.slice(cursor, span.startLine.newlineEnd) + span.block;
    cursor = span.endLine.start;
  }
  output += text.slice(cursor);
  return output;
}

/**
 * Runs the generator command and returns its exit code.
 * @param {string[]} argv
 * @param {{ stdout?: { write: (text: string) => unknown }, stderr?: { write: (text: string) => unknown } }} [io]
 * @returns {number}
 */
export function main(argv, io = {}) {
  const stdout = io.stdout ?? process.stdout;
  const stderr = io.stderr ?? process.stderr;
  try {
    const options = parseCli(argv);
    if (options.help) {
      stdout.write(usageText());
      return 0;
    }

    const docPath = options.doc === null ? DEFAULT_DOC : resolve(options.doc);
    const harnessPath = options.harness === null ? DEFAULT_HARNESS : resolve(options.harness);
    const docDir = dirname(docPath);

    const rootResult = gitOutput(docDir, ['rev-parse', '--show-toplevel']);
    if (!rootResult.ok || rootResult.stdout.trim() === '') {
      const detail = rootResult.ok ? 'git rev-parse --show-toplevel answered nothing' : rootResult.error;
      throw new Error(`target document ${docPath} is not inside a git repository: ${detail}`);
    }
    const root = resolve(rootResult.stdout.trim());
    const { realRoot, realDoc, realRel } = assertContained(root, docPath);
    const docRelPosix = realRel.split(/[\\/]/).join('/');

    guardTree(realRoot, docRelPosix);

    const shortSha = requireGit(realRoot, ['rev-parse', '--short', 'HEAD'], 'git rev-parse --short HEAD failed').trim();
    const date = requireGit(realRoot, ['show', '-s', '--format=%cs', 'HEAD'], 'git show -s --format=%cs HEAD failed').trim();
    if (shortSha === '' || date === '') throw new Error('git returned an empty commit stamp');

    let document;
    try {
      document = readFileSync(realDoc, 'utf8');
    } catch (error) {
      throw new Error(`cannot read target document ${docPath}: ${error.message}`);
    }
    locateMarkers(document);

    const totalsRun = validateRun(runHarness(harnessPath, realRoot, 'default'), {
      name: 'default',
      expectedSlice: null,
    });
    const sliceRun = validateRun(runHarness(harnessPath, realRoot, 'workflow-run-artifact'), {
      name: 'workflow-run-artifact',
      expectedSlice: ['workflow-run-artifact'],
    });

    const stamp = renderStamp(shortSha, date);
    const blocks = {
      totals: renderBlock('totals', stamp, totalsRun.clones),
      'workflow-run-artifact': renderBlock('workflow-run-artifact', stamp, sliceRun.clones),
    };

    let freshDocument;
    try {
      freshDocument = readFileSync(realDoc, 'utf8');
    } catch (error) {
      throw new Error(`cannot read target document ${docPath}: ${error.message}`);
    }
    const freshLocated = locateMarkers(freshDocument);

    if (options.check) {
      const regions = regionsOf(freshDocument, freshLocated);
      const differing = BLOCK_KINDS.filter((kind) => regions[kind] !== blocks[kind]);
      for (const kind of differing) {
        stderr.write(`gen-field-measurement: ${kind} block differs\n`);
      }
      return differing.length === 0 ? 0 : 1;
    }

    const updated = applyBlocks(freshDocument, blocks);
    const tempPath = `${realDoc}.tmp-${process.pid}`;
    let tempFd = null;
    let tempOwned = false;
    try {
      accessSync(realDoc, constants.W_OK);
      const mode = statSync(realDoc).mode & 0o7777;
      tempFd = openSync(tempPath, 'wx');
      tempOwned = true;
      if (process.platform !== 'win32') fchmodSync(tempFd, mode);
      writeFileSync(tempFd, updated);
      closeSync(tempFd);
      tempFd = null;
      renameSync(tempPath, realDoc);
    } catch (error) {
      if (tempFd !== null) {
        try {
          closeSync(tempFd);
        } catch {
          // ignore a close failure while cleaning up the temporary file
        }
      }
      if (tempOwned) {
        try {
          unlinkSync(tempPath);
        } catch {
          // ignore a removal failure; the original document is untouched
        }
      }
      throw new Error(`cannot write target document ${docPath}: ${error.message}`);
    }
    return 0;
  } catch (error) {
    if (error instanceof UsageError) {
      stderr.write(`gen-field-measurement: ${error.message}\n`);
      return 2;
    }
    stderr.write(`gen-field-measurement: ${error?.message ?? String(error)}\n`);
    return 1;
  }
}

function isDirectExecution() {
  if (process.argv[1] === undefined) return false;
  try {
    const entry = realpathSync.native(resolve(process.argv[1]));
    const self = realpathSync.native(fileURLToPath(import.meta.url));
    return pathToFileURL(entry).href === pathToFileURL(self).href;
  } catch {
    return false;
  }
}

if (isDirectExecution()) {
  process.exitCode = main(process.argv.slice(2));
}
