import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { catalog } from '../src/rules/index.js';

const ROOT = join(import.meta.dirname, '..');
const MAP_PATH = join(ROOT, 'scripts', 'field-round-map.json');
const SCRIPT_PATH = join(ROOT, 'scripts', 'field-round.js');

const RULE_IDS = catalog.map((rule) => rule.id);
const COMMAND_NAMES = ['explain', 'init', 'migrate', 'pin', 'scan', 'skill', 'start'];

const CLONE_TABLE = [
  {
    slug: 'yarnpkg/berry',
    set: 'measured',
    labels: ['yarnpkg/berry', 'yarnpkg-berry', 'berry'],
  },
  {
    slug: 't3-oss/create-t3-app',
    set: 'measured',
    labels: ['t3-oss/create-t3-app', 't3-create-t3-app', 't3'],
  },
  {
    slug: 'vercel/nextjs-subscription-payments',
    set: 'measured',
    labels: ['vercel/nextjs-subscription-payments', 'vercel-subscriptions', 'vercel/…'],
  },
  {
    slug: 'primefaces/primevue',
    set: 'measured',
    labels: ['primefaces/primevue', 'catalogs-primefaces-primevue', 'primevue'],
  },
  {
    slug: 'shadcn-ui/ui',
    set: 'measured',
    labels: ['shadcn-ui/ui', 'shadcn-ui-ui'],
  },
  {
    slug: 'ts-safeql/safeql',
    set: 'measured',
    labels: ['ts-safeql/safeql'],
  },
  {
    slug: 'cloud-bulldozer/benchmark-operator',
    set: 'measured',
    labels: ['cloud-bulldozer/benchmark-operator'],
  },
  { slug: 'pnpm/pnpm', set: 'workflow-run-artifact', labels: ['pnpm/pnpm'] },
  { slug: 'nodejs/node', set: 'workflow-run-artifact', labels: ['nodejs/node'] },
  { slug: 'vercel/next.js', set: 'workflow-run-artifact', labels: ['vercel/next.js'] },
  { slug: 'vitejs/vite', set: 'workflow-run-artifact', labels: ['vitejs/vite'] },
];

/** The first cell of a table line: split on `|` outside backticked spans. */
function cellsOf(line) {
  const cells = [];
  let current = '';
  let inTicks = false;
  for (const char of line) {
    if (char === '`') {
      inTicks = !inTicks;
      current += char;
      continue;
    }
    if (char === '|' && !inTicks) {
      cells.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  cells.push(current);
  const trimmed = line.trim();
  if (trimmed.startsWith('|') && cells.length > 0 && cells[0].trim() === '') cells.shift();
  if (trimmed.endsWith('|') && cells.length > 0 && cells[cells.length - 1].trim() === '') cells.pop();
  return cells.map((cell) => cell.trim());
}

function isSeparator(line) {
  const cells = cellsOf(line);
  return cells.length > 0 && cells.every((cell) => /^:?-+:?$/.test(cell));
}

function parseValidation(text) {
  const lines = text.split(/\r?\n/);
  const tables = [];
  let inFence = false;
  let heading = '';
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (line.startsWith('```')) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (/^#{1,6} /.test(line)) {
      heading = line;
      continue;
    }
    if (!line.includes('|') || index + 1 >= lines.length || !isSeparator(lines[index + 1])) continue;
    const rows = [{ heading, line, cell: cellsOf(line)[0] }];
    let cursor = index + 2;
    while (cursor < lines.length) {
      const next = lines[cursor];
      if (next.trim() === '' || /^#{1,6} /.test(next) || next.startsWith('```')) break;
      if (next.includes('|')) rows.push({ heading, line: next, cell: cellsOf(next)[0] });
      cursor += 1;
    }
    tables.push({ heading, rows });
    index = cursor - 1;
  }
  return tables;
}

function stripOneBacktickPair(cell) {
  if (cell.startsWith('`') && cell.endsWith('`') && cell.length >= 2) return cell.slice(1, -1);
  return cell;
}

function ruleNamesRow(row, id) {
  return row.line.includes(id);
}

function commandNamesRow(row, command) {
  for (const match of row.line.matchAll(/`([^`]*)`/g)) {
    const first = match[1].trim().split(/\s+/)[0];
    if (first === command) return true;
  }
  return false;
}

function dedupeRows(rows) {
  const seen = new Set();
  const result = [];
  for (const row of rows) {
    const key = `${row.heading}\u0000${row.cell}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ heading: row.heading, cell: row.cell });
  }
  return result;
}

function deriveTriggerMap() {
  const tables = parseValidation(readFileSync(join(ROOT, 'docs', 'validation.md'), 'utf8'));
  const allRows = tables.flatMap((table) => table.rows);
  const rulesTable = tables.find((table) => table.heading === '## The rules, exercised against real code');
  assert.ok(rulesTable, 'docs/validation.md carries the rule table');
  const totalsTable = tables.find((table) => table.heading === '## Totals, and the mistake this page made once');
  assert.ok(totalsTable, 'docs/validation.md carries the totals table');

  const totalsRowFor = (slug) =>
    totalsTable.rows.find((row) => stripOneBacktickPair(row.cell) === slug) ?? null;

  const rowsFor = (key, namingRows, clones) => {
    const rows = [...namingRows];
    for (const slug of clones) {
      const row = totalsRowFor(slug);
      if (row) rows.push(row);
    }
    return dedupeRows(rows);
  };

  const slugsForText = (text) =>
    CLONE_TABLE.filter((entry) => entry.labels.some((label) => text.includes(label))).map(
      (entry) => entry.slug,
    );

  const triggers = {};
  for (const id of RULE_IDS) {
    const namingRows = allRows.filter((row) => ruleNamesRow(row, id));
    let clones;
    if (id === 'workflow-run-artifact') {
      clones = CLONE_TABLE.filter((entry) => entry.set === 'workflow-run-artifact').map(
        (entry) => entry.slug,
      );
    } else {
      const ruleRow = rulesTable.rows.find((row) => stripOneBacktickPair(row.cell) === id);
      assert.ok(ruleRow, `docs/validation.md has a rule row for ${id}`);
      clones = slugsForText(ruleRow.line);
    }
    triggers[id] = { clones, rows: rowsFor(id, namingRows, clones) };
  }

  for (const command of COMMAND_NAMES) {
    const namingRows = allRows.filter((row) => commandNamesRow(row, command));
    let clones = [];
    for (;;) {
      const rawText = [...namingRows, ...clones.map((slug) => totalsRowFor(slug)).filter(Boolean)]
        .map((row) => row.line)
        .join('\n');
      const next = slugsForText(rawText);
      if (JSON.stringify(next) === JSON.stringify(clones)) break;
      clones = next;
    }
    triggers[command] = { clones, rows: rowsFor(command, namingRows, clones) };
  }

  return { tables, triggers };
}

