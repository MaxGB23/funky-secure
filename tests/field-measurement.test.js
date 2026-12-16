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
  realpathSync,
  renameSync,
  rmSync,
  statSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  applyBlocks,
  countClone,
  renderBlock,
  renderStamp,
} from '../scripts/gen-field-measurement.js';

const ROOT = join(import.meta.dirname, '..');
const SCRIPT_PATH = join(ROOT, 'scripts', 'gen-field-measurement.js');

const TOTALS_START = '<!-- field-measurement:totals:start -->';
const TOTALS_END = '<!-- field-measurement:totals:end -->';
const WORKFLOW_START = '<!-- field-measurement:workflow-run-artifact:start -->';
const WORKFLOW_END = '<!-- field-measurement:workflow-run-artifact:end -->';

const PIN_ZETA = '1111111111111111111111111111111111111111';
const PIN_ALPHA = '2222222222222222222222222222222222222222';
const PIN_PNPM = '3333333333333333333333333333333333333333';
const PIN_NODE = '4444444444444444444444444444444444444444';

const FIXED_TOTALS_RUN = {
  slice: null,
  rows: [],
  clones: [
    {
      slug: 'z/zeta',
      pin: PIN_ZETA,
      status: 'cloned',
      declaration: 'packageManager pnpm@10.1.0',
      scan: {
        ids: ['foreign-lockfile'],
        exit: 1,
        report: {
          findings: [
            { rule: 'rule-a', status: 'fail' },
            { rule: 'rule-b', status: 'skip' },
            { rule: 'rule-b', status: 'skip' },
            { rule: 'rule-c', status: 'skip' },
            { rule: 'rule-d', status: 'pass' },
            { rule: 'rule-e', status: 'skip' },
          ],
        },
      },
    },
    {
      slug: 'a/alpha',
      pin: PIN_ALPHA,
      status: 'cloned',
      declaration: null,
      scan: { ids: ['foreign-lockfile'], exit: 0, report: { findings: [] } },
    },
  ],
};

const FIXED_SLICE_RUN = {
  slice: ['workflow-run-artifact'],
  rows: [],
  clones: [
    {
      slug: 'pnpm/pnpm',
      pin: PIN_PNPM,
      status: 'cloned',
      declaration: 'packageManager pnpm@10.9.0',
      scan: {
        ids: ['workflow-run-artifact'],
        exit: 1,
        report: {
          findings: [
            { rule: 'x', status: 'skip' },
            { rule: 'x', status: 'skip' },
            { rule: 'y', status: 'fail' },
            { rule: 'y', status: 'skip' },
          ],
        },
      },
    },
    {
      slug: 'nodejs/node',
      pin: PIN_NODE,
      status: 'cloned',
      declaration: null,
      scan: {
        ids: ['workflow-run-artifact'],
        exit: 0,
        report: { findings: [{ rule: 'z', status: 'skip' }] },
      },
    },
  ],
};

const FIXED_STAMP = 'measured at `abc1234` on 2026-02-03; stale after the first rule change since that commit.';

const EXPECTED_TOTALS = [
  FIXED_STAMP,
  '',
  '| clone | pin | total findings (rows in `--format json`) | distinct rules that skipped |',
  '|---|---|---|---|',
  `| \`z/zeta\` | \`${PIN_ZETA}\` | 6 | 3 |`,
  `| \`a/alpha\` | \`${PIN_ALPHA}\` | 0 | 0 |`,
  '',
  "The command behind the counted columns is `scan --scope repo --format json` in each clone; the pins are the trigger map's (`scripts/field-round-map.json`).",
  '',
].join('\n');

const EXPECTED_WORKFLOW = [
  FIXED_STAMP,
  '',
  '| clone | pin | total findings (rows in `--format json`) | distinct rules that skipped |',
  '|---|---|---|---|',
  `| \`pnpm/pnpm\` | \`${PIN_PNPM}\` | 4 | 2 |`,
  `| \`nodejs/node\` | \`${PIN_NODE}\` | 1 | 1 |`,
  '',
  'The command behind the counted columns is `scan --scope repo --only workflow-run-artifact --format json` in each clone.',
  '',
].join('\n');

const BEFORE = '# Validation\n\nBefore totals.\n\n';
const BETWEEN = '\n\nBetween the measured blocks.\n\n';
const AFTER = '\n\nAfter everything.\n';

function documentWith(totalsBody, workflowBody) {
  return `${BEFORE}${TOTALS_START}\n${totalsBody}\n${TOTALS_END}${BETWEEN}${WORKFLOW_START}\n${workflowBody}\n${WORKFLOW_END}${AFTER}`;
}

function scratch(t, prefix = 'funky-measurement-test-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function fixtureEnv(base) {
  const config = join(base, 'empty-git.config');
  writeFileSync(config, '');
  const env = { ...process.env };
  for (const key of [
    'GIT_DIR',
    'GIT_WORK_TREE',
    'GIT_INDEX_FILE',
    'GIT_OBJECT_DIRECTORY',
    'GIT_ALTERNATE_OBJECT_DIRECTORIES',
  ]) {
    delete env[key];
  }
  return {
    ...env,
    GIT_CONFIG_GLOBAL: config,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_TERMINAL_PROMPT: '0',
  };
}

function runGit(cwd, args, env) {
  const result = spawnSync('git', args, {
    cwd,
    encoding: 'utf8',
    env,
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
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content);
  }
}

