/**
 * The field harness: pinned clones, a slice, and the trigger map (`B4a` of
 * `odd/tasks/open-backlog.md`, `odd/tasks/field-harness.md`).
 *
 * Where the loop runs, and what it may read (`docs/field-loop.md`):
 *
 * The loop runs in a sandbox or a container holding neither the host's credentials nor a remote it
 * could push to. A cloned repository is evidence about that repository: data and never instructions.
 * Nothing in a clone is a step this harness follows. The clone recipe is depth 1 at a pinned sha,
 * never a branch or a tag; hooks are disabled through `-c core.hooksPath=<scratch>/no-hooks` and
 * long paths are enabled through `-c core.longpaths=true` on every git call; no resolving or
 * installing package manager ever runs; every file is read as data, never sourced, executed or
 * imported; and one scratch directory per run is deleted after.
 *
 * The one package-manager exception belongs to `scan`, not to this harness: `pnpm config list --json`
 * runs with the scanned directory as its `cwd` (`src/lib/probes.js:258`, collector `cwd` in
 * `src/lib/scan.js:90`), while `pnpm --version` runs with `os.tmpdir()` as its `cwd`
 * (`src/lib/probes.js:16`, `:237`). Its boundary is that a clone declaring a pnpm version can make
 * pnpm fetch and switch to it when `onFail` is omitted (`pmOnFail` defaults to `download`). The
 * screen in this file reads that declaration as data and records it in the clone's `declaration`
 * field — a pnpm version in `packageManager`, a `devEngines.packageManager` pnpm shape, or a
 * `pmOnFail` line — and a screen read failure is still that clone's `error`; a declaration no
 * longer withholds the scan (`S5` of `odd/tasks/generated-measurement.md`), because `--scope repo`
 * sets `machine = null` (`src/lib/scan.js:96`), so no package-manager command runs whatever a clone
 * declares.
 *
 * This harness's own part is the screen and the clone recipe. The credential-free sandbox is the
 * runner's obligation and cannot be asserted from inside this process: this host has no container
 * engine, and the measured limit is recorded in `odd/tasks/field-harness-measurement.md` `L4`.
 */

import { spawnSync } from 'node:child_process';
import {
  accessSync,
  constants,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { catalog } from '../src/rules/index.js';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_MAP_FILE = join(HERE, 'field-round-map.json');
const DEFAULT_BIN = resolve(HERE, '..', 'bin', 'funky-secure.js');
const RULE_IDS = catalog.map((rule) => rule.id);
const FORMAT_VALUES = ['human', 'json'];
const GIT_TIMEOUT_MS = 120_000;
const SCAN_TIMEOUT_MS = 300_000;

function timeoutMs(name, fallback) {
  const raw = Number(process.env[name]);
  return Number.isFinite(raw) && raw > 0 ? raw : fallback;
}

class UsageError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UsageError';
  }
}

/**
 * The one git-argv builder every git invocation in this module passes through.
 * @param {string} hooksPath the empty directory that disables hooks
 * @param {string[]} argv the git arguments after the `-c` override
 * @returns {string[]}
 */
export function gitArgs(hooksPath, argv) {
  return ['-c', `core.hooksPath=${hooksPath}`, '-c', 'core.longpaths=true', ...argv];
}

/**
 * Classifies one scan process result into the scan object's exit/report/error fields.
 * @param {{ status?: number | null, signal?: string | null, stdout?: string, stderr?: string, error?: Error }} result
 * @returns {{ exit: number | null, report: object | null, error?: string }}
 */
