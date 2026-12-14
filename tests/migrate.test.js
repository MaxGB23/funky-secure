import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';

import { dirname, join } from 'node:path';

import { run } from '../src/cli.js';
// The renderer's reader, owned by the module that owns both shapes (`S2` of
// `odd/tasks/home-path-families.md`, `I-124`): this file held a copy, and a copy is a second rule.
import { HOME_SHAPED } from '../scripts/home-path.js';
// The identity the suite's other commits use: this machine carries a global hook that refuses any
// other author, and a test that fails on the developer's git config is a test nobody keeps running.
const IDENTITY = [
  '-c',
  'user.email=82458865+MaxGB23@users.noreply.github.com',
  '-c',
  'user.name=MaxGB23',
];

/** Every home-shaped segment a line carries, as the module's reader captured it. */
function homeCaptures(line) {
  return [...line.matchAll(HOME_SHAPED)].map((match) => match[1]);
}

/**
 * Asserts that every home-shaped segment in `lines` renders `<user>`, through the reader the module exports.
 * The shape is `HOME_SHAPED` and not `HOME`: a path is asserted through the wide reader that decides what renders,
 * because what these lines are measured for is the redaction and not the gate's refusal (`S2`). The offending
 * segment is withheld from the message on purpose: a red test must not be the capture the gate exists to keep
 * out of the tree.
 * @param {string[]} lines
 * @param {string} where what the lines are, for the failure message
 */
function assertPlaceholdersOnly(lines, where) {
  const captures = lines.flatMap((line) => homeCaptures(line));
  assert.ok(
    captures.length > 0,
    `${where}: no home-shaped segment was printed at all, so this assertion measured nothing`,
  );
  const offending = captures.filter((capture) => capture !== '<user>');
  assert.equal(
    offending.length,
    0,
    `${where}: ${offending.length} of ${captures.length} home-shaped segment(s) rendered something other than <user> (the segment is withheld: a red test is not the capture this rule exists to keep out)`,
  );
}

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), 'funky-secure-migrate-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/**
 * A committed repository and the second spelling of its own directory: `junction` is a junction on
 * win32 and a directory symlink on POSIX, which is the alias a real checkout is reached through.
 * @returns {{ root: string, alias: string }}
 */
function aliasedRepository(t, files) {
  const base = mkdtempSync(join(tmpdir(), 'funky-secure-migrate-alias-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'repo');
  mkdirSync(root);
  for (const [path, text] of Object.entries(files)) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root });
  execFileSync('git', ['add', '-A'], { cwd: root });
  execFileSync('git', [...IDENTITY, 'commit', '-qm', 'fixture'], { cwd: root });
  return { root, alias: join(base, 'alias') };
}

