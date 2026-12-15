/**
 * The pre-commit hook (`S6` of `odd/tasks/what-no-gate-sees.md`, `I-122`).
 *
 * Every other gate in this repository reads a file, a body, a title or a message that already exists. The hook is
 * the one that runs before the commit does, and it reads the **index**, not the working tree: a staged blob that
 * was cleaned afterwards would commit the leak through a green hook, and a hook that judges the working tree is
 * green over exactly the commit it was written to stop (`L3` of the task).
 *
 * The fixtures are assembled from parts at run time, the shape `tests/pr-policy.test.js` uses (`S4`): a home path
 * written out whole in this file would be a hit of the tree gate this file exists to keep green.
 *
 * Each fixture copies the hook and the modules it runs into a throwaway repository in the OS temp directory. The
 * hook resolves its script from `git rev-parse --show-toplevel`, so a fixture that only pointed at this repository
 * would run against the wrong tree; the copy is what lets one test stage this fixture and the next stage that one.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join } from 'node:path';

import { checkStaged, parseGrep, readStaged, run } from '../scripts/check-staged.js';

const ROOT = join(import.meta.dirname, '..');
const HOOK = join(ROOT, '.githooks', 'pre-commit');

/** The segment a failing fixture carries. Asserted absent from every message: a check that prints it publishes it. */
const SEGMENT = 'acct';

/** A home path that is not a placeholder, assembled a piece at a time. */
const HOME_PATH = ['C:', '\\', 'Users', '\\', SEGMENT, '\\', 'AppData'].join('');

/** The same path with the placeholder the cure writes, and a byte after it so it does not end the line. */
const PLACEHOLDER_PATH = ['C:', '\\', 'Users', '\\', '<user>', '\\', 'AppData', '\\', 'Local'].join('');

/** The placeholder itself, refused where it ends a line: with no byte after it, nothing says where the capture stopped. */
const PLACEHOLDER = ['<', 'user', '>'].join('');

/** A home path that ends with the placeholder, which is the shape a capture pasted to the end of a line arrives in. */
const PLACEHOLDER_TAIL = ['C:', '\\', 'Users', '\\', PLACEHOLDER].join('');

/**
 * @param {string} directory
 * @param {string[]} args
 * @returns {import('node:child_process').SpawnSyncReturns<string>}
 */
function git(directory, args) {
  return spawnSync('git', args, { cwd: directory, encoding: 'utf8' });
}

/**
 * The mode git recorded for one path, or `null` when the path is not in the index at all. A hook that is not
 * executable is skipped by git without a word, so the mode is a fact the suite has to read rather than assume.
 * @param {string} directory
 * @param {string} path
 * @returns {string | null}
 */
function indexMode(directory, path) {
  const listed = git(directory, ['ls-files', '-s', '--', path]);
  assert.equal(listed.status, 0, `git ls-files -s did not answer for ${path}: ${listed.stderr}`);
  const entry = listed.stdout.trim();
  if (entry === '') return null;
  return entry.split(' ')[0];
}

/**
 * A throwaway repository holding the hook and the two modules it runs, at the paths the hook resolves them from.
 * @param {import('node:test').TestContext} t
 * @returns {string}
 */
function repository(t) {
  const directory = mkdtempSync(join(tmpdir(), 'githooks-'));
  t.after(() => rmSync(directory, { recursive: true, force: true }));

  const init = git(directory, ['init', '--quiet']);
  assert.equal(init.status, 0, `git init did not answer in ${directory}: ${init.stderr}`);

  // The module type this repository declares, so `node` reads the copied modules as ES modules instead of warning
  // about it — a warning on the hook's stderr would be noise in the output a contributor is asked to read.
  writeFileSync(join(directory, 'package.json'), '{ "type": "module" }\n');

  mkdirSync(join(directory, '.githooks'));
  mkdirSync(join(directory, 'scripts'));
  copyFileSync(HOOK, join(directory, '.githooks', 'pre-commit'));
  // Git skips a hook that is not executable without a word, and a copy does not carry the mode on every platform:
  // the mode is set here so a case about `git commit` measures the hook rather than the copy.
  chmodSync(join(directory, '.githooks', 'pre-commit'), 0o755);
  for (const name of ['check-staged.js', 'home-path.js']) {
    copyFileSync(join(ROOT, 'scripts', name), join(directory, 'scripts', name));
  }

  return directory;
}

