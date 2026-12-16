import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { FLAGS, parseArgs, renderHelp, run } from '../src/cli.js';
import { BEGIN, END } from '../src/lib/managed-block.js';

const packageJson = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
import { catalog } from '../src/rules/index.js';
import { FIXTURES, buildFixtureCollector } from '../scripts/gen-golden.js';

const VERSION = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')).version;

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), 'funky-secure-cli-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/** A collector for every probe: no pnpm, no git, reads only the files the test placed. */
function fakeCollector({ root = null } = {}) {
  return {
    read: async (path) => {
      try {
        return { ok: true, value: await readFile(path, 'utf8') };
      } catch (error) {
        return { ok: false, error };
      }
    },
    git: async (args) => {
      if (root !== null && args[0] === 'rev-parse' && args[1] === '--show-toplevel') {
        return { ok: true, code: 0, stdout: `${root}\n`, stderr: '' };
      }
      if (root !== null && args[0] === 'rev-parse' && args[1] === '--abbrev-ref') {
        return { ok: true, code: 0, stdout: 'feat/work\n', stderr: '' };
      }
      if (root !== null && args[0] === 'ls-files') {
        return { ok: true, code: 0, stdout: '', stderr: '' };
      }
      if (root !== null && args[0] === 'status') {
        return { ok: true, code: 0, stdout: '', stderr: '' };
      }
      return { ok: true, code: 1, stdout: '', stderr: '' };
    },
    pnpmVersion: async () => ({ ok: false, reason: 'not-on-path', installations: [] }),
    pnpmConfig: async () => ({ ok: false, reason: 'not-on-path' }),
  };
}

function capture() {
  return {
    text: '',
    write(chunk) {
      this.text += chunk;
      return true;
    },
    isTTY: false,
  };
}

/**
 * Walks a rendered scan and returns the heading line of every failure whose block carries no action.
 * One block is a symbol line, its continuation lines, and stops at the next symbol line: the arrow
 * must appear inside it, wherever the message wrapped to (S1). A skip (`–`) is not a failure and may
 * honestly carry no action.
 * @param {string} text
 * @returns {string[]}
 */
function findingsWithoutActions(text) {
  const lines = text.split('\n');
  const starts = [];
  lines.forEach((line, index) => {
    if (/^ {2}[✖⚠ℹ–] {2}/.test(line)) starts.push(index);
  });

  const broken = [];
  starts.forEach((start, position) => {
    if (!/^ {2}[✖⚠ℹ] {2}/.test(lines[start])) return;
    const end = position + 1 < starts.length ? starts[position + 1] : lines.length;
    const block = lines.slice(start, end);
    if (!block.some((line) => /^ {5}→ \S/.test(line))) broken.push(lines[start]);
  });
  return broken;
}

function io(cwd, options = {}) {
  const { catalog: rules, ...collectorOptions } = options;
  const streams = {
    cwd,
    env: {},
    stdout: capture(),
    stderr: capture(),
    collector: fakeCollector(collectorOptions),
  };
  if (rules !== undefined) streams.catalog = rules;
  return streams;
}

test('parseArgs applies the documented defaults to scan', () => {
  assert.deepEqual(parseArgs(['scan']), {
    command: 'scan',
    options: { scope: 'auto', format: 'human', failOn: 'error' },
    positionals: [],
  });
});

test('parseArgs accumulates comma-separated --only and --ignore across repeats', () => {
  const { options } = parseArgs([
    'scan',
    '--only',
    'a,b',
    '--only',
    'c',
    '--ignore',
    'd,e',
  ]);

  assert.deepEqual(options.only, ['a', 'b', 'c']);
  assert.deepEqual(options.ignore, ['d', 'e']);
});

test('parseArgs accepts the --flag=value form', () => {
  const { command, options } = parseArgs(['scan', '--format=json', '--scope=repo']);

  assert.equal(command, 'scan');
  assert.equal(options.format, 'json');
  assert.equal(options.scope, 'repo');
});

test('parseArgs reads the migrate default --from auto', () => {
  assert.equal(parseArgs(['migrate']).options.from, 'auto');
});