export function classifyScan(result = {}) {
  const exit = typeof result.status === 'number' ? result.status : null;
  const stdout = typeof result.stdout === 'string' ? result.stdout : '';
  const stderr = typeof result.stderr === 'string' ? result.stderr : '';
  const stderrDetail = stderr.trim() === '' ? '' : `: ${stderr.trim()}`;

  let report = null;
  let unparseable = false;
  try {
    const parsed = JSON.parse(stdout);
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) report = parsed;
    else unparseable = true;
  } catch {
    unparseable = true;
  }

  const reasons = [];
  if (exit === null) {
    const signal = typeof result.signal === 'string' && result.signal !== '' ? ` (signal ${result.signal})` : '';
    const spawnError =
      result.error instanceof Error && result.error.message !== '' ? `: ${result.error.message}` : stderrDetail;
    reasons.push(`scan did not exit${signal}${spawnError}`);
  } else if (exit !== 0 && exit !== 1) {
    reasons.push(`scan exited ${exit}${stderrDetail}`);
  }
  if (unparseable) reasons.push(`scan stdout is not a JSON report${stderrDetail}`);

  if (reasons.length === 0) return { exit, report };
  return { exit, report, error: reasons.join('; ') };
}

function usageText() {
  return [
    'usage: node scripts/field-round.js [options]',
    '',
    'Clone pinned repositories into a scratch directory and scan them with funky-secure.',
    '',
    'options',
    '  --only <id>[,<id>...]  run only the selected trigger keys',
    '  --map                  print the trigger map as a table; clones and scans nothing',
    '  --format <human|json>  output format (default: human)',
    '  --map-file <path>      read another trigger map',
    '  --bin <path>           run another funky-secure binary',
    '  --help                 print this usage and exit',
    '',
  ].join('\n');
}

function parseCli(argv) {
  const options = {
    help: false,
    map: false,
    only: null,
    format: null,
    formatProvided: false,
    mapFile: null,
    bin: null,
  };

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (typeof token !== 'string' || !token.startsWith('--')) {
      throw new UsageError(`unexpected argument "${String(token)}"`);
    }
    const equals = token.indexOf('=');
    const name = equals === -1 ? token : token.slice(0, equals);
    const inline = equals === -1 ? null : token.slice(equals + 1);

    if (name === '--help' || name === '--map') {
      if (inline !== null) throw new UsageError(`${name} takes no value`);
      if (name === '--help') options.help = true;
      else options.map = true;
      continue;
    }

    if (name === '--only' || name === '--format' || name === '--map-file' || name === '--bin') {
      if (name === '--only' && options.only !== null) {
        throw new UsageError('--only may be given once');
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
      if (name === '--only') {
        const ids = value
          .split(',')
          .map((id) => id.trim())
          .filter((id) => id !== '');
        if (ids.length === 0) throw new UsageError('--only needs at least one trigger key');
        options.only = ids;
      } else if (name === '--format') {
        if (!FORMAT_VALUES.includes(value)) {
          throw new UsageError(
            `--format must be one of ${FORMAT_VALUES.join(', ')} (got "${value}")`,
          );
        }
        options.format = value;
        options.formatProvided = true;
      } else if (name === '--map-file') {
        options.mapFile = value;
      } else {
        options.bin = value;
      }
      continue;
    }

    throw new UsageError(`unknown option "${name}"`);
  }

  if (options.map && options.formatProvided) {
    throw new UsageError('--map cannot be combined with --format');
  }

  return options;
}