/**
 * @param {string} directory
 * @param {string} name
 * @param {string} text
 */
function write(directory, name, text) {
  writeFileSync(join(directory, name), text);
}

/**
 * @param {string} directory
 * @param {string} name
 */
function stage(directory, name) {
  const added = git(directory, ['add', '--', name]);
  assert.equal(added.status, 0, `git add ${name} did not answer: ${added.stderr}`);
}

/**
 * A `PATH` under which the hook runs and `node` does not.
 *
 * POSIX gets a toolbox it did not inherit: a directory holding a symlink named `sh` and a symlink named `git`, each
 * created from the absolute path the parent's `PATH` resolves, and the child's `PATH` is that directory alone. The
 * absence of `node` is then a fact of the layout on any host, whatever the parent carries.
 *
 * Windows keeps the filter: the interpreter is resolved against the child's `PATH` there, so an empty one stops the
 * spawn before the hook runs, and a POSIX symlink is not something a child shell follows. The layout is inherited,
 * and the limitation is stated rather than hidden — a host with `node` beside `git` fails loudly, at the `ENOENT`
 * the case below reads, instead of passing quietly over a hook it never reached.
 * @param {import('node:test').TestContext} t
 * @returns {string}
 */
function pathWithoutNode(t) {
  if (process.platform === 'win32') {
    const names = ['node.exe', 'node.cmd', 'node.bat'];
    return (process.env.PATH ?? '')
      .split(delimiter)
      .filter((directory) => !names.some((name) => existsSync(join(directory, name))))
      .join(delimiter);
  }

  const toolbox = mkdtempSync(join(tmpdir(), 'githooks-path-'));
  t.after(() => rmSync(toolbox, { recursive: true, force: true }));

  // Resolved while the parent's own environment is intact: the child's `PATH` is what the hook sees, and it cannot
  // be used to find the things the hook needs before it runs.
  for (const name of ['sh', 'git']) {
    const resolved = spawnSync('sh', ['-c', `command -v ${name}`], { encoding: 'utf8' });
    const target = resolved.stdout.trim();
    assert.equal(
      resolved.status,
      0,
      `command -v ${name} did not answer, so this host cannot build the toolbox the case needs: ${resolved.stderr}`,
    );
    assert.ok(
      target.startsWith('/'),
      `command -v ${name} answered ${JSON.stringify(target)}, which is not the absolute path a symlink can point at`,
    );
    symlinkSync(target, join(toolbox, name));
  }

  return toolbox;
}

/**
 * The hook as git runs it: a child of `sh`, in the repository under test.
 * @param {string} directory
 * @param {Record<string, string>} [env]
 * @returns {import('node:child_process').SpawnSyncReturns<string>}
 */
function hook(directory, env = {}) {
  return spawnSync('sh', ['.githooks/pre-commit'], {
    cwd: directory,
    encoding: 'utf8',
    env: { ...process.env, ...env },
  });
}

/// Every case below spawns `sh`, so a host without it fails as `exited null` with nothing after the colon, which
/// reads as a broken hook rather than as a missing shell. Asserted once, before the cases, and in words that name
/// both what is missing and the error the spawn answered.

test('sh answers, so a case that spawns it is not measuring a missing shell', () => {
  const probe = spawnSync('sh', ['-c', 'exit 0'], { encoding: 'utf8' });

  assert.equal(
    probe.status,
    0,
    `sh did not answer \`sh -c 'exit 0'\` (status ${probe.status}, spawn error ${probe.error?.message ?? 'none'}), and every case in this file spawns sh: the failure below would read \`exited null\` and name no cause`,
  );
});

/// The red path. A hook whose only red is a mutation somebody ran once by hand is a hook nobody has to keep
/// working, so this stages a home path and reads the refusal the contributor would see. The path sits after a
/// word, so the column is the one the contract promises and not `1` by accident.

