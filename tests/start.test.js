import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { run } from '../src/cli.js';
import { ADD_MESSAGE, START_AGAIN_STEP } from '../src/commands/start.js';

/**
 * `start` (record 0003, 11.7): the ordered path from an empty directory to a first scan. One test per
 * state of that path, over real temporary directories and an injected collector, so no git and no
 * pnpm is ever spawned and nothing touches the network.
 */

const INIT_FIXTURES = join(import.meta.dirname, 'fixtures', 'init');

/** @param {import('node:test').TestContext} t */
function scratch(t, fixture = null) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'funky-secure-start-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  if (fixture !== null) cpSync(join(INIT_FIXTURES, fixture), dir, { recursive: true });
  return dir;
}

function patternMatches(pattern, path) {
  const body = pattern.replace(/\/+$/, '');
  if (body === '') return false;
  const target = body.includes('/') ? path : path.slice(path.lastIndexOf('/') + 1);
  const regex = new RegExp(
    `^${body
      .replace(/[.+^${}()|[\]\\]/g, '\\$&')
      .replace(/\*/g, '[^/]*')
      .replace(/\?/g, '[^/]')}$`,
  );
  return regex.test(target);
}

/** The answer `git check-ignore --no-index --stdin -z` gives, resolved from the repository's bytes. */
function ignoredFromGitignore(root, input) {
  let patterns = [];
  try {
    patterns = readFileSync(join(root, '.gitignore'), 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== '' && !line.startsWith('#'));
  } catch {
    patterns = [];
  }

  const ignored = [];
  for (const candidate of String(input ?? '').split('\0').filter((path) => path !== '')) {
    let here = false;
    for (const pattern of patterns) {
      const negated = pattern.startsWith('!');
      if (patternMatches(negated ? pattern.slice(1) : pattern, candidate)) here = !negated;
    }
    if (here) ignored.push(candidate);
  }
  return ignored.map((path) => `${path}\0`).join('');
}

/**
 * A collector for every probe: reads files from disk, answers git from `inGit`, resolves ignore
 * questions from the repository's own `.gitignore`, and answers the pnpm version only when the test
 * asks for one — a repository whose pin can be written is the only state that needs it.
 * @param {{ dir: string, inGit?: boolean, version?: string | null }} options
 */