test('bad usage exits 2 with the action first, the reason labelled, and nothing on stdout', async (t) => {
  const dir = scratch(t);
  const cases = [
    [['bogus'], 'bogus'],
    [['scan', '--nope'], '--nope'],
    [['scan', '--apply'], '--apply'],
    [['scan', '--scope'], '--scope'],
    [['scan', '--scope', 'galaxy'], 'galaxy'],
    [['scan', '--format', 'xml'], 'xml'],
    [['init', '--fail-on', 'warn'], '--fail-on'],
    [['migrate', '--format', 'json'], '--format'],
    [['explain', 'one', 'two'], 'one'],
    [['explain', '--list', 'ghost'], '--list'],
    [['init', '--apply=true'], '--apply'],
    [['scan', 'extra'], 'extra'],
  ];

  for (const [argv, needle] of cases) {
    const streams = io(dir);
    const code = await run(argv, streams);

    assert.equal(code, 2, `expected exit 2 for ${argv.join(' ')}`);
    assert.equal(streams.stdout.text, '', `expected no stdout for ${argv.join(' ')}`);
    const lines = streams.stderr.text.split('\n');
    assert.match(lines[0], /^funky-secure: \S/, 'the first line is the action, not the diagnosis');
    assert.match(lines[1], /^reason: /, 'the diagnosis follows the reason: label');
    assert.ok(
      lines[1].includes(needle),
      `expected ${JSON.stringify(needle)} in ${JSON.stringify(streams.stderr.text)}`,
    );
    assert.equal(lines[2], '', 'a usage error is exactly two lines');
  }
});

test('scan refuses every input that would supply a repository root', async (t) => {
  const dir = scratch(t);

  for (const flag of ['--root', '--cwd', '--dir', '--project-root']) {
    const streams = io(dir);
    const code = await run(['scan', flag, dir], streams);

    assert.equal(code, 2, `expected exit 2 for ${flag}`);
    assert.equal(streams.stdout.text, '', `expected no stdout for ${flag}`);
    assert.equal(
      streams.stderr.text,
      'funky-secure: run funky-secure --help to see the accepted commands and flags\n' +
        `reason: unknown flag "${flag}"\n`,
      `${flag} must be refused as an unknown flag, not read as a root`,
    );
  }

  const streams = io(dir);
  const code = await run(['scan', dir], streams);

  assert.equal(code, 2, 'expected exit 2 for a positional argument');
  assert.equal(streams.stdout.text, '', 'expected no stdout for a positional argument');
  assert.equal(
    streams.stderr.text,
    `funky-secure: drop "${dir}"\n` +
      `reason: unexpected argument "${dir}" (scan takes no positional arguments)\n`,
    'a positional must be refused, not read as a root',
  );
});

test('a rejected flag value leads with the accepted values', async (t) => {
  const dir = scratch(t);
  const streams = io(dir);
  const code = await run(['scan', '--scope', 'galaxy'], streams);

  assert.equal(code, 2);
  assert.equal(streams.stdout.text, '');
  assert.equal(
    streams.stderr.text,
    'funky-secure: pass --scope one of auto, repo, machine, all\n' +
      'reason: --scope must be one of auto, repo, machine, all (got "galaxy")\n',
  );
});

test('a malformed config exits 2 with the action first and the offending key as the reason', async (t) => {
  const dir = scratch(t);
  writeFileSync(join(dir, 'funky-secure.config.json'), JSON.stringify({ preset: 'paranoid' }));
  const streams = io(dir);
  const code = await run(['scan'], streams);

  assert.equal(code, 2);
  assert.equal(streams.stdout.text, '');
  assert.equal(
    streams.stderr.text,
    'funky-secure: fix funky-secure.config.json and run the command again\n' +
      'reason: funky-secure.config.json: unknown preset "paranoid"\n',
  );
});

test('every failure in the human report prints the action that fixes it', async (t) => {
  const dir = scratch(t);
  const streams = io(dir);
  const code = await run(['scan', '--scope', 'repo'], streams);

  assert.equal(code, 1);
  const failures = findingsWithoutActions(streams.stdout.text);

  assert.ok(streams.stdout.text.includes('✖'), 'the empty repository reports at least one failure');
  assert.deepEqual(failures, [], 'every failure carries the action that fixes it');
  assert.match(
    streams.stdout.text,
    /✖ {2}Lockfile {2}· {2}pnpm-lock\.yaml\n(?: {5}[^\n]*\n)+ {5}→ pnpm install\n/,
    'the missing lockfile names the human step',
  );
});