/** A real repository on disk under `root`: `files` is a map of repository-relative path to text. */
function populate(root, files) {
  for (const [path, text] of Object.entries(files)) {
    const target = join(root, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  return root;
}

/** A real repository on disk: `files` is a map of repository-relative path to text. */
function repository(t, files) {
  return populate(scratch(t), files);
}

/**
 * A real repository whose own path is home-shaped by construction: `…/home/you/repo` under a temporary
 * directory. The shape is built, never hoped for — a fixture that only happens to sit under `/tmp` or
 * `/var/folders` states nothing about the account, and asking `substituteHome` whether its own assertion
 * may run let the strong half of this file sleep on two of the three platforms.
 */
function homeRepository(t, files) {
  const base = mkdtempSync(join(tmpdir(), 'funky-secure-migrate-home-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'home', 'you', 'repo');
  mkdirSync(root, { recursive: true });
  return populate(root, files);
}

const PACKAGE_JSON = JSON.stringify({ name: 'fixture', packageManager: 'npm@10.0.0' });

/**
 * The injected collector: reads the real files the test placed, and answers the closed git probes
 * from the test's declared repository state. Nothing is spawned.
 */
function fakeCollector({
  root = null,
  branch = 'feat/work',
  defaultRef = null,
  dirty = [],
  statusCode = 0,
} = {}) {
  const calls = [];
  const answer = (result) => ({ ok: true, code: 0, stdout: '', stderr: '', ...result });

  return {
    calls,
    async read(path) {
      try {
        return { ok: true, value: await readFile(path, 'utf8') };
      } catch (error) {
        return { ok: false, error };
      }
    },
    async git(args, options = {}) {
      // Both halves of the question are recorded: a pathspec is read relative to the directory git
      // runs in, so which root a probe named is as much of its answer as the names it asked about.
      calls.push({ args, cwd: options.cwd });
      const [head, second] = args;
      if (head === 'rev-parse' && second === '--show-toplevel') {
        return root === null
          ? answer({ code: 128, stderr: 'fatal: not a git repository' })
          : answer({ stdout: `${root}\n` });
      }
      if (head === 'rev-parse' && second === '--abbrev-ref') {
        return branch === null ? answer({ code: 128 }) : answer({ stdout: `${branch}\n` });
      }
      if (head === 'ls-files') return answer({ stdout: '' });
      if (head === 'check-ignore') return answer({ code: 1 });
      if (head === 'status') {
        if (statusCode !== 0) return answer({ code: statusCode });
        // A pathspec is what decides which entries git reports, so the fake honours it: a `status`
        // asked about a name that is not the repository-relative one answers nothing, which is what a
        // clean tree looks like (issue 567, the alias below).
        const separator = args.indexOf('--');
        const pathspec = separator === -1 ? null : args.slice(separator + 1);
        const entries = pathspec === null ? dirty : dirty.filter((entry) => pathspec.includes(entry.slice(3)));
        return answer({ stdout: entries.map((entry) => `${entry}\0`).join('') });
      }
      if (head === 'symbolic-ref') {
        return defaultRef === null ? answer({ code: 1 }) : answer({ stdout: `${defaultRef}\n` });
      }
      throw new Error(`unexpected git call: ${args.join(' ')}`);
    },
    async pnpmVersion() {
      return { ok: false, reason: 'not-on-path', installations: [] };
    },
    async pnpmConfig() {
      return { ok: false, reason: 'not-on-path' };
    },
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

/** Runs the CLI command through the public interface and returns the exit code and both streams. */
async function migrate(t, argv, dir, collectorOptions = {}) {
  const stdout = capture();
  const stderr = capture();
  const collector = fakeCollector({ root: dir, ...collectorOptions });
  const code = await run(argv, { cwd: dir, env: {}, stdout, stderr, collector });
  return { code, stdout: stdout.text, stderr: stderr.text, collector };
}

const STEPS = /1\. evidence[\s\S]*2\. report-only[\s\S]*3\. human step[\s\S]*4\. removal[\s\S]*5\. ci follow-up/;

/**
 * The two lines of a refusal (S5): one actionable sentence first, the internal diagnosis after a
 * `reason:` label. Returns them split, and asserts the shape every refusal must have.
 * @param {string} stderr
 * @returns {{ action: string, reason: string }}
 */
function refusal(stderr) {
  const lines = stderr.split('\n');
  assert.match(lines[0], /^funky-secure: \S/);
  assert.match(lines[1], /^reason: /);
  assert.equal(lines[2], '', 'a refusal is exactly two lines');
  return { action: lines[0].slice('funky-secure: '.length), reason: lines[1].slice('reason: '.length) };
}

test('apply on a clean feature branch removes exactly the foreign lockfile', async (t) => {
  const dir = homeRepository(t, {
    'package.json': PACKAGE_JSON,
    'package-lock.json': '{"lockfileVersion": 3}',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
  });

  const result = await migrate(t, ['migrate', '--apply'], dir, { defaultRef: 'origin/main' });

  assert.equal(result.code, 0);
  assert.equal(result.stderr, '');
  assert.match(result.stdout, STEPS);
  assert.match(result.stdout, /4\. removal[\s\S]*would remove\s+package-lock\.json/);
  // The removal line names the file and never the account (10.3), read through the gate's own pattern:
  // every capture of it is `<user>`, which is what survives the middle shortening because the
  // substitution runs first (`S3`). The fixture is home-shaped by construction, so this half runs
  // everywhere and not only where the operating system happened to put the temporary directory.
  const removal = result.stdout.split('\n').find((line) => line.startsWith('remove  '));
  assert.ok(removal, 'the removal line is printed');
  assert.ok(removal.endsWith('package-lock.json'), 'the removal line names the file');
  assertPlaceholdersOnly([removal], 'the removal line');
  assert.deepEqual(readdirSync(dir).sort(), ['package.json', 'pnpm-lock.yaml']);
  const lockfile = await readFile(join(dir, 'pnpm-lock.yaml'), 'utf8');
  assert.equal(lockfile, 'lockfileVersion: 9\n');

  // The dirty check is one `git status` call, limited to the paths about to be removed.
  const status = result.collector.calls.find((call) => call.args[0] === 'status');
  assert.deepEqual(status.args, ['status', '--porcelain', '-z', '--', 'package-lock.json']);
});

test('apply refuses without pnpm-lock.yaml and keeps the only lockfile', async (t) => {
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'package-lock.json': '{"lockfileVersion": 3}',
  });

  const result = await migrate(t, ['migrate', '--apply'], dir, { defaultRef: 'origin/main' });

  assert.equal(result.code, 3);
  const { action, reason } = refusal(result.stderr);
  assert.equal(action, 'create pnpm-lock.yaml first (run pnpm import --pm-on-fail=ignore), then re-run migrate --apply');
  assert.equal(reason, 'refusing to remove package-lock.json: pnpm-lock.yaml is absent (never delete the only lockfile)');
  assert.deepEqual(readdirSync(dir).sort(), ['package-lock.json', 'package.json']);
});

test('the refusal under a foreign pin names a pnpm command that runs', async (t) => {
  // Issue 111: under `packageManager: npm@11.13.0`, every printed pnpm command exited 1 with
  // ERR_PNPM_OTHER_PM_EXPECTED, including this refusal's repair line. The flag is what runs, and the
  // tool never rewrites a declaration a human made.
  const dir = repository(t, {
    'package.json': JSON.stringify({ name: 'fixture', packageManager: 'npm@11.13.0' }),
    'package-lock.json': '{"lockfileVersion": 3}',
  });

  const result = await migrate(t, ['migrate', '--apply'], dir, { defaultRef: 'origin/main' });

  assert.equal(result.code, 3);
  const { action, reason } = refusal(result.stderr);
  assert.equal(
    action,
    'create pnpm-lock.yaml first (run pnpm import --pm-on-fail=ignore), then re-run migrate --apply',
  );
  assert.equal(
    reason,
    'refusing to remove package-lock.json: pnpm-lock.yaml is absent (never delete the only lockfile)',
  );
  assert.match(result.stdout, /3\. human step[\s\S]*pnpm import --pm-on-fail=ignore/);
  assert.ok(
    result.stdout.includes('package.json declares npm@11.13.0'),
    'the plan names the declaration the flag answers',
  );
  assert.deepEqual(readdirSync(dir).sort(), ['package-lock.json', 'package.json']);
});

// PRESERVE: a repository pinned to pnpm keeps its refusal byte for byte; the flag is not a general
// decoration.
test('a pnpm pin keeps the unflagged refusal', async (t) => {
  const dir = repository(t, {
    'package.json': JSON.stringify({ name: 'fixture', packageManager: 'pnpm@12.3.4' }),
    'package-lock.json': '{"lockfileVersion": 3}',
  });

  const result = await migrate(t, ['migrate', '--apply'], dir, { defaultRef: 'origin/main' });

  assert.equal(result.code, 3);
  const { action } = refusal(result.stderr);
  assert.equal(action, 'create pnpm-lock.yaml first (run pnpm import), then re-run migrate --apply');
  assert.equal(result.stdout.includes('--pm-on-fail=ignore'), false);
});

test('apply refuses on the default branch read from origin/HEAD', async (t) => {
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'package-lock.json': '{"lockfileVersion": 3}',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
  });

  const result = await migrate(t, ['migrate', '--apply'], dir, {
    branch: 'main',
    defaultRef: 'origin/main',
  });

  assert.equal(result.code, 3);
  const { action, reason } = refusal(result.stderr);
  assert.equal(
    action,
    'switch to a feature branch (git switch -c chore/supply-chain-bootstrap) and re-run migrate --apply',
  );
  assert.equal(
    reason,
    'refusing to remove package-lock.json: the current branch main is the default branch, read from refs/remotes/origin/HEAD',
  );
  assert.deepEqual(readdirSync(dir).sort(), ['package-lock.json', 'package.json', 'pnpm-lock.yaml']);
});

test('apply without a remote says the main/master check is a fallback', async (t) => {
  for (const branch of ['main', 'master']) {
    const dir = repository(t, {
      'package.json': PACKAGE_JSON,
      'package-lock.json': '{"lockfileVersion": 3}',
      'pnpm-lock.yaml': 'lockfileVersion: 9\n',
    });

    const result = await migrate(t, ['migrate', '--apply'], dir, { branch, defaultRef: null });

    assert.equal(result.code, 3);
    const { action, reason } = refusal(result.stderr);
    assert.equal(
    action,
    'switch to a feature branch (git switch -c chore/supply-chain-bootstrap) and re-run migrate --apply',
  );
    assert.equal(
      reason,
      `refusing to remove package-lock.json: the current branch ${branch} matches the main/master check, which is a fallback because refs/remotes/origin/HEAD could not be read (the repository has no remote)`,
    );
    assert.deepEqual(readdirSync(dir).sort(), ['package-lock.json', 'package.json', 'pnpm-lock.yaml']);
  }
});

test('apply refuses a dirty lockfile path, and --allow-dirty proceeds', async (t) => {
  const files = {
    'package.json': PACKAGE_JSON,
    'package-lock.json': '{"lockfileVersion": 3}',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
  };

  const refusedDir = repository(t, files);
  const refused = await migrate(t, ['migrate', '--apply'], refusedDir, {
    defaultRef: 'origin/main',
    dirty: [' M package-lock.json'],
  });

  assert.equal(refused.code, 3);
  const { action, reason } = refusal(refused.stderr);
  assert.equal(action, 'commit package-lock.json or pass --allow-dirty, then re-run');
  assert.equal(
    reason,
    'refusing to remove package-lock.json: uncommitted changes for package-lock.json (git status --porcelain -z)',
  );
  assert.deepEqual(readdirSync(refusedDir).sort(), ['package-lock.json', 'package.json', 'pnpm-lock.yaml']);

  const allowedDir = repository(t, files);
  const allowed = await migrate(t, ['migrate', '--apply', '--allow-dirty'], allowedDir, {
    defaultRef: 'origin/main',
    dirty: [' M package-lock.json'],
  });

  assert.equal(allowed.code, 0);
  assert.deepEqual(readdirSync(allowedDir).sort(), ['package.json', 'pnpm-lock.yaml']);
  assert.equal(allowed.collector.calls.some((call) => call.args[0] === 'status'), false);
});

// The dirty check asks git in the repository's own coordinate system: the pathspec is the declared
// name and the probe runs from the root git reports, whatever directory the command was asked from
// (issue 567).
test('apply refuses a dirty lockfile when run from a subdirectory', async (t) => {
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'package-lock.json': '{"lockfileVersion": 3}',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
    'packages/app/index.js': '',
  });
  const cwd = join(dir, 'packages', 'app');

  const stdout = capture();
  const stderr = capture();
  const collector = fakeCollector({
    root: dir,
    defaultRef: 'origin/main',
    dirty: ['?? package-lock.json'],
  });
  const code = await run(['migrate', '--apply'], { cwd, env: {}, stdout, stderr, collector });

  assert.equal(code, 3);
  const { action, reason } = refusal(stderr.text);
  assert.equal(action, 'commit package-lock.json or pass --allow-dirty, then re-run');
  assert.equal(
    reason,
    'refusing to remove package-lock.json: uncommitted changes for package-lock.json (git status --porcelain -z)',
  );
  const status = collector.calls.find((call) => call.args[0] === 'status');
  assert.deepEqual(status.args, ['status', '--porcelain', '-z', '--', 'package-lock.json']);
  assert.equal(status.cwd, dir, 'the dirty check runs from the repository root the pathspec is relative to');
  assert.ok(readdirSync(dir).includes('package-lock.json'));
});