test('the hook refuses a staged home path, names its file, line and column, and never prints the segment', (t) => {
  const directory = repository(t);
  write(directory, 'notes.md', ['# notes', '', 'Pasted:', `see ${HOME_PATH} for the cache`, ''].join('\n'));
  stage(directory, 'notes.md');

  const result = hook(directory);

  assert.equal(result.status, 1, `the hook exited ${result.status} over a staged home path: ${result.stderr}`);
  assert.match(
    result.stderr,
    /notes\.md:4:8:/,
    'the refusal does not name the file, the line and the column, so a contributor knows there is a finding and not where it is (S5)',
  );
  assert.match(
    result.stderr,
    /<user>/,
    'the refusal does not name the cure, so a contributor knows the finding and not the fix (S5)',
  );
  assert.doesNotMatch(
    `${result.stdout}${result.stderr}`,
    new RegExp(SEGMENT),
    'the refusal printed the segment: a check that echoes the account has published it a second time (S5)',
  );
});

test('a staged line whose home directory is the placeholder passes, and says how much it read', (t) => {
  const directory = repository(t);
  write(directory, 'notes.md', ['# notes', '', PLACEHOLDER_PATH, ''].join('\n'));
  stage(directory, 'notes.md');

  const result = hook(directory);

  assert.equal(result.status, 0, `the hook refused a staged placeholder: ${result.stderr}`);
  // The count is the effect, not decoration: an exit code alone passes on a hook that prints nothing, and a hook
  // that read no index would answer 0 over the whole commit.
  assert.match(
    result.stdout,
    /^check-staged: 3 staged line\(s\) carry no home path$/m,
    `the pass does not say how many staged lines it read: ${result.stdout}`,
  );
});

/// The two trees. `git grep --cached` reads what the commit takes; the working tree is what the contributor is
/// about to leave behind. Both halves are asserted, because a hook that reads the wrong one is green in the case
/// this batch exists for and red in the case nobody cares about.

test('a home path that is only in the working tree does not fail the commit', (t) => {
  const directory = repository(t);
  write(directory, 'notes.md', ['# notes', '', PLACEHOLDER_PATH, ''].join('\n'));
  stage(directory, 'notes.md');
  // The index carries the placeholder; the working tree is dirtied afterwards and never staged.
  write(directory, 'notes.md', ['# notes', '', HOME_PATH, ''].join('\n'));

  const result = hook(directory);

  assert.equal(result.status, 0, `the hook refused a path the commit does not carry: ${result.stderr}`);
});

test('a staged path that was cleaned in the working tree still fails, because the hook judges the index', (t) => {
  const directory = repository(t);
  write(directory, 'notes.md', ['# notes', '', HOME_PATH, ''].join('\n'));
  stage(directory, 'notes.md');
  // The cleanup lands in the working tree only, so the commit would still carry the leak: this is the divergence
  // that made the first version of this plan a hook over the wrong tree.
  write(directory, 'notes.md', ['# notes', '', PLACEHOLDER_PATH, ''].join('\n'));

  const result = hook(directory);

  assert.equal(result.status, 1, `the hook was green over the blob the commit would carry: ${result.stderr}`);
  assert.match(result.stderr, /notes\.md:3:/, 'the refusal does not name the file and the line');
  assert.doesNotMatch(`${result.stdout}${result.stderr}`, new RegExp(SEGMENT));
});

/// A missing interpreter is not a policy. Shell exit 127 is what an unguarded `node` would produce, and it reads
/// as a broken hook rather than as a finding, so the hook says the check did not run and how to skip it.
///
/// The three cases below are the three states one sentence can be in, and they are read together: the first runs the
/// hook where `node` is not resolvable, the second runs the same hook with `node` on `PATH` and a clean index so the
/// sentence is provably the absence speaking, and the third proves a spawn that never happened cannot be read as the
/// hook refusing.