test('every failure in a golden fixture prints the action that fixes it', async () => {
  const failures = [];
  const rendered = [];

  for (const fixture of FIXTURES) {
    const stdout = capture();
    const stderr = capture();
    await run(['scan'], {
      cwd: fixture.dir,
      env: {},
      stdout,
      stderr,
      collector: buildFixtureCollector({ dir: fixture.dir }),
    });

    assert.equal(stderr.text, '', `the scan of ${fixture.name} wrote to stderr`);
    for (const line of findingsWithoutActions(stdout.text)) {
      failures.push(`${fixture.name}: ${line.trim()}`);
    }
    rendered.push(stdout.text);
  }

  assert.deepEqual(failures, [], 'every fixture failure carries the action that fixes it');

  // The guard must keep reaching the two rules whose remediation is an edit, not a command, so a
  // future fixture change cannot make it silently vacuous.
  for (const label of ['Environment files', 'Bot auto-merge']) {
    assert.ok(
      rendered.some((text) => text.includes(label)),
      `no fixture reached ${label}`,
    );
  }
});

test('--help exits 0 and lists every command and the flags a user looks for', async () => {
  const streams = io(process.cwd());
  const code = await run(['--help'], streams);

  assert.equal(code, 0);
  for (const name of ['scan', 'init', 'migrate', 'explain']) {
    assert.ok(streams.stdout.text.includes(name), `missing command ${name}`);
  }
  for (const flag of ['--strict-probes', '--fail-on', '--allow-dirty']) {
    assert.ok(streams.stdout.text.includes(flag), `missing flag ${flag}`);
  }
});

test('no command prints help and exits 0', async () => {
  const streams = io(process.cwd());
  const code = await run([], streams);

  assert.equal(code, 0);
  assert.match(streams.stdout.text, /usage:/);
});

test('the help tagline states the audit and never calls the product an initializer', () => {
  const tagline = renderHelp({ catalog: [] }).split('\n')[0];

  assert.equal(
    tagline,
    `funky-secure ${VERSION} — supply-chain auditor for Node repositories`,
  );
  assert.doesNotMatch(tagline, /initiali[sz]er/i);
});

test('renderHelp names the product, every command, every flag and every catalog rule', () => {
  const help = renderHelp();

  assert.ok(
    help.includes(`funky-secure ${VERSION}`),
    `the help must name the package version ${VERSION}`,
  );
  for (const command of ['scan', 'init', 'migrate', 'explain']) {
    assert.ok(help.includes(command));
  }
  for (const flag of FLAGS) {
    assert.ok(help.includes(flag.name), `missing ${flag.name}`);
  }
  for (const rule of catalog) {
    assert.ok(help.includes(rule.id), `missing rule ${rule.id}`);
    assert.ok(help.includes(`${rule.severity.baseline}/${rule.severity.strict}`));
  }
  assert.ok(
    renderHelp({ catalog: [] }).includes('(none registered yet)'),
    'an empty catalog is a valid help text',
  );
});

test('scan --format json on an empty directory with an empty catalog prints a passing empty report', async (t) => {
  const dir = scratch(t);
  const streams = io(dir, { catalog: [] });
  const code = await run(['scan', '--format', 'json'], streams);

  assert.equal(code, 0);
  const report = JSON.parse(streams.stdout.text);
  assert.deepEqual(report.findings, []);
  assert.equal(report.summary.verdict, 'pass');
});

test('scan --format json in an empty directory reports the real catalog and fails on it', async (t) => {
  const dir = scratch(t);
  const streams = io(dir);
  const code = await run(['scan', '--format', 'json'], streams);

  assert.equal(code, 1, 'a missing lockfile is a policy violation');
  const report = JSON.parse(streams.stdout.text);
  const codes = report.findings.map((finding) => `${finding.rule}:${finding.code}`);
  assert.ok(
    codes.includes('lockfile-committed:lockfile-missing'),
    `expected the missing lockfile in ${codes.join(', ')}`,
  );
  assert.equal(
    report.findings.length + report.summary.pass,
    catalog.length,
    'every rule reports exactly once',
  );
  assert.equal(report.summary.verdict, 'fail');
});

test('scan human output shows the verdict', async (t) => {
  const dir = scratch(t);
  const streams = io(dir, { catalog: [] });
  const code = await run(['scan'], streams);

  assert.equal(code, 0);
  assert.ok(streams.stdout.text.includes('verdict  PASS'));
});