test('apply refuses a dirty lockfile reached through an alias of the repository (issue 567)', async (t) => {
  // The defect: the paths handed to `git status` were spelled by subtracting `cwd` from an
  // already-canonical absolute path, so through an alias the pathspec was `../repo/package-lock.json`
  // and the root-relative entry never matched it - a dirty lockfile read as a clean tree, and the
  // removal went ahead.
  //
  // The alias spelling is the `cwd` of `run`, never a child process's working directory: a POSIX
  // `getcwd` resolves the symlink, so a spawned child sees the physical root and the pre-fix code is
  // unasked the question the defect is about. Here the product receives the spelling itself, on every
  // platform, which is the value the arithmetic was wrong about.
  const { root, alias } = aliasedRepository(t, {
    'package.json': PACKAGE_JSON,
    'package-lock.json': '{"lockfileVersion": 3}',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
  });
  try {
    symlinkSync(root, alias, 'junction');
  } catch (error) {
    return t.skip(`this ${process.platform} host refused the directory alias: ${error.code ?? error.message}`);
  }

  // The premise: the two spellings name one directory, and git answers in the root's coordinates.
  writeFileSync(join(root, 'package-lock.json'), '{"lockfileVersion": 2}');
  assert.equal(
    execFileSync('git', ['status', '--porcelain'], { cwd: alias, encoding: 'utf8' }),
    ' M package-lock.json\n',
  );

  const stdout = capture();
  const stderr = capture();
  const collector = fakeCollector({ root, defaultRef: 'origin/main', dirty: [' M package-lock.json'] });
  const result = await run(['migrate', '--apply'], { cwd: alias, env: {}, stdout, stderr, collector });

  assert.equal(result, 3, `a dirty lockfile is a refusal, never a question: ${stdout.text}${stderr.text}`);
  const { action, reason } = refusal(stderr.text);
  assert.equal(action, 'commit package-lock.json or pass --allow-dirty, then re-run');
  assert.equal(
    reason,
    'refusing to remove package-lock.json: uncommitted changes for package-lock.json (git status --porcelain -z)',
  );
  const status = collector.calls.find((call) => call.args[0] === 'status');
  assert.deepEqual(
    status.args,
    ['status', '--porcelain', '-z', '--', 'package-lock.json'],
    'the pathspec is the name the catalog declared, not a spelling of the alias',
  );
  assert.ok(readdirSync(root).includes('package-lock.json'), 'the lockfile is still there');
});