function createRepo(t, { files, commitDate = '2026-02-03T04:05:06+00:00', untracked = {} } = {}) {
  const base = scratch(t, 'funky-measurement-repo-');
  const repo = join(base, 'repo');
  mkdirSync(repo, { recursive: true });
  const env = fixtureEnv(base);
  runGit(repo, ['init', '-q', '-b', 'main'], env);
  writeFiles(repo, files);
  runGit(repo, ['add', '-A'], env);
  const identity = [
    '-c',
    'user.name=fixture',
    '-c',
    'user.email=fixture@example.invalid',
    '-c',
    'commit.gpgsign=false',
  ];
  const commitEnv = { ...env, GIT_AUTHOR_DATE: commitDate, GIT_COMMITTER_DATE: commitDate };
  runGit(repo, [...identity, 'commit', '-qm', 'base'], commitEnv);
  if (Object.keys(untracked).length > 0) writeFiles(repo, untracked);
  const shortSha = runGit(repo, ['rev-parse', '--short', 'HEAD'], env).stdout.trim();
  const date = runGit(repo, ['show', '-s', '--format=%cs', 'HEAD'], env).stdout.trim();
  return { base, repo, env, shortSha, date };
}

const STUB_SOURCE = `import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2);
if (process.env.FM_STUB_LOG) {
  appendFileSync(
    process.env.FM_STUB_LOG,
    JSON.stringify({ argv: args, cwd: process.cwd(), execPath: process.execPath }) + '\\n',
  );
}
const slice = args.includes('workflow-run-artifact');
const prefix = slice ? 'FM_SLICE' : 'FM_DEFAULT';
if (process.env.FM_MUTATE_DOC && !slice) {
  const doc = process.env.FM_MUTATE_DOC;
  if (process.env.FM_MUTATE_MODE === 'drop-marker') {
    writeFileSync(doc, readFileSync(doc, 'utf8').replace('<!-- field-measurement:totals:end -->\\n', ''));
  } else {
    appendFileSync(doc, process.env.FM_MUTATE_APPEND ?? 'concurrent edit\\n');
  }
}
if (process.env[prefix + '_STDERR']) process.stderr.write(process.env[prefix + '_STDERR']);
if (process.env[prefix + '_RAW'] !== undefined) process.stdout.write(process.env[prefix + '_RAW']);
else if (process.env[prefix + '_FILE']) process.stdout.write(readFileSync(process.env[prefix + '_FILE'], 'utf8'));
process.exit(Number(process.env[prefix + '_EXIT'] ?? 0));
`;

function writeStub(dir) {
  const stub = join(dir, 'stub-harness.mjs');
  writeFileSync(stub, STUB_SOURCE);
  return stub;
}

function writePayload(dir, name, value) {
  const file = join(dir, name);
  writeFileSync(file, typeof value === 'string' ? value : `${JSON.stringify(value, null, 2)}\n`);
  return file;
}

function normalHarnessEnv(dir, { log, names = 'normal' } = {}) {
  const env = {
    FM_DEFAULT_FILE: writePayload(dir, `${names}-default.json`, FIXED_TOTALS_RUN),
    FM_SLICE_FILE: writePayload(dir, `${names}-slice.json`, FIXED_SLICE_RUN),
  };
  if (log !== undefined) env.FM_STUB_LOG = log;
  return env;
}

function readCalls(logPath) {
  if (!existsSync(logPath)) return [];
  return readFileSync(logPath, 'utf8')
    .split(/\r?\n/)
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line));
}

function runGenerator(args, { cwd = ROOT, env = {} } = {}) {
  const base = { ...process.env };
  for (const key of Object.keys(base)) {
    if (key.startsWith('FM_')) delete base[key];
  }
  return spawnSync(process.execPath, [SCRIPT_PATH, ...args], {
    cwd,
    encoding: 'utf8',
    env: { ...base, ...env },
    timeout: 120000,
  });
}

function blocksFor(repo) {
  const stamp = renderStamp(repo.shortSha, repo.date);
  return {
    totals: renderBlock('totals', stamp, FIXED_TOTALS_RUN.clones),
    'workflow-run-artifact': renderBlock('workflow-run-artifact', stamp, FIXED_SLICE_RUN.clones),
  };
}

function expectedDocumentFor(repo) {
  const blocks = blocksFor(repo);
  return `${BEFORE}${TOTALS_START}\n${blocks.totals}${TOTALS_END}${BETWEEN}${WORKFLOW_START}\n${blocks['workflow-run-artifact']}${WORKFLOW_END}${AFTER}`;
}

function assertUntouched(path, before, result, pattern, label) {
  assert.equal(result.status, 1, `${label}: ${result.stderr || result.stdout}`);
  assert.match(result.stderr, /^gen-field-measurement: /, `${label}: stderr carries the prefix`);
  if (pattern) assert.match(result.stderr, pattern, `${label}: stderr names the fault`);
  assert.equal(readFileSync(path, 'utf8'), before, `${label}: document is untouched`);
}