test('the trigger map matches the S7 derivation from docs/validation.md', () => {
  const map = JSON.parse(readFileSync(MAP_PATH, 'utf8'));
  const { tables, triggers } = deriveTriggerMap();

  assert.deepEqual(
    Object.keys(map.clones),
    CLONE_TABLE.map((entry) => entry.slug),
    'the clone table names the eleven repositories in the S7 order',
  );
  for (const entry of CLONE_TABLE) {
    const clone = map.clones[entry.slug];
    assert.equal(clone.remote, `https://github.com/${entry.slug}.git`);
    assert.equal(clone.set, entry.set);
    assert.match(clone.pin, /^[0-9a-f]{40}$/, `${entry.slug} is pinned to a full sha`);
  }

  const expectedKeys = [...RULE_IDS, ...COMMAND_NAMES].sort();
  assert.deepEqual(Object.keys(map.triggers).sort(), expectedKeys);
  assert.deepEqual(map.triggers, triggers);

  const knownRows = new Set(
    tables.flatMap((table) => table.rows.map((row) => `${row.heading}\u0000${row.cell}`)),
  );
  for (const [key, trigger] of Object.entries(map.triggers)) {
    for (const clone of trigger.clones) {
      assert.ok(
        Object.hasOwn(map.clones, clone),
        `${key} lists ${clone}, which is in the map's clone table`,
      );
    }
    for (const row of trigger.rows) {
      assert.ok(
        knownRows.has(`${row.heading}\u0000${row.cell}`),
        `${key} row ${JSON.stringify(row)} resolves in docs/validation.md`,
      );
    }
  }
});

function scratch(t, prefix = 'funky-field-test-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function fixtureEnv(base) {
  const config = join(base, 'empty-git.config');
  writeFileSync(config, '');
  return {
    ...process.env,
    GIT_CONFIG_GLOBAL: config,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '0',
  };
}

function runGit(cwd, args, env) {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env: env ?? process.env,
    timeout: 60000,
  });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${result.stderr || result.error || 'no stderr'}`);
  }
  return result;
}

function writeFiles(base, files) {
  for (const [relative, content] of Object.entries(files)) {
    const full = join(base, relative);
    if (content !== null && typeof content === 'object' && content.directory !== undefined) {
      mkdirSync(full, { recursive: true });
      for (const [name, text] of Object.entries(content.directory)) {
        const child = join(full, name);
        mkdirSync(dirname(child), { recursive: true });
        writeFileSync(child, text);
      }
    } else if (content !== null && typeof content === 'object' && content.symlink !== undefined) {
      mkdirSync(dirname(full), { recursive: true });
      symlinkSync(content.symlink, full);
    } else {
      mkdirSync(dirname(full), { recursive: true });
      writeFileSync(full, content);
    }
  }
}

function createBareRepo(t, { files, symlink = {}, commits = 2 } = {}) {
  const base = scratch(t, 'funky-field-repo-');
  const env = fixtureEnv(base);
  const work = join(base, 'work');
  mkdirSync(work, { recursive: true });
  runGit(work, ['init', '-q', '-b', 'main'], env);
  writeFiles(work, files ?? { 'package.json': JSON.stringify({ name: 'fixture' }) });
  for (const [relative, target] of Object.entries(symlink)) {
    const full = join(work, relative);
    mkdirSync(dirname(full), { recursive: true });
    symlinkSync(target, full);
  }
  const identity = [
    '-c',
    'user.name=fixture',
    '-c',
    'user.email=fixture@example.invalid',
    '-c',
    'commit.gpgsign=false',
  ];
  runGit(work, ['add', '-A'], env);
  runGit(work, [...identity, 'commit', '-qm', 'base'], env);
  for (let index = 1; index < commits; index += 1) {
    writeFileSync(join(work, `commit-${index}.txt`), `${index}\n`);
    runGit(work, ['add', '-A'], env);
    runGit(work, [...identity, 'commit', '-qm', `commit ${index}`], env);
  }
  const pin = runGit(work, ['rev-parse', 'HEAD'], env).stdout.trim();
  const bare = join(base, 'bare.git');
  runGit(base, ['clone', '-q', '--bare', work, bare], env);
  runGit(bare, ['config', 'uploadpack.allowAnySHA1InWant', 'true'], env);
  runGit(bare, ['config', 'uploadpack.allowReachableSHA1InWant', 'true'], env);
  return { pin, remote: pathToFileURL(bare).href, bare, work, base };
}

const STUB_SOURCE = `import { spawnSync } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';

