/**
 * A path renders the shape, not the account (`S1`-`S8` of `odd/tasks/path-rendering.md`).
 *
 * The defect this file pins is not the shape of one string: it is that the account was printed on every
 * surface that prints a path, and a rule covering three of four would leave it in every `init --apply`
 * capture (`S2`). So each test below is named for the contract and renders through the real renderer that
 * owns the surface -- `renderHuman` for a finding's location and a target fact, `renderPlanHuman` for a
 * plan item, `applyPlan` for the line a write prints -- never through the helper alone.
 *
 * The shapes are the cases beneath those tests: Windows, macOS, Linux, forward slashes, lowercase, the
 * doubled backslash a JSON-shaped fact carries, a `:line` suffix, a path short enough that the length
 * decides nothing, a directory named `home` that is not a home (`S1` accepts that collateral) and an
 * already-substituted `<user>` (`S1` is idempotent).
 *
 * The fixture accounts are the placeholders `docs/testing.md` admits (`someone`, `you`, `<user>`), never
 * a real one: `tests/docs-contract.test.js` reads this file as text, and a plausible account here would
 * redden that gate on the test itself.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, execSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { applyPlan, planItem, renderPlanHuman } from '../src/lib/plan.js';
import { renderHuman } from '../src/lib/render-human.js';
import { buildReport } from '../src/lib/report.js';
// The renderer's reader, owned by the module that owns both shapes (`S2` of
// `odd/tasks/home-path-families.md`, `I-124`): this file held a copy, and a copy is a second rule.
import { HOME_SHAPED } from '../scripts/home-path.js';

const BIN = fileURLToPath(new URL('../bin/funky-secure.js', import.meta.url));
// The identity the suite's other commits use: this machine carries a global hook that refuses any other
// author, and a test that fails on the developer's git config is a test nobody keeps running.
const IDENTITY = [
  '-c',
  'user.email=82458865+MaxGB23@users.noreply.github.com',
  '-c',
  'user.name=MaxGB23',
];

const tool = { name: 'funky-secure', version: '0.1.0' };
const catalog = [{ id: 'alpha' }];
const policy = { preset: 'baseline', quarantineMinutes: 1440, failOn: 'error' };

/**
 * The account never renders, whatever the shape or the length (`S1`, `S3`). Each case carries the bytes a
 * renderer receives and the bytes it must print: `to` is the same path with the segment after `Users` or
 * `home` replaced, and nothing else moved -- the `:line` suffix and the segment that is not a home stay.
 */
const CASES = [
  {
    name: 'Windows',
    from: 'C:\\Users\\someone\\project\\src\\index.js',
    to: 'C:\\Users\\<user>\\project\\src\\index.js',
  },
  {
    name: 'macOS',
    from: '/Users/someone/project/src/index.js',
    to: '/Users/<user>/project/src/index.js',
  },
  {
    name: 'Linux',
    from: '/home/someone/project/src/index.js',
    to: '/home/<user>/project/src/index.js',
  },
  {
    name: 'forward slashes',
    from: 'C:/Users/someone/project/src/index.js',
    to: 'C:/Users/<user>/project/src/index.js',
  },
  {
    name: 'lowercase',
    from: 'c:\\users\\someone\\project\\src\\index.js',
    to: 'c:\\users\\<user>\\project\\src\\index.js',
  },
  {
    name: 'the doubled backslash a JSON-shaped fact carries',
    from: 'C:\\\\Users\\\\someone\\\\src\\\\index.js',
    to: 'C:\\\\Users\\\\<user>\\\\src\\\\index.js',
  },
  {
    name: 'a :line suffix, which is not part of the directory',
    from: 'C:\\Users\\someone\\src\\index.js:42',
    to: 'C:\\Users\\<user>\\src\\index.js:42',
  },
  {
    name: 'a path short enough that the length decides nothing',
    from: 'C:\\Users\\someone\\a.js',
    to: 'C:\\Users\\<user>\\a.js',
  },
  {
    // The account never renders, and a home directory may legally carry a space: the account is a name, and a
    // name can contain one.
    // A surface that tokenises first splits this path in two and prints the second half, which is the
    // account: the substitution has to be applied to the whole value, before any token is shortened.
    name: 'a home segment that contains a space, which is one segment and not two',
    from: 'C:\\Users\\someone you\\AppData\\Local\\x',
    to: 'C:\\Users\\<user>\\AppData\\Local\\x',
  },
  {
    name: 'a directory named home that is not a home, accepted collateral',
    from: '/srv/home/you/build/out.log',
    to: '/srv/home/<user>/build/out.log',
  },
  {
    name: 'a directory named Users that is not a home, accepted collateral',
    from: '/srv/Users/someone/share/data.bin',
    to: '/srv/Users/<user>/share/data.bin',
  },
  {
    name: 'an already-substituted <user>, which stays as it is',
    from: 'C:\\Users\\<user>\\AppData\\Local\\x',
    to: 'C:\\Users\\<user>\\AppData\\Local\\x',
  },
];