test('apply refuses when git cannot report the working tree status', async (t) => {
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'package-lock.json': '{"lockfileVersion": 3}',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
  });

  const result = await migrate(t, ['migrate', '--apply'], dir, {
    defaultRef: 'origin/main',
    statusCode: 128,
  });

  assert.equal(result.code, 2);
  const { action, reason } = refusal(result.stderr);
  assert.equal(action, 'pass --allow-dirty, or fix git so git status answers, then re-run');
  assert.equal(
    reason,
    'refusing to remove package-lock.json: git could not report the working tree status (git status --porcelain -z failed)',
  );
  assert.deepEqual(readdirSync(dir).sort(), ['package-lock.json', 'package.json', 'pnpm-lock.yaml']);
});

test('an exit code names one thing: 3 is a refusal, 2 is a question git did not answer', async (t) => {
  // Field report F2: `migrate --apply` exited 2 when it refused to delete a foreign lockfile on the
  // default branch, and 2 is documented as "the tool could not answer". A script or an agent branching
  // on the exit code could not tell a policy decision from a crash. The contract now separates them:
  // 1 is a report whose findings crossed the threshold, 2 is a question the tool could not answer, and
  // 3 is a decision not to act — understood, refused, nothing written.
  const files = {
    'package.json': PACKAGE_JSON,
    'package-lock.json': '{"lockfileVersion": 3}',
    'pnpm-lock.yaml': "lockfileVersion: 9\n",
  };

  // Understood: the branch is the default one, so the tool decided not to act.
  const refusedDir = repository(t, files);
  const refused = await migrate(t, ['migrate', '--apply'], refusedDir, {
    branch: 'main',
    defaultRef: 'origin/main',
  });
  assert.equal(refused.code, 3, 'a refusal is a decision, not a failure to answer');
  refusal(refused.stderr);

  // Unanswerable: git was asked for the branch and did not give one, so there was nothing to decide.
  const unansweredDir = repository(t, files);
  const unanswered = await migrate(t, ['migrate', '--apply'], unansweredDir, {
    branch: null,
    defaultRef: 'origin/main',
  });
  assert.equal(unanswered.code, 2, 'a question the tool could not answer stays 2');
  assert.match(unanswered.stderr, /^funky-secure: check out a feature branch/);
  assert.match(unanswered.stderr, /git could not resolve the current branch/);

  // Neither wrote anything: the plan is printed, the removal is not performed.
  for (const dir of [refusedDir, unansweredDir]) {
    assert.deepEqual(
      readdirSync(dir).sort(),
      ['package-lock.json', 'package.json', 'pnpm-lock.yaml'],
      'a refusal leaves every file where it was',
    );
  }
});