test('a warn-only run that lists an action ends by naming that action (#360)', async (t) => {
  // `foreign-lockfile` standing alone is a `warn`, so the default threshold passes the run. The block
  // used to answer `nothing to do` directly under the line that named `migrate`; it names the route
  // the finding prints, which is the sequence that works from that state (#359).
  const dir = scratch(t);
  writeFileSync(join(dir, 'package-lock.json'), '{}\n');
  const streams = io(dir, { root: dir });
  const code = await run(['scan', '--scope', 'repo', '--only', 'foreign-lockfile'], streams);

  assert.equal(code, 0, 'a warn at the default threshold exits 0');
  const next = streams.stdout.text.split('\n').filter((line) => line.startsWith('next'));
  assert.deepEqual(
    next,
    ['next     pnpm import && funky-secure migrate --from npm --apply'],
    `the next block names the route the run lists:\n${streams.stdout.text}`,
  );
  assert.equal(
    streams.stdout.text.includes('nothing to do'),
    false,
    'the report never contradicts the action it printed above',
  );
});

test('a scan from a member names the root by distance on both lines that print a command (10.3)', async (t) => {
  // The renderer is pure and knows no repository, so only the command's own `cwd` and the root the
  // context carries can make the report say where its commands run (issue #540).
  const dir = scratch(t);
  // The distance grows with how deep the reader stands, not with the root's own name, so a deeply
  // nested member is what takes the prefix past 96 columns: the reading bound must yield to a line that
  // can be pasted, which is what a field round found broken (#540).
  const root = join(dir, 'repo');
  const levels = ['packages', 'app', ...Array(12).fill('d')];
  const member = join(root, ...levels);
  mkdirSync(member, { recursive: true });
  writeFileSync(join(root, 'package-lock.json'), '{}\n');
  const streams = io(member, { root });
  const code = await run(['scan', '--scope', 'repo', '--only', 'foreign-lockfile'], streams);

  assert.equal(code, 0, 'a warn at the default threshold exits 0');
  const distance = Array(levels.length).fill('..').join('/');
  const prefix = `(cd "${distance}" &&`;
  assert.ok(
    streams.stdout.text.includes(`     → ${prefix}`),
    `the finding's action line states the root:\n${streams.stdout.text}`,
  );
  assert.ok(
    streams.stdout.text.split('\n').some((line) => line.startsWith(`next     ${prefix}`)),
    `the next block states the root:\n${streams.stdout.text}`,
  );
  assert.equal(
    streams.stdout.text.split(prefix).length - 1,
    2,
    'one spelling per print site, and no other command carries one',
  );
  assert.equal(
    streams.stdout.text.includes(root),
    false,
    'the command names the root by distance, never the absolute path',
  );
  // The whole group on one line: a split group is not a command on either shell (10.3).
  for (const line of streams.stdout.text.split('\n').filter((row) => row.includes('(cd "'))) {
    assert.ok(
      line.startsWith(`     → ${prefix} `) || line.startsWith(`next     ${prefix} `),
      `the prefix opens and closes on one line:\n${line}`,
    );
    assert.ok(line.endsWith(')'), `the group closes on the line that opens it:\n${line}`);
    assert.ok(line.length > 96, `this reader is deep enough that the bound would have split it:\n${line}`);
  }
});

test('explain prints the same bytes from a member as from the root (S4)', async (t) => {
  // `explain` renders through its own functions and reads no repository fact, so the rendering rule
  // cannot reach its lines: the module boundary protects it, not a special case.
  const dir = scratch(t);
  const member = join(dir, 'packages', 'a');
  mkdirSync(member, { recursive: true });
  const atRoot = io(dir, { root: dir });
  const below = io(member, { root: dir });

  assert.equal(await run(['explain', '--list'], atRoot), 0);
  assert.equal(await run(['explain', '--list'], below), 0);
  assert.equal(below.stdout.text, atRoot.stdout.text, 'explain does not state a directory');
  assert.equal(below.stdout.text.includes('(cd'), false);
});