function fakeCollector({ dir, inGit = true, version = null }) {
  const root = realpathSync(dir);
  const ok = (stdout) => ({ ok: true, code: 0, stdout, stderr: '' });
  const refuse = { ok: true, code: 1, stdout: '', stderr: '' };

  let tracked = [];
  try {
    tracked = readFileSync(join(root, 'tracked.txt'), 'utf8')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line !== '');
  } catch {
    tracked = [];
  }

  return {
    read: async (path) => {
      try {
        return { ok: true, value: await readFile(path, 'utf8') };
      } catch (error) {
        return { ok: false, error };
      }
    },
    git: async (args, options = {}) => {
      if (!inGit) return refuse;
      if (args[0] === 'rev-parse' && args[1] === '--show-toplevel') return ok(`${root}\n`);
      if (args[0] === 'rev-parse' && args[1] === '--abbrev-ref') return ok('main\n');
      if (args[0] === 'ls-files') return ok(tracked.map((path) => `${path}\0`).join(''));
      if (args[0] === 'check-ignore') return ok(ignoredFromGitignore(root, options.input));
      if (args[0] === 'status') {
        // The working-tree state is the fixture's own: the double answers what real git would answer
        // for the files the test placed, because a hard-coded "clean" would hide the case where the
        // block cannot be written over the tree.
        try {
          const stdout = execFileSync('git', args, { cwd: root, encoding: 'utf8' });
          return ok(stdout);
        } catch {
          return refuse;
        }
      }
      return refuse;
    },
    pnpmVersion: async () =>
      version === null
        ? { ok: false, reason: 'not-on-path', installations: [] }
        : {
            ok: true,
            version,
            major: Number(version.split('.')[0]),
            executable: '/tools/pnpm',
            installations: ['/tools/pnpm'],
          },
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
 * Runs the real CLI over one directory, with every probe injected.
 *
 * `root` is the repository the collector answers git for, which is the directory `start` itself is run
 * in unless a test stands below it: the command reads every fact at the repository root and prints the
 * steps for the directory it was asked from (issue 535).
 */
async function start(dir, { root = dir, inGit = true, version = null, argv = ['start'] } = {}) {
  const streams = {
    cwd: dir,
    env: {},
    stdout: capture(),
    stderr: capture(),
    collector: fakeCollector({ dir: root, inGit, version }),
  };
  const code = await run(argv, streams);
  return { code, stdout: streams.stdout.text, stderr: streams.stderr.text };
}

/** The numbered step lines of one rendering, in the order printed. */
function stepLines(text) {
  return text.split('\n').filter((line) => /^ {2}\d+ {2}\S/.test(line));
}

/** The indented lines of the `why this order` block, and nothing after it. */
function whyBlock(text) {
  const lines = text.split('\n');
  const at = lines.indexOf('why this order');
  if (at === -1) return [];

  const block = [];
  for (const line of lines.slice(at + 1)) {
    if (!line.startsWith('  ') || line.trim() === '') break;
    block.push(line);
  }
  return block;
}

/** The printed step numbers, in order: the numbering has to be continuous, with no gaps. */
function stepNumbers(text) {
  return stepLines(text).map((line) => Number(line.trim().split(/\s+/)[0]));
}

/**
 * A repository shaped like the one a framework generator leaves behind (record 0003, L10): a manifest
 * carrying ranges, an app directory, a `.gitignore`, and the lockfile of the manager that generated
 * it. Nothing else — no managed block, no workspace file, no commit of the ignore rules.
 *
 * @param {string} dir
 * @param {{ lockfile: string, ranges?: boolean, committed?: boolean }} options the lockfile the
 *   generating manager wrote, and whether the manifest it wrote carries ranges
 */
function generatedBy(dir, { lockfile, ranges = true, committed = true }) {
  writeManifest(dir, ranges);
  writeFileSync(join(dir, '.gitignore'), 'node_modules\n.next\n');
  mkdirSync(join(dir, 'app'), { recursive: true });
  writeFileSync(join(dir, 'app', 'page.jsx'), 'export default function Page() {\n  return null;\n}\n');
  writeFileSync(join(dir, lockfile), '');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  if (committed) commitAll(dir, 'generated');
}

/**
 * The manifest a framework generator writes, with the ranges it leaves behind — or the exact versions
 * a repository that already pinned its ranges carries.
 *
 * @param {string} dir
 * @param {boolean} ranges
 */
function writeManifest(dir, ranges) {
  const carets = { next: '^15.5.4', react: '^19.2.0', 'react-dom': '^19.2.0' };
  const exact = { next: '15.5.4', react: '19.2.0', 'react-dom': '19.2.0' };
  const manifest = { name: 'app', private: true, dependencies: ranges ? carets : exact };
  writeFileSync(join(dir, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
}

// The identity the suite's other commits use: this machine carries a global hook that refuses any
// other author, and a test that fails on the developer's git config is a test nobody keeps running.
const IDENTITY = [
  '-c',
  'user.email=82458865+MaxGB23@users.noreply.github.com',
  '-c',
  'user.name=MaxGB23',
];

/** Records the working tree, so the next writer lands on a clean one. @param {string} dir */
function commitAll(dir, message) {
  execFileSync('git', ['add', '-A'], { cwd: dir });
  execFileSync('git', [...IDENTITY, 'commit', '-qm', message], { cwd: dir });
}

const SCAN_STEP = 'funky-secure scan --preset starter';
// The branch the plan names, so a reader never has to invent one: `migrate --apply` refuses on the
// default branch, and a step that requires a state has to print how to reach it (0018).
const FEATURE_BRANCH = 'chore/supply-chain-bootstrap';
const BASELINE_COMMIT = 'chore: baseline before funky-secure';
const APPLY_COMMIT = 'chore: apply funky-secure';
const PIN_COMMIT = 'chore: pin the ranges';
const TRACK_COMMIT = 'chore: track the lockfile';
const ADD_STEP = 'pnpm add <your first dependency>';
const ADD_COMMIT_STEP = `git add package.json && git commit -m "${ADD_MESSAGE}"`;
// The one line a path that runs pnpm earns: the condition it answers, named and never probed (0033).
const PNPM_REFERENCE =
  'pnpm does not come with Node; if it is not on your PATH, see https://pnpm.io/installation';

/** The pnpm reference lines of one rendering, exactly as printed, indentation included. */
function referenceLines(text) {
  return text.split('\n').filter((line) => line.trim() === PNPM_REFERENCE);
}

test('a directory that is not a repository stops at the step that asks again', async (t) => {
  const dir = scratch(t);
  const { code, stdout } = await start(dir, { inGit: false });

  assert.equal(code, 0, 'start is guidance: it exits 0 when nothing is in place');
  // No plan, no counts, no commit: R7 declares `outside git, skip`, so W2 is not planned until a
  // repository exists and the dirty-tree question has no git to answer it (0031).
  assert.deepEqual(stepLines(stdout), [
    '  1  git init',
    '  2  pnpm init',
    `  3  ${START_AGAIN_STEP}`,
  ]);
  assert.equal(stdout.includes('init --apply'), false, 'no write plan is asserted from a directory');
  assert.equal(stdout.includes('writes'), false, 'no count is printed that the next run contradicts');
  assert.equal(stdout.includes('git commit'), false, 'no commit step is printed without a plan');
  assert.equal(stdout.includes('scan'), false, 'the first run does not prescribe the last step');
  assert.equal(stdout.includes(dir), false, 'no absolute path reaches the steps');
});

test('a directory with a manifest and no repository is git init, then start again', async (t) => {
  const dir = scratch(t);
  writeFileSync(
    join(dir, 'package.json'),
    `${JSON.stringify({ name: 'probe', private: true, dependencies: { 'is-number': '^7.0.0' } }, null, 2)}\n`,
  );
  const { code, stdout } = await start(dir, { inGit: false });

  assert.equal(code, 0);
  assert.deepEqual(stepLines(stdout), ['  1  git init', `  2  ${START_AGAIN_STEP}`]);
  assert.equal(stdout.includes('pnpm init'), false, 'the manifest is already there');
});

test('a directory that runs pnpm names where pnpm comes from, in one line and not a command', async (t) => {
  // Record 0033: `pnpm init` is the first step a new user meets, pnpm does not ship with Node, and the
  // one command that would produce it is an installation this tool will not choose for the reader. So
  // the list is followed by a reference and never by an install command (0018, narrowed here).
  const dir = scratch(t);
  const { code, stdout } = await start(dir, { inGit: false });

  assert.equal(code, 0);
  assert.deepEqual(referenceLines(stdout), [`  ${PNPM_REFERENCE}`], 'one line, indented like every other one');
  const lines = stdout.split('\n');
  const reference = lines.indexOf(`  ${PNPM_REFERENCE}`);
  const lastStep = lines.indexOf(`  3  ${START_AGAIN_STEP}`);
  assert.ok(lastStep < reference, 'the line follows the numbered list it is a footnote to');
  assert.ok(
    reference < lines.findIndex((line) => line.includes('the plan is derived from a repository')),
    'and precedes the reason the path stops here',
  );
  for (const command of ['npm install', 'corepack', 'curl', 'npm i ', 'brew install']) {
    assert.equal(stdout.includes(command), false, `no install command is printed: ${command}`);
  }
});

test('the pnpm reference is a function of the printed steps, never of the machine', async (t) => {
  // A `pnpm --version` probe would make these bytes depend on the reader's PATH, and would tell a
  // reader whose pnpm comes from a version manager that they have none. The condition is the step list
  // (0033), so a collector that answers with a pnpm and one that answers with none print the same bytes.
  const withPnpm = await start(scratch(t), { inGit: false, version: '12.3.4' });
  const withoutPnpm = await start(scratch(t), { inGit: false });

  assert.equal(withPnpm.stdout, withoutPnpm.stdout, 'the reported version changes nothing');
  assert.deepEqual(referenceLines(withPnpm.stdout), [`  ${PNPM_REFERENCE}`]);
});

test('a repository at the start prints the reference between its list and why this order', async (t) => {
  const dir = scratch(t);
  const { code, stdout } = await start(dir);

  assert.equal(code, 0);
  assert.equal(stepLines(stdout).some((line) => line.trim().startsWith('1  pnpm init')), true);
  assert.deepEqual(referenceLines(stdout), [`  ${PNPM_REFERENCE}`]);
  const lines = stdout.split('\n');
  assert.ok(
    lines.indexOf(`  ${PNPM_REFERENCE}`) > lines.indexOf(`  7  ${SCAN_STEP}`),
    'it follows the whole numbered list, the scan included',
  );
  assert.ok(
    lines.indexOf(`  ${PNPM_REFERENCE}`) < lines.indexOf('why this order'),
    'and it is read before the order is explained',
  );
});

test('a path with no pnpm step prints no reference line', async (t) => {
  // Writes waiting, a lockfile already present and nothing to pin: every printed step is funky-secure's
  // own, so the reference would argue for a step the reader does not have.
  const dir = scratch(t, 'below-policy');
  const { code, stdout } = await start(dir);

  assert.equal(code, 0);
  assert.notEqual(stepLines(stdout).length, 0, 'a numbered list is printed');
  assert.deepEqual(referenceLines(stdout), [], 'and it carries no reference');
  assert.equal(stdout.includes('pnpm.io'), false, 'no installation is named where no pnpm step prints');
});

test('a repository past the start prints no reference line', async (t) => {
  const dir = scratch(t, 'at-policy');
  const { code, stdout } = await start(dir);

  assert.equal(code, 0);
  assert.deepEqual(stepLines(stdout), [], 'the single line carries no list');
  assert.deepEqual(referenceLines(stdout), [], 'and therefore no reference either');
  assert.equal(stdout.includes('pnpm.io'), false);
});

test('a repository without a manifest starts at pnpm init', async (t) => {
  const dir = scratch(t);
  const { code, stdout } = await start(dir);

  assert.equal(code, 0);
  assert.deepEqual(stepLines(stdout), [
    '  1  pnpm init',
    '  2  funky-secure init --apply  plan the 2 writes',
    `  3  git add pnpm-workspace.yaml .gitignore && git commit -m "${APPLY_COMMIT}"`,
    `  4  ${ADD_STEP}`,
    `  5  ${ADD_COMMIT_STEP}`,
    `  6  git add pnpm-lock.yaml && git commit -m "${TRACK_COMMIT}"`,
    `  7  ${SCAN_STEP}`,
  ]);
  assert.equal(stdout.includes('git init'), false, 'it is already a repository');
});

test('a repository with a plan to write names init --apply and how many writes', async (t) => {
  const dir = scratch(t, 'below-policy');
  const { code, stdout } = await start(dir);

  assert.equal(code, 0);
  assert.deepEqual(stepLines(stdout), [
    '  1  funky-secure init --apply  plan the 2 writes',
    `  2  git add pnpm-workspace.yaml .gitignore && git commit -m "${APPLY_COMMIT}"`,
    `  3  ${SCAN_STEP}`,
  ]);
  assert.equal(stdout.includes(ADD_STEP), false, 'the lockfile is committed');
});

test('the add commit says what it does when the add wrote nothing (#139)', async (t) => {
  // The dependency is a placeholder, so the plan cannot know whether `pnpm add` rewrote the manifest.
  // When it did not, the commit stages nothing and exits 1; the plan says so under the step instead of
  // promising a tree state it cannot see (11.7).
  const dir = scratch(t, 'at-policy');
  unlinkSync(join(dir, 'pnpm-lock.yaml'));
  const { stdout } = await start(dir);
  const lines = stdout.split('\n');
  const at = lines.findIndex((line) => line.includes(ADD_COMMIT_STEP));

  assert.ok(at > 0, 'the add commit printed');
  assert.equal(
    lines[at + 1],
    '     if the manifest already declares the package, this commit has nothing to do and exits 1',
    'the consequence follows the step, unnumbered',
  );
});

test('a repository missing only the lockfile starts at the first dependency', async (t) => {
  // Issue 131, the second half: the add rewrites `package.json`, and the closing commit stages only the
  // lockfile, so the path used to end with ` M package.json` in the tree it called closed. The add has
  // a commit of its own, and there is no range to clear here, so the closing commit still stages the
  // lockfile and nothing else (11.7 rows 13 and 14).
  const dir = scratch(t, 'at-policy');
  unlinkSync(join(dir, 'pnpm-lock.yaml'));
  const { code, stdout } = await start(dir);

  assert.equal(code, 0);
  assert.deepEqual(stepLines(stdout), [
    `  1  ${ADD_STEP}`,
    `  2  ${ADD_COMMIT_STEP}`,
    `  3  git add pnpm-lock.yaml && git commit -m "${TRACK_COMMIT}"`,
    `  4  ${SCAN_STEP}`,
  ]);
  assert.equal(stdout.includes('init --apply'), false, 'nothing is left to write');
  assert.equal(stdout.includes('git init'), false);
  assert.equal(stdout.includes('pnpm init'), false);
  assert.equal(stdout.includes('pin --apply'), false, 'an exact manifest has no range to clear');
  assert.equal(stdout.includes(PIN_COMMIT), false, 'so no pin commit is printed either');
  assert.equal(
    stdout.includes('git add pnpm-lock.yaml package.json'),
    false,
    'the add commit carries the manifest, so the closing commit stages only the lockfile (0016)',
  );
});

test('a manifest with no lockfile commits the add before it is told to pin', async (t) => {
  // Issue 131, the first half, as the field met it: `pnpm add` records the dependency in the manifest
  // and no step committed it, so the very next writer on the path — `pin --apply` — refused the tree
  // the path itself had just made, and the printed plan offered no way out. A step that requires a
  // clean tree prints the command that produces it (0018), so the add gets a commit of its own, exactly
  // where the pin got one (0028, 11.7 row 13).
  const dir = scratch(t);
  writeManifest(dir, true);
  writeFileSync(join(dir, '.gitignore'), 'node_modules\n');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  commitAll(dir, 'scaffold');

  const { code, stdout } = await start(dir);

  assert.equal(code, 0);
  assert.deepEqual(stepLines(stdout), [
    '  1  funky-secure init --apply  plan the 2 writes',
    `  2  git add pnpm-workspace.yaml .gitignore && git commit -m "${APPLY_COMMIT}"`,
    `  3  ${ADD_STEP}`,
    `  4  ${ADD_COMMIT_STEP}`,
    '  5  funky-secure pin --apply  pin the ranges package.json declares',
    '  6  pnpm install --lockfile-only',
    `  7  git add package.json && git commit -m "${PIN_COMMIT}"`,
    `  8  git add pnpm-lock.yaml && git commit -m "${TRACK_COMMIT}"`,
    `  9  ${SCAN_STEP}`,
  ]);
  assert.ok(stdout.indexOf(ADD_STEP) < stdout.indexOf(ADD_MESSAGE), 'the commit follows the add it covers');
  assert.ok(
    stdout.indexOf(ADD_MESSAGE) < stdout.indexOf('pin --apply'),
    'and precedes the writer that refuses a dirty tree',
  );
});

test('the add commit message is one constant, not a literal written twice', async () => {
  // The message belongs to the repository and outlives this tool's output, so it is pinned like the
  // other three: one constant, and the step spelled from it. A second hand-written copy would drift.
  assert.equal(ADD_MESSAGE, 'chore: add the first dependency', 'the message the record names');

  const source = readFileSync(join(import.meta.dirname, '..', 'src', 'commands', 'start.js'), 'utf8');
  assert.equal(
    source.split('chore: add the first dependency').length - 1,
    1,
    'the literal lives once, in the constant the step is spelled from',
  );
});

test('a repository past the start says so in one line and names the scan', async (t) => {
  const dir = scratch(t, 'at-policy');
  const { code, stdout } = await start(dir);

  assert.equal(code, 0);
  assert.deepEqual(stepLines(stdout), [], 'no stale checklist');
  assert.equal(
    stdout
      .split('\n')
      .filter((line) => line.includes('past the start')).length,
    1,
    'exactly one line says where the repository is',
  );
  assert.match(
    stdout,
    /^the repository is past the start; the next step is funky-secure scan --preset starter$/m,
    'the line names the same preset the path ends with',
  );
  assert.equal(
    stdout.includes('why this order'),
    false,
    'no order to explain means no order printed',
  );
});

test('both closing blocks always print: why this order, and what the starter does not run', async (t) => {
  const dir = scratch(t);
  const { stdout } = await start(dir);
  const lines = stdout.split('\n');

  const why = lines.indexOf('why this order');
  assert.notEqual(why, -1, 'the order is explained, not only printed');
  assert.ok(lines[why + 1].startsWith('  ') && lines[why + 1].trim() !== '', 'it carries a line of prose');

  const notRun = lines.findIndex((line) => line.startsWith('not run  '));
  assert.notEqual(notRun, -1, 'the reduced preset is stated');
  const sentence = [lines[notRun]];
  for (const line of lines.slice(notRun + 1)) {
    if (!line.startsWith(' '.repeat(9))) break;
    sentence.push(line);
  }
  assert.equal(
    sentence.map((line) => line.slice(9)).join(' '),
    '7 of 13 rules; off by policy: Environment files, Pinned actions, Bot auto-merge, ' +
      'CI install flags, pull_request_target, Workflow permissions, Workflow run artifact ' +
      'a policy decision, not a skip or a missing rule; --preset strict turns none off by itself; the starter preset asks only the day-zero questions',
    'the same honesty content the report renders, lever included: this command names the preset only in its last step',
  );
});

test('an npm-generated project installs once, and the gate exists before that install', async (t) => {
  // Field report F1: the old order was migrate then init --apply, while migrate prints a human
  // `pnpm install` as its third step and refuses to remove the foreign lockfile until pnpm-lock.yaml
  // exists. So the first resolve of the migration happened before the block that governs it — in every
  // repository arriving from npm or yarn, and never in greenfield. The block has to exist before the
  // install that reads it, and migrate can only run after the install it depends on, so the order is
  // init --apply, install, migrate.
  const dir = scratch(t);
  generatedBy(dir, { lockfile: 'package-lock.json' });
  const { code, stdout } = await start(dir);

  assert.equal(code, 0, 'a second package manager is guidance, not a refusal');
  assert.deepEqual(stepLines(stdout), [
    '  1  funky-secure init --apply  plan the 2 writes',
    `  2  git add pnpm-workspace.yaml .gitignore && git commit -m "${APPLY_COMMIT}"`,
    '  3  pnpm import',
    '  4  funky-secure pin --apply  pin the ranges package.json declares',
    '  5  pnpm install --lockfile-only',
    `  6  git add package.json && git commit -m "${PIN_COMMIT}"`,
    `  7  git switch -c ${FEATURE_BRANCH}`,
    '  8  funky-secure migrate --apply  on a feature branch: it refuses to remove a lockfile on main',
    `  9  git add pnpm-lock.yaml package-lock.json && git commit -m "${TRACK_COMMIT}"`,
    `  10  ${SCAN_STEP}`,
  ]);
  assert.deepEqual(stepNumbers(stdout), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 'the numbering stays continuous');
  // The pin's commit sits where its own state is produced: after the resolve that re-syncs the
  // lockfile `pin` desyncs, and before the branch the migration needs (0028).
  assert.ok(
    stdout.indexOf('pnpm install --lockfile-only') < stdout.indexOf(PIN_COMMIT),
    'the commit follows the resolve it covers',
  );
  assert.ok(
    stdout.indexOf(PIN_COMMIT) < stdout.indexOf('git switch -c'),
    'the tree is clean before the branch and the migration that follow',
  );
  assert.equal(
    stdout.includes('git add pnpm-lock.yaml package.json'),
    false,
    'the closing commit stages no manifest: the pin has a commit of its own (0028)',
  );
  assert.ok(
    stdout.indexOf('init --apply') < stdout.indexOf('pnpm import'),
    'the gate is written before the resolve that reads it',
  );
  assert.ok(
    stdout.indexOf('pnpm import') < stdout.indexOf('migrate'),
    'migrate needs pnpm-lock.yaml, and pnpm-lock.yaml is what the install writes',
  );
  assert.equal(stdout.includes(ADD_STEP), false, 'a migration is not the place to add a dependency');
  assert.equal(
    whyBlock(stdout).filter((line) => line.includes('migrate')).length,
    1,
    'the migration reason appears once, never twice',
  );
});

/**
 * Declares a `packageManager` in the manifest the way a framework generator does (`create-t3-app`
 * writes `npm@11.13.0`), and records the tree so the next writer lands on a clean one.
 * @param {string} dir
 * @param {string} packageManager
 */
function pinManager(dir, packageManager) {
  const path = join(dir, 'package.json');
  const json = JSON.parse(readFileSync(path, 'utf8'));
  json.packageManager = packageManager;
  writeFileSync(path, `${JSON.stringify(json, null, 2)}\n`);
  commitAll(dir, 'pin the manager');
}

test('a foreign pin makes the pnpm steps carry the flag that lets them run, and says why', async (t) => {
  // Field report F3 (issue 111): a `create-t3-app` project declares `packageManager: npm@11.13.0`, and
  // both printed pnpm steps exit 1 with ERR_PNPM_OTHER_PM_EXPECTED under it. The tool never rewrites a
  // declaration a human made, so the step carries the flag that runs pnpm under it instead, and the
  // reason names the declaration (0018).
  const dir = scratch(t);
  generatedBy(dir, { lockfile: 'package-lock.json' });
  pinManager(dir, 'npm@11.13.0');

  const { code, stdout } = await start(dir);

  assert.equal(code, 0, 'a declared foreign manager is guidance, not a refusal');
  assert.deepEqual(stepLines(stdout), [
    '  1  funky-secure init --apply  plan the 2 writes',
    `  2  git add pnpm-workspace.yaml .gitignore && git commit -m "${APPLY_COMMIT}"`,
    '  3  pnpm import --pm-on-fail=ignore',
    '  4  funky-secure pin --apply  pin the ranges package.json declares',
    '  5  pnpm install --lockfile-only --pm-on-fail=ignore',
    `  6  git add package.json && git commit -m "${PIN_COMMIT}"`,
    `  7  git switch -c ${FEATURE_BRANCH}`,
    '  8  funky-secure migrate --apply  on a feature branch: it refuses to remove a lockfile on main',
    `  9  git add pnpm-lock.yaml package-lock.json && git commit -m "${TRACK_COMMIT}"`,
    `  10  ${SCAN_STEP}`,
  ]);
  const explained = whyBlock(stdout).filter((line) => line.includes('--pm-on-fail=ignore'));
  assert.equal(explained.length, 1, 'the flag is explained once, in why this order');
  assert.match(explained[0], /package\.json declares npm@11\.13\.0/);
});

test('a pnpm pin prints no flag, because pnpm is the manager the steps already name', async (t) => {
  const dir = scratch(t);
  generatedBy(dir, { lockfile: 'package-lock.json' });
  pinManager(dir, 'pnpm@12.3.4');

  const { code, stdout } = await start(dir);

  assert.equal(code, 0);
  assert.equal(stdout.includes('--pm-on-fail=ignore'), false, 'the flag never leaks into a pnpm pin');
  const pnpmSteps = stepLines(stdout).filter((line) => line.includes('pnpm '));
  assert.deepEqual(pnpmSteps, ['  3  pnpm import', '  5  pnpm install --lockfile-only']);
});

/**
 * The shapes the enclosing-workspace line was written for (issue 113) and the one it falsified (issue
 * 144).
 *
 * `start` names no ancestor root any more. A project that carries no `pnpm-workspace.yaml` of its own is
 * one whose own plan writes it before any step that writes a lockfile, so that write — not a prediction
 * about pnpm's walk — is what decides where the lockfile lands. `scan`'s lockfile finding reports what
 * is on disk instead.
 *
 * A repository placed where an upward walk would travel, with the workspace files the shape needs
 * written above it. Nothing above the scratch root is written, and the operating system's temporary
 * directory is assumed to carry no `pnpm-workspace.yaml`.
 *
 * @param {import('node:test').TestContext} t
 * @param {{ ancestorAt?: string | null, own?: boolean }} options `ancestorAt` is the depth below the
 *   scratch root that carries the `pnpm-workspace.yaml` — `''` for the scratch root itself, `'work'`
 *   for one level above the project — and `null` for a tree that carries none
 * @returns {{ base: string, root: string }} the scratch root and the repository `start` runs in
 */
function insideATree(t, { ancestorAt = null, own = false } = {}) {
  const base = scratch(t);
  const root = join(base, 'work', 'apps');
  mkdirSync(root, { recursive: true });
  if (ancestorAt !== null) {
    writeFileSync(join(base, ancestorAt, 'pnpm-workspace.yaml'), 'packages:\n  - apps/*\n');
  }
  if (own) writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages:\n  - apps/other\n');
  generatedBy(root, { lockfile: 'pnpm-lock.yaml' });
  return { base, root };
}

test('the canonical path prints no line about an enclosing workspace, because its own plan writes one (issue 144)', async (t) => {
  // Issue 144, measured in two blind field sessions: the line was computed at plan time from a walk
  // that found the enclosing workspace, and step 1 of the same path writes `pnpm-workspace.yaml`, which
  // makes this repository the workspace root. `pnpm add` then wrote this project's lockfile, the commit
  // staged it first try, and the lockfile finding cleared — the line predicted the opposite of what
  // running the path does.
  const { base, root } = insideATree(t, { ancestorAt: '' });
  const { code, stdout } = await start(root);

  assert.equal(code, 0, 'an enclosing workspace is guidance, not a refusal');
  assert.deepEqual(
    stepLines(stdout),
    [
      '  1  funky-secure init --apply  plan the 2 writes',
      `  2  git add pnpm-workspace.yaml .gitignore && git commit -m "${APPLY_COMMIT}"`,
      '  3  pnpm install --lockfile-only',
      '  4  funky-secure pin --apply  pin the ranges package.json declares',
      '  5  pnpm install --lockfile-only',
      `  6  git add package.json && git commit -m "${PIN_COMMIT}"`,
      `  7  git add pnpm-lock.yaml && git commit -m "${TRACK_COMMIT}"`,
      `  8  ${SCAN_STEP}`,
    ],
    'the steps a repository at this state is at do not move',
  );
  assert.equal(stdout.includes('workspace at'), false, 'no ancestor is named');
  assert.equal(stdout.includes('will not clear'), false, 'no resolution is predicted');
  assert.ok(
    stdout.includes(`git add pnpm-workspace.yaml .gitignore && git commit -m "${APPLY_COMMIT}"`),
    'the block this step writes is what the next step stages, so the project becomes the workspace root',
  );
  assert.equal(stdout.includes(base), false, 'no absolute path reaches the output');
  assert.equal(stdout.includes(root), false, 'no absolute path reaches the output');
});

test('a project that carries its own workspace file prints no line', async (t) => {
  const { base, root } = insideATree(t, { ancestorAt: '', own: true });
  const { code, stdout } = await start(root);

  assert.equal(code, 0);
  assert.equal(stdout.includes('workspace at'), false, 'no ancestor is named');
  assert.equal(stdout.includes(base), false, 'no absolute path reaches the output');
});

test('a project with no workspace above it prints no line', async (t) => {
  const { root } = insideATree(t);
  const { code, stdout } = await start(root);

  assert.equal(code, 0);
  assert.equal(stdout.includes('workspace at'), false);
});

test('an ancestor workspace makes no difference to the path at all', async (t) => {
  // The read above the repository root went with the line it fed: the two shapes that never printed the
  // line and the shape that used to print it now render the same bytes, so nothing the path prints
  // depends on a fact `init --apply` is about to change (issue 144).
  const own = await start(insideATree(t, { ancestorAt: '', own: true }).root);
  const none = await start(insideATree(t).root);
  const ancestor = await start(insideATree(t, { ancestorAt: '' }).root);

  assert.equal(
    own.stdout,
    none.stdout,
    'a root with its own workspace file renders like one with no workspace above it',
  );
  assert.equal(
    ancestor.stdout,
    none.stdout,
    'an ancestor adds no line, no step and no reason, because the path writes the file that decides it',
  );
});

test('an uncommitted repository is told to commit before it is told to apply', async (t) => {
  // Remediation conformance sweep, the worst of the three: the canonical first-run path could not be
  // completed. `start` printed `init --apply` as step 1, and `init --apply` refuses to write over
  // uncommitted changes — which is the state of every freshly generated project, where nothing has been
  // committed yet. The sequence has to name the commit, or its first step cannot run.
  const dir = scratch(t);
  generatedBy(dir, { lockfile: 'pnpm-lock.yaml', committed: false });
  const { code, stdout } = await start(dir);

  assert.equal(code, 0);
  assert.deepEqual(stepLines(stdout), [
    `  1  git add -A && git commit -m "${BASELINE_COMMIT}"`,
    '  2  funky-secure init --apply  plan the 2 writes',
    `  3  git add pnpm-workspace.yaml .gitignore && git commit -m "${APPLY_COMMIT}"`,
    '  4  pnpm install --lockfile-only',
    '  5  funky-secure pin --apply  pin the ranges package.json declares',
    '  6  pnpm install --lockfile-only',
    `  7  git add package.json && git commit -m "${PIN_COMMIT}"`,
    `  8  git add pnpm-lock.yaml && git commit -m "${TRACK_COMMIT}"`,
    `  9  ${SCAN_STEP}`,
  ]);
  assert.ok(
    stdout.indexOf('git commit') < stdout.indexOf('init --apply'),
    'the tree is committed before the block is written over it',
  );
});

test('a clean tree commits after the writes, because the writes are what dirty it', async (t) => {
  // The other half of the commit rule: `init --apply` refuses a tree carrying someone else's work, and
  // it makes exactly that state itself. Without the step after it, the next writer — `pin` — refuses,
  // which is the friction a create-next-app run reported (0015).
  const dir = scratch(t);
  generatedBy(dir, { lockfile: 'pnpm-lock.yaml' });
  const { stdout } = await start(dir);

  assert.ok(stdout.includes('git commit'), 'the writes dirty the tree, so a commit step is due');
  assert.ok(
    stdout.indexOf('init --apply') < stdout.indexOf('git commit'),
    'the commit follows the writes it covers, never precedes them on a clean tree',
  );
});

test('a repository the pin can be written into counts the two writes over its manifest', async (t) => {
  // With a pnpm answering, `init --apply` plans the pin (W3) and the devEngines guard beside it
  // (W3b) over the same file. The count is the plan's item count, so it moves by one, and the commit
  // names `package.json` once because a path is staged once (11.2, 0030).
  const dir = scratch(t);
  generatedBy(dir, { lockfile: 'package-lock.json' });
  const { code, stdout } = await start(dir, { version: '12.3.4' });

  assert.equal(code, 0);
  assert.deepEqual(stepLines(stdout), [
    '  1  funky-secure init --apply  plan the 4 writes',
    `  2  git add package.json pnpm-workspace.yaml .gitignore && git commit -m "${APPLY_COMMIT}"`,
    '  3  pnpm import',
    '  4  funky-secure pin --apply  pin the ranges package.json declares',
    '  5  pnpm install --lockfile-only',
    `  6  git add package.json && git commit -m "${PIN_COMMIT}"`,
    `  7  git switch -c ${FEATURE_BRANCH}`,
    '  8  funky-secure migrate --apply  on a feature branch: it refuses to remove a lockfile on main',
    `  9  git add pnpm-lock.yaml package-lock.json && git commit -m "${TRACK_COMMIT}"`,
    `  10  ${SCAN_STEP}`,
  ]);
  assert.equal(
    stdout.split('package.json pnpm-workspace.yaml .gitignore').length - 1,
    1,
    'two plan items over one file are one path to stage',
  );
});

test('a repository that already carries the pin counts the guard as a write', async (t) => {
  // The repository pinned by an earlier release, which the guard used to leave uncovered: the plan adds
  // one write over the manifest without touching the pin, and the commit names that file once.
  const dir = scratch(t);
  generatedBy(dir, { lockfile: 'pnpm-lock.yaml' });
  const path = join(dir, 'package.json');
  const json = JSON.parse(readFileSync(path, 'utf8'));
  json.packageManager = 'pnpm@12.3.4';
  writeFileSync(path, `${JSON.stringify(json, null, 2)}\n`);
  commitAll(dir, 'pin the manager');

  const { code, stdout } = await start(dir, { version: '12.3.4' });

  assert.equal(code, 0);
  assert.deepEqual(stepLines(stdout), [
    '  1  funky-secure init --apply  plan the 3 writes',
    `  2  git add package.json pnpm-workspace.yaml .gitignore && git commit -m "${APPLY_COMMIT}"`,
    '  3  pnpm install --lockfile-only',
    '  4  funky-secure pin --apply  pin the ranges package.json declares',
    '  5  pnpm install --lockfile-only',
    `  6  git add package.json && git commit -m "${PIN_COMMIT}"`,
    `  7  git add pnpm-lock.yaml && git commit -m "${TRACK_COMMIT}"`,
    `  8  ${SCAN_STEP}`,
  ]);
  assert.equal(
    stdout.split('git add package.json pnpm-workspace.yaml').length - 1,
    1,
    'the guard and the block are three writes over three files, each staged once',
  );
});

test('nothing to pin means no pin commit, and the closing commit stages no manifest', async (t) => {
  // The pin's commit prints only where `pin --apply` prints, because a commit that stages nothing is
  // not a step (0016, 0028). The closing commit keeps naming what it covers: the lockfile the install
  // writes and the foreign one the migration removes — never a manifest, which no step here writes.
  const dir = scratch(t);
  generatedBy(dir, { lockfile: 'package-lock.json', ranges: false });
  const { code, stdout } = await start(dir);

  assert.equal(code, 0);
  assert.deepEqual(stepLines(stdout), [
    '  1  funky-secure init --apply  plan the 2 writes',
    `  2  git add pnpm-workspace.yaml .gitignore && git commit -m "${APPLY_COMMIT}"`,
    '  3  pnpm import',
    `  4  git switch -c ${FEATURE_BRANCH}`,
    '  5  funky-secure migrate --apply  on a feature branch: it refuses to remove a lockfile on main',
    `  6  git add pnpm-lock.yaml package-lock.json && git commit -m "${TRACK_COMMIT}"`,
    `  7  ${SCAN_STEP}`,
  ]);
  assert.equal(stdout.includes('pin --apply'), false, 'there is no range to clear');
  assert.equal(stdout.includes(PIN_COMMIT), false, 'so there is no pin to commit either');
  assert.equal(
    stdout.includes('git add package.json'),
    false,
    'no commit on the path stages the manifest when the pin never ran',
  );
  assert.ok(
    stdout.includes('git add pnpm-lock.yaml package-lock.json'),
    'the closing commit still carries the removal the migration left in the index',
  );
});

test('a pnpm-generated project is told neither to migrate nor to add', async (t) => {
  const dir = scratch(t);
  generatedBy(dir, { lockfile: 'pnpm-lock.yaml' });
  const { code, stdout } = await start(dir);

  assert.equal(code, 0);
  assert.deepEqual(stepLines(stdout), [
    '  1  funky-secure init --apply  plan the 2 writes',
    `  2  git add pnpm-workspace.yaml .gitignore && git commit -m "${APPLY_COMMIT}"`,
    '  3  pnpm install --lockfile-only',
    '  4  funky-secure pin --apply  pin the ranges package.json declares',
    '  5  pnpm install --lockfile-only',
    `  6  git add package.json && git commit -m "${PIN_COMMIT}"`,
    `  7  git add pnpm-lock.yaml && git commit -m "${TRACK_COMMIT}"`,
    `  8  ${SCAN_STEP}`,
  ]);
  assert.deepEqual(stepNumbers(stdout), [1, 2, 3, 4, 5, 6, 7, 8], 'the numbering stays continuous');
  assert.equal(stdout.includes('funky-secure migrate'), false, 'no foreign lockfile to leave behind');
  assert.equal(stdout.includes(ADD_STEP), false, 'the lockfile the generator wrote is the one to keep');
  assert.equal(stdout.includes(ADD_MESSAGE), false, 'no add means no add commit either');
  assert.equal(
    whyBlock(stdout).filter((line) => line.includes('migrate')).length,
    0,
    'no migration means no migration reason',
  );
  assert.equal(
    whyBlock(stdout).filter((line) => line.includes('pin')).length,
    1,
    'the pin step carries its own reason',
  );
});

test('renders the same bytes twice over the same state, in every state', async (t) => {
  const states = [
    ['empty', scratch(t)],
    ['no manifest', scratch(t)],
    ['writes waiting', scratch(t, 'below-policy')],
    ['no lockfile', scratch(t, 'at-policy')],
    ['past the start', scratch(t, 'at-policy')],
  ];
  unlinkSync(join(states[3][1], 'pnpm-lock.yaml'));

  for (const [name, dir] of states) {
    const first = await start(dir, { inGit: name !== 'empty' });
    const second = await start(dir, { inGit: name !== 'empty' });

    assert.equal(first.code, 0, `${name}: exit 0`);
    assert.equal(first.stderr, '', `${name}: nothing on stderr`);
    assert.equal(first.stdout, second.stdout, `${name}: the same bytes on the second run`);
    assert.equal(first.stdout.includes(dir), false, `${name}: no absolute path`);
    assert.doesNotMatch(first.stdout, /\d{4}-\d{2}-\d{2}T/, `${name}: no timestamp`);
  }
});

test('start takes no flag beyond --help, so --preset is a usage error', async (t) => {
  const dir = scratch(t);
  const rejected = await start(dir, { argv: ['start', '--preset', 'starter'] });

  assert.equal(rejected.code, 2, 'a usage error, never a silently ignored argument');
  assert.equal(rejected.stdout, '');
  assert.match(rejected.stderr, /^funky-secure: .*\nreason: /);

  const helped = await start(dir, { argv: ['start', '--help'] });
  assert.equal(helped.code, 0);
  assert.match(helped.stdout, /^usage: funky-secure <command> \[options\]$/m);
});

test('a printed writer earns one line about what to read if it refuses, and no writer earns none', async (t) => {
  const writing = await start(scratch(t));
  const lines = writing.stdout.split('\n');
  const printed = lines.filter((line) => line.includes('if a writer refuses'));

  assert.equal(printed.length, 1, 'one line, never a block');
  assert.equal(
    printed[0],
    '  if a writer refuses, funky-secure explain <rule> names the reason; pass --allow-dirty only when you understand it',
    'the line names what to read and qualifies the escape, because the refusal already names the escape',
  );
  assert.equal(
    lines.filter((line) => line.trim() !== '').at(-1),
    printed[0],
    'it is the last thing printed, after the not run block',
  );

  const past = await start(scratch(t, 'at-policy'));
  assert.equal(
    past.stdout.includes('if a writer refuses'),
    false,
    'a repository with no writer on the list gets no line about refusing one',
  );
});

/** The lockfile a pnpm repository that already resolved its ranges carries. @param {string} dir */
function writePnpmLock(dir) {
  writeFileSync(
    join(dir, 'pnpm-lock.yaml'),
    `lockfileVersion: '9.0'

importers:
  .:
    dependencies:
      next:
        specifier: ^15.5.4
        version: 15.5.4(react@19.2.0)
      react:
        specifier: ^19.2.0
        version: 19.2.0
      react-dom:
        specifier: ^19.2.0
        version: 19.2.0(react@19.2.0)

packages:
  next@15.5.4:
    resolution: {integrity: sha512-abc}
  react@19.2.0:
    resolution: {integrity: sha512-def}
  react-dom@19.2.0:
    resolution: {integrity: sha512-ghi}
`,
  );
}

test('the pin commit carries the lockfile the resolve rewrites when it is already tracked', async (t) => {
  // Field round 4, the pnpm path: `pnpm install --lockfile-only` rewrites the tracked lockfile so its
  // specifiers match the manifest, and the pin's commit staged `package.json` alone. The path ended
  // with ` M pnpm-lock.yaml` — seven specifier lines — in the tree it called closed, and the step that
  // tracks a lockfile prints only for one that is not committed, so no other step covered it.
  const dir = scratch(t);
  writeManifest(dir, true);
  writePnpmLock(dir);
  writeFileSync(join(dir, '.gitignore'), 'node_modules\n');
  writeFileSync(join(dir, 'tracked.txt'), 'package.json\npnpm-lock.yaml\n.gitignore\n');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });

  const { code, stdout } = await start(dir);

  assert.equal(code, 0);
  const steps = stepLines(stdout);
  assert.equal(
    steps.some((line) => line.includes(`git add package.json pnpm-lock.yaml && git commit -m "${PIN_COMMIT}"`)),
    true,
    'the commit that follows the resolve stages both files it changed',
  );
  assert.equal(
    steps.some((line) => line.includes(TRACK_COMMIT)),
    false,
    'a repository that already tracks its lockfile has no tracking step to fall back on',
  );
});

test('the pin commit leaves the lockfile to the step that first records it', async (t) => {
  // The other half of the same rule: when the lockfile is absent or untracked, the tracking step is
  // where it is first recorded, so the pin's commit must not claim it — two steps staging one file is
  // how one of them ends up committing nothing.
  const dir = scratch(t);
  writeManifest(dir, true);
  writeFileSync(join(dir, '.gitignore'), 'node_modules\n');
  writeFileSync(join(dir, 'tracked.txt'), 'package.json\n.gitignore\n');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });

  const { code, stdout } = await start(dir);

  assert.equal(code, 0);
  const steps = stepLines(stdout);
  assert.equal(
    steps.some((line) => line.includes(`git add package.json && git commit -m "${PIN_COMMIT}"`)),
    true,
    'the pin commit stages the manifest alone',
  );
  assert.equal(
    steps.some((line) => line.includes(`git add pnpm-lock.yaml && git commit -m "${TRACK_COMMIT}"`)),
    true,
    'the step that records the lockfile is still printed, and it is the one that owns it',
  );
});