if (process.env.FIELD_STUB_MARKER) writeFileSync(process.env.FIELD_STUB_MARKER, 'ran\\n');
const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: process.cwd(), encoding: 'utf8' });
const count = spawnSync('git', ['rev-list', '--count', 'HEAD'], { cwd: process.cwd(), encoding: 'utf8' });
const remotes = spawnSync('git', ['remote'], { cwd: process.cwd(), encoding: 'utf8' });
const record = {
  argv: process.argv.slice(2),
  bin: process.argv[1],
  cwd: process.cwd(),
  head: head.status === 0 ? head.stdout.trim() : null,
  count: count.status === 0 ? count.stdout.trim() : null,
  remotes: remotes.status === 0 ? remotes.stdout.trim() : null,
};
if (process.env.FIELD_STUB_LOG) {
  appendFileSync(process.env.FIELD_STUB_LOG, JSON.stringify(record) + '\\n');
}
if (Object.hasOwn(process.env, 'FIELD_STUB_STDOUT')) process.stdout.write(process.env.FIELD_STUB_STDOUT);
else process.stdout.write(JSON.stringify({ summary: { verdict: 'pass' }, fixture: true }));
if (process.env.FIELD_STUB_STDERR) process.stderr.write(process.env.FIELD_STUB_STDERR);
process.exit(Number(process.env.FIELD_STUB_EXIT ?? 0));
`;

function writeStub(t, dir) {
  const stub = join(dir, 'stub-bin.mjs');
  writeFileSync(stub, STUB_SOURCE);
  return stub;
}

function writeMap(dir, name, map) {
  const path = join(dir, name);
  writeFileSync(path, `${JSON.stringify(map, null, 2)}\n`);
  return path;
}

function readLog(path) {
  if (!existsSync(path)) return [];
  return readFileSync(path, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line));
}

function runField(args, { cwd = ROOT, env = {} } = {}) {
  const baseEnv = { ...process.env };
  for (const key of Object.keys(baseEnv)) {
    if (key.startsWith('FIELD_STUB_')) delete baseEnv[key];
  }
  return spawnSync(process.execPath, [SCRIPT_PATH, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...baseEnv, ...env },
    timeout: 120000,
  });
}

function oneCloneMap(remote, pin, slug = 'fixture/repo', set = 'measured') {
  return {
    clones: { [slug]: { remote, pin, set } },
    triggers: {
      'foreign-lockfile': { clones: [slug], rows: [] },
    },
  };
}

test('the pnpm-declaration screen names each shape and screens before any scan', async (t) => {
  const rootDir = scratch(t);
  const stub = writeStub(t, rootDir);
  const cases = [
    {
      name: 'packageManager pnpm@',
      files: { 'package.json': JSON.stringify({ name: 'fixture', packageManager: 'pnpm@10.1.0' }) },
      declaration: 'packageManager pnpm@10.1.0',
      scanned: false,
    },
    {
      name: 'devEngines.packageManager string',
      files: {
        'package.json': JSON.stringify({
          name: 'fixture',
          devEngines: { packageManager: 'pnpm@10.2.0' },
        }),
      },
      declaration: 'devEngines.packageManager pnpm@10.2.0',
      scanned: false,
    },
    {
      name: 'devEngines.packageManager object without version',
      files: {
        'package.json': JSON.stringify({
          name: 'fixture',
          devEngines: { packageManager: { name: 'pnpm' } },
        }),
      },
      declaration: 'devEngines.packageManager pnpm',
      scanned: false,
    },
    {
      name: 'devEngines.packageManager object with version',
      files: {
        'package.json': JSON.stringify({
          name: 'fixture',
          devEngines: { packageManager: { name: 'pnpm', version: '10.3.0' } },
        }),
      },
      declaration: 'devEngines.packageManager pnpm@10.3.0',
      scanned: false,
    },
    {
      name: 'devEngines.packageManager array',
      files: {
        'package.json': JSON.stringify({
          name: 'fixture',
          devEngines: {
            packageManager: [{ name: 'yarn' }, { name: 'pnpm', version: '10.4.0' }],
          },
        }),
      },
      declaration: 'devEngines.packageManager pnpm@10.4.0',
      scanned: false,
    },
    {
      name: 'pmOnFail value',
      files: {
        'package.json': JSON.stringify({ name: 'fixture' }),
        'pnpm-workspace.yaml': 'packages:\n  - a\npmOnFail: download\n',
      },
      declaration: 'pmOnFail download',
      scanned: false,
    },
    {
      name: 'pmOnFail empty value',
      files: {
        'package.json': JSON.stringify({ name: 'fixture' }),
        'pnpm-workspace.yaml': 'pmOnFail:\n',
      },
      declaration: 'pmOnFail',
      scanned: false,
    },
    {
      name: 'packageManager yarn is not a pnpm declaration',
      files: { 'package.json': JSON.stringify({ name: 'fixture', packageManager: 'yarn@4.0.0' }) },
      declaration: null,
      scanned: true,
    },
    {
      name: 'manifest with no declaration',
      files: { 'package.json': JSON.stringify({ name: 'fixture' }) },
      declaration: null,
      scanned: true,
    },
    {
      name: 'missing package.json',
      files: { 'README.md': 'fixture\n' },
      declaration: null,
      scanned: true,
    },
    {
      name: 'missing pnpm-workspace.yaml',
      files: { 'package.json': JSON.stringify({ name: 'fixture', workspaces: ['a'] }) },
      declaration: null,
      scanned: true,
    },
    {
      name: 'malformed package.json',
      files: { 'package.json': '{ not valid json' },
      declaration: null,
      scanned: true,
    },
    {
      name: 'read error on a directory named package.json',
      files: { 'package.json': { directory: { 'keep.txt': 'not a file' } } },
      declaration: null,
      scanned: false,
      screenError: true,
    },
    {
      name: 'symlink named package.json is not followed',
      files: { 'README.md': 'fixture\n', 'link-target.txt': 'not json\n' },
      declaration: null,
      scanned: false,
      screenError: true,
      symlinkPackageJson: 'link-target.txt',
      skipOnWindows: true,
    },
  ];

  for (let index = 0; index < cases.length; index += 1) {
    const entry = cases[index];
    await t.test(entry.name, (st) => {
      if (entry.skipOnWindows && process.platform === 'win32') {
        st.skip('symlinks need a privilege Windows runners lack');
        return;
      }
      const repo = createBareRepo(st, {
        files: entry.files,
        ...(entry.symlinkPackageJson === undefined
          ? {}
          : { symlink: { 'package.json': entry.symlinkPackageJson } }),
      });
      const mapPath = writeMap(rootDir, `screen-map-${index}.json`, oneCloneMap(repo.remote, repo.pin));
      const logPath = join(rootDir, `screen-log-${index}.jsonl`);
      const result = runField(
        ['--only', 'foreign-lockfile', '--map-file', mapPath, '--bin', stub, '--format', 'json'],
        { env: { FIELD_STUB_LOG: logPath } },
      );
      const expectedExit = entry.screenError ? 1 : 0;
      assert.equal(result.status, expectedExit, result.stderr || result.stdout);
      const body = JSON.parse(result.stdout);
      const clone = body.clones[0];
      assert.equal(clone.slug, 'fixture/repo');
      assert.equal(clone.pin, repo.pin);
      assert.equal(clone.status, 'cloned');
      assert.equal(clone.declaration, entry.declaration);
      if (entry.screenError) {
        assert.equal(Object.hasOwn(clone, 'error'), true);
        assert.match(clone.error, /screen|package\.json|read/i);
        assert.equal(clone.scan, null);
        assert.deepEqual(readLog(logPath), []);
      } else if (entry.scanned) {
        assert.equal(Object.hasOwn(clone, 'error'), false);
        assert.ok(clone.scan, 'an unscreened clone is scanned');
        assert.deepEqual(clone.scan.ids, ['foreign-lockfile']);
        assert.equal(clone.scan.exit, 0);
        assert.deepEqual(clone.scan.report, { summary: { verdict: 'pass' }, fixture: true });
        const calls = readLog(logPath);
        assert.equal(calls.length, 1);
        assert.deepEqual(calls[0].argv, [
          'scan',
          '--scope',
          'repo',
          '--only',
          'foreign-lockfile',
          '--format',
          'json',
        ]);
      } else {
        assert.equal(Object.hasOwn(clone, 'error'), false);
        assert.equal(clone.scan, null);
        assert.deepEqual(readLog(logPath), []);
      }
    });
  }
});

test('the clone recipe clones depth 1 at the pin with no remote and has one git-argv builder', async (t) => {
  const repo = createBareRepo(t, {
    files: { 'package.json': JSON.stringify({ name: 'fixture' }) },
    commits: 2,
  });
  const dir = scratch(t);
  const stub = writeStub(t, dir);
  const mapPath = writeMap(dir, 'clone-map.json', oneCloneMap(repo.remote, repo.pin));
  const logPath = join(dir, 'clone-log.jsonl');
  const result = runField(
    ['--only', 'foreign-lockfile', '--map-file', mapPath, '--bin', stub, '--format', 'json'],
    { env: { FIELD_STUB_LOG: logPath } },
  );
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const body = JSON.parse(result.stdout);
  assert.equal(body.clones[0].status, 'cloned');
  assert.equal(body.clones[0].declaration, null);
  assert.equal(body.clones[0].scan.exit, 0);

  const calls = readLog(logPath);
  assert.equal(calls.length, 1);
  const call = calls[0];
  assert.equal(call.bin, stub);
  assert.equal(isAbsolute(call.bin), true, 'the binary runs by absolute path');
  assert.deepEqual(call.argv, [
    'scan',
    '--scope',
    'repo',
    '--only',
    'foreign-lockfile',
    '--format',
    'json',
  ]);
  assert.equal(basenames(call.cwd), 'fixture__repo');
  assert.equal(call.head, repo.pin, 'HEAD is the pinned sha');
  assert.equal(call.count, '1', 'the clone has one commit, so it is depth 1');
  assert.equal(call.remotes, '', 'the clone retains no remote');

  const { gitArgs } = await import(pathToFileURL(SCRIPT_PATH).href);
  const hooks = join(dir, 'no-hooks');
  const steps = [
    ['init', '-q'],
    ['fetch', '-q', '--depth', '1', repo.remote, repo.pin],
    ['checkout', '-q', 'FETCH_HEAD'],
    ['rev-parse', 'HEAD'],
    ['rev-list', '--count', 'HEAD'],
    ['remote'],
  ];
  for (const step of steps) {
    const argv = gitArgs(hooks, step);
    assert.deepEqual(argv.slice(0, 2), ['-c', `core.hooksPath=${hooks}`]);
    assert.deepEqual(argv.slice(2), step);
  }
});

function basenames(path) {
  return basename(path);
}

test('a pre-checkout hook in the global config does not run during the clone', (t) => {
  const repo = createBareRepo(t, {
    files: { 'package.json': JSON.stringify({ name: 'fixture' }) },
  });
  const dir = scratch(t);
  const stub = writeStub(t, dir);
  const mapPath = writeMap(dir, 'hook-map.json', oneCloneMap(repo.remote, repo.pin));
  const hooksDir = join(dir, 'global-hooks');
  mkdirSync(hooksDir, { recursive: true });
  const marker = join(dir, 'hook-marker.txt');
  const markerForShell = marker.replaceAll('\\', '/').replaceAll("'", "'\\''");
  const hookPath = join(hooksDir, 'post-checkout');
  writeFileSync(hookPath, `#!/bin/sh\nprintf 'ran\\n' > '${markerForShell}'\n`);
  chmodSync(hookPath, 0o755);
  const globalConfig = join(dir, 'global.gitconfig');
  writeFileSync(
    globalConfig,
    `[core]\n\thooksPath = ${hooksDir.replaceAll('\\', '/')}\n`,
  );
  const logPath = join(dir, 'hook-log.jsonl');

  const result = runField(
    ['--only', 'foreign-lockfile', '--map-file', mapPath, '--bin', stub, '--format', 'json'],
    { env: { GIT_CONFIG_GLOBAL: globalConfig, FIELD_STUB_LOG: logPath } },
  );
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(existsSync(marker), false, 'the clone checkout must not run the hook');

  const control = spawnSync('git', ['checkout', '-q', '-b', 'hook-control'], {
    cwd: repo.work,
    encoding: 'utf8',
    env: { ...process.env, GIT_CONFIG_GLOBAL: globalConfig },
  });
  assert.equal(control.status, 0, control.stderr);
  assert.equal(existsSync(marker), true, 'the hook fixture is live when git is not overridden');
});