test('apply refuses a detached HEAD', async (t) => {
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'package-lock.json': '{"lockfileVersion": 3}',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
  });

  const result = await migrate(t, ['migrate', '--apply'], dir, { branch: 'HEAD', defaultRef: 'origin/main' });

  assert.equal(result.code, 3);
  const { action, reason } = refusal(result.stderr);
  assert.equal(action, 'check out a branch and re-run migrate --apply');
  assert.equal(reason, 'refusing to remove package-lock.json: HEAD is detached');
  assert.deepEqual(readdirSync(dir).sort(), ['package-lock.json', 'package.json', 'pnpm-lock.yaml']);
});

test('migrate refuses outside git and removes nothing', async (t) => {
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'package-lock.json': '{"lockfileVersion": 3}',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
  });

  const result = await migrate(t, ['migrate', '--apply'], dir, { root: null });

  assert.equal(result.code, 3);
  const { action, reason } = refusal(result.stderr);
  assert.equal(action, 'run migrate inside a git worktree');
  assert.equal(
    reason,
    'migrate needs a git repository: step 4 removes a tracked lockfile on a branch, and this directory is not inside one',
  );
  assert.deepEqual(readdirSync(dir).sort(), ['package-lock.json', 'package.json', 'pnpm-lock.yaml']);
});