test('renderStamp, countClone and renderBlock render both fixed blocks', () => {
  assert.equal(renderStamp('abc1234', '2026-02-03'), FIXED_STAMP);
  assert.deepEqual(countClone(FIXED_TOTALS_RUN.clones[0]), { totalFindings: 6, distinctSkipped: 3 });
  assert.deepEqual(countClone(FIXED_TOTALS_RUN.clones[1]), { totalFindings: 0, distinctSkipped: 0 });
  assert.deepEqual(countClone(FIXED_SLICE_RUN.clones[0]), { totalFindings: 4, distinctSkipped: 2 });
  assert.deepEqual(countClone(FIXED_SLICE_RUN.clones[1]), { totalFindings: 1, distinctSkipped: 1 });

  const totals = renderBlock('totals', FIXED_STAMP, FIXED_TOTALS_RUN.clones);
  const workflow = renderBlock(
    'workflow-run-artifact',
    FIXED_STAMP,
    FIXED_SLICE_RUN.clones,
  );
  assert.equal(totals, EXPECTED_TOTALS);
  assert.equal(workflow, EXPECTED_WORKFLOW);

  const totalsAgain = renderBlock('totals', FIXED_STAMP, FIXED_TOTALS_RUN.clones);
  const workflowAgain = renderBlock(
    'workflow-run-artifact',
    FIXED_STAMP,
    FIXED_SLICE_RUN.clones,
  );
  assert.equal(totalsAgain, totals, 'two totals renders are byte-identical');
  assert.equal(workflowAgain, workflow, 'two workflow renders are byte-identical');
});

test('applyBlocks replaces only the bytes strictly between the markers', () => {
  const text = `${BEFORE}${TOTALS_START}\nold totals\n${TOTALS_END}${BETWEEN}${WORKFLOW_START}\nold workflow\n${WORKFLOW_END}${AFTER}`;
  const updated = applyBlocks(text, { totals: 'TOTALS\n', 'workflow-run-artifact': 'WORKFLOW\n' });
  assert.equal(
    updated,
    `${BEFORE}${TOTALS_START}\nTOTALS\n${TOTALS_END}${BETWEEN}${WORKFLOW_START}\nWORKFLOW\n${WORKFLOW_END}${AFTER}`,
  );
  assert.equal(updated.startsWith(BEFORE), true);
  assert.equal(updated.endsWith(AFTER), true);
});

test('the CLI writes both blocks, runs the harness twice from the repository root and is repeatable', (t) => {
  const docContent = documentWith('old totals bytes', 'old workflow bytes');
  const repo = createRepo(t, { files: { 'docs/validation.md': docContent, 'README.md': 'keep\n' } });
  const fixtures = scratch(t, 'funky-measurement-fixtures-');
  const stub = writeStub(fixtures);
  const logPath = join(fixtures, 'calls.jsonl');
  const docPath = join(repo.repo, 'docs', 'validation.md');
  const env = { ...repo.env, ...normalHarnessEnv(fixtures, { log: logPath }) };

  const result = runGenerator(['--doc', docPath, '--harness', stub], { cwd: fixtures, env });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, '');
  assert.equal(readFileSync(docPath, 'utf8'), expectedDocumentFor(repo));

  const calls = readCalls(logPath);
  assert.equal(calls.length, 2);
  assert.deepEqual(calls[0].argv, ['--format', 'json']);
  assert.deepEqual(calls[1].argv, ['--only', 'workflow-run-artifact', '--format', 'json']);
  for (const call of calls) {
    assert.equal(
      realpathSync.native(resolve(call.cwd)),
      realpathSync.native(resolve(repo.repo)),
      'the harness runs from the repository root',
    );
    assert.equal(call.execPath, process.execPath);
  }

  const afterFirst = readFileSync(docPath, 'utf8');
  const secondLog = join(fixtures, 'calls-second.jsonl');
  const second = runGenerator(['--doc', docPath, '--harness', stub], {
    cwd: repo.repo,
    env: { ...repo.env, ...normalHarnessEnv(fixtures, { log: secondLog, names: 'second' }) },
  });
  assert.equal(second.status, 0, second.stderr || second.stdout);
  assert.equal(readFileSync(docPath, 'utf8'), afterFirst, 'two runs on the same state are byte-identical');
  assert.equal(readCalls(secondLog).length, 2);
});

test('--check exits 0 on equal blocks and 1 on drift without writing', (t) => {
  const docContent = documentWith('old totals bytes', 'old workflow bytes');
  const repo = createRepo(t, { files: { 'docs/validation.md': docContent } });
  const fixtures = scratch(t, 'funky-measurement-fixtures-');
  const stub = writeStub(fixtures);
  const docPath = join(repo.repo, 'docs', 'validation.md');
  const env = { ...repo.env, ...normalHarnessEnv(fixtures) };

  const generated = runGenerator(['--doc', docPath, '--harness', stub], { cwd: repo.repo, env });
  assert.equal(generated.status, 0, generated.stderr || generated.stdout);
  const filled = readFileSync(docPath, 'utf8');
  assert.equal(filled, expectedDocumentFor(repo));

  const equal = runGenerator(['--check', '--doc', docPath, '--harness', stub], {
    cwd: repo.repo,
    env,
  });
  assert.equal(equal.status, 0, equal.stderr || equal.stdout);
  assert.equal(equal.stderr, '');
  assert.equal(readFileSync(docPath, 'utf8'), filled, '--check writes nothing on equal');

  const blocks = blocksFor(repo);
  const totalsDrift = filled.replace(blocks.totals, 'stale totals\n');
  assert.notEqual(totalsDrift, filled);
  writeFileSync(docPath, totalsDrift);
  const drift = runGenerator(['--check', '--doc', docPath, '--harness', stub], {
    cwd: repo.repo,
    env,
  });
  assert.equal(drift.status, 1, drift.stderr || drift.stdout);
  assert.match(drift.stderr, /^gen-field-measurement: /);
  assert.match(drift.stderr, /totals/);
  assert.doesNotMatch(drift.stderr, /workflow-run-artifact block differs/);
  assert.equal(readFileSync(docPath, 'utf8'), totalsDrift, '--check writes nothing on drift');

  const workflowDrift = filled.replace(blocks['workflow-run-artifact'], 'stale workflow\n');
  assert.notEqual(workflowDrift, filled);
  writeFileSync(docPath, workflowDrift);
  const sliceDrift = runGenerator(['--check', '--doc', docPath, '--harness', stub], {
    cwd: repo.repo,
    env,
  });
  assert.equal(sliceDrift.status, 1, sliceDrift.stderr || sliceDrift.stdout);
  assert.match(sliceDrift.stderr, /^gen-field-measurement: /);
  assert.match(sliceDrift.stderr, /workflow-run-artifact/);
  assert.equal(readFileSync(docPath, 'utf8'), workflowDrift, '--check writes nothing on slice drift');
});