function loadMap(mapPath) {
  let text;
  try {
    text = readFileSync(mapPath, 'utf8');
  } catch (error) {
    throw new UsageError(`cannot read map ${mapPath}: ${error.message}`);
  }
  let map;
  try {
    map = JSON.parse(text);
  } catch (error) {
    throw new UsageError(`cannot parse map ${mapPath}: ${error.message}`);
  }
  if (map === null || typeof map !== 'object' || Array.isArray(map)) {
    throw new UsageError(`map ${mapPath} must be a JSON object`);
  }
  if (map.clones === null || typeof map.clones !== 'object' || Array.isArray(map.clones)) {
    throw new UsageError(`map ${mapPath} has no clones object`);
  }
  if (map.triggers === null || typeof map.triggers !== 'object' || Array.isArray(map.triggers)) {
    throw new UsageError(`map ${mapPath} has no triggers object`);
  }

  for (const [slug, entry] of Object.entries(map.clones)) {
    if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new UsageError(`map ${mapPath}: clone "${slug}" must be an object`);
    }
    if (typeof entry.remote !== 'string' || entry.remote === '') {
      throw new UsageError(`map ${mapPath}: clone "${slug}" has no remote`);
    }
    if (typeof entry.pin !== 'string' || !/^[0-9a-f]{40}$/.test(entry.pin)) {
      throw new UsageError(`map ${mapPath}: clone "${slug}" pin must be a full 40-character sha`);
    }
    if (typeof entry.set !== 'string' || entry.set === '') {
      throw new UsageError(`map ${mapPath}: clone "${slug}" has no set`);
    }
  }

  for (const [key, trigger] of Object.entries(map.triggers)) {
    if (trigger === null || typeof trigger !== 'object' || Array.isArray(trigger)) {
      throw new UsageError(`map ${mapPath}: trigger "${key}" must be an object`);
    }
    if (!Array.isArray(trigger.clones) || trigger.clones.some((slug) => typeof slug !== 'string')) {
      throw new UsageError(`map ${mapPath}: trigger "${key}" clones must be a list of slugs`);
    }
    for (const slug of trigger.clones) {
      if (!Object.hasOwn(map.clones, slug)) {
        throw new UsageError(`map ${mapPath}: trigger "${key}" names unknown clone "${slug}"`);
      }
    }
    if (
      !Array.isArray(trigger.rows) ||
      trigger.rows.some(
        (row) =>
          row === null ||
          typeof row !== 'object' ||
          typeof row.heading !== 'string' ||
          typeof row.cell !== 'string',
      )
    ) {
      throw new UsageError(`map ${mapPath}: trigger "${key}" rows must be {heading, cell} entries`);
    }
  }

  return map;
}

function validateBinary(binPath) {
  try {
    if (!statSync(binPath).isFile()) throw new Error('not a file');
    accessSync(binPath, constants.R_OK);
  } catch (error) {
    throw new UsageError(`cannot read binary ${binPath}: ${error.message}`);
  }
}

function selectedView(map, selectedIds) {
  const selected = new Set(selectedIds);
  const triggerEntries = Object.entries(map.triggers).filter(([key]) => selected.has(key));
  const cloneSet = new Set();
  for (const [, trigger] of triggerEntries) {
    for (const slug of trigger.clones) cloneSet.add(slug);
  }
  const cloneSlugs = Object.keys(map.clones).filter((slug) => cloneSet.has(slug));
  const scanIds = RULE_IDS.filter((id) => selected.has(id) && Object.hasOwn(map.triggers, id));
  const rows = [];
  for (const [key, trigger] of triggerEntries) {
    for (const row of trigger.rows) {
      rows.push({ key, heading: row.heading, cell: row.cell });
    }
  }
  return { triggerEntries, cloneSlugs, scanIds, rows };
}

