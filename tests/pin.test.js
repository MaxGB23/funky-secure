import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { run } from '../src/cli.js';
import { collectPins, applyPins } from '../src/lib/pins.js';

const BIN = fileURLToPath(new URL('../bin/funky-secure.js', import.meta.url));
// The identity the suite's other commits use: this machine carries a global hook that refuses any
// other author, and a test that fails on the developer's git config is a test nobody keeps running.
const IDENTITY = [
  '-c',
  'user.email=82458865+MaxGB23@users.noreply.github.com',
  '-c',
  'user.name=MaxGB23',
];

function scratch(t) {
  // Canonical, because a temporary root can come back with a second spelling: on macOS `/var` and
  // `/private/var` name the same directory, and the `test-macos` leg is what confirms the two spellings
  // it actually sees. The dirty check no longer subtracts one spelling from the other (issue 567, below,
  // where the second spelling is built on purpose), but a fixture that starts canonical keeps every
  // other test in this file answering the same question it always did.
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'funky-secure-pin-')));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

/**
 * A committed repository and the second spelling of its own directory: `junction` is a junction on
 * win32 and a directory symlink on POSIX, which is the alias a real checkout is reached through.
 * @returns {{ root: string, alias: string }}
 */
function aliasedRepository(t, files) {
  const base = mkdtempSync(join(tmpdir(), 'funky-secure-pin-alias-'));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'repo');
  mkdirSync(root);
  for (const [name, text] of Object.entries(files)) {
    const target = join(root, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root });
  execFileSync('git', ['add', '-A'], { cwd: root });
  execFileSync('git', [...IDENTITY, 'commit', '-qm', 'fixture'], { cwd: root });
  return { root, alias: join(base, 'alias') };
}

const MANIFEST = (dependencies = { left: '^1.3.0' }) =>
  `${JSON.stringify({ name: 'fixture', private: true, dependencies }, null, 2)}\n`;

const LOCK = `lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      left:
        specifier: ^1.3.0
        version: 1.3.0
`;