/**
 * The one numbered step whose text matches, and the unnumbered lines printed under it.
 *
 * `stepLines` filters the numbered lines, so it cannot see a note at all: a line printed under the
 * wrong step passes every step assertion in this file. This reads the note the way the renderer prints
 * it — the line immediately after the step, until the next numbered step or the blank line that closes
 * the list.
 *
 * @param {string} text
 * @param {RegExp} pattern
 * @returns {{ step: string, under: string[] }}
 */
function stepAndNote(text, pattern) {
  const lines = text.split('\n');
  const at = lines.findIndex((line) => /^ {2}\d+ {2}\S/.test(line) && pattern.test(line));
  assert.notEqual(at, -1, `no printed step matches ${pattern}`);
  const under = [];
  for (const line of lines.slice(at + 1)) {
    if (!line.startsWith('  ') || line.trim() === '' || /^ {2}\d+ {2}\S/.test(line)) break;
    under.push(line);
  }
  return { step: lines[at], under };
}

/**
 * The judge's shape for issue 519, by default: three importers beside the root, one of them not a
 * workspace member, and one member the lockfile never records.
 *
 * `cli/template/base` is an importer and not a member; `packages/c` is a member and not an importer. A
 * note that named membership would be wrong in both directions, which is the defect #331 removed from
 * `pin`'s own sentence.
 *
 * A recorded importer declares a range and an unrecorded member declares none, so the note names a
 * member only for the range it carries (review R2-001, R4-001).
 *
 * @param {string} dir
 * @param {string[]} [importers] the lockfile's importers beside the root, in the order it records them
 */