test('a hook with no node on PATH says the check did not run instead of exiting 127', (t) => {
  const directory = repository(t);
  write(directory, 'notes.md', ['# notes', ''].join('\n'));
  stage(directory, 'notes.md');
  const withoutNode = { PATH: pathWithoutNode(t) };

  // The premise, in the shape this host answers it, before the case depends on it: `node` is not resolvable at all,
  // and not merely failing — a hook that ran and found a broken `node` would redden the case above for the wrong
  // reason. Both observed values are in the message, because the shape is what a host that disagrees with this
  // assertion prints.
  const probe = spawnSync('node', ['--version'], { env: { ...process.env, ...withoutNode }, encoding: 'utf8' });
  assert.equal(
    probe.status,
    null,
    `node answered with status ${probe.status} (spawn error ${probe.error?.code ?? 'none'}) under the PATH this case removes it from, so the case would prove nothing about a missing interpreter`,
  );
  assert.equal(
    probe.error?.code,
    'ENOENT',
    `node failed as ${probe.error?.code ?? 'nothing'} (status ${probe.status}) instead of being unresolvable, and the absence is the whole subject of this case`,
  );

  const result = hook(directory, withoutNode);

  assert.equal(
    result.error,
    undefined,
    `the hook never spawned under this PATH (spawn error ${result.error?.code ?? 'none'}, status ${result.status}), so an exit code below would name the spawn and not the hook`,
  );
  assert.equal(result.status, 1, `the hook exited ${result.status} with no interpreter to run: ${result.stderr}`);
  assert.notEqual(result.status, 127, 'a bare 127 reads as a broken hook rather than as a finding');
  assert.match(result.stderr, /node/, 'the sentence does not name what is missing');
  assert.match(result.stderr, /did not run/i, 'the sentence does not say the check was skipped');
  assert.match(result.stderr, /--no-verify/, 'the sentence does not say how to skip the hook');
});

test('the same hook with node on PATH is green over a clean index, so that sentence is the absence speaking', (t) => {
  const directory = repository(t);
  write(directory, 'notes.md', ['# notes', '', PLACEHOLDER_PATH, ''].join('\n'));
  stage(directory, 'notes.md');

  const result = hook(directory);

  assert.equal(
    result.status,
    0,
    `the hook exited ${result.status} over a clean index with node on PATH: ${result.stdout}${result.stderr}`,
  );
  assert.match(result.stdout, /carry no home path/, `the pass does not say what it read: ${result.stdout}`);
  assert.doesNotMatch(
    result.stderr,
    /did not run/i,
    `the hook reported a skipped check while running with node on PATH: ${result.stderr}`,
  );
});

test('a hook the shell cannot spawn is not read as a missing interpreter', (t) => {
  const directory = repository(t);
  write(directory, 'notes.md', ['# notes', ''].join('\n'));
  stage(directory, 'notes.md');

  const result = hook(directory, { PATH: '' });

  // The guard for the case above. An empty `PATH` stops the spawn, and `null` is not the hook's own exit 1: asserted
  // first, so a host where this reads otherwise fails with the cause in the message instead of passing as a hook
  // that ran and said the check did not.
  assert.notEqual(
    result.status,
    1,
    `an empty PATH answered status ${result.status} (spawn error ${result.error?.code ?? 'none'}), which is the hook's own refusal: a spawn that never ran must not read as the hook answering, and the case above depends on that distinction`,
  );
  assert.equal(
    result.status,
    null,
    `the spawn answered status ${result.status} (spawn error ${result.error?.code ?? 'none'}) where a command it cannot resolve answers null`,
  );
  assert.equal(
    result.error?.code,
    'ENOENT',
    `the spawn failed as ${result.error?.code ?? 'nothing'} (status ${result.status}) where an unresolvable command answers ENOENT`,
  );
});

/// Run by hand from a subdirectory, the root the hook resolves is also the directory the check reads from: `git
/// grep` limits itself to the directory it runs in, so a hook left where it was invoked would judge that
/// subdirectory and nothing else, and the leak one directory up would pass.