/** The injected collector: reads the real files, and answers git from the test's declared state. */
function fakeCollector({ root, dirty = [] } = {}) {
  return {
    read: async (path) => {
      try {
        return { ok: true, value: readFileSync(path, 'utf8') };
      } catch (error) {
        return { ok: false, error };
      }
    },
    git: async (args) => {
      const [head, second] = args;
      if (head === 'rev-parse' && second === '--show-toplevel') return { ok: true, code: 0, stdout: `${root}\n`, stderr: '' };
      if (head === 'rev-parse' && second === '--abbrev-ref') return { ok: true, code: 0, stdout: 'main\n', stderr: '' };
      if (head === 'ls-files') return { ok: true, code: 0, stdout: '', stderr: '' };
      if (head === 'check-ignore') return { ok: true, code: 1, stdout: '', stderr: '' };
      if (head === 'status') return { ok: true, code: 0, stdout: dirty.map((path) => ` M ${path}\0`).join(''), stderr: '' };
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

async function pin(t, argv, files, { dirty = [] } = {}) {
  const dir = scratch(t);
  for (const [name, text] of Object.entries(files)) {
    const target = join(dir, name);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  const stdout = capture();
  const stderr = capture();
  const code = await run(argv, { cwd: dir, env: {}, stdout, stderr, collector: fakeCollector({ root: dir, dirty }) });
  return { code, stdout: stdout.text, stderr: stderr.text, dir };
}

test('the plan names the write and touches nothing', async (t) => {
  const { code, stdout, dir } = await pin(t, ['pin'], { 'package.json': MANIFEST(), 'pnpm-lock.yaml': LOCK });

  assert.equal(code, 0, 'a plan is an offer');
  assert.match(stdout, /plan only \(nothing has been written\)/);
  assert.match(stdout, /set exact versions/);
  assert.match(stdout, /1\.3\.0/, 'the version the lockfile records is in the plan');
  assert.equal(readFileSync(join(dir, 'package.json'), 'utf8'), MANIFEST(), 'the manifest is untouched');
});

test('--apply writes the recorded version and leaves nothing floating', async (t) => {
  const { code, dir } = await pin(t, ['pin', '--apply'], { 'package.json': MANIFEST(), 'pnpm-lock.yaml': LOCK });

  assert.equal(code, 0);
  const written = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  assert.equal(written.dependencies.left, '1.3.0', 'the specifier is the version the lockfile records');
});

test('the plan names the install that re-records the lockfile', async (t) => {
  // Writing an exact specifier is half the change: pnpm-lock.yaml still records the range it replaced,
  // so the next scan reports a desync until the lockfile is rewritten. The tool never runs an install.
  const { code, stdout } = await pin(t, ['pin'], { 'package.json': MANIFEST(), 'pnpm-lock.yaml': LOCK });

  assert.equal(code, 0);
  const nextSteps = stdout.slice(stdout.indexOf('next steps'));
  assert.match(nextSteps, /pnpm install --lockfile-only/);
});

/**
 * The manifest a framework generator writes when it pins another manager: `create-t3-app` writes
 * `packageManager: npm@11.13.0`, and pnpm refuses every command under it (issue 111).
 * @param {string} manager
 */
const MANAGED = (manager) =>
  `${JSON.stringify(
    { name: 'fixture', private: true, packageManager: manager, dependencies: { left: '^1.3.0' } },
    null,
    2,
  )}\n`;

test('a foreign pin makes the resolve carry the flag that lets it run (issue 132)', async (t) => {
  // The path prints `pnpm install --lockfile-only --pm-on-fail=ignore` here, and `pin`'s own block
  // printed the same command without the flag: obeying the nearer line hits
  // ERR_PNPM_OTHER_PM_EXPECTED, the error the flag exists to avoid.
  const { code, stdout } = await pin(t, ['pin', '--apply'], {
    'package.json': MANAGED('npm@11.13.0'),
    'package-lock.json': '{"lockfileVersion": 3}',
    'pnpm-lock.yaml': LOCK,
  });

  assert.equal(code, 0);
  const nextSteps = stdout.slice(stdout.indexOf('next steps'));
  assert.match(nextSteps, /pnpm install --lockfile-only --pm-on-fail=ignore/);
});

test('a pnpm pin prints the resolve without the flag, so the flag never leaks', async (t) => {
  const { code, stdout } = await pin(t, ['pin', '--apply'], {
    'package.json': MANAGED('pnpm@12.3.4'),
    'pnpm-lock.yaml': LOCK,
  });

  assert.equal(code, 0);
  const nextSteps = stdout.slice(stdout.indexOf('next steps'));
  assert.match(nextSteps, /pnpm install --lockfile-only\n/);
  assert.equal(stdout.includes('--pm-on-fail=ignore'), false);
});

test('a second --apply performs no write, so the command is idempotent', async (t) => {
  const first = await pin(t, ['pin', '--apply'], { 'package.json': MANIFEST(), 'pnpm-lock.yaml': LOCK });
  assert.equal(first.code, 0);

  const stdout = capture();
  const code = await run(['pin', '--apply'], {
    cwd: first.dir,
    env: {},
    stdout,
    stderr: capture(),
    collector: fakeCollector({ root: first.dir }),
  });
  assert.equal(code, 0);
  assert.equal(stdout.text.includes('would write'), false, 'nothing is left to write');
  assert.match(
    stdout.text,
    /0 writes · 1 already at policy/,
    'the summary does not say the manifest is already at policy',
  );
  assert.match(stdout.text, /already exact/, 'the plan does not say why there is nothing to write');
});

test('a catalogue reference is left alone and the plan says so', async (t) => {
  // `catalog:` resolves to the version the catalogue in pnpm-workspace.yaml holds. Writing a version
  // into the manifest would delete the reference and freeze one dependency out of a shared catalogue
  // while its siblings kept reading it (0026), so it is counted apart from the exact ones.
  const manifest = MANIFEST({ left: 'catalog:', right: 'catalog:frontend' });
  const { code, stdout, dir } = await pin(t, ['pin'], {
    'package.json': manifest,
    'pnpm-lock.yaml': LOCK,
  });

  assert.equal(code, 0);
  assert.match(stdout, /2 catalogue references left alone/);
  assert.doesNotMatch(stdout, /set exact versions/, 'there is nothing to pin');
  assert.equal(readFileSync(join(dir, 'package.json'), 'utf8'), manifest, 'the manifest is untouched');
});

test('--apply does not touch a catalogue reference', async (t) => {
  const manifest = MANIFEST({ left: 'catalog:', floating: '^1.3.0' });
  const lock = `lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      left:
        specifier: catalog:
        version: 1.3.0
      floating:
        specifier: ^1.3.0
        version: 1.3.0
`;
  const { code, dir } = await pin(t, ['pin', '--apply'], {
    'package.json': manifest,
    'pnpm-lock.yaml': lock,
  });

  assert.equal(code, 0);
  const written = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  assert.equal(written.dependencies.left, 'catalog:', 'the reference survives');
  assert.equal(written.dependencies.floating, '1.3.0', 'the floating sibling is pinned');
});

test('a floating range the lockfile never resolved is reported, never pinned', async (t) => {
  const manifest = MANIFEST({ left: '^1.3.0', ghost: '^9.9.9' });
  const { code, stdout, dir } = await pin(t, ['pin', '--apply'], { 'package.json': manifest, 'pnpm-lock.yaml': LOCK });

  assert.equal(code, 0);
  assert.match(stdout, /ghost \(dependencies\) floats and the lockfile records no version/);
  const written = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  assert.equal(written.dependencies.ghost, '^9.9.9', 'the tool invents nothing');
});

test('a non-root importer is named as not pinned under --root-only, not silently skipped', async (t) => {
  const lock = `${LOCK}  packages/app:
    dependencies:
      left:
        specifier: ^1.3.0
        version: 1.3.0
`;
  const { code, stdout } = await pin(t, ['pin', '--root-only'], {
    'package.json': MANIFEST(),
    'pnpm-lock.yaml': lock,
  });

  assert.equal(code, 0);
  assert.match(stdout, /1 lockfile importer not pinned \(packages\/app\): pin writes the root importer only/);
});

test('the not-pinned note names a limit the scan actually has', async (t) => {
  // t3-create-t3-app (#331): the scan reads `cli/package.json` and `www/package.json` as importers and
  // reports findings inside them, so "outside the files the scan collects" was false; and
  // `cli/template/base` is a lockfile importer `pnpm-workspace.yaml` declares no package for, so
  // calling the three of them "workspace importers" mislabelled one. The note states the limit the code
  // really has — the root importer is the only one written — and the real set, by name.
  const lock = `lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      left:
        specifier: ^1.3.0
        version: 1.3.0
  cli:
    dependencies:
      left:
        specifier: ^1.3.0
        version: 1.3.0
  www:
    dependencies:
      left:
        specifier: ^1.3.0
        version: 1.3.0
  cli/template/base:
    dependencies:
      left:
        specifier: ^1.3.0
        version: 1.3.0
`;
  const { code, stdout, dir } = await pin(t, ['pin', '--root-only'], {
    'package.json': MANIFEST(),
    'pnpm-lock.yaml': lock,
    'pnpm-workspace.yaml': 'packages:\n  - cli\n  - www\n',
  });

  assert.equal(code, 0);
  assert.match(
    stdout,
    /3 lockfile importers not pinned \(cli, www, cli\/template\/base\): pin writes the root importer only/,
  );
  assert.doesNotMatch(stdout, /outside the files the scan collects/, 'the scan does collect those manifests');
  assert.doesNotMatch(stdout, /workspace importer/, 'cli/template/base is not a workspace member');
  assert.equal(readFileSync(join(dir, 'package.json'), 'utf8'), MANIFEST(), 'a plan writes nothing');
});

/**
 * A two-member workspace: the root importer and two members, each declaring one range the lockfile
 * resolved. It is the shape RFC 0045 was written about — the round of `bb870dd` measured
 * `2 lockfile importers not pinned (packages/a, packages/b)` on exactly this fixture — and the smallest
 * one in which "one write per manifest" is more than a phrase.
 */
const MEMBER_MANIFEST = (dependencies) =>
  `${JSON.stringify({ name: 'member', private: true, dependencies }, null, 2)}\n`;

const WORKSPACE_LOCK = `lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      left:
        specifier: ^1.3.0
        version: 1.3.0
  packages/a:
    dependencies:
      left:
        specifier: ^1.3.0
        version: 1.3.0
  packages/b:
    dependencies:
      right:
        specifier: ^2.0.0
        version: 2.0.1
`;

const WORKSPACE = {
  'package.json': MANIFEST(),
  'packages/a/package.json': MEMBER_MANIFEST({ left: '^1.3.0' }),
  'packages/b/package.json': MEMBER_MANIFEST({ right: '^2.0.0' }),
  'pnpm-lock.yaml': WORKSPACE_LOCK,
};

test('the default writes every importer the lockfile records, one write per manifest (0045)', async (t) => {
  // Before RFC 0045 the plan named the root manifest and counted the members under `not pinned`: a
  // command whose whole purpose is to make ranges exact left every member floating and said so in a
  // footnote. The write it performs for a member is the command R5 already prints for that finding,
  // `pnpm -C packages/a pkg set dependencies.left=1.3.0`, one writer per manifest.
  const { code, stdout, dir } = await pin(t, ['pin', '--apply'], WORKSPACE);

  assert.equal(code, 0);
  assert.match(stdout, /3 writes · 0 already at policy · 0 conflicts/);
  assert.deepEqual(
    ['package.json', 'packages/a/package.json', 'packages/b/package.json'].map((name) =>
      JSON.parse(readFileSync(join(dir, name), 'utf8')).dependencies,
    ),
    [{ left: '1.3.0' }, { left: '1.3.0' }, { right: '2.0.1' }],
    'every manifest the lockfile records declares its recorded version, and no range survives',
  );
  assert.equal(stdout.includes('not pinned'), false, 'nothing is left unpinned, so nothing says it is');
});

test('the pins block names the manifest each pin was written to', async (t) => {
  // One write per manifest makes the flat `section.name  from → to` list ambiguous: two members can
  // declare the same name with two recorded versions, and a list that names neither file cannot say
  // which line belongs to which write (RFC 0045, Consequences).
  const { code, stdout } = await pin(t, ['pin'], WORKSPACE);

  assert.equal(code, 0);
  assert.equal(
    stdout.slice(stdout.indexOf('\npins\n')),
    `
pins
  package.json
    dependencies.left  ^1.3.0 → 1.3.0
  packages/a/package.json
    dependencies.left  ^1.3.0 → 1.3.0
  packages/b/package.json
    dependencies.right  ^2.0.0 → 2.0.1
`,
    'each pin sits under the manifest it belongs to',
  );
});

test('--root-only restores the narrower scope, and its bytes are the ones it always printed', async (t) => {
  // The flag is the old contract, kept for a repository that wants the old scope on purpose: the root
  // manifest is written, the members are untouched, and the note names them with the count (RFC 0045).
  const { code, stdout, dir } = await pin(t, ['pin', '--apply', '--root-only'], WORKSPACE);

  assert.equal(code, 0);
  assert.equal(
    JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).dependencies.left,
    '1.3.0',
    'the root manifest is still written',
  );
  assert.equal(
    readFileSync(join(dir, 'packages/a/package.json'), 'utf8'),
    MEMBER_MANIFEST({ left: '^1.3.0' }),
    'a member the flag excludes is untouched',
  );
  assert.equal(
    readFileSync(join(dir, 'packages/b/package.json'), 'utf8'),
    MEMBER_MANIFEST({ right: '^2.0.0' }),
    'and so is the second one',
  );
  assert.match(
    stdout,
    /2 lockfile importers not pinned \(packages\/a, packages\/b\): pin writes the root importer only/,
    'the declared limit is still named, with its count',
  );
  assert.equal(
    stdout.includes('packages/a/package.json'),
    false,
    'the plan names only the manifest it writes',
  );
});

test('an uncommitted member refuses the whole run and leaves every manifest untouched', async (t) => {
  // One `pin --apply` can now touch several manifests at once, and the refusal is what bounds it: the
  // dirty check runs over the plan's whole target set before the first byte is written, so a dirty
  // second member stops the root's write too — which is the property RFC 0045 asks the tests to prove
  // ("not only the first").
  const { code, stderr, dir } = await pin(t, ['pin', '--apply'], WORKSPACE, {
    dirty: ['packages/b/package.json'],
  });

  assert.equal(code, 3, 'a refusal is its own code');
  assert.match(
    stderr,
    /^funky-secure: commit packages\/b\/package\.json or pass --allow-dirty, then re-run$/m,
    'the reason names the file that stopped the run',
  );
  for (const [name, text] of Object.entries(WORKSPACE)) {
    if (name === 'pnpm-lock.yaml') continue;
    assert.equal(
      readFileSync(join(dir, name), 'utf8'),
      text,
      `${name} is untouched: the refusal covers every target, not only the first`,
    );
  }
});

test('a catalogue reference is left alone and counted apart in every importer', async (t) => {
  // The catalogue holds the version and the manifest line cannot be made exact, so the reference is
  // neither floating nor exact — in the root and in a member alike (RFC 0026, 0045).
  const files = {
    'package.json': MANIFEST({ left: 'catalog:', floating: '^1.3.0' }),
    'packages/a/package.json': MEMBER_MANIFEST({ left: 'catalog:frontend', floating: '^1.3.0' }),
    'pnpm-lock.yaml': `lockfileVersion: '9.0'

importers:

  .:
    dependencies:
      left:
        specifier: catalog:
        version: 1.3.0
      floating:
        specifier: ^1.3.0
        version: 1.3.0
  packages/a:
    dependencies:
      left:
        specifier: catalog:frontend
        version: 1.3.0
      floating:
        specifier: ^1.3.0
        version: 1.3.0
`,
  };
  const { code, stdout, dir } = await pin(t, ['pin', '--apply'], files);

  assert.equal(code, 0);
  assert.match(stdout, /2 catalogue references left alone/, 'both importers are counted together');
  assert.equal(
    JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).dependencies.left,
    'catalog:',
    'the root reference survives',
  );
  assert.deepEqual(
    JSON.parse(readFileSync(join(dir, 'packages/a/package.json'), 'utf8')).dependencies,
    { left: 'catalog:frontend', floating: '1.3.0' },
    'the member reference survives and its floating sibling is pinned',
  );
});

test('a second --apply over every importer performs no write and still reports them at policy', async (t) => {
  // Idempotence is the contract, and it now covers the plan's whole target set: each manifest keeps its
  // own `would-skip` item, so the summary says three files are already at policy instead of claiming
  // zero of both (0013).
  const first = await pin(t, ['pin', '--apply'], WORKSPACE);
  assert.equal(first.code, 0);

  const stdout = capture();
  const code = await run(['pin', '--apply'], {
    cwd: first.dir,
    env: {},
    stdout,
    stderr: capture(),
    collector: fakeCollector({ root: first.dir }),
  });

  assert.equal(code, 0);
  assert.equal(stdout.text.includes('would write'), false, 'nothing is left to write');
  assert.match(stdout.text, /0 writes · 3 already at policy · 0 conflicts/);
  assert.equal(stdout.text.includes('write  '), false, 'the ledger of writes is empty');
});

test('--root-only is registered for pin and for no other command', async (t) => {
  // A flag is part of the closed surface (RFC 11): `--help` renders it, and a command outside its list
  // rejects it as a usage error instead of ignoring it.
  const help = capture();
  assert.equal(await run(['--help'], { stdout: help, stderr: capture(), env: {} }), 0);
  assert.match(help.text, /^ {2}--root-only +pin$/m, 'the flag is rendered under pin and only pin');

  const accepted = await pin(t, ['pin', '--root-only'], {
    'package.json': MANIFEST(),
    'pnpm-lock.yaml': LOCK,
  });
  assert.equal(accepted.code, 0, 'pin accepts it');

  const rejected = await pin(t, ['scan', '--root-only'], { 'package.json': MANIFEST() });
  assert.equal(rejected.code, 2, 'another command rejects it');
  assert.match(rejected.stderr, /--root-only is not accepted by scan/);
});

test('an uncommitted manifest is refused with exit 3 and the action that lifts it', async (t) => {
  const { code, stderr, dir } = await pin(
    t,
    ['pin', '--apply'],
    { 'package.json': MANIFEST(), 'pnpm-lock.yaml': LOCK },
    { dirty: ['package.json'] },
  );

  assert.equal(code, 3, 'a refusal is its own code');
  assert.match(stderr, /^funky-secure: commit package\.json or pass --allow-dirty/m);
  assert.equal(readFileSync(join(dir, 'package.json'), 'utf8'), MANIFEST(), 'nothing was written');
});

test('a dirty manifest is refused through an alias of the repository (issue 567)', async (t) => {
  // The defect: the write path spelled the paths it handed `git status` by subtracting `cwd` from an
  // already-canonical absolute path. Through an alias the two spellings differ, the subtraction answers
  // `../repo/package.json`, the intersection with the root-relative entries finds nothing, and the write
  // goes ahead over the bytes it promised to refuse.
  //
  // The alias spelling is the `cwd` of `run`, never a child process's working directory: a POSIX `getcwd`
  // resolves the symlink, so a spawned child sees the physical root and the pre-fix code passes on the
  // platform that hit the defect. Here the product receives the spelling itself, on every platform,
  // which is the value the arithmetic was wrong about.
  const { root, alias } = aliasedRepository(t, {
    'package.json': MANIFEST(),
    'pnpm-lock.yaml': LOCK,
  });
  try {
    symlinkSync(root, alias, 'junction');
  } catch (error) {
    return t.skip(`this ${process.platform} host refused the directory alias: ${error.code ?? error.message}`);
  }

  // The premise: the two spellings name one directory, and git answers in the root's coordinates.
  writeFileSync(join(root, 'package.json'), `${MANIFEST()}\n`);
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: alias, encoding: 'utf8' }), ' M package.json\n');

  const stdout = capture();
  const stderr = capture();
  const code = await run(['pin', '--apply'], {
    cwd: alias,
    env: {},
    stdout,
    stderr,
    collector: fakeCollector({ root, dirty: ['package.json'] }),
  });

  assert.equal(code, 3, `a dirty target is a refusal, never a question: ${stdout.text}${stderr.text}`);
  assert.match(stderr.text, /^funky-secure: commit package\.json or pass --allow-dirty, then re-run$/m);
  assert.match(stderr.text, /^reason: refusing to write over uncommitted changes: package\.json$/m);
  assert.equal(readFileSync(join(root, 'package.json'), 'utf8'), `${MANIFEST()}\n`, 'nothing was written');
});