function workspaceImporters(dir, importers = ['packages/a', 'packages/b', 'cli/template/base']) {
  writeManifest(dir, true);
  writeFileSync(join(dir, '.gitignore'), 'node_modules\n');
  writeFileSync(
    join(dir, 'pnpm-workspace.yaml'),
    'packages:\n  - packages/a\n  - packages/b\n  - packages/c\n',
  );
  const importer = (name) =>
    `  ${name}:\n    dependencies:\n      left-pad:\n        specifier: ^1.3.0\n        version: 1.3.0\n`;
  writeFileSync(
    join(dir, 'pnpm-lock.yaml'),
    `lockfileVersion: '9.0'

importers:
  .:
    dependencies:
      next:
        specifier: ^15.5.4
        version: 15.5.4
      react:
        specifier: ^19.2.0
        version: 19.2.0
      react-dom:
        specifier: ^19.2.0
        version: 19.2.0
${importers.map(importer).join('')}
packages:
  left-pad@1.3.0:
    resolution: {integrity: sha512-abc}
`,
  );
  for (const member of ['packages/a', 'packages/b', 'packages/c', 'cli/template/base']) {
    mkdirSync(join(dir, member), { recursive: true });
    const dependencies = importers.includes(member) ? { 'left-pad': '^1.3.0' } : {};
    writeFileSync(join(dir, member, 'package.json'), `${JSON.stringify({ name: member, dependencies }, null, 2)}\n`);
  }
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  commitAll(dir, 'workspace');
}