test('explain with no argument prints the catalogue, the same bytes --list prints', async (t) => {
  const bare = io(process.cwd());
  const listed = io(process.cwd());

  const bareCode = await run(['explain'], bare);
  const listedCode = await run(['explain', '--list'], listed);

  assert.equal(bareCode, 0, 'a bare explain failed');
  assert.equal(bare.stderr.text, '', 'a bare explain wrote to stderr');
  assert.ok(bare.stdout.text.length > 0, 'a bare explain printed nothing');
  assert.equal(listedCode, 0);
  assert.equal(bare.stdout.text, listed.stdout.text, 'the bare form and --list disagree');
});

test('explain with an unknown rule id exits 2 and names the id', async (t) => {
  const dir = scratch(t);
  const streams = io(dir);
  const code = await run(['explain', 'ghost'], streams);

  assert.equal(code, 2);
  assert.ok(streams.stderr.text.includes('ghost'));
});

test('init prints a non-empty plan and writes nothing without --apply', async (t) => {
  const dir = scratch(t);
  const streams = io(dir);
  const code = await run(['init'], streams);

  assert.equal(code, 0);
  // A directory with no pnpm-workspace.yaml gets one planned (W1a/W1c), so this proves the write did
  // not happen while the plan was non-empty — not that the plan happened to be empty.
  assert.match(streams.stdout.text, /would write/);
  assert.ok(streams.stdout.text.includes('pnpm-workspace.yaml'));
  assert.equal(streams.stdout.text.includes('nothing to apply'), false);
  // The steps the tool refuses to take are printed, never executed (RFC 11.2.2). `init` names no
  // install: the one the reader needs depends on facts it does not own, so it ends on the command that
  // prints the plan derived from the same report (0003, issue 132).
  assert.match(streams.stdout.text, /next steps\n {2}git add [^\n]+\n {2}funky-secure start\n/);
  assert.deepEqual(readdirSync(dir), [], 'the plan wrote nothing');
});

test('init --apply on an empty plan writes nothing', async (t) => {
  const dir = scratch(t);
  // A repository already at policy: the pin is declared **with the guard 0030 made part of the same
  // policy** — a manifest carrying `packageManager` alone still has `devEngines.packageManager` to
  // write (W3b), so it is not at policy and the plan would hold one item — the managed block carries
  // the gate and savePrefix, a pnpm lockfile exists and nothing else is left to plan.
  writeFileSync(
    join(dir, 'package.json'),
    '{\n  "name": "at-policy",\n  "private": true,\n  "packageManager": "pnpm@12.3.4",\n  "devEngines": {\n    "packageManager": {\n      "name": "pnpm",\n      "version": "12.3.4"\n    }\n  }\n}\n',
  );
  writeFileSync(
    join(dir, 'pnpm-workspace.yaml'),
    `${BEGIN}\nminimumReleaseAgeStrict: true\nsavePrefix: ''\n${END}\n`,
  );
  writeFileSync(join(dir, 'pnpm-lock.yaml'), "lockfileVersion: '9.0'\n");
  const before = ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml'].map((name) => [
    name,
    readFileSync(join(dir, name), 'utf8'),
  ]);

  const streams = io(dir);
  const code = await run(['init', '--apply'], streams);

  assert.equal(code, 0);
  assert.ok(streams.stdout.text.includes('nothing to apply'));
  assert.equal(streams.stdout.text.includes('next steps'), false, 'no human step applies');
  for (const [name, text] of before) {
    assert.equal(readFileSync(join(dir, name), 'utf8'), text, `${name} was written`);
  }
  assert.deepEqual(readdirSync(dir).sort(), before.map(([name]) => name).sort());
});

test('migrate prints the five RFC steps in order from the repository facts', async (t) => {
  const dir = scratch(t);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'fixture', packageManager: 'npm@10.0.0' }));
  writeFileSync(join(dir, 'package-lock.json'), '{}');

  const streams = io(dir, { root: dir });
  const code = await run(['migrate'], streams);

  assert.equal(code, 0);
  assert.match(
    streams.stdout.text,
    /1\. evidence[\s\S]*2\. report-only[\s\S]*3\. human step[\s\S]*4\. removal[\s\S]*5\. ci follow-up/,
  );
  assert.ok(streams.stdout.text.includes('package-lock.json'));
  assert.ok(streams.stdout.text.includes('npm@10.0.0'));
  assert.ok(streams.stdout.text.includes('pnpm import'));
});

/**
 * A repository whose lockfile declares `catalogs`: `exact-versions` cannot read it, so it skips.
 * @param {object} t
 * @returns {string}
 */