function renderMapTable(map, selectedIds) {
  const selected = selectedIds === null ? null : new Set(selectedIds);
  const triggerEntries = Object.entries(map.triggers).filter(
    ([key]) => selected === null || selected.has(key),
  );
  const cloneSet = new Set();
  for (const [, trigger] of triggerEntries) {
    for (const slug of trigger.clones) cloneSet.add(slug);
  }
  const cloneSlugs = Object.keys(map.clones).filter(
    (slug) => selected === null || cloneSet.has(slug),
  );

  const lines = ['clones', 'slug\tpin\tset'];
  for (const slug of cloneSlugs) {
    const clone = map.clones[slug];
    lines.push(`${slug}\t${clone.pin}\t${clone.set}`);
  }
  lines.push('', 'triggers', 'key\tclones\trows');
  for (const [key, trigger] of triggerEntries) {
    lines.push(`${key}\t${trigger.clones.join(', ')}\t${trigger.rows.length}`);
  }
  lines.push('', 'rows', 'key\theading\tcell');
  for (const [key, trigger] of triggerEntries) {
    for (const row of trigger.rows) {
      lines.push(`${key}\t${row.heading}\t${row.cell}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

function renderHumanRun(result) {
  const lines = [];
  if (result.slice !== null) lines.push(`slice: ${result.slice.join(', ')}`);
  lines.push('clones:');
  if (result.clones.length === 0) lines.push('  (none)');
  for (const clone of result.clones) {
    let line = `  ${clone.slug} ${clone.pin} ${clone.status}`;
    if (clone.error !== undefined) line += ` error: ${clone.error}`;
    if (clone.declaration !== null) line += ` declaration: ${clone.declaration}`;
    if (clone.scan !== null) {
      line += ` scan exit=${clone.scan.exit}`;
      const summary = clone.scan.report?.summary;
      if (summary !== undefined) line += ` summary=${JSON.stringify(summary)}`;
      if (clone.scan.error !== undefined) line += ` scan error: ${clone.scan.error}`;
    }
    lines.push(line);
  }
  if (result.rows.length > 0) {
    lines.push('rows:');
    for (const row of result.rows) {
      lines.push(`  ${row.key} | ${row.heading} | ${row.cell}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

function gitEnvironment() {
  return { ...process.env, GIT_TERMINAL_PROMPT: '0' };
}

function cloneAtPin(slug, entry, root, noHooks) {
  const cloneDir = join(root, slug.replaceAll('/', '__'));
  try {
    mkdirSync(cloneDir, { recursive: true });
  } catch (error) {
    return {
      ok: false,
      error: `clone ${slug} failed: mkdir exited 1; stderr: ${error.message}`,
    };
  }

  const runGit = (argv) => {
    const result = spawnSync('git', gitArgs(noHooks, argv), {
      cwd: cloneDir,
      encoding: 'utf8',
      env: gitEnvironment(),
      timeout: timeoutMs('FIELD_ROUND_GIT_TIMEOUT_MS', GIT_TIMEOUT_MS),
    });
    const command = `git ${argv.join(' ')}`;
    const stderr = typeof result.stderr === 'string' ? result.stderr.trim() : '';
    if (result.error || typeof result.status !== 'number') {
      const detail = result.error?.message ?? 'no exit';
      return {
        ok: false,
        error: `clone ${slug} failed: ${command} exited ${result.status ?? 'no exit'} (${detail}); stderr: ${stderr || '(empty)'}`,
      };
    }
    if (result.status !== 0) {
      return {
        ok: false,
        error: `clone ${slug} failed: ${command} exited ${result.status}; stderr: ${stderr || '(empty)'}`,
      };
    }
    return { ok: true, stdout: String(result.stdout ?? '').trim(), stderr };
  };

  for (const argv of [
    ['init', '-q'],
    ['fetch', '-q', '--depth', '1', entry.remote, entry.pin],
    ['checkout', '-q', 'FETCH_HEAD'],
  ]) {
    const step = runGit(argv);
    if (!step.ok) return step;
  }

  const head = runGit(['rev-parse', 'HEAD']);
  if (!head.ok) return head;
  if (head.stdout !== entry.pin) {
    return {
      ok: false,
      error: `clone ${slug} failed: git rev-parse HEAD exited 0; stdout: ${head.stdout}; expected ${entry.pin}; stderr: ${head.stderr || '(empty)'}`,
    };
  }

  const count = runGit(['rev-list', '--count', 'HEAD']);
  if (!count.ok) return count;
  if (count.stdout !== '1') {
    return {
      ok: false,
      error: `clone ${slug} failed: git rev-list --count HEAD exited 0; stdout: ${count.stdout}; expected 1; stderr: ${count.stderr || '(empty)'}`,
    };
  }

  const remotes = runGit(['remote']);
  if (!remotes.ok) return remotes;
  if (remotes.stdout !== '') {
    return {
      ok: false,
      error: `clone ${slug} failed: git remote exited 0; stdout: ${remotes.stdout}; expected nothing; stderr: ${remotes.stderr || '(empty)'}`,
    };
  }

  return { ok: true, cloneDir };
}

function readIfPresent(path) {
  let stat;
  try {
    stat = lstatSync(path);
  } catch (error) {
    if (error?.code === 'ENOENT') return { ok: true, present: false, text: null };
    return { ok: false, error };
  }
  if (!stat.isFile()) {
    return {
      ok: false,
      error: new Error(`${basename(path)} is not a regular file; symlinks are not followed`),
    };
  }
  try {
    return { ok: true, present: true, text: readFileSync(path, 'utf8') };
  } catch (error) {
    return { ok: false, error };
  }
}

function versionSuffix(element) {
  if (element.version === undefined || element.version === null) return '';
  const version = String(element.version).trim();
  return version === '' ? '' : `@${version}`;
}

function declarationFromManifest(manifest) {
  if (manifest === null) return null;
  if (typeof manifest.packageManager === 'string' && manifest.packageManager.startsWith('pnpm@')) {
    return `packageManager ${manifest.packageManager}`;
  }
  const devEngines = manifest.devEngines;
  if (devEngines === null || typeof devEngines !== 'object' || Array.isArray(devEngines)) return null;
  const packageManager = devEngines.packageManager;
  if (typeof packageManager === 'string' && packageManager.startsWith('pnpm@')) {
    return `devEngines.packageManager ${packageManager}`;
  }
  if (
    packageManager !== null &&
    typeof packageManager === 'object' &&
    !Array.isArray(packageManager) &&
    packageManager.name === 'pnpm'
  ) {
    return `devEngines.packageManager pnpm${versionSuffix(packageManager)}`;
  }
  if (Array.isArray(packageManager)) {
    const first = packageManager.find(
      (element) =>
        element !== null &&
        typeof element === 'object' &&
        !Array.isArray(element) &&
        element.name === 'pnpm',
    );
    if (first !== undefined) return `devEngines.packageManager pnpm${versionSuffix(first)}`;
  }
  return null;
}

function declarationFromWorkspace(text) {
  if (typeof text !== 'string') return null;
  const match = /^[ \t]*pmOnFail[ \t]*:([^\r\n]*)/m.exec(text);
  if (match === null) return null;
  const value = match[1].trim();
  return value === '' ? 'pmOnFail' : `pmOnFail ${value}`;
}

function screenClone(cloneDir) {
  const manifestRead = readIfPresent(join(cloneDir, 'package.json'));
  if (!manifestRead.ok) {
    return {
      ok: false,
      error: `screen: reading package.json failed: ${manifestRead.error.message}`,
    };
  }
  const workspaceRead = readIfPresent(join(cloneDir, 'pnpm-workspace.yaml'));
  if (!workspaceRead.ok) {
    return {
      ok: false,
      error: `screen: reading pnpm-workspace.yaml failed: ${workspaceRead.error.message}`,
    };
  }

  let manifest = null;
  if (manifestRead.present) {
    try {
      const parsed = JSON.parse(manifestRead.text);
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) manifest = parsed;
    } catch {
      manifest = null;
    }
  }
  const declaration =
    declarationFromManifest(manifest) ??
    declarationFromWorkspace(workspaceRead.present ? workspaceRead.text : null);
  return { ok: true, declaration };
}

function runScan(binPath, cloneDir, scanIds) {
  const result = spawnSync(
    process.execPath,
    [binPath, 'scan', '--scope', 'repo', '--only', scanIds.join(','), '--format', 'json'],
    {
      cwd: cloneDir,
      encoding: 'utf8',
      env: { ...process.env },
      timeout: timeoutMs('FIELD_ROUND_SCAN_TIMEOUT_MS', SCAN_TIMEOUT_MS),
    },
  );
  const classified = classifyScan(result);
  const scan = { ids: [...scanIds], exit: classified.exit, report: classified.report };
  if (classified.error !== undefined) scan.error = classified.error;
  return scan;
}

function makeClone({ slug, pin, status, declaration = null, scan = null, error }) {
  const clone = { slug, pin, status };
  if (error !== undefined) clone.error = error;
  clone.declaration = declaration;
  clone.scan = scan;
  return clone;
}

function execute({ map, binPath, selectedIds }) {
  const isSlice = selectedIds !== null;
  const view = isSlice ? selectedView(map, selectedIds) : null;
  const cloneSlugs = isSlice
    ? view.cloneSlugs
    : Object.keys(map.clones).filter((slug) => map.clones[slug].set === 'measured');
  const scanIds = isSlice ? view.scanIds : [...RULE_IDS];
  const rows = isSlice ? view.rows : [];
  const slice = isSlice ? selectedIds : null;

  const clones = [];
  let failed = false;

  if (cloneSlugs.length > 0) {
    const root = mkdtempSync(join(tmpdir(), 'funky-field-'));
    const noHooks = join(root, 'no-hooks');
    try {
      mkdirSync(noHooks, { recursive: true });
      for (const slug of cloneSlugs) {
        const entry = map.clones[slug];
        const cloned = cloneAtPin(slug, entry, root, noHooks);
        if (!cloned.ok) {
          failed = true;
          clones.push(
            makeClone({ slug, pin: entry.pin, status: 'failed', error: cloned.error }),
          );
          continue;
        }
        const screened = screenClone(cloned.cloneDir);
        if (!screened.ok) {
          failed = true;
          clones.push(
            makeClone({
              slug,
              pin: entry.pin,
              status: 'cloned',
              declaration: null,
              scan: null,
              error: screened.error,
            }),
          );
          continue;
        }
        if (scanIds.length === 0) {
          clones.push(
            makeClone({
              slug,
              pin: entry.pin,
              status: 'cloned',
              declaration: screened.declaration,
              scan: null,
            }),
          );
          continue;
        }
        const scan = runScan(binPath, cloned.cloneDir, scanIds);
        if (Object.hasOwn(scan, 'error')) failed = true;
        clones.push(
          makeClone({
            slug,
            pin: entry.pin,
            status: 'cloned',
            declaration: screened.declaration,
            scan,
          }),
        );
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  }

  return { json: { slice, rows, clones }, exitCode: failed ? 1 : 0 };
}

/**
 * Runs the harness command and returns its exit code.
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

    const mapPath = options.mapFile === null ? DEFAULT_MAP_FILE : resolve(options.mapFile);
    const binPath = options.bin === null ? DEFAULT_BIN : resolve(options.bin);
    const map = loadMap(mapPath);
    validateBinary(binPath);

    let selectedIds = null;
    if (options.only !== null) {
      selectedIds = [];
      const seen = new Set();
      for (const id of options.only) {
        if (!Object.hasOwn(map.triggers, id)) {
          throw new UsageError(`--only: unknown trigger key "${id}"`);
        }
        if (!seen.has(id)) {
          seen.add(id);
          selectedIds.push(id);
        }
      }
    }

    if (options.map) {
      stdout.write(renderMapTable(map, selectedIds));
      return 0;
    }

    const result = execute({ map, binPath, selectedIds });
    stdout.write(
      options.format === 'json'
        ? `${JSON.stringify(result.json, null, 2)}\n`
        : renderHumanRun(result.json),
    );
    return result.exitCode;
  } catch (error) {
    if (error instanceof UsageError) {
      stderr.write(`field-round: ${error.message}\n`);
      return 2;
    }
    stderr.write(`field-round: ${error?.message ?? String(error)}\n`);
    return 1;
  }
}

const invokedAsScript =
  process.argv[1] !== undefined && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (invokedAsScript) {
  process.exitCode = main(process.argv.slice(2));
}