/** One report whose only finding names `path`, so the location line is the only variable under test. */
function reportWith(path, overrides = {}) {
  return buildReport({
    scope: 'repo',
    policy,
    catalog,
    tool,
    targets: [{ kind: 'repo-root', path: '.' }],
    findings: [
      {
        rule: 'alpha',
        status: 'fail',
        severity: 'warn',
        scope: 'repo',
        target: 'repo-root',
        path,
        message: 'a message',
        remediation: { kind: 'none' },
        doc: 'funky-secure explain alpha',
        ...overrides,
      },
    ],
  });
}

/** The heading line of the one finding in `report`, or a failure naming the lines it did get. */
function findingHead(report, options) {
  const lines = renderHuman(report, options).split('\n');
  const head = lines.find((line) => line.startsWith('  ⚠  '));
  assert.ok(head !== undefined, `the finding printed no heading: ${lines.join(' | ')}`);
  return head;
}

/** One report whose only content is the `MACHINE` fact a collector produced. */
function machineReport(detail) {
  return buildReport({
    scope: 'all',
    policy,
    catalog,
    tool,
    targets: [{ kind: 'machine', detail }],
    findings: [],
  });
}

/** The rendered fact line, found by its own first words rather than by position. */
function factLine(report, options) {
  const lines = renderHuman(report, options)
    .split('\n')
    .filter((line) => line.includes('pnpm 12.3.4'));
  assert.equal(lines.length, 1, `the fact rendered ${lines.length} lines instead of one: ${lines.join(' | ')}`);
  return lines[0];
}

/** The plan list line of one item, as `renderPlanHuman` prints it. */
function planLines(path, reason = '') {
  const text = renderPlanHuman({
    command: 'init',
    preset: 'baseline',
    plan: [planItem({ target: 'package.json', operation: 'create', path, reason, content: null })],
  });
  return text.split('\n');
}

test("a finding's location renders `<user>`", () => {
  // `renderFinding` in `src/lib/render-human.js`, the line a reader uses to open the file. It is the
  // surface a scan prints in every capture, and it never substituted: only a token of 45 characters or
  // more reached the shortening, so a short path kept the account (`S3`). Cited by function and not by
  // line, because the line number moved the next time the file did.
  for (const shape of CASES) {
    const head = findingHead(reportWith(shape.from));
    assert.ok(
      head.endsWith(shape.to),
      `${shape.name}: the location is not the substituted path, it is ${JSON.stringify(head)}`,
    );
  }

  // The report's own `line` field is appended by the renderer after the path, so the substitution must
  // leave what follows the segment alone rather than swallow it.
  const withLine = findingHead(reportWith('C:\\Users\\someone\\src\\index.js', { line: 42 }));
  assert.ok(
    withLine.endsWith('C:\\Users\\<user>\\src\\index.js:42'),
    `a line number did not survive the substitution: ${JSON.stringify(withLine)}`,
  );

  // A path with no home-shaped segment is left exactly as it was: the rule replaces a segment, it does
  // not rewrite a path, and every repo-relative location a scan prints is this case.
  const relative = findingHead(reportWith('packages/app/package.json'));
  assert.ok(
    relative.endsWith('packages/app/package.json'),
    `a path with no home segment was rewritten: ${JSON.stringify(relative)}`,
  );
});