test('run by hand from a subdirectory, the hook still judges the whole index', (t) => {
  const directory = repository(t);
  write(directory, 'notes.md', ['# notes', '', 'Pasted:', HOME_PATH, ''].join('\n'));
  stage(directory, 'notes.md');
  mkdirSync(join(directory, 'sub'));
  write(directory, join('sub', 'keep.md'), '# keep\n');
  stage(directory, join('sub', 'keep.md'));

  const result = spawnSync('sh', [join('..', '.githooks', 'pre-commit')], {
    cwd: join(directory, 'sub'),
    encoding: 'utf8',
    env: { ...process.env },
  });

  assert.equal(result.status, 1, `the hook was green over the leak one directory up: ${result.stderr}`);
  assert.match(result.stderr, /notes\.md:4:/, 'the finding is not the one outside the directory the hook ran in');
});

/// The index the hook reads can fail to be read, and an index it could not read is not an empty index: a hook
/// green over a `git grep` that answered a fatal is exactly the failure this batch exists to stop, one surface
/// further in. Cheap to prove with a spawn that answers the three ways `git grep` does.

test('an index git cannot read is not an empty index', () => {
  const missing = readStaged({ spawn: () => ({ error: new Error('spawn git ENOENT') }) });
  assert.equal(missing.ok, false, 'a spawn that never ran was read as a clean index');
  assert.match(missing.problem, /ENOENT/);

  const fatal = readStaged({ spawn: () => ({ status: 1, stdout: '', stderr: 'fatal: not a git repository' }) });
  assert.equal(fatal.ok, false, "git grep's status 1 with a fatal behind it was read as a clean index");

  const empty = readStaged({ spawn: () => ({ status: 1, stdout: '', stderr: '' }) });
  assert.deepEqual(empty, { ok: true, records: [] }, 'an index with nothing staged is the one clean status 1');

  // The other half of the same branch: a non-zero status that is not the clean 1 and prints no sentence. Silence is
  // not a clean answer, so the status is what the problem names.
  const silentFatal = readStaged({ spawn: () => ({ status: 128, stdout: '', stderr: '' }) });
  assert.equal(silentFatal.ok, false, 'a fatal git status with no sentence was read as a clean index');
  assert.match(silentFatal.problem, /git grep --cached exited 128/);
});

/// The same failure at the surface the contributor actually touches. The synthetic spawn above stops at
/// `readStaged`, so the two lines that stop the commit — and the exit code they answer — are reached by no test:
/// deleting them and returning `0` would leave the suite green, over an index git refused. A real index replaced by
/// bytes that are not an index is what a real host does, and `git grep --cached` answers `fatal` with status 128.

test('a git that cannot answer exits 2 and says the commit is stopped', () => {
  // The subject is the refusal, not the platform's git. Four mechanisms were tried and measured, and none of
  // them refuses everywhere: `GIT_INDEX_FILE` at junk, at a directory, or under a regular file is a hard failure
  // on Windows and Linux and a silent empty index on macOS, and `GIT_DIR` at a directory answers "not a git
  // repository" on Windows and Linux while macOS exited 1 with nothing on stderr. So the reader is injected:
  // one answer, no platform, and the branch is reached wherever this suite runs.
  const out = { text: '', write(chunk) { this.text += chunk; return true; } };
  const err = { text: '', write(chunk) { this.text += chunk; return true; } };
  const status = run(out, err, () => ({ ok: false, problem: 'fatal: not a git repository' }));

  assert.equal(status, 2, `a reader that refused was read as an answer: status ${status}`);
  assert.match(err.text, /cannot read the index/, 'the sentence does not say the index could not be read');
  assert.match(err.text, /stops the commit/, 'the sentence does not say the commit is stopped');
});

/// The separator `-z` prints, asserted directly: `git grep -z -n` answers `path`, NUL, `line`, NUL, `content`,
/// newline, so a POSIX path may contain a colon without the parser taking it for a boundary. The path is printed
/// verbatim, so the finding is reported at its real path and its real line.