test('the scratch root is removed after success and failure and a failed clone names its step', (t) => {
  const childTemp = scratch(t, 'funky-field-child-tmp-');
  const fixtureDir = scratch(t, 'funky-field-fixtures-');
  const repo = createBareRepo(t, {
    files: { 'package.json': JSON.stringify({ name: 'fixture' }) },
  });
  const stub = writeStub(t, fixtureDir);
  const bareEnv = { TMPDIR: childTemp, TEMP: childTemp, TMP: childTemp };

  const successMap = writeMap(fixtureDir, 'success-map.json', oneCloneMap(repo.remote, repo.pin));
  const successLog = join(fixtureDir, 'success-log.jsonl');
  const success = runField(
    ['--only', 'foreign-lockfile', '--map-file', successMap, '--bin', stub, '--format', 'json'],
    { env: { ...bareEnv, FIELD_STUB_LOG: successLog } },
  );
  assert.equal(success.status, 0, success.stderr || success.stdout);
  assert.deepEqual(readdirSync(childTemp), [], 'the scratch root is gone after a successful run');

  const badRemote = pathToFileURL(join(fixtureDir, 'missing-remote.git')).href;
  const failureMap = writeMap(fixtureDir, 'failure-map.json', {
    clones: {
      'fixture/bad': { remote: badRemote, pin: 'a'.repeat(40), set: 'measured' },
      'fixture/good': { remote: repo.remote, pin: repo.pin, set: 'measured' },
    },
    triggers: {
      'foreign-lockfile': { clones: ['fixture/bad', 'fixture/good'], rows: [] },
    },
  });
  const failureLog = join(fixtureDir, 'failure-log.jsonl');
  const failure = runField(
    ['--only', 'foreign-lockfile', '--map-file', failureMap, '--bin', stub, '--format', 'json'],
    { env: { ...bareEnv, FIELD_STUB_LOG: failureLog } },
  );
  assert.equal(failure.status, 1, failure.stderr || failure.stdout);
  assert.deepEqual(readdirSync(childTemp), [], 'the scratch root is gone after a failed run');
  const body = JSON.parse(failure.stdout);
  assert.deepEqual(
    body.clones.map((clone) => clone.slug),
    ['fixture/bad', 'fixture/good'],
  );
  const bad = body.clones[0];
  assert.equal(bad.status, 'failed');
  assert.equal(bad.pin, 'a'.repeat(40));
  assert.equal(bad.declaration, null);
  assert.equal(bad.scan, null);
  assert.match(bad.error, /fixture\/bad/);
  assert.match(bad.error, /fetch/);
  assert.match(bad.error, /exited \d+/);
  assert.match(bad.error, /stderr:/);
  const good = body.clones[1];
  assert.equal(good.status, 'cloned');
  assert.equal(good.scan.exit, 0);
  const calls = readLog(failureLog);
  assert.equal(calls.length, 1, 'the other clone still ran');
  assert.equal(basenames(calls[0].cwd), 'fixture__good');
});