test('a target fact renders `<user>`', () => {
  // `renderFact` in `src/lib/render-human.js`. The `/\S{45,}/g` gate decided whether a token was visited
  // at all, so the substitution is unconditional here and only the length decides whether it is
  // shortened (`S3`). The substitution reads the whole fact before any token is measured, because a
  // home directory may carry a space and a token split mid-account prints the account (`S1`).
  for (const shape of CASES) {
    const line = factLine(machineReport(`pnpm 12.3.4 (${shape.from})`));
    assert.equal(
      line,
      `  pnpm 12.3.4 (${shape.to})`,
      `${shape.name}: the fact is not the substituted path, it is ${JSON.stringify(line)}`,
    );
  }

  // `--verbose` restores the length, never the account (`S4`): the same fact prints whole, with the
  // home segment still `<user>`. The path is long enough that the default report shortens it and short
  // enough that the verbose report prints it on one line, so the two flags are told apart by `…` alone.
  const long = 'C:\\Users\\someone\\very\\long\\project\\structure\\src\\components\\index.js';
  const detail = `pnpm 12.3.4 (${long})`;
  const bounded = factLine(machineReport(detail));
  const whole = factLine(machineReport(detail), { verbose: true });

  assert.ok(bounded.includes('…'), `the default report did not shorten the fact: ${JSON.stringify(bounded)}`);
  assert.equal(whole, `  pnpm 12.3.4 (${long.replace('someone', '<user>')})`, '--verbose prints the fact whole');
  assert.equal(whole.includes('…'), false, '--verbose restores the length');
  for (const line of [bounded, whole]) assert.ok(line.includes('<user>'), `the account survived: ${line}`);
});

test('a plan item renders `<user>`', () => {
  // `renderPlanHuman` in `src/lib/plan.js`, the line `init` and `pin` print before they write anything.
  // It printed the absolute path whole and unsubstituted, so every `init` capture carried the account
  // (`S2`).
  for (const shape of CASES) {
    const lines = planLines(shape.from);
    assert.ok(
      lines.includes(`  ${shape.to}`),
      `${shape.name}: the plan list does not carry the substituted path: ${lines.join(' | ')}`,
    );
  }

  // A plan item is shortened only when it does not fit the 96-column ceiling of 10.3, and the account is
  // substituted before that decision: the shortened line still carries `<user>`, never the account.
  const long = `C:\\Users\\someone\\${'deep\\'.repeat(24)}file.txt`;
  const lines = planLines(long);
  const item = lines.find((line) => line.startsWith('  C:') && line.includes('…'));
  assert.ok(item !== undefined, `a long plan item was not shortened: ${lines.join(' | ')}`);
  assert.ok(item.length <= 96, `a plan item is ${item.length} columns, past the 96-column ceiling`);
  assert.ok(item.includes('<user>'), `the shortened plan item lost the substitution: ${item}`);

  // The reason line hangs under the item and is prose, not a column-bounded value: `writers.js` builds it
  // as `a config already exists at ${existingPath}; ...` with an absolute path, so the sentence carried the
  // account while the item above it was substituted (`S1`, `S2`). It is substituted and never shortened.
  const conflict =
    'a config already exists at C:\\Users\\someone\\project\\funky-secure.config.json; a second one at the repository root would shadow it';
  const reasonLines = planLines('package.json', conflict);
  const reasonLine = reasonLines.find((line) => line.includes('already exists at'));
  assert.ok(
    reasonLine !== undefined,
    `the plan printed no reason line: ${reasonLines.join(' | ')}`,
  );
  assert.ok(
    reasonLine.includes('C:\\Users\\<user>\\project\\funky-secure.config.json'),
    `the reason line does not carry the substituted path, it is ${JSON.stringify(reasonLine)}`,
  );
  assert.equal(
    reasonLine.includes('someone'),
    false,
    `the reason line rendered the account: ${JSON.stringify(reasonLine)}`,
  );
});