/**
 * The importers one `pin --root-only` run names as not pinned, in the order it prints them. The narrow
 * scope is the one that still prints the sentence: at the default scope `pin` writes those manifests, so
 * its output names them as written files and not under `not pinned`.
 * @param {string} text
 */
function importersNamedByPin(text) {
  const line = text.split('\n').find((candidate) => candidate.includes('not pinned ('));
  assert.ok(line, 'pin names the importers it does not write');
  return /not pinned \((.+)\): pin writes the root importer only/.exec(line)[1].split(', ');
}

test('a lockfile with importers beyond the root names them under the pin step (issue 519)', async (t) => {
  // The plan read the lockfile's presence and nothing inside it, so a workspace got the single-package
  // plan and met `pin`'s own `not pinned` sentence at the end: told the path was complete when it was
  // not. The note names the same set `pin` names, because both read the lockfile's importer keys — the
  // workspace's members are a different set, and `cli/template/base` is the case that separates them.
  const dir = scratch(t);
  workspaceImporters(dir);

  const { code, stdout } = await start(dir);
  assert.equal(code, 0);

  const pin = stepAndNote(stdout, /pin --apply/);
  assert.equal(
    pin.step,
    '  4  funky-secure pin --apply  pin the ranges package.json declares',
    'the step description carries no scope: the default reaches every importer',
  );
  assert.deepEqual(
    pin.under,
    ['     pin writes the lockfile importers packages/a, packages/b and cli/template/base'],
    'the note names the importers the next step writes',
  );
  assert.doesNotMatch(
    pin.under[0],
    /\d/,
    'the note names importers and counts nothing: how many ranges the write finds is the lockfile\'s fact (#473)',
  );
  assert.equal(
    pin.under[0].includes('packages/c'),
    false,
    'a member the lockfile does not record and that declares no range is not named: the resolve cannot make it pinnable',
  );
  assert.equal(
    pin.under[0].includes('cli/template/base'),
    true,
    'and an importer that is not a member is named, because the note reads what pin writes, not membership',
  );

  const narrowed = await start(dir, { argv: ['pin', '--root-only'] });
  assert.equal(narrowed.code, 0, 'the narrower scope answers the same repository');
  const named = /pin writes the lockfile importers? (.+)$/.exec(pin.under[0]);
  assert.ok(named, 'the note names the importers the next step writes');
  assert.deepEqual(
    named[1].split(/, | and /),
    importersNamedByPin(narrowed.stdout),
    'the names agree by measurement: both sentences read the lockfile\'s importer keys',
  );

  const pinned = await start(dir, { argv: ['pin'] });
  assert.equal(pinned.code, 0, 'the default scope leaves no importer unpinned');
  assert.equal(/not pinned \(/.test(pinned.stdout), false);
});

test('a single-package repository prints the pin step exactly as before', async (t) => {
  // No lockfile at all, so there is nothing beyond the root to name (11.7 row 8's condition). The
  // eight `stepLines` assertions this file already carries pin the string; this reads the line under
  // the step, which they cannot see.
  const dir = scratch(t);
  writeManifest(dir, true);
  writeFileSync(join(dir, '.gitignore'), 'node_modules\n');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  commitAll(dir, 'scaffold');

  const { code, stdout } = await start(dir);
  assert.equal(code, 0);

  const pin = stepAndNote(stdout, /pin --apply/);
  assert.equal(
    pin.step,
    '  5  funky-secure pin --apply  pin the ranges package.json declares',
    'the description gains no scope where there is no importer beyond the root',
  );
  assert.deepEqual(pin.under, [], 'and no note is printed under it');
  assert.equal(stdout.includes('at the root importer'), false);
  assert.equal(stdout.includes('not written by it'), false);
});

test('a lockfile that records only the root importer prints no note', async (t) => {
  // The other half of the condition: a lockfile that is present and readable, with one importer. The
  // note would be false here, and a reader would be told about a limit this repository never meets.
  const dir = scratch(t);
  writeManifest(dir, true);
  writePnpmLock(dir);
  writeFileSync(join(dir, '.gitignore'), 'node_modules\n');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  commitAll(dir, 'scaffold');

  const { code, stdout } = await start(dir);
  assert.equal(code, 0);

  const pin = stepAndNote(stdout, /pin --apply/);
  assert.equal(pin.step, '  4  funky-secure pin --apply  pin the ranges package.json declares');
  assert.deepEqual(pin.under, [], 'one importer, the root, is what `pin` writes');
  assert.equal(stdout.includes('not written by it'), false);
});

test('one importer beyond the root is named in the singular', async (t) => {
  // The condition has a boundary: the smallest set that satisfies it is one importer, and a sentence
  // built for a list would print `importer ... are` there. The two members the workspace declares and
  // this lockfile never records declare no range, so the resolve cannot make them pinnable either.
  const dir = scratch(t);
  workspaceImporters(dir, ['cli/template/base']);

  const { code, stdout } = await start(dir);
  assert.equal(code, 0);

  const pin = stepAndNote(stdout, /pin --apply/);
  assert.deepEqual(
    pin.under,
    ['     pin writes the lockfile importer cli/template/base'],
  );
  assert.equal(stdout.includes('importers cli/template/base are'), false, 'one importer is not a list');
});

/**
 * A repository whose plan is derived at its root and printed from a member of it — the shape issue 535
 * is about. `start` reads the root, so the plan describes the root's project, and the reader stands in
 * `apps/web`.
 *
 * The member carries a tracked, committed manifest of its own, which is what makes it its own pnpm
 * project for the nearest-manifest-at-or-above rule: a step that stages a bare `package.json` from there
 * stages the member, and one that runs `pnpm add` there writes the member's manifest.
 *
 * @param {import('node:test').TestContext} t
 * @returns {{ root: string, member: string }}
 */
function workspacePrintedFromMember(t) {
  const root = scratch(t);
  const member = join(root, 'apps', 'web');
  mkdirSync(member, { recursive: true });
  writeFileSync(
    join(root, 'package.json'),
    `${JSON.stringify(
      {
        name: 'app',
        private: true,
        packageManager: 'pnpm@12.3.4',
        dependencies: { next: '^15.5.4', react: '^19.2.0' },
      },
      null,
      2,
    )}\n`,
  );
  writeFileSync(join(member, 'package.json'), `${JSON.stringify({ name: 'web', private: true }, null, 2)}\n`);
  writeFileSync(join(root, 'tracked.txt'), 'package.json\napps/web/package.json\n');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root });
  commitAll(root, 'scaffold');
  return { root, member };
}