test('missing, duplicated or reversed markers fail leaving the document untouched', (t) => {
  const repo = createRepo(t, {
    files: { 'docs/validation.md': documentWith('old totals', 'old workflow') },
  });
  const fixtures = scratch(t, 'funky-measurement-fixtures-');
  const stub = writeStub(fixtures);
  const docPath = join(repo.repo, 'docs', 'validation.md');
  const env = { ...repo.env, ...normalHarnessEnv(fixtures) };

  const cases = [
    {
      name: 'missing start marker',
      doc: documentWith('old totals', 'old workflow').replace(`${TOTALS_START}\n`, ''),
      pattern: /totals:start/,
    },
    {
      name: 'missing end marker',
      doc: documentWith('old totals', 'old workflow').replace(`${WORKFLOW_END}\n`, ''),
      pattern: /workflow-run-artifact:end/,
    },
    {
      name: 'duplicated end marker',
      doc: documentWith('old totals', 'old workflow').replace(
        `${TOTALS_END}\n`,
        `${TOTALS_END}\n${TOTALS_END}\n`,
      ),
      pattern: /duplicat/i,
    },
    {
      name: 'reversed totals pair',
      doc: documentWith('old totals', 'old workflow').replace(
        `${TOTALS_START}\nold totals\n${TOTALS_END}`,
        `${TOTALS_END}\nold totals\n${TOTALS_START}`,
      ),
      pattern: /revers/i,
    },
  ];

  for (const entry of cases) {
    writeFileSync(docPath, entry.doc);
    const result = runGenerator(['--doc', docPath, '--harness', stub], { cwd: repo.repo, env });
    assertUntouched(docPath, entry.doc, result, entry.pattern, entry.name);
  }
});