function catalogsRepo(t) {
  const dir = scratch(t);
  // The shape pnpm writes: a catalogue entry is a {specifier, version} pair, and a manifest refers to it
  // with `catalog:` (0025).
  writeFileSync(join(dir, 'package.json'), '{"dependencies":{"react":"catalog:"}}');
  writeFileSync(
    join(dir, 'pnpm-lock.yaml'),
    [
      "lockfileVersion: '9.0'",
      '',
      'catalogs:',
      '  default:',
      '    react:',
      '      specifier: 18.3.1',
      '      version: 18.3.1',
      '',
      'importers:',
      '',
      '  .:',
      '    dependencies:',
      '      react:',
      '        specifier: catalog:',
      '        version: 18.3.1',
      '',
    ].join('\n'),
  );
  return dir;
}

/**
 * A lockfile shape the reader refuses by design: a `lockfileVersion` outside the supported pair. It used to be
 * `patchedDependencies`, which 0044 made a readable section, so the skip is produced on the refusal that
 * remains.
 * @param {object} t
 * @returns {string}
 */
function refusedShapeRepo(t) {
  const dir = scratch(t);
  writeFileSync(join(dir, 'package.json'), '{"dependencies":{"react":"18.3.1"}}');
  writeFileSync(
    join(dir, 'pnpm-lock.yaml'),
    [
      "lockfileVersion: '5.0'",
      '',
      'importers:',
      '',
      '  .:',
      '    dependencies:',
      '      react:',
      '        specifier: 18.3.1',
      '        version: 18.3.1',
      '',
    ].join('\n'),
  );
  return dir;
}

test('a catalogue in the shape pnpm writes is read, not skipped (0025)', async (t) => {
  const dir = catalogsRepo(t);

  const streams = io(dir, { root: dir });
  const code = await run(['scan', '--scope', 'repo', '--only', 'exact-versions', '--format', 'json'], streams);

  const report = JSON.parse(streams.stdout.text);
  assert.equal(code, 0);
  assert.equal(report.summary.skip, 0, 'the catalogue no longer refuses the comparison');
  assert.equal(report.findings.filter((f) => f.code === 'floating-range').length, 0, 'an exact catalogue entry is exact');
});

test('a skip is named in human output, not only counted (0022)', async (t) => {
  // The verdict said "1 rule not verified" and the reader could not learn which rule or why: the
  // renderer hardcoded an empty `skipped` array on the path that groups findings without a path, so a
  // lockfile the tool refuses to read disappeared from the human report entirely.
  const dir = refusedShapeRepo(t);

  const streams = io(dir, { root: dir });
  const code = await run(['scan', '--scope', 'all', '--only', 'exact-versions'], streams);

  assert.equal(code, 0, 'an unverified rule does not fail the gate');
  assert.match(streams.stdout.text, /1 rule not verified/);
  assert.match(streams.stdout.text, /exact-versions/, 'the verdict names the rule it could not verify');
});

test('--version answers from the shipped manifest (0023)', async () => {
  // The only way a user who installed the tarball can ask which build they have.
  const streams = io(process.cwd());
  const code = await run(['--version'], streams);

  assert.equal(code, 0);
  assert.equal(streams.stdout.text.trim(), packageJson.version);
});

test('--require-verified turns an unverified rule into a failing verdict (0023)', async (t) => {
  // A green gate is a claim about coverage, and a skip is the one finding that claims nothing while
  // still ending the run at 0. The opt-in moves the coverage into the verdict itself rather than only
  // changing the exit code, so a CI log that reads the line and a machine that reads the JSON agree.
  const dir = refusedShapeRepo(t);

  const streams = io(dir, { root: dir });
  const code = await run(
    ['scan', '--scope', 'all', '--only', 'exact-versions', '--require-verified', '--format', 'json'],
    streams,
  );

  const report = JSON.parse(streams.stdout.text);
  assert.equal(code, 1, 'the run fails when a rule could not be verified');
  assert.equal(report.summary.verdict, 'fail', 'the verdict says so, not only the exit code');
  assert.equal(report.policy.requireVerified, true, 'the policy records the flag that decided it');
  assert.equal(report.summary.skip, 1);
});