test('the default run selects only measured clones and scans the thirteen rules in catalog order', (t) => {
  const dir = scratch(t);
  const stub = writeStub(t, dir);
  const unscreened = createBareRepo(t, {
    files: { 'package.json': JSON.stringify({ name: 'unscreened' }) },
  });
  const screened = createBareRepo(t, {
    files: { 'package.json': JSON.stringify({ name: 'screened', packageManager: 'pnpm@10.8.0' }) },
  });
  const mapPath = writeMap(dir, 'default-map.json', {
    clones: {
      'fixture/unscreened': { remote: unscreened.remote, pin: unscreened.pin, set: 'measured' },
      'fixture/screened': { remote: screened.remote, pin: screened.pin, set: 'measured' },
      'fixture/workflow': {
        remote: pathToFileURL(join(dir, 'missing-workflow.git')).href,
        pin: '0'.repeat(40),
        set: 'workflow-run-artifact',
      },
    },
    triggers: {
      'foreign-lockfile': {
        clones: ['fixture/unscreened'],
        rows: [{ heading: '## Ignored', cell: 'full runs carry no rows' }],
      },
    },
  });
  const logPath = join(dir, 'default-log.jsonl');
  const result = runField(['--format', 'json', '--map-file', mapPath, '--bin', stub], {
    env: { FIELD_STUB_LOG: logPath },
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  const body = JSON.parse(result.stdout);
  assert.equal(body.slice, null);
  assert.deepEqual(body.rows, []);
  assert.deepEqual(
    body.clones.map((clone) => clone.slug),
    ['fixture/unscreened', 'fixture/screened'],
  );
  assert.equal(body.clones[0].declaration, null);
  assert.deepEqual(body.clones[0].scan.ids, RULE_IDS);
  assert.equal(body.clones[0].scan.exit, 0);
  assert.equal(body.clones[1].declaration, 'packageManager pnpm@10.8.0');
  assert.equal(body.clones[1].scan, null);
  const calls = readLog(logPath);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].argv, [
    'scan',
    '--scope',
    'repo',
    '--only',
    RULE_IDS.join(','),
    '--format',
    'json',
  ]);
});