test('a yarn repository names pnpm import in step 3 and yarn.lock in step 4', async (t) => {
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'yarn.lock': '# yarn lockfile v1\n',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
  });

  const result = await migrate(t, ['migrate', '--apply'], dir, { defaultRef: 'origin/main' });

  assert.equal(result.code, 0);
  assert.match(result.stdout, /3\. human step[\s\S]*pnpm import/);
  assert.match(result.stdout, /4\. removal[\s\S]*yarn\.lock/);
  assert.deepEqual(readdirSync(dir).sort(), ['package.json', 'pnpm-lock.yaml']);
});

test('step 3 says the versions a present lockfile records are pnpm’s to decide, not the foreign pins', async (t) => {
  // Field finding D3: `pnpm import` (pnpm 12.3.4) does not carry the foreign lockfile's versions. A
  // fixture whose manifest ranges `lodash ^4.17.21` against a lockfile pinning `4.17.20` got a
  // `pnpm-lock.yaml` recording `4.18.1` — a version lodash never published, synthesised from the range.
  // The line a reader relies on before step 4 deletes the foreign file therefore says who decides those
  // versions and what must be compared, and never claims the pins survive the import.
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'yarn.lock': '# yarn lockfile v1\n',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
  });

  const result = await migrate(t, ['migrate'], dir, { defaultRef: 'origin/main' });

  assert.match(result.stdout, /3\. human step[\s\S]*pnpm import/);
  assert.ok(
    result.stdout.includes(
      "   pnpm-lock.yaml is present; even after the import, the versions it records are pnpm's to decide, so compare them with yarn.lock before step 4 removes it",
    ),
    'the line names the comparison the reader must make before the foreign file is removed',
  );
  assert.doesNotMatch(
    result.stdout,
    /only the import carries its versions/,
    'the import does not carry the foreign pins (D3: measured on pnpm 12.3.4)',
  );
  assert.doesNotMatch(
    result.stdout,
    /satisfied|nothing to do|step is done/,
    'the plan reports the state, it never claims the step is fulfilled',
  );
});

test('step 3 names the foreign lockfile it reads, the lockfile it writes, and what a re-run replaces', async (t) => {
  // Two readers reach this line. One is migrating for the first time and needs to know the command
  // writes `pnpm-lock.yaml`; the other already has one, and re-running is not a no-op — it rewrites the
  // file from the foreign pins, so a version the manifest resolved since the last import is replaced by
  // the one the foreign lockfile records (measured; docs/validation.md). The line is identical in both
  // states, so it carries both facts, or a `#` comment that hides one is deleted in silence.
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'package-lock.json': '{"lockfileVersion": 3}',
  });

  const result = await migrate(t, ['migrate'], dir, { defaultRef: 'origin/main' });

  assert.equal(result.code, 0);
  const line = result.stdout.split('\n').find((entry) => entry.includes('pnpm import'));
  assert.ok(line, 'step 3 prints the import command');
  assert.match(line, /package-lock\.json/, 'the step still names the foreign lockfile it reads');
  assert.match(line, /writes pnpm-lock\.yaml/, 'the first-run reader learns what the command writes');
  assert.match(
    line,
    /re-run replaces what it recorded/,
    'the re-run reader learns that an existing recording changes',
  );
});

test('step 3 says nothing extra while the lockfile is still owed', async (t) => {
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'yarn.lock': '# yarn lockfile v1\n',
  });

  const result = await migrate(t, ['migrate'], dir, { defaultRef: 'origin/main' });

  assert.match(result.stdout, /3\. human step[\s\S]*pnpm import/);
  assert.doesNotMatch(result.stdout, /pnpm-lock\.yaml is present/);
});

test('a bun-only repository is refused for the missing pnpm lockfile, not removed', async (t) => {
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'bun.lock': 'bun lockfile\n',
  });

  const result = await migrate(t, ['migrate', '--apply'], dir, { defaultRef: 'origin/main' });

  assert.equal(result.code, 3);
  const { action, reason } = refusal(result.stderr);
  assert.equal(action, 'create pnpm-lock.yaml first (run pnpm import --pm-on-fail=ignore), then re-run migrate --apply');
  assert.equal(reason, 'refusing to remove bun.lock: pnpm-lock.yaml is absent (never delete the only lockfile)');
  assert.deepEqual(readdirSync(dir).sort(), ['bun.lock', 'package.json']);
});