test('an apply line renders `<user>`', async (t) => {
  // `applyPlan` in `src/lib/plan.js`, the `write  <path>  <operation>  <digest>` line `--apply` prints to
  // stderr. The write is real, so the fixture is a real directory outside the worktree -- and it carries
  // a home-shaped segment of its own, which is what makes the assertion independent of where the
  // operating system put the temporary directory. The path is never shortened here (10.3): the digest
  // is 64 fixed characters, and shortening a path around it would misrepresent both.
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'fs-rp-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  // Deep enough that the substituted path alone crosses 96 columns from a POSIX temporary directory too,
  // not only from the Windows one this was written on: the no-shortening assertion below is about this
  // change, and earlier it was green over an 87-column fixture where a regression could not print `…`.
  const root = join(
    base,
    'home',
    'you',
    'repo',
    'a-rather-deep-directory-name',
    'packages',
    'a-rather-long-package-name',
    'src',
  );
  mkdirSync(root, { recursive: true });

  const target = join(root, 'package.json');
  const content = '{"name":"fixture"}\n';
  const item = planItem({
    target: 'package.json',
    operation: 'create',
    path: target,
    relative: 'package.json',
    content,
  });

  /** @type {string[]} */
  const printed = [];
  const code = await applyPlan({
    plan: [item],
    allowDirty: true,
    collector: {},
    stdout: { write: (chunk) => printed.push(chunk) },
  });

  assert.equal(code, 0, 'the write this line announces did not happen');
  assert.equal(printed.length, 1, `the writer printed ${printed.length} lines, not one`);
  const line = printed[0];

  // The fixture's own segment is the case: a real path whose directory is named `home` and whose child
  // is named for the account. It renders as `<user>`, and the tail of the path -- the part that
  // identifies the file -- is what the assertion reads, because the length of the temporary directory
  // is not this test's to choose and `S3` keeps the tail whichever way the length falls.
  assert.ok(line.startsWith('write  '), 'the apply line lost its ledger prefix');
  assert.ok(
    line.includes(join('home', 'you').replace('you', '<user>')),
    'the apply line does not carry the substituted fixture segment (the path is withheld: a red test is not the capture this rule exists to keep out)',
  );
  assert.ok(
    line.includes(join('a-rather-long-package-name', 'src', 'package.json')),
    'the apply line lost the tail that identifies the file it wrote',
  );
  assert.ok(line.includes(item.digest), 'the apply line still names the digest of what it wrote');
  // The ledger line is the documented exception of 10.3 and is never shortened: the digest beside the
  // path is 64 fixed characters, and a middle cut around it would misrepresent both.
  assert.equal(line.includes('…'), false, 'the ledger line shortened the path it states');
  assert.equal(readFileSync(target, 'utf8'), content, 'the file the line names is the file it wrote');
});