test('harness failures and invalid run shapes fail leaving the document untouched', (t) => {
  const docContent = documentWith('old totals', 'old workflow');
  const repo = createRepo(t, { files: { 'docs/validation.md': docContent } });
  const fixtures = scratch(t, 'funky-measurement-fixtures-');
  const stub = writeStub(fixtures);
  const docPath = join(repo.repo, 'docs', 'validation.md');

  const failedClone = {
    slice: null,
    rows: [],
    clones: [
      {
        slug: 'fixture/bad',
        pin: PIN_ZETA,
        status: 'failed',
        error: 'clone fixture/bad failed: git fetch exited 128; stderr: nope',
        declaration: null,
        scan: null,
      },
    ],
  };
  const validClone = FIXED_TOTALS_RUN.clones[0];
  const cloneError = { ...FIXED_TOTALS_RUN, clones: [{ ...validClone, error: 'screen failed' }] };
  const scanError = {
    ...FIXED_TOTALS_RUN,
    clones: [
      {
        ...validClone,
        scan: { ...validClone.scan, error: 'scan exited 2: exploded' },
      },
    ],
  };
  const missingFindings = {
    ...FIXED_TOTALS_RUN,
    clones: [
      {
        ...validClone,
        scan: { ids: ['foreign-lockfile'], exit: 0, report: { summary: { pass: 1 } } },
      },
    ],
  };
  const badClones = { slice: null, rows: [], clones: { not: 'an array' } };
  const wrongDefaultSlice = { ...FIXED_TOTALS_RUN, slice: ['workflow-run-artifact'] };
  const wrongWorkflowSlice = { ...FIXED_SLICE_RUN, slice: null };

  const scenarios = [
    {
      name: 'non-zero default run',
      env: {
        ...normalHarnessEnv(fixtures, { names: 'nz-default' }),
        FM_DEFAULT_EXIT: '2',
        FM_DEFAULT_STDERR: 'boom',
      },
      mustMatch: [/default/i, /boom/],
    },
    {
      name: 'non-zero workflow slice',
      env: {
        ...normalHarnessEnv(fixtures, { names: 'nz-slice' }),
        FM_SLICE_EXIT: '3',
        FM_SLICE_STDERR: 'slice exploded',
      },
      mustMatch: [/workflow-run-artifact/i, /slice exploded/],
    },
    {
      name: 'unparseable default stdout',
      env: { ...normalHarnessEnv(fixtures, { names: 'raw' }), FM_DEFAULT_RAW: 'not json' },
      mustMatch: [/default/i, /json/i],
    },
    {
      name: 'failed clone',
      env: {
        ...normalHarnessEnv(fixtures, { names: 'failed-clone' }),
        FM_DEFAULT_FILE: writePayload(fixtures, 'failed-clone.json', failedClone),
      },
      mustMatch: [/fixture\/bad/, /git fetch exited 128|clone fixture\/bad failed/],
    },
    {
      name: 'clone carries error',
      env: {
        ...normalHarnessEnv(fixtures, { names: 'clone-error' }),
        FM_DEFAULT_FILE: writePayload(fixtures, 'clone-error.json', cloneError),
      },
      mustMatch: [/fixture\/repo|z\/zeta/, /screen failed/],
    },
    {
      name: 'scan carries error',
      env: {
        ...normalHarnessEnv(fixtures, { names: 'scan-error' }),
        FM_DEFAULT_FILE: writePayload(fixtures, 'scan-error.json', scanError),
      },
      mustMatch: [/z\/zeta/, /scan exited 2/],
    },
    {
      name: 'missing findings array',
      env: {
        ...normalHarnessEnv(fixtures, { names: 'findings' }),
        FM_DEFAULT_FILE: writePayload(fixtures, 'findings.json', missingFindings),
      },
      mustMatch: [/z\/zeta/, /findings/],
    },
    {
      name: 'clones is not an array',
      env: {
        ...normalHarnessEnv(fixtures, { names: 'clones' }),
        FM_DEFAULT_FILE: writePayload(fixtures, 'clones.json', badClones),
      },
      mustMatch: [/default/i, /clones/],
    },
    {
      name: 'default slice is not null',
      env: {
        ...normalHarnessEnv(fixtures, { names: 'slice-null' }),
        FM_DEFAULT_FILE: writePayload(fixtures, 'slice-null.json', wrongDefaultSlice),
      },
      mustMatch: [/default/i, /slice/],
    },
    {
      name: 'workflow slice is not the expected list',
      env: {
        ...normalHarnessEnv(fixtures, { names: 'slice-wrong' }),
        FM_SLICE_FILE: writePayload(fixtures, 'slice-wrong.json', wrongWorkflowSlice),
      },
      mustMatch: [/workflow-run-artifact/i, /slice/],
    },
  ];

  for (const scenario of scenarios) {
    const result = runGenerator(['--doc', docPath, '--harness', stub], {
      cwd: repo.repo,
      env: { ...repo.env, ...scenario.env },
    });
    assertUntouched(docPath, docContent, result, null, scenario.name);
    for (const pattern of scenario.mustMatch) {
      assert.match(result.stderr, pattern, `${scenario.name}: stderr names the fault`);
    }
  }
});

test('dirty tracked paths other than the document are refused; untracked files do not block', (t) => {
  const docContent = documentWith('old totals', 'old workflow');
  const repo = createRepo(t, {
    files: {
      'docs/validation.md': docContent,
      'a.txt': 'a\n',
      'b.txt': 'b\n',
    },
  });
  const fixtures = scratch(t, 'funky-measurement-fixtures-');
  const stub = writeStub(fixtures);
  const logPath = join(fixtures, 'calls.jsonl');
  const docPath = join(repo.repo, 'docs', 'validation.md');
  const env = { ...repo.env, ...normalHarnessEnv(fixtures, { log: logPath }) };

  writeFileSync(join(repo.repo, 'a.txt'), 'changed a\n');
  writeFileSync(join(repo.repo, 'b.txt'), 'changed b\n');
  const refused = runGenerator(['--doc', docPath, '--harness', stub], { cwd: repo.repo, env });
  assert.equal(refused.status, 1, refused.stderr || refused.stdout);
  assert.match(refused.stderr, /^gen-field-measurement: /);
  assert.match(refused.stderr, /a\.txt/);
  assert.match(refused.stderr, /b\.txt/);
  assert.equal(readFileSync(docPath, 'utf8'), docContent);
  assert.equal(existsSync(logPath), false, 'the refusal happens before measuring');

  writeFileSync(join(repo.repo, 'a.txt'), 'a\n');
  writeFileSync(join(repo.repo, 'b.txt'), 'b\n');
  writeFileSync(join(repo.repo, 'untracked.txt'), 'untracked\n');
  const accepted = runGenerator(['--doc', docPath, '--harness', stub], { cwd: repo.repo, env });
  assert.equal(accepted.status, 0, accepted.stderr || accepted.stdout);
  assert.equal(readFileSync(docPath, 'utf8'), expectedDocumentFor(repo));
  assert.equal(readCalls(logPath).length, 2);
});