test('a dirty manifest is refused from a subdirectory of the repository (issue 567)', async (t) => {
  // The same defect without an alias: from below the root the old subtraction spelled the manifest
  // `../../package.json`, git answered with the root-relative entry the plan declares, and the two never
  // met - so `pin --apply` wrote over the uncommitted changes it had promised to refuse.
  const { root } = aliasedRepository(t, {
    'package.json': MANIFEST(),
    'pnpm-lock.yaml': LOCK,
    'packages/app/index.js': '',
  });
  writeFileSync(join(root, 'package.json'), `${MANIFEST()}\n`);
  const cwd = join(root, 'packages', 'app');

  // The premise: git names the dirty manifest under the root, whatever directory it is asked from.
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd, encoding: 'utf8' }), ' M package.json\n');

  const result = spawnSync(process.execPath, [BIN, 'pin', '--apply'], { cwd, encoding: 'utf8' });

  assert.equal(result.status, 3, `a dirty target is a refusal, never a write: ${result.stdout}${result.stderr}`);
  assert.match(result.stderr, /^funky-secure: commit package\.json or pass --allow-dirty, then re-run$/m);
  assert.equal(readFileSync(join(root, 'package.json'), 'utf8'), `${MANIFEST()}\n`, 'nothing was written');
});

test('--format json prints the plan document and no prose', async (t) => {
  const { code, stdout } = await pin(t, ['pin', '--format', 'json'], {
    'package.json': MANIFEST({ left: '^1.3.0', ghost: '^9.9.9' }),
    'pnpm-lock.yaml': LOCK,
  });

  assert.equal(code, 0);
  const document = JSON.parse(stdout);
  assert.equal(document.command, 'pin');
  assert.ok(Array.isArray(document.plan), 'the plan is the document');
  assert.equal(stdout.includes('not pinned'), false, 'prose never reaches the document');
});