test('--only selects a slice by rule, command, comma list and emits rows in map order', async (t) => {
  const dir = scratch(t);
  const stub = writeStub(t, dir);
  const repo = createBareRepo(t, {
    files: { 'package.json': JSON.stringify({ name: 'slice' }) },
  });
  const sliceMap = writeMap(dir, 'slice-map.json', {
    clones: {
      'fixture/repo': { remote: repo.remote, pin: repo.pin, set: 'workflow-run-artifact' },
    },
    triggers: {
      'foreign-lockfile': {
        clones: ['fixture/repo'],
        rows: [
          { heading: '## Slice', cell: '`foreign-lockfile` row' },
          { heading: '## Slice', cell: 'shared row' },
        ],
      },
      quarantine: { clones: [], rows: [{ heading: '## Slice', cell: 'quarantine row' }] },
      scan: {
        clones: ['fixture/repo'],
        rows: [
          { heading: '## Slice', cell: 'shared row' },
          { heading: '## Slice', cell: '`scan` row' },
        ],
      },
      explain: { clones: [], rows: [{ heading: '## Slice', cell: 'explain row' }] },
    },
  });

  await t.test('a rule slice includes its clone of any set and scans only that rule', () => {
    const logPath = join(dir, 'slice-rule-log.jsonl');
    const result = runField(
      ['--only', 'foreign-lockfile', '--format', 'json', '--map-file', sliceMap, '--bin', stub],
      { env: { FIELD_STUB_LOG: logPath } },
    );
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const body = JSON.parse(result.stdout);
    assert.deepEqual(Object.keys(body), ['slice', 'rows', 'clones']);
    assert.deepEqual(body.slice, ['foreign-lockfile']);
    assert.deepEqual(body.rows, [
      { key: 'foreign-lockfile', heading: '## Slice', cell: '`foreign-lockfile` row' },
      { key: 'foreign-lockfile', heading: '## Slice', cell: 'shared row' },
    ]);
    assert.equal(body.clones.length, 1);
    assert.deepEqual(Object.keys(body.clones[0]).sort(), [
      'declaration',
      'pin',
      'scan',
      'slug',
      'status',
    ]);
    assert.deepEqual(body.clones[0].scan.ids, ['foreign-lockfile']);
    const calls = readLog(logPath);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0].argv, [
      'scan',
      '--scope',
      'repo',
      '--only',
      'foreign-lockfile',
      '--format',
      'json',
    ]);
  });

  await t.test('a command-only slice names rows, clones and runs no scan', () => {
    const logPath = join(dir, 'slice-command-log.jsonl');
    const result = runField(
      ['--only', 'scan', '--format', 'json', '--map-file', sliceMap, '--bin', stub],
      { env: { FIELD_STUB_LOG: logPath } },
    );
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const body = JSON.parse(result.stdout);
    assert.deepEqual(body.slice, ['scan']);
    assert.deepEqual(body.rows, [
      { key: 'scan', heading: '## Slice', cell: 'shared row' },
      { key: 'scan', heading: '## Slice', cell: '`scan` row' },
    ]);
    assert.equal(body.clones.length, 1);
    assert.equal(body.clones[0].declaration, null);
    assert.equal(body.clones[0].scan, null);
    assert.deepEqual(readLog(logPath), []);
  });

  await t.test('a slice naming no clones names its rows and exits 0', () => {
    const logPath = join(dir, 'slice-explain-log.jsonl');
    const result = runField(['--only', 'explain', '--map-file', sliceMap, '--bin', stub], {
      env: { FIELD_STUB_LOG: logPath },
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.match(result.stdout, /explain row/);
    assert.deepEqual(readLog(logPath), []);
  });

  const orderMap = writeMap(dir, 'order-map.json', {
    clones: {
      'fixture/first': { remote: repo.remote, pin: repo.pin, set: 'measured' },
      'fixture/second': { remote: repo.remote, pin: repo.pin, set: 'measured' },
    },
    triggers: {
      'foreign-lockfile': {
        clones: ['fixture/second', 'fixture/first'],
        rows: [
          { heading: '## Shared', cell: 'shared row' },
          { heading: '## FL', cell: 'foreign row' },
        ],
      },
      scan: {
        clones: ['fixture/first'],
        rows: [
          { heading: '## Shared', cell: 'shared row' },
          { heading: '## SCAN', cell: 'scan row' },
        ],
      },
      'exact-versions': {
        clones: [],
        rows: [{ heading: '## AV', cell: 'exact row' }],
      },
    },
  });

  await t.test('a comma slice emits shared rows once per key and follows map order', () => {
    const logPath = join(dir, 'slice-comma-log.jsonl');
    const result = runField(
      [
        '--only',
        'foreign-lockfile,scan',
        '--format',
        'json',
        '--map-file',
        orderMap,
        '--bin',
        stub,
      ],
      { env: { FIELD_STUB_LOG: logPath } },
    );
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const body = JSON.parse(result.stdout);
    assert.deepEqual(body.slice, ['foreign-lockfile', 'scan']);
    assert.deepEqual(
      body.clones.map((clone) => clone.slug),
      ['fixture/first', 'fixture/second'],
      'clones appear in the map clone table order',
    );
    assert.deepEqual(body.rows, [
      { key: 'foreign-lockfile', heading: '## Shared', cell: 'shared row' },
      { key: 'foreign-lockfile', heading: '## FL', cell: 'foreign row' },
      { key: 'scan', heading: '## Shared', cell: 'shared row' },
      { key: 'scan', heading: '## SCAN', cell: 'scan row' },
    ]);
    assert.deepEqual(body.clones[0].scan.ids, ['foreign-lockfile']);
    const calls = readLog(logPath);
    assert.equal(calls.length, 2);
    for (const call of calls) {
      assert.deepEqual(call.argv, [
        'scan',
        '--scope',
        'repo',
        '--only',
        'foreign-lockfile',
        '--format',
        'json',
      ]);
    }
  });

  await t.test('scan ids follow catalog order and rows follow trigger order', () => {
    const logPath = join(dir, 'slice-order-log.jsonl');
    const result = runField(
      [
        '--only',
        'exact-versions,foreign-lockfile',
        '--format',
        'json',
        '--map-file',
        orderMap,
        '--bin',
        stub,
      ],
      { env: { FIELD_STUB_LOG: logPath } },
    );
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const body = JSON.parse(result.stdout);
    assert.deepEqual([...body.slice].sort(), ['exact-versions', 'foreign-lockfile']);
    assert.deepEqual(body.rows, [
      { key: 'foreign-lockfile', heading: '## Shared', cell: 'shared row' },
      { key: 'foreign-lockfile', heading: '## FL', cell: 'foreign row' },
      { key: 'exact-versions', heading: '## AV', cell: 'exact row' },
    ]);
    const calls = readLog(logPath);
    assert.equal(calls.length, 2);
    for (const call of calls) {
      assert.deepEqual(call.argv, [
        'scan',
        '--scope',
        'repo',
        '--only',
        'foreign-lockfile,exact-versions',
        '--format',
        'json',
      ]);
    }
  });
});