/** The one file a printed commit stages, relative to the directory it is pasted in. */
const PINNED_FILES = {
  [APPLY_COMMIT]: ['.gitignore', 'package.json', 'pnpm-workspace.yaml'],
  [ADD_MESSAGE]: ['package.json'],
  [PIN_COMMIT]: ['package.json'],
  [TRACK_COMMIT]: ['pnpm-lock.yaml'],
};

test('a plan printed below the root is pasted there: git resolves every path and pnpm writes the root (issue 535)', async (t) => {
  // Issue 535: `start` reads the repository root, and steps 3, 5 and 8 of the plan printed bare paths
  // and bare pnpm commands. Run from `apps/web`, `git add package.json` exits `0` and commits the
  // member while the root manifest stays modified, and `pnpm add` writes the member's manifest — so the
  // path handed the reader a tree the next writer refuses. Every path is now spelled against the
  // directory the step is pasted in, and every pnpm step names the project the plan is about.
  const { root, member } = workspacePrintedFromMember(t);

  const atRoot = await start(root, { version: '12.3.4' });
  assert.equal(atRoot.code, 0);
  assert.deepEqual(
    stepLines(atRoot.stdout).filter((line) => line.includes('..')),
    [],
    'at the root no step names a path outside the repository (issue 210)',
  );
  assert.equal(atRoot.stdout.includes(' -C '), false, 'and no pnpm step names a project it already acts on');

  const below = await start(member, { root, version: '12.3.4' });
  assert.equal(below.code, 0);
  assert.deepEqual(stepLines(below.stdout), [
    '  1  funky-secure init --apply  plan the 3 writes',
    `  2  git add ../../package.json ../../pnpm-workspace.yaml ../../.gitignore && git commit -m "${APPLY_COMMIT}"`,
    '  3  pnpm -C ../.. add <your first dependency>',
    `  4  git add ../../package.json && git commit -m "${ADD_MESSAGE}"`,
    '  5  funky-secure pin --apply  pin the ranges package.json declares',
    '  6  pnpm -C ../.. install --lockfile-only',
    `  7  git add ../../package.json && git commit -m "${PIN_COMMIT}"`,
    `  8  git add ../../pnpm-lock.yaml && git commit -m "${TRACK_COMMIT}"`,
    `  9  ${SCAN_STEP}`,
  ]);

  // The effect, not the exit code: each printed commit is run from the member, and the commit it
  // creates at the root has to name the file the step before it wrote. A bare `package.json` here
  // stages the member and leaves the root manifest modified, which the last assertion sees.
  const written = (message) => {
    if (message === APPLY_COMMIT) {
      writeFileSync(join(root, 'pnpm-workspace.yaml'), 'minimumReleaseAge: 1440\n');
      writeFileSync(join(root, '.gitignore'), 'node_modules\n');
    }
    const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    if (message === APPLY_COMMIT) manifest.devEngines = { packageManager: { name: 'pnpm', version: '12.3.4', onFail: 'error' } };
    if (message === ADD_MESSAGE) manifest.dependencies['is-odd'] = '3.0.1';
    if (message === PIN_COMMIT) {
      for (const name of Object.keys(manifest.dependencies)) {
        manifest.dependencies[name] = manifest.dependencies[name].replace(/^\^/, '');
      }
    }
    if (message !== TRACK_COMMIT) writeFileSync(join(root, 'package.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    if (message === TRACK_COMMIT) writeFileSync(join(root, 'pnpm-lock.yaml'), "lockfileVersion: '9.0'\n");
  };

  const printed = stepLines(below.stdout).filter((line) => line.includes('git add '));
  assert.equal(printed.length, 4, 'the path has four commits to check');

  for (const line of printed) {
    const [, names, message] = /^ {2}\d+ {2}git add (.+) && git commit -m "(.+)"$/.exec(line);
    written(message);
    execFileSync('git', ['add', ...names.split(' ')], { cwd: member });
    execFileSync('git', [...IDENTITY, 'commit', '-qm', message], { cwd: member });

    const named = execFileSync('git', ['show', '--name-only', '--pretty=format:', '-1'], {
      cwd: root,
      encoding: 'utf8',
    })
      .split('\n')
      .filter((path) => path !== '')
      .sort();
    assert.deepEqual(named, PINNED_FILES[message], `the commit "${message}" records what the step before it wrote`);
  }

  assert.equal(
    execFileSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' }),
    '',
    'the tree the path calls closed is clean at the root, where every step wrote',
  );
});

/**
 * The shape issue 603 measured: a git repository whose root carries no `package.json`, and one project
 * one level down that does. `start` reads the root, so the plan it prints creates the root's workspace
 * and never touches `project/package.json` — not an importer, so never pinned and never scanned, and
 * the closing `scan` prints PASS over a directory the reader meant to audit.
 *
 * @param {import('node:test').TestContext} t
 * @returns {{ root: string, project: string }}
 */
function manifestBelowRoot(t) {
  const root = scratch(t);
  const project = join(root, 'project');
  mkdirSync(project, { recursive: true });
  writeFileSync(
    join(project, 'package.json'),
    `${JSON.stringify({ name: 'project', private: true, dependencies: { 'is-number': '^7.0.0' } }, null, 2)}\n`,
  );
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root });
  commitAll(root, 'scaffold');
  return { root, project };
}