test('a record whose path carries a colon is reported at its real path and its real line', () => {
  const path = ['notes', 'colon.md'].join(':');
  const { records: [record], unparsed } = parseGrep(`${path}\0${12}\0Pasted: ${HOME_PATH}\n`);

  assert.equal(unparsed, 0, 'a record in the `-z` shape was not read as a record at all');
  assert.deepEqual(
    record,
    { file: path, line: 12, text: `Pasted: ${HOME_PATH}` },
    'the record is not the path, the line and the text the `-z` shape carries',
  );

  const { ok, problems, hits } = checkStaged([record]);

  assert.equal(ok, false, 'a record that cannot be located was read as clean, which is the one thing it may not be');
  assert.equal(hits, 1, 'the hit the record carries is not counted');
  assert.match(
    problems[0],
    /^notes:colon\.md:12:12: a home directory that is not a placeholder — 1 hit on this line/,
    `the finding is not reported as file:line:column in the words S5 pins: ${problems[0]}`,
  );
});

/// A carriage return is a real byte in a real index: `.gitattributes` can mark a file `-text`, and `git grep` prints
/// the line with its terminator still on it. That return stood where a byte after the placeholder belongs, so a line
/// ending in the placeholder answered clean — the one shape this gate refuses on purpose (`F1`, `R2-002`).
///
/// Exactly one trailing `\r` is the terminator git did not split on, and the control right after pins the bytes: a
/// `\r` with content after it is content, so a strip that removed every one would be a second rule nobody wrote.

test('one trailing carriage return is stripped, so a placeholder that ends the line still offends', () => {
  const line = `Pasted: ${PLACEHOLDER_TAIL}`;
  const { records, unparsed } = parseGrep(`${['notes.md', '3', line].join('\0')}\r\n`);

  assert.equal(unparsed, 0, 'the line was not read as a `file:line:text` record at all');
  assert.equal(records.length, 1, `${records.length} record(s) came back from one line, and the parser answers one`);
  assert.equal(
    records[0].text,
    line,
    `the record's text is ${JSON.stringify(records[0].text)}: the carriage return git printed is the line terminator, so it is not part of the text the rule reads`,
  );

  const { ok, problems } = checkStaged(records);

  assert.equal(
    ok,
    false,
    'a staged line that ends with the placeholder was read as clean, because the carriage return after it stood where a byte should be',
  );
  assert.equal(problems.length, 1, `${problems.length} problem(s) for one offending line, and it must be one`);
  assert.match(
    problems[0],
    /^notes\.md:3:12: a home directory that is not a placeholder/,
    `the finding is not reported as file:line:column: ${problems[0]}`,
  );
});

test('a carriage return inside the text is content, and stripping it is the rule this one is not', () => {
  const line = `Past\rPasted: ${PLACEHOLDER_TAIL}`;
  const { records } = parseGrep(`${['notes.md', '3', line].join('\0')}\n`);

  assert.equal(records.length, 1, `${records.length} record(s) came back from one line, and the parser answers one`);
  assert.equal(
    records[0].text,
    line,
    `the record's text is ${JSON.stringify(records[0].text)}: a carriage return with content after it is not a terminator, so a strip that removed every one would be reading bytes the rule does not own`,
  );
});

/// The same defect end to end, at the surface it was reported on: an index, a file git keeps the carriage return in,
/// and the hook a contributor actually runs. The premise is measured before the hook does, because a `.gitattributes`
/// that normalised the file would leave the case green over an index with no carriage return in it at all.

test('a CRLF line in a file marked -text fails the hook, because the index keeps the carriage return', (t) => {
  const directory = repository(t);
  write(directory, '.gitattributes', ['* text=auto eol=lf', 'notes.md -text', ''].join('\n'));
  write(directory, 'notes.md', ['# notes', `Pasted: ${PLACEHOLDER_TAIL}`, ''].join('\r\n'));
  stage(directory, '.gitattributes');
  stage(directory, 'notes.md');

  const blob = git(directory, ['show', ':notes.md']);
  assert.equal(blob.status, 0, `git show :notes.md did not answer: ${blob.stderr}`);
  assert.ok(
    blob.stdout.includes('\r\n'),
    `the index carries no carriage return in notes.md, so this case is not about one: ${JSON.stringify(blob.stdout)}`,
  );

  const result = hook(directory);

  assert.equal(
    result.status,
    1,
    `the hook exited ${result.status} over a CRLF line that ends with the placeholder:\n${result.stdout}${result.stderr}`,
  );
  assert.match(
    result.stderr,
    /notes\.md:2:/,
    'the finding does not name the file and the line the carriage return sits on',
  );
});