test('--require-verified is a no-op when every rule was verified (0023)', async (t) => {
  const dir = scratch(t);
  writeFileSync(join(dir, 'package.json'), '{"dependencies":{"react":"18.3.1"}}');
  writeFileSync(
    join(dir, 'pnpm-lock.yaml'),
    [
      "lockfileVersion: '9.0'",
      '',
      'importers:',
      '',
      '  .:',
      '    dependencies:',
      '      react:',
      '        specifier: 18.3.1',
      '        version: 18.3.1',
      '',
    ].join('\n'),
  );

  const streams = io(dir, { root: dir });
  const code = await run(
    ['scan', '--scope', 'repo', '--only', 'exact-versions', '--require-verified'],
    streams,
  );

  assert.equal(code, 0, 'nothing unverified means nothing to refuse');
  assert.match(streams.stdout.text, /PASS/);
});

test('migrate refuses outside git with exit 3, because it decided not to act', async (t) => {
  const dir = scratch(t);
  const streams = io(dir);
  const code = await run(['migrate'], streams);

  assert.equal(code, 3, 'understood and refused, not unanswerable');
  assert.ok(streams.stderr.text.includes('git'));
});

test('migrate --apply refuses when the pnpm lockfile is absent', async (t) => {
  const dir = scratch(t);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'fixture' }));
  writeFileSync(join(dir, 'package-lock.json'), '{}');

  const streams = io(dir, { root: dir });
  const code = await run(['migrate', '--apply'], streams);

  assert.equal(code, 3, 'a precondition refusal is not an unanswerable question');
  assert.ok(streams.stderr.text.includes('pnpm-lock.yaml'));
});

test('migrate --apply removes the foreign lockfile on a clean feature branch', async (t) => {
  const dir = scratch(t);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'fixture' }));
  writeFileSync(join(dir, 'package-lock.json'), '{}');
  writeFileSync(join(dir, 'pnpm-lock.yaml'), 'lockfileVersion: 9\n');

  const streams = io(dir, { root: dir });
  const code = await run(['migrate', '--apply'], streams);

  assert.equal(code, 0);
  assert.equal(existsSync(join(dir, 'package-lock.json')), false, 'the foreign lockfile is gone');
  assert.equal(existsSync(join(dir, 'pnpm-lock.yaml')), true, 'the pnpm lockfile survives');
  assert.ok(streams.stdout.text.includes('step 4 complete'));
});

test('scan --scope repo keeps every machine fact out of the contract and says what it did not verify', async (t) => {
  const dir = scratch(t);
  const streams = io(dir);
  const code = await run(['scan', '--scope', 'repo', '--format', 'json'], streams);

  const report = JSON.parse(streams.stdout.text);
  const pin = report.findings.find((finding) => finding.rule === 'package-manager-pin');
  const quarantine = report.findings.find((finding) => finding.rule === 'quarantine');

  assert.equal(code, 1, 'the missing lockfile still fails the repo gate');
  assert.equal(pin.status, 'skip');
  assert.equal(pin.code, 'no-pnpm');
  assert.match(pin.message, /machine is out of scope/);
  assert.match(pin.message, /pin was not compared with the pnpm that answers/);
  assert.match(pin.message, /--scope all/);

  assert.equal(quarantine.status, 'skip');
  assert.match(quarantine.message, /^skipped: /);
  assert.match(quarantine.message, /quarantine was not verified/);
  assert.match(quarantine.message, /--scope all/);
});

/**
 * #334: `--scope machine` never asks for the repository, so a rule there has no facts by contract, not
 * because the directory is outside one. A user who reads "no repository was resolved" from inside a
 * repository moves directories to fix a flag they already typed.
 */