test('apply with nothing foreign to remove writes nothing and says so', async (t) => {
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
  });

  const result = await migrate(t, ['migrate', '--apply'], dir, { defaultRef: 'origin/main' });

  assert.equal(result.code, 0);
  assert.ok(result.stdout.includes('nothing to remove'));
  assert.equal(result.collector.calls.some((call) => call.args[0] === 'status'), false);
  assert.deepEqual(readdirSync(dir).sort(), ['package.json', 'pnpm-lock.yaml']);
});

test('step 5 quotes a workflow line that still runs npm ci', async (t) => {
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'package-lock.json': '{"lockfileVersion": 3}',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
    '.github/workflows/ci.yml': [
      'name: ci',
      'on: [push]',
      'jobs:',
      '  build:',
      '    steps:',
      '      - run: npm ci',
      '',
    ].join('\n'),
  });

  const result = await migrate(t, ['migrate'], dir, { defaultRef: 'origin/main' });

  assert.equal(result.code, 0);
  assert.match(
    result.stdout,
    /5\. ci follow-up \(suggestions only\)\n {3}\.github\/workflows\/ci\.yml:6 {2}- run: npm ci/,
  );
});

test('step 5 suggests a composite action too, not only workflows', async (t) => {
  // A composite action is CI the audit already reads (S11). A migration that only named workflows left
  // the `npm ci` inside .github/actions/** uncited, so following the plan left one npm step behind.
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'package-lock.json': '{"lockfileVersion": 3}',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
    '.github/actions/setup/action.yml': [
      'name: setup',
      'runs:',
      '  using: composite',
      '  steps:',
      '    - run: npm ci',
      '',
    ].join('\n'),
  });

  const result = await migrate(t, ['migrate'], dir, { defaultRef: 'origin/main' });

  assert.equal(result.code, 0);
  assert.match(
    result.stdout,
    /5\. ci follow-up \(suggestions only\)\n {3}\.github\/actions\/setup\/action\.yml:5 {2}- run: npm ci/,
  );
});

test('step 5 suggests nothing when no workflow mentions npm or yarn', async (t) => {
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'package-lock.json': '{"lockfileVersion": 3}',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
    '.github/workflows/ci.yml': [
      'name: ci',
      'on: [push]',
      'jobs:',
      '  build:',
      '    steps:',
      '      - uses: actions/checkout@v4',
      '',
    ].join('\n'),
  });

  const result = await migrate(t, ['migrate'], dir, { defaultRef: 'origin/main' });

  assert.equal(result.code, 0);
  assert.match(
    result.stdout,
    /5\. ci follow-up \(suggestions only\)\n {3}\(no workflow mentions npm or yarn\)/,
  );
  assert.equal(result.stdout.includes('.github/workflows/ci.yml:'), false);
});

test('a printed plan removes nothing', async (t) => {
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'package-lock.json': '{"lockfileVersion": 3}',
    'yarn.lock': '# yarn lockfile v1\n',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
  });

  const result = await migrate(t, ['migrate'], dir, { defaultRef: 'origin/main' });

  assert.equal(result.code, 0);
  assert.match(result.stdout, /plan only \(nothing has been written\)/);
  assert.equal(/^remove {2}/m.test(result.stdout), false);
  assert.deepEqual(readdirSync(dir).sort(), ['package-lock.json', 'package.json', 'pnpm-lock.yaml', 'yarn.lock']);
});

// PRESERVE: `--from` keeps its meaning — it selects the origin wording and never widens what may be
// removed, because step 3 and the removal list come from the lockfiles actually present.
test('--from yarn keeps its wording and does not widen the removal list', async (t) => {
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'package-lock.json': '{"lockfileVersion": 3}',
    'yarn.lock': '# yarn lockfile v1\n',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
  });

  const printed = await migrate(t, ['migrate', '--from', 'yarn'], dir, { defaultRef: 'origin/main' });
  assert.equal(printed.code, 0);
  assert.match(printed.stdout, /from yarn {2}· {2}plan only/);
  assert.match(printed.stdout, /3\. human step[\s\S]*pnpm import/);

  const applied = await migrate(t, ['migrate', '--from', 'yarn', '--apply'], dir, { defaultRef: 'origin/main' });
  assert.equal(applied.code, 0);
  assert.deepEqual(readdirSync(dir).sort(), ['package.json', 'pnpm-lock.yaml']);
});