test('no command prints an account in a path, on stdout or on stderr (T4)', async (t) => {
  // The batch's net: the four surfaces are pinned one by one above, and this runs the commands a reader
  // actually runs against a fixture rooted under a home-shaped directory, then applies `HOME_SHAPED` --
  // the module's reader for what renders, imported above -- to every line. It is one test because it is one
  // promise -- a capture of this tool carries the shape of a path and never the name of the account (`S1`).
  const base = mkdtempSync(join(tmpdir(), 'fs-net-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'home', 'you', 'repo');
  const below = join(root, 'packages', 'app');
  mkdirSync(below, { recursive: true });

  writeFileSync(
    join(root, 'package.json'),
    `${JSON.stringify(
      { name: 'fixture', private: true, packageManager: 'pnpm@12.3.4', dependencies: { left: '^1.3.0' } },
      null,
      2,
    )}\n`,
  );
  writeFileSync(
    join(root, 'pnpm-lock.yaml'),
    "lockfileVersion: '9.0'\n\nimporters:\n\n  .:\n    dependencies:\n      left:\n        specifier: ^1.3.0\n        version: 1.3.0\n",
  );
  writeFileSync(join(below, 'index.js'), '');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root });
  // Only the manifest is committed: the untracked lockfile is a finding whose remediation command names
  // the root by distance, never by the absolute path below the fixture's home-shaped segment.
  execFileSync('git', ['add', 'package.json'], { cwd: root });
  execFileSync('git', [...IDENTITY, 'commit', '-qm', 'fixture'], { cwd: root });

  const runs = [
    { name: 'scan', cwd: root, args: ['scan', '--scope', 'repo'] },
    // From below the root, because that is where the renderer states the distance a command runs in.
    { name: 'scan --verbose', cwd: below, args: ['scan', '--scope', 'repo', '--verbose'] },
    { name: 'init', cwd: root, args: ['init'] },
    { name: 'pin', cwd: root, args: ['pin'] },
  ];

  const offences = [];
  const remediationLines = [];
  let considered = 0;

  for (const run of runs) {
    const result = spawnSync(process.execPath, [BIN, ...run.args], {
      cwd: run.cwd,
      encoding: 'utf8',
      env: { ...process.env, NO_COLOR: '1' },
    });
    assert.equal(typeof result.status, 'number', `${run.name} did not exit: ${result.stderr}`);
    assert.ok(result.stdout.length > 0, `${run.name} printed nothing to stdout`);

    for (const [index, line] of `${result.stdout}\n${result.stderr}`.split('\n').entries()) {
      if (/^\s+→ \(cd /.test(line)) remediationLines.push(line.trim());
      for (const match of line.matchAll(HOME_SHAPED)) {
        considered += 1;
        // The segment is withheld from this message on purpose: a red test must not be the capture the
        // gate exists to keep out of the tree.
        if (match[1] !== '<user>') offences.push(`${run.name} line ${index + 1}`);
      }
    }
  }

  assert.ok(
    remediationLines.length > 0,
    'the remediation command below the root never appeared, so this net did not cover it',
  );
  for (const line of remediationLines) {
    assert.ok(
      line.startsWith('→ (cd "../.." && '),
      `the remediation command does not name the root by its distance: ${line}`,
    );
    assert.equal(line.includes(root), false, `the remediation command printed the absolute root: ${line}`);
  }
  assert.ok(
    considered > 0,
    'no line of these four commands carried a home-shaped path, so the net was green over nothing',
  );
  assert.deepEqual(
    offences,
    [],
    `${offences.length} home-shaped path(s) rendered something other than <user>: ${offences.join(', ')}`,
  );
});

test('the printed remediation command runs at the root from below it on cmd and bash', (t) => {
  const base = mkdtempSync(join(tmpdir(), 'fs-remediation-paste-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));

  const shells = [];
  if (process.platform === 'win32') {
    shells.push({
      name: 'cmd',
      run(command, cwd) {
        try {
          const stdout = execSync(command, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
          return { status: 0, stdout, stderr: '' };
        } catch (error) {
          return {
            status: typeof error.status === 'number' ? error.status : 1,
            stdout: String(error.stdout ?? ''),
            stderr: String(error.stderr ?? ''),
          };
        }
      },
    });
  }
  if (spawnSync('bash', ['-c', 'exit 0'], { encoding: 'utf8' }).status === 0) {
    shells.push({
      name: 'bash',
      run(command, cwd) {
        return spawnSync('bash', ['-c', command], { cwd, encoding: 'utf8' });
      },
    });
  }
  assert.ok(shells.length > 0, 'no shell is available to paste the printed command');

  for (const shape of [
    {
      name: 'a root below a home-shaped directory',
      root: join(base, 'home', 'you', 'repo'),
      levels: ['packages', 'app'],
      distance: '../..',
    },
    {
      name: 'a root with a space in its name, read from deeper below',
      root: join(base, 'repo with space', 'nested'),
      levels: ['packages', 'app', 'src'],
      distance: '../../..',
    },
  ]) {
    const member = join(shape.root, ...shape.levels);
    mkdirSync(member, { recursive: true });
    execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: shape.root });
    const report = buildReport({
      scope: 'repo',
      policy,
      catalog,
      tool,
      targets: [{ kind: 'repo-root', path: '.' }],
      findings: [
        {
          rule: 'alpha',
          status: 'fail',
          severity: 'warn',
          scope: 'repo',
          target: 'repo-root',
          path: 'package.json',
          message: 'run the action at the root',
          remediation: { kind: 'manual', command: 'git rev-parse --show-prefix' },
          doc: 'funky-secure explain alpha',
        },
      ],
    });
    const text = renderHuman(report, { root: shape.root, cwd: member });
    const lines = text.split('\n');
    const spelling = `(cd "${shape.distance}" && git rev-parse --show-prefix)`;
    assert.equal(
      lines.find((line) => line.startsWith('     → ')),
      `     → ${spelling}`,
      `${shape.name}: the action line names the root by distance`,
    );
    assert.equal(
      lines.find((line) => line.startsWith('next     ')),
      `next     ${spelling}`,
      `${shape.name}: the next block agrees`,
    );
    assert.equal(text.includes(shape.root), false, `${shape.name}: the absolute root is never printed`);

    for (const shell of shells) {
      const pasted = shell.run(spelling, member);
      assert.equal(
        pasted.status,
        0,
        `${shape.name} on ${shell.name}: pasting ${spelling} failed: ${pasted.stderr}`,
      );
      assert.equal(
        String(pasted.stdout).trim(),
        '',
        `${shape.name} on ${shell.name}: ${spelling} did not run at the root: ${pasted.stdout}`,
      );
    }
  }
});