test('nothing to pin is stated, not implied', async (t) => {
  const exact = MANIFEST({ left: '1.3.0' });
  const { code, stdout } = await pin(t, ['pin'], { 'package.json': exact, 'pnpm-lock.yaml': LOCK });

  assert.equal(code, 0);
  // "nothing to apply" alone left the reader unable to tell an already-pinned manifest from one the
  // command never inspected; the plan now names the file and the reason (0013).
  assert.match(stdout, /would not write/);
  assert.match(stdout, /1 specifier is already exact/);
  assert.match(stdout, /0 writes · 1 already at policy/);
});

test('collectPins reads the version from the lockfile and keeps the manifest shape', () => {
  const collected = collectPins({ packageJsonText: MANIFEST(), lockfileText: LOCK });
  assert.deepEqual(collected.pins, [{ section: 'dependencies', name: 'left', from: '^1.3.0', to: '1.3.0' }]);
  assert.deepEqual(collected.unrecorded, []);

  const written = applyPins(MANIFEST(), collected.pins);
  assert.equal(written.ok, true);
  assert.equal(JSON.parse(written.content).dependencies.left, '1.3.0');
  assert.ok(written.content.endsWith('\n'), 'the trailing newline survives');
});

test('pin reads the pnpm 8 root record, so a lockfileVersion 6.0 repository is pinnable', async (t) => {
  // vercel/nextjs-subscription-payments: the versions are in the lockfile, one line below each
  // specifier, and `pin` wrote nothing because the 6.0 shape was refused. `start` step 1 is
  // `pin --apply`, so this shape could not be cleared on any pnpm 8 repository.
  const lock = [
    "lockfileVersion: '6.0'",
    '',
    'settings:',
    '  autoInstallPeers: true',
    '  excludeLinksFromLockfile: false',
    '',
    'dependencies:',
    '  left:',
    '    specifier: ^1.3.0',
    '    version: 1.3.0',
    '  right:',
    '    specifier: ~2.0.0',
    '    version: 2.0.1(postcss@8.4.38)',
    '',
  ].join('\n');
  const manifest = MANIFEST({ left: '^1.3.0', right: '~2.0.0' });

  const plan = await pin(t, ['pin'], { 'package.json': manifest, 'pnpm-lock.yaml': lock });
  assert.equal(plan.code, 0);
  assert.match(plan.stdout, /pins 2 specifiers to the version pnpm-lock\.yaml records/);
  assert.equal(plan.stdout.includes('records no version'), false, 'every range has a recorded version');
  assert.match(plan.stdout, /right  ~2\.0\.0 → 2\.0\.1/, 'the recorded version drops the peer suffix');

  const applied = await pin(t, ['pin', '--apply'], { 'package.json': manifest, 'pnpm-lock.yaml': lock });
  assert.equal(applied.code, 0);
  const written = JSON.parse(readFileSync(join(applied.dir, 'package.json'), 'utf8'));
  assert.deepEqual(written.dependencies, { left: '1.3.0', right: '2.0.1' });
});