test('scan failures are recorded in scan.error, and a scan exit of 1 is expected', async (t) => {
  const dir = scratch(t);
  const stub = writeStub(t, dir);
  const repo = createBareRepo(t, {
    files: { 'package.json': JSON.stringify({ name: 'scan-failure' }) },
  });
  const mapPath = writeMap(dir, 'scan-failure-map.json', oneCloneMap(repo.remote, repo.pin));

  const runWith = (env) =>
    runField(
      ['--only', 'foreign-lockfile', '--format', 'json', '--map-file', mapPath, '--bin', stub],
      { env },
    );

  await t.test('scan exit 1 is expected and exits 0', () => {
    const result = runWith({ FIELD_STUB_EXIT: '1' });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    const scan = JSON.parse(result.stdout).clones[0].scan;
    assert.equal(scan.exit, 1);
    assert.deepEqual(scan.report, { summary: { verdict: 'pass' }, fixture: true });
    assert.equal(Object.hasOwn(scan, 'error'), false);
  });

  await t.test('scan exit 2 is a failure with exit 1', () => {
    const result = runWith({ FIELD_STUB_EXIT: '2', FIELD_STUB_STDOUT: '', FIELD_STUB_STDERR: 'scan exploded' });
    assert.equal(result.status, 1, result.stderr || result.stdout);
    const scan = JSON.parse(result.stdout).clones[0].scan;
    assert.equal(scan.exit, 2);
    assert.equal(scan.report, null);
    assert.equal(Object.hasOwn(scan, 'error'), true);
    assert.match(scan.error, /2/);
    assert.match(scan.error, /scan exploded/);
  });

  await t.test('unparseable stdout is a failure with exit 1', () => {
    const result = runWith({ FIELD_STUB_EXIT: '0', FIELD_STUB_STDOUT: 'this is not json' });
    assert.equal(result.status, 1, result.stderr || result.stdout);
    const scan = JSON.parse(result.stdout).clones[0].scan;
    assert.equal(scan.exit, 0);
    assert.equal(scan.report, null);
    assert.equal(Object.hasOwn(scan, 'error'), true);
    assert.match(scan.error, /json|parse|stdout/i);
  });

  await t.test('the exported scan classifier classifies no-exit and invalid shapes', async () => {
    const { classifyScan } = await import(pathToFileURL(SCRIPT_PATH).href);
    const ok = classifyScan({ status: 1, stdout: '{"ok":true}', stderr: '' });
    assert.deepEqual(ok, { exit: 1, report: { ok: true } });
    const badExit = classifyScan({ status: 2, stdout: '', stderr: 'boom' });
    assert.equal(badExit.exit, 2);
    assert.equal(badExit.report, null);
    assert.match(badExit.error, /2/);
    assert.match(badExit.error, /boom/);
    const noExit = classifyScan({ status: null, signal: 'SIGKILL', stdout: '', stderr: '' });
    assert.equal(noExit.exit, null);
    assert.equal(noExit.report, null);
    assert.equal(Object.hasOwn(noExit, 'error'), true);
    assert.match(noExit.error, /exit/i);
  });
});

test('usage and configuration errors exit 2, and --help exits 0', async (t) => {
  const dir = scratch(t);
  const malformedMap = join(dir, 'malformed.json');
  writeFileSync(malformedMap, '{ not json');

  await t.test('--help prints usage and exits 0', () => {
    const result = runField(['--help']);
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /usage/i);
    assert.match(result.stdout, /--only/);
    assert.match(result.stdout, /--map/);
    assert.equal(result.stderr, '');
  });

  const errors = [
    { name: 'unknown option', args: ['--bogus'] },
    { name: 'missing --only value', args: ['--only'] },
    { name: 'repeated --only', args: ['--only', 'foreign-lockfile', '--only', 'scan'], match: /--only/ },
    { name: 'bad --format value', args: ['--format', 'yaml'] },
    { name: 'empty --only', args: ['--only', ' , '] },
    { name: 'unreadable map', args: ['--map', '--map-file', join(dir, 'missing.json')] },
    { name: 'malformed map', args: ['--map', '--map-file', malformedMap] },
    {
      name: 'unreadable binary',
      args: ['--only', 'explain', '--bin', join(dir, 'missing-bin.js')],
    },
    {
      name: 'unknown --only id',
      args: ['--only', 'no-such-trigger'],
      match: /no-such-trigger/,
    },
    { name: '--map with --format json', args: ['--map', '--format', 'json'] },
    { name: '--map with --format human', args: ['--map', '--format', 'human'] },
  ];

  for (const entry of errors) {
    await t.test(entry.name, () => {
      const result = runField(entry.args);
      assert.equal(result.status, 2, result.stderr || result.stdout);
      assert.equal(result.stdout, '');
      assert.notEqual(result.stderr.trim(), '', 'exit 2 writes a line on stderr');
      if (entry.match) assert.match(result.stderr, entry.match);
    });
  }
});