test('scan --scope machine names the exclusion instead of reporting an absent repository', async (t) => {
  const dir = scratch(t);
  writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'fixture' }));
  writeFileSync(join(dir, 'pnpm-lock.yaml'), 'lockfileVersion: 9\n');

  // The same directory is inside a repository: the repo-scope run resolves it and excludes the machine.
  const repoSide = io(dir, { root: dir });
  await run(['scan', '--scope', 'repo', '--format', 'json'], repoSide);
  assert.equal(JSON.parse(repoSide.stdout.text).provenance.machine, 'excluded');

  const streams = io(dir, { root: dir });
  const code = await run(['scan', '--scope', 'machine', '--format', 'json'], streams);
  const report = JSON.parse(streams.stdout.text);

  const needing = report.findings.filter(
    (finding) =>
      finding.status === 'skip' && (finding.code === 'no-repo' || finding.code === 'no-repo-root'),
  );

  assert.equal(code, 0, 'nothing fails under --scope machine here');
  assert.equal(
    report.provenance.quarantine,
    'not verified (repository excluded)',
    'the same document already knows the repository was excluded, not absent',
  );
  assert.equal(
    needing.length,
    11,
    'every rule that needs the repository facts states why it has none',
  );

  for (const finding of needing) {
    assert.match(
      finding.message,
      /^skipped: the repository was excluded by --scope machine(, so |$)/,
      `${finding.rule} claims an absent repository instead of naming the exclusion: ${finding.message}`,
    );
  }

  // The decision: the message changes, the codes do not — a caller that passed the flag holds it.
  assert.equal(needing.filter((finding) => finding.code === 'no-repo').length, 9);
  assert.equal(needing.filter((finding) => finding.code === 'no-repo-root').length, 2);
});

test('a directory that is not a repository keeps its own reasons and names no exclusion', async (t) => {
  const dir = scratch(t);
  const streams = io(dir);
  await run(['scan', '--scope', 'repo', '--format', 'json'], streams);
  const report = JSON.parse(streams.stdout.text);

  assert.equal(
    report.findings.some((finding) => finding.message.includes('--scope machine')),
    false,
    'nothing in a genuine non-repository was excluded by a flag',
  );
  assert.equal(
    report.findings.some(
      (finding) => finding.code === 'no-repo' || finding.code === 'no-repo-root',
    ),
    false,
    'outside git each rule answers for itself (no-git, no-ci), not one absent repository',
  );

  const env = report.findings.find((finding) => finding.rule === 'env-not-tracked');
  assert.equal(env.code, 'no-git');
  assert.equal(env.message, 'skipped: git is not available, so the tracked set is unknown');
});

/** The provenance line as printed: it may wrap, so the assertion joins its continuation line. */
function provenanceOf(text) {
  const lines = text.split('\n');
  const start = lines.findIndex((line) => line.startsWith('provenance'));
  const block = [lines[start]];
  for (const line of lines.slice(start + 1)) {
    if (!line.startsWith('            ')) break;
    block.push(line.trim());
  }
  return block.join(' ');
}

test('the human report states its provenance from the config file, the flag or the default', async (t) => {
  const bare = scratch(t);
  const fromDefault = io(bare);
  await run(['scan', '--scope', 'repo'], fromDefault);
  assert.equal(
    provenanceOf(fromDefault.stdout.text),
    'provenance  preset baseline (default)  ·  quarantine not verified (machine excluded)  ·  machine excluded',
  );

  const configured = scratch(t);
  writeFileSync(join(configured, 'funky-secure.config.json'), JSON.stringify({ preset: 'strict' }));

  const fromConfig = io(configured);
  await run(['scan', '--scope', 'repo'], fromConfig);
  assert.equal(
    provenanceOf(fromConfig.stdout.text),
    'provenance  preset strict (funky-secure.config.json)  ·  quarantine not verified (machine excluded)  ·  machine excluded',
  );

  const fromFlag = io(configured);
  await run(['scan', '--scope', 'repo', '--preset', 'baseline'], fromFlag);
  assert.equal(
    provenanceOf(fromFlag.stdout.text),
    'provenance  preset baseline (--preset)  ·  quarantine not verified (machine excluded)  ·  machine excluded',
  );
});

test('the json report carries the same provenance facts, and only what was measured', async (t) => {
  const declared = scratch(t);
  writeFileSync(join(declared, 'pnpm-workspace.yaml'), 'minimumReleaseAge: 4320\n');
  const statements = io(declared);
  await run(['scan', '--format', 'json'], statements);

  assert.deepEqual(JSON.parse(statements.stdout.text).provenance, {
    preset: 'baseline',
    presetSource: 'default',
    quarantine: 'declared in pnpm-workspace.yaml',
    machine: 'included',
  });

  const undeclared = scratch(t);
  const silent = io(undeclared);
  await run(['scan', '--format', 'json'], silent);

  assert.deepEqual(JSON.parse(silent.stdout.text).provenance, {
    preset: 'baseline',
    presetSource: 'default',
    quarantine: 'not declared in this repository',
    machine: 'included',
  });
});