/// The claim is "before the commit", and until here no case let git run the hook: one reads the mode in the index
/// and the rest run the script by hand. This is the enablement `CONTRIBUTING.md` documents, and a commit that did
/// not happen.

test('with core.hooksPath set, git runs the hook and the commit does not happen', (t) => {
  const directory = repository(t);
  for (const [key, value] of [
    ['user.name', 'hook-fixture'],
    ['user.email', ['hook', 'example.invalid'].join('@')],
    ['core.hooksPath', '.githooks'],
  ]) {
    const configured = git(directory, ['config', key, value]);
    assert.equal(configured.status, 0, `git config ${key} did not answer: ${configured.stderr}`);
  }
  write(directory, 'notes.md', ['# notes', '', `Pasted: ${HOME_PATH}`, ''].join('\n'));
  stage(directory, 'notes.md');

  const commit = git(directory, ['-c', 'commit.gpgsign=false', 'commit', '--quiet', '-m', 'planted']);

  assert.notEqual(
    commit.status,
    0,
    `git committed a staged home path through the hook it was told to run: ${commit.stdout}${commit.stderr}`,
  );
  assert.match(
    commit.stderr,
    /notes\.md:3:12:/,
    `the commit failed for a reason other than this hook, so nothing proves the hook was reached: ${commit.stderr}`,
  );

  // `HEAD` names no commit in a repository whose only commit was refused, so `--all` is the question "how many
  // commits exist" and the answer that proves nothing landed.
  const counted = git(directory, ['rev-list', '--count', '--all']);
  assert.equal(counted.status, 0, `git rev-list --count --all did not answer: ${counted.stderr}`);
  assert.equal(counted.stdout.trim(), '0', 'a commit exists although the hook refused the staged index');
});

/// The mode. A file created on Windows commits as `100644`, and git silently skips a hook that is not executable,
/// so a hook this repository ships without `100755` would be documented and never run: the exact failure `L3`
/// names. The second test is the self-check of the assertion above it — a reader of the index that answers
/// nothing for every path would leave the first one red for the wrong reason and the repository none the wiser.

test('the hook is recorded mode 100755 in the index, or git skips it without a word', () => {
  const mode = indexMode(ROOT, '.githooks/pre-commit');

  assert.equal(
    mode,
    '100755',
    mode === null
      ? 'the hook is not in the index yet, so git would skip it without a word: `git add .githooks/pre-commit` records the mode, and it must be 100755 — a file created on Windows commits as 100644'
      : `the hook is recorded as ${mode}, so git skips it without a word: it must be 100755`,
  );
});

test('the mode reader this file asserts with answers 100755 for a hook recorded executable', (t) => {
  const directory = repository(t);

  const executable = git(directory, ['update-index', '--add', '--chmod=+x', '.githooks/pre-commit']);
  assert.equal(executable.status, 0, `git update-index did not answer: ${executable.stderr}`);
  assert.equal(indexMode(directory, '.githooks/pre-commit'), '100755');

  const plain = git(directory, ['update-index', '--chmod=-x', '.githooks/pre-commit']);
  assert.equal(plain.status, 0, `git update-index did not answer: ${plain.stderr}`);
  assert.equal(
    indexMode(directory, '.githooks/pre-commit'),
    '100644',
    'the reader cannot tell 100755 from 100644, so the assertion above would pass on the mode that breaks it',
  );
});

/// A refuter found this one after the branch looked finished: `grep.heading` rewrites `git grep` output into a
/// file name on its own line followed by matches without it, and a parser expecting `file:line:text` drops every
/// record — a green hook over the leak it exists to stop. The shape is pinned on the command line, so the
/// configuration a contributor happens to carry cannot decide what gets scanned.