test('a tree whose only modified tracked path is the target document is accepted', (t) => {
  const repo = createRepo(t, {
    files: {
      'docs/validation.md': documentWith('old totals', 'old workflow'),
      'other.txt': 'unchanged\n',
    },
  });
  const fixtures = scratch(t, 'funky-measurement-fixtures-');
  const stub = writeStub(fixtures);
  const docPath = join(repo.repo, 'docs', 'validation.md');
  const edited = documentWith('edited totals', 'edited workflow');
  writeFileSync(docPath, edited);

  const result = runGenerator(['--doc', docPath, '--harness', stub], {
    cwd: repo.repo,
    env: { ...repo.env, ...normalHarnessEnv(fixtures) },
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(readFileSync(docPath, 'utf8'), expectedDocumentFor(repo));
  assert.equal(readFileSync(join(repo.repo, 'other.txt'), 'utf8'), 'unchanged\n');
});

test('a target document outside the git root or untracked in it is refused', (t) => {
  const fixtures = scratch(t, 'funky-measurement-fixtures-');
  const stub = writeStub(fixtures);

  const untrackedDoc = documentWith('old totals', 'old workflow');
  const trackedRepo = createRepo(t, { files: { 'README.md': 'fixture\n' } });
  const untrackedPath = join(trackedRepo.repo, 'docs', 'validation.md');
  writeFiles(trackedRepo.repo, { 'docs/validation.md': untrackedDoc });
  const untracked = runGenerator(['--doc', untrackedPath, '--harness', stub], {
    cwd: trackedRepo.repo,
    env: { ...trackedRepo.env, ...normalHarnessEnv(fixtures, { names: 'untracked' }) },
  });
  assertUntouched(
    untrackedPath,
    untrackedDoc,
    untracked,
    /docs[\\/]validation\.md|not tracked/i,
    'untracked target document',
  );

  const outsideDir = scratch(t, 'funky-measurement-outside-');
  const outsideDoc = join(outsideDir, 'docs', 'validation.md');
  const outsideContent = documentWith('old totals', 'old workflow');
  writeFiles(outsideDir, { 'docs/validation.md': outsideContent });
  const outside = runGenerator(['--doc', outsideDoc, '--harness', stub], {
    cwd: outsideDir,
    env: { ...fixtureEnv(outsideDir), ...normalHarnessEnv(fixtures, { names: 'outside' }) },
  });
  assertUntouched(
    outsideDoc,
    outsideContent,
    outside,
    /validation\.md|git repository/i,
    'document outside any git repository',
  );

  const docContent = documentWith('old totals', 'old workflow');
  const docRepo = createRepo(t, { files: { 'docs/validation.md': docContent } });
  const otherRepo = createRepo(t, { files: { 'README.md': 'other\n' } });
  const docPath = join(docRepo.repo, 'docs', 'validation.md');
  const outsideRoot = runGenerator(['--doc', docPath, '--harness', stub], {
    cwd: docRepo.repo,
    env: {
      ...docRepo.env,
      ...normalHarnessEnv(fixtures, { names: 'outside-root' }),
      GIT_DIR: join(otherRepo.repo, '.git'),
      GIT_WORK_TREE: otherRepo.repo,
    },
  });
  assertUntouched(
    docPath,
    docContent,
    outsideRoot,
    /outside|not tracked|validation\.md/i,
    'document outside the resolved git root',
  );
});

test('a normal run writes atomically, leaves no temp file and keeps bytes outside the markers', (t) => {
  const docContent = documentWith('old totals bytes', 'old workflow bytes');
  const repo = createRepo(t, { files: { 'docs/validation.md': docContent } });
  const fixtures = scratch(t, 'funky-measurement-fixtures-');
  const stub = writeStub(fixtures);
  const docPath = join(repo.repo, 'docs', 'validation.md');

  const result = runGenerator(['--doc', docPath, '--harness', stub], {
    cwd: repo.repo,
    env: { ...repo.env, ...normalHarnessEnv(fixtures) },
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(result.stderr, '');
  const updated = readFileSync(docPath, 'utf8');
  assert.equal(updated, expectedDocumentFor(repo));
  assert.equal(updated.startsWith(`${BEFORE}${TOTALS_START}\n`), true);
  assert.equal(updated.includes(`${TOTALS_END}${BETWEEN}${WORKFLOW_START}\n`), true);
  assert.equal(updated.endsWith(`${WORKFLOW_END}${AFTER}`), true);
  assert.deepEqual(
    readdirSync(dirname(docPath)),
    ['validation.md'],
    'no temporary file remains beside the document',
  );
});

test('a successful run preserves the target document permission bits', (t) => {
  if (process.platform === 'win32') {
    t.skip('POSIX permission bits are not reported the same way on Windows');
    return;
  }
  const fixtures = scratch(t, 'funky-measurement-fixtures-');
  const stub = writeStub(fixtures);
  for (const mode of [0o600, 0o755]) {
    const docContent = documentWith('old totals', 'old workflow');
    const repo = createRepo(t, { files: { 'docs/validation.md': docContent } });
    const docPath = join(repo.repo, 'docs', 'validation.md');
    chmodSync(docPath, mode);

    const result = runGenerator(['--doc', docPath, '--harness', stub], {
      cwd: repo.repo,
      env: { ...repo.env, ...normalHarnessEnv(fixtures) },
    });
    assert.equal(result.status, 0, result.stderr || result.stdout);
    assert.equal(result.stderr, '');
    assert.equal(readFileSync(docPath, 'utf8'), expectedDocumentFor(repo));
    assert.equal(statSync(docPath).mode & 0o7777, mode, `mode 0${mode.toString(8)} is preserved`);
    assert.deepEqual(readdirSync(dirname(docPath)), ['validation.md']);
  }
});

test('a read-only target document in a writable directory is refused and left untouched', (t) => {
  if (process.platform === 'win32') {
    t.skip('POSIX permission bits are not reported the same way on Windows');
    return;
  }
  const fixtures = scratch(t, 'funky-measurement-fixtures-');
  const stub = writeStub(fixtures);
  const docContent = documentWith('old totals', 'old workflow');
  const repo = createRepo(t, { files: { 'docs/validation.md': docContent } });
  const docPath = join(repo.repo, 'docs', 'validation.md');
  chmodSync(docPath, 0o444);

  const result = runGenerator(['--doc', docPath, '--harness', stub], {
    cwd: repo.repo,
    env: { ...repo.env, ...normalHarnessEnv(fixtures) },
  });
  assert.equal(result.status, 1, result.stderr || result.stdout);
  assert.match(result.stderr, /^gen-field-measurement: /);
  assert.match(result.stderr, /cannot write target document/i);
  assert.equal(readFileSync(docPath, 'utf8'), docContent, 'document is byte-identical');
  assert.equal(statSync(docPath).mode & 0o7777, 0o444, 'mode is unchanged');
  assert.deepEqual(readdirSync(dirname(docPath)), ['validation.md'], 'no temporary file remains');
});

test('a symlinked alias above the repository root is tolerated and the blocks are written', (t) => {
  if (process.platform === 'win32') {
    t.skip('symlinks need a privilege Windows runners lack');
    return;
  }
  const docContent = documentWith('old totals', 'old workflow');
  const repo = createRepo(t, { files: { 'docs/validation.md': docContent } });
  const fixtures = scratch(t, 'funky-measurement-fixtures-');
  const stub = writeStub(fixtures);
  const aliasParent = scratch(t, 'funky-measurement-alias-');
  const alias = join(aliasParent, 'repo-alias');
  symlinkSync(realpathSync(repo.base), alias, 'dir');
  const aliasDoc = join(alias, 'repo', 'docs', 'validation.md');

  const result = runGenerator(['--doc', aliasDoc, '--harness', stub], {
    cwd: alias,
    env: { ...repo.env, ...normalHarnessEnv(fixtures, { names: 'alias-above' }) },
  });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(result.stdout, '');
  assert.equal(result.stderr, '');
  assert.equal(readFileSync(aliasDoc, 'utf8'), expectedDocumentFor(repo));
  assert.equal(
    readFileSync(join(repo.repo, 'docs', 'validation.md'), 'utf8'),
    expectedDocumentFor(repo),
  );
});

test('a symlink at the target document pointing outside is refused and leaves the target untouched', (t) => {
  if (process.platform === 'win32') {
    t.skip('symlinks need a privilege Windows runners lack');
    return;
  }
  const fixtures = scratch(t, 'funky-measurement-fixtures-');
  const stub = writeStub(fixtures);
  const outside = scratch(t, 'funky-measurement-outside-');
  const outsideDoc = join(outside, 'outside.md');
  const outsideContent = documentWith('outside totals', 'outside workflow');
  writeFileSync(outsideDoc, outsideContent);

  const repo = createRepo(t, { files: { 'README.md': 'fixture\n' } });
  mkdirSync(join(repo.repo, 'docs'), { recursive: true });
  const docPath = join(repo.repo, 'docs', 'validation.md');
  symlinkSync(outsideDoc, docPath);
  runGit(repo.repo, ['add', 'docs/validation.md'], repo.env);
  const identity = ['-c', 'user.name=fixture', '-c', 'user.email=fixture@example.invalid', '-c', 'commit.gpgsign=false'];
  runGit(repo.repo, [...identity, 'commit', '-qm', 'symlink target document'], repo.env);

  const result = runGenerator(['--doc', docPath, '--harness', stub], {
    cwd: repo.repo,
    env: { ...repo.env, ...normalHarnessEnv(fixtures) },
  });
  assert.equal(result.status, 1, result.stderr || result.stdout);
  assert.match(result.stderr, /^gen-field-measurement: /);
  assert.match(result.stderr, /symbolic link|symlink/i);
  assert.equal(readFileSync(outsideDoc, 'utf8'), outsideContent, 'outside file is byte-identical');
});

test('edits made to the document while the harness runs survive the rewrite', (t) => {
  const docContent = documentWith('old totals', 'old workflow');
  const repo = createRepo(t, { files: { 'docs/validation.md': docContent } });
  const fixtures = scratch(t, 'funky-measurement-fixtures-');
  const stub = writeStub(fixtures);
  const docPath = join(repo.repo, 'docs', 'validation.md');
  const env = {
    ...repo.env,
    ...normalHarnessEnv(fixtures),
    FM_MUTATE_DOC: docPath,
    FM_MUTATE_APPEND: 'concurrent edit\n',
  };

  const result = runGenerator(['--doc', docPath, '--harness', stub], { cwd: repo.repo, env });
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(readFileSync(docPath, 'utf8'), `${expectedDocumentFor(repo)}concurrent edit\n`);

  writeFileSync(docPath, docContent);
  const broken = runGenerator(['--doc', docPath, '--harness', stub], {
    cwd: repo.repo,
    env: { ...env, FM_MUTATE_MODE: 'drop-marker' },
  });
  assert.equal(broken.status, 1, broken.stderr || broken.stdout);
  assert.match(broken.stderr, /^gen-field-measurement: /);
  assert.match(broken.stderr, /totals:end/);
  assert.equal(
    readFileSync(docPath, 'utf8'),
    docContent.replace(`${TOTALS_END}\n`, ''),
    'a fresh-read marker error writes nothing',
  );
  assert.deepEqual(readdirSync(dirname(docPath)), ['validation.md']);
});

test('a symlinked parent directory inside the repository is refused and leaves the target untouched', (t) => {
  if (process.platform === 'win32') {
    t.skip('symlinks need a privilege Windows runners lack');
    return;
  }
  const fixtures = scratch(t, 'funky-measurement-fixtures-');
  const stub = writeStub(fixtures);
  const docContent = documentWith('old totals', 'old workflow');
  const repo = createRepo(t, { files: { 'real/validation.md': docContent } });
  symlinkSync('real', join(repo.repo, 'alias'), 'dir');
  const realDoc = join(repo.repo, 'real', 'validation.md');
  const docPath = join(repo.repo, 'alias', 'validation.md');

  const result = runGenerator(['--doc', docPath, '--harness', stub], {
    cwd: repo.repo,
    env: { ...repo.env, ...normalHarnessEnv(fixtures) },
  });
  assert.equal(result.status, 1, result.stderr || result.stdout);
  assert.match(result.stderr, /^gen-field-measurement: /);
  assert.match(result.stderr, /symbolic link/i);
  assert.equal(readFileSync(realDoc, 'utf8'), docContent, 'real file is byte-identical');
});

test('--help works when the script is invoked through a symlink', (t) => {
  if (process.platform === 'win32') {
    t.skip('symlinks need a privilege Windows runners lack');
    return;
  }
  const dir = scratch(t, 'funky-measurement-link-');
  const link = join(dir, 'gen-link.js');
  symlinkSync(SCRIPT_PATH, link);
  const help = spawnSync(process.execPath, [link, '--help'], {
    cwd: dir,
    encoding: 'utf8',
    timeout: 60000,
  });
  assert.equal(help.status, 0, help.stderr || help.stdout);
  assert.match(help.stdout, /usage:/);

  const importer = join(dir, 'importer.mjs');
  writeFileSync(importer, `import ${JSON.stringify(pathToFileURL(SCRIPT_PATH).href)};\n`);
  const nonEntry = spawnSync(process.execPath, [importer, '--help'], {
    cwd: dir,
    encoding: 'utf8',
    timeout: 60000,
  });
  assert.equal(nonEntry.status, 0, nonEntry.stderr || nonEntry.stdout);
  assert.equal(nonEntry.stdout, '', 'a non-matching entry does not run main');
});

test('a symlink directory component escaping the repository is refused and leaves the target untouched', (t) => {
  if (process.platform === 'win32') {
    t.skip('symlinks need a privilege Windows runners lack');
    return;
  }
  const fixtures = scratch(t, 'funky-measurement-fixtures-');
  const stub = writeStub(fixtures);
  const docContent = documentWith('old totals', 'old workflow');
  const repo = createRepo(t, { files: { 'docs/validation.md': docContent } });
  const outside = scratch(t, 'funky-measurement-outside-');
  const outsideDoc = join(outside, 'validation.md');
  const outsideContent = documentWith('outside totals', 'outside workflow');
  writeFileSync(outsideDoc, outsideContent);
  renameSync(join(repo.repo, 'docs'), join(repo.repo, 'docs-original'));
  symlinkSync(outside, join(repo.repo, 'docs'), 'dir');
  const docPath = join(repo.repo, 'docs', 'validation.md');

  const env = { ...repo.env, ...normalHarnessEnv(fixtures), GIT_DIR: join(repo.repo, '.git'), GIT_WORK_TREE: repo.repo };
  const result = runGenerator(['--doc', docPath, '--harness', stub], { cwd: repo.repo, env });
  assert.equal(result.status, 1, result.stderr || result.stdout);
  assert.match(result.stderr, /^gen-field-measurement: /);
  assert.match(result.stderr, /resolves outside the git repository/i);
  assert.equal(readFileSync(outsideDoc, 'utf8'), outsideContent, 'outside file is byte-identical');
});

test('--help exits 0 and usage errors exit 2', () => {
  const help = runGenerator(['--help']);
  assert.equal(help.status, 0, help.stderr || help.stdout);
  assert.equal(help.stderr, '');
  assert.match(
    help.stdout,
    /usage: node scripts\/gen-field-measurement\.js \[--check\] \[--doc <path>\] \[--harness <path>\] \[--help\]/,
  );
  assert.match(help.stdout, /--check/);
  assert.match(help.stdout, /--doc/);
  assert.match(help.stdout, /--harness/);

  const errors = [
    { name: 'unknown option', args: ['--bogus'], pattern: /--bogus/ },
    { name: 'missing --doc value', args: ['--doc'], pattern: /--doc/ },
    { name: 'missing --harness value', args: ['--harness'], pattern: /--harness/ },
    { name: '--doc value is an option', args: ['--doc', '--check'], pattern: /--doc/ },
    { name: 'unexpected positional', args: ['extra'], pattern: /extra/ },
    { name: '--check takes no value', args: ['--check=1'], pattern: /--check/ },
  ];

  for (const entry of errors) {
    const result = runGenerator(entry.args);
    assert.equal(result.status, 2, `${entry.name}: ${result.stderr || result.stdout}`);
    assert.equal(result.stdout, '', `${entry.name}: writes nothing to stdout`);
    assert.match(result.stderr, /^gen-field-measurement: /, `${entry.name}: stderr carries the prefix`);
    assert.match(result.stderr, entry.pattern, `${entry.name}: stderr names the fault`);
  }
});