test('a root manifest that cannot be read writes no member, the way the single-manifest run never did', async (t) => {
  // The loop that made the scope wider also made a partial write reachable: a member was planned and
  // written while the root target was unreadable, where the root-only path returned no items on any
  // reason and wrote nothing at all. A run that cannot read the manifest it was asked about is not a
  // run that should touch its neighbours (review R2-001, R3-002).
  const broken = '{ nope';
  const member = MEMBER_MANIFEST({ left: '^1.3.0' });
  const { code, stdout, dir } = await pin(t, ['pin', '--apply'], {
    'package.json': broken,
    'packages/a/package.json': member,
    'pnpm-lock.yaml': WORKSPACE_LOCK,
    'pnpm-workspace.yaml': 'packages:\n  - packages/*\n',
  });

  assert.equal(readFileSync(join(dir, 'package.json'), 'utf8'), broken, 'the unreadable root is not rewritten');
  assert.equal(
    readFileSync(join(dir, 'packages/a/package.json'), 'utf8'),
    member,
    'and no member is written while the root cannot be read',
  );
  assert.match(stdout, /package\.json is not valid JSON/, 'the reason is printed rather than swallowed');
  assert.equal(code, 0, 'a plan with nothing it may write is still a plan');
});

test('a lockfile it cannot support records no importer, so pin does not invent one', async (t) => {
  // Review R3-001 read the gated derivation of the scope as dropping importers an unsupported lockfile
  // still carries. The measurement refutes the premise: `parseLockfile` returns no `importers` at all
  // for a shape it does not support (`supported: false`, reason `unsupported-lockfile-shape`), so the
  // baseline derived the identical empty list. The test pins the fact the finding assumed otherwise.
  const unsupported = `lockfileVersion: '99.0'

importers:

  .:
    dependencies:
      left:
        specifier: ^1.3.0
        version: 1.3.0
  packages/x:
    dependencies:
      right:
        specifier: ^2.0.0
        version: 2.0.1
`;
  const { code, stdout, dir } = await pin(t, ['pin', '--apply'], {
    'package.json': MANIFEST(),
    'packages/x/package.json': MEMBER_MANIFEST({ right: '^2.0.0' }),
    'pnpm-lock.yaml': unsupported,
    'pnpm-workspace.yaml': 'packages:\n  - packages/*\n',
  });

  assert.equal(code, 0);
  assert.match(
    stdout,
    /left \(dependencies\) floats and the lockfile records no version, so it is not pinned/,
    'the root range is named as unpinned instead of pinned to a version read from a file it cannot parse',
  );
  assert.equal(
    stdout.includes('packages/x'),
    false,
    'and no importer is named: the parser returned none, so there is none for pin to visit',
  );
  assert.equal(
    readFileSync(join(dir, 'packages/x/package.json'), 'utf8'),
    MEMBER_MANIFEST({ right: '^2.0.0' }),
    'nothing is written from a lockfile whose format it cannot read',
  );
});

test('a declared member the lockfile does not record is left to the resolve, not pinned', async (t) => {
  // `start`'s note and commit include that member because the `pnpm install --lockfile-only` step before
  // the pin is what records it (review R4-001). This is the boundary that keeps the promise a true one:
  // `pin` writes the manifests the lockfile it reads records, and a member it does not record gives it no
  // version to copy, so the command leaves the file alone and claims nothing about it.
  const { code, stdout, dir } = await pin(t, ['pin', '--apply'], {
    'package.json': MANIFEST(),
    'packages/a/package.json': MEMBER_MANIFEST({ left: '^1.3.0' }),
    'pnpm-workspace.yaml': 'packages:\n  - packages/*\n',
    'pnpm-lock.yaml': LOCK,
  });

  assert.equal(code, 0);
  assert.equal(
    readFileSync(join(dir, 'packages/a/package.json'), 'utf8'),
    MEMBER_MANIFEST({ left: '^1.3.0' }),
    'the member is untouched: no lockfile record means no version to write',
  );
  assert.equal(
    JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8')).dependencies.left,
    '1.3.0',
    'and the root range is still written from the record it has',
  );
  assert.equal(stdout.includes('packages/a'), false, 'the plan claims no write it did not perform');
});