test('a configured grep output cannot hide the leak, because the format is pinned on the command line', (t) => {
  const directory = repository(t);
  git(directory, ['config', 'grep.heading', 'true']);
  git(directory, ['config', 'grep.column', 'true']);
  // A line with no colon after its number is the one a heading makes unparseable: the record is dropped, and
  // the scanner never sees it. A drive letter would save the record, so the fixture carries the shape that does not.
  const relative = ['Users', SEGMENT, 'AppData'].join('\\');
  write(directory, 'notes.md', ['# notes', '', relative, ''].join('\n'));
  stage(directory, 'notes.md');

  const result = hook(directory);

  assert.equal(
    result.status,
    1,
    `the hook answered ${result.status} over a staged home path under grep.heading:\n${result.stdout}${result.stderr}`,
  );
  assert.match(result.stderr, /notes\.md:\d+:\d+/, 'the finding does not name the file, the line and the column');
  assert.ok(!result.stderr.includes(SEGMENT), 'the message prints the captured segment');
});

/// The parser must not drop what it cannot read. A `git grep` whose format a configuration rewrote answers in a
/// shape this module does not split, and dropping those lines is a green hook over the leak — so the answer is
/// refused instead. The shape is pinned on the command line; this is the guarantee that survives a git that
/// disagrees with the pin.

test('a grep answer in a shape the parser does not read refuses the commit instead of passing it', () => {
  const heading = readStaged({
    spawn: () => ({ status: 0, stdout: ['notes.md', ['3:Users', SEGMENT, 'AppData'].join('\\'), ''].join('\n'), stderr: '' }),
  });

  assert.equal(heading.ok, false, 'a heading-shaped answer was read as if it held no path');
  assert.match(heading.problem, /does not read/, 'the sentence does not say the answer could not be trusted');
  assert.ok(!heading.problem.includes(SEGMENT), 'the message prints the captured segment');
});

/// git 2.56 prints `path`, NUL, `line`, NUL, `content`; the documented `-z` terminates only the pathname and
/// leaves `line:content`. The reader takes both, each delimiter bounded by the record's own newline, so a malformed
/// record is counted unparsed instead of reaching into its neighbour.

test('a record with an empty path is unparsed, not skipped in silence', () => {
  const answer = ['', '3', 'text'].join('\0') + '\n';
  const { records, unparsed } = parseGrep(answer);

  assert.equal(unparsed, 1, 'an empty-path record was skipped instead of counted');
  assert.deepEqual(records, [], 'an empty-path record produced a record');
});

test('the documented -z record is read: the path NUL-terminated, then the line number and a colon', () => {
  const relative = ['Users', SEGMENT, 'AppData'].join('\\');
  const colonShape = `notes.md\0${['3', relative].join(':')}\n`;
  const { records, unparsed } = parseGrep(colonShape);

  assert.equal(unparsed, 0, 'the documented -z record was counted as unparsed');
  assert.equal(records.length, 1, 'the documented -z record was not read');
  assert.equal(records[0].file, 'notes.md', 'the path is not the record path');
  assert.equal(records[0].line, 3, 'the line number is not the one the record carries');
  assert.equal(records[0].text, relative, 'the text is not the content the record carries');
});

test('a record that never closes its line field is unparsed and cannot swallow the record after it', () => {
  const next = `b.md\0${'3'}\0Pasted: ${HOME_PATH}\n`;
  const broken = `a.md\0no delimiter here\n${next}`;
  const { records, unparsed } = parseGrep(broken);

  assert.equal(unparsed, 1, 'a record with no line-field delimiter was not counted as unparsed');
  assert.deepEqual(records, [], 'a malformed record merged with the record after it');
});

/// The path is printed verbatim, so a newline inside it belongs to the path: reading records by splitting on the
/// newline first would cut one path into two and report neither at its real name.

test('a path carrying a newline is held verbatim, so the record names its real path and line', () => {
  const path = ['we', 'ird.md'].join('\n');
  const { records, unparsed } = parseGrep(`${path}\0${7}\0Pasted: ${HOME_PATH}\n`);

  assert.equal(unparsed, 0, 'a path carrying a newline was not read as a record');
  assert.equal(records.length, 1, `${records.length} record(s) came back from one path carrying a newline`);
  assert.equal(records[0].file, path, 'the newline inside the path was taken for a record boundary');
  assert.equal(records[0].line, 7, 'the line number is not the one the record carries');
  assert.equal(records[0].text, `Pasted: ${HOME_PATH}`, 'the text is not the content the record carries');
});