/** The one line the plan owes a reader whose own manifest its workspace does not reach (0043 D3). */
const UNCOVERED_LINE = 'project/package.json is not covered by the workspace this plan creates at the repository root';

test('a plan asked from a directory its workspace does not cover says so in one line (issue 603)', async (t) => {
  // The plan is right about the root and silent about the reader's project: it prints `pnpm -C .. init`
  // first, `init --apply` writes the root's `pnpm-workspace.yaml` and `.gitignore`, and the manifest of
  // the directory it was asked from never becomes an importer. The reader follows a green path over a
  // directory nothing audited. The line is a statement and not a step, so the numbered plan keeps its
  // bytes and its numbering.
  const { root, project } = manifestBelowRoot(t);
  const { code, stdout } = await start(project, { root, version: '12.3.4' });

  assert.equal(code, 0);
  assert.deepEqual(
    stepLines(stdout),
    [
      '  1  pnpm -C .. init',
      '  2  funky-secure init --apply  plan the 2 writes',
      `  3  git add ../pnpm-workspace.yaml ../.gitignore && git commit -m "${APPLY_COMMIT}"`,
      '  4  pnpm -C .. add <your first dependency>',
      `  5  git add ../package.json && git commit -m "${ADD_MESSAGE}"`,
      `  6  git add ../pnpm-lock.yaml && git commit -m "${TRACK_COMMIT}"`,
      `  7  ${SCAN_STEP}`,
    ],
    'nothing else in the plan changes: same steps, same bytes, same order',
  );

  const lines = stdout.split('\n');
  assert.equal(
    lines.filter((line) => line === UNCOVERED_LINE).length,
    1,
    'one line names the directory the plan was asked from, unindented and unnumbered',
  );
  assert.ok(
    lines.indexOf(UNCOVERED_LINE) < lines.findIndex((line) => /^ {2}1 {2}\S/.test(line)),
    'it is read before the numbered steps it is about',
  );
  assert.equal(stdout.includes(root), false, 'the directory is named as the repository names it, never as this machine spells it');
});