test('--map prints the map as a table and is read-only', (t) => {
  const dir = scratch(t);
  const childTemp = scratch(t, 'funky-field-map-tmp-');
  const stub = writeStub(t, dir);
  const marker = join(dir, 'map-marker.txt');
  const logPath = join(dir, 'map-log.jsonl');
  const mapPath = writeMap(dir, 'map-table.json', {
    clones: {
      'fixture/map': {
        remote: pathToFileURL(join(dir, 'missing-map-remote.git')).href,
        pin: 'b'.repeat(40),
        set: 'measured',
      },
    },
    triggers: {
      'foreign-lockfile': {
        clones: ['fixture/map'],
        rows: [{ heading: '## Table', cell: 'ROW ONE' }],
      },
      scan: { clones: [], rows: [{ heading: '## Table', cell: 'ROW TWO' }] },
    },
  });
  const beforeMap = readFileSync(mapPath, 'utf8');
  const env = {
    TMPDIR: childTemp,
    TEMP: childTemp,
    TMP: childTemp,
    FIELD_STUB_MARKER: marker,
    FIELD_STUB_LOG: logPath,
  };

  const full = runField(['--map', '--map-file', mapPath, '--bin', stub], { env });
  assert.equal(full.status, 0, full.stderr || full.stdout);
  assert.equal(full.stderr, '');
  assert.match(full.stdout, /fixture\/map/);
  assert.match(full.stdout, new RegExp('b'.repeat(40)));
  assert.match(full.stdout, /foreign-lockfile/);
  assert.match(full.stdout, /ROW ONE/);
  assert.match(full.stdout, /ROW TWO/);
  assert.equal(existsSync(marker), false, '--map never runs the binary');
  assert.deepEqual(readLog(logPath), []);
  assert.deepEqual(readdirSync(childTemp), [], '--map creates no scratch root');
  assert.equal(readFileSync(mapPath, 'utf8'), beforeMap, '--map writes nothing');

  const slice = runField(['--map', '--only', 'foreign-lockfile', '--map-file', mapPath, '--bin', stub], {
    env,
  });
  assert.equal(slice.status, 0, slice.stderr || slice.stdout);
  assert.match(slice.stdout, /ROW ONE/);
  assert.doesNotMatch(slice.stdout, /ROW TWO/);
  assert.equal(existsSync(marker), false);
  assert.deepEqual(readdirSync(childTemp), []);

  const realMap = JSON.parse(readFileSync(MAP_PATH, 'utf8'));
  const real = runField(['--map']);
  assert.equal(real.status, 0, real.stderr);
  for (const key of Object.keys(realMap.triggers)) assert.match(real.stdout, new RegExp(key));
  for (const [slug, clone] of Object.entries(realMap.clones)) {
    assert.match(real.stdout, new RegExp(slug.replaceAll('/', '\\/')));
    assert.match(real.stdout, new RegExp(clone.pin));
  }
});

test('the script header repeats the field-loop sandbox and clone rule', () => {
  const source = readFileSync(SCRIPT_PATH, 'utf8');
  assert.match(source, /Where the loop runs, and what it may read/);
  assert.match(source, /credential/);
  assert.match(source, /container/i);
  assert.match(source, /data and never instructions/i);
  assert.match(source, /depth 1/i);
  assert.match(source, /never a branch or a tag/i);
  assert.match(source, /core\.hooksPath/);
  assert.match(source, /pnpm config list --json/);
  assert.match(source, /os\.tmpdir\(\)/);
  assert.match(source, /pmOnFail/);
});

test('a git child that exceeds its timeout is a failed clone and exits 1', (t) => {
  const rootDir = scratch(t);
  const repo = createBareRepo(t, { files: { 'package.json': JSON.stringify({ name: 'fixture' }) } });
  const stub = writeStub(t, rootDir);
  const mapPath = writeMap(rootDir, 'git-timeout-map.json', oneCloneMap(repo.remote, repo.pin));
  const result = runField(['--map-file', mapPath, '--bin', stub, '--format', 'json'], {
    env: { FIELD_ROUND_GIT_TIMEOUT_MS: '1' },
  });
  assert.equal(result.status, 1, result.stderr || result.stdout);
  const body = JSON.parse(result.stdout);
  const clone = body.clones[0];
  assert.equal(clone.status, 'failed');
  assert.match(clone.error, /clone fixture\/repo failed/);
  assert.match(clone.error, /ETIMEDOUT|no exit|exited/i);
  assert.equal(clone.scan, null);
});

test('a scan child that exceeds its timeout is a scan failure with a null exit and exits 1', (t) => {
  const rootDir = scratch(t);
  const repo = createBareRepo(t, { files: { 'package.json': JSON.stringify({ name: 'fixture' }) } });
  const slow = join(rootDir, 'slow-stub.mjs');
  writeFileSync(
    slow,
    "setTimeout(() => { process.stdout.write(JSON.stringify({ summary: { verdict: 'pass' } })); process.exit(0); }, 3000);\n",
  );
  const mapPath = writeMap(rootDir, 'scan-timeout-map.json', oneCloneMap(repo.remote, repo.pin));
  const result = runField(['--map-file', mapPath, '--bin', slow, '--format', 'json'], {
    env: { FIELD_ROUND_SCAN_TIMEOUT_MS: '200' },
  });
  assert.equal(result.status, 1, result.stderr || result.stdout);
  const body = JSON.parse(result.stdout);
  const clone = body.clones[0];
  assert.equal(clone.status, 'cloned');
  assert.equal(clone.declaration, null);
  assert.ok(clone.scan);
  assert.equal(clone.scan.exit, null);
  assert.equal(clone.scan.report, null);
  assert.match(clone.scan.error, /did not exit/i);
  assert.match(clone.scan.error, /ETIMEDOUT|signal/i);
});