test('--from a manager the repository does not hold is refused, not relabelled (0021)', async (t) => {
  // The flag used to change only the header of the plan and then recommend the manager it actually
  // detected, so `--from npm` over a yarn repository exited 0 while doing nothing npm-like.
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'yarn.lock': '# yarn lockfile v1\n',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
  });

  const refused = await migrate(t, ['migrate', '--from', 'npm'], dir, { defaultRef: 'origin/main' });

  assert.equal(refused.code, 2, 'naming the wrong manager is a usage error, not a repository state');
  assert.match(refused.stderr, /--from npm names a manager this repository does not hold/);
  assert.doesNotMatch(
    refused.stderr,
    /refusing/,
    'a usage error is not a refusal: exit 3 is the code the tool reserves for "understood and refused"',
  );
  assert.match(refused.stderr, /yarn.lock/, 'the refusal names what the repository actually holds');
  const lines = refused.stderr.split('\n');
  assert.equal(
    lines[0],
    'funky-secure: --from npm names a manager this repository does not hold: the foreign lockfile here is yarn.lock, and --from npm needs package-lock.json',
    'the line names the foreign lockfile that is held, so no reader takes it for a contradiction',
  );
  assert.match(lines[1], /^reason: /);
  assert.doesNotMatch(refused.stderr, /holds no foreign lockfile, not/);
});

// Field report F3 left a repository holding `pnpm-lock.yaml` alone; the refusal it met read "it holds no
// foreign lockfile, not package-lock.json", which a reader parses as a contradiction. The message names
// the absence and the expectation separately, so the two facts cannot be read as one sentence disagreeing
// with itself (D3's unit, the readability half).
test('--from over a repository with no foreign lockfile says there is none, and what the flag needs', async (t) => {
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
  });

  const refused = await migrate(t, ['migrate', '--from', 'npm'], dir, { defaultRef: 'origin/main' });

  assert.equal(refused.code, 2, 'the exit code is unchanged: 2 is a flag value the tool could not answer');
  const lines = refused.stderr.split('\n');
  assert.equal(
    lines[0],
    'funky-secure: --from npm names a manager this repository does not hold: there is no foreign lockfile here, and --from npm needs package-lock.json',
    'the absence and the expectation are two clauses, not one sentence denying itself',
  );
  assert.equal(lines[1], 'reason: run migrate --apply without --from, so the detected manager decides');
  assert.doesNotMatch(refused.stderr, /holds no foreign lockfile, not/);
  assert.equal(refused.stdout, '', 'a usage error prints no plan');
});

// PRESERVE: a plan-only run never runs the apply-only probes.
test('a plan-only run does not ask git for the status or the default branch', async (t) => {
  const dir = repository(t, {
    'package.json': PACKAGE_JSON,
    'package-lock.json': '{"lockfileVersion": 3}',
    'pnpm-lock.yaml': 'lockfileVersion: 9\n',
  });

  const result = await migrate(t, ['migrate', '--from', 'npm'], dir, { defaultRef: 'origin/main' });

  assert.equal(result.code, 0);
  assert.match(result.stdout, /from npm {2}· {2}plan only/);
  assert.equal(result.collector.calls.some((call) => call.args[0] === 'status'), false);
  assert.equal(result.collector.calls.some((call) => call.args[0] === 'symbolic-ref'), false);
});

test('step 4 refuses before it deletes anything, so no lockfile is ever half-removed', async (t) => {
  const dir = homeRepository(t, {
    'package.json': PACKAGE_JSON,
    'pnpm-lock.yaml': 'lockfileVersion: 9.0\n',
    'package-lock.json': '{"lockfileVersion": 3}\n',
  });
  // A directory where a lockfile is expected: the lstat check refuses it, and the sibling that was
  // approved first must still be on disk afterwards.
  mkdirSync(join(dir, 'yarn.lock'), { recursive: true });

  const stdout = capture();
  const stderr = capture();
  const collector = fakeCollector({ root: dir, defaultRef: 'origin/main' });
  const code = await run(['migrate', '--apply'], { cwd: dir, env: {}, stdout, stderr, collector });

  assert.equal(code, 3);
  const { action, reason } = refusal(stderr.text);
  assert.match(reason, /yarn\.lock/);
  assert.ok(existsSync(join(dir, 'package-lock.json')), 'the first target was not deleted');

  // A refusal is a sentence, not a bounded line, so it is substituted and never shortened: both lines
  // carry the path whole, and every home-shaped segment in them is `<user>`.
  assertPlaceholdersOnly([action, reason], 'the refusal messages');
});