test('a project the workspace does not cover is named, and one it does is silent (issue 603)', async (t) => {
  // The condition is coverage and not depth: an existing `pnpm-workspace.yaml` that declares the
  // directory makes it an importer, so `pin` writes it, `exact-versions` scans it and the plan is about
  // the reader's project after all.
  const { root, project } = manifestBelowRoot(t);
  writeFileSync(join(root, 'pnpm-workspace.yaml'), 'packages:\n  - project\n');
  commitAll(root, 'workspace');

  const { code, stdout } = await start(project, { root, version: '12.3.4' });

  assert.equal(code, 0);
  assert.equal(
    stdout.includes('is not covered by the workspace'),
    false,
    'the plan covers the directory it was asked from, so it has nothing to warn about',
  );
  assert.notEqual(stepLines(stdout).length, 0, 'and it still prints a plan');
});

test('a member of a repository whose root carries the manifest is never named (#535, issue 603)', async (t) => {
  // The 0.15.1 round's `apps/web`: the root carries the manifest, so §11.7's "the plan describes the
  // same project" holds and every printed byte stays what it was.
  const { root, member } = workspacePrintedFromMember(t);
  const { code, stdout } = await start(member, { root, version: '12.3.4' });

  assert.equal(code, 0);
  assert.equal(stdout.includes('is not covered by the workspace'), false, 'no line at all');
  assert.match(
    stdout.split('\n')[2],
    /^ {2}1 {2}/,
    'and nothing is inserted between the header and the first numbered step',
  );
});

/** The lockfile a two-manifest workspace has: the root and one member, both with a recorded version. */
const MEMBER_LOCK = `lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      next:
        specifier: ^15.5.4
        version: 15.5.4
  packages/a:
    dependencies:
      left:
        specifier: ^1.3.0
        version: 1.3.0
`;

test('the pin commit stages every manifest the pin step writes', async (t) => {
  // RFC 0045 made the pin step write one manifest per importer, and the commit that produces the clean
  // tree kept staging the root alone: in a workspace with a floating member the path ended with
  // ` M packages/a/package.json` in the tree it calls closed, and the next writer refuses that state.
  // The step now stages the set the next step writes, read from the same fact (review R4-001).
  const dir = scratch(t);
  writeManifest(dir, true);
  writeFileSync(join(dir, 'pnpm-workspace.yaml'), 'packages:\n  - packages/*\n');
  mkdirSync(join(dir, 'packages', 'a'), { recursive: true });
  writeFileSync(
    join(dir, 'packages', 'a', 'package.json'),
    `${JSON.stringify({ name: 'a', private: true, dependencies: { left: '^1.3.0' } }, null, 2)}\n`,
  );
  writeFileSync(join(dir, 'pnpm-lock.yaml'), MEMBER_LOCK);
  writeFileSync(join(dir, '.gitignore'), 'node_modules\n');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });

  const { code, stdout } = await start(dir);

  assert.equal(code, 0);
  const steps = stepLines(stdout);
  assert.equal(
    steps.some((line) => line.includes(`git add package.json packages/a/package.json && git commit -m "${PIN_COMMIT}"`)),
    true,
    'the commit stages the member manifest the pin step writes, beside the root; the lockfile is left to the step that first records it',
  );
  // The note is one unnumbered line under the step, which `stepLines` cannot see by construction: it
  // reads the numbered lines. The set the commit stages and the set the note names are read from the
  // same plan, so both halves are asserted against the whole rendering.
  assert.deepEqual(
    stepAndNote(stdout, /pin --apply/).under,
    ['     pin writes the lockfile importer packages/a'],
    'and the note names it before the step runs, not after',
  );
});

test('the pin note names only the importers pin will write', async (t) => {
  // A lockfile key with no manifest on disk is a state `pin` handles by design: it declares no range,
  // so there is nothing to pin and nothing to report. The note promised the importer anyway — `pin`
  // neither wrote nor reported it — and the same set fed the commit, whose `git add` of a path that
  // does not exist fails. The note and the commit now read the set the plan writes (review R4-002).
  const dir = scratch(t);
  writeManifest(dir, true);
  writeFileSync(
    join(dir, 'pnpm-lock.yaml'),
    `lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      next:
        specifier: ^15.5.4
        version: 15.5.4
  packages/ghost:
    dependencies:
      left:
        specifier: ^1.3.0
        version: 1.3.0
`,
  );
  writeFileSync(join(dir, '.gitignore'), 'node_modules\n');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });

  const { code, stdout } = await start(dir);

  assert.equal(code, 0);
  const steps = stepLines(stdout);
  assert.deepEqual(
    stepAndNote(stdout, /pin --apply/).under,
    [],
    'an importer whose manifest is absent is not something the next step writes',
  );
  assert.equal(
    steps.some((line) => line.includes('packages/ghost/package.json')),
    false,
    'and the commit does not name a path that would make `git add` fail',
  );
  assert.equal(
    steps.some((line) => line.includes('funky-secure pin --apply')),
    true,
    'the pin step still prints: it has the root manifest to write',
  );
});

/** The lockfile of a workspace: the root, and `packages/a` at `left` unless it is null. */
const MEMBER_LOCK_AT = (left) => `lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      next:
        specifier: ^15.5.4
        version: 15.5.4
${left === null ? '' : `  packages/a:
    dependencies:
      left:
        specifier: ${left}
        version: 1.3.0
`}`;

/** The manifest `packages/a` carries, with the specifier the test hands it. */
const memberManifest = (left) =>
  `${JSON.stringify({ name: 'a', private: true, dependencies: { left } }, null, 2)}\n`;

/**
 * The fixture the four findings share: a one-member workspace whose lockfile records `packages/a` at
 * `left`, or only the root when `left` is null — the difference between the write the plan can see and
 * the one the resolve before the pin will make (review R4-001).
 */
function memberWorkspace(dir, left, member) {
  writeManifest(dir, true);
  writeFileSync(join(dir, 'pnpm-workspace.yaml'), 'packages:\n  - packages/*\n');
  mkdirSync(join(dir, 'packages', 'a'), { recursive: true });
  writeFileSync(join(dir, 'packages', 'a', 'package.json'), member);
  writeFileSync(join(dir, 'pnpm-lock.yaml'), MEMBER_LOCK_AT(left));
  writeFileSync(join(dir, '.gitignore'), 'node_modules\n');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: dir });
  commitAll(dir, 'workspace');
}

/** A finding the plan reports and never writes may be named by neither the note nor the commit (R2-001). */
function assertNeitherNamedNorStaged(stdout, finding) {
  assert.deepEqual(stepAndNote(stdout, /pin --apply/).under, [], `not named: ${finding}`);
  assert.equal(
    stepLines(stdout).some((line) => line.includes('packages/a/package.json')),
    false,
    `not staged: ${finding}`,
  );
}

test('a member with nothing to pin is neither named nor staged, so its own work stays out of the commit', async (t) => {
  const dir = scratch(t);
  memberWorkspace(dir, '1.3.0', memberManifest('1.3.0'));
  writeFileSync(join(dir, 'packages', 'a', 'README.md'), 'unrelated work\n');

  const { code, stdout } = await start(dir);
  assert.equal(code, 0);
  // R2-001: an all-exact member is reported and left alone, so naming it promised a write that never ran.
  assertNeitherNamedNorStaged(stdout, 'an all-exact member carries no range to pin');
  const root = `git add package.json && git commit -m "${PIN_COMMIT}"`;
  assert.equal(stdout.includes(root), true, 'the root range keeps both steps it always had');
});

test('a member that holds only catalogue references is neither named nor staged', async (t) => {
  const dir = scratch(t);
  memberWorkspace(dir, 'catalog:', memberManifest('catalog:'));

  const { code, stdout } = await start(dir);
  assert.equal(code, 0);
  // R4-002: the version lives in pnpm-workspace.yaml, so `pin` counts the reference and writes nothing.
  assertNeitherNamedNorStaged(stdout, 'a catalogue reference is not a pin to write');
});

test('a declared member the lockfile does not record is named and staged: the resolve before the pin records it', async (t) => {
  // R4-001: the resolve the path prints before the pin records that importer, so the pin writes this file.
  const dir = scratch(t);
  memberWorkspace(dir, null, memberManifest('^1.3.0'));

  const { code, stdout } = await start(dir);
  assert.equal(code, 0);
  assert.deepEqual(
    stepAndNote(stdout, /pin --apply/).under,
    ['     pin writes the lockfile importer packages/a'],
    'a member whose resolve records a range is named before the step runs',
  );
  const commit = `git add package.json packages/a/package.json && git commit -m "${PIN_COMMIT}"`;
  assert.equal(stdout.includes(commit), true, 'and the commit stages the manifest the grown lockfile makes the pin write');
});

test('a member whose manifest is invalid JSON is neither named nor staged', async (t) => {
  const dir = scratch(t);
  memberWorkspace(dir, '^1.3.0', '{ nope');

  const { code, stdout } = await start(dir);
  assert.equal(code, 0);
  // R2-001: an unparseable manifest is a reason `pin` prints and a write it never builds.
  assertNeitherNamedNorStaged(stdout, 'a manifest the command cannot read is not written');
});
